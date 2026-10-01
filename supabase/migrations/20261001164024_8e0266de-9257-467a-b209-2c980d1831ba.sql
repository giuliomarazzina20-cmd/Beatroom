grant execute on function public.send_invite(text,text,text,integer,boolean) to authenticated;
grant execute on function public.respond_invite(uuid,text) to authenticated;
grant execute on function public.cancel_room_invites(text) to authenticated;
grant select on public.beatroom_invites to authenticated;
grant all on public.beatroom_invites to service_role;
grant select, insert, update on public.notification_preferences to authenticated;
grant all on public.notification_preferences to service_role;