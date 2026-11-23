CREATE TABLE public.story_likes (
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, user_id)
);
GRANT SELECT ON public.story_likes TO authenticated;
GRANT ALL ON public.story_likes TO service_role;
ALTER TABLE public.story_likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY story_likes_own_read ON public.story_likes FOR SELECT TO authenticated USING (user_id = auth.uid());

ALTER TABLE public.dm_messages ADD COLUMN story_id uuid;
ALTER TABLE public.dm_messages DROP CONSTRAINT dm_messages_kind_check;
ALTER TABLE public.dm_messages ADD CONSTRAINT dm_messages_kind_check CHECK (kind = ANY (ARRAY['text','photo','video','voice','post','story','story_reply']));
ALTER TABLE public.dm_messages DROP CONSTRAINT dm_messages_media_check;
ALTER TABLE public.dm_messages ADD CONSTRAINT dm_messages_media_check CHECK (
 ((kind = ANY (ARRAY['text','post'])) AND media_path IS NULL AND story_id IS NULL)
 OR ((kind = ANY (ARRAY['story','story_reply'])) AND media_path IS NULL AND story_id IS NOT NULL AND (kind <> 'story_reply' OR length(btrim(body)) > 0))
 OR ((kind = ANY (ARRAY['photo','video'])) AND media_path IS NOT NULL AND media_size >= 1 AND media_size <= 209715200 AND media_width > 0 AND media_height > 0)
 OR ((kind = 'voice') AND media_path IS NOT NULL AND media_size >= 1 AND media_size <= 10485760 AND media_duration > 0 AND media_duration <= 301));

