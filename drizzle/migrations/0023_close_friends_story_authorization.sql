CREATE TABLE public.close_friends (
 owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 member_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id, member_id),
 CONSTRAINT close_friends_not_self CHECK(owner_id <> member_id)
);
GRANT SELECT ON public.close_friends TO authenticated;
GRANT ALL ON public.close_friends TO service_role;
ALTER TABLE public.close_friends ENABLE ROW LEVEL SECURITY;
CREATE POLICY close_friends_owner_read ON public.close_friends FOR SELECT TO authenticated USING(owner_id = auth.uid());
CREATE FUNCTION public.set_close_friend(_member uuid, _present boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid();
BEGIN
 IF actor IS NULL THEN RAISE EXCEPTION 'Sign in again'; END IF;
 IF _member IS NULL OR _member = actor THEN RAISE EXCEPTION 'Account unavailable'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text || ':' || _member::text,0));
 IF _present THEN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=_member) THEN RAISE EXCEPTION 'Account unavailable'; END IF;
  INSERT INTO public.close_friends(owner_id,member_id) VALUES(actor,_member) ON CONFLICT DO NOTHING;
 ELSE
  DELETE FROM public.close_friends WHERE owner_id=actor AND member_id=_member;
 END IF;
 RETURN EXISTS(SELECT 1 FROM public.close_friends WHERE owner_id=actor AND member_id=_member);
END $$;
REVOKE ALL ON FUNCTION public.set_close_friend(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_close_friend(uuid,boolean) TO authenticated;
CREATE TABLE public.stories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 audience text NOT NULL DEFAULT 'everyone' CHECK(audience IN ('everyone','close_friends')),
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','published')),
 published_at timestamptz,
 expires_at timestamptz,
 deleted_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.stories TO authenticated;
GRANT ALL ON public.stories TO service_role;
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.story_media (
 story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
 variant text NOT NULL CHECK(variant IN ('original','thumbnail','converted')),
 path text NOT NULL UNIQUE,
 ready boolean NOT NULL DEFAULT false,
 PRIMARY KEY(story_id,variant)
);
GRANT SELECT ON public.story_media TO authenticated;
GRANT ALL ON public.story_media TO service_role;
ALTER TABLE public.story_media ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.can_view_story(_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS (
  SELECT 1 FROM public.stories s
  WHERE s.id=_id AND s.state='published' AND s.deleted_at IS NULL
   AND s.published_at <= now() AND now() < s.expires_at
   AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=s.owner_id)
   AND EXISTS(SELECT 1 FROM public.story_media m WHERE m.story_id=s.id AND m.variant='original' AND m.ready AND split_part(m.path,'/',1)=s.owner_id::text)
   AND (s.owner_id=auth.uid() OR s.audience='everyone' OR
    (s.audience='close_friends' AND EXISTS(SELECT 1 FROM public.close_friends c WHERE c.owner_id=s.owner_id AND c.member_id=auth.uid())))
 );
$$;
REVOKE ALL ON FUNCTION public.can_view_story(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_story(uuid) TO authenticated;
CREATE POLICY stories_authorized_read ON public.stories FOR SELECT TO authenticated USING(public.can_view_story(id));
CREATE POLICY story_media_authorized_read ON public.story_media FOR SELECT TO authenticated USING(ready AND public.can_view_story(story_id));
CREATE FUNCTION public.validate_story_media() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.stories WHERE id=NEW.story_id AND split_part(NEW.path,'/',1)=owner_id::text)
 OR NEW.path LIKE '%..%' THEN RAISE EXCEPTION 'Invalid story media path'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_story_media BEFORE INSERT OR UPDATE ON public.story_media FOR EACH ROW EXECUTE FUNCTION public.validate_story_media();
CREATE FUNCTION public.validate_story_lifetime() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.owner_id <> OLD.owner_id THEN RAISE EXCEPTION 'Story owner cannot change'; END IF;
 IF NEW.deleted_at IS NOT NULL THEN
  IF TG_OP='INSERT' OR OLD.deleted_at IS NULL THEN NEW.deleted_at:=now(); ELSE NEW.deleted_at:=OLD.deleted_at; END IF;
 ELSIF TG_OP='UPDATE' AND OLD.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'Deleted story cannot be restored'; END IF;
 IF NEW.state='published' THEN
  IF NOT EXISTS(SELECT 1 FROM public.story_media WHERE story_id=NEW.id AND variant='original' AND ready) THEN RAISE EXCEPTION 'Story upload incomplete'; END IF;
  IF TG_OP='INSERT' OR OLD.published_at IS NULL THEN NEW.published_at:=now(); ELSE NEW.published_at:=OLD.published_at; END IF;
  NEW.expires_at:=NEW.published_at + interval '24 hours';
 ELSE
  IF TG_OP='UPDATE' AND OLD.published_at IS NOT NULL THEN RAISE EXCEPTION 'Published story cannot become draft'; END IF;
  NEW.published_at:=NULL; NEW.expires_at:=NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_story_lifetime BEFORE INSERT OR UPDATE ON public.stories FOR EACH ROW EXECUTE FUNCTION public.validate_story_lifetime();