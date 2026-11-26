# Selected security findings

## Rule and checked paths
Clients must not directly inflate counters or make notification delivery contact arbitrary websites. Profile relationship privacy must match the chosen product policy.

Read: Full shared player `BeatRoomApp.tsx` onPlaying; audio URL generation in `audio.ts` and `audio-playback.functions.ts`; session recap `recordRatings`; installed record_beat_play/use and session_heartbeat; database participation segments; both normal push route and test push function, shared webpush sender and register_push; installed list_profile_relations/followed_by_mutuals.

Fixed both counter findings across their callers. Authorized audio signing credits once per listener/beat/day through service-only events; this measures authorized playback access, not proof of audible listening. Use derives from existing verified participation, once per room/beat. Old increment functions deny client execution and their UI calls were removed. Existing totals and sent notifications were not revised.

## Verification
- Twelve automated tests passed including live database denial of old increments/service-only counting and unchanged totals after rejected requests.
- Authenticated real playback at 402×725, 390×844, 1280×1800 passed; original shared audio, seek, volume, pause and repeated openings retained. Three fresh signed access sessions yielded one daily counter event, confirming duplicate suppression.
- Preview build OK. Selected two findings marked fixed; others not modified or ignored.

## Awaiting confirmation
Two relationship findings require deciding whether to remove existing third-party Followers/Following/Buddies and mutual connections visibility. They remain active; no relationship access or data changed.

Push finding requires restricting destination hosts to recognized providers (Apple/Google/Mozilla/Windows) and refusing redirects in the shared sender, covering both test and ordinary delivery plus registration. Approval requested before limiting external destination support; no push permissions or settings changed, finding remains active.

Physical devices and real shared-call use events not exercised this turn. Authorization and installed trigger path inspected; no test call or test notification sent.