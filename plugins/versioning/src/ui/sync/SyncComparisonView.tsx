import { ChangeFileTree } from "@huhu/ui/file-tree";
import { GitFileComparison } from "@huhu/ui/commit-graph-view";
import type { GitFileVersionsResponse } from "@huhu/contracts/git-history";
import type { SyncPreview } from "../../engine/sync.js";
import { Button, Segmented } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { t } from "../i18n.js";
import { VersioningLoading } from "../VersioningLoading.js";
import type { Group } from "./sync-view.js";
export function SyncComparisonView({
  preview,
  group,
  selectedPath,
  conflictCount,
  onGroup,
  onPath,
  onResolve,
}: {
  preview: SyncPreview;
  group: Group;
  selectedPath: string | undefined;
  conflictCount: number;
  onGroup(group: Group): void;
  onPath(path: string): void;
  onResolve(): void;
}) {
  const pushLabel =
    preview.confirmation?.mode === "pull"
      ? "本地更改（不推送）"
      : preview.confirmation?.outgoing.commits.length
        ? "工作区待提交"
        : t.sync.willPush;
  const pullLabel = preview.confirmation?.mode === "push" ? "远端更改（不合入）" : t.sync.willPull;
  const skipped = preview.skipped.map(({ path, reason }) => ({ id: path, path, detail: reason }));
  const entries =
    group === "skip" ? skipped : group === "conflict" ? [] : preview[group].map((path) => ({ id: path, path }));
  const selected = entries.find(({ id }) => id === selectedPath) ?? entries[0];
  const skipReason = group === "skip" && skipped.find(({ id }) => id === selected?.id)?.detail;
  const read = useCapability<GitFileVersionsResponse>(
    "sync.preview.file",
    { comparison: preview.comparison, direction: group, path: selected?.path },
    { enabled: !!selected && (group === "push" || group === "pull") },
  );
  return (
    <section
      className="hu-sync-comparison version-diff-surface"
      data-testid="sync-preview-result"
      aria-label="资料库同步对比"
    >
      <p>
        {t.sync.ahead} {preview.ahead} · {t.sync.behind} {preview.behind}
      </p>
      {!preview.confirmation && preview.ahead > 0 ? (
        <p>待推送列表只显示工作区更改。另有 {preview.ahead} 个本地提交，选择按范围提交并推送或同步可核对提交和路径。</p>
      ) : null}
      <Segmented<Group>
        label="同步预览范围"
        value={group}
        onChange={onGroup}
        options={[
          {
            value: "push",
            label: `${pushLabel} · ${preview.push.length}`,
          },
          {
            value: "pull",
            label: `${pullLabel} · ${preview.pull.length}`,
          },
          { value: "skip", label: `${t.sync.skipped} · ${preview.skipped.length}` },
          { value: "conflict", label: `冲突 · ${conflictCount}` },
        ]}
      />
      {group === "conflict" ? (
        conflictCount > 0 ? (
          <Button onClick={onResolve}>{t.sync.resolveNow}</Button>
        ) : (
          <p>当前没有冲突。</p>
        )
      ) : (
        <ChangeFileTree
          title={group === "push" ? pushLabel : group === "pull" ? pullLabel : t.sync.skipped}
          compactView
          files={entries}
          selected={selected?.id}
          onSelect={onPath}
          itemTestId={group === "skip" ? "preview-skipped" : `preview-${group}`}
          empty={t.sync.nothing}
        />
      )}
      {skipReason ? <p>{skipReason}</p> : null}
      {(group === "push" || group === "pull") && selected ? (
        read.isError ? (
          <p role="alert">
            {read.error.message}
            <Button onClick={() => void read.refetch()}>重试读取</Button>
          </p>
        ) : read.data ? (
          <GitFileComparison
            path={selected.path}
            before={read.data.before}
            after={read.data.after}
            labels={group === "push" ? ["本地 HEAD", "待同步文件"] : [t.conflicts.base, "远端"]}
          />
        ) : (
          <VersioningLoading label="正在读取文件版本" />
        )
      ) : null}
    </section>
  );
}
