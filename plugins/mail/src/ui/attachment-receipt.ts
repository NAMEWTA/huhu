import { z } from "zod";

// Freezing a Web session unmounts the composer, not the original upload receipt.
// Only its handle and draft revision survive in the matching browser draft scope.
const pendingAttachment = z.object({
  handle: z.string(),
  expectedRevision: z.string(),
  rejected: z.literal(true).optional(),
});
type PendingAttachment = z.infer<typeof pendingAttachment>;
type UploadSnapshot = { pending: PendingAttachment; receiving: boolean };
const pendingInMemory = new Map<string, UploadSnapshot | null>();
const uploadListeners = new Map<string, Set<() => void>>();

export function pendingUpload(key: string): UploadSnapshot | undefined {
  if (!key) return;
  if (pendingInMemory.has(key)) return pendingInMemory.get(key) ?? undefined;
  try {
    const pending = pendingAttachment.safeParse(JSON.parse(sessionStorage.getItem(key) ?? "null")).data;
    if (pending) {
      const snapshot = { pending, receiving: false };
      pendingInMemory.set(key, snapshot);
      return snapshot;
    }
  } catch {
    // No storage access: do not infer authorization or a server-side result.
  }
}
export function subscribeUpload(key: string, changed: () => void) {
  if (!key) return () => undefined;
  const listeners = uploadListeners.get(key) ?? new Set<() => void>();
  uploadListeners.set(key, listeners);
  listeners.add(changed);
  return () => {
    listeners.delete(changed);
    if (!listeners.size) uploadListeners.delete(key);
  };
}
function showUpload(key: string, snapshot: UploadSnapshot | null) {
  pendingInMemory.set(key, snapshot);
  for (const changed of uploadListeners.get(key) ?? []) changed();
}
export function blocksUpload(key: string) {
  const receipt = pendingUpload(key);
  return !!receipt && !receipt.pending.rejected;
}
export function beginUpload(key: string, pending: PendingAttachment) {
  if (!key || blocksUpload(key)) return false;
  try {
    // Before the POST, even a page reload must retain the sole original handle.
    sessionStorage.setItem(key, JSON.stringify(pending));
  } catch {
    return false;
  }
  showUpload(key, { pending, receiving: true });
  return true;
}
export function settleUpload(key: string, expected: PendingAttachment, outcome: "unknown" | "rejected" | "clear") {
  const current = pendingUpload(key);
  if (
    !current ||
    current.pending.handle !== expected.handle ||
    current.pending.expectedRevision !== expected.expectedRevision
  )
    return;
  const pending = outcome === "rejected" ? { ...expected, rejected: true as const } : expected;
  if (outcome === "unknown") {
    // The persisted marker already exists; the receipt can now be checked by the user.
    showUpload(key, { pending, receiving: false });
    return;
  }
  try {
    if (outcome === "clear") {
      sessionStorage.removeItem(key);
      pendingInMemory.delete(key);
      for (const changed of uploadListeners.get(key) ?? []) changed();
      return;
    }
    sessionStorage.setItem(key, JSON.stringify(pending));
  } catch {
    // The previous persisted pending marker is conservative on a full reload.
    // A proven outcome can still be observed by this tab, without replaying it.
  }
  showUpload(key, outcome === "clear" ? null : { pending, receiving: false });
}
