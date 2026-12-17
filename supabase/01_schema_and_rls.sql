-- =============================================================================
-- KURSI ARABISHT — Skema e Bazës së të Dhënave, Siguria (RLS) & Kodi i Klasës
-- =============================================================================

-- 1. Skema private (e padukshme për publikun dhe API-n e shfletuesit)
CREATE SCHEMA IF NOT EXISTS private_config;

REVOKE ALL ON SCHEMA private_config FROM PUBLIC;
REVOKE ALL ON SCHEMA private_config FROM anon;
REVOKE ALL ON SCHEMA private_config FROM authenticated;

CREATE TABLE IF NOT EXISTS private_config.app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE private_config.app_settings ENABLE ROW LEVEL SECURITY;

-- Kodi fillestar i klasës (zëvendësoni me kodin tuaj para ekzekutimit)
INSERT INTO private_config.app_settings (key, value)
VALUES ('class_code', 'VENDOS_KODIN_E_KLASES')
ON CONFLICT (key) DO NOTHING;

-- Sekreti automatik i sinkronizimit (gjenerohet në mënyrë kriptografike)
INSERT INTO private_config.app_settings (key, value)
VALUES ('sync_secret', encode(extensions.gen_random_bytes(32), 'hex'))
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS private_config.sync_runs (
  id BIGSERIAL PRIMARY KEY,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  status TEXT NOT NULL CHECK (status IN ('running', 'success', 'error')),
  words_synced INTEGER NOT NULL DEFAULT 0,
  images_copied INTEGER NOT NULL DEFAULT 0,
  images_remaining INTEGER NOT NULL DEFAULT 0,
  error_message TEXT
);

ALTER TABLE private_config.sync_runs ENABLE ROW LEVEL SECURITY;

-- 2. Funksioni i verifikimit të kodit të klasës (Supabase Auth Hook: Before User Created)
CREATE OR REPLACE FUNCTION public.validate_class_code_hook(event JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private_config
AS $$
DECLARE
  submitted_code TEXT;
  expected_code TEXT;
BEGIN
  submitted_code := trim(
    coalesce(
      event->'user'->'user_metadata'->>'class_code',
      event->'user'->'raw_user_meta_data'->>'class_code',
      ''
    )
  );

  SELECT trim(value)
    INTO expected_code
    FROM private_config.app_settings
   WHERE key = 'class_code';

  IF expected_code IS NULL OR expected_code = '' THEN
    RETURN jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 500,
        'message', 'Kodi i klasës nuk është konfiguruar ende nga mësuesi.'
      )
    );
  END IF;

  IF submitted_code = '' OR lower(submitted_code) <> lower(expected_code) THEN
    RETURN jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 400,
        'message', 'Kodi i klasës nuk është i saktë.'
      )
    );
  END IF;

  RETURN '{}'::jsonb;
END;
$$;

GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.validate_class_code_hook(JSONB) TO supabase_auth_admin;
REVOKE EXECUTE ON FUNCTION public.validate_class_code_hook(JSONB) FROM PUBLIC, anon, authenticated;

