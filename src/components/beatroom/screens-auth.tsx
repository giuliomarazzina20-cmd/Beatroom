import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { GENRES } from "./data";
import type { Me } from "./store";
import { Avatar, Logo, fileToDataUrl, validUsername } from "./ui";

/** Registrazione locale: il profilo viene salvato solo su questo dispositivo */
export function Onboarding({ onDone }: { onDone: (m: Me) => void }) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState("");
  const [genres, setGenres] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const uErr = validUsername(username);
  const nErr = !name.trim() ? "Inserisci il tuo nome" : null;
  const submit = () => {
    setTried(true);
    if (uErr || nErr) return;
    onDone({ name: name.trim(), username: username.trim(), bio: bio.trim() || (city ? `Freestyle da ${city}.` : ""), genres, instagram: "", photo });
  };
  const input = "mt-1 w-full rounded-2xl border border-transparent bg-surface px-4 py-3 text-base outline-none focus:border-purple";
  const label = "text-xs font-semibold uppercase tracking-widest text-muted-foreground";
  return (
    <div className="no-scrollbar absolute inset-0 z-40 overflow-y-auto overflow-x-hidden bg-background safe-top">
      <div className="mx-auto w-full max-w-md px-5 pb-10 animate-fade-up">
        <div className="flex items-center gap-2 pt-2"><Logo splashTarget className="h-9 w-9" /><span className="font-display text-xl font-bold tracking-tight">Beat Room</span></div>
        <h1 className="mt-8 font-display text-3xl font-bold tracking-tight">Crea il tuo profilo</h1>
        <p className="mt-1 text-sm text-muted-foreground">Bastano pochi secondi. Poi entri in Beat Room.</p>

        <div className="mt-6 flex flex-col items-center gap-2">
          <button onClick={() => fileRef.current?.click()} className="press relative" aria-label="Aggiungi foto profilo">
            <Avatar name={name || "?"} photo={photo} size={104} active />
            <span className="absolute bottom-0 right-0 grid h-9 w-9 place-items-center rounded-full bg-foreground text-background"><Camera className="h-4 w-4" /></span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) fileToDataUrl(f).then(setPhoto).catch(() => {}); }} />
          <span className="text-xs text-muted-foreground">{photo ? "Cambia foto" : "Aggiungi foto profilo"}</span>
        </div>

        <div className="mt-6 space-y-4">
          <label className="block"><span className={label}>Nome</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Come ti chiami" className={input} />
            {tried && nErr && <span className="mt-1 block text-xs text-primary">{nErr}</span>}</label>
          <label className="block"><span className={label}>Username</span>
            <div className="relative"><span className="pointer-events-none absolute left-4 top-1/2 mt-0.5 -translate-y-1/2 text-muted-foreground">@</span>
              <input value={username} onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))} autoCapitalize="none" autoCorrect="off" placeholder="il.tuo.nome" className={`${input} pl-8`} /></div>
            {tried && uErr ? <span className="mt-1 block text-xs text-primary">{uErr}</span> : <span className="mt-1 block text-xs text-muted-foreground">Lettere, numeri, punto e underscore.</span>}</label>
          <label className="block"><span className={label}>Bio <span className="normal-case tracking-normal">(opzionale)</span></span><textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={2} maxLength={140} placeholder="Due righe su di te" className={`${input} resize-none`} /></label>
          <label className="block"><span className={label}>Città <span className="normal-case tracking-normal">(opzionale)</span></span><input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Milano" className={input} /></label>
          <div>
            <span className={label}>Generi preferiti</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {GENRES.map((g) => { const on = genres.includes(g); return <button key={g} onClick={() => setGenres(on ? genres.filter((x) => x !== g) : [...genres, g])} className={`press rounded-full border px-3 py-1.5 text-sm ${on ? "border-purple bg-purple/20 text-purple-light" : "border-border text-muted-foreground"}`}>{g}</button>; })}
            </div>
          </div>
        </div>
        <button onClick={submit} className="press glow-red mt-8 w-full rounded-full bg-primary py-4 font-display text-lg font-bold text-primary-foreground">Crea profilo</button>
        <p className="mt-3 text-center text-[11px] text-muted-foreground">Il profilo resta salvato su questo dispositivo.</p>
      </div>
    </div>
  );
}
