ALTER TABLE public.freestyles
  ADD COLUMN caption text NOT NULL DEFAULT '',
  ADD COLUMN hashtags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN thumb_url text,
  ADD COLUMN word_cues jsonb;

ALTER TABLE public.freestyles
  ADD CONSTRAINT freestyles_caption_length CHECK (char_length(caption) <= 300),
  ADD CONSTRAINT freestyles_hashtags_count CHECK (cardinality(hashtags) <= 20),
  ADD CONSTRAINT freestyles_thumb_url_image CHECK (thumb_url IS NULL OR (length(thumb_url) <= 300000 AND left(thumb_url, 40) ~ '^data:image/(jpeg|png|webp);base64,')),
  ADD CONSTRAINT freestyles_word_cues_shape CHECK (word_cues IS NULL OR (jsonb_typeof(word_cues) = 'array' AND pg_column_size(word_cues) <= 32768));

CREATE TABLE public.freel_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  freestyle_id text NOT NULL REFERENCES public.freestyles(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('view', 'swipe', 'like', 'comments_open', 'buddy_send')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX freel_events_post_idx ON public.freel_events (freestyle_id, kind, actor_id, created_at DESC);
CREATE INDEX freel_events_actor_idx ON public.freel_events (actor_id);
GRANT ALL ON public.freel_events TO service_role;
ALTER TABLE public.freel_events ENABLE ROW LEVEL SECURITY;
-- No policies on purpose: rows are written and read only through the two functions below.

CREATE OR REPLACE FUNCTION public.record_freel_event(_id text, _kind text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _owner uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501'; END IF;
  IF _kind NOT IN ('view', 'swipe', 'like', 'comments_open', 'buddy_send') THEN RAISE EXCEPTION 'unknown event' USING ERRCODE = '22023'; END IF;
  SELECT f.user_id INTO _owner FROM public.freestyles f
    WHERE f.id = _id AND f.visibility = 'public' AND f.audio_mime LIKE 'video/%';
  -- Missing, private or audio-only posts, and the author's own actions, are not counted.
  IF _owner IS NULL OR _owner = _uid THEN RETURN false; END IF;
  -- Hearts and sends count only when they really happened.
  IF _kind = 'like' AND NOT EXISTS (SELECT 1 FROM public.freestyle_likes l WHERE l.freestyle_id = _id AND l.user_id = _uid) THEN RETURN false; END IF;
  IF _kind = 'buddy_send' AND NOT EXISTS (SELECT 1 FROM public.dm_messages m WHERE m.sender_id = _uid AND m.kind = 'post' AND m.body = _id AND m.created_at > now() - interval '2 minutes') THEN RETURN false; END IF;
  -- Repeats of the same action by the same person in a short time are one event.
  IF EXISTS (SELECT 1 FROM public.freel_events e WHERE e.freestyle_id = _id AND e.actor_id = _uid AND e.kind = _kind
      AND e.created_at > now() - (CASE WHEN _kind = 'view' THEN interval '30 seconds' WHEN _kind = 'like' THEN interval '1 hour' ELSE interval '2 seconds' END)) THEN RETURN false; END IF;
  INSERT INTO public.freel_events (freestyle_id, actor_id, kind) VALUES (_id, _uid, _kind);
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_freel_event(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_freel_event(text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.freel_author_stats(_id text)
RETURNS TABLE(views integer, viewers integer, swipes integer, likes integer, comment_opens integer, buddy_sends integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.freestyles f WHERE f.id = _id AND f.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'only the author can read these statistics' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT
    (count(*) FILTER (WHERE e.kind = 'view'))::integer,
    (count(DISTINCT e.actor_id) FILTER (WHERE e.kind = 'view'))::integer,
    (count(*) FILTER (WHERE e.kind = 'swipe'))::integer,
    (count(*) FILTER (WHERE e.kind = 'like'))::integer,
    (count(*) FILTER (WHERE e.kind = 'comments_open'))::integer,
    (count(*) FILTER (WHERE e.kind = 'buddy_send'))::integer
  FROM public.freel_events e WHERE e.freestyle_id = _id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.freel_author_stats(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.freel_author_stats(text) TO authenticated, service_role;