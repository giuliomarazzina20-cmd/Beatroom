alter table public.beats
  add column audio_path text,
  add column audio_mime_type text,
  add column file_size bigint,
  add column source_type text not null default 'uploaded';

alter table public.beat_ratings drop constraint beat_ratings_beat_id_fkey,
  add constraint beat_ratings_beat_id_fkey foreign key (beat_id) references public.beats(id) on delete cascade;
alter table public.beat_comments drop constraint beat_comments_beat_id_fkey,
  add constraint beat_comments_beat_id_fkey foreign key (beat_id) references public.beats(id) on delete cascade;

create policy "Signed-in users can listen to beat audio" on storage.objects
  for select to authenticated using (bucket_id = 'beat-audio');
create policy "Producers upload beat audio to own folder" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'beat-audio'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('producer','both'))
  );
create policy "Producers update own beat audio" on storage.objects
  for update to authenticated using (bucket_id = 'beat-audio' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'beat-audio' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Producers delete own beat audio" on storage.objects
  for delete to authenticated using (bucket_id = 'beat-audio' and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.on_beat_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from saved_beats where beat_key = 'db:' || old.id;
  delete from notifications where entity_id = 'db:' || old.id;
  return old;
end; $$;
create trigger beats_on_delete after delete on public.beats for each row execute function public.on_beat_delete();