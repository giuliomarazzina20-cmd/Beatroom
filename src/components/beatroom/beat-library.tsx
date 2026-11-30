import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Copy, History, Mail, Search, X } from "lucide-react";
import { searchMatches } from "./search-match";
import { addRecentSearch, catalogGenres, loadRecentSearches, storeRecentSearches } from "./recent-searches";
import { BEATS, GENRES, genresOf } from "./data";
import { exploreSections } from "./call-ui";
import { useStore } from "./store";
import { BeatRow, Cover, Logo, SectionTitle, Sheet, beatIdx } from "./ui";

const PROMO_EMAIL = "beatroomapp@gmail.com";
const PROMO_MAILTO = "mailto:beatroomapp@gmail.com?subject=Beat%20promotion%20on%20Beatroom";

/** Vinyl record with the Beatroom label, used by the promotion card and sheet. */
function Vinyl({ size }: { size: number }) {
  return (
    <span aria-hidden="true" className="vinyl grid shrink-0 place-items-center rounded-full" style={{ width: size, height: size }}>
      <Logo className="h-[42%] w-[42%] rounded-full" />
    </span>
  );
}

function PromoteSheet({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(PROMO_EMAIL); setCopied(true); } catch { setCopied(false); }
  };
  return (
    <Sheet onClose={onClose}>
      <div role="dialog" aria-label="Promote your beat" className="relative flex flex-col items-center pb-2 text-center">
        <button onClick={onClose} aria-label="Close" className="press absolute right-0 top-0 grid h-11 w-11 place-items-center rounded-full text-foreground hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"><X className="h-6 w-6" /></button>
        <Vinyl size={112} />
        <h2 className="mt-5 font-display text-3xl font-bold tracking-tight">Promote your beat</h2>
        <p className="mt-3 max-w-sm text-base leading-relaxed text-foreground/85">Put your beat in front of more freestylers on Beatroom. Email us to ask about a featured spot in the Beat Library.</p>
        <div className="mt-6 flex w-full items-center gap-2 rounded-2xl border border-border bg-surface-2 py-1.5 pl-4 pr-1.5">
          <span className="min-w-0 flex-1 select-all truncate text-left text-base font-semibold">{PROMO_EMAIL}</span>
          <button onClick={copy} aria-label="Copy email address" className="press grid h-11 w-11 shrink-0 place-items-center rounded-xl text-foreground hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">{copied ? <Check className="h-5 w-5 text-primary" /> : <Copy className="h-5 w-5" />}</button>
        </div>
        <p role="status" className="mt-2 h-5 text-sm font-semibold text-muted-foreground">{copied ? "Email copied" : ""}</p>
        <a href={PROMO_MAILTO} className="press mt-2 flex w-full items-center justify-center gap-2.5 rounded-2xl bg-primary px-5 py-4 font-display text-lg font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><Mail className="h-5 w-5" aria-hidden="true" />Email Beatroom</a>
      </div>
    </Sheet>
  );
}

