ALTER TABLE public.notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (type = ANY (ARRAY['new_follower','new_buddy','producer_new_beat','beat_rating','beat_used','saved_beat','beat_comment','beatroom_invite','invite_declined','direct_message','freestyle_like','freestyle_comment']));
CREATE OR REPLACE FUNCTION public.on_social_notification() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE recipient uuid; actor uuid; username text; entity text; event_type text; message_body text; post_title text;
BEGIN
  IF TG_TABLE_NAME = 'dm_messages' THEN
    actor := NEW.sender_id;
    SELECT CASE WHEN c.user_a = actor THEN c.user_b ELSE c.user_a END INTO recipient FROM public.dm_conversations c WHERE c.id = NEW.conversation_id;
    entity := NEW.id::text; event_type := 'direct_message';
  ELSE
    actor := NEW.user_id;
    SELECT f.user_id, f.title INTO recipient, post_title FROM public.freestyles f WHERE f.id = NEW.freestyle_id AND f.visibility = 'public';
    entity := recipient::text || '|' || NEW.freestyle_id;
    event_type := CASE WHEN TG_TABLE_NAME = 'freestyle_likes' THEN 'freestyle_like' ELSE 'freestyle_comment' END;
    IF event_type = 'freestyle_like' AND EXISTS (SELECT 1 FROM public.notifications n WHERE n.recipient_id = recipient AND n.actor_id = actor AND n.type = event_type AND n.entity_id = entity) THEN RETURN NEW; END IF;
  END IF;
  IF recipient IS NULL OR recipient = actor THEN RETURN NEW; END IF;
  SELECT p.username INTO username FROM public.profiles p WHERE p.id = actor;
  message_body := CASE event_type WHEN 'direct_message' THEN '@' || username || ' sent you a message.' WHEN 'freestyle_like' THEN '@' || username || ' liked your post "' || left(post_title, 100) || '".' ELSE '@' || username || ' commented on your post "' || left(post_title, 100) || '".' END;
  PERFORM public.notify(recipient, actor, event_type, entity, 'Beat message', message_body);
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.on_social_notification() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER dm_message_notification AFTER INSERT ON public.dm_messages FOR EACH ROW EXECUTE FUNCTION public.on_social_notification();
CREATE TRIGGER freestyle_like_notification AFTER INSERT ON public.freestyle_likes FOR EACH ROW EXECUTE FUNCTION public.on_social_notification();
CREATE TRIGGER freestyle_comment_notification AFTER INSERT ON public.freestyle_comments FOR EACH ROW EXECUTE FUNCTION public.on_social_notification();