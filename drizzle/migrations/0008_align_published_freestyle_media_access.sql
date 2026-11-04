ALTER POLICY "Read own or public freestyle audio" ON storage.objects TO authenticated USING (
  bucket_id = 'freestyle-audio' AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.freestyles f WHERE f.audio_path = objects.name AND f.visibility = 'public')
  )
);
CREATE OR REPLACE FUNCTION public.validate_freestyle_media_owner() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.audio_path IS NOT NULL AND split_part(NEW.audio_path, '/', 1) <> NEW.user_id::text THEN
    RAISE EXCEPTION 'Recording media must belong to its author';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER freestyle_media_owner BEFORE INSERT OR UPDATE OF audio_path, user_id ON public.freestyles FOR EACH ROW EXECUTE FUNCTION public.validate_freestyle_media_owner();