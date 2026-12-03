-- Re-applies the restrictive MFA policy across every RLS-enabled public table
-- (covering all tables added after 20260726000000_mfa_session_hardening) and
-- tightens PostgREST/Realtime policies on note_cards, notifications,
-- direct_messages, notes and note_folders.

DO $$
DECLARE
  target record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    RETURN;
  END IF;

  FOR target IN
    SELECT n.nspname AS schema_name, c.relname AS table_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND c.relrowsecurity
      AND c.relname <> '_prisma_migrations'
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS "mfa_verified_session" ON %I.%I',
      target.schema_name,
      target.table_name
    );
    EXECUTE format(
      'CREATE POLICY "mfa_verified_session" ON %I.%I AS RESTRICTIVE FOR ALL TO authenticated USING (private.current_session_meets_mfa()) WITH CHECK (private.current_session_meets_mfa())',
      target.schema_name,
      target.table_name
    );
  END LOOP;
END $$;

-- note_cards: enforce note ownership on UPDATE as well as INSERT so a client
-- cannot re-point a review card onto another learner's noteId.
DROP POLICY IF EXISTS "note_cards_self_update" ON public.note_cards;
CREATE POLICY "note_cards_self_update" ON public.note_cards FOR UPDATE
  USING (auth.uid() = "userId")
  WITH CHECK (
    auth.uid() = "userId"
    AND EXISTS (
      SELECT 1 FROM public.notes n
      WHERE n.id = note_cards."noteId" AND n."userId" = auth.uid()
    )
  );

-- notifications: clients may read their own rows and mark readAt, never forge
-- or delete notifications (including team announcement rows).
DROP POLICY IF EXISTS "notifications_self_all" ON public.notifications;
DROP POLICY IF EXISTS "notifications_self_select" ON public.notifications;
CREATE POLICY "notifications_self_select" ON public.notifications FOR SELECT
  USING (auth.uid() = "userId");

DROP POLICY IF EXISTS "notifications_self_update" ON public.notifications;
CREATE POLICY "notifications_self_update" ON public.notifications FOR UPDATE
  USING (auth.uid() = "userId")
  WITH CHECK (auth.uid() = "userId");

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE INSERT, DELETE, UPDATE ON public.notifications FROM authenticated;
    GRANT UPDATE ("readAt") ON public.notifications TO authenticated;

    -- direct_messages: hide internal admin senderId from direct PostgREST reads
    -- while keeping Realtime/conversation columns readable by participants.
    REVOKE SELECT ON public.direct_messages FROM authenticated;
    GRANT SELECT ("id", "conversationId", "fromTeam", "body", "isHidden", "createdAt")
      ON public.direct_messages TO authenticated;
  END IF;
END $$;

-- Integrity bounds enforced at the database layer even against direct PostgREST writes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'notes_content_length_check'
  ) THEN
    ALTER TABLE public.notes
      ADD CONSTRAINT "notes_content_length_check" CHECK (char_length("content") <= 50000) NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'note_folders_no_self_parent_check'
  ) THEN
    ALTER TABLE public.note_folders
      ADD CONSTRAINT "note_folders_no_self_parent_check" CHECK ("parentId" IS NULL OR "parentId" <> "id") NOT VALID;
  END IF;
END $$;
