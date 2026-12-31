// Decode untrusted JSON at the boundary. Each endpoint checks its own fields.
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
