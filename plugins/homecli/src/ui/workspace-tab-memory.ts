import { useLayoutEffect, useRef, useState } from "react";
import type { Space } from "../shared/space.js";
import { leaves, type SpaceLayout, type WorkspaceView } from "../shared/workspace-layout.js";

type SpaceOwner = Pick<Space, "id" | "machineId" | "revision">;
type ViewSelection = { tab: string; leaf: string; zoom: string | null };
type Memory = {
  ownerKey: string;
  visited: ReadonlySet<string>;
  selection?: ViewSelection | null;
};
type FocusMemory = { ownerKey: string; byTab: Map<string, ViewSelection> };
type Confirmation = { ownerKey: string; version: number; connectionGeneration: number };
const emptyTabs: SpaceLayout["tabs"] = [];
const emptyVisits: ReadonlySet<string> = new Set();

function identity(vaultId: string, space: SpaceOwner) {
  const ownerKey = JSON.stringify([vaultId, space.machineId, space.id]);
  return { ownerKey, key: JSON.stringify([ownerKey, space.revision]) };
}

function sameSelection(a?: ViewSelection | null, b?: ViewSelection | null): boolean {
  return a === b || (!!a && !!b && a.tab === b.tab && a.leaf === b.leaf && a.zoom === b.zoom);
}

/** Only a confirmed layout can invalidate a remembered tab or leaf. Keep
 * a surviving tab's focus, and choose its original first leaf if the stored
 * leaf has actually disappeared. The owner never calls focus() or controls
 * a terminal; the caller keeps the real placement/focus acknowledgement. */
function normalize(selection: ViewSelection, tabs: SpaceLayout["tabs"]): ViewSelection | null {
  const tab = tabs.find(({ id }) => id === selection.tab);
  if (!tab) return null;
  const panes = leaves(tab.pane);
  const leaf = panes.find(({ id }) => id === selection.leaf) ?? panes[0];
  if (!leaf) return null;
  const zoom = selection.zoom && panes.some(({ id }) => id === selection.zoom) ? selection.zoom : null;
  if (leaf.id === selection.leaf && zoom === selection.zoom) return selection;
  return { tab: tab.id, leaf: leaf.id, zoom };
}

