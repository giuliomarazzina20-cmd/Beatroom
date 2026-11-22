/** Async account reads may commit only for the current identity and newest request. */
export function accountReadGate() {
  let version = 0;
  return {
    invalidate: () => { version += 1; },
    begin: (account: string, current: () => string | null | undefined) => {
      const request = ++version;
      return () => request === version && current() === account;
    },
  };
}