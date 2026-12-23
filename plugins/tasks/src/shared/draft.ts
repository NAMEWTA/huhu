import type { TaskDto, TaskExecution, TaskStatus, TaskType } from "@huhu/contracts";
import { normalizeTags } from "@huhu/contracts";

/** 编辑对话框里的表单状态（字符串/可空字段，和界面控件一一对应）。 */
export interface TaskDraft {
  title: string;
  /** `<task>` 区段的内容（Markdown，含 `[[双链]]`）。 */
  body: string;
  type: TaskType;
  tags: string[];
  due: string | null;
  availableAt: string | null;
  folderId: string | null;
  spaceId: string | null;
  provider: string | null;
  model: string | null;
  effort: string | null;
  fast: boolean;
  profile?: TaskExecution["profile"];
  target: NonNullable<TaskExecution["target"]> | null;
}

export const emptyDraft = (over: Partial<TaskDraft> = {}): TaskDraft => ({
  title: "",
  body: "",
  type: "human",
  tags: [],
  due: null,
  availableAt: null,
  folderId: null,
  spaceId: null,
  provider: null,
  model: null,
  effort: null,
  fast: false,
  target: null,
  ...over,
});

export function draftFromTask(t: TaskDto): TaskDraft {
  return {
    title: t.title,
    body: t.body,
    type: t.type,
    tags: t.tags,
    due: t.due,
    availableAt: t.availableAt ?? null,
    folderId: t.folderId,
    spaceId: t.execution?.spaceId ?? null,
    provider: t.execution?.provider ?? null,
    model: t.execution?.model ?? null,
    effort: t.execution?.effort ?? null,
    fast: t.execution?.fast ?? false,
    ...(t.execution?.profile && { profile: t.execution.profile }),
    target: t.execution?.target ?? null,
  };
}

export type DraftProblem = "title" | "space" | "provider" | "target";

/** 保存前校验；返回有问题的字段（空数组 = 可以保存）。 */
export function validateDraft(d: TaskDraft): DraftProblem[] {
  const p: DraftProblem[] = [];
  if (!d.title.trim()) p.push("title");
  if (d.type === "agent") {
    if (!d.spaceId) p.push("space");
    if (d.target?.mode !== "existing" && !d.provider) p.push("provider");
    if (d.target?.mode === "resume" && (!d.target.history || d.target.history.spaceId !== d.spaceId)) p.push("target");
  }
  return p;
}

/** 表单 → tasks.create / tasks.update 的可写字段。调用前先 validateDraft。type=human 时保留执行配置，方便切回 agent。 */
export function draftToWritable(d: TaskDraft) {
  const hasExecution = d.type === "agent" || d.spaceId !== null || d.provider !== null || d.target !== null;
  return {
    title: d.title.trim(),
    type: d.type,
    body: d.body,
    tags: normalizeTags(d.tags),
    due: d.due,
    availableAt: d.availableAt,
    folderId: d.folderId,
    execution: hasExecution
      ? {
          spaceId: d.spaceId,
          provider: d.provider,
          model: d.model,
          effort: d.effort,
          fast: d.fast,
          ...(d.profile && { profile: d.profile }),
          ...(d.target && { target: d.target }),
        }
      : null,
  };
}

/** 完成状态的显示顺序。 */
export const STATUS_ORDER: readonly TaskStatus[] = ["open", "completed"];
