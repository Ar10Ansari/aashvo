-- Repair drift left by the November Supabase reconciliation.
--
-- That database was adapted from an older prototype and its first five
-- migrations were marked as applied without running them, so some columns never
-- got the shape schema.prisma expects. Every step checks the current state
-- first: on a database built from these migrations this file changes nothing.

-- 1. Text columns that schema.prisma declares as enums.
--    A value with no equivalent makes the cast fail and rolls everything back.
CREATE FUNCTION pg_temp.is_text(p_table text, p_column text) RETURNS boolean
LANGUAGE sql AS $$
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = p_table
      AND column_name = p_column AND data_type = 'text'
  );
$$;

DO $$
BEGIN
  IF pg_temp.is_text('tenancy_agreements', 'agreement_status') THEN
    ALTER TABLE "tenancy_agreements"
      DROP CONSTRAINT IF EXISTS "tenancy_agreements_agreement_status_check",
      ALTER COLUMN "agreement_status" DROP DEFAULT,
      ALTER COLUMN "agreement_status" TYPE "agreement_status" USING "agreement_status"::"agreement_status",
      ALTER COLUMN "agreement_status" SET DEFAULT 'draft';
  END IF;

  IF pg_temp.is_text('rent_payment_records', 'payment_category') THEN
    ALTER TABLE "rent_payment_records"
      DROP CONSTRAINT IF EXISTS "rent_payment_records_payment_category_check",
      ALTER COLUMN "payment_category" DROP DEFAULT,
      ALTER COLUMN "payment_category" TYPE "payment_category" USING
        (CASE "payment_category" WHEN 'rent' THEN 'monthly_rent' ELSE "payment_category" END)::"payment_category";
  END IF;

  IF pg_temp.is_text('rent_payment_records', 'verification_status') THEN
    ALTER TABLE "rent_payment_records"
      DROP CONSTRAINT IF EXISTS "rent_payment_records_verification_status_check",
      ALTER COLUMN "verification_status" DROP DEFAULT,
      ALTER COLUMN "verification_status" TYPE "payment_verification_status" USING "verification_status"::"payment_verification_status",
      ALTER COLUMN "verification_status" SET DEFAULT 'pending_confirmation';
  END IF;

  IF pg_temp.is_text('safety_reports', 'target_type') THEN
    ALTER TABLE "safety_reports"
      DROP CONSTRAINT IF EXISTS "safety_reports_target_type_check",
      ALTER COLUMN "target_type" TYPE "safety_target_type" USING "target_type"::"safety_target_type";
  END IF;

  IF pg_temp.is_text('safety_reports', 'priority') THEN
    ALTER TABLE "safety_reports"
      DROP CONSTRAINT IF EXISTS "safety_reports_priority_check",
      ALTER COLUMN "priority" DROP DEFAULT,
      ALTER COLUMN "priority" TYPE "ticket_priority" USING
        (CASE "priority" WHEN 'normal' THEN 'medium' ELSE "priority" END)::"ticket_priority",
      ALTER COLUMN "priority" SET DEFAULT 'medium';
  END IF;

  -- Ratings are numbers in the API; the prototype stored words.
  IF pg_temp.is_text('property_inspections', 'condition_rating') THEN
    ALTER TABLE "property_inspections"
      DROP CONSTRAINT IF EXISTS "property_inspections_condition_rating_check",
      ALTER COLUMN "condition_rating" DROP DEFAULT,
      ALTER COLUMN "condition_rating" TYPE INTEGER USING "condition_rating"::integer;
  END IF;

  -- Row-level policies read the next two columns, so they are rebuilt around the change.
  IF pg_temp.is_text('tenancy_reviews', 'moderation_status') THEN
    DROP POLICY IF EXISTS "Public can view published reviews" ON "tenancy_reviews";
    ALTER TABLE "tenancy_reviews"
      DROP CONSTRAINT IF EXISTS "tenancy_reviews_moderation_status_check",
      ALTER COLUMN "moderation_status" DROP DEFAULT,
      ALTER COLUMN "moderation_status" TYPE "review_moderation_status" USING
        (CASE "moderation_status" WHEN 'published' THEN 'approved' ELSE "moderation_status" END)::"review_moderation_status",
      ALTER COLUMN "moderation_status" SET DEFAULT 'approved';
    CREATE POLICY "Public can view published reviews" ON "tenancy_reviews"
      FOR SELECT TO authenticated, anon
      USING ("moderation_status" = 'approved' OR auth.uid() = "reviewer_id"
             OR auth.uid() = "reviewee_id" OR public.is_admin());
  END IF;

  IF pg_temp.is_text('ticket_messages', 'sender_role') THEN
    DROP POLICY IF EXISTS "Users and admins can add messages to tickets" ON "ticket_messages";
    ALTER TABLE "ticket_messages"
      DROP CONSTRAINT IF EXISTS "ticket_messages_sender_role_check",
      ALTER COLUMN "sender_role" TYPE "ticket_sender_role" USING "sender_role"::"ticket_sender_role",
      ALTER COLUMN "sender_role" SET DEFAULT 'user';
    CREATE POLICY "Users and admins can add messages to tickets" ON "ticket_messages"
      FOR INSERT
      WITH CHECK (public.is_support_admin() OR (
        "is_internal" = false AND "sender_role" = 'user' AND EXISTS (
          SELECT 1 FROM public.support_tickets
          WHERE support_tickets.id = ticket_messages.ticket_id
            AND support_tickets.user_id = auth.uid())));

    -- This function promises text, so it must cast the converted column.
    IF to_regprocedure('public.add_guest_ticket_reply(text,text,text,text)') IS NOT NULL THEN
      EXECUTE replace(
        pg_get_functiondef('public.add_guest_ticket_reply(text,text,text,text)'::regprocedure),
        'tm.sender_role,', 'tm.sender_role::text,');
    END IF;
  END IF;
