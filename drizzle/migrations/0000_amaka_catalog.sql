
CREATE TABLE public.titles (
  id text PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  synopsis text NOT NULL DEFAULT '',
  year integer NOT NULL,
  runtime_minutes integer NOT NULL DEFAULT 100,
  language text NOT NULL DEFAULT 'English',
  origin_country text NOT NULL DEFAULT 'International',
  categories text[] NOT NULL DEFAULT '{}',
  media_type text NOT NULL DEFAULT 'movie',
  poster_url text,
  backdrop_url text,
  video_url text,
  trailer_url text,
  rating numeric(3,1) NOT NULL DEFAULT 0,
  featured boolean NOT NULL DEFAULT false,
  locked boolean NOT NULL DEFAULT false,
  source_provider text NOT NULL DEFAULT 'manual',
  external_ids jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.titles TO anon, authenticated;
GRANT ALL ON public.titles TO service_role;
ALTER TABLE public.titles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read titles" ON public.titles FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.cast_members (
  id text PRIMARY KEY DEFAULT ('fc-' || substr(gen_random_uuid()::text,1,8)),
  title_id text NOT NULL REFERENCES public.titles(id) ON DELETE CASCADE,
  name text NOT NULL,
  role text NOT NULL,
  "character" text
);
GRANT SELECT ON public.cast_members TO anon, authenticated;
GRANT ALL ON public.cast_members TO service_role;
ALTER TABLE public.cast_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read cast" ON public.cast_members FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.stream_mirrors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title_id text NOT NULL REFERENCES public.titles(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Mirror',
  url text NOT NULL,
  priority integer NOT NULL DEFAULT 1,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.stream_mirrors TO anon, authenticated;
GRANT ALL ON public.stream_mirrors TO service_role;
ALTER TABLE public.stream_mirrors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read active mirrors" ON public.stream_mirrors FOR SELECT TO anon, authenticated USING (active);

CREATE TABLE public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_settings TO anon, authenticated;
GRANT ALL ON public.platform_settings TO service_role;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read settings" ON public.platform_settings FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.sync_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor text NOT NULL DEFAULT 'system',
  action text NOT NULL,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.sync_logs TO service_role;
