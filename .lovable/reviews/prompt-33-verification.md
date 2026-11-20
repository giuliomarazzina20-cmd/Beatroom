# Prompt 33 — Story publishing verification

## Reused
stories / story_media / can_view_story / close_friends / story-media private bucket / /api/public/story-media (Prompt 32); DM file inspection (inspectDmFile, identifyMedia), byte-progress upload (uploadDmFile with bucket param), mediabunny + image-size server probing.

## Added
- story_operations (owner-scoped, frozen file + audience, id = idempotency key), prepare_story / cancel_story (row lock) / finalize_story (service-only).
- confirmStory server fn: re-reads operation, checks stored size/MIME, sniffs content, decodes dimensions/duration (EXIF rotation for photos, display size for video), then finalizes atomically.
- cleanupStories: removes abandoned (>24h) or cancelled uploads after locking cancel, and files of this owner's expired stories. Access never depends on it.
- New story screen (profile avatar "+" → Add story): gallery picker only, preview, Replace/Remove, explicit audience (no default), Close friends count + Manage list (draft kept), 24h notice, real phases, Cancel, Retry, exit confirmation.

## Limits
Photos JPEG/PNG/GIF/WebP ≤ 20 MB. Videos MP4/MOV/WebM (H.264/HEVC/VP8/VP9/AV1) ≤ 100 MB and ≤ 60 s (rejected, never trimmed). No conversion; unsupported formats show an error. No thumbnails generated yet.

## Timestamps
published_at = now() set by DB trigger on first publish; expires_at = published_at + 24h; never client-set; retry returns the same row, including after expiry.

## Results
PASSED
- Chromium 402px, real account: photo picked → Publish disabled until audience → Close friends → double-tap Publish → "Story published"; DB: 1 operation, 1 story, expires_at − published_at = 1 day, stored object 15 029 B.
- Direct file route: owner 200 (no-store), no auth 401, unknown variant 404.
- SQL (rolled back): owner true, excluded C false, C after being added true, member and owner at expires_at false.
- Retry of finalize returns identical timestamps, no second story; finalize as another account denied.
- Unit tests for limits; typecheck.
NOT RUN
- Video publish end-to-end, real second/third accounts via HTTP, Android/iOS Safari, network loss mid-upload, concurrent cancel/finalize race, cleanup of real expired files.

## Deferred to viewer
Avatar ring, viewing UI, views, deletion, thumbnails.
