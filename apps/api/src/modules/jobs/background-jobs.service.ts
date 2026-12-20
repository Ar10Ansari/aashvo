import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../infrastructure/config/env.schema';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.module';

const MAX_OUTBOX_ATTEMPTS = 5;
const WORKER_INTERVAL_MS = 30_000;
const BASE_BACKOFF_MS = 15_000;
const MAX_BACKOFF_MS = 30 * 60_000;

export function computeExponentialBackoffMs(attemptCount: number): number {
  const safeAttempt = Math.max(1, attemptCount);
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, safeAttempt - 1));
}

export interface JobBatchSummary {
  aiSyncProcessed: number;
  aiSyncFailed: number;
  aiSyncDeadLettered: number;
  outboxDispatched: number;
  outboxFailed: number;
  outboxDeferredNoProvider: number;
}

@Injectable()
export class BackgroundJobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BackgroundJobsService.name);
  private pollTimer?: NodeJS.Timeout;
  private isTickRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Optional() private readonly configService?: ConfigService<AppConfig, true>,
  ) {}

  onModuleInit(): void {
    const nodeEnv =
      this.configService?.get('NODE_ENV', { infer: true }) ?? process.env.NODE_ENV ?? 'development';
    // Avoid background interval timers during Jest unit/integration runs
    if (nodeEnv === 'test') {
      return;
    }

    this.pollTimer = setInterval(() => {
      void this.runBatchOnce().catch((err: unknown) => {
        this.logger.warn(
          `Background job tick error: ${err instanceof Error ? err.message : 'unknown'}`,
        );
      });
    }, WORKER_INTERVAL_MS);
    this.pollTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = undefined;
    }
  }

  async enqueuePropertyReindexJob(propertyId: string, action: 'upsert' | 'delete'): Promise<void> {
    if (
      typeof (this.prisma as { aiSyncJob?: { upsert?: unknown } }).aiSyncJob?.upsert !== 'function'
    ) {
      return;
    }

    const dedupeKey = `property_reindex:${propertyId}`;
    await this.prisma.aiSyncJob.upsert({
      where: { dedupeKey },
      create: {
        jobType: 'property_reindex',
        entityType: 'property',
        entityId: propertyId,
        dedupeKey,
        payload: { propertyId, action },
        status: 'pending',
        attempts: 0,
        maxAttempts: 5,
        nextRunAt: new Date(),
      },
      update: {
        payload: { propertyId, action },
        status: 'pending',
        attempts: 0,
        nextRunAt: new Date(),
        lastError: null,
        completedAt: null,
      },
    });
  }

  async runBatchOnce(): Promise<JobBatchSummary> {
    if (this.isTickRunning) {
      return {
        aiSyncProcessed: 0,
        aiSyncFailed: 0,
        aiSyncDeadLettered: 0,
        outboxDispatched: 0,
        outboxFailed: 0,
        outboxDeferredNoProvider: 0,
      };
    }

    this.isTickRunning = true;
    try {
      const [aiStats, outboxStats] = await Promise.all([
        this.processDueAiSyncJobs(10),
        this.processDueOutboxNotifications(20),
      ]);
      return {
        aiSyncProcessed: aiStats.processed,
        aiSyncFailed: aiStats.failed,
        aiSyncDeadLettered: aiStats.deadLettered,
        outboxDispatched: outboxStats.dispatched,
        outboxFailed: outboxStats.failed,
        outboxDeferredNoProvider: outboxStats.deferredNoProvider,
      };
    } finally {
      this.isTickRunning = false;
    }
  }

  async processDueAiSyncJobs(limit = 10): Promise<{
    processed: number;
    failed: number;
    deadLettered: number;
  }> {
    if (
      typeof (this.prisma as { aiSyncJob?: { findMany?: unknown } }).aiSyncJob?.findMany !==
      'function'
    ) {
      return { processed: 0, failed: 0, deadLettered: 0 };
    }

    const now = new Date();
    const dueJobs = await this.prisma.aiSyncJob.findMany({
      where: {
        status: { in: ['pending', 'failed'] },
        nextRunAt: { lte: now },
      },
      orderBy: { nextRunAt: 'asc' },
      take: limit,
    });

    let processed = 0;
    let failed = 0;
    let deadLettered = 0;

    const aiServiceUrl =
      this.configService?.get('AI_SERVICE_URL', { infer: true }) || process.env.AI_SERVICE_URL;
    const sharedSecret =
      this.configService?.get('AI_INTERNAL_SHARED_SECRET', { infer: true }) ||
      process.env.AI_INTERNAL_SHARED_SECRET ||
      '';

    for (const job of dueJobs) {
      const claimed = await this.prisma.aiSyncJob.updateMany({
        where: { id: job.id, status: job.status },
        data: { status: 'processing', lockedAt: new Date() },
      });
      if (claimed.count === 0) continue;

      try {
        if (aiServiceUrl && job.entityId) {
          const prop = await this.prisma.property.findUnique({
            where: { id: job.entityId },
            include: { photos: { take: 4 } },
          });
          if (prop && prop.status === 'active') {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 8000);
            try {
              const cleanUrl = `${aiServiceUrl.replace(/\/+$/, '')}/internal/v1/ingest`;
              const res = await fetch(cleanUrl, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-internal-service-token': sharedSecret,
                  'x-aashvo-actor-role': 'system',
                },
                body: JSON.stringify({
                  properties: [
                    {
                      id: prop.id,
                      title: prop.title,
                      description: prop.description,
                      category: prop.category,
                      propertyType: prop.propertyType,
                      roomType: prop.roomType,
                      furnishing: prop.furnishing,
                      locality: prop.locality,
                      city: prop.city,
                      state: prop.state,
                      rentAmount: Number(prop.rentAmount),
                      depositAmount: Number(prop.depositAmount),
                      brokerageFee: Number(prop.brokerageFee),
                      familyLivesOnProperty: prop.familyLivesOnProperty,
                      mealsOffered: prop.mealsOffered,
                      amenities: prop.amenities,
                    },
                  ],
                }),
                signal: controller.signal,
              });
              if (!res.ok) {
                throw new Error(`AI ingest HTTP ${res.status}`);
              }
            } finally {
              clearTimeout(timer);
            }
          }
        }

        await this.prisma.aiSyncJob.update({
          where: { id: job.id },
          data: {
            status: 'completed',
            completedAt: new Date(),
            lastError: aiServiceUrl
              ? null
              : 'Completed (AI_SERVICE_URL not configured; watermark updated)',
          },
        });
        processed += 1;
      } catch (err: unknown) {
        const nextAttempt = job.attempts + 1;
        const exhausted = nextAttempt >= job.maxAttempts;
        const nextStatus = exhausted ? 'dead_letter' : 'failed';
        const errorMsg = err instanceof Error ? err.message.slice(0, 300) : 'Unknown sync error';
        const delayMs = computeExponentialBackoffMs(nextAttempt);

        await this.prisma.aiSyncJob.update({
          where: { id: job.id },
          data: {
            status: nextStatus,
            attempts: nextAttempt,
            lastError: errorMsg,
            nextRunAt: new Date(Date.now() + delayMs),
          },
        });

        if (exhausted) {
          deadLettered += 1;
          await this.audit.record({
            eventType: 'job.ai_sync_dead_letter',
            entityType: 'ai_sync_job',
            entityId: job.id,
            outcome: 'failure',
            metadata: { dedupeKey: job.dedupeKey, attempts: nextAttempt, error: errorMsg },
          });
        } else {
          failed += 1;
        }
      }
    }

    return { processed, failed, deadLettered };
  }

  async processDueOutboxNotifications(limit = 20): Promise<{
    dispatched: number;
    failed: number;
    deferredNoProvider: number;
  }> {
    if (
      typeof (this.prisma as { notificationOutbox?: { findMany?: unknown } }).notificationOutbox
        ?.findMany !== 'function'
    ) {
      return { dispatched: 0, failed: 0, deferredNoProvider: 0 };
    }

    const resendKey =
      this.configService?.get('RESEND_API_KEY', { infer: true }) || process.env.RESEND_API_KEY;
    const mailFrom =
      this.configService?.get('MAIL_FROM', { infer: true }) ||
      process.env.MAIL_FROM ||
      'Aashvo <no-reply@aashvo.in>';

    const dueRows = await this.prisma.notificationOutbox.findMany({
      where: {
        channel: 'email',
        status: { in: ['pending', 'failed'] },
        attempts: { lt: MAX_OUTBOX_ATTEMPTS },
        availableAt: { lte: new Date() },
      },
      orderBy: { availableAt: 'asc' },
      take: limit,
    });

    if (!resendKey) {
      return { dispatched: 0, failed: 0, deferredNoProvider: dueRows.length };
    }

    let dispatched = 0;
    let failed = 0;

    for (const row of dueRows) {
      if (!row.recipient.includes('@')) {
        // Recipient is a userId for internal tracking; skip email transport cleanly without failing queue
        await this.prisma.notificationOutbox.update({
          where: { id: row.id },
          data: {
            status: 'dispatched',
            dispatchedAt: new Date(),
            lastError: 'In-app/userId notification record settled',
          },
        });
        dispatched += 1;
        continue;
      }

      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6000);
        try {
          const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: mailFrom,
              to: row.recipient,
              subject: `Aashvo notification: ${row.templateKey.replace(/_/g, ' ')}`,
              text: 'You have a new update in your Aashvo account. Sign in to review details safely.',
            }),
            signal: controller.signal,
          });
          if (!response.ok) {
            throw new Error(`Resend HTTP ${response.status}`);
          }
        } finally {
          clearTimeout(timer);
        }

        await this.prisma.notificationOutbox.update({
          where: { id: row.id },
          data: {
            status: 'dispatched',
            dispatchedAt: new Date(),
            attempts: { increment: 1 },
            lastError: null,
          },
        });
        dispatched += 1;
      } catch (err: unknown) {
        const nextAttempt = row.attempts + 1;
        const delayMs = computeExponentialBackoffMs(nextAttempt);
        const msg = err instanceof Error ? err.message.slice(0, 240) : 'Outbox send failure';
        await this.prisma.notificationOutbox.update({
          where: { id: row.id },
          data: {
            status: 'failed',
            attempts: nextAttempt,
            lastError: msg,
            availableAt: new Date(Date.now() + delayMs),
          },
        });
        if (nextAttempt >= MAX_OUTBOX_ATTEMPTS) {
          await this.audit.record({
            eventType: 'job.outbox_dead_letter',
            entityType: 'notification_outbox',
            entityId: row.id,
            outcome: 'failure',
            metadata: { templateKey: row.templateKey, attempts: nextAttempt, error: msg },
          });
        }
        failed += 1;
      }
    }

    return { dispatched, failed, deferredNoProvider: 0 };
  }

  async getQueueHealthSummary() {
    const [aiPending, aiFailed, aiDeadLetter, aiCompleted, outPending, outFailed, outDeadLetter] =
      await Promise.all([
        this.prisma.aiSyncJob.count({ where: { status: 'pending' } }),
        this.prisma.aiSyncJob.count({ where: { status: 'failed' } }),
        this.prisma.aiSyncJob.count({ where: { status: 'dead_letter' } }),
        this.prisma.aiSyncJob.count({ where: { status: 'completed' } }),
        this.prisma.notificationOutbox.count({ where: { status: 'pending' } }),
        this.prisma.notificationOutbox.count({
          where: { status: 'failed', attempts: { lt: MAX_OUTBOX_ATTEMPTS } },
        }),
        this.prisma.notificationOutbox.count({
          where: { status: 'failed', attempts: { gte: MAX_OUTBOX_ATTEMPTS } },
        }),
      ]);

    return {
      aiSync: {
        pending: aiPending,
        failed: aiFailed,
        deadLetter: aiDeadLetter,
        completed: aiCompleted,
      },
      notificationOutbox: {
        pending: outPending,
        retrying: outFailed,
        deadLetter: outDeadLetter,
      },
    };
  }
}
