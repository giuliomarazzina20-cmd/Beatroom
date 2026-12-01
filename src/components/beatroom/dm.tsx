import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Search, Send, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useStore } from "./store";
import { Avatar, Screen } from "./ui";
import { DmAttachmentPicker, DmAttachmentPreview, DmMediaMessage, useDmAttachment } from "./dm-media";
import { SharedStoryCard, StoryAvatar } from "./story-viewer";
import { SharedPostCard } from "./dm-post-share";
import { badgeLabel, unreadKey, useDmUnread } from "./dm-unread";
import { useVoiceRecorder, VoiceRecordButton, VoiceRecordingBar } from "./dm-voice";

export const DM_MAX = 2000;
export const DM_PAGE = 30;
export const INBOX_PAGE = 20;

export type DmMessage = { id: string; seq: number; conversation_id: string; sender_id: string; kind: string; body: string; created_at: string; media_path?: string | null; media_duration?: number | null; media_width?: number | null; media_height?: number | null; story_id?: string | null };
type Local = { id: string; body: string; status: "sending" | "failed" };

/** Valid message body, or null when empty/whitespace or over the limit. */
export function cleanDm(text: string): string | null {
  return text.trim() && text.length <= DM_MAX ? text : null;
}
/** Merge confirmed messages by id, ordered by server sequence. */
export function mergeDm(a: DmMessage[], b: DmMessage[]): DmMessage[] {
  const m = new Map(a.map((x) => [x.id, x]));
  for (const x of b) m.set(x.id, x);
  return [...m.values()].sort((x, y) => x.seq - y.seq);
}
const dayLabel = (iso: string) => {
  const d = new Date(iso), t = new Date();
  const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: d.getFullYear() === t.getFullYear() ? undefined : "numeric" });
};
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" });
const shortWhen = (iso: string) => (new Date(iso).toDateString() === new Date().toDateString() ? timeLabel(iso) : new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric" }));

/** Human inbox preview for stored last-message labels. */
export function previewLabel(preview: string | null, mine: boolean): string {
  const p = preview ?? "";
  const media = /^(Photo|Video|Voice message)(: (.*))?$/s.exec(p);
  if (media) {
    const what = media[1] === "Photo" ? "a photo" : media[1] === "Video" ? "a video" : "a voice message";
    return media[3] && media[1] !== "Voice message" ? `${mine ? "You: " : ""}${media[3]}` : `${mine ? "You sent" : "Sent"} ${what}`;
  }
  if (p === "Shared a post" || p === "Shared a story") return mine ? `You s${p.slice(1)}` : p;
  if (p.startsWith("Replied to your story")) return mine ? "You replied to their story" : "Replied to your story";
  return `${mine ? "You: " : ""}${p}`;
}
/** Case-insensitive match on display name or username. */
export function matchesSearch(term: string, ...fields: (string | null | undefined)[]): boolean {
  const t = term.trim().replace(/^@/, "").toLowerCase();
  return !t || fields.some((f) => (f ?? "").toLowerCase().includes(t));
}

/** Unsent drafts per account + recipient, kept across view changes in this tab. */
const drafts = new Map<string, string>();
export const clearDmDrafts = () => drafts.clear();

function useOtherProfile(id: string) {
  const s = useStore();
  const known = s.profiles.find((p) => p.id === id);
  const q = useQuery({
    queryKey: ["dm-profile", id], enabled: !known,
    queryFn: async () => { const { data } = await supabase.from("profiles").select("id,username,display_name,avatar_url").eq("id", id).maybeSingle(); return data ?? null; },
  });
  return known ?? q.data ?? null;
}

type Conv = { id: string; user_a: string; user_b: string; last_message_at: string; last_seq: number; last_sender: string | null; last_preview: string | null };

/** Inbox: conversations with at least one confirmed message, newest first. */
export function MessagesScreen() {
  const s = useStore(); const qc = useQueryClient(); const uid = s.uid ?? "";
  const q = useInfiniteQuery({
    queryKey: ["dm-inbox", uid], enabled: !!uid, initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const from = pageParam * INBOX_PAGE;
      const { data, error } = await supabase.from("dm_conversations").select("id,user_a,user_b,last_message_at,last_seq,last_sender,last_preview")
        .not("last_message_at", "is", null).order("last_message_at", { ascending: false }).order("id", { ascending: false }).range(from, from + INBOX_PAGE);
      if (error) throw error;
      const rows = (data ?? []) as Conv[];
      const page = rows.slice(0, INBOX_PAGE);
      const reads = page.length ? await supabase.from("dm_reads").select("conversation_id,last_read_seq").in("conversation_id", page.map((c) => c.id)) : { data: [] };
      const rmap = new Map(((reads.data ?? []) as { conversation_id: string; last_read_seq: number }[]).map((r) => [r.conversation_id, r.last_read_seq]));
      return { rows: page.map((c) => ({ ...c, unread: c.last_sender !== uid && (rmap.get(c.id) ?? 0) < c.last_seq })), more: rows.length > INBOX_PAGE };
    },
    getNextPageParam: (l, all) => (l.more ? all.length : undefined),
    refetchOnWindowFocus: true,
  });
  useEffect(() => {
    if (!uid) return;
    const ch = supabase.channel(`dm-inbox-${uid}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "dm_conversations" }, () => { void qc.invalidateQueries({ queryKey: ["dm-inbox", uid] }); })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [uid, qc]);
  const rows = [...new Map((q.data?.pages ?? []).flatMap((p) => p.rows).map((c) => [c.id, c])).values()];
  const groups = useQuery({
    queryKey: ["dm-groups", uid], enabled: !!uid, refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await supabase.from("dm_group_members").select("last_read_seq, dm_groups(id,name,last_message_at,last_seq,last_sender,last_preview)").eq("user_id", uid);
      if (error) throw error;
      return ((data ?? []) as unknown as { last_read_seq: number; dm_groups: GroupRow | null }[]).filter((x) => x.dm_groups).map((x) => ({ ...(x.dm_groups as GroupRow), unread: x.dm_groups!.last_sender !== uid && x.last_read_seq < x.dm_groups!.last_seq }));
    },
  });
  useEffect(() => {
    if (!uid) return;
    const ch = supabase.channel(`dm-groups-${uid}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "dm_groups" }, () => { void qc.invalidateQueries({ queryKey: ["dm-groups", uid] }); })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [uid, qc]);
  const [term, setTerm] = useState("");
  const profileOf = (id: string) => s.profiles.find((p) => p.id === id) ?? qc.getQueryData<{ username: string; display_name: string } | null>(["dm-profile", id]) ?? null;
  const items = [
    ...rows.filter((c) => { const p = profileOf(c.user_a === uid ? c.user_b : c.user_a); return matchesSearch(term, p?.display_name, p?.username); }).map((c) => ({ t: c.last_message_at, el: <InboxRow key={c.id} c={c} /> })),
    ...(groups.data ?? []).filter((g) => matchesSearch(term, g.name)).map((g) => ({ t: g.last_message_at, el: <GroupRowView key={g.id} g={g} /> })),
  ].sort((a, b) => b.t.localeCompare(a.t));
  return (
    <Screen onBack={s.pop} title="Messages" right={<Button size="sm" variant="outline" className="rounded-full" onClick={() => s.push({ k: "new-group" })}><Users className="h-4 w-4" />New group</Button>}>
      <div className="mx-auto max-w-2xl px-3 pb-40 pt-3">
        <label className="mb-3 flex h-10 items-center gap-2 rounded-xl bg-surface px-3 text-muted-foreground">
          <Search className="h-4 w-4 shrink-0" aria-hidden />
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search chats" aria-label="Search chats by name or username" className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground" />
        </label>
        {q.isPending && <div role="status" aria-label="Loading conversations" className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface" />)}</div>}
        {q.isError && !rows.length && <div role="alert" className="px-2 py-6"><p className="text-sm text-muted-foreground">Couldn't load messages.</p><Button variant="ghost" onClick={() => void q.refetch()}>Retry</Button></div>}
        {q.isSuccess && !items.length && <p className="px-2 py-10 text-center text-sm text-muted-foreground">{term.trim() ? "No chats match your search" : "No messages yet"}</p>}
        {items.map((x) => x.el)}
        {q.isFetchNextPageError && <div role="alert" className="px-2 pt-2"><p className="text-sm text-muted-foreground">Couldn't load more.</p><Button variant="ghost" onClick={() => void q.fetchNextPage()}>Retry</Button></div>}
        {q.hasNextPage && !q.isFetchNextPageError && <Button variant="outline" className="mt-3 w-full" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? "Loading…" : "Load more"}</Button>}
      </div>
    </Screen>
  );
}

type GroupRow = { id: string; name: string; last_message_at: string; last_seq: number; last_sender: string | null; last_preview: string | null };
function GroupRowView({ g }: { g: GroupRow & { unread: boolean } }) {
  const n = useDmUnread(useStore().uid).data?.get(`group:${g.id}`) ?? 0;
  const s = useStore();
  return (
    <button onClick={() => s.push({ k: "group", id: g.id })} className="press flex w-full items-center gap-3 rounded-2xl p-2.5 text-left hover:bg-surface">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><Users className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className={`min-w-0 truncate text-sm ${g.unread ? "font-bold" : "font-semibold"}`}>{g.name}</p>
          <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{shortWhen(g.last_message_at)}</span>
        </div>
        <p className={`truncate text-[13px] ${g.unread ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{previewLabel(g.last_preview, g.last_sender === s.uid)}</p>
      </div>
      {(n > 0 || g.unread) && <span aria-label={`${n || 1} unread`} className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground">{n ? badgeLabel(n) : "•"}</span>}
    </button>
  );
}

function InboxRow({ c }: { c: Conv & { unread: boolean } }) {
  const n = useDmUnread(useStore().uid).data?.get(`dm:${c.id}`) ?? 0;
  const s = useStore();
  const otherId = c.user_a === s.uid ? c.user_b : c.user_a;
  const p = useOtherProfile(otherId);
  return (
    <div className="flex w-full items-center gap-2 rounded-2xl px-1.5 py-1 hover:bg-surface">
      {p ? <StoryAvatar owner={otherId} name={p.display_name} username={p.username} photo={p.avatar_url ?? null} size={52} /> : <Avatar name="?" photo={null} size={52} />}
    <button onClick={() => s.push({ k: "chat", userId: otherId })} className="press flex min-w-0 flex-1 items-center gap-3 py-1.5 text-left">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className={`min-w-0 truncate text-[15px] ${c.unread ? "font-bold" : "font-medium"}`}>{p ? <>{p.display_name} <span className="text-xs font-normal text-muted-foreground">@{p.username}</span></> : "Unavailable profile"}</p>
          <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{shortWhen(c.last_message_at)}</span>
        </div>
        <p className={`truncate text-[13px] ${c.unread ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{previewLabel(c.last_preview, c.last_sender === s.uid)}</p>
      </div>
      {(n > 0 || c.unread) && <span aria-label={`${n || 1} unread`} className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground">{n ? badgeLabel(n) : "•"}</span>}
    </button>
    </div>
  );
}

/** One-to-one text conversation. The conversation is only created by the first sent message. */
export function ChatScreen({ userId, active = true }: { userId: string; active?: boolean }) {
  const s = useStore();
  return <ChatConversation key={`${s.uid}:${userId}`} userId={userId} active={active} />;
}

function ChatConversation({ userId, active }: { userId: string; active: boolean }) {
  const s = useStore(); const qc = useQueryClient();
  const uid = s.uid ?? "";
  const other = useOtherProfile(userId);
  const draftKey = `${uid}:${userId}`;
  const [text, setTextState] = useState(() => drafts.get(draftKey) ?? "");
  const setText = (v: string) => { setTextState(v); if (v) drafts.set(draftKey, v); else drafts.delete(draftKey); };
  const [conv, setConv] = useState<string | null | undefined>(undefined);
  const [msgs, setMsgs] = useState<DmMessage[]>([]);
  const [local, setLocal] = useState<Local[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [hasOlder, setHasOlder] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  const [newBelow, setNewBelow] = useState(false);
  const sendKey = useRef<string>(crypto.randomUUID());
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const stickNext = useRef(true);
  const prepend = useRef<number | null>(null);
  const readSeq = useRef(0);
  const readMark = useRef<number | null>(null);
  const maxSeq = msgs.at(-1)?.seq ?? 0;
  const maxSeqRef = useRef(0); maxSeqRef.current = maxSeq;

  // Resolve existing conversation and latest page (never creates one)
  const load = useCallback(async () => {
    setState("loading");
    const r = await supabase.rpc("dm_conversation_with", { _other: userId });
    if (r.error) { setState("error"); return; }
    const id = (r.data as string | null) ?? null;
    setConv(id);
    if (!id) { setMsgs([]); setHasOlder(false); setState("ready"); return; }
    if (readMark.current === null) { const rr = await supabase.from("dm_reads").select("last_read_seq").eq("conversation_id", id).maybeSingle(); readMark.current = (rr.data as { last_read_seq: number } | null)?.last_read_seq ?? 0; }
    const { data, error } = await supabase.from("dm_messages").select("*").eq("conversation_id", id).order("seq", { ascending: false }).limit(DM_PAGE + 1);
    if (error) { setState("error"); return; }
    const rows = (data ?? []) as DmMessage[];
    stickNext.current = true;
    setMsgs((m) => mergeDm(m, rows.slice(0, DM_PAGE)));
    setHasOlder(rows.length > DM_PAGE);
    setState("ready");
  }, [userId]);
  useEffect(() => { void load(); }, [load]);

  // Catch up on anything missed (reconnect / back to foreground)
  const catchUp = useCallback(async () => {
    if (!conv) { if (conv === null) void load(); return; }
    const { data } = await supabase.from("dm_messages").select("*").eq("conversation_id", conv).gt("seq", maxSeqRef.current).order("seq", { ascending: true }).limit(200);
    if (data?.length) { if (!atBottom.current) setNewBelow(true); else stickNext.current = true; setMsgs((m) => mergeDm(m, data as DmMessage[])); }
  }, [conv, load]);
  useEffect(() => {
    const vis = () => { if (document.visibilityState === "visible") void catchUp(); };
    const timer = active ? window.setInterval(vis, 10000) : null;
    document.addEventListener("visibilitychange", vis); window.addEventListener("online", vis);
    return () => { if (timer !== null) clearInterval(timer); document.removeEventListener("visibilitychange", vis); window.removeEventListener("online", vis); };
  }, [catchUp, active]);

  // A recipient may already have an empty chat open when the first message creates its pair.
  useEffect(() => {
    if (conv !== null || !uid) return;
    const ch = supabase.channel(`dm-new-${uid}-${userId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "dm_conversations" }, () => { void load(); }).subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [conv, uid, userId, load]);

  // Realtime: only this conversation; RLS limits events to participants
  useEffect(() => {
    if (!conv) return;
    const ch = supabase.channel(`dm-${conv}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "dm_messages", filter: `conversation_id=eq.${conv}` }, (p) => {
        const m = p.new as DmMessage;
        if (m.conversation_id !== conv) return;
        if (m.sender_id === uid || atBottom.current) stickNext.current = true; else setNewBelow(true);
        setMsgs((x) => mergeDm(x, [m]));
        setLocal((l) => l.filter((y) => y.id !== m.id));
      })
      .subscribe((st) => { if (st === "SUBSCRIBED") void catchUp(); });
    return () => { void supabase.removeChannel(ch); };
  }, [conv, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Scroll handling: keep position when prepending, stick to bottom only when appropriate
  useLayoutEffect(() => {
    const el = scroller.current; if (!el) return;
    if (prepend.current !== null) { el.scrollTop = el.scrollHeight - prepend.current; prepend.current = null; return; }
    if (stickNext.current) { el.scrollTop = el.scrollHeight; stickNext.current = false; atBottom.current = true; setNewBelow(false); }
  }, [msgs, local]);
  const onScroll = () => {
    const el = scroller.current; if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (atBottom.current) setNewBelow(false);
    markRead();
  };
  // Read position: only when visible, at the bottom and moving forward
  const markRead = useCallback(() => {
    if (!conv || document.visibilityState !== "visible" || !atBottom.current) return;
    const seq = maxSeqRef.current;
    if (seq <= readSeq.current) return;
    readSeq.current = seq;
    void supabase.rpc("mark_dm_read", { _conv: conv, _seq: seq }).then(() => { void qc.invalidateQueries({ queryKey: ["dm-inbox", uid] }); void qc.invalidateQueries({ queryKey: unreadKey(uid) }); });
  }, [conv, qc, uid]);
  useEffect(() => { markRead(); }, [maxSeq, markRead]);

  const older = async () => {
    if (!conv || olderBusy || !msgs.length) return;
    setOlderBusy(true);
    const first = msgs[0]; if (!first) return;
    const { data, error } = await supabase.from("dm_messages").select("*").eq("conversation_id", conv).lt("seq", first.seq).order("seq", { ascending: false }).limit(DM_PAGE + 1);
    setOlderBusy(false);
    if (error) { s.toast("Couldn't load earlier messages."); return; }
    const rows = (data ?? []) as DmMessage[];
    prepend.current = scroller.current ? scroller.current.scrollHeight - scroller.current.scrollTop : null;
    setMsgs((m) => mergeDm(m, rows.slice(0, DM_PAGE)));
    setHasOlder(rows.length > DM_PAGE);
  };

  const deliver = async (id: string, body: string) => {
    setLocal((l) => l.map((x) => (x.id === id ? { ...x, status: "sending" } : x)));
    stickNext.current = true;
    const { data, error } = await supabase.rpc("send_dm", { _to: userId, _id: id, _body: body });
    const row = (data as DmMessage[] | null)?.[0];
    if (error || !row) {
      setLocal((l) => l.map((x) => (x.id === id ? { ...x, status: "failed" } : x)));
      if (error?.code === "P0002") s.toast("This profile is no longer available.");
      return;
    }
    if (!conv) setConv(row.conversation_id);
    setMsgs((m) => mergeDm(m, [row]));
    setLocal((l) => l.filter((x) => x.id !== id));
    void qc.invalidateQueries({ queryKey: ["dm-inbox", uid] });
  };
  const attachment = useDmAttachment(uid, userId, (row) => {
    stickNext.current = true;
    setConv(row.conversation_id);
    setMsgs((m) => mergeDm(m, [row]));
    if (row.kind !== "voice") setText(""); // a voice send never consumes typed text
    setVoiceNote(null);
    void qc.invalidateQueries({ queryKey: ["dm-inbox", uid] });
  });
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const voice = useVoiceRecorder(`${uid}:${userId}`, (file, note) => { setVoiceNote(note); void attachment.choose(file); });
  const isVoice = attachment.selection?.info.kind === "voice";
  const send = () => {
    if (attachment.selection) { void attachment.send(isVoice ? "" : text); return; }
    if (attachment.busy) return;
    const body = cleanDm(text);
    if (!body || !uid || userId === uid) return;
    const id = sendKey.current; sendKey.current = crypto.randomUUID();
    setLocal((l) => [...l, { id, body, status: "sending" }]);
    setText("");
    void deliver(id, body);
  };

  // Keyboard-safe full-screen frame following the visual viewport at normal zoom
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const v = window.visualViewport; if (!v) return;
    const up = () => { const el = frame.current; if (!el || v.scale !== 1) return; el.style.height = `${v.height}px`; el.style.top = `${v.offsetTop}px`; if (atBottom.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight; };
    up(); v.addEventListener("resize", up); v.addEventListener("scroll", up);
    return () => { v.removeEventListener("resize", up); v.removeEventListener("scroll", up); };
  }, []);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => { setHost(document.body); }, []);

  const confirmedIds = new Set(msgs.map((m) => m.id));
  const pending = local.filter((l) => !confirmedIds.has(l.id));
  const lastMine = [...msgs].reverse().find((m) => m.sender_id === uid);
  const openProfile = () => other && s.push({ k: "user", name: other.username });

  const ui = (
    <div ref={frame} data-swipe-back-scope className="fixed inset-x-0 top-0 z-40 flex h-dvh flex-col bg-background safe-top">
      <header className="flex shrink-0 items-center gap-2 border-b border-border/60 px-3 py-2">
        <button data-swipe-back onClick={s.pop} aria-label="Back" className="press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface"><ChevronLeft className="h-5 w-5" /></button>
        <button onClick={openProfile} disabled={!other} className="press flex min-w-0 items-center gap-2.5 text-left">
          <Avatar name={other?.display_name ?? "?"} photo={other?.avatar_url ?? null} size={36} />
          <span className="min-w-0"><span className="block truncate text-sm font-semibold">{other?.display_name ?? "Unavailable profile"}</span>{other && <span className="block truncate text-[11px] text-muted-foreground">@{other.username}</span>}</span>
        </button>
      </header>
      <div ref={scroller} onScroll={onScroll} className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 [overflow-anchor:none]">
        <div className="mx-auto max-w-2xl">
          {state === "loading" && !msgs.length && <p role="status" className="py-6 text-center text-sm text-muted-foreground">Loading…</p>}
          {state === "error" && <div role="alert" className="py-6 text-center"><p className="text-sm text-muted-foreground">Couldn't load this conversation.</p><Button variant="ghost" onClick={() => void load()}>Retry</Button></div>}
          {hasOlder && <div className="pb-3 text-center"><Button variant="ghost" size="sm" disabled={olderBusy} onClick={() => void older()}>{olderBusy ? "Loading…" : "Load earlier messages"}</Button></div>}
          {state === "ready" && !msgs.length && !pending.length && <p className="py-10 text-center text-sm text-muted-foreground">Say hi to {other ? `@${other.username}` : "them"}.</p>}
          {msgs.map((m, i) => {
            const mine = m.sender_id === uid;
            const previous = msgs[i - 1], next = msgs[i + 1];
            const newDay = !previous || new Date(previous.created_at).toDateString() !== new Date(m.created_at).toDateString();
            const near = (a?: DmMessage) => !!a && a.sender_id === m.sender_id && Math.abs(new Date(a.created_at).getTime() - new Date(m.created_at).getTime()) < 300000 && new Date(a.created_at).toDateString() === new Date(m.created_at).toDateString();
            const firstOfRun = !near(previous), lastOfRun = !near(next);
            const bare = m.kind === "photo" || m.kind === "video" || m.kind === "post" || m.kind === "story";
            const tail = mine ? (lastOfRun ? "rounded-br-md" : "rounded-br-md rounded-tr-md") : (lastOfRun ? "rounded-bl-md" : "rounded-bl-md rounded-tl-md");
            const unreadStart = !mine && readMark.current !== null && m.seq === readMark.current + 1;
            return (
              <div key={m.id} className={firstOfRun ? "pt-2" : ""}>
                {newDay && <p className="pb-2 pt-3 text-center text-[11px] font-medium text-muted-foreground">{dayLabel(m.created_at)}, {timeLabel(m.created_at)}</p>}
                {unreadStart && <div className="flex items-center gap-3 py-2 text-[11px] text-muted-foreground"><span className="h-px flex-1 bg-border" />New messages<span className="h-px flex-1 bg-border" /></div>}
                <div className={`flex items-end gap-2 ${mine ? "justify-end" : "justify-start"} py-px`}>
                  {!mine && <span className="w-7 shrink-0">{lastOfRun && <Avatar name={other?.display_name ?? "?"} photo={other?.avatar_url ?? null} size={28} />}</span>}
                  <div className={`flex max-w-[76%] flex-col ${mine ? "items-end" : "items-start"}`}>
                    {bare ? <>
                      {m.kind === "post" ? <div className="rounded-2xl bg-surface p-2"><SharedPostCard postId={m.body} /></div>
                        : m.kind === "story" && m.story_id ? <SharedStoryCard storyId={m.story_id} reply={false} mine={mine} />
                        : <DmMediaMessage message={m} />}
                      {m.body && m.kind !== "post" && <p className={`mt-1 whitespace-pre-wrap break-words rounded-2xl px-3 py-1.5 text-sm [overflow-wrap:anywhere] ${mine ? "bg-primary text-primary-foreground" : "bg-surface text-foreground"}`}>{m.body}</p>}
                    </> : <>
                      {m.kind === "story_reply" && m.story_id && <div className={`mb-1 ${mine ? "text-right" : ""}`}><SharedStoryCard storyId={m.story_id} reply mine={mine} /></div>}
                      {m.kind === "voice" ? <div className={`w-60 max-w-full rounded-2xl px-2 py-1 ${tail} ${mine ? "bg-primary text-primary-foreground" : "bg-surface text-foreground"}`}><DmMediaMessage message={m} /></div>
                        : <p className={`whitespace-pre-wrap break-words rounded-[18px] px-3.5 py-2 text-[15px] leading-snug [overflow-wrap:anywhere] ${tail} ${mine ? "bg-primary text-primary-foreground" : "bg-surface text-foreground"}`}>{m.body}</p>}
                    </>}
                    {lastOfRun && <p className="px-1 pt-0.5 text-[10px] text-muted-foreground">{timeLabel(m.created_at)}</p>}
                  </div>
                </div>
                {mine && lastMine?.id === m.id && !pending.length && !attachment.busy && <p className="pr-1 text-right text-[10px] text-muted-foreground">Sent</p>}
              </div>
            );
          })}
          {pending.map((l) => (
            <div key={l.id} className="flex flex-col items-end py-0.5">
              <div className="max-w-[76%] rounded-[18px] rounded-br-md bg-primary/60 px-3.5 py-2 text-[15px] text-primary-foreground"><p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{l.body}</p></div>
              {l.status === "sending"
                ? <p className="pr-1 text-[10px] text-muted-foreground">Sending…</p>
                : <button onClick={() => void deliver(l.id, l.body)} className="pr-1 text-[11px] font-semibold text-primary">Couldn't send. Retry</button>}
            </div>
          ))}
        </div>
      </div>
      {newBelow && <button onClick={() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; setNewBelow(false); }} className="press absolute bottom-24 left-1/2 -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-xs font-semibold text-background shadow">New messages ↓</button>}
      <div className="bg-background px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
        <VoiceRecordingBar voice={voice} />
        {voiceNote && isVoice && <p className="mx-auto mb-1 max-w-2xl text-xs text-muted-foreground">{voiceNote}</p>}
        <DmAttachmentPreview attachment={attachment} />
        <div className="mx-auto flex max-w-2xl items-end gap-1.5">
          <div className="flex min-h-11 min-w-0 flex-1 items-end rounded-[22px] bg-surface pl-1 pr-1">
            <DmAttachmentPicker attachment={attachment} />
            <textarea value={text} disabled={attachment.busy || attachment.retrying} onChange={(e) => setText(e.target.value)} maxLength={DM_MAX} rows={1} placeholder="Message…" aria-label="Message"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(min-width: 1024px)").matches) { e.preventDefault(); send(); } }}
              className="field-sizing-content max-h-32 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-[11px] text-base leading-snug outline-none placeholder:text-muted-foreground" />
            <VoiceRecordButton voice={voice} disabled={attachment.busy || !!attachment.selection} />
          </div>
          <Button onClick={send} disabled={voice.state !== "idle" || attachment.busy || (!attachment.selection && !cleanDm(text)) || !uid} aria-label={attachment.retrying ? "Retry send" : isVoice ? "Send voice message" : "Send"} className={`h-11 shrink-0 rounded-full ${attachment.retrying ? "px-4" : "w-11 p-0"}`}>{attachment.retrying ? "Retry" : <Send className="h-[18px] w-[18px]" />}</Button>
        </div>
        {text.length > DM_MAX - 200 && <p className="mx-auto max-w-2xl pt-1 text-right text-[11px] text-muted-foreground">{text.length}/{DM_MAX}</p>}
      </div>
    </div>
  );
  return host && active ? createPortal(ui, host) : null;
}
