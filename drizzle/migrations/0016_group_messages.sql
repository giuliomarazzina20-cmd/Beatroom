CREATE TABLE public.dm_groups (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now(),
  last_seq bigint NOT NULL DEFAULT 0,
  last_sender uuid,
  last_preview text
);
CREATE TABLE public.dm_group_members (
  group_id uuid NOT NULL REFERENCES public.dm_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_read_seq bigint NOT NULL DEFAULT 0,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX dm_group_members_user_idx ON public.dm_group_members (user_id);
CREATE TABLE public.dm_group_messages (
  id uuid PRIMARY KEY,
  seq bigserial NOT NULL UNIQUE,
  group_id uuid NOT NULL REFERENCES public.dm_groups(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  kind text NOT NULL DEFAULT 'text' CHECK (kind IN ('text','system')),
  body text NOT NULL CHECK (length(btrim(body)) > 0 AND char_length(body) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX dm_group_messages_idx ON public.dm_group_messages (group_id, seq DESC);

GRANT SELECT ON public.dm_groups, public.dm_group_members, public.dm_group_messages TO authenticated;
GRANT ALL ON public.dm_groups, public.dm_group_members, public.dm_group_messages TO service_role;
ALTER TABLE public.dm_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dm_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dm_group_messages ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_group_member(_group uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.dm_group_members m WHERE m.group_id = _group AND m.user_id = auth.uid())
$$;
CREATE POLICY "Members view groups" ON public.dm_groups FOR SELECT TO authenticated USING (public.is_group_member(id));
CREATE POLICY "Members view members" ON public.dm_group_members FOR SELECT TO authenticated USING (public.is_group_member(group_id));
CREATE POLICY "Members view messages" ON public.dm_group_messages FOR SELECT TO authenticated USING (public.is_group_member(group_id));

CREATE OR REPLACE FUNCTION public.group_post(_group uuid, _id uuid, _sender uuid, _kind text, _body text) RETURNS public.dm_group_messages
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.dm_group_messages%ROWTYPE;
BEGIN
  INSERT INTO public.dm_group_messages(id, group_id, sender_id, kind, body) VALUES (_id, _group, _sender, _kind, _body) ON CONFLICT (id) DO NOTHING;
  SELECT * INTO m FROM public.dm_group_messages x WHERE x.id = _id;
  UPDATE public.dm_groups g SET last_message_at = m.created_at, last_seq = m.seq, last_sender = m.sender_id, last_preview = left(m.body, 140) WHERE g.id = _group AND g.last_seq < m.seq;
  RETURN m;
END $$;
REVOKE ALL ON FUNCTION public.group_post(uuid, uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;

-- Idempotent create: _id is the client key; members exclude the creator, 1..19 others
CREATE OR REPLACE FUNCTION public.create_dm_group(_id uuid, _name text, _members uuid[]) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); uname text; n int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.dm_groups g WHERE g.id = _id) THEN
    IF (SELECT created_by FROM public.dm_groups WHERE id = _id) <> me THEN RAISE EXCEPTION 'id conflict' USING ERRCODE = '23505'; END IF;
    RETURN _id;
  END IF;
  IF _name IS NULL OR length(btrim(_name)) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'invalid name' USING ERRCODE = '22023'; END IF;
  SELECT count(DISTINCT p.id) INTO n FROM public.profiles p WHERE p.id = ANY(_members) AND p.id <> me;
  IF n < 1 OR n > 19 THEN RAISE EXCEPTION 'choose 1 to 19 people' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.dm_groups(id, name, created_by) VALUES (_id, btrim(_name), me);
  INSERT INTO public.dm_group_members(group_id, user_id) SELECT _id, me UNION SELECT _id, p.id FROM public.profiles p WHERE p.id = ANY(_members) AND p.id <> me;
  SELECT username INTO uname FROM public.profiles WHERE id = me;
  PERFORM public.group_post(_id, gen_random_uuid(), NULL, 'system', '@' || uname || ' created the group');
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.send_group_dm(_group uuid, _id uuid, _body text) RETURNS SETOF public.dm_group_messages
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); m public.dm_group_messages%ROWTYPE;
BEGIN
  IF me IS NULL OR NOT public.is_group_member(_group) THEN RAISE EXCEPTION 'not a member' USING ERRCODE = '42501'; END IF;
  IF _body IS NULL OR length(btrim(_body)) = 0 OR char_length(_body) > 2000 THEN RAISE EXCEPTION 'invalid message' USING ERRCODE = '22023'; END IF;
  SELECT * INTO m FROM public.dm_group_messages x WHERE x.id = _id;
  IF FOUND THEN
    IF m.sender_id IS DISTINCT FROM me THEN RAISE EXCEPTION 'id conflict' USING ERRCODE = '23505'; END IF;
    RETURN NEXT m; RETURN;
  END IF;
  m := public.group_post(_group, _id, me, 'text', _body);
  RETURN NEXT m;
END $$;

CREATE OR REPLACE FUNCTION public.add_group_members(_group uuid, _members uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); r record; uname text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.dm_groups g WHERE g.id = _group AND g.created_by = me) OR NOT public.is_group_member(_group) THEN RAISE EXCEPTION 'only the creator can add people' USING ERRCODE = '42501'; END IF;
  IF (SELECT count(*) FROM public.dm_group_members WHERE group_id = _group) + coalesce(array_length(_members, 1), 0) > 20 THEN RAISE EXCEPTION 'groups are limited to 20 people' USING ERRCODE = '22023'; END IF;
  SELECT username INTO uname FROM public.profiles WHERE id = me;
  FOR r IN SELECT p.id, p.username FROM public.profiles p WHERE p.id = ANY(_members) AND NOT EXISTS (SELECT 1 FROM public.dm_group_members m WHERE m.group_id = _group AND m.user_id = p.id) LOOP
    INSERT INTO public.dm_group_members(group_id, user_id, last_read_seq) VALUES (_group, r.id, (SELECT last_seq FROM public.dm_groups WHERE id = _group));
    PERFORM public.group_post(_group, gen_random_uuid(), NULL, 'system', '@' || uname || ' added @' || r.username);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.leave_dm_group(_group uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); uname text;
BEGIN
  IF NOT public.is_group_member(_group) THEN RETURN; END IF;
  SELECT username INTO uname FROM public.profiles WHERE id = me;
  DELETE FROM public.dm_group_members WHERE group_id = _group AND user_id = me;
  IF NOT EXISTS (SELECT 1 FROM public.dm_group_members WHERE group_id = _group) THEN DELETE FROM public.dm_groups WHERE id = _group;
  ELSE PERFORM public.group_post(_group, gen_random_uuid(), NULL, 'system', '@' || uname || ' left the group'); END IF;
END $$;

CREATE OR REPLACE FUNCTION public.mark_group_read(_group uuid, _seq bigint) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.dm_group_members SET last_read_seq = GREATEST(last_read_seq, _seq) WHERE group_id = _group AND user_id = auth.uid()
$$;

REVOKE EXECUTE ON FUNCTION public.is_group_member(uuid), public.create_dm_group(uuid, text, uuid[]), public.send_group_dm(uuid, uuid, text), public.add_group_members(uuid, uuid[]), public.leave_dm_group(uuid), public.mark_group_read(uuid, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_group_member(uuid), public.create_dm_group(uuid, text, uuid[]), public.send_group_dm(uuid, uuid, text), public.add_group_members(uuid, uuid[]), public.leave_dm_group(uuid), public.mark_group_read(uuid, bigint) TO authenticated;

ALTER TABLE public.notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (type = ANY (ARRAY['new_follower','new_buddy','producer_new_beat','beat_rating','beat_used','saved_beat','beat_comment','beatroom_invite','invite_declined','direct_message','freestyle_like','freestyle_comment','group_message']));

CREATE OR REPLACE FUNCTION public.on_group_message_notification() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; uname text; gname text;
BEGIN
  IF NEW.kind <> 'text' OR NEW.sender_id IS NULL THEN RETURN NEW; END IF;
  SELECT username INTO uname FROM public.profiles WHERE id = NEW.sender_id;
  SELECT name INTO gname FROM public.dm_groups WHERE id = NEW.group_id;
  FOR r IN SELECT user_id FROM public.dm_group_members WHERE group_id = NEW.group_id AND user_id <> NEW.sender_id LOOP
    PERFORM public.notify(r.user_id, NEW.sender_id, 'group_message', NEW.group_id::text, 'Beat message', '@' || uname || ' in ' || left(gname, 60) || ': ' || left(NEW.body, 80));
  END LOOP;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.on_group_message_notification() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER dm_group_message_notification AFTER INSERT ON public.dm_group_messages FOR EACH ROW EXECUTE FUNCTION public.on_group_message_notification();

ALTER PUBLICATION supabase_realtime ADD TABLE public.dm_group_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.dm_groups;