ALTER TABLE public.sync_logs ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.watch_history (
  profile_id text NOT NULL,
  title_id text NOT NULL REFERENCES public.titles(id) ON DELETE CASCADE,
  position_sec integer NOT NULL DEFAULT 0,
  duration_sec integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, title_id)
);
GRANT ALL ON public.watch_history TO service_role;
ALTER TABLE public.watch_history ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.admin_credential (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  passcode_hash text NOT NULL,
  salt text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_credential TO service_role;
ALTER TABLE public.admin_credential ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.provider_settings (
  provider text PRIMARY KEY,
  api_key text,
  enabled boolean NOT NULL DEFAULT true,
  priority integer NOT NULL DEFAULT 10,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.provider_settings TO service_role;
ALTER TABLE public.provider_settings ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_titles_year ON public.titles(year);
CREATE INDEX idx_mirrors_title ON public.stream_mirrors(title_id);

INSERT INTO public.provider_settings (provider, priority) VALUES
 ('tmdb',1),('omdb',2),('tvmaze',3),('itunes',4),('kitsu',5),('wikipedia',6);

INSERT INTO public.platform_settings (key, value) VALUES
 ('platform', '{"siteName":"AMAKA","tagline":"Cinema Without Borders","autoSyncEnabled":true,"autoSyncHours":24,"maxNewPerSync":20}'::jsonb),
 ('sync_state', '{"lastRunAt":null}'::jsonb);

INSERT INTO public.titles (id, slug, title, synopsis, year, runtime_minutes, language, origin_country, categories, poster_url, backdrop_url, rating, featured, locked) VALUES
 ('fb-1','the-golden-mask','The Golden Mask','A Lagos archivist uncovers a ceremonial mask that rewrites the memory of everyone who sees it — and the family that hid it for a century.',2024,118,'English','Nigeria',ARRAY['Drama','Mystery'],'/__l5e/assets-v1/171c2db0-53d1-4d51-8c97-7f7dbcd801d2/poster_golden_mask.jpg','/__l5e/assets-v1/be8d8249-ee2b-48d2-adc2-8e7c8ccf991d/backdrop_golden_mask.jpg',8.4,true,true),
 ('fb-2','marseille-nuit','Marseille, Nuit','Two strangers spend one sleepless night walking the Vieux-Port, trading secrets they have never said aloud.',2023,96,'French','France',ARRAY['Romance','Drama'],'/__l5e/assets-v1/d884e5ab-410b-4fc7-ab02-2042eee6d6a6/poster_marseille_nuit.jpg','/__l5e/assets-v1/d884e5ab-410b-4fc7-ab02-2042eee6d6a6/poster_marseille_nuit.jpg',7.9,false,true),
 ('fb-3','seoul-static','Seoul Static','A pirate-radio engineer hears her own voice broadcasting from a city that has forgotten her.',2025,104,'Korean','South Korea',ARRAY['Thriller','Sci-Fi'],'/__l5e/assets-v1/9464630c-e7d9-4f5c-973b-1f7f2f6e5fda/poster_seoul_static.jpg','/__l5e/assets-v1/235d9e81-471e-4937-b16a-88eb8d8904c2/backdrop_seoul_static.jpg',8.8,true,true),
 ('fb-4','cartas-del-mar','Cartas del Mar','A retired fisherman answers letters addressed to his late wife, until one arrives that she seems to have written.',2022,112,'Spanish','Mexico',ARRAY['Drama'],'/__l5e/assets-v1/962cc46a-7234-4278-a6d0-42cbe8ae86d1/poster_cartas_del_mar.jpg','/__l5e/assets-v1/962cc46a-7234-4278-a6d0-42cbe8ae86d1/poster_cartas_del_mar.jpg',8.1,false,true),
 ('fb-5','the-long-road-to-kano','The Long Road to Kano','A cross-country bus ride becomes an unlikely study of five strangers bound by one shared regret.',2024,131,'Hausa','Nigeria',ARRAY['Adventure','Drama'],'/__l5e/assets-v1/7ac61c05-f0a1-4140-a5c6-f839058375ee/poster_road_to_kano.jpg','/__l5e/assets-v1/7ac61c05-f0a1-4140-a5c6-f839058375ee/poster_road_to_kano.jpg',7.6,false,true),
 ('fb-6','velvet-hours','Velvet Hours','A jazz singer with three weeks left to her residency decides to perform every song she never dared to sing.',2023,99,'English','United States',ARRAY['Music','Romance'],'/__l5e/assets-v1/bb4b870a-9060-4c59-b2af-f1c0a5fa8a0a/poster_velvet_hours.jpg','/__l5e/assets-v1/bb4b870a-9060-4c59-b2af-f1c0a5fa8a0a/poster_velvet_hours.jpg',8.0,false,true),
 ('fb-7','anikulapo','Anikulapo','A wandering weaver in the Oyo Empire steals a mystical pouch that grants power over death, setting off a fateful reckoning with greed and destiny.',2022,142,'Yoruba','Nigeria',ARRAY['Drama','Mystery'],'/__l5e/assets-v1/03d51ddf-fead-46cd-8eb3-b5b05b9e5fa9/poster_anikulapo.jpg','/__l5e/assets-v1/03d51ddf-fead-46cd-8eb3-b5b05b9e5fa9/poster_anikulapo.jpg',8.2,true,true),
 ('fb-8','the-burial-of-kojo','The Burial of Kojo','A dreamlike story of two brothers reconciled through memory and myth across Accra and rural Ghana.',2018,80,'Twi','Ghana',ARRAY['Drama','Mystery'],'/__l5e/assets-v1/81d01784-c9fa-4ba3-b4a0-407388b89e75/poster_burial_of_kojo.jpg','/__l5e/assets-v1/81d01784-c9fa-4ba3-b4a0-407388b89e75/poster_burial_of_kojo.jpg',7.7,false,true),
 ('fb-9','supa-modo','Supa Modo','A young girl with a vivid superhero imagination inspires her entire Kenyan village to bring her dream to life.',2018,74,'Swahili','Kenya',ARRAY['Drama','Adventure'],'/__l5e/assets-v1/911285f6-5a50-4e6d-bf26-82111f785a10/poster_supa_modo.jpg','/__l5e/assets-v1/911285f6-5a50-4e6d-bf26-82111f785a10/poster_supa_modo.jpg',7.6,false,true),
 ('fb-10','vuta-nkuvute','Vuta N''Kuvute','In 1950s colonial Zanzibar, a runaway bride and an underground activist forge an alliance tested by exile and revolution.',2021,92,'Swahili','Tanzania',ARRAY['Romance','Drama'],'/__l5e/assets-v1/4b081712-818a-42ac-b3fc-fac092bc39f2/poster_vuta_nkuvute.jpg','/__l5e/assets-v1/4b081712-818a-42ac-b3fc-fac092bc39f2/poster_vuta_nkuvute.jpg',7.8,false,true);

INSERT INTO public.cast_members (id, title_id, name, role, "character") VALUES
 ('fc-1','fb-1','Adaeze Okafor','director',NULL),
 ('fc-2','fb-1','Tunde Bakare','cast_member','Emeka'),
 ('fc-6','fb-3','Ji-woo Park','director',NULL),
 ('fc-7','fb-3','Min-seo Han','cast_member','Seo-yeon'),
 ('fc-11','fb-7','Kunle Afolayan','director',NULL),
 ('fc-14','fb-8','Blitz Bazawule','director',NULL),
 ('fc-16','fb-9','Likarion Wainaina','director',NULL),
 ('fc-18','fb-10','Amil Shivji','director',NULL);

INSERT INTO public.stream_mirrors (title_id, label, url, priority) VALUES
 ('fb-1','Primary HLS','https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',1),
 ('fb-3','Broken mirror (demo)','https://example.invalid/missing.m3u8',1),
 ('fb-3','Backup MP4','https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',2),
 ('fb-7','Primary MP4','https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',1);
