revoke execute on function public.on_follow_insert() from public, anon, authenticated;
revoke execute on function public.on_beat_insert() from public, anon, authenticated;
revoke execute on function public.on_beat_rating_insert() from public, anon, authenticated;
revoke execute on function public.on_saved_beat_change() from public, anon, authenticated;
revoke execute on function public.notify(uuid, uuid, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.record_beat_play(uuid) from public, anon;
revoke execute on function public.record_beat_use(uuid) from public, anon;