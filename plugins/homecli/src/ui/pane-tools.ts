import type { Worktree } from "../engine/project-worktrees.js";
import type { Space } from "../shared/space.js";
import { leaves, removePane, type PaneLeaf, type Pane, type SpaceLayout } from "../shared/workspace-layout.js";
import { worktreeForDirectory } from "./WorkspaceWorktrees.js";
import type { SpaceFocus } from "./space-navigation.js";

export type PaneContext = {
  leaf: string;
  sessionId: string | null;
  cwd?: string | undefined;
  generation?: string | undefined;
};

export function workspaceTabLabel(pane: Pane, sessionLabel: (id: string) => string, focused?: string | null) {
  const sessions = leaves(pane).flatMap(({ sessionId }) => (sessionId ? [sessionId] : []));
  const first = sessions[0];
  if (!first) return "终端";
  const title = sessionLabel(focused && sessions.includes(focused) ? focused : first);
  return sessions.length > 1 ? `${title} · ${sessions.length} 栏` : title;
}

export function paneToolKey(
  vault: string,
  space: Space,
  context: PaneContext | undefined,
  checkoutRoot: string | undefined,
) {
  return JSON.stringify([
    vault,
    space.machineId,
    space.id,
    space.revision,
    context?.leaf ?? null,
    context?.sessionId ?? null,
    context?.generation ?? null,
    checkoutRoot ?? space.root,
  ]);
}

export function paneCheckout(
  root: string,
  cwd: string | undefined,
  worktrees: readonly Worktree[] | undefined,
  explicit?: Worktree,
) {
  const tree = explicit
    ? (worktrees?.find((entry) => entry.root === explicit.root) ??
      (worktrees ? { ...explicit, availability: "missing" as const } : explicit))
    : worktreeForDirectory(worktrees ?? [], cwd ?? root);
  const withinRoot = cwd ? Boolean(worktreeForDirectory([{ root }], cwd)) : true;
  return {
    tree,
    checkoutRoot: tree && tree.root !== root ? tree.root : undefined,
    unavailable: tree?.availability === "missing" || (!tree && (!withinRoot || Boolean(cwd && worktrees?.length))),
  };
}

export function locatePane(layout: SpaceLayout, sessionId: string) {
  const matches = layout.tabs.flatMap(({ id: tab, pane }) =>
    leaves(pane)
      .filter((leaf) => leaf.sessionId === sessionId)
      .map((leaf) => ({ tab, leaf: leaf.id })),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function resolveSavedFocus(layout: SpaceLayout, saved: SpaceFocus | undefined) {
  if (!saved) return undefined;
  if (saved.sessionId) return locatePane(layout, saved.sessionId);
  const tab = layout.tabs.find(({ id }) => id === saved.tab);
  return tab && leaves(tab.pane).some(({ id, sessionId }) => id === saved.leaf && !sessionId)
    ? { tab: saved.tab, leaf: saved.leaf }
    : undefined;
}

export function detachPane(layout: SpaceLayout, source: string, leaf: PaneLeaf, id: string): SpaceLayout | null {
  const tab = layout.tabs.find((tab) => tab.id === source);
  if (!tab || tab.pane.kind !== "split" || layout.tabs.length >= 64) return null;
  const match = leaves(tab.pane).find((item) => item.id === leaf.id && item.sessionId === leaf.sessionId);
  if (!match) return null;
  const pane = removePane(tab.pane, leaf.id);
  if (!pane) return null;
  return { tabs: [...layout.tabs.map((item) => (item === tab ? { ...item, pane } : item)), { id, pane: match }] };
}
