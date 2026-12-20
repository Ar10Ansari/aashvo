import { ERROR_CODES } from '@aashvo/contracts';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../../infrastructure/config/env.schema';

export interface SmsOtpMessage {
  phoneNumber: string;
  otpCode: string;
  ttlMinutes: number;
  requestId?: string | null;
}

export interface SmsDispatchResult {
  provider: 'msg91' | 'twilio';
  messageId?: string;
}

export interface SmsDispatchPort {
  sendOtp(message: SmsOtpMessage): Promise<SmsDispatchResult>;
}

export const SMS_DISPATCH_PORT = Symbol('SMS_DISPATCH_PORT');

@Injectable()
export class HttpSmsDispatchAdapter implements SmsDispatchPort {
  private readonly logger = new Logger(HttpSmsDispatchAdapter.name);

  constructor(private readonly configService: ConfigService<AppConfig, true>) {}

  async sendOtp(message: SmsOtpMessage): Promise<SmsDispatchResult> {
    const provider = this.configService.get('SMS_PROVIDER', { infer: true });

    if (provider === 'disabled') {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message:
          'SMS verification provider is not configured on this server. Configure SMS_PROVIDER and provider credentials to enable phone verification.',
      });
    }

    if (provider === 'msg91') {
      return this.dispatchViaMsg91(message);
    }

    return this.dispatchViaTwilio(message);
  }

  private async dispatchViaMsg91(message: SmsOtpMessage): Promise<SmsDispatchResult> {
    const authKey = this.configService.get('MSG91_AUTH_KEY', { infer: true });
    const templateId = this.configService.get('MSG91_TEMPLATE_ID', { infer: true });
    const senderId = this.configService.get('MSG91_SENDER_ID', { infer: true }) || 'AASHVO';

    if (!authKey || !templateId) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: 'MSG91 SMS credentials are incomplete.',
      });
    }

    const digitsOnly = message.phoneNumber.replace(/\D/g, '');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);

    try {
      const response = await fetch('https://control.msg91.com/api/v5/otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          authkey: authKey,
          ...(message.requestId ? { 'X-Request-ID': message.requestId } : {}),
        },
        body: JSON.stringify({
          template_id: templateId,
          mobile: digitsOnly,
          otp: message.otpCode,
          otp_expiry: message.ttlMinutes,
          sender: senderId,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        this.logger.warn(`MSG91 OTP dispatch failed with HTTP ${response.status}: ${text.slice(0, 120)}`);
        throw new ServiceUnavailableException({
          code: ERROR_CODES.SERVICE_UNAVAILABLE,
          message: 'SMS gateway failed to accept OTP request.',
        });
      }

      const payload = (await response.json().catch(() => ({}))) as { request_id?: string; type?: string };
      return {
        provider: 'msg91',
        messageId: payload.request_id,
      };
    } catch (err) {
      if (err instanceof ServiceUnavailableException) {
        throw err;
      }
      this.logger.warn(
        `MSG91 OTP dispatch error: ${err instanceof Error ? err.message : 'unknown error'}`,
      );
      throw new ServiceUnavailableException({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: 'Unable to reach SMS gateway. Please try again shortly.',
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  private async dispatchViaTwilio(message: SmsOtpMessage): Promise<SmsDispatchResult> {
    const accountSid = this.configService.get('TWILIO_ACCOUNT_SID', { infer: true });
    const authToken = this.configService.get('TWILIO_AUTH_TOKEN', { infer: true });
    const fromNumber = this.configService.get('TWILIO_FROM_NUMBER', { infer: true });

    if (!accountSid || !authToken || !fromNumber) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: 'Twilio SMS credentials are incomplete.',
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    const basicAuth = Buffer.from(`${accountSid}:${authToken}`, 'utf8').toString('base64');

    const body = new URLSearchParams({
      To: message.phoneNumber,
      From: fromNumber,
      Body: `Your Aashvo verification code is ${message.otpCode}. Valid for ${message.ttlMinutes} minutes. Do not share this code.`,
    });

    try {
      const response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: body.toString(),
          signal: controller.signal,
        },
      );

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        this.logger.warn(`Twilio OTP dispatch failed with HTTP ${response.status}: ${text.slice(0, 120)}`);
        throw new ServiceUnavailableException({
          code: ERROR_CODES.SERVICE_UNAVAILABLE,
          message: 'SMS gateway failed to accept OTP request.',
        });
      }

      const payload = (await response.json().catch(() => ({}))) as { sid?: string };
      return {
        provider: 'twilio',
        messageId: payload.sid,
      };
    } catch (err) {
      if (err instanceof ServiceUnavailableException) {
        throw err;
      }
      this.logger.warn(
        `Twilio OTP dispatch error: ${err instanceof Error ? err.message : 'unknown error'}`,
      );
      throw new ServiceUnavailableException({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: 'Unable to reach SMS gateway. Please try again shortly.',
      });
    } finally {
      clearTimeout(timeout);
    }
  }
}