-- Funksion i brendshëm (vetëm për service_role) për verifikimin e sync_secret
CREATE OR REPLACE FUNCTION public.verify_sync_secret(candidate TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private_config
AS $$
DECLARE
  expected TEXT;
BEGIN
  IF candidate IS NULL OR length(trim(candidate)) = 0 THEN
    RETURN FALSE;
  END IF;

  SELECT value INTO expected
    FROM private_config.app_settings
   WHERE key = 'sync_secret';

  RETURN expected IS NOT NULL AND candidate = expected;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.verify_sync_secret(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_sync_secret(TEXT) TO service_role;

-- 3. Tabela e fjalorit (sinkronizohet automatikisht nga Google Sheets, tabi "Fjalori")
CREATE TABLE IF NOT EXISTS public.words (
  id INTEGER PRIMARY KEY,
  ligjerata TEXT NOT NULL,
  njesia TEXT NOT NULL,
  arabisht TEXT NOT NULL,
  leximi TEXT NOT NULL,
  shqip TEXT NOT NULL,
  kategoria TEXT NOT NULL,
  image_path TEXT,
  image_drive_file_id TEXT,
  image_drive_hash TEXT,
  image_updated_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_words_active ON public.words (is_active, id);

ALTER TABLE public.words ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.words FROM anon;
GRANT SELECT ON public.words TO authenticated;

DROP POLICY IF EXISTS "words_select_authenticated" ON public.words;
CREATE POLICY "words_select_authenticated"
  ON public.words
  FOR SELECT
  TO authenticated
  USING (is_active = true);

-- 4. Tabela e profileve të nxënësve (disa profile nën një llogari të vetme)
CREATE TABLE IF NOT EXISTS public.learner_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 40),
  accent_color TEXT NOT NULL DEFAULT '#D0AD6B',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_learner_profiles_account ON public.learner_profiles (account_id, created_at);

CREATE OR REPLACE FUNCTION public.enforce_max_profiles()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  profile_count INTEGER;
BEGIN
  SELECT count(*) INTO profile_count
    FROM public.learner_profiles
   WHERE account_id = NEW.account_id;

  IF profile_count >= 6 THEN
    RAISE EXCEPTION 'Mund të krijoni maksimumi 6 profile nxënësish për një llogari.';
  END IF;

  NEW.display_name := trim(NEW.display_name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_max_profiles ON public.learner_profiles;
CREATE TRIGGER trg_enforce_max_profiles
  BEFORE INSERT ON public.learner_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_max_profiles();

ALTER TABLE public.learner_profiles ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.learner_profiles FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.learner_profiles TO authenticated;

DROP POLICY IF EXISTS "profiles_select_own" ON public.learner_profiles;
CREATE POLICY "profiles_select_own"
  ON public.learner_profiles
  FOR SELECT
  TO authenticated
  USING (account_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "profiles_insert_own" ON public.learner_profiles;
CREATE POLICY "profiles_insert_own"
  ON public.learner_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (account_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "profiles_update_own" ON public.learner_profiles;
CREATE POLICY "profiles_update_own"
  ON public.learner_profiles
  FOR UPDATE
  TO authenticated
  USING (account_id = (SELECT auth.uid()))
  WITH CHECK (account_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "profiles_delete_own" ON public.learner_profiles;
CREATE POLICY "profiles_delete_own"
  ON public.learner_profiles
  FOR DELETE
  TO authenticated
  USING (account_id = (SELECT auth.uid()));

-- 5. Tabela e progresit të kartelave (përsëritja me hapësira kohore)
CREATE TABLE IF NOT EXISTS public.card_progress (
  profile_id UUID NOT NULL REFERENCES public.learner_profiles(id) ON DELETE CASCADE,
  word_id INTEGER NOT NULL REFERENCES public.words(id) ON DELETE CASCADE,
  repetitions INTEGER NOT NULL DEFAULT 0 CHECK (repetitions >= 0),
  interval_days INTEGER NOT NULL DEFAULT 0 CHECK (interval_days >= 0),
  stability REAL NOT NULL DEFAULT 1.8 CHECK (stability >= 1.0 AND stability <= 3.5),
  lapses INTEGER NOT NULL DEFAULT 0 CHECK (lapses >= 0),
  due_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_reviewed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, word_id)
);

CREATE INDEX IF NOT EXISTS idx_card_progress_due ON public.card_progress (profile_id, due_at);
CREATE INDEX IF NOT EXISTS idx_card_progress_word ON public.card_progress (word_id);

ALTER TABLE public.card_progress ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.card_progress FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.card_progress TO authenticated;

DROP POLICY IF EXISTS "progress_select_own" ON public.card_progress;
CREATE POLICY "progress_select_own"
  ON public.card_progress
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.learner_profiles lp
      WHERE lp.id = card_progress.profile_id
        AND lp.account_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "progress_insert_own" ON public.card_progress;
CREATE POLICY "progress_insert_own"
  ON public.card_progress
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.learner_profiles lp
      WHERE lp.id = card_progress.profile_id
        AND lp.account_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "progress_update_own" ON public.card_progress;
CREATE POLICY "progress_update_own"
  ON public.card_progress
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.learner_profiles lp
      WHERE lp.id = card_progress.profile_id
        AND lp.account_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.learner_profiles lp
      WHERE lp.id = card_progress.profile_id
        AND lp.account_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "progress_delete_own" ON public.card_progress;
CREATE POLICY "progress_delete_own"
  ON public.card_progress
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.learner_profiles lp
      WHERE lp.id = card_progress.profile_id
        AND lp.account_id = (SELECT auth.uid())
    )
  );

-- 6. Tabela e ditëve të studimit (për llogaritjen e serisë së studimit / streak)
CREATE TABLE IF NOT EXISTS public.study_days (
  profile_id UUID NOT NULL REFERENCES public.learner_profiles(id) ON DELETE CASCADE,
  study_date DATE NOT NULL,
  reviews_count INTEGER NOT NULL DEFAULT 1 CHECK (reviews_count >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, study_date)
);

ALTER TABLE public.study_days ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.study_days FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_days TO authenticated;

DROP POLICY IF EXISTS "study_days_select_own" ON public.study_days;
CREATE POLICY "study_days_select_own"
  ON public.study_days
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.learner_profiles lp
      WHERE lp.id = study_days.profile_id
        AND lp.account_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "study_days_insert_own" ON public.study_days;
CREATE POLICY "study_days_insert_own"
  ON public.study_days
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.learner_profiles lp
      WHERE lp.id = study_days.profile_id
        AND lp.account_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "study_days_update_own" ON public.study_days;
CREATE POLICY "study_days_update_own"
  ON public.study_days
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.learner_profiles lp
      WHERE lp.id = study_days.profile_id
        AND lp.account_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.learner_profiles lp
      WHERE lp.id = study_days.profile_id
        AND lp.account_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "study_days_delete_own" ON public.study_days;
CREATE POLICY "study_days_delete_own"
  ON public.study_days
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.learner_profiles lp
      WHERE lp.id = study_days.profile_id
        AND lp.account_id = (SELECT auth.uid())
    )
  );

-- 7. Depoja e ilustrimeve (Supabase Storage bucket: illustrations)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('illustrations', 'illustrations', true, 5242880, ARRAY['image/png'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "illustrations_public_read" ON storage.objects;
CREATE POLICY "illustrations_public_read"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'illustrations');
