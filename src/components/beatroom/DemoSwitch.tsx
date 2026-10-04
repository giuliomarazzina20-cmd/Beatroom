import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Repeat } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { DEMO_MODE } from "@/lib/demo";
import { demoSwitch } from "@/lib/demo.functions";
import { detachPush } from "./push";
import { ROLE_LABEL, type Role } from "./social";
import { useStore } from "./store";
import { Avatar, Modal, Sheet, useIsDesktop } from "./ui";

type Acc = { id: string; username: string; display_name: string; avatar_url: string | null; role: Role };

/** Demo-only: switch between accounts listed in demo_accounts. Hidden when DEMO_MODE is off. */
export function DemoSwitchButton() {
  const [open, setOpen] = useState(false);
  if (!DEMO_MODE) return null;
  return (
    <>
      <button onClick={() => setOpen(true)} className="press mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-border bg-surface py-3 font-semibold"><Repeat className="h-4 w-4" />Switch Account</button>
      <p className="text-center text-[11px] text-muted-foreground">Demo only · not the same as Sign out</p>
      {open && <DemoSwitchPicker onClose={() => setOpen(false)} />}
    </>
  );
}

function DemoSwitchPicker({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const desk = useIsDesktop();
  const sw = useServerFn(demoSwitch);
  const [list, setList] = useState<Acc[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    void (async () => {
      const { data: d } = await supabase.from("demo_accounts").select("user_id");
      const ids = (d ?? []).map((r) => r.user_id);
      if (!ids.length) { setList([]); return; }
      const { data: p } = await supabase.from("profiles").select("id,username,display_name,avatar_url,role").in("id", ids).order("username");
      setList((p ?? []) as Acc[]);
    })();
  }, []);
  const pick = async (a: Acc) => {
    if (a.id === s.me.id || busy) return;
    setBusy(a.id);
    try {
      const r = await sw({ data: { to: a.id } });
      if (!r.ok) { s.toast(r.error); setBusy(null); return; }
      s.stop();
      await detachPush();
      const { error } = await supabase.auth.verifyOtp({ token_hash: r.token, type: "magiclink" });
      if (error) { s.toast("Couldn't switch account."); setBusy(null); return; }
      // Full reload: no data from the previous account stays in memory
      localStorage.removeItem("br_profile"); localStorage.removeItem("br_mode");
      window.location.replace("/");
    } catch { s.toast("Couldn't switch account."); setBusy(null); }
  };
  const isDemo = !list || list.some((a) => a.id === s.me.id);
  const body = (
    <div>
      <p className="font-display text-xl font-bold">Switch Account</p>
      <p className="mt-1 text-xs text-muted-foreground">Demo accounts only. Your real sign-in is unchanged.</p>
      <div className="mt-4 max-h-[60vh] space-y-1 overflow-y-auto">
        {!list && <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>}
        {list?.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No demo accounts configured.</p>}
        {!isDemo && <p className="mb-2 rounded-xl bg-surface-2 p-3 text-xs text-muted-foreground">Only demo accounts can switch. Sign in with a demo account first.</p>}
        {list?.map((a) => (
          <button key={a.id} disabled={!isDemo || !!busy} onClick={() => pick(a)} className="press flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-surface-2 disabled:opacity-60">
            <Avatar name={a.display_name || a.username} photo={a.avatar_url} size={44} />
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">{a.display_name}</p><p className="truncate text-xs text-muted-foreground">@{a.username} · {ROLE_LABEL[a.role]}</p></div>
            {a.id === s.me.id ? <Check className="h-4 w-4 text-primary" /> : busy === a.id ? <span className="text-xs text-muted-foreground">Switching…</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
  return desk ? <Modal onClose={onClose}>{body}</Modal> : <Sheet onClose={onClose}>{body}</Sheet>;
}
