CREATE TABLE public.subtitle_tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title_id text NOT NULL REFERENCES public.titles(id) ON DELETE CASCADE,
  lang text NOT NULL,
  label text NOT NULL,
  vtt text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.subtitle_tracks TO anon, authenticated;
GRANT ALL ON public.subtitle_tracks TO service_role;
ALTER TABLE public.subtitle_tracks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read subtitles" ON public.subtitle_tracks FOR SELECT TO anon, authenticated USING (true);
CREATE INDEX idx_subs_title ON public.subtitle_tracks(title_id);

CREATE TABLE public.collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  title_ids text[] NOT NULL DEFAULT '{}',
  position integer NOT NULL DEFAULT 10,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.collections TO anon, authenticated;
GRANT ALL ON public.collections TO service_role;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read collections" ON public.collections FOR SELECT TO anon, authenticated USING (true);