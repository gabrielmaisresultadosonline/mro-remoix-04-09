/** Older PostgreSQL snapshots may arrive as JSON text instead of an array. */
export function objectArray<T extends object>(value: unknown): T[] {
  let parsed = value;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((item) => item !== null && typeof item === 'object' && !Array.isArray(item)) as T[];
}