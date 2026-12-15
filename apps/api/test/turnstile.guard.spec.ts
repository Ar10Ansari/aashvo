import { generateKeyPairSync } from 'node:crypto';
import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { TurnstileGuard } from '../src/common/guards/turnstile.guard';
import { TurnstileService } from '../src/common/guards/turnstile.service';
import { validateEnv } from '../src/infrastructure/config/env.schema';

function makeConfig(overrides: Record<string, unknown>): ConfigService<any, true> {
  return {
    get: (key: string) => overrides[key],
  } as unknown as ConfigService<any, true>;
}

function makeExecutionContext(opts: {
  action?: string;
  skipAuthenticated?: boolean;
  user?: { id: string } | null;
  headers?: Record<string, string>;
  body?: Record<string, unknown>;
  ip?: string;
}): { ctx: any; reflector: Reflector } {
  const reflector = new Reflector();
  jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(
    opts.action
      ? { action: opts.action, skipAuthenticated: opts.skipAuthenticated }
      : undefined,
  );
  const req = {
    headers: opts.headers ?? {},
    body: opts.body ?? {},
    user: opts.user ?? undefined,
    ip: opts.ip ?? '203.0.113.10',
  };
  const ctx = {
    getHandler: () => () => undefined,
    getClass: () => class Dummy {},
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  };
  return { ctx, reflector };
}

describe('Cloudflare Turnstile Guard & Server Verification', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('env validation fails closed when TURNSTILE_ENABLED=true without secret key', () => {
    const keys = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    expect(() =>
      validateEnv({
        NODE_ENV: 'staging',
        DATABASE_URL: 'postgresql://user:strong_pass@ep-test.neon.tech/aashvo_staging?sslmode=require',
        JWT_SIGNING_PRIVATE_KEY: keys.privateKey,
        JWT_SIGNING_PUBLIC_KEY: keys.publicKey,
        CORS_ALLOWED_ORIGINS: 'https://aashvo-staging.vercel.app',
        TURNSTILE_ENABLED: 'true',
      }),
    ).toThrow(/CLOUDFLARE_TURNSTILE_SECRET_KEY/);
  });

  test('passes cleanly when TURNSTILE_ENABLED=false', async () => {
    const svc = new TurnstileService(makeConfig({ TURNSTILE_ENABLED: false }));
    const { ctx, reflector } = makeExecutionContext({ action: 'register' });
    const guard = new TurnstileGuard(reflector, svc);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  test('rejects missing or malformed Turnstile token when enabled', async () => {
    const svc = new TurnstileService(
      makeConfig({
        TURNSTILE_ENABLED: true,
        CLOUDFLARE_TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
        CLOUDFLARE_TURNSTILE_ALLOWED_HOSTNAMES: 'aashvo.in',
      }),
    );
    const { ctx, reflector } = makeExecutionContext({ action: 'register', headers: {} });
    const guard = new TurnstileGuard(reflector, svc);

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(ForbiddenException);
  });

  test('verifies valid token with matching action and hostname', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        action: 'register',
        hostname: 'aashvo.in',
      }),
    } as any);

    const svc = new TurnstileService(
      makeConfig({
        TURNSTILE_ENABLED: true,
        CLOUDFLARE_TURNSTILE_SECRET_KEY: 'live_turnstile_secret_abcdef123456',
        CLOUDFLARE_TURNSTILE_ALLOWED_HOSTNAMES: 'aashvo.in,staging.aashvo.in',
      }),
    );
    const { ctx, reflector } = makeExecutionContext({
      action: 'register',
      headers: { 'x-cf-turnstile-response': 'valid-turnstile-token-payload-123' },
    });
    const guard = new TurnstileGuard(reflector, svc);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('rejects mismatched action, mismatched hostname, expired tokens, and fails closed on upstream outage', async () => {
    const svc = new TurnstileService(
      makeConfig({
        TURNSTILE_ENABLED: true,
        CLOUDFLARE_TURNSTILE_SECRET_KEY: 'live_turnstile_secret_abcdef123456',
        CLOUDFLARE_TURNSTILE_ALLOWED_HOSTNAMES: 'aashvo.in',
      }),
    );
    const { ctx, reflector } = makeExecutionContext({
      action: 'forgot_password',
      headers: { 'x-cf-turnstile-response': 'token-with-wrong-action-12345' },
    });
    const guard = new TurnstileGuard(reflector, svc);

    // 1. Mismatched action
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, action: 'register', hostname: 'aashvo.in' }),
    } as any);
    await expect(guard.canActivate(ctx)).rejects.toThrow(/action/i);

    // 2. Mismatched hostname
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, action: 'forgot_password', hostname: 'evil.example.com' }),
    } as any);
    await expect(guard.canActivate(ctx)).rejects.toThrow(/hostname/i);

    // 3. Expired or duplicate token
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: false, 'error-codes': ['timeout-or-duplicate'] }),
    } as any);
    await expect(guard.canActivate(ctx)).rejects.toThrow(/failed or expired/i);

    // 4. Upstream transport timeout / outage -> 503 fail closed
    global.fetch = jest.fn().mockRejectedValue(new Error('network timeout'));
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  test('skips Turnstile on skipAuthenticated route when JWT caller is already authenticated', async () => {
    const svc = new TurnstileService(
      makeConfig({
        TURNSTILE_ENABLED: true,
        CLOUDFLARE_TURNSTILE_SECRET_KEY: 'live_turnstile_secret_abcdef123456',
      }),
    );
    const { ctx, reflector } = makeExecutionContext({
      action: 'ai_search',
      skipAuthenticated: true,
      user: { id: 'user-123' },
    });
    const guard = new TurnstileGuard(reflector, svc);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });
});
