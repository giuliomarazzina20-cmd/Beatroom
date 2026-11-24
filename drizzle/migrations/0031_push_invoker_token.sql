CREATE TABLE public.internal_push_token (id int PRIMARY KEY DEFAULT 1 CHECK (id = 1), token text NOT NULL DEFAULT encode(extensions.gen_random_bytes(32), 'hex'));
REVOKE ALL ON public.internal_push_token FROM anon, authenticated;
GRANT SELECT ON public.internal_push_token TO service_role;
ALTER TABLE public.internal_push_token ENABLE ROW LEVEL SECURITY;
INSERT INTO public.internal_push_token (id) VALUES (1);
CREATE OR REPLACE FUNCTION public.on_notification_push()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
declare _t text;
begin
  if new.actor_id is not null and new.actor_id = new.recipient_id then return new; end if;
  select token into _t from public.internal_push_token where id = 1;
  perform net.http_post(
    url := 'https://beatroom.lovable.app/api/public/push',
    body := jsonb_build_object('id', new.id),
    headers := jsonb_build_object('Content-Type','application/json','x-push-token',_t)
  );
  return new;
exception when others then return new;
end $function$;