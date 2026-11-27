ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS freestyle_minutes integer NOT NULL DEFAULT 0;

UPDATE public.profiles p SET freestyle_minutes = COALESCE(x.m, 0)
FROM (
  SELECT user_id, SUM(CEIL(secs / 60.0))::integer AS m
  FROM (SELECT user_id, room_id, SUM(seconds) AS secs FROM public.freestyle_time_segments GROUP BY user_id, room_id) r
  GROUP BY user_id
) x WHERE x.user_id = p.id;

CREATE OR REPLACE FUNCTION public.guard_freestyle_minutes()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') THEN
    NEW.freestyle_minutes := OLD.freestyle_minutes;
    NEW.freestyle_seconds := OLD.freestyle_seconds;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_freestyle_minutes ON public.profiles;
CREATE TRIGGER guard_freestyle_minutes BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_freestyle_minutes();

CREATE OR REPLACE FUNCTION public.session_heartbeat(_room text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
  prev timestamptz;
  cand_start timestamptz;
  cand_end timestamptz;
  cred integer := 0;
  sess_start timestamptz;
  before_secs integer;
BEGIN
  IF me IS NULL THEN RETURN 0; END IF;
  SELECT ls.started_at INTO sess_start FROM public.live_sessions ls
  WHERE ls.room_id = _room AND ls.heartbeat_at > now() - interval '45 seconds' AND me = ANY (ls.participant_ids);
  IF sess_start IS NULL THEN RETURN 0; END IF;

  SELECT sp.last_seen INTO prev FROM public.session_presence sp WHERE sp.room_id = _room AND sp.user_id = me;
  INSERT INTO public.session_presence (room_id, user_id, last_seen) VALUES (_room, me, now())
  ON CONFLICT (room_id, user_id) DO UPDATE SET last_seen = now();
  IF prev IS NULL OR now() - prev > interval '75 seconds' THEN RETURN 0; END IF;

  cand_start := prev;
  cand_end := LEAST(now(), prev + interval '45 seconds');
  cred := GREATEST(0, floor(extract(epoch FROM (cand_end - cand_start)))::integer);
  IF cred <= 0 THEN RETURN 0; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.session_presence sp JOIN public.live_sessions ls ON ls.room_id = sp.room_id
    WHERE sp.room_id = _room AND sp.user_id <> me AND sp.user_id = ANY (ls.participant_ids)
      AND sp.last_seen > now() - interval '45 seconds'
  ) THEN RETURN 0; END IF;

  IF EXISTS (
    SELECT 1 FROM public.freestyle_time_segments s
    WHERE s.user_id = me AND tstzrange(s.started_at, s.ended_at) && tstzrange(cand_start, cand_end)
  ) THEN RETURN 0; END IF;

  SELECT COALESCE(SUM(seconds), 0) INTO before_secs FROM public.freestyle_time_segments
  WHERE user_id = me AND room_id = _room AND started_at >= sess_start;

  BEGIN
    INSERT INTO public.freestyle_time_segments (user_id, room_id, started_at, ended_at, seconds)
    VALUES (me, _room, cand_start, cand_end, cred);
  EXCEPTION WHEN unique_violation THEN RETURN 0;
  END;

  UPDATE public.profiles SET
    freestyle_seconds = freestyle_seconds + cred,
    freestyle_minutes = freestyle_minutes + (CEIL((before_secs + cred) / 60.0) - CEIL(before_secs / 60.0))::integer
  WHERE id = me;
  RETURN cred;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.session_heartbeat(text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.session_heartbeat(text) TO authenticated;