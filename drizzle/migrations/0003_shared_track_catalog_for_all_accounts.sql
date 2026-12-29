DROP POLICY IF EXISTS catalog_read ON public.shared_tracks;
CREATE POLICY catalog_read ON public.shared_tracks FOR SELECT TO authenticated USING (true);

ALTER TABLE public.shared_tracks DROP CONSTRAINT shared_tracks_pkey;
ALTER TABLE public.shared_tracks ADD CONSTRAINT shared_tracks_pkey PRIMARY KEY (track_id);
DROP INDEX IF EXISTS public.shared_tracks_owner_order_idx;
CREATE INDEX IF NOT EXISTS shared_tracks_file_idx ON public.shared_tracks (telegram_file_id);