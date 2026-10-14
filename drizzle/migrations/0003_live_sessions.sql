CREATE TABLE public.live_sessions (
  room_id text PRIMARY KEY,
  host_id uuid NOT NULL,
  title text NOT NULL DEFAULT '',
  participants text[] NOT NULL DEFAULT '{}',
  participant_ids uuid[] NOT NULL DEFAULT '{}',
  beat_key text NOT NULL,
  visibility text NOT NULL DEFAULT 'private',
  viewer_count integer NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  heartbeat_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_sessions TO authenticated;
GRANT ALL ON public.live_sessions TO service_role;
ALTER TABLE public.live_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View public or own lives" ON public.live_sessions FOR SELECT TO authenticated USING (visibility = 'public' OR auth.uid() = host_id OR auth.uid() = ANY (participant_ids));
CREATE POLICY "Host creates live" ON public.live_sessions FOR INSERT TO authenticated WITH CHECK (auth.uid() = host_id);
CREATE POLICY "Host updates live" ON public.live_sessions FOR UPDATE TO authenticated USING (auth.uid() = host_id) WITH CHECK (auth.uid() = host_id);
CREATE POLICY "Host ends live" ON public.live_sessions FOR DELETE TO authenticated USING (auth.uid() = host_id);