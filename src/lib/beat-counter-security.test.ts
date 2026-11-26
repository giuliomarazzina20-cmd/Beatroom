import { expect, test } from "vitest";
import postgres from "postgres";

test.skipIf(!process.env['SUPABASE_DB_URL'])("installed counters deny client increments", async () => {
  const sql = postgres(process.env['SUPABASE_DB_URL'] ?? "", { max: 1, prepare: false });
  try {
    await sql.begin(async tx => {
      const permissions = await tx<{ play: boolean; use: boolean; privileged: boolean }[]>`select has_function_privilege('authenticated','public.record_beat_play(uuid)','EXECUTE') as play, has_function_privilege('authenticated','public.record_beat_use(uuid)','EXECUTE') as use, has_function_privilege('authenticated','public.record_authorized_beat_play(uuid,uuid)','EXECUTE') as privileged`;
      expect(permissions[0]).toEqual({ play: false, use: false, privileged: false });
      const rows = await tx<{ id: string; producer_id: string; plays: number }[]>`select id,producer_id,plays from public.beats where audio_path is not null limit 1`;
      const beat = rows[0]; if (!beat) throw new Error("A real beat is required");
      await expect(tx.savepoint(t => t`select public.record_authorized_beat_play(${beat.id}::uuid,${beat.producer_id}::uuid)`)).rejects.toThrow(/permission denied/);
      await expect(tx.savepoint(t => t`select public.record_beat_play(${beat.id}::uuid)`)).rejects.toThrow();
      await expect(tx.savepoint(t => t`select public.record_beat_use(${beat.id}::uuid)`)).rejects.toThrow();
      const after = await tx<{ plays: number }[]>`select plays from public.beats where id=${beat.id}::uuid`;
      expect(after[0]?.plays).toBe(beat.plays);
    });
  } finally { await sql.end(); }
});