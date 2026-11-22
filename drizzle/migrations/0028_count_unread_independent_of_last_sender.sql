CREATE OR REPLACE FUNCTION public.dm_unread_counts()
RETURNS TABLE(chat_kind text, chat_id uuid, unread integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $function$
  SELECT 'dm', c.id, (SELECT count(*)::int FROM public.dm_messages m
    WHERE m.conversation_id = c.id AND m.sender_id <> auth.uid()
      AND m.seq > COALESCE((SELECT r.last_read_seq FROM public.dm_reads r
        WHERE r.conversation_id = c.id AND r.user_id = auth.uid()), 0))
  FROM public.dm_conversations c
  WHERE auth.uid() IN (c.user_a, c.user_b) AND c.last_seq IS NOT NULL
  UNION ALL
  SELECT 'group', g.group_id, (SELECT count(*)::int FROM public.dm_group_messages m
    WHERE m.group_id = g.group_id AND m.sender_id IS NOT NULL
      AND m.sender_id <> auth.uid() AND m.seq > g.last_read_seq)
  FROM public.dm_group_members g WHERE g.user_id = auth.uid()
$function$;