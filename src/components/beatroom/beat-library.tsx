import { useMemo } from "react";
import { BEATS, GENRES } from "./data";
import { exploreSections } from "./call-ui";
import { useStore } from "./store";
import { BeatRow, SectionTitle } from "./ui";

/** Beats shown per category before "View all" opens the existing genre screen. */
const CATEGORY_PREVIEW = 4;

/** Beat Library tab: recommended beats first, then the app's existing genres that have beats. */
export function BeatLibrary() {
  const s = useStore();
  const { suggested, categories } = useMemo(
    () => exploreSections(BEATS, { genres: s.me.genres ?? [], saved: s.saved, order: GENRES, max: 6 }),
    [s.saved, s.me.genres, BEATS.length], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <div className="animate-fade-up">
      <header className="px-5 pb-6 pt-4 md:px-8">
        <h1 className="font-display text-3xl font-bold tracking-tight">Beat Library</h1>
        <p className="mt-1 text-sm text-muted-foreground">Recommended beats first, then every category.</p>
      </header>
      <div className="lg:px-8">
        {BEATS.length === 0 ? (
          <p className="mx-5 rounded-2xl border border-dashed border-border px-5 py-10 text-center text-sm text-muted-foreground md:mx-8 lg:mx-0">No beats published yet. New beats appear here as soon as producers publish them.</p>
        ) : (
          <>
            <section aria-label="Recommended">
              <SectionTitle>Recommended</SectionTitle>
              <div className="mb-8 grid gap-2 px-4 md:grid-cols-2 md:px-8 lg:px-0">{suggested.map((b) => <BeatRow key={b.id} b={b} pill />)}</div>
            </section>
            {categories.map((c) => (
              <section key={c.genre} aria-label={c.genre}>
                <SectionTitle {...(c.beats.length > CATEGORY_PREVIEW ? { action: `View all ${c.beats.length}`, onAction: () => s.push({ k: "genre", g: c.genre }) } : {})}>{c.genre}</SectionTitle>
                <div className="mb-8 grid gap-2 px-4 md:grid-cols-2 md:px-8 lg:px-0">{c.beats.slice(0, CATEGORY_PREVIEW).map((b) => <BeatRow key={b.id} b={b} pill />)}</div>
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
