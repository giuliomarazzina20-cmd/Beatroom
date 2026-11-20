REVOKE ALL ON public.close_friends, public.stories, public.story_media FROM anon, authenticated;
GRANT SELECT ON public.close_friends, public.stories, public.story_media TO authenticated;
GRANT ALL ON public.close_friends, public.stories, public.story_media TO service_role;