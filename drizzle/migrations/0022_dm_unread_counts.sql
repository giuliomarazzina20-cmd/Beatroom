CREATE OR REPLACE FUNCTION public.dm_unread_counts()
RETURNS TABLE(chat_kind text, chat_id uuid, unread integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT 'dm', c.id, (SELECT count(*)::int FROM public.dm_messages m
      WHERE m.conversation_id = c.id AND m.sender_id <> auth.uid()
        AND m.seq > COALESCE((SELECT r.last_read_seq FROM public.dm_reads r WHERE r.conversation_id = c.id AND r.user_id = auth.uid()), 0))
  FROM public.dm_conversations c
  WHERE auth.uid() IN (c.user_a, c.user_b) AND c.last_seq IS NOT NULL AND c.last_sender <> auth.uid()
  UNION ALL
  SELECT 'group', g.group_id, (SELECT count(*)::int FROM public.dm_group_messages m
      WHERE m.group_id = g.group_id AND m.sender_id IS NOT NULL AND m.sender_id <> auth.uid() AND m.seq > g.last_read_seq)
  FROM public.dm_group_members g WHERE g.user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.dm_unread_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dm_unread_counts() TO authenticated;

-- Never accept a position beyond the last existing message of the same chat; monotonic + idempotent
CREATE OR REPLACE FUNCTION public.mark_dm_read(_conv uuid, _seq bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE top bigint;
BEGIN
  IF NOT public.is_dm_participant(_conv) THEN RAISE EXCEPTION 'not a participant' USING ERRCODE = '42501'; END IF;
  SELECT max(m.seq) INTO top FROM public.dm_messages m WHERE m.conversation_id = _conv AND m.seq <= _seq;
  IF top IS NULL THEN RETURN; END IF;
  INSERT INTO public.dm_reads(conversation_id, user_id, last_read_seq) VALUES (_conv, auth.uid(), top)
  ON CONFLICT (conversation_id, user_id) DO UPDATE SET last_read_seq = GREATEST(public.dm_reads.last_read_seq, EXCLUDED.last_read_seq), updated_at = now();
END $$;

CREATE OR REPLACE FUNCTION public.mark_group_read(_group uuid, _seq bigint)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  UPDATE public.dm_group_members SET last_read_seq = GREATEST(last_read_seq,
      COALESCE((SELECT max(m.seq) FROM public.dm_group_messages m WHERE m.group_id = _group AND m.seq <= _seq), 0))
  WHERE group_id = _group AND user_id = auth.uid()
$$;

ALTER PUBLICATION supabase_realtime ADD TABLE public.dm_reads;
ALTER PUBLICATION supabase_realtime ADD TABLE public.dm_group_members;