CREATE OR REPLACE FUNCTION public.set_story_like(_id uuid, _liked boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE='42501'; END IF;
  IF NOT public.can_view_story(_id) THEN RAISE EXCEPTION 'story unavailable' USING ERRCODE='P0002'; END IF;
  IF EXISTS (SELECT 1 FROM public.stories s WHERE s.id=_id AND s.owner_id=me) THEN RAISE EXCEPTION 'own story' USING ERRCODE='22023'; END IF;
  IF _liked THEN INSERT INTO public.story_likes(story_id,user_id) VALUES (_id,me) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM public.story_likes WHERE story_id=_id AND user_id=me; END IF;
  RETURN _liked;
END $$;

CREATE OR REPLACE FUNCTION public.story_dm(_to uuid, _id uuid, _story uuid, _kind text, _body text)
RETURNS SETOF public.dm_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid := auth.uid(); conv uuid; m public.dm_messages%ROWTYPE; owner uuid; aud text; n int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE='42501'; END IF;
  IF _to IS NULL OR _to = me OR _id IS NULL OR _story IS NULL OR _kind NOT IN ('story','story_reply') THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
  _body := COALESCE(_body,'');
  IF char_length(_body) > 2000 OR (_kind='story_reply' AND length(btrim(_body))=0) THEN RAISE EXCEPTION 'invalid message' USING ERRCODE='22023'; END IF;
  SELECT * INTO m FROM public.dm_messages x WHERE x.id=_id;
  IF FOUND THEN
    IF m.sender_id <> me OR m.kind <> _kind OR m.story_id IS DISTINCT FROM _story THEN RAISE EXCEPTION 'id conflict' USING ERRCODE='23505'; END IF;
    RETURN NEXT m; RETURN;
  END IF;
  IF NOT public.can_view_story(_story) THEN RAISE EXCEPTION 'story unavailable' USING ERRCODE='P0002'; END IF;
  SELECT s.owner_id, s.audience INTO owner, aud FROM public.stories s WHERE s.id=_story;
  IF _kind='story_reply' THEN
    IF owner <> _to THEN RAISE EXCEPTION 'reply goes to story owner' USING ERRCODE='22023'; END IF;
  ELSE
    IF aud <> 'everyone' THEN RAISE EXCEPTION 'story unavailable' USING ERRCODE='P0002'; END IF;
    SELECT count(*) INTO n FROM (SELECT 1 FROM public.follows f WHERE (f.follower_id=me AND f.following_id=_to) OR (f.follower_id=_to AND f.following_id=me) FOR SHARE) t;
    IF n < 2 THEN RAISE EXCEPTION 'not a buddy' USING ERRCODE='42501'; END IF;
  END IF;
  INSERT INTO public.dm_conversations(user_a,user_b) VALUES (LEAST(me,_to),GREATEST(me,_to)) ON CONFLICT (user_a,user_b) DO NOTHING;
  SELECT c.id INTO conv FROM public.dm_conversations c WHERE c.user_a=LEAST(me,_to) AND c.user_b=GREATEST(me,_to);
  INSERT INTO public.dm_messages(id,conversation_id,sender_id,kind,body,story_id) VALUES (_id,conv,me,_kind,_body,_story)
    ON CONFLICT ON CONSTRAINT dm_messages_pkey DO NOTHING;
  SELECT * INTO m FROM public.dm_messages x WHERE x.id=_id;
  IF m.sender_id <> me OR m.kind <> _kind THEN RAISE EXCEPTION 'id conflict' USING ERRCODE='23505'; END IF;
  UPDATE public.dm_conversations c SET last_message_at=m.created_at, last_seq=m.seq, last_sender=me,
    last_preview = CASE WHEN _kind='story' THEN 'Shared a story' ELSE left('Replied to your story: '||m.body,140) END
    WHERE c.id=conv AND (c.last_seq IS NULL OR c.last_seq < m.seq);
  RETURN NEXT m;
END $$;

CREATE OR REPLACE FUNCTION public.story_tray()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 WITH vis AS (
   SELECT s.id, s.owner_id, s.published_at, EXISTS(SELECT 1 FROM public.story_views v WHERE v.story_id=s.id AND v.viewer_id=auth.uid()) AS seen
   FROM public.stories s
   WHERE (s.owner_id=auth.uid() OR EXISTS(SELECT 1 FROM public.follows f WHERE f.follower_id=auth.uid() AND f.following_id=s.owner_id))
     AND s.state='published' AND s.deleted_at IS NULL AND now() < s.expires_at AND public.can_view_story(s.id)
 ), g AS (
   SELECT owner_id, count(*) total, count(*) FILTER (WHERE NOT seen) unseen, max(published_at) latest FROM vis GROUP BY owner_id
 )
 SELECT COALESCE(jsonb_agg(jsonb_build_object('owner_id',g.owner_id,'username',p.username,'display_name',p.display_name,'avatar_url',p.avatar_url,'total',g.total,'unseen',g.unseen,'latest',g.latest)
   ORDER BY (g.owner_id=auth.uid()) DESC, (g.unseen>0) DESC, g.latest DESC),'[]'::jsonb)
 FROM (SELECT * FROM g ORDER BY (owner_id=auth.uid()) DESC, (unseen>0) DESC, latest DESC LIMIT 100) g JOIN public.profiles p ON p.id=g.owner_id;
$$;

CREATE OR REPLACE FUNCTION public.list_active_stories(_owner uuid, _after timestamp with time zone DEFAULT NULL::timestamp with time zone, _after_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb LANGUAGE sql STABLE SET search_path TO 'public' AS $function$
 WITH allowed AS (SELECT s.*, EXISTS(SELECT 1 FROM public.story_views v WHERE v.story_id=s.id AND v.viewer_id=auth.uid()) AS seen,
   EXISTS(SELECT 1 FROM public.story_likes l WHERE l.story_id=s.id AND l.user_id=auth.uid()) AS liked FROM public.stories s WHERE s.owner_id=_owner),
 page AS (SELECT * FROM allowed WHERE _after IS NULL OR (published_at,id) > (_after,_after_id) ORDER BY published_at,id LIMIT 50)
 SELECT jsonb_build_object('server_now',now(),'total',(SELECT count(*) FROM allowed),'unseen',(SELECT count(*) FROM allowed WHERE NOT seen),'items',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'owner_id',owner_id,'published_at',published_at,'expires_at',expires_at,'kind',kind,'mime',mime,'seen',seen,'liked',liked) ORDER BY published_at,id) FROM page),'[]'::jsonb));
$function$;

REVOKE ALL ON FUNCTION public.set_story_like(uuid,boolean), public.story_dm(uuid,uuid,uuid,text,text), public.story_tray() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_story_like(uuid,boolean), public.story_dm(uuid,uuid,uuid,text,text), public.story_tray() TO authenticated;