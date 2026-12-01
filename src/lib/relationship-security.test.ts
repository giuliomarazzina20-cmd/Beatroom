import { expect, test } from "vitest";
import postgres from "postgres";

const A = "00000000-0000-4000-8000-000000000001";
const B = "00000000-0000-4000-8000-000000000002";
const C = "00000000-0000-4000-8000-000000000003";
const D = "00000000-0000-4000-8000-000000000004";
type Relation = { profile_id: string; total: string };

// Test installed SQL, not a duplicate JavaScript authorization model. This
// connection cannot execute auth.uid() or assume the authenticated role, so
// use transaction-local identities and the installed RLS predicate on fixtures.
async function fixture(check: (tx: postgres.TransactionSql) => Promise<void>) {
  const sql = postgres(process.env['SUPABASE_DB_URL'] ?? "", { max: 1, prepare: false });
  try {
    await sql.begin(async (tx) => {
      const functions = await tx<{ proname: string; prosrc: string; prosecdef: boolean }[]>`
        SELECT proname, prosrc, prosecdef FROM pg_proc
        WHERE oid IN ('public.list_profile_relations(uuid,text,integer,integer)'::regprocedure,
                      'public.followed_by_mutuals(uuid,integer,integer)'::regprocedure)`;
      expect(functions).toHaveLength(2);
      for (const fn of functions) expect(fn.prosecdef).toBe(false);
      const policies = await tx<{ qual: string }[]>`SELECT qual FROM pg_policies
        WHERE schemaname='public' AND tablename='follows' AND cmd='SELECT'`;
      expect(policies).toHaveLength(1);
      const predicate = policies[0]?.qual;
      if (!predicate) throw new Error("Missing follow read policy");
      const identity = "nullif(current_setting('qa_rel.actor',true),'')::uuid";
      await tx`CREATE TEMP TABLE follows_fixture (id uuid, follower_id uuid, following_id uuid, created_at timestamptz) ON COMMIT DROP`;
      await tx`INSERT INTO follows_fixture VALUES
        ('10000000-0000-4000-8000-000000000001', ${A}, ${B}, '2026-01-01'),
        ('10000000-0000-4000-8000-000000000002', ${B}, ${A}, '2026-01-02'),
        ('10000000-0000-4000-8000-000000000003', ${A}, ${C}, '2026-01-03'),
        ('10000000-0000-4000-8000-000000000004', ${C}, ${B}, '2026-01-04')`;
      await tx.unsafe(`CREATE OR REPLACE TEMP VIEW allowed_follows AS SELECT * FROM follows_fixture WHERE ${predicate.replaceAll('auth.uid()', identity)}`);
      for (const fn of functions) {
        const args = fn.proname === "list_profile_relations"
          ? "_user uuid, _mode text, _offset integer, _limit integer" : "_owner uuid, _offset integer, _limit integer";
        const language = fn.proname === "list_profile_relations" ? "plpgsql" : "sql";
        const body = fn.prosrc.replaceAll('auth.uid()', identity).replaceAll('public.follows', 'pg_temp.allowed_follows');
        await tx.unsafe(`CREATE OR REPLACE FUNCTION pg_temp.${fn.proname}(${args}) RETURNS TABLE(profile_id uuid,total bigint) LANGUAGE ${language} AS $qa$ ${body} $qa$`);
      }
      await check(tx);
      await tx`DROP FUNCTION pg_temp.list_profile_relations(uuid,text,integer,integer)`;
      await tx`DROP FUNCTION pg_temp.followed_by_mutuals(uuid,integer,integer)`;
      await tx`DROP VIEW pg_temp.allowed_follows`;
    });
  } finally {
    await sql.end();
  }
}

test.skipIf(!process.env['SUPABASE_DB_URL'])("complete lists stay owner-only for all three modes and preserve pagination", async () => {
  await fixture(async (tx) => {
    await tx`SELECT set_config('qa_rel.actor', ${A}, true)`;
    for (const mode of ["followers", "following", "buddies"]) {
      expect(await tx`SELECT * FROM pg_temp.list_profile_relations(${B}, ${mode}, 0, 30)`).toHaveLength(0);
      expect(await tx`SELECT * FROM pg_temp.list_profile_relations(NULL, ${mode}, 0, 30)`).toHaveLength(0);
    }
    expect(await tx<Relation[]>`SELECT * FROM pg_temp.list_profile_relations(${A}, 'followers', 0, 30)`)
      .toEqual([{ profile_id: B, total: "1" }]);
    expect(await tx<Relation[]>`SELECT * FROM pg_temp.list_profile_relations(${A}, 'buddies', 0, 30)`)
      .toEqual([{ profile_id: B, total: "1" }]);
    expect(await tx<Relation[]>`SELECT * FROM pg_temp.list_profile_relations(${A}, 'following', 0, 1)`)
      .toEqual([{ profile_id: C, total: "2" }]);
    expect(await tx<Relation[]>`SELECT * FROM pg_temp.list_profile_relations(${A}, 'following', 1, 1)`)
      .toEqual([{ profile_id: B, total: "2" }]);
    await tx`SELECT set_config('qa_rel.actor', ${D}, true)`;
    expect(await tx`SELECT * FROM pg_temp.list_profile_relations(${D}, 'following', 0, 30)`).toHaveLength(0);
    expect(await tx`SELECT * FROM pg_temp.list_profile_relations(${A}, 'following', 0, 30)`).toHaveLength(0);
    await tx`SELECT set_config('qa_rel.actor', '', true)`;
    await expect(tx.savepoint(async (sp) => {
      await sp`SELECT * FROM pg_temp.list_profile_relations(${A}, 'following', 0, 30)`;
    }))
      .rejects.toMatchObject({ code: "42501" });
  });
}, 30000);

test.skipIf(!process.env['SUPABASE_DB_URL'])("mutual lookup cannot reveal C following B to caller A, despite A following C", async () => {
  await fixture(async (tx) => {
    await tx`SELECT set_config('qa_rel.actor', ${A}, true)`;
    expect(await tx`SELECT * FROM pg_temp.followed_by_mutuals(${B}, 0, 50)`).toHaveLength(0);
    expect(await tx<Relation[]>`SELECT * FROM pg_temp.followed_by_mutuals(${A}, 0, 50)`)
      .toEqual([{ profile_id: B, total: "1" }]);
    await tx`SELECT set_config('qa_rel.actor', ${D}, true)`;
    expect(await tx`SELECT * FROM pg_temp.followed_by_mutuals(${B}, 0, 50)`).toHaveLength(0);
    await tx`SELECT set_config('qa_rel.actor', '', true)`;
    expect(await tx`SELECT * FROM pg_temp.followed_by_mutuals(${B}, 0, 50)`).toHaveLength(0);
  });
}, 30000);

test.skipIf(!process.env['SUPABASE_DB_URL'])("both relationship functions are executable only by signed-in clients", async () => {
  const sql = postgres(process.env['SUPABASE_DB_URL'] ?? "", { max: 1, prepare: false });
  try {
    for (const signature of ["public.list_profile_relations(uuid,text,integer,integer)", "public.followed_by_mutuals(uuid,integer,integer)"]) {
      const rows = await sql<{ anon: boolean; authenticated: boolean }[]>`SELECT
        has_function_privilege('anon', ${signature}, 'EXECUTE') AS anon,
        has_function_privilege('authenticated', ${signature}, 'EXECUTE') AS authenticated`;
      expect(rows).toEqual([{ anon: false, authenticated: true }]);
    }
  } finally {
    await sql.end();
  }
}, 30000);