import type { ModuleEntryIntent } from "../contributions.js";
import { captureTransientIntentSource } from "../state/open-request.js";

type Owner = { vaultId: string; connectionGeneration: number };
const pending = new WeakMap<Owner, () => boolean>();

/** This locator cannot start an import, export or file chooser. It is published
 * only after the shell's leave guard admits the Versioning → Settings change. */
export function createPackageTransferEntry(owner: Owner, active: () => boolean): ModuleEntryIntent {
  const { vaultId, connectionGeneration } = owner;
  const source = captureTransientIntentSource(owner, "versioning");
  const valid = () =>
    owner.vaultId === vaultId && owner.connectionGeneration === connectionGeneration && source.canDeliver();
  let delivered = false;
  const isCurrent = () => !delivered && active() && valid();
  return {
    isCurrent,
    beforeEnter() {
      if (!isCurrent()) return;
      delivered = true;
      pending.set(owner, valid);
    },
  };
}

export function takePackageTransferEntry(owner: Owner) {
  const valid = pending.get(owner);
  pending.delete(owner);
  return valid?.() ?? false;
}
