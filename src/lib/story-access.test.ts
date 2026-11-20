import { expect, test } from "vitest";
import postgres from "postgres";

// Rollback-only fixtures: no auth signup, public posts, media uploads or notifications.
test.skipIf(!process.env['SUPABASE_DB_URL'])("Close friends and installed story authorization enforce identity, current membership and server expiry", async () => {
  const sql = postgres(process.env['SUPABASE_DB_URL'] ?? "", { max: 1, prepare: false });
  try {
    await sql.begin(async tx => {
      // New tables intentionally grant no privileges to sandbox_exec. Clone their installed
      // structure into transaction-local fixtures; never widen production grants for tests.
      for (const table of ['profiles','close_friends','stories','story_media','follows','notifications']) {
        await tx.unsafe(`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`);
      }
      const ids = ["11111111-1111-4111-8111-111111111132", "22222222-2222-4222-8222-222222222232", "33333333-3333-4333-8333-333333333332"];
      const [a, b, c] = ids;
      if (!a || !b || !c) throw new Error("Missing fixture identity");
      for (const [i, id] of ids.entries()) await tx`INSERT INTO pg_temp.profiles(id,username,display_name,role) VALUES(${id},${'qa32_' + i},'QA32','freestyler')`;
      // This sandbox connection cannot execute auth.uid(): evaluate the installed function/policy
      // body with ONLY auth.uid() replaced, not an invented JavaScript permission model.
      const funcs = await tx<{ proname: string; prosrc: string }[]>`SELECT proname,prosrc FROM pg_proc p JOIN pg_namespace n ON p.pronamespace=n.oid WHERE n.nspname='public' AND proname IN ('set_close_friend','can_view_story')`;
      const setBody = funcs.find(f => f.proname === "set_close_friend")?.prosrc;
      const viewBody = funcs.find(f => f.proname === "can_view_story")?.prosrc;
      if (!setBody || !viewBody) throw new Error("Missing installed contract");
      await tx.unsafe(`CREATE FUNCTION pg_temp.qa_set(actor uuid,_member uuid,_present boolean) RETURNS boolean LANGUAGE plpgsql AS $fn$ ${setBody.replaceAll('auth.uid()', 'actor').replaceAll('public.', 'pg_temp.')} $fn$`);
      await tx.unsafe(`CREATE FUNCTION pg_temp.qa_view(actor uuid,_id uuid,clock timestamptz) RETURNS boolean LANGUAGE sql AS $fn$ ${viewBody.replaceAll('auth.uid()', 'actor').replaceAll('now()', 'clock').replaceAll('public.', 'pg_temp.')} $fn$`);
      const triggers = await tx<{ proname: string; prosrc: string }[]>`SELECT proname,prosrc FROM pg_proc p JOIN pg_namespace n ON p.pronamespace=n.oid WHERE n.nspname='public' AND proname IN ('validate_story_media','validate_story_lifetime')`;
      for (const trigger of triggers) {
        await tx.unsafe(`CREATE FUNCTION pg_temp.${trigger.proname}() RETURNS trigger LANGUAGE plpgsql AS $fn$ ${trigger.prosrc.replaceAll('public.', 'pg_temp.')} $fn$`);
        await tx.unsafe(`CREATE TRIGGER ${trigger.proname} BEFORE INSERT OR UPDATE ON pg_temp.${trigger.proname === 'validate_story_media' ? 'story_media' : 'stories'} FOR EACH ROW EXECUTE FUNCTION pg_temp.${trigger.proname}()`);
      }
      const set = async (actor: string, member: string, present: boolean) => (await tx<{ ok: boolean }[]>`SELECT pg_temp.qa_set(${actor},${member},${present}) ok`)[0]?.ok;
      const can = async (actor: string | null, story: string, clock: string) => (await tx<{ ok: boolean }[]>`SELECT pg_temp.qa_view(${actor},${story},${clock}) ok`)[0]?.ok;
      expect(await set(a,b,true)).toBe(true);
      expect(await set(a,b,true)).toBe(true);
      expect((await tx`SELECT * FROM close_friends WHERE owner_id=${a}`)).toHaveLength(1);
      expect(await set(a,c,true)).toBe(true);
      expect((await tx`SELECT * FROM close_friends WHERE owner_id=${a}`)).toHaveLength(2);
      expect(await set(c,b,false)).toBe(false);
      expect((await tx`SELECT * FROM close_friends WHERE owner_id=${a}`)).toHaveLength(2);
      await set(a,c,false);
      const policies = await tx<{ qual: string }[]>`SELECT qual FROM pg_policies WHERE schemaname='public' AND tablename='close_friends'`;
      expect(policies).toHaveLength(1);
      const predicate = policies[0]?.qual.replaceAll('auth.uid()', '$2::uuid');
      if (!predicate) throw new Error("Missing owner policy");
      for (const actor of [a,b,c]) {
        const rows = await tx.unsafe(`SELECT * FROM close_friends WHERE owner_id=$1::uuid AND (${predicate})`, [a,actor]);
        expect(rows.length).toBe(actor === a ? 1 : 0);
      }
      const grants = await tx<{ privilege_type: string }[]>`SELECT x.privilege_type FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace CROSS JOIN LATERAL aclexplode(t.relacl) x JOIN pg_roles r ON r.oid=x.grantee WHERE n.nspname='public' AND t.relname='close_friends' AND r.rolname='authenticated'`;
      expect(grants.map(g=>g.privilege_type)).toEqual(['SELECT']);
      expect((await tx`SELECT * FROM follows WHERE follower_id IN (${a},${b},${c}) OR following_id IN (${a},${b},${c})`)).toHaveLength(0);
      expect((await tx`SELECT * FROM notifications WHERE recipient_id IN (${a},${b},${c})`)).toHaveLength(0);
      const story = '44444444-4444-4444-8444-444444444432';
      await tx`INSERT INTO stories(id,owner_id,audience) VALUES(${story},${a},'close_friends')`;
      // postgres.js serializes timestamptz parameters to millisecond Dates; move the
      // controlled clock 1 ms forward rather than rounding below publication.
      const now = (await tx<{ clock: string }[]>`SELECT (now() + interval '1 millisecond')::text clock`)[0]?.clock;
      if (!now) throw new Error("No server clock");
      expect(await can(b,story,now)).toBe(false); // draft, incomplete
      await tx`INSERT INTO story_media(story_id,variant,path,ready) VALUES(${story},'original',${a+'/qa32-original'},true),(${story},'thumbnail',${a+'/qa32-thumbnail'},true)`;
      expect(await can(b,story,now)).toBe(false); // uploaded but unpublished
      await tx`UPDATE stories SET state='published',published_at='2000-01-01',expires_at='2099-01-01' WHERE id=${story}`;
      const record = (await tx<{ published_at: Date; expires_at: Date }[]>`SELECT published_at,expires_at FROM stories WHERE id=${story}`)[0];
      if (!record) throw new Error("Missing fixture story");
      expect(new Date(now).getTime()-record.published_at.getTime()).toBe(1);
      expect(record.expires_at.getTime()-record.published_at.getTime()).toBe(24*60*60*1000);
      expect(await can(a,story,now)).toBe(true);
      expect(await can(b,story,now)).toBe(true);
      expect(await can(c,story,now)).toBe(false);
      expect(await can(null,story,now)).toBe(false);
      await set(a,b,false);
      expect(await can(b,story,now)).toBe(false);
      await set(a,c,true);
      expect(await can(c,story,now)).toBe(true);
      expect(await can(c,story,new Date(record.expires_at.getTime()-1).toISOString())).toBe(true);
      expect((await tx<{ok:boolean}[]>`SELECT pg_temp.qa_view(${c}::uuid,${story}::uuid,(SELECT expires_at FROM stories WHERE id=${story})) ok`)[0]?.ok).toBe(false);
      expect((await tx<{ok:boolean}[]>`SELECT pg_temp.qa_view(${a}::uuid,${story}::uuid,(SELECT expires_at FROM stories WHERE id=${story})) ok`)[0]?.ok).toBe(false);
      await tx`UPDATE stories SET audience='everyone' WHERE id=${story}`;
      expect(await can(b,story,now)).toBe(true);
      expect(await can(null,story,now)).toBe(false);
      await tx`UPDATE stories SET deleted_at=now() WHERE id=${story}`;
      expect(await can(c,story,now)).toBe(false);
      const bucket = await tx<{ public: boolean }[]>`SELECT public FROM storage.buckets WHERE id='story-media'`;
      expect(bucket[0]?.public).toBe(false);
      const storagePolicies = await tx<{ qual: string | null }[]>`SELECT qual FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND cmd IN ('SELECT','ALL')`;
      // No policy grants direct reads or signing for this new bucket.
      expect(storagePolicies.some(p=>p.qual?.includes('story-media'))).toBe(false);
      throw new Error("QA32_ROLLBACK");
    }).catch(e => { if (!(e instanceof Error) || e.message !== 'QA32_ROLLBACK') throw e; });
  } finally { await sql.end(); }
}, 30000);