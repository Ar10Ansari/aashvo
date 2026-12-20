-- AASHVO AI & pgvector Foundation Migration (Forward-Only, Idempotent)
-- Enables vector (pgvector) & pg_trgm extensions and adds AI chunk index,
-- human-in-the-loop pending action ledger, and observability telemetry logs.

CREATE EXTENSION IF NOT EXISTS "vector";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

CREATE TABLE IF NOT EXISTS "ai_document_chunks" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "source_type" VARCHAR(40) NOT NULL,
  "source_id" VARCHAR(120) NOT NULL,
  "chunk_index" INTEGER NOT NULL DEFAULT 0,
  "title" VARCHAR(240) NOT NULL,
  "content" TEXT NOT NULL,
  "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "content_hash" VARCHAR(64) NOT NULL,
  "embedding_model" VARCHAR(64) NOT NULL DEFAULT 'gemini-embedding-001',
  "embedding" vector(768),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_document_chunks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_ai_chunks_source_chunk"
  ON "ai_document_chunks" ("source_type", "source_id", "chunk_index");

CREATE INDEX IF NOT EXISTS "idx_ai_chunks_source_type"
  ON "ai_document_chunks" ("source_type", "source_id");

CREATE INDEX IF NOT EXISTS "idx_ai_chunks_metadata_gin"
  ON "ai_document_chunks" USING GIN ("metadata");

CREATE INDEX IF NOT EXISTS "idx_ai_chunks_fts_gin"
  ON "ai_document_chunks" USING GIN (to_tsvector('english', "content"));

CREATE INDEX IF NOT EXISTS "idx_ai_chunks_embedding_hnsw"
  ON "ai_document_chunks" USING hnsw ("embedding" vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE TABLE IF NOT EXISTS "ai_pending_actions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "workflow_type" VARCHAR(48) NOT NULL,
  "target_entity_type" VARCHAR(48) NOT NULL,
  "target_entity_id" UUID,
  "requested_by" UUID,
  "thread_id" VARCHAR(120),
  "status" VARCHAR(32) NOT NULL DEFAULT 'pending_approval',
  "proposed_payload" JSONB NOT NULL,
  "diff_summary" TEXT NOT NULL,
  "confidence_score" DECIMAL(4, 3) NOT NULL DEFAULT 0.000,
  "citations" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "reviewer_id" UUID,
  "review_note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_at" TIMESTAMPTZ(6),
  "expires_at" TIMESTAMPTZ(6),
  CONSTRAINT "ai_pending_actions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_ai_pending_action_status" CHECK (
    "status" IN ('pending_approval', 'approved', 'rejected', 'expired', 'executed')
  )
);

CREATE INDEX IF NOT EXISTS "idx_ai_pending_actions_target"
  ON "ai_pending_actions" ("target_entity_type", "target_entity_id", "status");

CREATE INDEX IF NOT EXISTS "idx_ai_pending_actions_requester"
  ON "ai_pending_actions" ("requested_by", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "ai_telemetry_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "request_id" VARCHAR(64) NOT NULL,
  "feature" VARCHAR(48) NOT NULL,
  "model" VARCHAR(64) NOT NULL,
  "user_id" UUID,
  "input_tokens" INTEGER NOT NULL DEFAULT 0,
  "output_tokens" INTEGER NOT NULL DEFAULT 0,
  "embedding_tokens" INTEGER NOT NULL DEFAULT 0,
  "estimated_cost_usd" DECIMAL(10, 6) NOT NULL DEFAULT 0.000000,
  "latency_ms" INTEGER NOT NULL DEFAULT 0,
  "retrieval_ms" INTEGER,
  "generation_ms" INTEGER,
  "fallback_used" BOOLEAN NOT NULL DEFAULT false,
  "injection_blocked" BOOLEAN NOT NULL DEFAULT false,
  "langfuse_trace_id" VARCHAR(120),
  "status" VARCHAR(32) NOT NULL DEFAULT 'ok',
  "error_code" VARCHAR(64),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_telemetry_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_ai_telemetry_created_at"
  ON "ai_telemetry_logs" ("created_at" DESC);

CREATE INDEX IF NOT EXISTS "idx_ai_telemetry_feature_status"
  ON "ai_telemetry_logs" ("feature", "status", "created_at" DESC);
