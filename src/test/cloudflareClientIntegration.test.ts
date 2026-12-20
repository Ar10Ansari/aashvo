import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  isCdnImageTransformsEnabled,
  isSafeRenderableImageUrl,
  toOptimizedImageUrl,
  toOptimizedSrcSet,
} from '../utils/mediaUrl';
import { apiClient } from '../services/apiClient';
import { forgotPasswordWithBackend, signUpWithBackend } from '../services/authService';
import { searchAashvoAi } from '../services/aiService';
import { createGuestSupportTicketInBackend } from '../services/supportService';

describe('Cloudflare Frontend Integrations (Media Transforms & Turnstile Forwarding)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe('Media Image Optimization & URL Safety', () => {
    it('rejects javascript: and malformed image URLs while allowing HTTPS and data:image URIs', () => {
      expect(isSafeRenderableImageUrl('javascript:alert(1)')).toBe(false);
      expect(isSafeRenderableImageUrl('//evil.com/x.jpg')).toBe(false);
      expect(isSafeRenderableImageUrl('https://assets.aashvo.in/listings/room.webp')).toBe(true);
      expect(isSafeRenderableImageUrl('data:image/png;base64,iVBOR')).toBe(true);
      expect(toOptimizedImageUrl('javascript:alert(1)')).toBe('');
    });

    it('keeps original custom CDN URL unchanged when VITE_CDN_IMAGE_TRANSFORMS_ENABLED is disabled', () => {
      vi.stubEnv('VITE_CDN_IMAGE_TRANSFORMS_ENABLED', 'false');
      expect(isCdnImageTransformsEnabled()).toBe(false);
      const raw = 'https://assets.aashvo.in/photos/suite.jpg';
      expect(toOptimizedImageUrl(raw, { width: 800 })).toBe(raw);
    });

    it('applies Cloudflare /cdn-cgi/image transforms only when explicitly enabled for allowlisted CDN hosts', () => {
      vi.stubEnv('VITE_CDN_IMAGE_TRANSFORMS_ENABLED', 'true');
      vi.stubEnv('VITE_CDN_IMAGE_ALLOWED_HOSTS', 'assets.aashvo.in,cdn.staging.aashvo.in');
      const raw = 'https://assets.aashvo.in/photos/suite.jpg';
      const transformed = toOptimizedImageUrl(raw, { width: 640, quality: 82 });
      expect(transformed).toBe(
        'https://assets.aashvo.in/cdn-cgi/image/width=640,quality=82,format=auto,fit=cover/photos/suite.jpg',
      );
      const srcset = toOptimizedSrcSet(raw, [480, 960]);
      expect(srcset).toContain('width=480,quality=80,format=auto,fit=cover/photos/suite.jpg 480w');
      expect(srcset).toContain('width=960,quality=80,format=auto,fit=cover/photos/suite.jpg 960w');
    });
  });

  describe('Turnstile Response Header Forwarding', () => {
    it('forwards x-cf-turnstile-response on registration, forgot-password, AI search, and guest support calls', async () => {
      const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
        accessToken: 'at',
        expiresIn: 900,
        user: {
          id: 'u-1',
          email: 't@example.com',
          role: 'renter',
          accountStatus: 'active',
          emailVerified: false,
          phoneVerified: false,
        },
      } as any);

      await signUpWithBackend(
        { email: 't@example.com', password: 'StrongPassword#2026', fullName: 'Test User' },
        'renter',
        'cf-tok-reg',
      );
      expect(postSpy).toHaveBeenCalledWith(
        '/auth/register',
        expect.objectContaining({ email: 't@example.com' }),
        { headers: { 'x-cf-turnstile-response': 'cf-tok-reg' } },
      );

      await forgotPasswordWithBackend('t@example.com', 'cf-tok-forgot');
      expect(postSpy).toHaveBeenCalledWith(
        '/auth/forgot-password',
        { email: 't@example.com' },
        { headers: { 'x-cf-turnstile-response': 'cf-tok-forgot' } },
      );

      await searchAashvoAi({ query: 'Private room in Gurugram' }, [], 'cf-tok-ai');
      expect(postSpy).toHaveBeenCalledWith(
        '/ai/search',
        { query: 'Private room in Gurugram' },
        { headers: { 'x-cf-turnstile-response': 'cf-tok-ai' } },
      );

      await createGuestSupportTicketInBackend({
        userEmail: 'guest@example.com',
        userName: 'Guest',
        category: 'privacy_safety',
        subject: 'Suspicious listing',
        description: 'Needs moderator review please.',
        turnstileToken: 'cf-tok-support',
      });
      expect(postSpy).toHaveBeenCalledWith(
        '/support/tickets/guest',
        expect.objectContaining({ userEmail: 'guest@example.com' }),
        { headers: { 'x-cf-turnstile-response': 'cf-tok-support' } },
      );
    });
  });
});
