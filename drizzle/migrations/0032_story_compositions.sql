CREATE TABLE public.story_compositions (
 story_id uuid PRIMARY KEY REFERENCES public.stories(id) ON DELETE CASCADE,
 composition jsonb NOT NULL DEFAULT '{"overlays":[],"beat":null}'::jsonb
);
GRANT SELECT ON public.story_compositions TO authenticated;
GRANT ALL ON public.story_compositions TO service_role;
ALTER TABLE public.story_compositions ENABLE ROW LEVEL SECURITY;
CREATE POLICY story_composition_authorized_read ON public.story_compositions FOR SELECT TO authenticated USING (public.can_view_story(story_id));
CREATE FUNCTION public.finalize_composed_story(_actor uuid, _id uuid, _width integer, _height integer, _duration double precision, _composition jsonb)
RETURNS TABLE(id uuid, audience text, published_at timestamptz, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.story_operations;
BEGIN
 SELECT * INTO o FROM public.story_operations WHERE story_operations.id=_id AND owner_id=_actor FOR UPDATE;
 IF NOT FOUND OR o.status='cancelled' THEN RAISE EXCEPTION 'operation unavailable' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(_composition)<>'object' OR octet_length(_composition::text)>40000 THEN RAISE EXCEPTION 'invalid composition'; END IF;
 IF o.audience='close_friends' AND o.status<>'published' AND NOT EXISTS(SELECT 1 FROM public.close_friends WHERE owner_id=_actor) THEN RAISE EXCEPTION 'Configure Close friends first'; END IF;
 RETURN QUERY SELECT * FROM public.finalize_story(_actor,_id,_width,_height,_duration);
 INSERT INTO public.story_compositions(story_id,composition) VALUES (_id,_composition) ON CONFLICT (story_id) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.finalize_composed_story(uuid,uuid,integer,integer,double precision,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_composed_story(uuid,uuid,integer,integer,double precision,jsonb) TO service_role;