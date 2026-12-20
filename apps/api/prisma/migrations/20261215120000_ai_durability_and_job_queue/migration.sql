-- Additive, Forward-Only Migration:
-- 1. Distributed PostgreSQL sliding-window AI rate limit ledger
-- 2. Durable LangGraph checkpoint & intermediate write persistence
-- 3. Durable, idempotent background AI sync & retryable job queue

CREATE TABLE IF NOT EXISTS "ai_rate_limit_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "bucket_key" VARCHAR(160) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_rate_limit_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_ai_rate_limit_bucket_created"
  ON "ai_rate_limit_events" ("bucket_key", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "ai_graph_checkpoints" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "thread_id" VARCHAR(160) NOT NULL,
  "checkpoint_ns" VARCHAR(120) NOT NULL DEFAULT '',
  "checkpoint_id" VARCHAR(120) NOT NULL,
  "parent_checkpoint_id" VARCHAR(120),
  "checkpoint_type" VARCHAR(64) NOT NULL,
  "checkpoint_b64" TEXT NOT NULL,
  "metadata_type" VARCHAR(64) NOT NULL,
  "metadata_b64" TEXT NOT NULL,
  "metadata_json" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_graph_checkpoints_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_ai_graph_checkpoint_key"
  ON "ai_graph_checkpoints" ("thread_id", "checkpoint_ns", "checkpoint_id");

CREATE INDEX IF NOT EXISTS "idx_ai_graph_checkpoints_thread"
  ON "ai_graph_checkpoints" ("thread_id", "checkpoint_ns", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "ai_graph_writes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "thread_id" VARCHAR(160) NOT NULL,
  "checkpoint_ns" VARCHAR(120) NOT NULL DEFAULT '',
  "checkpoint_id" VARCHAR(120) NOT NULL,
  "task_id" VARCHAR(120) NOT NULL,
  "write_idx" INTEGER NOT NULL,
  "channel" VARCHAR(120) NOT NULL,
  "value_type" VARCHAR(64) NOT NULL,
  "value_b64" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_graph_writes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_ai_graph_writes_key"
  ON "ai_graph_writes" ("thread_id", "checkpoint_ns", "checkpoint_id", "task_id", "write_idx");

CREATE TABLE IF NOT EXISTS "ai_sync_jobs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "job_type" VARCHAR(48) NOT NULL,
  "entity_type" VARCHAR(48) NOT NULL,
  "entity_id" UUID,
  "dedupe_key" VARCHAR(160) NOT NULL,
  "payload" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "status" VARCHAR(32) NOT NULL DEFAULT 'pending',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 5,
  "next_run_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_error" TEXT,
  "locked_at" TIMESTAMPTZ(6),
  "completed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_sync_jobs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_ai_sync_jobs_status" CHECK (
    "status" IN ('pending', 'processing', 'completed', 'failed', 'dead_letter')
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS "ai_sync_jobs_dedupe_key_key"
  ON "ai_sync_jobs" ("dedupe_key");

CREATE INDEX IF NOT EXISTS "idx_ai_sync_jobs_poll"
  ON "ai_sync_jobs" ("status", "next_run_at");
