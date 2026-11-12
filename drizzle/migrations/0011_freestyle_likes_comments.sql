CREATE OR REPLACE FUNCTION public.can_view_freestyle(_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.freestyles f WHERE f.id = _id AND (f.visibility = 'public' OR f.user_id = auth.uid()))
$$;

CREATE TABLE public.freestyle_likes (
  freestyle_id text NOT NULL REFERENCES public.freestyles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (freestyle_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.freestyle_likes TO authenticated;
GRANT ALL ON public.freestyle_likes TO service_role;
ALTER TABLE public.freestyle_likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View likes on visible posts" ON public.freestyle_likes FOR SELECT TO authenticated USING (public.can_view_freestyle(freestyle_id));
CREATE POLICY "Like visible posts as self" ON public.freestyle_likes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND public.can_view_freestyle(freestyle_id));
CREATE POLICY "Remove own likes" ON public.freestyle_likes FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE public.freestyle_comments (
  id uuid PRIMARY KEY,
  freestyle_id text NOT NULL REFERENCES public.freestyles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(btrim(body)) > 0 AND char_length(body) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX freestyle_comments_post_idx ON public.freestyle_comments (freestyle_id, created_at, id);
GRANT SELECT, INSERT, DELETE ON public.freestyle_comments TO authenticated;
GRANT ALL ON public.freestyle_comments TO service_role;
ALTER TABLE public.freestyle_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View comments on visible posts" ON public.freestyle_comments FOR SELECT TO authenticated USING (public.can_view_freestyle(freestyle_id));
CREATE POLICY "Comment on visible posts as self" ON public.freestyle_comments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND public.can_view_freestyle(freestyle_id));
CREATE POLICY "Delete own comments" ON public.freestyle_comments FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Server timestamp is authoritative
CREATE OR REPLACE FUNCTION public.freestyle_comment_ts() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.created_at := now(); RETURN NEW; END $$;
CREATE TRIGGER freestyle_comment_ts BEFORE INSERT ON public.freestyle_comments FOR EACH ROW EXECUTE FUNCTION public.freestyle_comment_ts();

-- Aggregated counts + viewer state; invoker so RLS hides inaccessible posts
CREATE OR REPLACE FUNCTION public.freestyle_stats(_ids text[])
RETURNS TABLE(freestyle_id text, likes integer, comments integer, liked boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT f.id,
    (SELECT count(*)::int FROM public.freestyle_likes l WHERE l.freestyle_id = f.id),
    (SELECT count(*)::int FROM public.freestyle_comments c WHERE c.freestyle_id = f.id),
    EXISTS (SELECT 1 FROM public.freestyle_likes l WHERE l.freestyle_id = f.id AND l.user_id = auth.uid())
  FROM public.freestyles f WHERE f.id = ANY(_ids)
$$;

-- Idempotent desired-state like
CREATE OR REPLACE FUNCTION public.set_freestyle_like(_id text, _liked boolean)
RETURNS TABLE(likes integer, liked boolean)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501'; END IF;
  IF _liked THEN
    IF NOT public.can_view_freestyle(_id) THEN RAISE EXCEPTION 'post unavailable' USING ERRCODE = 'P0002'; END IF;
    INSERT INTO public.freestyle_likes(freestyle_id, user_id) VALUES (_id, auth.uid()) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.freestyle_likes WHERE freestyle_id = _id AND user_id = auth.uid();
  END IF;
  RETURN QUERY SELECT (SELECT count(*)::int FROM public.freestyle_likes l WHERE l.freestyle_id = _id),
    EXISTS (SELECT 1 FROM public.freestyle_likes l WHERE l.freestyle_id = _id AND l.user_id = auth.uid());
END $$;
GRANT EXECUTE ON FUNCTION public.freestyle_stats(text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_freestyle_like(text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_freestyle(text) TO authenticated;