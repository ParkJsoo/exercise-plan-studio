// Only check the persisted envelope for export. No plan is reconstructed.
export function archivedEntries(text: string): boolean {
  const entries: unknown = JSON.parse(text);
  return Array.isArray(entries) && entries.length <= 100 &&
    entries.every(entry => entry && typeof entry.id === 'string' &&
      typeof entry.savedAt === 'string' && entry.session && typeof entry.session === 'object');
}
