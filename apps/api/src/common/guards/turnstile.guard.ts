import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../../modules/users/users.types';
import { TURNSTILE_ACTION_KEY, type TurnstileActionMetadata } from './turnstile.decorator';
import { TurnstileService } from './turnstile.service';

@Injectable()
export class TurnstileGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly turnstileService: TurnstileService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.turnstileService.isEnabled) {
      return true;
    }

    const meta = this.reflector.getAllAndOverride<TurnstileActionMetadata | undefined>(
      TURNSTILE_ACTION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!meta) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser; body?: Record<string, unknown> }>();

    if (meta.skipAuthenticated && request.user?.id) {
      return true;
    }

    const headerToken = request.headers['x-cf-turnstile-response'];
    const rawHeader = Array.isArray(headerToken) ? headerToken[0] : headerToken;
    const bodyToken =
      typeof request.body?.cfTurnstileResponse === 'string'
        ? request.body.cfTurnstileResponse
        : typeof request.body?.turnstileToken === 'string'
          ? request.body.turnstileToken
          : undefined;

    await this.turnstileService.verifyToken({
      token: rawHeader ?? bodyToken,
      expectedAction: meta.action,
      remoteIp: request.ip ?? null,
    });

    return true;
  }
}
