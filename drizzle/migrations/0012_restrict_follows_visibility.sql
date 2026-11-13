DROP POLICY IF EXISTS "Signed-in users can view follows" ON public.follows;
CREATE POLICY "Users view own follow relationships" ON public.follows FOR SELECT TO authenticated
  USING (auth.uid() = follower_id OR auth.uid() = following_id);

-- Aggregate counts only (no edges) for profile headers and rankings
CREATE OR REPLACE FUNCTION public.profile_follow_stats(_ids uuid[])
RETURNS TABLE(profile_id uuid, followers integer, following integer, buddies integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id,
    (SELECT count(*)::int FROM public.follows f WHERE f.following_id = p.id),
    (SELECT count(*)::int FROM public.follows f WHERE f.follower_id = p.id),
    (SELECT count(*)::int FROM public.follows a JOIN public.follows b ON b.follower_id = a.following_id AND b.following_id = a.follower_id WHERE a.follower_id = p.id)
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL AND p.id = ANY(_ids)
$$;

-- Paginated relationship list for a profile (followers / following / buddies), newest first
CREATE OR REPLACE FUNCTION public.list_profile_relations(_user uuid, _mode text, _offset integer, _limit integer)
RETURNS TABLE(profile_id uuid, total bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501'; END IF;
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

-- "Followed by": people the caller follows who follow the owner (always scoped to the caller)
CREATE OR REPLACE FUNCTION public.followed_by_mutuals(_owner uuid, _offset integer, _limit integer)
RETURNS TABLE(profile_id uuid, total bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT f.follower_id, count(*) OVER ()
  FROM public.follows f
  WHERE auth.uid() IS NOT NULL AND f.following_id = _owner
    AND EXISTS (SELECT 1 FROM public.follows m WHERE m.follower_id = auth.uid() AND m.following_id = f.follower_id)
  ORDER BY f.created_at DESC, f.id DESC
  OFFSET GREATEST(_offset, 0) LIMIT LEAST(GREATEST(_limit, 1), 100)
$$;

REVOKE EXECUTE ON FUNCTION public.profile_follow_stats(uuid[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.list_profile_relations(uuid, text, integer, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.followed_by_mutuals(uuid, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.profile_follow_stats(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_profile_relations(uuid, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.followed_by_mutuals(uuid, integer, integer) TO authenticated;