# Prompt 34 — Story viewer verification

## Implemented and reused
- Profile own/visited avatars reuse Avatar and existing Profile screens. Add story remains separate; Edit profile/avatar remains accessible. A profile avatar without accessible stories does not display a story ring.
- StoryAvatar queries only authorized, published active stories under existing can_view_story and RLS. Red ring means accessible unseen stories; subdued ring means all accessible stories seen. Accessible button labels distinguish these states.
- StoryViewer uses existing Radix Dialog for focus trapping, Escape and focus restoration. No internal navigation reset; previous profile/scroll remain mounted. No new Home bar, stories notifications, reactions, sharing or downloads.
- Existing story publishing, private story-media bucket, exact-variant bearer POST route and current Close friends predicate reused. No signing URLs, public media policy or cache fallback introduced. Content routes already have unique Beat Room title/description/OG/Twitter metadata.
- Playback uses native image/video elements and the existing pause-all-media convention. Only selected story media is fetched. Viewer refuses opening while a freestyle/call microphone owner is live, preserving recording resources and drafts. Lock-screen beat playback is suppressed while viewer is open.

## Ordering and real playback
- Server order: published_at ascending, id ascending; 50-item keyset pages. Open first accessible unseen story; if all seen, open oldest accessible story. Direct-ID prop requires that exact authorized item; unavailable direct references do not substitute another item. Selection remains by ID across refresh/deletion.
- Photos: five seconds, beginning only after onLoad and actual foreground frames; Pause stops progress. Videos use real duration/currentTime/ended, not a parallel timer. Autoplay blocked => Play; initial video muted with explicit audio toggle.
- Background/pagehide suspends and removes media URLs. Foreground/pageshow reloads only after fresh server authorization. Confirmation/viewers dialogs pause and suppress presentation counting underneath.
- Native media instances, frame callbacks, request aborts, monotonic expiry timeouts, polling and blob URLs are cleaned on change/close. Previous media cannot start from a late response.

## Views, privacy and deletion
- story_views primary key is story+viewer. record_story_view derives actor from auth, checks can_view_story and uses authoritative timestamp/ON CONFLICT DO NOTHING. Own viewing is stored for own seen-ring state but excluded from visitor total/list.
- Presentation criterion: photos loaded then two foreground animation frames; video requestVideoFrameCallback while playing, with foreground readyState/currentTime fallback on browsers without that callback. Does not establish attention or complete watching.
- No view is written by listing/prefetch/composer/error/background. Failed write presents Retry and does not invent a confirmed seen state. Other stories are not marked seen.
- Private SELECT policy exposes only own view or author's authorized story views; story_viewers explicitly requires author+active access. Exact server total is separate from paginated 30-row list. No zero on read failure; No views yet only from successful response.
- delete_story verifies authenticated author, locks selected row and sets deleted_at once. Access is revoked before physical cleanup and cannot be restored by a timeout/retry. Confirmation supports Cancel/Delete. Other stories stay untouched; selected next/previous story remains ID-based. Last deletion closes viewer.
- This turn does not physically delete soft-deleted original files; they stay private/unreadable and existing expiry cleanup is best effort. Cleanup failure cannot restore access.
- Generated Cloud grants initially included extra authenticated privileges despite requested SELECT-only; explicit follow-up REVOKE/SELECT corrected it. Direct writes are unavailable both by grants and RLS.

## Expiry/revocation strategy and limits
- Server can_view_story remains authoritative for every list/read/view write/media POST. Exact media handler rechecks after downloading and never returns conditional 304 or public GET/range URL; blob playback/seek uses already-authorized downloaded bytes.
- Viewer checks access immediately, after download, every 10 seconds, and after foreground return. Server timestamp anchors remaining lifetime to monotonic timer, subtracting request elapsed time conservatively. Expiry interrupts even paused media. Profile rings refresh while visible every 30 seconds and on view/delete/publication/window focus.
- Revocation from Close friends removal/deletion is not instantaneous for already-downloaded displayed bytes: active viewer detects within approximately 10 seconds plus request time; profile ring up to 30 seconds. New requests always reauthorize. Network/access verification failure removes cached media instead of continuing.
- Browser/account change unmounts private viewer and cancels/removes story query caches. No existing block model exists; none invented. Future blocking must extend shared can_view_story predicate.
- Full selected file is fetched as blob (existing exact-media route); no reduced thumbnails/transcoding or streaming chunks added. A selected 100 MB video can need substantial memory/load time. Downloaded bytes cannot be retroactively withdrawn from a device.

## SUPERATE
- 12 automated tests across stories navigation/photo duration, installed Close friends/story authorization, media size limits and installed viewer contracts. PostgreSQL tests run rollback-only fixtures with A/B/C identities and installed function/policy bodies, replacing only auth.uid/public fixture namespace; real production RLS is not widened.
- SQL: authorized B records a view twice => one row; only selected story gets viewed; C cannot view/delete/read viewers; B cannot read other viewers; author viewing does not increment total; author/private SELECT boundaries; removal of B denies view; repeat delete revokes only selected story; expiry boundary denies view; authenticated grants SELECT-only.
- Linux Chromium desktop 1280×1800 and mobile emulation 390×844: existing persisted 2316×3088 photo opens via profile, Pause, owner Viewers shows No views yet, refresh/reopen produces subdued ring, close removes viewer, no horizontal overflow, no page errors. Screenshots inspected.
- Linux Chromium authenticated real publisher→storage→viewer: newly created Close friends MP4 test story, native playback readyState=4, duration=3 seconds, position advances ~0.11→0.64 seconds. Pause position delta=0 across 700 ms. Unmute changes native muted=false. Cancel deletion preserves video; confirmed Delete removes test video only and returns to existing photo. Both test videos created during verification soft-deleted via UI; original photo untouched.
- Latest preview compilation OK. Content-route metadata inspected without changing unrelated routes.

## FALLITE then corrected
- Initial grant test detected automatic extra authenticated table privileges; follow-up restriction applied, test passed.
- First video script expected automatic next-photo play after deleting a paused video; pause state remained. Deletion now resets pause and repeated full flow passed without page errors.

## NON ESEGUITE
- True A/B/C independently signed-in browser media/list/count flows, cross-device synchronized viewed-ring tests; SQL fixtures cover boundaries but are not three real device sessions.
- Physical Android, Safari iOS, PWA, hardware media codecs/orientation, actual listening and real buffering stress.
- Browser expiry while paused/video, controlled-clock visual expiry, concurrent Close friends removal during playback, lost-success network delete response, logout while an upload/late request runs, background/bfcache on physical devices, extreme media/memory and >50-story/>30-viewer pagination. Behavior implemented; no claim these device flows were run.
- Exhaustive repeated-open leak profiling and unrelated calls/solo take regression end-to-end this turn. Existing mic guard/navigation/state remain reused.

No demo viewer content was used: existing persisted photo and newly uploaded private test video were read from authorized media endpoint.