/** Beat Library tab: search with recent terms, promotion card, genre grid, then recommendations. */
export function BeatLibrary() {
  const s = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [promo, setPromo] = useState(false);
  useEffect(() => { setRecent(loadRecentSearches(s.uid)); }, [s.uid]);

  const term = query.trim();
  const results = term ? BEATS.filter((b) => searchMatches(query, b.title, b.producer)) : [];
  const remember = (value: string) => {
    if (!value.trim()) return;
    setRecent((list) => { const next = addRecentSearch(list, value); storeRecentSearches(s.uid, next); return next; });
  };
  const cancel = () => { input.current?.blur(); setQuery(""); setOpen(false); };

  const { suggested } = useMemo(
    () => exploreSections(BEATS, { genres: s.me.genres ?? [], saved: s.saved, order: GENRES, max: 6 }),
    [s.saved, s.me.genres, BEATS.length], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const genres = useMemo(() => {
    const used = new Set<string>();
    return catalogGenres(BEATS.map((b) => b.genre), GENRES).map((genre, i) => {
      const inGenre = BEATS.filter((b) => genresOf(b.genre).includes(genre));
      const beat = inGenre.find((b) => b.cover && !used.has(b.id)) ?? inGenre[0]!;
      used.add(beat.id);
      return { genre, beat, hue: (i * 47 + 18) % 360 };
    });
  }, [BEATS.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="animate-fade-up">
      <header className="px-5 pb-5 pt-4 md:px-8">
        <h1 className="font-display text-3xl font-bold tracking-tight">Beat Library</h1>
        <div className="mt-4 flex items-center gap-3">
          <form role="search" onSubmit={(e) => { e.preventDefault(); remember(query); input.current?.blur(); }} className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-surface px-4 focus-within:outline-2 focus-within:outline-ring">
            <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input ref={input} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} aria-label="Search beats or producers" value={query} onFocus={() => setOpen(true)} onChange={(e) => setQuery(e.target.value)} placeholder="Search beats or producers" className="min-w-0 flex-1 bg-transparent py-3 text-base outline-hidden placeholder:text-muted-foreground lg:py-4" />
            {query && <button type="button" onClick={() => { setQuery(""); input.current?.focus(); }} aria-label="Clear search" className="press -mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"><X className="h-5 w-5" /></button>}
          </form>
          {open && <button type="button" onClick={cancel} className="press shrink-0 py-2 text-base font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-ring">Cancel</button>}
        </div>
      </header>
      <div className="lg:px-8">
        {open && !term ? (
          recent.length > 0 && (
            <section aria-label="Recent searches">
              <SectionTitle>Recent searches</SectionTitle>
              <ul className="px-3 md:px-6 lg:px-0">
                {recent.map((t) => (
                  <li key={t.toLowerCase()}>
                    <button onClick={() => { setQuery(t); remember(t); }} className="press flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                      <History className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-base font-semibold">{t}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
        ) : open ? (
          <section aria-label="Search results">
            {results.length ? <div onClickCapture={() => remember(query)} className="mb-8 grid gap-2 px-4 md:grid-cols-2 md:px-8 lg:px-0">{results.map((b) => <BeatRow key={b.id} b={b} pill />)}</div> : <p role="status" className="px-5 py-10 text-center text-base text-muted-foreground">No beats found</p>}
          </section>
        ) : (
          <>
            <div className="mb-7 px-4 md:px-8 lg:px-0">
              <button onClick={() => setPromo(true)} className="press flex w-full items-center gap-4 overflow-hidden rounded-2xl bg-burgundy py-2.5 pl-4 pr-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <Vinyl size={56} />
                <span className="min-w-0 flex-1 font-display text-lg font-bold leading-tight">Promote your beat here</span>
                <ChevronRight className="h-6 w-6 shrink-0" aria-hidden="true" />
              </button>
            </div>
            {BEATS.length === 0 ? (
              <p className="mx-5 rounded-2xl bg-surface px-5 py-10 text-center text-sm text-muted-foreground md:mx-8 lg:mx-0">No beats published yet. New beats appear here as soon as producers publish them.</p>
            ) : (
              <>
                <section aria-label="Browse by genre">
                  <SectionTitle>Browse by genre</SectionTitle>
                  <div className="mb-8 grid grid-cols-2 gap-3 px-4 md:grid-cols-3 md:px-8 lg:grid-cols-4 lg:px-0">
                    {genres.map(({ genre, beat, hue }) => (
                      <button key={genre} onClick={() => s.push({ k: "genre", g: genre })} className="press relative flex h-24 items-start overflow-hidden rounded-xl p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:h-28" style={{ background: `oklch(0.31 0.075 ${hue})` }}>
                        <span className="relative z-10 block max-w-[70%] font-display text-lg font-bold leading-tight text-foreground">{genre}</span>
                        <span aria-hidden="true" className="absolute -bottom-3 -right-3 rotate-[22deg]"><Cover index={beatIdx(beat)} title={beat.title} size={68} rounded="rounded-md" src={beat.cover ?? null} /></span>
                      </button>
                    ))}
                  </div>
                </section>
                <section aria-label="Recommended for you">
                  <SectionTitle>Recommended for you</SectionTitle>
                  <div className="mb-8 grid gap-2 px-4 md:grid-cols-2 md:px-8 lg:px-0">{suggested.map((b) => <BeatRow key={b.id} b={b} pill />)}</div>
                </section>
              </>
            )}
          </>
        )}
      </div>
      {promo && <PromoteSheet onClose={() => setPromo(false)} />}
    </div>
  );
}
