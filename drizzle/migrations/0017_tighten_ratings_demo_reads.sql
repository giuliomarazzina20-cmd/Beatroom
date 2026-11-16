DROP POLICY IF EXISTS "Signed-in users can view beat ratings" ON public.beat_ratings;
CREATE POLICY "Reviewers and producers can view beat ratings" ON public.beat_ratings FOR SELECT TO authenticated
USING (auth.uid() = reviewer_id OR EXISTS (SELECT 1 FROM public.beats b WHERE b.id = beat_id AND b.producer_id = auth.uid()));
DROP POLICY IF EXISTS "Signed-in users can see demo accounts" ON public.demo_accounts;
CREATE POLICY "Users can see own demo flag" ON public.demo_accounts FOR SELECT TO authenticated USING (auth.uid() = user_id);