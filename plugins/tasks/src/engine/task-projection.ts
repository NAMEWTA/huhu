import {
  type TaskComment,
  type TaskDto,
  type TaskDependencyProjection,
  type TaskOrigin,
  type TaskReference,
  type TaskStatus,
  type TaskWritable,
} from "@huhu/contracts";
import { parseTaskBody, parseWikiLinks, versionOf, type Entity } from "@huhu/vault";
import { canonicalJson } from "@huhu/kernel";
import { inputHash } from "./input.js";
import { type TaskFolderSnapshot } from "./folders.js";
import { type DependencySnapshot } from "./task-dependencies.js";
import { TASK_ORDER_RECOVERY_PROBLEM, TASK_RECOVERY_PROBLEM } from "./task-recovery.js";
import type { TasksDeps } from "./service.js";

export type TaskData = {
  title: string;
  type: "human" | "agent";
  status: TaskStatus;
  completedAt: string | null;
  tags: string[];
  due: string | null;
  availableAt: string | null;
  folderId: string | null;
  order: number;
  origin: TaskOrigin;
  execution: TaskDto["execution"];
  mcpAuthorization?: TaskDto["mcpAuthorization"] | null;
  inputRevision: number;
  createdAt: string;
  updatedAt: string;
};

const refKey = (target: string) => target.replace(/#.*$/, "").trim();

export function historyDispatchBlocker(execution: NonNullable<TaskDto["execution"]>): string | undefined {
  const target = execution.target;
  if (target?.mode !== "resume") return;
  if (execution.provider !== "codex") return "当前 CLI 不支持受控历史派遣";
  if (!target.history || target.history.spaceId !== execution.spaceId) return "请重新选择原生历史会话";
  if (execution.model || execution.effort || execution.fast)
    return "原生历史使用受控 Codex 配置，请重新选择原生历史会话";
}

export function taskInputHash(body: string, execution: TaskDto["execution"]): string {
  // 显式 new 与旧文件的缺省 new 等价，保留现有派发输入身份。
  if (execution?.target?.mode === "new") {
    const { target: _target, ...config } = execution;
    return inputHash({ body, execution: config });
  }
  return inputHash({ body, execution });
}

/** 任务文件 → DTO：区段解析、引用解析、不可派发原因都是派生值，不写回文件。 */
export function toDto(
  e: Entity,
  pathKind: TasksDeps["pathKind"],
  tree: TaskFolderSnapshot,
  graph: DependencySnapshot,
  r = parseTaskBody(e.body),
): TaskDto {
  const d = e.data as unknown as TaskData;
  const body = r.task ?? "";
  const problems = r.problems;
  const comments: TaskComment[] = r.comments.map(({ range: _range, ...c }) => c);
  const references: TaskReference[] = [];
  const seen = new Set<string>();
  const add = (markdown: string, from: string) => {
    for (const l of parseWikiLinks(markdown)) {
      const path = refKey(l.target);
      if (!path || seen.has(`${from}|${path}`)) continue;
      seen.add(`${from}|${path}`);
      const folderLike = path.endsWith("/");
      const k = pathKind(folderLike ? path.slice(0, -1) : path);
      references.push({
        path,
        kind: folderLike ? "folder" : (k ?? "file"),
        exists: k !== null && (folderLike ? k === "folder" : true),
        from,
      });
    }
  };
  add(body, "task");
  for (const c of comments) add(c.body, c.id);
  const folderId = d.folderId ?? null;
  const folder = folderId === null ? undefined : tree.paths.get(folderId);
  const folderProblem = folderId !== null && !folder ? `任务的分类不存在（${folderId}）` : null;
  const projected =
    graph.board.byId.get(e.id) ??
    ({
      dependentIds: [],
      readiness: "broken",
      waitingReasons: [],
      dependencyProblems: ["任务已离开当前依赖图"],
      effectiveDue: null,
      effectiveDueSourceId: null,
      unlocksCount: 0,
      chainProgress: null,
      nextGroup: null,
    } satisfies TaskDependencyProjection);
  const dispatchBlockers: string[] = [];
  const recoveryProblem = graph.recovery.orderRecoveryIds.has(e.id)
    ? TASK_ORDER_RECOVERY_PROBLEM
    : graph.recovery.all || graph.recovery.ids.has(e.id)
      ? TASK_RECOVERY_PROBLEM
      : null;
  if (recoveryProblem) dispatchBlockers.push(recoveryProblem);
  if (folderProblem) dispatchBlockers.push(folderProblem);
  if (d.status === "open" && projected.readiness !== "ready")
    dispatchBlockers.push(...projected.dependencyProblems, ...projected.waitingReasons);
  if (r.problems.length > 0) dispatchBlockers.push("任务文件的结构有问题，见“文件问题”");
  if (d.type === "agent") {
    if (!d.execution) dispatchBlockers.push("缺少执行配置");
    else {
      if (!d.execution.spaceId) dispatchBlockers.push("没有选择工作目录（Space）");
      if (d.execution.target?.mode !== "existing" && !d.execution.provider) dispatchBlockers.push("没有选择 CLI");
      const historyIssue = historyDispatchBlocker(d.execution);
      if (historyIssue) dispatchBlockers.push(historyIssue);
    }
    if (!body.trim()) dispatchBlockers.push("任务内容为空");
    for (const ref of references.filter((x) => /(^|\/)\.\.(\/|$)/.test(x.path) || x.path.startsWith("/")))
      dispatchBlockers.push(`引用越界：${ref.path}`);
  }
  const editable = {
    title: d.title,
    body,
    type: d.type,
    tags: d.tags ?? [],
    due: d.due ?? null,
    ...(d.availableAt && { availableAt: d.availableAt }),
    prerequisiteIds: graph.board.index.before.get(e.id) ?? [],
    folderId,
    order: d.order ?? 0,
    execution: d.execution ?? null,
  } satisfies TaskWritable;
  return {
    ...editable,
    ...projected,
    graphVersion: graph.graphVersion,
    ...(recoveryProblem && { recoveryProblem }),
    ...(d.mcpAuthorization && { mcpAuthorization: d.mcpAuthorization }),
    availableAt: d.availableAt ?? null,
    folderPath: folder ? [...folder.path] : [],
    folderProblem,
    id: e.id,
    path: e.path,
    version: e.version,
    status: d.status,
    completedAt: d.completedAt ?? null,
    origin: d.origin,
    inputRevision: d.inputRevision,
    inputHash: taskInputHash(body, editable.execution),
    editHash: versionOf(Buffer.from(canonicalJson(editable))),
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    readOnly: e.readOnly,
    comments,
    references,
    problems,
    dispatchBlockers,
  };
}
