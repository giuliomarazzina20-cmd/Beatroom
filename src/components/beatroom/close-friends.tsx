import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Check, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, Screen } from "./ui";
import { useStore } from "./store";

const PAGE = 30;
type Person = { id: string; username: string; display_name: string; avatar_url: string | null };
type Entry = { member_id: string; profile: Person | null };

export function CloseFriendsScreen({ embedded = false, onClose }: { embedded?: boolean; onClose?: () => void } = {}) {
  const s = useStore();
  const uid = s.uid;
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, { present: boolean; message: string }>>({});
  const locks = useRef(new Set<string>());
  const account = useRef(uid); account.current = uid;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { const t = setTimeout(() => setTerm(search.trim().replace(/^@/, "")), 250); return () => clearTimeout(t); }, [search]);
  const members = useInfiniteQuery({
    queryKey: ["close-friends", uid], enabled: !!uid, initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const { data, error } = await supabase.from("close_friends")
        .select("member_id,profile:profiles!close_friends_member_id_fkey(id,username,display_name,avatar_url)")
        .eq("owner_id", uid ?? "").order("member_id").range(pageParam, pageParam + PAGE).abortSignal(signal);
      if (error) throw error;
      return { rows: (data ?? []).slice(0, PAGE) as Entry[], next: (data?.length ?? 0) > PAGE ? pageParam + PAGE : undefined };
    },
    getNextPageParam: (last) => last.next, refetchInterval: 15000,
  });
  const results = useInfiniteQuery({
    queryKey: ["close-friends-search", uid, term], enabled: !!uid && !!term, initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      // Strip query syntax; no email or private profile fields are projected.
      const escaped = term.replace(/[^\p{L}\p{N}_ .-]/gu, "").replace(/[_]/g, "\\_").slice(0, 60);
      if (!escaped.trim()) return { rows: [] as (Person & { selected: boolean })[], next: undefined };
      const { data, error } = await supabase.from("profiles").select("id,username,display_name,avatar_url")
        .neq("id", uid ?? "").or(`username.ilike.%${escaped}%,display_name.ilike.%${escaped}%`)
        .order("username").order("id").range(pageParam, pageParam + PAGE).abortSignal(signal);
      if (error) throw error;
      const people = (data ?? []).slice(0, PAGE);
      const membership = people.length ? await supabase.from("close_friends").select("member_id").eq("owner_id", uid ?? "").in("member_id", people.map(p => p.id)).abortSignal(signal) : { data: [], error: null };
      if (membership.error) throw membership.error;
      const selected = new Set(membership.data?.map(p => p.member_id));
      return { rows: people.map(p => ({ ...p, selected: selected.has(p.id) })), next: (data?.length ?? 0) > PAGE ? pageParam + PAGE : undefined };
    }, getNextPageParam: (last) => last.next, refetchInterval: 15000,
  });
  const change = async (id: string, present: boolean) => {
    if (!uid || locks.current.has(id)) return;
    locks.current.add(id); setPending(p => ({ ...p, [id]: true }));
    setErrors(p => { const next = { ...p }; delete next[id]; return next; });
    try {
      const { data, error } = await supabase.rpc("set_close_friend", { _member: id, _present: present });
      if (error) throw error;
      if (data !== present) throw new Error("Your list changed. Try again.");
      if (!mounted.current || account.current !== uid) return;
      await Promise.all([client.invalidateQueries({ queryKey: ["close-friends", uid] }), client.invalidateQueries({ queryKey: ["close-friends-search", uid] })]);
    } catch (e) {
      if (!mounted.current || account.current !== uid) return;
      const message = e instanceof Error && /sign in|jwt|session|unauthorized/i.test(e.message) ? "Session expired. Sign in again." : "Could not confirm this change. Retry to apply the same choice.";
      setErrors(p => ({ ...p, [id]: { present, message } }));
    } finally {
      locks.current.delete(id);
      if (mounted.current && account.current === uid) setPending(p => ({ ...p, [id]: false }));
    }
  };
  const row = (id: string, p: Person | null, selected: boolean) => <li key={id} className="border-b border-border py-3">
    <div className="flex items-center gap-3">
      <Avatar name={p?.display_name ?? "Unavailable account"} photo={p?.avatar_url ?? null} size={44} />
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{p?.display_name ?? "Account unavailable"}</p>{p && <p className="truncate text-xs text-muted-foreground">@{p.username}</p>}</div>
      <Button variant={selected ? "secondary" : "default"} disabled={!!pending[id] || (!p && !selected)} aria-label={`${selected ? "Remove" : "Add"} ${p ? `@${p.username}` : "unavailable account"}`} onClick={() => void change(id, !selected)}>
        {pending[id] ? <Loader2 className="animate-spin" /> : selected ? <Check /> : null}{pending[id] ? "Saving…" : selected ? "Remove" : "Add"}
      </Button>
    </div>
    {errors[id] && <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-xs text-destructive"><span>{errors[id]?.message}</span><Button size="sm" variant="outline" disabled={!!pending[id]} onClick={() => { const desired = errors[id]; if (desired) void change(id, desired.present); }}>Retry</Button></div>}
  </li>;
  const list = members.data?.pages.flatMap(p => p.rows) ?? [];
  const found = results.data?.pages.flatMap(p => p.rows) ?? [];
  const visible = new Set<string>();
  const q = term ? results : members;
  const content = <div className="mx-auto max-w-2xl px-5 pb-10 safe-bottom">
      <p className="mt-2 text-xs text-muted-foreground">Changes apply to your active Close friends stories.</p>
      <div className="sticky top-0 z-10 bg-background py-4"><label className="flex items-center gap-2 rounded-md border border-border bg-surface px-3"><Search className="h-4 w-4 shrink-0 text-muted-foreground" /><input aria-label="Search people" placeholder="Search people" value={search} onChange={e => setSearch(e.target.value)} className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none" /></label></div>
      {!uid ? <p role="alert">Session expired. Sign in again.</p> : <>
        <h2 className="text-sm font-semibold">{term ? "Search results" : "Selected people"}</h2>
        {q.isPending && <p role="status" className="py-6 text-sm text-muted-foreground">Loading…</p>}
        {q.isError && <div role="alert" className="py-4 text-sm"><p>Could not load people. Your list has not changed.</p><Button variant="outline" className="mt-2" onClick={() => void q.refetch()}>Retry</Button></div>}
        {!q.isPending && !q.isError && !(term ? found.length : list.length) && <p className="py-8 text-sm text-muted-foreground">{term ? "No results" : "No close friends yet"}</p>}
        <ul>{term ? found.filter(p => { if (visible.has(p.id)) return false; visible.add(p.id); return true; }).map(p => row(p.id, p, p.selected)) : list.filter(p => { if (visible.has(p.member_id)) return false; visible.add(p.member_id); return true; }).map(p => row(p.member_id, p.profile, true))}</ul>
        {q.hasNextPage && <Button className="mt-4" variant="outline" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? "Loading…" : "Load more"}</Button>}
      </>}
    </div>;
  return embedded ? <div className="flex max-h-[80dvh] w-full flex-col rounded-t-3xl border-t border-border bg-background pt-5"><h2 className="px-5 font-display text-xl font-bold">Close friends</h2><div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{content}</div><Button className="mx-5 mb-5 shrink-0" disabled={Object.values(pending).some(Boolean) || Object.keys(errors).length > 0} onClick={onClose}>Save list</Button></div> : <Screen title="Close friends" sub="Choose who can see your Close friends stories." onBack={s.pop} keyboardSafe>{content}</Screen>;
}