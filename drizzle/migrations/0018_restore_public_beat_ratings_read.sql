DROP POLICY IF EXISTS "Rating reader or beat producer can read" ON public.beat_ratings;
CREATE POLICY "Anyone can read beat ratings"
ON public.beat_ratings
FOR SELECT
TO authenticated
USING (true);