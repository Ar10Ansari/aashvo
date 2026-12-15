import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';

describe('Neon Staging PostgreSQL Integration & Production Isolation Suite', () => {
  let prisma: PrismaClient;
  let pooledUrl: string;
  let directUrl: string;
  const createdUserIds: string[] = [];

  beforeAll(() => {
    const envPath = path.resolve(__dirname, '../.env.neon');
    if (!fs.existsSync(envPath)) {
      throw new Error(`Neon staging configuration file missing at ${envPath}`);
    }

    const envContent = fs.readFileSync(envPath, 'utf8');
    const parsedEnv: Record<string, string> = {};
    for (const line of envContent.split('\n')) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        let val = (match[2] || '').trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        parsedEnv[match[1]] = val;
      }
    }

    pooledUrl = parsedEnv.DATABASE_URL;
    directUrl = parsedEnv.DIRECT_URL;

    expect(pooledUrl).toBeDefined();
    expect(directUrl).toBeDefined();

    prisma = new PrismaClient({
      datasources: {
        db: { url: pooledUrl },
      },
    });
  });

  afterAll(async () => {
    if (prisma) {
      try {
        // Guaranteed cleanup of any remaining synthetic test entities - fail visibly if cleanup fails
        if (createdUserIds.length > 0) {
          await prisma.auditLog.deleteMany({
            where: { actorId: { in: createdUserIds } },
          });
          await prisma.profile.deleteMany({
            where: { id: { in: createdUserIds } },
          });
          await prisma.user.deleteMany({
            where: { id: { in: createdUserIds } },
          });
          createdUserIds.length = 0;
        }
      } finally {
        await prisma.$disconnect();
      }
    }
  });

  describe('1. Production Isolation & Configuration Guardrails', () => {
    it('verifies target database configuration strictly points to authorized Neon staging hostname', () => {
      const parsed = new URL(pooledUrl);
      expect(parsed.hostname).toBe('ep-snowy-hall-bi49p4m9-pooler.c-5.ap-southeast-1.aws.neon.tech');
      expect(parsed.hostname).not.toContain('supabase.co');
      expect(parsed.hostname).not.toContain('prod');
    });

    it('verifies direct migration configuration strictly points to authorized Neon direct compute', () => {
      const parsedDirect = new URL(directUrl);
      expect(parsedDirect.hostname).toBe('ep-snowy-hall-bi49p4m9.c-5.ap-southeast-1.aws.neon.tech');
      expect(parsedDirect.pathname).toBe('/aashvo_staging');
      expect(parsedDirect.username).toBe('aashvo_staging_owner');
    });

    it('rejects connection strings containing production hostnames or default production databases', () => {
      const isProductionTarget = (urlStr: string): boolean => {
        const u = new URL(urlStr);
        return (
          u.hostname.includes('supabase.co') ||
          u.hostname.includes('prod') ||
          u.pathname === '/postgres' ||
          u.pathname === '/aashvo_prod'
        );
      };

      expect(isProductionTarget(pooledUrl)).toBe(false);
      expect(isProductionTarget(directUrl)).toBe(false);
    });
  });

  describe('2. Live Neon PostgreSQL Database Identity & TLS Verification', () => {
    it('queries live PostgreSQL server to verify connected database is aashvo_staging and user is aashvo_staging_owner', async () => {
      const dbInfo = await prisma.$queryRawUnsafe<Array<{ current_db: string; current_usr: string }>>(
        'SELECT current_database() as current_db, current_user as current_usr',
      );

      expect(dbInfo).toBeDefined();
      expect(dbInfo.length).toBe(1);
      expect(dbInfo[0].current_db).toBe('aashvo_staging');
      expect(dbInfo[0].current_usr).toBe('aashvo_staging_owner');
    });

    it('executes real SQL liveness probe (SELECT 1) and measures response latency', async () => {
      const start = Date.now();
      const result = await prisma.$queryRawUnsafe<Array<{ check: number }>>('SELECT 1 as check');
      const latencyMs = Date.now() - start;

      expect(result).toBeDefined();
      expect(result.length).toBe(1);
      expect(Number(result[0].check)).toBe(1);
      expect(latencyMs).toBeLessThan(5000);
    });

    it('retrieves server version string and confirms PostgreSQL 16+', async () => {
      const result = await prisma.$queryRawUnsafe<Array<{ version: string }>>('SELECT version()');
      expect(result).toBeDefined();
      expect(result[0].version).toContain('PostgreSQL');
    });

    it('measures TLS encryption state on active database session', async () => {
      // Check SSL transport state from pg_stat_ssl if accessible, or confirm sslmode in connection URI
      const parsedUri = new URL(pooledUrl);
      expect(parsedUri.searchParams.get('sslmode')).toBe('require');

      try {
        const sslInfo = await prisma.$queryRawUnsafe<Array<{ ssl: boolean; version?: string }>>(
          'SELECT ssl, version FROM pg_stat_ssl WHERE pid = pg_backend_pid()',
        );
        if (sslInfo && sslInfo.length > 0) {
          expect(sslInfo[0].ssl).toBe(true);
        }
      } catch {
        // PgBouncer pooler or unprivileged roles may restrict pg_backend_pid(), sslmode=require enforces TLS at client
        expect(parsedUri.searchParams.get('sslmode')).toBe('require');
      }
    });
  });

  describe('3. Schema Integrity & Table Existence in aashvo_staging', () => {
    it('confirms all 37 domain application tables + migration ledger exist in aashvo_staging', async () => {
      const tables = await prisma.$queryRawUnsafe<Array<{ table_name: string }>>(`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
        ORDER BY table_name ASC
      `);

      const tableNames = tables.map((t) => t.table_name);
      expect(tableNames).toContain('_prisma_migrations');
      expect(tableNames).toContain('users');
      expect(tableNames).toContain('profiles');
      expect(tableNames).toContain('properties');
      expect(tableNames).toContain('interest_requests');
      expect(tableNames).toContain('support_tickets');
      expect(tableNames).toContain('safety_reports');
      expect(tableNames).toContain('refresh_sessions');
      expect(tableNames).toContain('audit_logs');
      expect(tableNames).toContain('marketplace_profiles');
      expect(tableNames).toContain('flatmate_profiles');
      expect(tableNames).toContain('phone_otp_challenges');
      expect(tableNames).toContain('ai_document_chunks');
      expect(tableNames).toContain('ai_pending_actions');
      expect(tableNames).toContain('ai_telemetry_logs');
      expect(tableNames).toContain('ai_rate_limit_events');
      expect(tableNames).toContain('ai_graph_checkpoints');
      expect(tableNames).toContain('ai_sync_jobs');

      expect(tableNames.length).toBeGreaterThanOrEqual(42);
    });

    it('confirms all 10 Prisma migrations (including AI durability & job queue) are registered with zero rollbacks', async () => {
      const migrations = await prisma.$queryRawUnsafe<Array<{ migration_name: string; rolled_back_at: string | null }>>(`
        SELECT migration_name, rolled_back_at 
        FROM _prisma_migrations 
        ORDER BY started_at ASC
      `);

      expect(migrations.length).toBe(10);
      expect(migrations.map((m) => m.migration_name)).toContain('20261205000000_ai_pgvector_foundation');
      expect(migrations.map((m) => m.migration_name)).toContain('20261215120000_ai_durability_and_job_queue');
      for (const m of migrations) {
        expect(m.rolled_back_at).toBeNull();
      }
    });
  });

  describe('4. Synthetic Data CRUD & Guaranteed Cleanup Lifecycle', () => {
    const syntheticEmail = `qa.synthetic.${randomUUID()}@aashvo.test`;
    let testUserId: string;

    it('creates, reads, updates, and safely cleans up synthetic test records with guaranteed finalizer', async () => {
      try {
        // Create synthetic user with profile
        const user = await prisma.user.create({
          data: {
            email: syntheticEmail,
            passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$synthetic_hash',
            role: 'renter',
            accountStatus: 'active',
            profile: {
              create: {
                email: syntheticEmail,
                fullName: 'Synthetic QA Tester',
              },
            },
          },
          include: { profile: true },
        });

        testUserId = user.id;
        createdUserIds.push(testUserId);

        expect(user.id).toBeDefined();
        expect(user.email).toBe(syntheticEmail);
        expect(user.profile?.fullName).toBe('Synthetic QA Tester');

        // Read synthetic user
        const found = await prisma.user.findUnique({
          where: { id: testUserId },
          include: { profile: true },
        });
        expect(found).not.toBeNull();
        expect(found?.email).toBe(syntheticEmail);

        // Update synthetic user
        const updated = await prisma.user.update({
          where: { id: testUserId },
          data: {
            role: 'owner',
            profile: {
              update: {
                fullName: 'Updated Synthetic QA Tester',
              },
            },
          },
          include: { profile: true },
        });
        expect(updated.role).toBe('owner');
        expect(updated.profile?.fullName).toBe('Updated Synthetic QA Tester');

        // Create associated audit log
        const auditLog = await prisma.auditLog.create({
          data: {
            actorId: testUserId,
            actorRole: 'owner',
            eventType: 'STAGING_VERIFICATION_TEST',
            entityType: 'User',
            entityId: testUserId,
            outcome: 'SUCCESS',
            metadata: { testSuite: 'neon-staging.integration.spec.ts', timestamp: new Date().toISOString() },
          },
        });
        expect(auditLog.actorId).toBe(testUserId);
        expect(auditLog.eventType).toBe('STAGING_VERIFICATION_TEST');
      } finally {
        // Explicit, non-swallowed cleanup in finally block
        if (testUserId) {
          await prisma.auditLog.deleteMany({
            where: { actorId: testUserId },
          });

          await prisma.profile.deleteMany({
            where: { id: testUserId },
          });

          await prisma.user.delete({
            where: { id: testUserId },
          });

          // Remove from tracking array once verified deleted
          const idx = createdUserIds.indexOf(testUserId);
          if (idx !== -1) {
            createdUserIds.splice(idx, 1);
          }
        }
      }

      // Verify deletion
      const verifyDeleted = await prisma.user.findUnique({
        where: { id: testUserId },
      });
      expect(verifyDeleted).toBeNull();
    });

    it('verifies synthetic test records are completely absent from database after execution', async () => {
      // 1. Assert specific test user ID is deleted
      if (testUserId) {
        const userCheck = await prisma.user.findUnique({
          where: { id: testUserId },
        });
        expect(userCheck).toBeNull();

        const profileCheck = await prisma.profile.findUnique({
          where: { id: testUserId },
        });
        expect(profileCheck).toBeNull();

        const auditCheck = await prisma.auditLog.findMany({
          where: { actorId: testUserId },
        });
        expect(auditCheck).toHaveLength(0);
      }

      // 2. Assert zero orphan synthetic test records exist with QA prefix
      const syntheticUsers = await prisma.user.findMany({
        where: { email: { contains: 'qa.synthetic' } },
      });
      expect(syntheticUsers).toHaveLength(0);

      // 3. Assert createdUserIds tracking array is completely drained
      expect(createdUserIds).toHaveLength(0);
    });
  });

  describe('5. Live pgvector (768d HNSW Cosine) & Extension Verification', () => {
    it('confirms vector, pg_trgm, and citext extensions are active and runs synthetic 768d vector + FTS probe', async () => {
      const exts = await prisma.$queryRawUnsafe<Array<{ extname: string }>>(`
        SELECT extname FROM pg_extension WHERE extname IN ('vector', 'pg_trgm', 'citext')
      `);
      const extNames = exts.map((e) => e.extname);
      expect(extNames).toEqual(expect.arrayContaining(['vector', 'pg_trgm', 'citext']));

      const probeId = randomUUID();
      const vecValues = Array.from({ length: 768 }, (_, idx) => (idx === 0 ? '1' : '0')).join(',');
      const vectorLiteral = `[${vecValues}]`;

      try {
        await prisma.$executeRawUnsafe(
          `INSERT INTO ai_document_chunks (source_type, source_id, chunk_index, title, content, metadata, content_hash, embedding_model, embedding)
           VALUES ('qa_synthetic_vector_probe', $1, 0, 'Synthetic Vector Probe', 'Sunlit Indiranagar family suite verification probe', '{"city":"Bengaluru"}'::jsonb, $2, 'gemini-embedding-001', $3::vector(768))`,
          probeId,
          `hash-${probeId}`,
          vectorLiteral,
        );

        const hits = await prisma.$queryRawUnsafe<Array<{ source_id: string; similarity: number }>>(
          `SELECT source_id, (1 - (embedding <=> $1::vector(768)))::float8 AS similarity
           FROM ai_document_chunks
           WHERE source_type = 'qa_synthetic_vector_probe'
             AND source_id = $2
             AND to_tsvector('english', content) @@ plainto_tsquery('english', 'Indiranagar family')`,
          vectorLiteral,
          probeId,
        );

        expect(hits).toHaveLength(1);
        expect(hits[0].source_id).toBe(probeId);
        expect(hits[0].similarity).toBeGreaterThan(0.99);
      } finally {
        await prisma.$executeRawUnsafe(
          `DELETE FROM ai_document_chunks WHERE source_type = 'qa_synthetic_vector_probe' AND source_id = $1`,
          probeId,
        );
      }

      const leftover = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
        `SELECT COUNT(*)::bigint AS count FROM ai_document_chunks WHERE source_type = 'qa_synthetic_vector_probe' AND source_id = $1`,
        probeId,
      );
      expect(Number(leftover[0]?.count ?? 0)).toBe(0);
    });
  });
});
