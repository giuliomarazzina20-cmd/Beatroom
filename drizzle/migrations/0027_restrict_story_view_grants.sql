REVOKE ALL ON public.story_views FROM anon, authenticated;
GRANT SELECT ON public.story_views TO authenticated;
GRANT ALL ON public.story_views TO service_role;