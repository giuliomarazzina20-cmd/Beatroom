# Beatroom — Improvement Phase 1 (freestyle sessions)

Note: the brief mentions a screenshot of the current call, but none was attached. The redesign will use the current call screen as the base.

## Build order (5 steps, one per message, to save credits)

1. **Producer to Freestyler switch** (small). In Producer mode, tapping the center Beatroom button asks "Do you want to switch to Freestyler mode?" with Cancel and Switch & Continue. Confirming switches the mode and goes straight to Buddy/Random selection. This only shows for users who have both roles. Producer-only users keep the current message.
2. **Real recording** (critical). Recording happens on the phone of the person who taps Record. The beat, their voice and every other participant's voice are mixed into one track. The beat is mixed in once and voices use echo cancellation, so there is no doubled music. Everyone sees a red REC indicator, and the first recording in a session asks each participant for consent. The audio file is uploaded to private storage and linked to the freestyle with its title, date, length, participants and beat. It only shows as "Saved" once the upload is confirmed. Profile → Saved gets a real player with play/pause and a timeline. If the upload fails, the user can retry, and nothing fake gets saved.
3. **Public / Private toggle** in the existing setup screen (Buddy and Random). Live public sessions are saved in a new "live sessions" list, which shows in Watch Lives with a LIVE badge and the real number of viewers. The session is removed when it ends or when the host leaves for more than 60 seconds. Private sessions never show there. Viewers watch and listen only, and can never turn on their mic or camera.
4. **Up to 3 participants**. You can invite 1–2 Buddies. Each person connects directly to every other person. The waiting room shows who has joined. Leaving drops only you, and anyone who reconnects is joined back automatically. The host decides whose turn it is, so turns never overlap. Duplicate joins are blocked. Random can match 3 when possible.
5. **Call screen redesign**. With 2 people, the other person is full screen and you're in a small floating window you can tap to swap. With 3 people, the active rapper is big and the other two show as tiles you can tap to bring forward. The active rapper gets a red glowing ring and a bar counter, with a countdown over the last bars and a speaking indicator. The bottom has round mic, camera, beat, record and leave buttons. A small player shows the beat's cover, title and BPM.

## Known limits (stated up front)
- **Watching public lives:** each viewer connects directly to the performers, so public lives are capped at about 10 viewers. More viewers would need a paid streaming service (outside this phase, tell me if you want it).
- **Recording:** a recording only captures what that phone actually hears. If someone's connection drops, their voice is missing for that stretch.
- **Testing:** I can test with 2–3 temporary accounts and fake cameras/mics on the computer. Real iPhone sound, echo and installed-app behavior must be checked by you on real phones.

## Technical details
- New table `live_sessions` (room_id, host_id, participants[], beat_key, visibility, viewer_count, heartbeat_at). Readable by signed-in users only for public rows or rows they take part in. Heartbeat is updated by the host, and expired rows are hidden by `heartbeat_at > now()-60s` in a view or RPC.
- `freestyles` gets `audio_path`, `audio_mime`, `duration_secs` and `participant_ids`. A new private bucket `freestyle-audio` is keyed by `{uid}/{id}.webm|mp4`, with storage policies scoped to the owner.
- Recording: an AudioContext with a MediaStreamDestination, mixing the mic, each remote audio stream and the shared beat <audio> through createMediaElementSource. MediaRecorder uses audio/mp4 on Safari and audio/webm;opus elsewhere.
- `useRoom` is refactored into a mesh: one RTCPeerConnection per peer, keyed by username. The peer with the lower username makes the offer. Presence is used for join/leave, and beat/turn state is broadcast with rev numbers.
- Viewers join the same channel with presence role "viewer" and get recvonly connections from each performer.
- `send_invite` and the invite flow are reused unchanged for the 2nd Buddy.
