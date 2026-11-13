CREATE TABLE public.dm_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_b uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz,
  last_seq bigint,
  last_sender uuid,
  last_preview text,
  CONSTRAINT dm_pair_ordered CHECK (user_a < user_b),
  CONSTRAINT dm_pair_unique UNIQUE (user_a, user_b)
);
CREATE INDEX dm_conv_a_idx ON public.dm_conversations (user_a, last_message_at DESC, id DESC);
CREATE INDEX dm_conv_b_idx ON public.dm_conversations (user_b, last_message_at DESC, id DESC);
GRANT SELECT ON public.dm_conversations TO authenticated;
GRANT ALL ON public.dm_conversations TO service_role;
ALTER TABLE public.dm_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants view conversations" ON public.dm_conversations FOR SELECT TO authenticated USING (auth.uid() = user_a OR auth.uid() = user_b);

CREATE TABLE public.dm_messages (
  id uuid PRIMARY KEY,
  seq bigserial NOT NULL UNIQUE,
  conversation_id uuid NOT NULL REFERENCES public.dm_conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'text' CHECK (kind IN ('text')),
  body text NOT NULL CHECK (length(btrim(body)) > 0 AND char_length(body) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX dm_messages_conv_idx ON public.dm_messages (conversation_id, seq DESC);
GRANT SELECT ON public.dm_messages TO authenticated;
GRANT ALL ON public.dm_messages TO service_role;
ALTER TABLE public.dm_messages ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.is_dm_participant(_conv uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.dm_conversations c WHERE c.id = _conv AND (c.user_a = auth.uid() OR c.user_b = auth.uid()))
$$;
CREATE POLICY "Participants view messages" ON public.dm_messages FOR SELECT TO authenticated USING (public.is_dm_participant(conversation_id));

CREATE TABLE public.dm_reads (
  conversation_id uuid NOT NULL REFERENCES public.dm_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_read_seq bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);
GRANT SELECT ON public.dm_reads TO authenticated;
GRANT ALL ON public.dm_reads TO service_role;
ALTER TABLE public.dm_reads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own read position" ON public.dm_reads FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Existing conversation with another user, never creates one
CREATE OR REPLACE FUNCTION public.dm_conversation_with(_other uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.dm_conversations
  WHERE auth.uid() IS NOT NULL AND user_a = LEAST(auth.uid(), _other) AND user_b = GREATEST(auth.uid(), _other)
$$;

-- Atomic, idempotent send: creates the pair conversation on first message; _id is the client idempotency key
CREATE OR REPLACE FUNCTION public.send_dm(_to uuid, _id uuid, _body text)
RETURNS TABLE(id uuid, seq bigint, conversation_id uuid, sender_id uuid, kind text, body text, created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); conv uuid; m public.dm_messages%ROWTYPE;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501'; END IF;
  IF _to IS NULL OR _to = me THEN RAISE EXCEPTION 'invalid recipient' USING ERRCODE = '22023'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _to) THEN RAISE EXCEPTION 'recipient unavailable' USING ERRCODE = 'P0002'; END IF;
  IF _body IS NULL OR length(btrim(_body)) = 0 OR char_length(_body) > 2000 THEN RAISE EXCEPTION 'invalid message' USING ERRCODE = '22023'; END IF;
  SELECT * INTO m FROM public.dm_messages x WHERE x.id = _id;
  IF FOUND THEN
    IF m.sender_id <> me THEN RAISE EXCEPTION 'id conflict' USING ERRCODE = '23505'; END IF;
    RETURN QUERY SELECT m.id, m.seq, m.conversation_id, m.sender_id, m.kind, m.body, m.created_at; RETURN;
  END IF;
  INSERT INTO public.dm_conversations(user_a, user_b) VALUES (LEAST(me, _to), GREATEST(me, _to)) ON CONFLICT (user_a, user_b) DO NOTHING;
  SELECT c.id INTO conv FROM public.dm_conversations c WHERE c.user_a = LEAST(me, _to) AND c.user_b = GREATEST(me, _to);
  INSERT INTO public.dm_messages(id, conversation_id, sender_id, kind, body) VALUES (_id, conv, me, 'text', _body)
    ON CONFLICT ON CONSTRAINT dm_messages_pkey DO NOTHING;
  SELECT * INTO m FROM public.dm_messages x WHERE x.id = _id;
  IF m.sender_id <> me THEN RAISE EXCEPTION 'id conflict' USING ERRCODE = '23505'; END IF;
  UPDATE public.dm_conversations c SET last_message_at = m.created_at, last_seq = m.seq, last_sender = me, last_preview = left(m.body, 140)
    WHERE c.id = conv AND (c.last_seq IS NULL OR c.last_seq < m.seq);
  RETURN QUERY SELECT m.id, m.seq, m.conversation_id, m.sender_id, m.kind, m.body, m.created_at;
END $$;

-- Read position only moves forward
CREATE OR REPLACE FUNCTION public.mark_dm_read(_conv uuid, _seq bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_dm_participant(_conv) THEN RAISE EXCEPTION 'not a participant' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.dm_reads(conversation_id, user_id, last_read_seq) VALUES (_conv, auth.uid(), _seq)
  ON CONFLICT (conversation_id, user_id) DO UPDATE SET last_read_seq = GREATEST(public.dm_reads.last_read_seq, EXCLUDED.last_read_seq), updated_at = now();
END $$;

REVOKE EXECUTE ON FUNCTION public.send_dm(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.mark_dm_read(uuid, bigint) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.dm_conversation_with(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_dm_participant(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_dm(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_dm_read(uuid, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dm_conversation_with(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_dm_participant(uuid) TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.dm_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.dm_conversations;