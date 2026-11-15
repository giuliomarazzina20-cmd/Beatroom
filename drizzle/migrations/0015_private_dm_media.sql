ALTER TABLE public.dm_messages ADD COLUMN media_path text, ADD COLUMN media_mime text, ADD COLUMN media_size bigint, ADD COLUMN media_width integer, ADD COLUMN media_height integer, ADD COLUMN media_duration double precision;
ALTER TABLE public.dm_messages DROP CONSTRAINT dm_messages_kind_check, DROP CONSTRAINT dm_messages_body_check;
ALTER TABLE public.dm_messages ADD CONSTRAINT dm_messages_kind_check CHECK (kind IN ('text','photo','video')), ADD CONSTRAINT dm_messages_body_check CHECK (char_length(body) <= 2000 AND (kind <> 'text' OR length(btrim(body)) > 0)), ADD CONSTRAINT dm_messages_media_check CHECK ((kind='text' AND media_path IS NULL) OR (kind IN ('photo','video') AND media_path IS NOT NULL AND media_size BETWEEN 1 AND 209715200 AND media_width > 0 AND media_height > 0));
CREATE TABLE public.dm_media_operations (id uuid PRIMARY KEY, sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, conversation_id uuid NOT NULL REFERENCES public.dm_conversations(id) ON DELETE CASCADE, path text NOT NULL UNIQUE, kind text NOT NULL CHECK(kind IN ('photo','video')), mime text NOT NULL CHECK(mime IN ('image/jpeg','image/png','image/gif','image/webp','video/mp4','video/quicktime','video/webm')), size bigint NOT NULL CHECK(size BETWEEN 1 AND 209715200), filename text NOT NULL, body text NOT NULL CHECK(char_length(body)<=2000), status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','cancelled','sent')), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.dm_media_operations TO authenticated;
GRANT ALL ON public.dm_media_operations TO service_role;
ALTER TABLE public.dm_media_operations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Sender reads own media operations" ON public.dm_media_operations FOR SELECT TO authenticated USING(sender_id=auth.uid());
CREATE OR REPLACE FUNCTION public.prepare_dm_media(_to uuid, _id uuid, _kind text, _mime text, _size bigint, _filename text, _ext text, _body text) RETURNS SETOF public.dm_media_operations LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); c uuid; o public.dm_media_operations;
BEGIN
IF me IS NULL OR _to IS NULL OR _to=me THEN RAISE EXCEPTION 'invalid recipient' USING ERRCODE='42501'; END IF;
IF _ext NOT IN ('jpg','jpeg','png','gif','webp','mp4','m4v','mov','webm') OR char_length(_filename)>255 THEN RAISE EXCEPTION 'invalid file'; END IF;
SELECT * INTO o FROM public.dm_media_operations WHERE id=_id;
IF FOUND THEN
IF o.sender_id<>me OR o.recipient_id<>_to OR o.kind<>_kind OR o.mime<>_mime OR o.size<>_size OR o.filename<>_filename OR o.body<>_body THEN RAISE EXCEPTION 'operation conflict'; END IF;
RETURN NEXT o; RETURN; END IF;
INSERT INTO public.dm_conversations(user_a,user_b) VALUES(LEAST(me,_to),GREATEST(me,_to)) ON CONFLICT(user_a,user_b) DO NOTHING;
SELECT id INTO c FROM public.dm_conversations WHERE user_a=LEAST(me,_to) AND user_b=GREATEST(me,_to);
INSERT INTO public.dm_media_operations(id,sender_id,recipient_id,conversation_id,path,kind,mime,size,filename,body) VALUES(_id,me,_to,c,me::text||'/'||c::text||'/'||_id::text||'.'||_ext,_kind,_mime,_size,_filename,_body) RETURNING * INTO o;
RETURN NEXT o;
END $$;
REVOKE ALL ON FUNCTION public.prepare_dm_media(uuid,uuid,text,text,bigint,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.prepare_dm_media(uuid,uuid,text,text,bigint,text,text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.cancel_dm_media(_id uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.dm_media_operations;
BEGIN SELECT * INTO o FROM public.dm_media_operations WHERE id=_id AND sender_id=auth.uid() FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='42501'; END IF;
IF o.status='sent' THEN RETURN 'sent'; END IF;
UPDATE public.dm_media_operations SET status='cancelled' WHERE id=_id; RETURN 'cancelled'; END $$;
REVOKE ALL ON FUNCTION public.cancel_dm_media(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cancel_dm_media(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.finalize_dm_media(_actor uuid,_id uuid,_width integer,_height integer,_duration double precision) RETURNS SETOF public.dm_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.dm_media_operations; m public.dm_messages;
BEGIN
SELECT * INTO o FROM public.dm_media_operations WHERE id=_id AND sender_id=_actor FOR UPDATE;
IF NOT FOUND OR o.status='cancelled' THEN RAISE EXCEPTION 'operation unavailable' USING ERRCODE='42501'; END IF;
IF NOT EXISTS(SELECT 1 FROM public.dm_conversations WHERE id=o.conversation_id AND (user_a=_actor OR user_b=_actor) AND (user_a=o.recipient_id OR user_b=o.recipient_id)) THEN RAISE EXCEPTION 'not participant' USING ERRCODE='42501'; END IF;
IF o.status='sent' THEN RETURN QUERY SELECT * FROM public.dm_messages WHERE id=_id; RETURN; END IF;
IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='dm-media' AND name=o.path AND (metadata->>'size')::bigint=o.size AND metadata->>'mimetype'=o.mime) THEN RAISE EXCEPTION 'upload incomplete'; END IF;
IF _width<=0 OR _height<=0 OR (o.kind='video' AND (_duration IS NULL OR _duration<=0 OR _duration='Infinity'::float8)) THEN RAISE EXCEPTION 'invalid media'; END IF;
INSERT INTO public.dm_messages(id,conversation_id,sender_id,kind,body,media_path,media_mime,media_size,media_width,media_height,media_duration) VALUES(o.id,o.conversation_id,o.sender_id,o.kind,o.body,o.path,o.mime,o.size,_width,_height,_duration) RETURNING * INTO m;
UPDATE public.dm_media_operations SET status='sent' WHERE id=_id;
UPDATE public.dm_conversations SET last_message_at=m.created_at,last_seq=m.seq,last_sender=_actor,last_preview=CASE WHEN o.kind='photo' THEN 'Photo' ELSE 'Video' END||CASE WHEN o.body<>'' THEN ': '||left(o.body,130) ELSE '' END WHERE id=o.conversation_id AND (last_seq IS NULL OR last_seq<m.seq);
RETURN NEXT m;
END $$;
REVOKE ALL ON FUNCTION public.finalize_dm_media(uuid,uuid,integer,integer,double precision) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_dm_media(uuid,uuid,integer,integer,double precision) TO service_role;
CREATE POLICY "Sender uploads prepared DM file" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='dm-media' AND EXISTS(SELECT 1 FROM public.dm_media_operations o WHERE o.path=name AND o.sender_id=auth.uid() AND o.status='pending' AND public.is_dm_participant(o.conversation_id)));
CREATE POLICY "Participants read confirmed DM files" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='dm-media' AND (EXISTS(SELECT 1 FROM public.dm_messages m WHERE m.media_path=name AND public.is_dm_participant(m.conversation_id)) OR EXISTS(SELECT 1 FROM public.dm_media_operations o WHERE o.path=name AND o.sender_id=auth.uid())));
CREATE POLICY "Sender removes cancelled DM uploads" ON storage.objects FOR DELETE TO authenticated USING(bucket_id='dm-media' AND EXISTS(SELECT 1 FROM public.dm_media_operations o WHERE o.path=name AND o.sender_id=auth.uid() AND o.status='cancelled') AND NOT EXISTS(SELECT 1 FROM public.dm_messages m WHERE m.media_path=name));