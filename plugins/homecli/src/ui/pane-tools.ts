import type { Worktree } from "../engine/project-worktrees.js";
import type { Space } from "../shared/space.js";
import { leaves, type SpaceLayout } from "../shared/workspace-layout.js";
import { worktreeForDirectory } from "./WorkspaceWorktrees.js";
import type { SpaceFocus } from "./space-navigation.js";

export type PaneContext = { leaf: string; sessionId: string | null; cwd?: string | undefined; generation?: string | undefined };

export function paneToolKey(vault: string, space: Space, context: PaneContext | undefined, checkoutRoot: string | undefined) {
  return JSON.stringify([vault, space.machineId, space.id, space.revision, context?.leaf ?? null, context?.sessionId ?? null, context?.generation ?? null, checkoutRoot ?? space.root]);
}

export function paneCheckout(root: string, cwd: string | undefined, worktrees: readonly Worktree[] | undefined, explicit?: Worktree) {
  const tree = explicit ? (worktrees?.find((entry) => entry.root === explicit.root) ?? (worktrees ? { ...explicit, availability: "missing" as const } : explicit)) : worktreeForDirectory(worktrees ?? [], cwd ?? root);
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
  return tab && leaves(tab.pane).some(({ id, sessionId }) => id === saved.leaf && !sessionId) ? { tab: saved.tab, leaf: saved.leaf } : undefined;
}
