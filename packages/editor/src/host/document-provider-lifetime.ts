// Lightweight ownership port shared with the workspace. Leaving a workbench
// that never mounted the rich renderer must not import that renderer to clean up.
type Drop = (name: string) => void;
let active: { key: string; release: () => void; drop: Drop } | undefined;

export function bindDocumentProviderScope(key: string, release: () => void, drop: Drop): void {
  if (active?.key === key) return;
  if (active) releaseDocumentProviders(active.key);
  active = { key, release, drop };
}

export function releaseDocumentProviders(key: string): void {
  const current = active;
  if (current?.key !== key) return;
  active = undefined;
  current.release();
}

/** A tab can close without ever mounting a provider. A queued close must not
 * reach a new pool, even if it has since been bound with the same key. */
export function captureDocumentProviderDrop(key: string): Drop | undefined {
  const owner = active;
  if (owner?.key !== key) return;
  return (name) => {
    if (active === owner) owner.drop(name);
  };
}