END $$;

-- 2. Fields the prototype required, or limited more tightly, than the API does.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'media_assets' AND column_name = 'public_url') THEN
    ALTER TABLE "media_assets" ALTER COLUMN "public_url" DROP NOT NULL;
  END IF;
END $$;
ALTER TABLE "tenancy_reviews" ALTER COLUMN "review_title" DROP NOT NULL;
ALTER TABLE "tenancy_agreements" ALTER COLUMN "end_date" DROP NOT NULL;
ALTER TABLE "interest_requests" ALTER COLUMN "move_in_date" DROP NOT NULL;
ALTER TABLE "listing_reports" ALTER COLUMN "property_id" DROP NOT NULL;
ALTER TABLE "property_photos" ALTER COLUMN "room_tag" DROP NOT NULL;
ALTER TABLE "safety_reports"
  DROP CONSTRAINT IF EXISTS "safety_reports_reason_code_check",
  DROP CONSTRAINT IF EXISTS "safety_reports_details_check";
ALTER TABLE "support_tickets"
  DROP CONSTRAINT IF EXISTS "support_tickets_category_check",
  DROP CONSTRAINT IF EXISTS "support_tickets_subject_check",
  DROP CONSTRAINT IF EXISTS "support_tickets_description_check";
CREATE UNIQUE INDEX IF NOT EXISTS "uq_property_confirmed_visit"
  ON "property_visits" ("property_id", "scheduled_at") WHERE "status" = 'confirmed';

-- 3. References to Supabase's own user list. API accounts live in public.users,
--    so these rejected every signed-in user's report, ticket and reply.
DO $$
DECLARE
  f record;
BEGIN
  FOR f IN
    SELECT c.conname, c.conrelid::regclass AS tbl, a.attname
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND c.confrelid = to_regclass('auth.users')
      AND (c.conrelid, a.attname) IN (
        (to_regclass('public.safety_reports'), 'reporter_id'),
        (to_regclass('public.support_tickets'), 'user_id'),
        (to_regclass('public.ticket_messages'), 'sender_id'),
        (to_regclass('public.ticket_audit_events'), 'actor_id'))
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', f.tbl, f.conname);
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public.users(id) ON DELETE SET NULL ON UPDATE CASCADE',
                   f.tbl, f.conname, f.attname);
  END LOOP;
END $$;

-- 4. Prototype triggers that identify the caller with auth.uid().
--    The API signs users in itself, so auth.uid() is always NULL on its
--    connection and these reject or rewrite valid writes. Skipping them for the
--    API role matches databases that never had them. Every other caller is still
--    checked. Note: the API itself does not require a verified phone to list.
DO $$
DECLARE
  t record;
  definition text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aashvo_api_runtime') THEN
    RETURN;
  END IF;

  FOR t IN
    SELECT oid, tgname, tgrelid::regclass AS tbl
    FROM pg_trigger
    WHERE NOT tgisinternal AND tgqual IS NULL
      AND tgrelid IN (SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                      WHERE n.nspname = 'public')
      AND tgname IN (
        'trg_enforce_inquiry_prerequisites', 'trg_enforce_listing_host_prerequisites',
        'trg_enforce_payment_integrity', 'trg_enforce_tenancy_parties',
        'trg_prevent_flatmate_verification_forgery', 'trg_prevent_role_escalation',
        'trg_prevent_status_bypass', 'trg_prevent_verification_forgery')
  LOOP
    definition := replace(pg_get_triggerdef(t.oid), ' EXECUTE FUNCTION ',
      ' WHEN (session_user <> ''aashvo_api_runtime'') EXECUTE FUNCTION ');
    EXECUTE format('DROP TRIGGER %I ON %s', t.tgname, t.tbl);
    EXECUTE definition;
  END LOOP;
END $$;

-- 5. Tables added since November: reachable by the API, closed to Supabase's
--    public API keys.
DO $$
DECLARE
  t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aashvo_api_runtime') THEN
    RETURN;
  END IF;
  FOREACH t IN ARRAY ARRAY[
    'marketplace_profiles', 'user_matching_preferences', 'ai_document_chunks',
    'ai_pending_actions', 'ai_telemetry_logs', 'ai_rate_limit_events',
    'ai_graph_checkpoints', 'ai_graph_writes', 'ai_sync_jobs']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO aashvo_api_runtime', t);
  END LOOP;
END $$;
