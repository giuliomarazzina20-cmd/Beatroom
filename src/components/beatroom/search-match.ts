/** Shared case-insensitive matching for people and beat search. */
export function searchMatches(query: string, ...values: string[]): boolean {
  const term = query.trim().toLowerCase().replace(/^@/, "");
  return values.some((value) => value.toLowerCase().includes(term));
}