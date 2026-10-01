revoke execute on function public.send_invite(text,text,text,int,boolean) from public, anon;
revoke execute on function public.respond_invite(uuid,text) from public, anon;
revoke execute on function public.cancel_room_invites(text) from public, anon;
grant execute on function public.send_invite(text,text,text,int,boolean) to authenticated;
grant execute on function public.respond_invite(uuid,text) to authenticated;
grant execute on function public.cancel_room_invites(text) to authenticated;