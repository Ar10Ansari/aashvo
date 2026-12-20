import {
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { AppConfig } from '../../infrastructure/config/env.schema';

interface TurnstileSiteverifyResponse {
  success: boolean;
  action?: string;
  hostname?: string;
  'error-codes'?: string[];
  challenge_ts?: string;
}

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const VERIFY_TIMEOUT_MS = 4000;

@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);
  private readonly enabled: boolean;
  private readonly secretKey: string | undefined;
  private readonly allowedHostnames: Set<string>;

  constructor(configService: ConfigService<AppConfig, true>) {
    this.enabled = configService.get('TURNSTILE_ENABLED', { infer: true });
    this.secretKey = configService.get('CLOUDFLARE_TURNSTILE_SECRET_KEY', { infer: true });
    const rawHosts = configService.get('CLOUDFLARE_TURNSTILE_ALLOWED_HOSTNAMES', { infer: true });
    this.allowedHostnames = new Set(
      (rawHosts ?? '')
        .split(',')
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean),
    );
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  async verifyToken(params: {
    token: string | undefined;
    expectedAction: string;
    remoteIp?: string | null;
  }): Promise<void> {
    if (!this.enabled) {
      return;
    }

    if (!this.secretKey) {
      throw new ServiceUnavailableException({
        code: 'TURNSTILE_MISCONFIGURED',
        message: 'Bot protection verification is currently unavailable.',
      });
    }

    const token = params.token?.trim();
    if (!token || token.length < 8 || token.length > 2048) {
      throw new ForbiddenException({
        code: 'TURNSTILE_TOKEN_MISSING',
        message: 'Human verification token is required.',
      });
    }

    const body = new URLSearchParams();
    body.set('secret', this.secretKey);
    body.set('response', token);
    body.set('idempotency_key', randomUUID());
    if (params.remoteIp) {
      body.set('remoteip', params.remoteIp);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), VERIFY_TIMEOUT_MS);

    let data: TurnstileSiteverifyResponse;
    try {
      const response = await fetch(TURNSTILE_VERIFY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: controller.signal,
      });

      if (!response.ok) {
        this.logger.warn(`Turnstile siteverify HTTP ${response.status}`);
        throw new ServiceUnavailableException({
          code: 'TURNSTILE_VERIFICATION_UNAVAILABLE',
          message: 'Unable to verify human challenge right now. Please retry.',
        });
      }

      data = (await response.json()) as TurnstileSiteverifyResponse;
    } catch (err) {
      if (err instanceof ServiceUnavailableException || err instanceof ForbiddenException) {
        throw err;
      }
      this.logger.warn(
        `Turnstile verification transport error: ${err instanceof Error ? err.name : 'unknown'}`,
      );
      throw new ServiceUnavailableException({
        code: 'TURNSTILE_VERIFICATION_UNAVAILABLE',
        message: 'Unable to verify human challenge right now. Please retry.',
      });
    } finally {
      clearTimeout(timer);
    }

    if (!data.success) {
      const codes = (data['error-codes'] ?? []).join(',') || 'verification_rejected';
      this.logger.warn(`Turnstile challenge rejected (${codes})`);
      throw new ForbiddenException({
        code: 'TURNSTILE_VERIFICATION_FAILED',
        message: 'Human verification failed or expired. Please complete the check again.',
      });
    }

    if (params.expectedAction && data.action !== params.expectedAction) {
      this.logger.warn(
        `Turnstile action mismatch: expected=${params.expectedAction} actual=${data.action ?? 'none'}`,
      );
      throw new ForbiddenException({
        code: 'TURNSTILE_ACTION_MISMATCH',
        message: 'Verification token does not match this action.',
      });
    }

    if (this.allowedHostnames.size > 0) {
      const host = data.hostname?.trim().toLowerCase() ?? '';
      if (!host || !this.allowedHostnames.has(host)) {
        this.logger.warn(`Turnstile hostname mismatch: actual=${host || 'none'}`);
        throw new ForbiddenException({
          code: 'TURNSTILE_HOSTNAME_MISMATCH',
          message: 'Verification token hostname is not permitted.',
        });
      }
    }
  }
}
