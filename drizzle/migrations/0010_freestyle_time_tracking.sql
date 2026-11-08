
-- Verified freestyle participation time: presence, segments, profile total, heartbeat RPC.

ALTER TABLE public.profiles ADD COLUMN freestyle_seconds integer NOT NULL DEFAULT 0;

CREATE TABLE public.session_presence (
  room_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);
GRANT SELECT ON public.session_presence TO authenticated;
GRANT ALL ON public.session_presence TO service_role;
ALTER TABLE public.session_presence ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own presence" ON public.session_presence FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE TABLE public.freestyle_time_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  room_id text NOT NULL,
  started_at timestamptz NOT NULL,
  ended_at timestamptz NOT NULL,
  seconds integer NOT NULL CHECK (seconds > 0),
  UNIQUE (user_id, started_at)
);
GRANT SELECT ON public.freestyle_time_segments TO authenticated;
GRANT ALL ON public.freestyle_time_segments TO service_role;
ALTER TABLE public.freestyle_time_segments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own time segments" ON public.freestyle_time_segments FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Heartbeat: call every ~15s while connected as a participant of an active shared session.
-- Credits at most 45s per call, only when the session row is fresh and at least one other
-- participant's presence is fresh (<45s). Overlapping intervals for the same user are
-- never credited twice (reconnects, second devices, retries, out-of-order events).
CREATE OR REPLACE FUNCTION public.session_heartbeat(_room text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := auth.uid();
  prev timestamptz;
  cand_start timestamptz;
  cand_end timestamptz;
  cred integer := 0;
BEGIN
  IF me IS NULL THEN RETURN 0; END IF;

  -- Session must exist, be active (host heartbeat < 45s) and list me as a participant.
  IF NOT EXISTS (
    SELECT 1 FROM public.live_sessions ls
    WHERE ls.room_id = _room
      AND ls.heartbeat_at > now() - interval '45 seconds'
      AND me = ANY (ls.participant_ids)
  ) THEN
    RETURN 0;
  END IF;

  SELECT sp.last_seen INTO prev FROM public.session_presence sp
  WHERE sp.room_id = _room AND sp.user_id = me;

  INSERT INTO public.session_presence (room_id, user_id, last_seen)
  VALUES (_room, me, now())
  ON CONFLICT (room_id, user_id) DO UPDATE SET last_seen = now();

  -- No credit on first sight or after a gap > 75s (reconnect: offline time is not credited).
  IF prev IS NULL OR now() - prev > interval '75 seconds' THEN
    RETURN 0;
  END IF;

  cand_start := prev;
  cand_end := LEAST(now(), prev + interval '45 seconds');
  cred := GREATEST(0, floor(extract(epoch FROM (cand_end - cand_start)))::integer);
  IF cred <= 0 THEN RETURN 0; END IF;

  -- At least one other real participant must be present (< 45s) in this session.
  IF NOT EXISTS (
    SELECT 1 FROM public.session_presence sp
    JOIN public.live_sessions ls ON ls.room_id = sp.room_id
    WHERE sp.room_id = _room
      AND sp.user_id <> me
      AND sp.user_id = ANY (ls.participant_ids)
      AND sp.last_seen > now() - interval '45 seconds'
  ) THEN
    RETURN 0;
  END IF;

  -- Idempotency: never credit an interval that overlaps one already stored for this user.
  IF EXISTS (
    SELECT 1 FROM public.freestyle_time_segments s
    WHERE s.user_id = me
      AND tstzrange(s.started_at, s.ended_at) && tstzrange(cand_start, cand_end)
  ) THEN
    RETURN 0;
  END IF;

  BEGIN
    INSERT INTO public.freestyle_time_segments (user_id, room_id, started_at, ended_at, seconds)
    VALUES (me, _room, cand_start, cand_end, cred);
  EXCEPTION WHEN unique_violation THEN
    RETURN 0;
  END;

  UPDATE public.profiles SET freestyle_seconds = freestyle_seconds + cred WHERE id = me;
  RETURN cred;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.session_heartbeat(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.session_heartbeat(text) TO authenticated;
