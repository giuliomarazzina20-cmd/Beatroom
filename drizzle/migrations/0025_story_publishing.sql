ALTER TABLE public.stories ADD COLUMN kind text CHECK (kind IN ('photo','video')), ADD COLUMN mime text, ADD COLUMN width integer, ADD COLUMN height integer, ADD COLUMN duration double precision;

CREATE TABLE public.story_operations (
 id uuid PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 path text NOT NULL UNIQUE,
 kind text NOT NULL CHECK (kind IN ('photo','video')),
 mime text NOT NULL,
 size bigint NOT NULL CHECK (size > 0),
 filename text NOT NULL,
 audience text NOT NULL CHECK (audience IN ('everyone','close_friends')),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.story_operations TO authenticated;
GRANT ALL ON public.story_operations TO service_role;
ALTER TABLE public.story_operations ENABLE ROW LEVEL SECURITY;
CREATE POLICY story_operations_owner_read ON public.story_operations FOR SELECT TO authenticated USING (owner_id = auth.uid());

CREATE FUNCTION public.prepare_story(_id uuid, _kind text, _mime text, _size bigint, _filename text, _ext text, _audience text) RETURNS SETOF public.story_operations LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid := auth.uid(); o public.story_operations;
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Sign in again' USING ERRCODE='42501'; END IF;
 IF _audience NOT IN ('everyone','close_friends') THEN RAISE EXCEPTION 'Choose an audience'; END IF;
 IF NOT ((_kind='photo' AND _mime IN ('image/jpeg','image/png','image/webp','image/gif') AND _ext IN ('jpg','jpeg','png','webp','gif') AND _size <= 20971520)
      OR (_kind='video' AND _mime IN ('video/mp4','video/quicktime','video/webm') AND _ext IN ('mp4','m4v','mov','webm') AND _size <= 104857600))
    OR _size <= 0 OR char_length(_filename) > 255 THEN RAISE EXCEPTION 'invalid file'; END IF;
 SELECT * INTO o FROM public.story_operations WHERE id=_id;
 IF FOUND THEN
  IF o.owner_id<>me OR o.kind<>_kind OR o.mime<>_mime OR o.size<>_size OR o.filename<>_filename OR o.audience<>_audience THEN RAISE EXCEPTION 'operation conflict' USING ERRCODE='42501'; END IF;
  RETURN NEXT o; RETURN;
 END IF;
 INSERT INTO public.story_operations(id,owner_id,path,kind,mime,size,filename,audience)
 VALUES(_id,me,me::text||'/'||_id::text||'/original.'||_ext,_kind,_mime,_size,_filename,_audience) RETURNING * INTO o;
 RETURN NEXT o;
END $$;
REVOKE ALL ON FUNCTION public.prepare_story(uuid,text,text,bigint,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prepare_story(uuid,text,text,bigint,text,text,text) TO authenticated;

CREATE FUNCTION public.cancel_story(_id uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.story_operations;
BEGIN
 SELECT * INTO o FROM public.story_operations WHERE id=_id AND owner_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='42501'; END IF;
 IF o.status='published' THEN RETURN 'published'; END IF;
 UPDATE public.story_operations SET status='cancelled' WHERE id=_id; RETURN 'cancelled';
END $$;
REVOKE ALL ON FUNCTION public.cancel_story(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_story(uuid) TO authenticated;

CREATE FUNCTION public.finalize_story(_actor uuid, _id uuid, _width integer, _height integer, _duration double precision)
RETURNS TABLE(id uuid, audience text, published_at timestamptz, expires_at timestamptz) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.story_operations;
BEGIN
 SELECT * INTO o FROM public.story_operations op WHERE op.id=_id AND op.owner_id=_actor FOR UPDATE;
 IF NOT FOUND OR o.status='cancelled' THEN RAISE EXCEPTION 'operation unavailable' USING ERRCODE='42501'; END IF;
 IF o.status='published' THEN
  RETURN QUERY SELECT s.id, s.audience, s.published_at, s.expires_at FROM public.stories s WHERE s.id=_id; RETURN;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='story-media' AND name=o.path AND (metadata->>'size')::bigint=o.size AND metadata->>'mimetype'=o.mime) THEN RAISE EXCEPTION 'upload incomplete'; END IF;
 IF _width<=0 OR _height<=0 OR (o.kind='video' AND (_duration IS NULL OR _duration<=0 OR _duration>60.5 OR _duration='Infinity'::float8)) THEN RAISE EXCEPTION 'invalid media'; END IF;
 INSERT INTO public.stories(id,owner_id,audience,state,kind,mime,width,height,duration) VALUES(o.id,o.owner_id,o.audience,'draft',o.kind,o.mime,_width,_height,CASE WHEN o.kind='video' THEN _duration END);
 INSERT INTO public.story_media(story_id,variant,path,ready) VALUES(o.id,'original',o.path,true);
 UPDATE public.stories s SET state='published' WHERE s.id=o.id;
 UPDATE public.story_operations op SET status='published' WHERE op.id=o.id;
 RETURN QUERY SELECT s.id, s.audience, s.published_at, s.expires_at FROM public.stories s WHERE s.id=_id;
END $$;
REVOKE ALL ON FUNCTION public.finalize_story(uuid,uuid,integer,integer,double precision) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_story(uuid,uuid,integer,integer,double precision) TO service_role;

CREATE POLICY "Owner uploads prepared story file" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='story-media' AND EXISTS(SELECT 1 FROM public.story_operations o WHERE o.path=name AND o.owner_id=auth.uid() AND o.status='pending'));
CREATE POLICY "Owner removes cancelled story upload" ON storage.objects FOR DELETE TO authenticated USING (bucket_id='story-media' AND EXISTS(SELECT 1 FROM public.story_operations o WHERE o.path=name AND o.owner_id=auth.uid() AND o.status='cancelled') AND NOT EXISTS(SELECT 1 FROM public.story_media m WHERE m.path=name));