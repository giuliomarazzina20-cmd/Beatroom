CREATE OR REPLACE FUNCTION public.list_profile_relations(_user uuid, _mode text, _offset integer, _limit integer)
RETURNS TABLE(profile_id uuid, total bigint)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501'; END IF;
  IF _user IS DISTINCT FROM auth.uid() THEN RETURN; END IF;
  IF _mode NOT IN ('followers','following','buddies') THEN RAISE EXCEPTION 'invalid mode'; END IF;
  _limit := LEAST(GREATEST(_limit, 1), 100); _offset := GREATEST(_offset, 0);
  RETURN QUERY
  WITH rel AS (
    SELECT CASE WHEN _mode = 'following' THEN f.following_id ELSE f.follower_id END AS pid, f.created_at, f.id
    FROM public.follows f
    WHERE (_mode = 'following' AND f.follower_id = _user)
       OR (_mode = 'followers' AND f.following_id = _user)
       OR (_mode = 'buddies' AND f.following_id = _user AND EXISTS (SELECT 1 FROM public.follows g WHERE g.follower_id = _user AND g.following_id = f.follower_id))
  )
  SELECT rel.pid, count(*) OVER () FROM rel ORDER BY rel.created_at DESC, rel.id DESC OFFSET _offset LIMIT _limit;
END $$;

ALTER FUNCTION public.followed_by_mutuals(uuid, integer, integer) SECURITY INVOKER;

REVOKE EXECUTE ON FUNCTION public.list_profile_relations(uuid, text, integer, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.followed_by_mutuals(uuid, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_profile_relations(uuid, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.followed_by_mutuals(uuid, integer, integer) TO authenticated;