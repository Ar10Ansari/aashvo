import { HttpException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PhoneOtpService } from '../src/modules/auth/services/phone-otp.service';
import { HttpSmsDispatchAdapter, type SmsDispatchPort } from '../src/modules/auth/services/sms-dispatch.port';

describe('PhoneOtpService & SmsDispatchPort (Server-Side OTP Security)', () => {
  const buildService = (smsMock?: SmsDispatchPort, smsProvider = 'msg91') => {
    const challenges: any[] = [];
    const profileUpdates: any[] = [];
    const auditEvents: any[] = [];

    const prismaMock: any = {
      phoneOtpChallenge: {
        findMany: jest.fn(async ({ where }: any) => {
          const threshold = where?.createdAt?.gte ?? new Date(0);
          return challenges
            .filter((c) => c.createdAt >= threshold)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        }),
        updateMany: jest.fn(async ({ where, data }: any) => {
          let count = 0;
          for (const c of challenges) {
            const matchId = !where.id || c.id === where.id;
            const matchUser = !where.userId || c.userId === where.userId;
            const matchPhone = !where.phoneNumber || c.phoneNumber === where.phoneNumber;
            const matchVerified = where.verifiedAt === undefined || c.verifiedAt === where.verifiedAt;
            if (matchId && matchUser && matchPhone && matchVerified) {
              Object.assign(c, data);
              count += 1;
            }
          }
          return { count };
        }),
        create: jest.fn(async ({ data }: any) => {
          const row = {
            id: `otp-${challenges.length + 1}`,
            verifiedAt: null,
            createdAt: new Date(),
            ...data,
          };
          challenges.push(row);
          return row;
        }),
        findFirst: jest.fn(async ({ where }: any) => {
          const filtered = challenges
            .filter(
              (c) =>
                c.userId === where.userId &&
                c.phoneNumber === where.phoneNumber &&
                c.verifiedAt === null,
            )
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          return filtered[0] ?? null;
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const row = challenges.find((c) => c.id === where.id);
          if (row) Object.assign(row, data);
          return row;
        }),
        delete: jest.fn(async ({ where }: any) => {
          const idx = challenges.findIndex((c) => c.id === where.id);
          if (idx >= 0) challenges.splice(idx, 1);
        }),
      },
      profile: {
        update: jest.fn(async ({ where, data }: any) => {
          profileUpdates.push({ where, data });
          return { id: where.id, ...data };
        }),
      },
      $transaction: jest.fn(async (fn: (tx: any) => Promise<any>) => fn(prismaMock)),
    };

    const auditMock: any = {
      record: jest.fn(async (evt: any) => {
        auditEvents.push(evt);
      }),
    };

    const configMock: any = {
      get: jest.fn((key: string) => {
        if (key === 'PHONE_OTP_PEPPER') return 'test-pepper-at-least-16-chars';
        if (key === 'JWT_SIGNING_PRIVATE_KEY') return 'fallback-key';
        if (key === 'SMS_PROVIDER') return smsProvider;
        return undefined;
      }),
    };

    const capturedCodes: string[] = [];
    const defaultSms: SmsDispatchPort = smsMock ?? {
      sendOtp: jest.fn(async (msg) => {
        capturedCodes.push(msg.otpCode);
        return { provider: 'msg91' as const, messageId: 'msg-123' };
      }),
    };

    const service = new PhoneOtpService(prismaMock, auditMock, configMock as ConfigService<any, true>, defaultSms);
    return { service, challenges, profileUpdates, auditEvents, capturedCodes, prismaMock };
  };

  it('rejects requests cleanly with 503 when SMS_PROVIDER is disabled', async () => {
    const disabledAdapter = new HttpSmsDispatchAdapter({
      get: () => 'disabled',
    } as unknown as ConfigService<any, true>);
    const { service, challenges } = buildService(disabledAdapter, 'disabled');

    await expect(service.requestOtp('user-1', 'renter', '+919811122233')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    // Challenge row must be cleaned up when SMS fails/is disabled
    expect(challenges).toHaveLength(0);
  });

  it('stores hashed OTP (never plaintext), enforces cooldown & attempt lockout, and guarantees single-use verification', async () => {
    const { service, challenges, capturedCodes, profileUpdates, auditEvents } = buildService();

    const reqRes = await service.requestOtp('user-1', 'renter', '9811122233', {
      ipAddress: '127.0.0.1',
      requestId: 'req-1',
    });

    expect(reqRes.success).toBe(true);
    expect(reqRes.cooldownSeconds).toBe(60);
    expect(reqRes.maskedPhone).toBe('+919****233');
    expect(capturedCodes).toHaveLength(1);
    const issuedCode = capturedCodes[0];
    expect(issuedCode).toMatch(/^\d{6}$/);
    expect(challenges[0].otpHash).not.toContain(issuedCode);
    expect(JSON.stringify(auditEvents)).not.toContain(issuedCode);

    // Immediate resend hits 60s cooldown
    await expect(service.requestOtp('user-1', 'renter', '+919811122233')).rejects.toBeInstanceOf(
      HttpException,
    );

    // Wrong OTP decrements attemptsRemaining
    const wrongCode = issuedCode === '000000' ? '111111' : '000000';
    await expect(service.verifyOtp('user-1', 'renter', '+919811122233', wrongCode)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(challenges[0].attemptsRemaining).toBe(4);

    // Valid OTP verifies cleanly & updates profile
    const verifyRes = await service.verifyOtp('user-1', 'renter', '+919811122233', issuedCode);
    expect(verifyRes.phoneVerified).toBe(true);
    expect(verifyRes.phoneNumber).toBe('+919811122233');
    expect(profileUpdates).toEqual([
      { where: { id: 'user-1' }, data: { phoneNumber: '+919811122233', phoneVerified: true } },
    ]);

    // Replay of same OTP fails single-use guard
    await expect(service.verifyOtp('user-1', 'renter', '+919811122233', issuedCode)).rejects.toThrow();
  });

  it('locks out verification after 5 consecutive failed attempts', async () => {
    const { service, capturedCodes } = buildService();
    await service.requestOtp('user-2', 'owner', '+919876543210');
    const realCode = capturedCodes[0];
    const wrongCode = realCode === '123456' ? '654321' : '123456';

    for (let i = 0; i < 5; i++) {
      await expect(service.verifyOtp('user-2', 'owner', '+919876543210', wrongCode)).rejects.toThrow();
    }

    // Even presenting the real code afterwards must fail
    await expect(service.verifyOtp('user-2', 'owner', '+919876543210', realCode)).rejects.toThrow();
  });
});
