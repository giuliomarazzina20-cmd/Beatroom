CREATE OR REPLACE FUNCTION public.guard_profile_role() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND coalesce(current_setting('beatroom.role_change', true), '') <> 'on' THEN
    RAISE EXCEPTION 'role changes go through set_my_role' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_profile_role ON public.profiles;
CREATE TRIGGER guard_profile_role BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_profile_role();

CREATE OR REPLACE FUNCTION public.set_my_role(_role public.user_role) RETURNS public.user_role LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501'; END IF;
  PERFORM set_config('beatroom.role_change', 'on', true);
  UPDATE public.profiles SET role = _role WHERE id = me;
  PERFORM set_config('beatroom.role_change', 'off', true);
  RETURN _role;
END $$;
REVOKE ALL ON FUNCTION public.set_my_role(public.user_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_role(public.user_role) TO authenticated;

DROP POLICY IF EXISTS "Read own or public freestyle audio" ON storage.objects;
CREATE POLICY "Read own freestyle audio" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'freestyle-audio' AND split_part(name, '/', 1) = (select auth.uid()::text));
DROP POLICY IF EXISTS "Signed-in users can listen to beat audio" ON storage.objects;
CREATE POLICY "Producers read own beat audio" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'beat-audio' AND split_part(name, '/', 1) = (select auth.uid()::text));