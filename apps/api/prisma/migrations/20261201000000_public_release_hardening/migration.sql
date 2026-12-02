-- AASHVO Public Release Database Hardening Migration
-- Additive idempotent indexes, concurrency-safe phone uniqueness, and check constraints.

-- 1. Enforce unique phone_number at PostgreSQL layer for non-null values (race-safe)
CREATE UNIQUE INDEX IF NOT EXISTS "uq_profiles_phone_number_non_null"
  ON "profiles" ("phone_number")
  WHERE "phone_number" IS NOT NULL;

-- 2. Missing GIN & composite query/sort indexes identified in production audit
CREATE INDEX IF NOT EXISTS "idx_flatmates_intentions_gin"
  ON "flatmate_profiles" USING GIN ("intentions");

CREATE INDEX IF NOT EXISTS "properties_status_created_at_idx"
  ON "properties" ("status", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "properties_status_category_family_lives_on_property_idx"
  ON "properties" ("status", "category", "family_lives_on_property");

CREATE INDEX IF NOT EXISTS "flatmate_profiles_is_published_discovery_hidden_created_at_idx"
  ON "flatmate_profiles" ("is_published", "discovery_hidden", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "rental_disputes_respondent_id_idx"
  ON "rental_disputes" ("respondent_id");

CREATE INDEX IF NOT EXISTS "user_notifications_user_id_created_at_idx"
  ON "user_notifications" ("user_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "flatmate_interests_target_user_id_interest_type_created_at_idx"
  ON "flatmate_interests" ("target_user_id", "interest_type", "created_at" DESC);

-- 3. Additional domain integrity check constraints
ALTER TABLE "flatmate_profiles"
  DROP CONSTRAINT IF EXISTS "chk_flatmate_budget_min_non_negative";
ALTER TABLE "flatmate_profiles"
  ADD CONSTRAINT "chk_flatmate_budget_min_non_negative"
    CHECK ("budget_min" IS NULL OR "budget_min" >= 0);
