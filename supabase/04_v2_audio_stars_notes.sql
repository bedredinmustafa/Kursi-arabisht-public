-- =============================================================================
-- KURSI ARABISHT v2 — Audio MP3, Të ruajturat (★) dhe Shënimet personale
-- =============================================================================

-- 1. Kolonat e audios në public.words
ALTER TABLE public.words
  ADD COLUMN IF NOT EXISTS audio_path TEXT,
  ADD COLUMN IF NOT EXISTS audio_text_hash TEXT,
  ADD COLUMN IF NOT EXISTS audio_updated_at TIMESTAMPTZ;

-- 2. Të ruajturat (★) dhe shënimet personale në public.card_progress
ALTER TABLE public.card_progress
  ADD COLUMN IF NOT EXISTS is_starred BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS personal_note TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'card_progress_personal_note_len'
  ) THEN
    ALTER TABLE public.card_progress
      ADD CONSTRAINT card_progress_personal_note_len
      CHECK (personal_note IS NULL OR char_length(personal_note) <= 200);
  END IF;
END $$;

-- 3. Depoja e skedarëve audio (Supabase Storage bucket: audio)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('audio', 'audio', true, 2097152, ARRAY['audio/mpeg', 'audio/mp3'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "audio_public_read" ON storage.objects;
CREATE POLICY "audio_public_read"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'audio');
