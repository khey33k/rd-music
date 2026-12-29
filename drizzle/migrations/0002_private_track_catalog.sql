DROP POLICY IF EXISTS catalog_read ON public.shared_tracks;
CREATE POLICY catalog_read ON public.shared_tracks FOR SELECT TO authenticated USING (added_by = (select auth.uid()));

ALTER TABLE public.shared_tracks DROP CONSTRAINT shared_tracks_pkey;
ALTER TABLE public.shared_tracks ADD CONSTRAINT shared_tracks_pkey PRIMARY KEY (added_by, track_id);
CREATE INDEX IF NOT EXISTS shared_tracks_owner_order_idx ON public.shared_tracks (added_by, added_at DESC, track_id);