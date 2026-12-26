// Lightweight ownership port shared with the workspace. Leaving a workbench
// that never mounted the rich renderer must not import that renderer to clean up.
let active: { key: string; release: () => void } | undefined;

export function bindDocumentProviderScope(key: string, release: () => void): void {
  if (active?.key === key) return;
  if (active) releaseDocumentProviders(active.key);
  active = { key, release };
}

export function releaseDocumentProviders(key: string): void {
  const current = active;
  if (current?.key !== key) return;
  active = undefined;
  current.release();
}
