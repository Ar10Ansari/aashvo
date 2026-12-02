import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../../infrastructure/config/env.schema';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';

export const MAIL_DISPATCH_PORT = Symbol('AASHVO_MAIL_DISPATCH_PORT');

export interface AuthEmailPayload {
  email: string;
  fullName: string;
  rawToken: string;
  expiresAt: Date;
  actionUrl: string;
}

export interface MailDispatchPort {
  sendVerificationEmail(payload: AuthEmailPayload): Promise<void>;
  sendPasswordResetEmail(payload: AuthEmailPayload): Promise<void>;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Audit-safe mail dispatcher backed by NotificationOutbox + Resend HTTPS API.
 * Never stores plaintext verification or password-reset tokens in the database or logs.
 * When RESEND_API_KEY is configured, dispatches transactional email immediately and
 * updates outbox status to `dispatched` (or `failed`).
 */
@Injectable()
export class OutboxMailDispatchAdapter implements MailDispatchPort {
  private readonly logger = new Logger(OutboxMailDispatchAdapter.name);
  private readonly resendApiKey?: string;
  private readonly mailFrom: string;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() configService?: ConfigService<AppConfig, true>,
  ) {
    this.resendApiKey = configService?.get('RESEND_API_KEY', { infer: true }) || process.env.RESEND_API_KEY;
    this.mailFrom =
      configService?.get('MAIL_FROM', { infer: true }) ||
      process.env.MAIL_FROM ||
      'Aashvo <no-reply@aashvo.in>';
  }

  async sendVerificationEmail(payload: AuthEmailPayload): Promise<void> {
    const outbox = await this.prisma.notificationOutbox.create({
      data: {
        channel: 'email',
        templateKey: 'auth_email_verification',
        recipient: payload.email,
        payload: {
          fullName: payload.fullName,
          expiresAt: payload.expiresAt.toISOString(),
        },
        status: 'pending',
      },
    });

    const link = `${payload.actionUrl}?token=${encodeURIComponent(payload.rawToken)}`;
    const safeName = escapeHtml(payload.fullName || 'there');
    const html = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#202321;">
        <h2 style="color:#1B372A;margin-bottom:12px;">Verify your Aashvo email</h2>
        <p>Hi ${safeName},</p>
        <p>Confirm your email address to activate full marketplace messaging, inquiries, and rental workflows.</p>
        <p style="margin:24px 0;">
          <a href="${link}" style="background:#1B372A;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block;">
            Verify Email Address
          </a>
        </p>
        <p style="font-size:12px;color:#474D49;">This link expires on ${payload.expiresAt.toUTCString()}. If you did not request this, you can safely ignore it.</p>
      </div>
    `;

    await this.dispatchViaResend(outbox.id, {
      to: payload.email,
      subject: 'Verify your Aashvo email address',
      html,
    });
  }

  async sendPasswordResetEmail(payload: AuthEmailPayload): Promise<void> {
    const outbox = await this.prisma.notificationOutbox.create({
      data: {
        channel: 'email',
        templateKey: 'auth_password_reset',
        recipient: payload.email,
        payload: {
          fullName: payload.fullName,
          expiresAt: payload.expiresAt.toISOString(),
        },
        status: 'pending',
      },
    });

    const link = `${payload.actionUrl}?token=${encodeURIComponent(payload.rawToken)}`;
    const safeName = escapeHtml(payload.fullName || 'there');
    const html = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#202321;">
        <h2 style="color:#1B372A;margin-bottom:12px;">Reset your Aashvo password</h2>
        <p>Hi ${safeName},</p>
        <p>We received a request to reset your Aashvo account password.</p>
        <p style="margin:24px 0;">
          <a href="${link}" style="background:#1B372A;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block;">
            Reset Password
          </a>
        </p>
        <p style="font-size:12px;color:#474D49;">This link expires in 30 minutes (${payload.expiresAt.toUTCString()}). If you did not request a reset, no changes were made.</p>
      </div>
    `;

    await this.dispatchViaResend(outbox.id, {
      to: payload.email,
      subject: 'Reset your Aashvo password',
      html,
    });
  }

  private async dispatchViaResend(
    outboxId: string,
    email: { to: string; subject: string; html: string },
  ): Promise<void> {
    if (!this.resendApiKey) {
      return;
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.mailFrom,
          to: [email.to],
          subject: email.subject,
          html: email.html,
        }),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => `HTTP ${response.status}`);
        throw new Error(`Resend API error ${response.status}: ${errBody.slice(0, 200)}`);
      }

      await this.prisma.notificationOutbox.update({
        where: { id: outboxId },
        data: {
          status: 'dispatched',
          attempts: { increment: 1 },
          dispatchedAt: new Date(),
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Mail dispatch failure';
      this.logger.warn(`Outbox email dispatch ${outboxId} failed: ${message}`);
      await this.prisma.notificationOutbox.update({
        where: { id: outboxId },
        data: {
          status: 'failed',
          attempts: { increment: 1 },
          lastError: message.slice(0, 500),
        },
      });
    }
  }
}
