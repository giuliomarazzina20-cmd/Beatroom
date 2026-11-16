ALTER POLICY "Read own or public freestyle audio" ON storage.objects TO authenticated USING (
  bucket_id = 'freestyle-audio' AND auth.uid() IS NOT NULL AND (
    split_part(name, '/', 1) = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.freestyles f
      WHERE f.audio_path = storage.objects.name
        AND f.visibility = 'public'
        AND f.user_id::text = split_part(storage.objects.name, '/', 1)
    )
  )
);
ALTER POLICY "Signed-in users can listen to beat audio" ON storage.objects TO authenticated USING (
  bucket_id = 'beat-audio' AND auth.uid() IS NOT NULL AND (
    split_part(name, '/', 1) = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.beats b
      WHERE b.audio_path = storage.objects.name
        AND b.producer_id::text = split_part(storage.objects.name, '/', 1)
    )
  )
);