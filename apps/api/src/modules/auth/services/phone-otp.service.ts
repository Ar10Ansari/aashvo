import { ERROR_CODES, type UserRole } from '@aashvo/contracts';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { AppConfig } from '../../../infrastructure/config/env.schema';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditService } from '../../audit/audit.module';
import { SMS_DISPATCH_PORT, type SmsDispatchPort } from './sms-dispatch.port';

export interface PhoneOtpRequestMeta {
  ipAddress?: string;
  requestId?: string;
}

const INDIAN_MOBILE_RE = /^(?:\+91)?([6-9]\d{9})$/;
const OTP_CODE_RE = /^\d{6}$/;
const OTP_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 60;
const HOURLY_MAX_REQUESTS = 4;
const MAX_VERIFY_ATTEMPTS = 5;

export function normalizeIndianPhone(raw: string): string {
  const compact = raw.replace(/[\s()-]/g, '');
  const match = INDIAN_MOBILE_RE.exec(compact);
  if (!match) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_FAILED,
      message: 'Please provide a valid 10-digit Indian mobile number (+91 optional).',
    });
  }
  return `+91${match[1]}`;
}

export function maskPhoneNumber(phone: string): string {
  if (phone.length < 6) return '***';
  return `${phone.slice(0, 4)}****${phone.slice(-3)}`;
}

