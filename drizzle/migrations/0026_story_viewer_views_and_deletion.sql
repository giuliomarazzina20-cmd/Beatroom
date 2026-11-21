CREATE TABLE public.story_views (
 story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
 viewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 viewed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(story_id,viewer_id)
);
GRANT SELECT ON public.story_views TO authenticated;
GRANT ALL ON public.story_views TO service_role;
ALTER TABLE public.story_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY story_views_private_read ON public.story_views FOR SELECT TO authenticated USING (
 public.can_view_story(story_id) AND (viewer_id=auth.uid() OR EXISTS(SELECT 1 FROM public.stories s WHERE s.id=story_id AND s.owner_id=auth.uid()))
);
CREATE INDEX story_views_owner_page ON public.story_views(story_id,viewed_at,viewer_id);
CREATE INDEX stories_owner_order ON public.stories(owner_id,published_at,id) WHERE deleted_at IS NULL AND state='published';

CREATE FUNCTION public.list_active_stories(_owner uuid, _after timestamptz DEFAULT NULL, _after_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SET search_path=public AS $$
 WITH allowed AS (SELECT s.*, EXISTS(SELECT 1 FROM public.story_views v WHERE v.story_id=s.id AND v.viewer_id=auth.uid()) AS seen FROM public.stories s WHERE s.owner_id=_owner),
 page AS (SELECT * FROM allowed WHERE _after IS NULL OR (published_at,id) > (_after,_after_id) ORDER BY published_at,id LIMIT 50)
 SELECT jsonb_build_object('server_now',now(),'total',(SELECT count(*) FROM allowed),'unseen',(SELECT count(*) FROM allowed WHERE NOT seen),'items',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'owner_id',owner_id,'published_at',published_at,'expires_at',expires_at,'kind',kind,'mime',mime,'seen',seen) ORDER BY published_at,id) FROM page),'[]'::jsonb));
$$;
CREATE FUNCTION public.story_status(_id uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT jsonb_build_object('server_now',now(),'story',(SELECT jsonb_build_object('id',id,'expires_at',expires_at,'published_at',published_at) FROM public.stories WHERE id=_id));
$$;
CREATE FUNCTION public.record_story_view(_id uuid) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor uuid:=auth.uid(); stamp timestamptz;
BEGIN
 IF actor IS NULL THEN RAISE EXCEPTION 'Sign in again'; END IF;
 PERFORM 1 FROM public.stories WHERE id=_id FOR SHARE;
 IF NOT public.can_view_story(_id) THEN RAISE EXCEPTION 'Story unavailable'; END IF;
 INSERT INTO public.story_views(story_id,viewer_id) VALUES(_id,actor) ON CONFLICT DO NOTHING;
 SELECT viewed_at INTO stamp FROM public.story_views WHERE story_id=_id AND viewer_id=actor;
 RETURN stamp;
END $$;
CREATE FUNCTION public.story_viewers(_id uuid,_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.stories WHERE id=_id AND owner_id=auth.uid()) OR NOT public.can_view_story(_id) THEN RAISE EXCEPTION 'Story unavailable'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM public.story_views v JOIN public.stories s ON s.id=v.story_id WHERE v.story_id=_id AND v.viewer_id<>s.owner_id),'items',COALESCE((SELECT jsonb_agg(row_to_json(p)) FROM (SELECT v.viewer_id,p.username,p.display_name,p.avatar_url,v.viewed_at FROM public.story_views v JOIN public.profiles p ON p.id=v.viewer_id JOIN public.stories s ON s.id=v.story_id WHERE v.story_id=_id AND v.viewer_id<>s.owner_id ORDER BY v.viewed_at,v.viewer_id LIMIT 30 OFFSET greatest(0,least(_offset,100000))) p),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.delete_story(_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE item public.stories;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in again'; END IF;
 SELECT * INTO item FROM public.stories WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR item.owner_id<>auth.uid() THEN RAISE EXCEPTION 'Story unavailable'; END IF;
 IF item.deleted_at IS NULL THEN UPDATE public.stories SET deleted_at=now() WHERE id=_id; END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.list_active_stories(uuid,timestamptz,uuid), public.story_status(uuid), public.record_story_view(uuid), public.story_viewers(uuid,integer), public.delete_story(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.list_active_stories(uuid,timestamptz,uuid), public.story_status(uuid), public.record_story_view(uuid), public.story_viewers(uuid,integer), public.delete_story(uuid) TO authenticated;