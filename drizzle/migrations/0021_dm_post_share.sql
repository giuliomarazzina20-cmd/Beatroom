ALTER TABLE public.dm_messages DROP CONSTRAINT dm_messages_kind_check;
ALTER TABLE public.dm_messages ADD CONSTRAINT dm_messages_kind_check CHECK (kind = ANY (ARRAY['text','photo','video','voice','post']));
ALTER TABLE public.dm_messages DROP CONSTRAINT dm_messages_media_check;
ALTER TABLE public.dm_messages ADD CONSTRAINT dm_messages_media_check CHECK (
  ((kind = ANY (ARRAY['text','post'])) AND media_path IS NULL)
  OR ((kind = ANY (ARRAY['photo','video'])) AND media_path IS NOT NULL AND media_size BETWEEN 1 AND 209715200 AND media_width > 0 AND media_height > 0)
  OR (kind = 'voice' AND media_path IS NOT NULL AND media_size BETWEEN 1 AND 10485760 AND media_duration > 0 AND media_duration <= 301));

CREATE OR REPLACE FUNCTION public.share_post_dm(_to uuid, _id uuid, _post text)
RETURNS SETOF public.dm_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid := auth.uid(); conv uuid; m public.dm_messages%ROWTYPE; n int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501'; END IF;
  IF _to IS NULL OR _to = me OR _id IS NULL OR _post IS NULL THEN RAISE EXCEPTION 'invalid request' USING ERRCODE = '22023'; END IF;
  -- Already confirmed: return the same message (idempotent retry)
  SELECT * INTO m FROM public.dm_messages x WHERE x.id = _id;
  IF FOUND THEN
    IF m.sender_id <> me OR m.kind <> 'post' OR m.body <> _post THEN RAISE EXCEPTION 'id conflict' USING ERRCODE = '23505'; END IF;
    RETURN NEXT m; RETURN;
  END IF;
  -- Lock both follow rows and the post: concurrent unfollow/visibility change/delete is serialized against this send
  SELECT count(*) INTO n FROM (SELECT 1 FROM public.follows f
    WHERE (f.follower_id = me AND f.following_id = _to) OR (f.follower_id = _to AND f.following_id = me) FOR SHARE) t;
  IF n < 2 THEN RAISE EXCEPTION 'not a buddy' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM public.freestyles f WHERE f.id = _post AND f.visibility = 'public' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'post unavailable' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.dm_conversations(user_a, user_b) VALUES (LEAST(me, _to), GREATEST(me, _to)) ON CONFLICT (user_a, user_b) DO NOTHING;
  SELECT c.id INTO conv FROM public.dm_conversations c WHERE c.user_a = LEAST(me, _to) AND c.user_b = GREATEST(me, _to);
  INSERT INTO public.dm_messages(id, conversation_id, sender_id, kind, body) VALUES (_id, conv, me, 'post', _post)
    ON CONFLICT ON CONSTRAINT dm_messages_pkey DO NOTHING;
  SELECT * INTO m FROM public.dm_messages x WHERE x.id = _id;
  IF m.sender_id <> me OR m.kind <> 'post' THEN RAISE EXCEPTION 'id conflict' USING ERRCODE = '23505'; END IF;
  UPDATE public.dm_conversations c SET last_message_at = m.created_at, last_seq = m.seq, last_sender = me, last_preview = 'Shared a post'
    WHERE c.id = conv AND (c.last_seq IS NULL OR c.last_seq < m.seq);
  RETURN NEXT m;
END $$;
REVOKE ALL ON FUNCTION public.share_post_dm(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.share_post_dm(uuid, uuid, text) TO authenticated;