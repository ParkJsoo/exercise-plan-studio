// Freeze only the detached data for a confirmed edition. Drafts remain editable.
export function freezeSnapshot<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const item of Object.values(value)) freezeSnapshot(item);
  }
  return value;
}
