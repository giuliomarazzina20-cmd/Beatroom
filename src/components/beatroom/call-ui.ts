/** Secondary actions are transient; primary camera/beat/mic controls are independent. */
export const CALL_REVEAL_MS = 4000;

/** Lock synchronously before starting work; unrelated controls remain independent. */
export function createCallActionLock() {
  const pending = new Set<string>();
  return {
    acquire(key: string) { if (pending.has(key)) return false; pending.add(key); return true; },
    release(key: string) { pending.delete(key); },
  };
}