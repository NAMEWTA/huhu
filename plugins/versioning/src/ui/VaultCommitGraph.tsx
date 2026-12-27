import {
  CommitGraph,
  type CommitGraphSelection,
  type CommitGraphWorktree,
  type LoadGitHistory,
} from "@huhu/ui/commit-graph-view";
import { host, useEngine } from "@huhu/workbench";
import { useCallback } from "react";

interface Props {
  root: string;
  source: string;
  returnLabel: string;
  selection: CommitGraphSelection | undefined;
  worktree?: CommitGraphWorktree | undefined;
  linkedCommit?: string | undefined;
  onSelectionChange(selection: CommitGraphSelection): void;
  onOpenSync?: () => void;
  onClose(): void;
}

export function VaultCommitGraph({ linkedCommit, selection, ...props }: Props) {
  const engine = useEngine();
  const load = useCallback<LoadGitHistory>(
    (request, signal) => engine.call("git.history", { request }, { signal }),
    [engine],
  );
  const scopeKey = JSON.stringify([engine.vaultId, engine.connectionGeneration]);
  // Web 深链首次打开时还没有图谱回传的选择。按 CommitGraph 的无设备上下文创建初始选择。
  const scope = JSON.stringify([scopeKey, props.root, props.source, null, null]);
  const saved = selection?.scope === scope ? selection : undefined;
  const current =
    linkedCommit && linkedCommit !== saved?.commit
      ? {
          scope,
          ref: saved?.ref ?? "*",
          query: saved?.query ?? "",
          limit: saved?.limit ?? 1000,
          commit: linkedCommit,
          expanded: true,
        }
      : saved;
  return (
    <section className="version-commit-graph-surface version-diff-surface" aria-label="提交图谱与差异">
      <CommitGraph {...props} scopeKey={scopeKey} selection={current} load={load} writeClipboard={host()?.copyText} />
    </section>
  );
}