export function useWorkspaceTabMemory({
  vaultId,
  connectionGeneration,
  space,
  view,
  confirmed,
  active,
  suspended,
  savedFocus,
}: {
  vaultId: string;
  connectionGeneration: number;
  space: SpaceOwner | null | undefined;
  view: WorkspaceView | undefined;
  confirmed: boolean;
  active: boolean;
  suspended: boolean;
  savedFocus: Omit<ViewSelection, "zoom"> | undefined;
}) {
  const [memory, setMemory] = useState<ReadonlyMap<string, Memory>>(() => new Map());
  // As before, a genuine pane-focus callback records its tab focus synchronously,
  // separate from the selected-tab render. Each map key now includes the Vault,
  // machine, Space and configuration revision, not the bare tab id.
  const focusByScope = useRef(new Map<string, FocusMemory>());
  const lastConfirmed = useRef(new Map<string, Confirmation>());
  const scope = space ? identity(vaultId, space) : undefined;
  const key = scope?.key;
  const ownerKey = scope?.ownerKey;
  const current = key ? memory.get(key) : undefined;
  const inSpace = space ? (current?.selection ?? (savedFocus ? { ...savedFocus, zoom: null } : null)) : null;
  const tabOrder = view?.layout.tabs ?? emptyTabs;
  const tab = suspended
    ? undefined
    : (tabOrder.find(({ id }) => id === inSpace?.tab) ??
      tabOrder.find(({ pane }) => leaves(pane).some(({ sessionId }) => sessionId !== null)) ??
      tabOrder[0]);
  const focusFor = (id: string) => (key ? focusByScope.current.get(key)?.byTab.get(id) : undefined);
  const openLeaves = tab ? leaves(tab.pane) : [];
  const remembered = tab?.id === inSpace?.tab ? inSpace : tab && focusFor(tab.id);
  const currentLeaf = openLeaves.find(({ id }) => id === remembered?.leaf) ?? openLeaves[0];
  const visited = current?.visited ?? emptyVisits;
  const cached = tabOrder.filter(({ id }) => id !== tab?.id && visited.has(id)).flatMap(({ pane }) => leaves(pane));

  function rememberSelection(space: SpaceOwner, selection: ViewSelection | null) {
    const scope = identity(vaultId, space);
    setMemory((previous) => {
      const current = previous.get(scope.key);
      if (current && sameSelection(current.selection, selection)) return previous;
      return new Map(previous).set(scope.key, {
        ownerKey: scope.ownerKey,
        visited: current?.visited ?? emptyVisits,
        selection,
      });
    });
  }
  function rememberTabFocus(space: SpaceOwner, selection: ViewSelection) {
    const scope = identity(vaultId, space);
    let focus = focusByScope.current.get(scope.key);
    if (!focus) {
      focus = { ownerKey: scope.ownerKey, byTab: new Map() };
      focusByScope.current.set(scope.key, focus);
    }
    focus.byTab.set(selection.tab, selection);
    rememberSelection(space, selection);
  }

  const version = view?.version;
  const activeTab = active ? tab?.id : undefined;
  useLayoutEffect(() => {
    if (!key || !ownerKey) return;
    const before = lastConfirmed.current.get(key);
    // A pending/failed query, a hidden module or an in-flight layout mutation
    // must not prune a still-live view. A new, settled version (or the first
    // confirmed view of a replacement connection) is the only close proof.
    const prune =
      active &&
      confirmed &&
      version !== undefined &&
      (!before || before.connectionGeneration !== connectionGeneration || version > before.version);
    if (prune) {
      lastConfirmed.current.set(key, { ownerKey, version, connectionGeneration });
      for (const [other, marker] of lastConfirmed.current)
        if (other !== key && marker.ownerKey === ownerKey) lastConfirmed.current.delete(other);
      for (const [other, focus] of focusByScope.current) {
        if (focus.ownerKey !== ownerKey) continue;
        if (other !== key) {
          focusByScope.current.delete(other);
          continue;
        }
        for (const [id, selection] of focus.byTab) {
          const latest = normalize(selection, tabOrder);
          if (!latest) focus.byTab.delete(id);
          else if (latest !== selection) focus.byTab.set(id, latest);
        }
      }
    }
    if (!prune && !activeTab) return;
    const present = new Set(tabOrder.map(({ id }) => id));
    setMemory((previous) => {
      const current = previous.get(key);
      const visited = new Set(current?.visited ?? emptyVisits);
      if (prune) for (const id of visited) if (!present.has(id)) visited.delete(id);
      if (activeTab && present.has(activeTab)) visited.add(activeTab);
      const previousSelection = current?.selection;
      const selection = prune && previousSelection ? normalize(previousSelection, tabOrder) : previousSelection;
      const sameVisits = (current?.visited.size ?? 0) === visited.size && [...visited].every((id) => current?.visited.has(id));
      const sameCurrent = sameVisits && sameSelection(previousSelection, selection);
      const oldScopes = prune
        ? [...previous].filter(([other, item]) => other !== key && item.ownerKey === ownerKey).map(([other]) => other)
        : [];
      if (sameCurrent && oldScopes.length === 0) return previous;
      const next = new Map(previous);
      for (const oldScope of oldScopes) next.delete(oldScope);
      if (!sameCurrent)
        next.set(key, { ownerKey, visited, ...(selection !== undefined && { selection }) });
      return next;
    });
  }, [key, ownerKey, confirmed, active, version, activeTab, tabOrder, connectionGeneration]);

  return {
    tabOrder,
    tab,
    remembered,
    currentLeaf,
    openLeaves,
    cached,
    focusFor,
    rememberSelection,
    rememberTabFocus,
  };
}
