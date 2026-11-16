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

- `src/components/beatroom/` has its own AGENTS.md with all Beatroom architecture rules — read it before changing files there.
- Social notifications originate from insert triggers and share notification-target.ts for in-app and push destinations — why: retries do not create extra events and notification taps agree across surfaces.
- Private DM media uses sender-scoped stable operations, a separate private bucket, server-inspected metadata and atomic service-only finalization; cancellation locks the same operation, while playback signing remains participant-RLS scoped — why: incomplete uploads, retries and foreign files cannot become confirmed attachments.
- Call device icons share a passive silhouette/red-slash component; remote mute metadata travels on existing room signals without changing media tracks — why: silence is not mute and every video layout must retain status.
- Published freestyle reads share account-scoped paginated query keys; persistent take IDs reconcile uncertain writes, existing public visibility survives Save, and storage author-path validation keeps unshared media private — why: cross-account playback must not rely on local cards or widen access to drafts.
- Solo browser interruptions stop capture at the audio-clock boundary and use the existing one-shot finalization; cleared render jobs cannot refill a later session cache — why: recover playable partial takes without silently drifting or retaining abandoned media.
- Solo draft lifetime is independent of audio ownership; reset only on account change or accepted exit, and Record Another/Retake clear the internal stack without resetting drafts — why: temporary navigation must not erase finalized media or return to a stale hidden recording screen.
- Freestyle time is credited only server-side by the session_heartbeat RPC (45s cap per beat, other-participant presence required, overlap-deduped segments); profiles.freestyle_seconds is the single total, floored to minutes for display — why: clients must never self-credit minutes and recordings/saves must not affect participation time.
- Group chats use separate dm_groups/dm_group_members/dm_group_messages tables with member-only RLS and SECURITY DEFINER RPCs (create/send/add/leave/read); text only, max 20 members, creator adds people — why: keep the 1:1 DM pair model and media pipeline untouched.
- Audio storage reads require the caller's author folder or an exact published row whose author matches that folder; private freestyle participants receive no implicit access — why: published playback works without exposing drafts, private saves, or orphaned uploads.