@Injectable()
export class PhoneOtpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly configService: ConfigService<AppConfig, true>,
    @Inject(SMS_DISPATCH_PORT)
    private readonly smsDispatch: SmsDispatchPort,
  ) {}

  private getOtpSecretPepper(): string {
    return (
      this.configService.get('PHONE_OTP_PEPPER', { infer: true }) ||
      this.configService.get('JWT_SIGNING_PRIVATE_KEY', { infer: true })
    );
  }

  private hashOtp(phone: string, otpCode: string, saltHex: string): string {
    return createHmac('sha256', this.getOtpSecretPepper())
      .update(`${saltHex}:${phone}:${otpCode}`)
      .digest('hex');
  }

  private verifyOtpHash(phone: string, otpCode: string, storedHash: string): boolean {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return false;
    const [saltHex, expectedHex] = parts;
    if (!saltHex || !expectedHex) return false;

    const computedHex = this.hashOtp(phone, otpCode, saltHex);
    const a = Buffer.from(computedHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  async requestOtp(
    userId: string,
    role: UserRole,
    rawPhoneNumber: string,
    meta: PhoneOtpRequestMeta = {},
  ): Promise<{ success: boolean; message: string; cooldownSeconds: number; maskedPhone: string }> {
    const normalizedPhone = normalizeIndianPhone(rawPhoneNumber);
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    const recentChallenges = await this.prisma.phoneOtpChallenge.findMany({
      where: {
        OR: [{ userId }, { phoneNumber: normalizedPhone }],
        createdAt: { gte: oneHourAgo },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    const latestForTarget = recentChallenges.find(
      (c) => c.phoneNumber === normalizedPhone && !c.verifiedAt && c.expiresAt > now,
    );
    if (latestForTarget) {
      const elapsedSec = Math.floor((now.getTime() - latestForTarget.createdAt.getTime()) / 1000);
      if (elapsedSec < RESEND_COOLDOWN_SECONDS) {
        const remaining = Math.max(1, RESEND_COOLDOWN_SECONDS - elapsedSec);
        throw new HttpException(
          {
            code: ERROR_CODES.RATE_LIMITED,
            message: `Please wait ${remaining}s before requesting another OTP code.`,
            details: { cooldownSeconds: remaining },
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const sendsInHour = recentChallenges.filter((c) => c.phoneNumber === normalizedPhone).length;
    if (sendsInHour >= HOURLY_MAX_REQUESTS) {
      throw new HttpException(
        {
          code: ERROR_CODES.RATE_LIMITED,
          message: 'Too many OTP requests for this number. Please try again after 1 hour.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Generate cryptographically random 6-digit OTP server-side (never hardcoded or logged)
    const otpCode = String(randomInt(100000, 1000000));
    const saltHex = randomBytes(16).toString('hex');
    const otpHash = `${saltHex}:${this.hashOtp(normalizedPhone, otpCode, saltHex)}`;
    const expiresAt = new Date(now.getTime() + OTP_TTL_MINUTES * 60 * 1000);

    const challenge = await this.prisma.$transaction(async (tx) => {
      // Supersede prior open challenges for the same user+phone so only the latest code is valid
      await tx.phoneOtpChallenge.updateMany({
        where: {
          userId,
          phoneNumber: normalizedPhone,
          verifiedAt: null,
          expiresAt: { gt: now },
        },
        data: { expiresAt: now },
      });

      return tx.phoneOtpChallenge.create({
        data: {
          userId,
          phoneNumber: normalizedPhone,
          otpHash,
          attemptsRemaining: MAX_VERIFY_ATTEMPTS,
          expiresAt,
        },
      });
    });

    try {
      const dispatchResult = await this.smsDispatch.sendOtp({
        phoneNumber: normalizedPhone,
        otpCode,
        ttlMinutes: OTP_TTL_MINUTES,
        requestId: meta.requestId,
      });

      await this.audit.record({
        actorId: userId,
        actorRole: role,
        eventType: 'auth.phone_otp_requested',
        entityType: 'phone_otp_challenge',
        entityId: challenge.id,
        outcome: 'success',
        ipAddress: meta.ipAddress,
        requestId: meta.requestId,
        metadata: {
          maskedPhone: maskPhoneNumber(normalizedPhone),
          provider: dispatchResult.provider,
          messageId: dispatchResult.messageId ?? null,
        },
      });

      return {
        success: true,
        message: `OTP sent successfully to ${maskPhoneNumber(normalizedPhone)}.`,
        cooldownSeconds: RESEND_COOLDOWN_SECONDS,
        maskedPhone: maskPhoneNumber(normalizedPhone),
      };
    } catch (dispatchErr) {
      // Remove/expire undelivered challenge so provider failure does not burn hourly quota or leave stale codes
      await this.prisma.phoneOtpChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);

      await this.audit.record({
        actorId: userId,
        actorRole: role,
        eventType: 'auth.phone_otp_dispatch_failed',
        entityType: 'phone_otp_challenge',
        entityId: challenge.id,
        outcome: 'failure',
        ipAddress: meta.ipAddress,
        requestId: meta.requestId,
        metadata: {
          maskedPhone: maskPhoneNumber(normalizedPhone),
          reason: dispatchErr instanceof Error ? dispatchErr.message : 'dispatch_failed',
        },
      });

      throw dispatchErr;
    }
  }

  async verifyOtp(
    userId: string,
    role: UserRole,
    rawPhoneNumber: string,
    rawOtpCode: string,
    meta: PhoneOtpRequestMeta = {},
  ): Promise<{ success: boolean; message: string; phoneVerified: boolean; phoneNumber: string }> {
    const normalizedPhone = normalizeIndianPhone(rawPhoneNumber);
    const trimmedCode = rawOtpCode.trim();
    if (!OTP_CODE_RE.test(trimmedCode)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_FAILED,
        message: 'OTP must be a valid 6-digit numeric code.',
      });
    }

    const now = new Date();
    const outcome = await this.prisma.$transaction(async (tx) => {
      const challenge = await tx.phoneOtpChallenge.findFirst({
        where: {
          userId,
          phoneNumber: normalizedPhone,
          verifiedAt: null,
        },
        orderBy: { createdAt: 'desc' },
      });

      if (!challenge) {
        return { status: 'missing' as const };
      }

      if (challenge.expiresAt <= now) {
        return { status: 'expired' as const, challengeId: challenge.id };
      }

      if (challenge.attemptsRemaining <= 0) {
        return { status: 'locked' as const, challengeId: challenge.id };
      }

      const matches = this.verifyOtpHash(normalizedPhone, trimmedCode, challenge.otpHash);
      if (!matches) {
        const nextAttempts = Math.max(0, challenge.attemptsRemaining - 1);
        await tx.phoneOtpChallenge.update({
          where: { id: challenge.id },
          data: {
            attemptsRemaining: nextAttempts,
            ...(nextAttempts === 0 ? { expiresAt: now } : {}),
          },
        });
        return { status: 'mismatch' as const, challengeId: challenge.id, remaining: nextAttempts };
      }

      // Atomic single-use guard: ensure verifiedAt wasn't stamped concurrently
      const updatedCount = await tx.phoneOtpChallenge.updateMany({
        where: { id: challenge.id, verifiedAt: null },
        data: { verifiedAt: now },
      });
      if (updatedCount.count === 0) {
        return { status: 'already_used' as const, challengeId: challenge.id };
      }

      await tx.profile.update({
        where: { id: userId },
        data: {
          phoneNumber: normalizedPhone,
          phoneVerified: true,
        },
      });

      return { status: 'verified' as const, challengeId: challenge.id };
    });

    if (outcome.status === 'missing') {
      throw new BadRequestException({
        code: ERROR_CODES.INVALID_OR_EXPIRED_TOKEN,
        message: 'No active OTP verification challenge found for this phone number.',
      });
    }

    if (outcome.status === 'expired' || outcome.status === 'already_used') {
      throw new UnauthorizedException({
        code: ERROR_CODES.INVALID_OR_EXPIRED_TOKEN,
        message: 'OTP has expired or was already used. Please request a new code.',
      });
    }

    if (outcome.status === 'locked') {
      throw new HttpException(
        {
          code: ERROR_CODES.RATE_LIMITED,
          message: 'Maximum OTP verification attempts exceeded. Please request a fresh OTP.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (outcome.status === 'mismatch') {
      await this.audit.record({
        actorId: userId,
        actorRole: role,
        eventType: 'auth.phone_otp_failed',
        entityType: 'phone_otp_challenge',
        entityId: outcome.challengeId,
        outcome: 'failure',
        ipAddress: meta.ipAddress,
        requestId: meta.requestId,
        metadata: {
          maskedPhone: maskPhoneNumber(normalizedPhone),
          attemptsRemaining: outcome.remaining,
        },
      });

      throw new UnauthorizedException({
        code: ERROR_CODES.INVALID_OR_EXPIRED_TOKEN,
        message:
          outcome.remaining > 0
            ? `Invalid OTP code. ${outcome.remaining} attempt(s) remaining.`
            : 'Maximum verification attempts exceeded. Please request a fresh OTP.',
      });
    }

    await this.audit.record({
      actorId: userId,
      actorRole: role,
      eventType: 'auth.phone_otp_verified',
      entityType: 'phone_otp_challenge',
      entityId: outcome.challengeId,
      outcome: 'success',
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
      metadata: {
        maskedPhone: maskPhoneNumber(normalizedPhone),
      },
    });

    return {
      success: true,
      message: 'Phone number verified successfully.',
      phoneVerified: true,
      phoneNumber: normalizedPhone,
    };
  }
}
