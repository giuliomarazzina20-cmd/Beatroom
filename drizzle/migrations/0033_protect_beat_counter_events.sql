CREATE TABLE public.beat_counter_events (kind text NOT NULL CHECK(kind IN ('play','use')), beat_id uuid NOT NULL REFERENCES public.beats(id) ON DELETE CASCADE, event_key text NOT NULL, PRIMARY KEY(kind,beat_id,event_key));
GRANT ALL ON public.beat_counter_events TO service_role;
ALTER TABLE public.beat_counter_events ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.record_authorized_beat_play(_beat uuid, _actor uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF _actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_actor) OR NOT EXISTS(SELECT 1 FROM public.beats WHERE id=_beat AND audio_path IS NOT NULL AND split_part(audio_path,'/',1)=producer_id::text) THEN RETURN; END IF;
 INSERT INTO public.beat_counter_events(kind,beat_id,event_key) VALUES('play',_beat,_actor::text||':'||(now() AT TIME ZONE 'UTC')::date::text) ON CONFLICT DO NOTHING;
 IF FOUND THEN UPDATE public.beats SET plays=plays+1 WHERE id=_beat; END IF;
END $$;
REVOKE ALL ON FUNCTION public.record_authorized_beat_play(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_authorized_beat_play(uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.record_beat_play(_beat uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN RAISE EXCEPTION 'Playback is recorded through authorized access' USING ERRCODE='42501'; END $$;
CREATE OR REPLACE FUNCTION public.record_beat_use(_beat uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN RAISE EXCEPTION 'Use is recorded through verified participation' USING ERRCODE='42501'; END $$;
REVOKE ALL ON FUNCTION public.record_beat_play(uuid), public.record_beat_use(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.count_verified_beat_use() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE bid uuid; producer uuid; BEGIN
 SELECT b.id,b.producer_id INTO bid,producer FROM public.live_sessions l JOIN public.beats b ON l.beat_key='db:'||b.id::text WHERE l.room_id=NEW.room_id AND NEW.user_id=ANY(l.participant_ids) AND l.heartbeat_at>now()-interval '45 seconds' AND NEW.seconds>0;
 IF bid IS NULL THEN RETURN NEW; END IF;
 INSERT INTO public.beat_counter_events(kind,beat_id,event_key) VALUES('use',bid,NEW.room_id) ON CONFLICT DO NOTHING;
 IF FOUND THEN
 UPDATE public.beats SET uses=uses+1 WHERE id=bid;
 IF producer<>NEW.user_id AND NOT EXISTS(SELECT 1 FROM public.notifications WHERE recipient_id=producer AND type='beat_used' AND entity_id='db:'||bid AND created_at>now()-interval '1 hour') THEN PERFORM public.notify(producer,NEW.user_id,'beat_used','db:'||bid,'Beat used','Your beat was used in a Beat Room.'); END IF;
 END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.count_verified_beat_use() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER count_verified_beat_use AFTER INSERT ON public.freestyle_time_segments FOR EACH ROW EXECUTE FUNCTION public.count_verified_beat_use();