import { expect, test } from "vitest";
import postgres from "postgres";

test.skipIf(!process.env['SUPABASE_DB_URL'])("live audio policies protect private and orphaned files while preserving published playback", async () => {
  const sql = postgres(process.env['SUPABASE_DB_URL'] ?? "", { max: 1, prepare: false });
  try {
    await sql.begin(async (tx) => {
      const policies = await tx<{policyname: string; qual: string}[]>`SELECT policyname, qual FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname IN ('Read own or public freestyle audio','Signed-in users can listen to beat audio')`;
      expect(policies).toHaveLength(2);
      const files = await tx<{name: string; bucket_id: string; author: string; visibility: string}[]>`SELECT o.name, o.bucket_id, f.user_id::text AS author, f.visibility FROM storage.objects o JOIN public.freestyles f ON f.audio_path=o.name WHERE o.bucket_id='freestyle-audio' UNION ALL SELECT o.name,o.bucket_id,b.producer_id::text,'public' FROM storage.objects o JOIN public.beats b ON b.audio_path=o.name WHERE o.bucket_id='beat-audio'`;
      expect(files.filter((f) => f.visibility === "private").length).toBeGreaterThan(0);
      expect(files.filter((f) => f.bucket_id === "freestyle-audio" && f.visibility === "public").length).toBeGreaterThan(0);
      expect(files.filter((f) => f.bucket_id === "beat-audio").length).toBeGreaterThan(0);
      const outsider = "00000000-0000-4000-8000-000000000001";
      // This connection cannot access auth.uid() or assume client roles.
      // Substitute only that identity function with a bound UUID parameter.
      const allowed = async (actor: string, bucket: string, name: string) => {
        const policy = policies.find((p) => p.policyname === (bucket === "beat-audio" ? "Signed-in users can listen to beat audio" : "Read own or public freestyle audio"));
        if (!policy?.qual) throw new Error("Missing audio read policy");
        // Evaluate the installed policy itself, not a copied JavaScript permission model.
        const predicate = policy.qual.replaceAll("auth.uid()", "$3::uuid");
        const result = await tx.unsafe<{allowed: boolean}[]>(`SELECT (${predicate}) AS allowed FROM (SELECT $1::text AS name, $2::text AS bucket_id) objects`, [name, bucket, actor || null]);
        return result[0]?.allowed;
      };
      for (const file of files) {
        expect(await allowed(file.author, file.bucket_id, file.name)).toBe(true);
        expect(await allowed(outsider, file.bucket_id, file.name)).toBe(file.visibility === "public");
        expect(await allowed("", file.bucket_id, file.name)).toBe(false);
      }
      for (const bucket of ["freestyle-audio", "beat-audio"]) {
        const orphan = `${outsider}/missing-security-test-file.mp3`;
        expect(await allowed(outsider, bucket, orphan)).toBe(true);
        expect(await allowed("00000000-0000-4000-8000-000000000002", bucket, orphan)).toBe(false);
      }
    });
  } finally {
    await sql.end();
  }
}, 30000);