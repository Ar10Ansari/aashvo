import { ForbiddenException } from '@nestjs/common';
import { BoundedLruCache } from '../src/common/utils/bounded-lru-cache';
import {
  BackgroundJobsService,
  computeExponentialBackoffMs,
} from '../src/modules/jobs/background-jobs.service';
import { ConnectService } from '../src/modules/connect/connect.service';

describe('Phases 7 & 8: Bounded LRU Cache, Durable Background Jobs & Connect Insights', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('BoundedLruCache evicts least-recently-used entry, promotes hot reads, and expires stale TTL items', async () => {
    const cache = new BoundedLruCache<string, string>(2, 80);
    cache.set('k1', 'v1');
    cache.set('k2', 'v2');
    // Touch k1 so k2 becomes least-recently-used
    expect(cache.get('k1')).toBe('v1');
    cache.set('k3', 'v3');
    expect(cache.get('k2')).toBeUndefined();
    expect(cache.get('k1')).toBe('v1');
    expect(cache.get('k3')).toBe('v3');

    await new Promise((r) => setTimeout(r, 95));
    expect(cache.get('k1')).toBeUndefined();
  });

  test('BackgroundJobsService enqueues idempotent property sync jobs, backs off on error, and dead-letters after maxAttempts', async () => {
    expect(computeExponentialBackoffMs(1)).toBe(15_000);
    expect(computeExponentialBackoffMs(2)).toBe(30_000);
    expect(computeExponentialBackoffMs(10)).toBe(1_800_000);

    const jobRow = {
      id: 'job-1',
      jobType: 'property_reindex',
      entityType: 'property',
      entityId: 'prop-1',
      dedupeKey: 'property_reindex:prop-1',
      payload: { propertyId: 'prop-1', action: 'upsert' },
      status: 'pending',
      attempts: 4,
      maxAttempts: 5,
    };

    const prismaMock: any = {
      aiSyncJob: {
        upsert: jest.fn(async () => jobRow),
        findMany: jest.fn(async () => [jobRow]),
        updateMany: jest.fn(async () => ({ count: 1 })),
        update: jest.fn(async () => ({})),
        count: jest.fn(async () => 0),
      },
      property: {
        findUnique: jest.fn(async () => ({
          id: 'prop-1',
          status: 'active',
          title: 'Room',
          description: 'Clean room',
          category: 'flats_rooms',
          propertyType: 'apartment',
          roomType: 'private_room',
          furnishing: 'fully_furnished',
          locality: 'DLF 2',
          city: 'Gurugram',
          state: 'Haryana',
          rentAmount: 18000,
          depositAmount: 36000,
          brokerageFee: 0,
          familyLivesOnProperty: false,
          mealsOffered: 'none',
          amenities: ['WiFi'],
        })),
      },
      notificationOutbox: {
        findMany: jest.fn(async () => []),
        count: jest.fn(async () => 0),
      },
    };
    const auditMock = { record: jest.fn(async () => undefined) };
    const cfgMock = {
      get: (key: string) => {
        if (key === 'AI_SERVICE_URL') return 'https://ai.internal.test';
        if (key === 'AI_INTERNAL_SHARED_SECRET') return 'secret_32_characters_long_for_tests_1234';
        return undefined;
      },
    };

    const service = new BackgroundJobsService(prismaMock, auditMock as any, cfgMock as any);
    await service.enqueuePropertyReindexJob('prop-1', 'upsert');
    expect(prismaMock.aiSyncJob.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { dedupeKey: 'property_reindex:prop-1' },
      }),
    );

    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503 } as any);
    const res = await service.processDueAiSyncJobs(5);
    expect(res.deadLettered).toBe(1);
    expect(prismaMock.aiSyncJob.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'job-1' },
        data: expect.objectContaining({ status: 'dead_letter', attempts: 5 }),
      }),
    );
    expect(auditMock.record).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'job.ai_sync_dead_letter' }),
    );
  });

  test('NotificationOutbox defers cleanly without RESEND_API_KEY and retries with backoff when provider fails', async () => {
    const outboxRow = {
      id: 'out-1',
      channel: 'email',
      templateKey: 'inquiry_received',
      recipient: 'tenant@example.com',
      attempts: 0,
    };
    const prismaMock: any = {
      aiSyncJob: { findMany: jest.fn(async () => []) },
      notificationOutbox: {
        findMany: jest.fn(async () => [outboxRow]),
        update: jest.fn(async () => ({})),
      },
    };
    const auditMock = { record: jest.fn(async () => undefined) };

    const deferredSvc = new BackgroundJobsService(prismaMock, auditMock as any, {
      get: () => undefined,
    } as any);
    const deferred = await deferredSvc.processDueOutboxNotifications(10);
    expect(deferred.deferredNoProvider).toBe(1);
    expect(prismaMock.notificationOutbox.update).not.toHaveBeenCalled();

    const retryingSvc = new BackgroundJobsService(prismaMock, auditMock as any, {
      get: (k: string) => (k === 'RESEND_API_KEY' ? 're_test_key' : undefined),
    } as any);
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500 } as any);
    const retried = await retryingSvc.processDueOutboxNotifications(10);
    expect(retried.failed).toBe(1);
    expect(prismaMock.notificationOutbox.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'out-1' },
        data: expect.objectContaining({ status: 'failed', attempts: 1 }),
      }),
    );
  });

  test('ConnectService.getCandidateInsights preserves 7-dimension deterministic scoring, enforces blocks, and flags UPI scam phrasing', async () => {
    const prismaMock: any = {
      userBlock: { findFirst: jest.fn(async () => null) },
      flatmateProfile: {
        findUnique: jest.fn(async () => ({
          userId: 'u1',
          city: 'Bengaluru',
          state: 'Karnataka',
          country: 'India',
          targetLocalities: ['Indiranagar'],
          budgetMin: 12000,
          budgetMax: 22000,
          moveInDate: 'Immediate',
          moveInFlexible: true,
          foodHabit: 'Vegetarian',
          sleepRoutine: 'Early Bird',
          cleanliness: 'Spotless',
          smoking: 'No',
          drinking: 'No',
          petFriendly: true,
          socialLifestyle: 'Balanced',
          wfhHabits: 'Hybrid',
          interests: ['Running', 'Cooking'],
          verified: true,
        })),
        findFirst: jest.fn(async () => ({
          userId: 'u2',
          city: 'Bengaluru',
          state: 'Karnataka',
          country: 'India',
          targetLocalities: ['Indiranagar'],
          budgetMin: 14000,
          budgetMax: 20000,
          moveInDate: 'Immediate',
          moveInFlexible: true,
          foodHabit: 'Non-Vegetarian',
          sleepRoutine: 'Night Owl',
          cleanliness: 'Spotless',
          smoking: 'No',
          drinking: 'No',
          petFriendly: true,
          socialLifestyle: 'Balanced',
          wfhHabits: 'Hybrid',
          interests: ['Running', 'Coffee'],
          profile: { fullName: 'Aarav Sharma' },
        })),
      },
      userMatchingPreference: { findUnique: jest.fn(async () => null) },
      flatmateMatch: {
        findUnique: jest.fn(async () => ({ user1Id: 'u1', user2Id: 'u2', status: 'active' })),
        update: jest.fn(async () => ({})),
      },
      matchMessage: {
        create: jest.fn(async ({ data }: any) => ({
          id: 'm1',
          matchId: data.matchId,
          senderId: data.senderId,
          content: data.content,
          createdAt: new Date(),
        })),
      },
      notificationOutbox: { create: jest.fn(async () => ({})) },
      $transaction: jest.fn(async (fn: any) => fn(prismaMock)),
    };

    const connectSvc = new ConnectService(prismaMock, { record: jest.fn() } as any);
    const insights = await connectSvc.getCandidateInsights('u1', 'u2');
    expect(insights.overallScore).toBeGreaterThan(50);
    expect(insights.tradeoffs.some((t) => t.includes('Sleep schedule differs'))).toBe(true);
    expect(insights.icebreakers[0]).toContain('Running');

    // Enforce block check
    prismaMock.userBlock.findFirst.mockResolvedValueOnce({ id: 'blk-1' });
    await expect(connectSvc.getCandidateInsights('u1', 'u2')).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    // Scam nudge returned when UPI/token money appears in message
    const sent = await connectSvc.sendMessage('u1', 'match-1', {
      content: 'Send token money via UPI before visiting',
    });
    expect((sent as any).safetyWarning).toMatch(/Never transfer token money/i);
  });
});
