import type { VersionLocation } from "../versioning-location.js";
import type { useEngine } from "@huhu/workbench";
import type { PushHeadPreview, SyncPreview } from "../../engine/sync.js";

export type Group = "push" | "pull" | "skip" | "conflict";
type SyncSelection = { group: Group; paths: Partial<Record<Group, string>> };
type SyncOperation = "preview" | "pull" | "push" | "sync" | "push-head-preview" | "push-head";
type SyncView = SyncSelection &
  Pick<VersionLocation, "graph"> & {
    preview: SyncPreview | null;
    headPreview: PushHeadPreview | null;
    headUnknown: boolean;
    operation: SyncOperation | null;
    msg: { tone: "ok" | "error"; text: string } | null;
  };
function createSyncView() {
  let snapshot: SyncView = {
    group: "push",
    paths: {},
    preview: null,
    headPreview: null,
    headUnknown: false,
    operation: null,
    msg: null,
  };
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    update(patch: Partial<SyncView>) {
      snapshot = { ...snapshot, ...patch };
      for (const listener of listeners) listener();
    },
  };
}

// A workbench page may unmount while the same Vault connection and its write are still active.
const syncViews = new WeakMap<ReturnType<typeof useEngine>, Map<string, ReturnType<typeof createSyncView>>>();

export function syncView(engine: ReturnType<typeof useEngine>, scope: string) {
  const views = syncViews.get(engine) ?? new Map<string, ReturnType<typeof createSyncView>>();
  syncViews.set(engine, views);
  const view = views.get(scope) ?? createSyncView();
  views.set(scope, view);
  return view;
}
