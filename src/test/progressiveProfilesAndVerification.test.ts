import { describe, it, expect, vi } from 'vitest';
import {
  evaluateActionEligibility,
  requestPhoneOtp,
  verifyPhoneOtp,
  sanitizeUserUpdateRequest,
} from '../services/authService';
import { apiClient, ApiError } from '../services/apiClient';
import { User } from '../types';

describe('Progressive Profiles & Phone Verification Policy', () => {
  // Test 5: Public browsing without authentication
  it('allows public browsing without authentication or profile creation', () => {
    const anonymousEligibility = evaluateActionEligibility(null, 'browse');
    expect(anonymousEligibility.canPerform).toBe(true);
    expect(anonymousEligibility.missingRequirements).toHaveLength(0);
    expect(anonymousEligibility.requiresPhoneVerification).toBe(false);
    expect(anonymousEligibility.requiresEmailVerification).toBe(false);
  });

  // Test 6: Authenticated inquiry submission
  it('permits inquiry submission for authenticated users with verified credentials', () => {
    const fullyVerifiedUser: User = {
      id: 'usr-verified-1',
      name: 'Ananya Roy',
      email: 'ananya@example.com',
      role: 'renter',
      emailVerified: true,
      phoneVerified: true,
      accountStatus: 'active',
    };

    const eligibility = evaluateActionEligibility(fullyVerifiedUser, 'submit_inquiry', {
      requiresHostPhoneVerified: true,
    });

    expect(eligibility.canPerform).toBe(true);
    expect(eligibility.missingRequirements).toHaveLength(0);
  });

  it('rejects inquiry submission when user is not authenticated', () => {
    const eligibility = evaluateActionEligibility(null, 'submit_inquiry');
    expect(eligibility.canPerform).toBe(false);
    expect(eligibility.missingRequirements).toContain(
      'Authentication required. Please sign in or create an account.'
    );
  });

  // Test 7: Phone verification required by a workflow and rejected when absent
  describe('Phone Verification State Machine & Workflow Gating', () => {
    it('rejects inquiry submission when phone verification is absent on a verified listing', () => {
      const emailOnlyUser: User = {
        id: 'usr-unverified-phone',
        name: 'Sameer Sen',
        email: 'sameer@example.com',
        role: 'renter',
        emailVerified: true,
        phoneVerified: false, // Phone not yet verified
        accountStatus: 'active',
      };

      const eligibility = evaluateActionEligibility(emailOnlyUser, 'submit_inquiry', {
        requiresHostPhoneVerified: true,
      });

      expect(eligibility.canPerform).toBe(false);
      expect(eligibility.requiresPhoneVerification).toBe(true);
      expect(eligibility.missingRequirements).toContain(
        'Phone verification required before submitting inquiry to verified listing.'
      );
    });

    it('rejects listing creation when host has not completed phone verification', () => {
      const unverifiedHost: User = {
        id: 'usr-host-no-phone',
        name: 'Kapil Dev',
        email: 'kapil@example.com',
        role: 'owner',
        emailVerified: true,
        phoneVerified: false,
      };

      const eligibility = evaluateActionEligibility(unverifiedHost, 'create_listing');
      expect(eligibility.canPerform).toBe(false);
      expect(eligibility.requiresPhoneVerification).toBe(true);
      expect(eligibility.missingRequirements).toContain(
        'Phone verification required before publishing a listing.'
      );
    });

    it('dispatches server OTP, propagates cooldown errors, rejects disabled SMS provider, and confirms verified state', async () => {
      vi.restoreAllMocks();
      const phoneNumber = '+919811122233';
      const userId = 'usr-otp-test-1';

      const postSpy = vi
        .spyOn(apiClient, 'post')
        .mockResolvedValueOnce({
          success: true,
          message: 'OTP sent successfully to +919****233.',
          cooldownSeconds: 60,
          maskedPhone: '+919****233',
        })
        .mockRejectedValueOnce(
          new ApiError({
            statusCode: 429,
            error: {
              code: 'RATE_LIMITED',
              message: 'Please wait 59s before requesting another OTP code.',
              details: { cooldownSeconds: 59 },
            },
          }),
        )
        .mockRejectedValueOnce(
          new ApiError({
            statusCode: 401,
            error: { code: 'INVALID_OR_EXPIRED_TOKEN', message: 'Invalid OTP code. 4 attempt(s) remaining.' },
          }),
        )
        .mockResolvedValueOnce({
          success: true,
          message: 'Phone number verified successfully.',
          phoneVerified: true,
          phoneNumber,
        });

      const req1 = await requestPhoneOtp({ phoneNumber, userId });
      expect(req1.success).toBe(true);
      expect(req1.cooldownSeconds).toBe(60);

      const req2 = await requestPhoneOtp({ phoneNumber, userId });
      expect(req2.success).toBe(false);
      expect(req2.message).toContain('wait 59s');
      expect(req2.cooldownSeconds).toBe(59);

      const invalidVerify = await verifyPhoneOtp({
        phoneNumber,
        otpCode: '000000',
        userId,
      });
      expect(invalidVerify.success).toBe(false);
      expect(invalidVerify.message).toContain('Invalid OTP code');

      const validVerify = await verifyPhoneOtp({
        phoneNumber,
        otpCode: '482910',
        userId,
      });
      expect(validVerify.success).toBe(true);
      expect(validVerify.phoneVerified).toBe(true);
      expect(postSpy).toHaveBeenCalledTimes(4);
      vi.restoreAllMocks();

      const nowVerifiedUser: User = {
        id: userId,
        name: 'OTP Verified User',
        email: 'otp@example.com',
        role: 'renter',
        emailVerified: true,
        phoneVerified: true,
      };
      const postVerifyEligibility = evaluateActionEligibility(nowVerifiedUser, 'submit_inquiry');
      expect(postVerifyEligibility.canPerform).toBe(true);
    });

    it('rejects unconfigured SMS providers cleanly instead of faking OTP delivery', async () => {
      vi.restoreAllMocks();
      vi.spyOn(apiClient, 'post').mockRejectedValueOnce(
        new ApiError({
          statusCode: 503,
          error: {
            code: 'SERVICE_UNAVAILABLE',
            message: 'SMS verification provider is not configured on this server.',
          },
        }),
      );

      const res = await requestPhoneOtp({ phoneNumber: '+919876543210', userId: 'usr-disabled' });
      expect(res.success).toBe(false);
      expect(res.message).toContain('not configured');
      vi.restoreAllMocks();
    });
  });

  // Test 8: Rejection of forged verification and profile-completion flags
  describe('Server-Side Anti-Forgery Protections', () => {
    it('strips and rejects client attempts to self-grant phoneVerified status', () => {
      const regularUser: User = {
        id: 'usr-regular-1',
        name: 'Arjun',
        email: 'arjun@example.com',
        role: 'renter',
        phoneVerified: false,
        emailVerified: true,
      };

      // Attacker tries to send PATCH /profiles with { phoneVerified: true }
      const forgedUpdate = {
        name: 'Arjun Updated',
        phoneVerified: true, // Forged flag
      };

      const result = sanitizeUserUpdateRequest(regularUser, forgedUpdate, false);
      expect(result.sanitized.name).toBe('Arjun Updated');
      expect(result.sanitized.phoneVerified).toBeUndefined(); // Stripped!
      expect(result.rejectedFields).toContain('phoneVerified (Direct client mutation prohibited)');
    });

    it('strips and rejects client attempts to self-grant admin role or mutate emailVerified', () => {
      const regularUser: User = {
        id: 'usr-regular-2',
        name: 'Vikas',
        email: 'vikas@example.com',
        role: 'renter',
        phoneVerified: false,
        emailVerified: true,
      };

      const forgedUpdate = {
        role: 'admin' as const,
        emailVerified: false,
      };

      const result = sanitizeUserUpdateRequest(regularUser, forgedUpdate, false);
      expect(result.sanitized.role).toBeUndefined();
      expect(result.sanitized.emailVerified).toBeUndefined();
      expect(result.rejectedFields).toContain('role (Privilege escalation prohibited)');
      expect(result.rejectedFields).toContain('emailVerified (Direct client mutation prohibited)');
    });

    it('permits system administrator to update roles and verification fields', () => {
      const regularUser: User = {
        id: 'usr-regular-3',
        name: 'Suresh',
        email: 'suresh@example.com',
        role: 'renter',
        phoneVerified: false,
      };

      const adminUpdate = {
        role: 'owner' as const,
        phoneVerified: true,
      };

      // Admin update flag = true
      const result = sanitizeUserUpdateRequest(regularUser, adminUpdate, true);
      expect(result.sanitized.role).toBe('owner');
      expect(result.sanitized.phoneVerified).toBe(true);
      expect(result.rejectedFields).toHaveLength(0);
    });
  });
});
