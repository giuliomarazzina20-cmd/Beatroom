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

- Beat Room prototype lives in src/components/beatroom/: mock data in data.ts, shared state via store.tsx context, in-app screen stack (no routes) — it is a demo, no backend.
- Responsive shell: <768 mobile bottom nav, 768–1024 wider single column + bottom nav, ≥1024 left sidebar (hidden on fullscreen screens) and per-screen desktop grids; useIsDesktop in ui.tsx for behavior splits — one product, adapted per screen.
- Real social data (profiles, follows) lives in Lovable Cloud via src/components/beatroom/social.ts; mock users stay in data.ts and are merged by username — why: real accounts must see each other while demo content remains.
- Buddy = mutual follow, derived from the follows table (no separate table) — why: brief defines Buddy as mutual follow.
- Published beats live in the `beats` table (metadata only, audio never uploaded) and are merged into the shared BEATS array with ids `db:<uuid>` via registerBeats — why: every existing beat list shows them without refactoring.
- Producer mode = role producer, or role both + switch (localStorage br_mode); it swaps Home/Record tab/central button/profile — why: brief keeps one nav with adapted destinations.
