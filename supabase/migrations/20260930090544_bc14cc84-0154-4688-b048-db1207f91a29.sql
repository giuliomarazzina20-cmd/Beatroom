alter table public.beats drop constraint beats_duration_secs_check;
alter table public.beats add constraint beats_duration_secs_check check (duration_secs >= 0 and duration_secs <= 7200);