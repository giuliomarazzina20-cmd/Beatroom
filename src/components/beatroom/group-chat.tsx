import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, Search, Send, Users, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useStore } from "./store";
import { Avatar, Modal, Screen, Sheet } from "./ui";
import { DM_MAX, cleanDm } from "./dm";

export const GROUP_MAX_MEMBERS = 20;
type P = { id: string; username: string; display_name: string; avatar_url: string | null };
export type GroupMessage = { id: string; seq: number; group_id: string; sender_id: string | null; kind: string; body: string; created_at: string };
type Local = { id: string; body: string; status: "sending" | "failed" };
const PAGE = 30;
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" });

export function mergeGroup(a: GroupMessage[], b: GroupMessage[]) {
  const m = new Map(a.map((x) => [x.id, x])); for (const x of b) m.set(x.id, x);
  return [...m.values()].sort((x, y) => x.seq - y.seq);
}

/** Search people by username/name (excluding me and already chosen). */
function PeoplePicker({ exclude, selected, onToggle }: { exclude: Set<string>; selected: P[]; onToggle: (p: P) => void }) {
  const [q, setQ] = useState("");
  const term = q.trim().replace(/^@/, "").replace(/[%_,()]/g, "");
  const r = useQuery({
    queryKey: ["dm-people", term], enabled: term.length >= 1,
    queryFn: async () => { const { data } = await supabase.from("profiles").select("id,username,display_name,avatar_url").or(`username.ilike.%${term}%,display_name.ilike.%${term}%`).limit(20); return (data ?? []) as P[]; },
  });
  const chosen = new Set(selected.map((p) => p.id));
  return (
    <div>
      {selected.length > 0 && <div className="mb-3 flex flex-wrap gap-2">{selected.map((p) => (
        <button key={p.id} onClick={() => onToggle(p)} className="press flex items-center gap-1.5 rounded-full bg-surface-2 py-1 pl-1 pr-2.5 text-xs font-semibold"><Avatar name={p.display_name} photo={p.avatar_url} size={22} />@{p.username}<X className="h-3.5 w-3.5" /></button>
      ))}</div>}
      <label className="flex items-center gap-2 rounded-2xl bg-surface px-3"><Search className="h-4 w-4 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" aria-label="Search people" className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground" /></label>
      <div className="mt-2 space-y-1">
        {(r.data ?? []).filter((p) => !exclude.has(p.id)).map((p) => (
          <button key={p.id} onClick={() => onToggle(p)} className="press flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-surface">
            <Avatar name={p.display_name} photo={p.avatar_url} size={40} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.display_name}</span><span className="block truncate text-xs text-muted-foreground">@{p.username}</span></span>
            <span className={`grid h-6 w-6 place-items-center rounded-full border ${chosen.has(p.id) ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{chosen.has(p.id) && <Check className="h-4 w-4" />}</span>
          </button>
        ))}
        {term && r.isSuccess && !r.data.length && <p className="px-2 py-4 text-sm text-muted-foreground">No people found.</p>}
      </div>
    </div>
  );
}

export function NewGroupScreen() {
  const s = useStore(); const qc = useQueryClient();
  const [name, setName] = useState("");
  const [sel, setSel] = useState<P[]>([]);
  const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  const toggle = (p: P) => setSel((l) => l.some((x) => x.id === p.id) ? l.filter((x) => x.id !== p.id) : l.length >= GROUP_MAX_MEMBERS - 1 ? l : [...l, p]);
  const ok = name.trim().length > 0 && name.trim().length <= 60 && sel.length >= 1 && !busy;
  const create = async () => {
    if (!ok) return; setBusy(true);
    const { data, error } = await supabase.rpc("create_dm_group", { _id: key.current, _name: name.trim(), _members: sel.map((p) => p.id) });
    setBusy(false);
    if (error || !data) { s.toast("Couldn't create the group. Try again."); return; }
    void qc.invalidateQueries({ queryKey: ["dm-groups"] });
    s.pop(); s.push({ k: "group", id: data as string });
  };
  return (
    <Screen onBack={s.pop} title="New group" keyboardSafe>
      <div className="mx-auto max-w-2xl px-4 pb-40 pt-3">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Group name" aria-label="Group name" className="mb-4 min-h-12 w-full rounded-2xl bg-surface px-4 text-base font-semibold outline-none placeholder:text-muted-foreground" />
        <p className="mb-2 text-xs font-semibold text-muted-foreground">Add people · {sel.length}/{GROUP_MAX_MEMBERS - 1}</p>
        <PeoplePicker exclude={new Set(s.uid ? [s.uid] : [])} selected={sel} onToggle={toggle} />
        <Button onClick={() => void create()} disabled={!ok} className="mt-5 min-h-12 w-full rounded-full">{busy ? "Creating…" : "Create group"}</Button>
      </div>
    </Screen>
  );
}

export function GroupChatScreen({ groupId, active = true }: { groupId: string; active?: boolean }) {
  const s = useStore(); const qc = useQueryClient(); const uid = s.uid ?? "";
  const group = useQuery({
    queryKey: ["dm-group", groupId], enabled: !!uid,
    queryFn: async () => {
      const g = await supabase.from("dm_groups").select("id,name,created_by").eq("id", groupId).maybeSingle();
      if (g.error) throw g.error;
      if (!g.data) return null;
      const m = await supabase.from("dm_group_members").select("user_id, profiles(id,username,display_name,avatar_url)").eq("group_id", groupId);
      return { ...g.data, members: ((m.data ?? []) as unknown as { profiles: P | null }[]).map((x) => x.profiles).filter(Boolean) as P[] };
    },
  });
  const members = group.data?.members ?? [];
  const byId = new Map(members.map((p) => [p.id, p]));
  const [msgs, setMsgs] = useState<GroupMessage[]>([]);
  const [local, setLocal] = useState<Local[]>([]);
  const [text, setText] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [hasOlder, setHasOlder] = useState(false);
  const [info, setInfo] = useState(false);
  const [adding, setAdding] = useState<P[] | null>(null);
  const [leave, setLeave] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true); const atBottom = useRef(true); const prepend = useRef<number | null>(null);
  const maxSeq = useRef(0); maxSeq.current = msgs.at(-1)?.seq ?? 0;
  const readSeq = useRef(0);

  const load = useCallback(async () => {
    setState("loading");
    const { data, error } = await supabase.from("dm_group_messages").select("*").eq("group_id", groupId).order("seq", { ascending: false }).limit(PAGE + 1);
    if (error) { setState("error"); return; }
    stick.current = true;
    setMsgs((m) => mergeGroup(m, (data ?? []).slice(0, PAGE) as GroupMessage[])); setHasOlder((data ?? []).length > PAGE); setState("ready");
  }, [groupId]);
  useEffect(() => { void load(); }, [load]);
  const catchUp = useCallback(async () => {
    const { data } = await supabase.from("dm_group_messages").select("*").eq("group_id", groupId).gt("seq", maxSeq.current).order("seq").limit(200);
    if (data?.length) { if (atBottom.current) stick.current = true; setMsgs((m) => mergeGroup(m, data as GroupMessage[])); }
  }, [groupId]);
  useEffect(() => {
    const ch = supabase.channel(`grp-${groupId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "dm_group_messages", filter: `group_id=eq.${groupId}` }, (p) => {
        const m = p.new as GroupMessage; if (m.group_id !== groupId) return;
        if (m.sender_id === uid || atBottom.current) stick.current = true;
        if (m.kind === "system") void group.refetch();
        setMsgs((x) => mergeGroup(x, [m])); setLocal((l) => l.filter((y) => y.id !== m.id));
      }).subscribe((st) => { if (st === "SUBSCRIBED") void catchUp(); });
    const vis = () => { if (document.visibilityState === "visible") void catchUp(); };
    const t = active ? window.setInterval(vis, 10000) : null;
    document.addEventListener("visibilitychange", vis);
    return () => { void supabase.removeChannel(ch); if (t !== null) clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [groupId, uid, catchUp, active]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const el = scroller.current; if (!el) return;
    if (prepend.current !== null) { el.scrollTop = el.scrollHeight - prepend.current; prepend.current = null; return; }
    if (stick.current) { el.scrollTop = el.scrollHeight; stick.current = false; atBottom.current = true; }
  }, [msgs, local]);
  const markRead = useCallback(() => {
    if (document.visibilityState !== "visible" || !atBottom.current) return;
    const seq = maxSeq.current; if (seq <= readSeq.current) return; readSeq.current = seq;
    void supabase.rpc("mark_group_read", { _group: groupId, _seq: seq }).then(() => { void qc.invalidateQueries({ queryKey: ["dm-groups", uid] }); });
  }, [groupId, qc, uid]);
  useEffect(() => { markRead(); }, [msgs, markRead]);
  const onScroll = () => { const el = scroller.current; if (!el) return; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; markRead(); };
  const older = async () => {
    const first = msgs[0]; if (!first) return;
    const { data, error } = await supabase.from("dm_group_messages").select("*").eq("group_id", groupId).lt("seq", first.seq).order("seq", { ascending: false }).limit(PAGE + 1);
    if (error) { s.toast("Couldn't load earlier messages."); return; }
    prepend.current = scroller.current ? scroller.current.scrollHeight - scroller.current.scrollTop : null;
    setMsgs((m) => mergeGroup(m, (data ?? []).slice(0, PAGE) as GroupMessage[])); setHasOlder((data ?? []).length > PAGE);
  };
  const deliver = async (id: string, body: string) => {
    setLocal((l) => l.map((x) => (x.id === id ? { ...x, status: "sending" } : x))); stick.current = true;
    const { data, error } = await supabase.rpc("send_group_dm", { _group: groupId, _id: id, _body: body });
    const row = (data as GroupMessage[] | null)?.[0];
    if (error || !row) { setLocal((l) => l.map((x) => (x.id === id ? { ...x, status: "failed" } : x))); return; }
    setMsgs((m) => mergeGroup(m, [row])); setLocal((l) => l.filter((x) => x.id !== id));
    void qc.invalidateQueries({ queryKey: ["dm-groups", uid] });
  };
  const send = () => { const body = cleanDm(text); if (!body) return; const id = crypto.randomUUID(); setLocal((l) => [...l, { id, body, status: "sending" }]); setText(""); void deliver(id, body); };
  const addPeople = async () => {
    if (!adding?.length) return;
    const { error } = await supabase.rpc("add_group_members", { _group: groupId, _members: adding.map((p) => p.id) });
    if (error) { s.toast(error.message.includes("20") ? "Groups are limited to 20 people." : "Couldn't add people. Try again."); return; }
    setAdding(null); void group.refetch(); void catchUp();
  };
  const doLeave = async () => {
    const { error } = await supabase.rpc("leave_dm_group", { _group: groupId });
    if (error) { s.toast("Couldn't leave the group. Try again."); return; }
    void qc.invalidateQueries({ queryKey: ["dm-groups", uid] }); setLeave(false); setInfo(false); s.pop();
  };

  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const v = window.visualViewport; if (!v) return;
    const up = () => { const el = frame.current; if (!el || v.scale !== 1) return; el.style.height = `${v.height}px`; el.style.top = `${v.offsetTop}px`; };
    up(); v.addEventListener("resize", up); v.addEventListener("scroll", up);
    return () => { v.removeEventListener("resize", up); v.removeEventListener("scroll", up); };
  }, []);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => { setHost(document.body); }, []);
  const isCreator = group.data?.created_by === uid;
  const pending = local.filter((l) => !msgs.some((m) => m.id === l.id));

  const ui = (
    <div ref={frame} data-swipe-back-scope className="fixed inset-x-0 top-0 z-40 flex h-dvh flex-col bg-background safe-top">
      <header className="flex items-center gap-2 border-b border-border px-3 py-2">
        <button data-swipe-back onClick={s.pop} aria-label="Back" className="press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface"><ChevronLeft className="h-5 w-5" /></button>
        <button onClick={() => setInfo(true)} disabled={!group.data} className="press flex min-w-0 items-center gap-2.5 text-left">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><Users className="h-4 w-4" /></span>
          <span className="min-w-0"><span className="block truncate text-sm font-semibold">{group.data?.name ?? (group.isSuccess ? "Group unavailable" : "Group")}</span><span className="block truncate text-[11px] text-muted-foreground">{members.length ? `${members.length} members` : ""}</span></span>
        </button>
      </header>
      <div ref={scroller} onScroll={onScroll} className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 [overflow-anchor:none]">
        <div className="mx-auto max-w-2xl">
          {group.isSuccess && !group.data && <p role="alert" className="py-10 text-center text-sm text-muted-foreground">You're no longer in this group.</p>}
          {state === "error" && <div role="alert" className="py-6 text-center"><p className="text-sm text-muted-foreground">Couldn't load this group.</p><Button variant="ghost" onClick={() => void load()}>Retry</Button></div>}
          {hasOlder && <div className="pb-3 text-center"><Button variant="ghost" size="sm" onClick={() => void older()}>Load earlier messages</Button></div>}
          {msgs.map((m, i) => {
            if (m.kind === "system") return <p key={m.id} className="py-2 text-center text-[11px] font-semibold text-muted-foreground">{m.body}</p>;
            const mine = m.sender_id === uid; const p = m.sender_id ? byId.get(m.sender_id) : undefined;
            const showName = !mine && msgs[i - 1]?.sender_id !== m.sender_id;
            return (
              <div key={m.id} className={`flex items-end gap-2 py-0.5 ${mine ? "justify-end" : "justify-start"}`}>
                {!mine && <span className="w-7 shrink-0">{showName && <Avatar name={p?.display_name ?? "?"} photo={p?.avatar_url ?? null} size={28} />}</span>}
                <div className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-surface text-foreground"}`}>
                  {showName && <p className="mb-0.5 text-[11px] font-semibold text-primary">@{p?.username ?? "former member"}</p>}
                  <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.body}</p>
                  <p className={`mt-0.5 text-right text-[10px] ${mine ? "text-primary-foreground/75" : "text-muted-foreground"}`}>{timeLabel(m.created_at)}</p>
                </div>
              </div>
            );
          })}
          {pending.map((l) => (
            <div key={l.id} className="flex flex-col items-end py-0.5">
              <div className="max-w-[78%] rounded-2xl rounded-br-md bg-primary/60 px-3.5 py-2 text-sm text-primary-foreground"><p className="whitespace-pre-wrap break-words">{l.body}</p></div>
              {l.status === "sending" ? <p className="pr-1 text-[10px] text-muted-foreground">Sending…</p> : <button onClick={() => void deliver(l.id, l.body)} className="pr-1 text-[11px] font-semibold text-primary">Couldn't send. Retry</button>}
            </div>
          ))}
        </div>
      </div>
      {group.data && <div className="border-t border-border bg-background px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
        <div className="mx-auto flex max-w-2xl items-end gap-2">
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={DM_MAX} rows={1} placeholder="Message the group…" aria-label="Message"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(min-width: 1024px)").matches) { e.preventDefault(); send(); } }}
            className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-2xl bg-surface px-4 py-3 text-base outline-none placeholder:text-muted-foreground" />
          <Button onClick={send} disabled={!cleanDm(text)} aria-label="Send" className="min-h-11 rounded-full px-3"><Send className="h-4 w-4" />Send</Button>
        </div>
      </div>}
      {info && group.data && <Sheet onClose={() => setInfo(false)} title={group.data.name}>
        <p className="mb-2 text-xs font-semibold text-muted-foreground">{members.length} members</p>
        <div className="max-h-[45vh] space-y-1 overflow-y-auto">
          {members.map((p) => (
            <button key={p.id} onClick={() => { setInfo(false); s.push({ k: "user", name: p.username }); }} className="press flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-surface-2">
              <Avatar name={p.display_name} photo={p.avatar_url} size={36} />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.display_name}{p.id === uid ? " (you)" : ""}</span><span className="block truncate text-xs text-muted-foreground">@{p.username}{p.id === group.data?.created_by ? " · creator" : ""}</span></span>
            </button>
          ))}
        </div>
        <div className="mt-3 space-y-2">
          {isCreator && members.length < GROUP_MAX_MEMBERS && <button onClick={() => { setInfo(false); setAdding([]); }} className="press w-full rounded-2xl bg-surface-2 py-3.5 font-semibold">Add people</button>}
          <button onClick={() => setLeave(true)} className="press w-full rounded-2xl border border-primary/50 bg-primary/10 py-3.5 font-semibold text-primary">Leave group</button>
        </div>
      </Sheet>}
      {adding && <Sheet onClose={() => setAdding(null)} title="Add people">
        <div className="max-h-[55vh] overflow-y-auto"><PeoplePicker exclude={new Set(members.map((p) => p.id))} selected={adding} onToggle={(p) => setAdding((l) => (l ?? []).some((x) => x.id === p.id) ? (l ?? []).filter((x) => x.id !== p.id) : [...(l ?? []), p])} /></div>
        <Button onClick={() => void addPeople()} disabled={!adding.length} className="mt-3 min-h-12 w-full rounded-full">Add {adding.length || ""}</Button>
      </Sheet>}
      {leave && <Modal onClose={() => setLeave(false)}>
        <h2 className="font-display text-xl font-bold">Leave this group?</h2>
        <p className="mt-2 text-sm text-muted-foreground">You'll stop receiving its messages.</p>
        <div className="mt-5 flex gap-2">
          <button onClick={() => setLeave(false)} className="press flex-1 rounded-full bg-surface-2 py-3.5 font-semibold">Cancel</button>
          <button onClick={() => void doLeave()} className="press flex-1 rounded-full bg-primary py-3.5 font-semibold text-primary-foreground">Leave</button>
        </div>
      </Modal>}
    </div>
  );
  return host && active ? createPortal(ui, host) : null;
}
