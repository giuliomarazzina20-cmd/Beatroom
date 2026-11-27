CREATE OR REPLACE FUNCTION public.finalize_story(_actor uuid, _id uuid, _width integer, _height integer, _duration double precision)
RETURNS TABLE(id uuid, audience text, published_at timestamptz, expires_at timestamptz) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.story_operations;
BEGIN
 SELECT * INTO o FROM public.story_operations op WHERE op.id=_id AND op.owner_id=_actor FOR UPDATE;
 IF NOT FOUND OR o.status='cancelled' THEN RAISE EXCEPTION 'operation unavailable' USING ERRCODE='42501'; END IF;
 IF o.status='published' THEN
  RETURN QUERY SELECT s.id, s.audience, s.published_at, s.expires_at FROM public.stories s WHERE s.id=_id; RETURN;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='story-media' AND name=o.path AND (metadata->>'size')::bigint=o.size AND metadata->>'mimetype'=o.mime) THEN RAISE EXCEPTION 'upload incomplete'; END IF;
 IF _width<=0 OR _height<=0 OR (o.kind='video' AND (_duration IS NULL OR _duration<=0 OR _duration>17.5 OR _duration='Infinity'::float8)) THEN RAISE EXCEPTION 'invalid media'; END IF;
 INSERT INTO public.stories(id,owner_id,audience,state,kind,mime,width,height,duration) VALUES(o.id,o.owner_id,o.audience,'draft',o.kind,o.mime,_width,_height,CASE WHEN o.kind='video' THEN _duration END);
 INSERT INTO public.story_media(story_id,variant,path,ready) VALUES(o.id,'original',o.path,true);
 UPDATE public.stories s SET state='published' WHERE s.id=o.id;
 UPDATE public.story_operations op SET status='published' WHERE op.id=o.id;
 RETURN QUERY SELECT s.id, s.audience, s.published_at, s.expires_at FROM public.stories s WHERE s.id=_id;
END $$;
REVOKE ALL ON FUNCTION public.finalize_story(uuid,uuid,integer,integer,double precision) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_story(uuid,uuid,integer,integer,double precision) TO service_role;