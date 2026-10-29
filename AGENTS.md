<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Beatroom screens use store.tsx context and an internal screen stack — why: preserve existing navigation.
- Shell: <768 mobile, 768–1024 wide column with bottom nav; ≥1024 sidebar except fullscreen, desktop grids; useIsDesktop — why: one adapted product.
- Social profiles/follows use Cloud via social.ts and merge mocks by username — why: real account visibility.
- Buddy = mutual follow, derived from the follows table (no separate table) — why: brief defines Buddy as mutual follow.
- Published beats merge into BEATS as db:<uuid> via registerBeats — why: all lists show real uploads.
- Producer mode = role producer, or role both + switch (localStorage br_mode); it swaps Home/Record tab/central button/profile — why: brief keeps one nav with adapted destinations.
- Profile mode switches update the existing mounted profile in place; mode-specific presentation animates without remounting its content — why: preserve navigation, scroll and interactive state during repeated switching.
- Profile relationship lists accept an optional owner username and derive names from the existing social graph — why: keep counts, follow actions and back navigation consistent without separate data.
- Camera switching replaces only the video stream through existing sender effects; microphone capture stays independent — why: preserve calls and public viewers during camera changes.
- Edit Profile uses a body-level keyboard-safe Screen tracking the visual viewport only at normal zoom — why: avoid transformed-parent positioning and keyboard clipping without disabling accessible zoom.
- Notifications are created only by database triggers/record_beat_use (types in notifications.ts), never by components — why: one central source that future Web Push can reuse.
- Saved beats sync to saved_beats (beat_key = demo id or db:<uuid>); beat ratings for published beats live in beat_ratings; demo beats keep local ratings — why: brief keeps demo content working.
- Phone/desktop publishing share PublishScreen and audio.ts; private `beat-audio` paths stay {producer}/{beat}/{uuid}.ext, with signed playback through one shared <audio> — why: preserve permissions and prevent overlapping playback.
- Freestyle posts live in the `freestyles` table; device-only extras (downloads, demo follows/Buddies, demo ratings) use localStorage keys suffixed with :<uid>, and new accounts start empty — why: each account must see only its own state.
- No in-app account switching UI: the demo Switch Account button and its server-side token minting were removed — why: user no longer needs it, real sign-in/sign-out is the only path.
- Recordings mix on-device: beat decoded to an AudioBuffer that follows the shared player (never tapped from the streaming element), voices auto-gained/compressed, beat ducked, optional canvas split-screen video; codecs avoid MP4+Opus — why: player stalls caused beat gaps and Safari could not play Opus-in-MP4 files.
- Call beat control: anyone may pause/resume via shared BeatState; only BeatState.host changes beat/seeks, and host transfers only via beat-req/accept ctl — why: one controller, no restart on transfer.
- Active-call presentation reuses existing handlers and shared BeatState; controls have module-stable identities, video/audio elements are memoized, the inline panel remains mounted while hidden, and synchronous per-action locks protect async work — why: clock updates and touch interactions must not remount pressed controls, interrupt streams or duplicate actions.
- Beat control in calls is keyed by username (never display name) and beat-req/beat-no carry a 'to' target — why: display names differ from usernames, so requests never matched the controller. Invites: one pending per sender/recipient/room, resend only after 30s (enforced in send_invite); invited users can see/rejoin private lives via invited_to_room RLS.
- Test bots use an explicit SessionCfg bot flag and no room id; reuse local call/recording controls but exclude bot social actions and account IDs — why: testing must not signal, invite or impersonate real users.
- Call shuffle is a shared BeatState flag that only affects the next pick (pickNext in call-ui.ts); it never changes the current beat or reorders/consumes the queue — why: Shuffle must not act as Next.
- CallBeatTitle measures overflow with cancellable animations; isolated Store.toggleSave events prevent unintended playback/queue gestures.
- Per-call SessionRecordings drafts pass to SessionEnd with stable IDs for upload/upsert/retry — why: independent finalization survives call unmount without holding live resources open.
- Recap freezes historical participants and media-corroborated beat time; ratings key by session plus recipient — why: retain leavers, reject seek inflation and avoid overwrites.
- Exports reuse authorized AAC/MP3 or worker MP3; share on prepared-file click — why: originals and iOS activation.
- Solo Record uses scoped audio/state, separate monitor gains and yields global audio; its input meter reads the existing mic analyser with screen-scoped throttled rAF, no new connections or React renders — why: preserve calls, capture and shared resources.
- Solo take scheduling happens after resource preparation in the user-triggered start path; engine.session owns BPM, bars, count-in/start/end and unknown capture timing, and Recording derives every musical display from that timeline — why: avoid mount-triggered duplicate starts, graphical clock drift and invented voice offsets.
- Solo Review plays voice and beat as two AudioBufferSources started at one AudioContext time; preroll offset applied once in reviewSchedule (solo-take.ts) — why: two independent players drift.
- Solo Review export renders through solo-export.ts (same plan/gains as Review playback, OfflineAudioContext → lamejs MP3 worker); one freestyles row per take id, storage path per edit version — why: preview equals export and retries never duplicate.
- Solo Record asks "Are you using headphones?" before starting; the take stores the answer (SoloTake.headphones). Headphone takes keep the Voice/Beat mixer and a high-pass+leveler vocal chain; no-headphone takes review/export as one track (beat layer off, single Volume slider) because the mic already captured the beat — why: separate balancing is meaningless when the beat leaks into the mic.
