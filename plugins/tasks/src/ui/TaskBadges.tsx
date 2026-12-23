import { ContentButton } from "@huhu/ui/controls";
import { normalizeTags, type TaskDto, type TaskFolderTree } from "@huhu/contracts";
import { taskColorStyle } from "./FolderGlyph.js";
import { t } from "./i18n.js";

type Folder = TaskFolderTree["folders"][number];
export type FoldersById = ReadonlyMap<string, Folder>;

export interface TaskFolderBadges {
  foldersById: FoldersById;
  labels: ReadonlyMap<string, string>;
  onOpenFolder(id: string | null): void;
}

/** 同屏同名的分类逐段加上祖先，直到路径后缀能区分各个 ID。 */
export function folderBadgeLabels(tasks: Iterable<Pick<TaskDto, "folderId">>, foldersById: FoldersById) {
  const labels = new Map<string, string>();
  const matched = new Map<string, Folder[]>();
  for (const { folderId } of tasks) {
    if (folderId === null || labels.has(folderId)) continue;
    const folder = foldersById.get(folderId);
    if (!folder) continue;
    labels.set(folderId, folder.name);
    const sameName = matched.get(folder.name) ?? [];
    sameName.push(folder);
    matched.set(folder.name, sameName);
  }
  for (const peers of matched.values()) {
    if (peers.length < 2) continue;
    const counts = new Map<string, number>();
    const suffixes = peers.map(({ id, path }) => {
      const names: string[] = [];
      let suffix = "";
      for (const name of [...path].reverse()) {
        suffix = suffix ? `${name} / ${suffix}` : name;
        names.push(suffix);
        counts.set(suffix, (counts.get(suffix) ?? 0) + 1);
      }
      return { id, names };
    });
    for (const { id, names } of suffixes) {
      const label = names.find((name) => counts.get(name) === 1) ?? names.at(-1);
      if (label) labels.set(id, label);
    }
  }
  return labels;
}

export function taskFolderBadgeProps(task: Pick<TaskDto, "folderId">, badges: TaskFolderBadges) {
  const folder = task.folderId === null ? undefined : badges.foldersById.get(task.folderId);
  return { folder, label: folder && (badges.labels.get(folder.id) ?? folder.name), onOpenFolder: badges.onOpenFolder };
}

export function TaskFolderBadge({
  task,
  folder,
  label,
  onOpenFolder,
  compact = false,
}: { task: Pick<TaskDto, "folderId" | "folderPath" | "folderProblem">; compact?: boolean } & ReturnType<
  typeof taskFolderBadgeProps
>) {
  const id = task.folderId;
  const dot = <span className="tasks-chip-dot" style={taskColorStyle(folder?.colorSlot ?? null)} aria-hidden />;
  if (id !== null && !folder) {
    return (
      <span className="tasks-chip" title={task.folderProblem ?? (task.folderPath.join(" / ") || undefined)}>
        {dot}
        <span>{task.folderProblem ? t.folderMissing : (task.folderPath.at(-1) ?? t.folderMissing)}</span>
      </span>
    );
  }
  const path = folder?.path.join(" / ") ?? t.folderRoot;
  return (
    <ContentButton
      variant={compact ? "compact-chip" : "chip"}
      data-testid="task-path"
      data-color-slot={folder?.colorSlot ?? undefined}
      title={path}
      aria-label={`定位分类 ${path}`}
      onClick={() => onOpenFolder(id)}
    >
      {dot}
      <span>{label ?? "未分类"}</span>
    </ContentButton>
  );
}

export function TaskTagBadges({ tags }: { tags: readonly string[] }) {
  return normalizeTags(tags).map((name) => {
    let hash = 0;
    for (const char of name) hash = (Math.imul(31, hash) + char.codePointAt(0)!) >>> 0;
    const slot = hash % 8;
    return (
      <span
        className="tasks-chip"
        key={name}
        data-testid="task-tag-badge"
        data-color-slot={slot}
        style={taskColorStyle(slot)}
      >
        <span className="tasks-chip-dot" aria-hidden />
        <span>#{name}</span>
      </span>
    );
  });
}
