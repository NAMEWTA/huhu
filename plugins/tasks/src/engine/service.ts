import { randomUUID } from "node:crypto";
import {
  errors,
  HuhuError,
  isHuhuError,
  matchesTags,
  normalizeTags,
  taskReadinessBlocker,
  TaskExecutionSchema,
  TaskWritableSchema,
  type EventPayload,
  type RuleTemplateTask,
  type EventType,
  type TaskComment,
  type TaskDto,
  type TaskDependencyProjection,
  type TaskFolderTree,
  type TaskMcpTool,
  type TaskOrigin,
  type TaskPatch,
  type TaskReachableDependent,
  type TaskReference,
  type TaskStatus,
  type TaskWritable,
} from "@huhu/contracts";
import {
  appendComment,
  buildTaskBody,
  parseTaskBody,
  parseWikiLinks,
  replaceTaskSection,
  versionOf,
  type Entity,
  type NewComment,
  type SemanticRepository,
  type SystemDeletion,
  type DeletionOptions,
  type TaskRegions,
  type VaultFiles,
} from "@huhu/vault";
import { inCategory, type TaskCategory } from "../shared/categories.js";
import { canonicalJson } from "@huhu/kernel";
import { inputHash } from "./input.js";
import { matchesQuery } from "../shared/search.js";
import { compareTaskOrder } from "../shared/folders.js";
import { compareNextTasks, reachableDependents } from "../shared/task-board.js";
import { TaskFolders, type TaskFolderSnapshot } from "./folders.js";
import {
  TaskDependencies,
  problemReferencesTask,
  type DependencyEdit,
  type DependencySnapshot,
} from "./task-dependencies.js";
import { WriteQueue } from "../shared/write-queue.js";
import { TaskBatch, taskStamp as iso } from "./task-batch.js";
import { TaskRecovery, TASK_ORDER_RECOVERY_PROBLEM, TASK_RECOVERY_PROBLEM } from "./task-recovery.js";
import { retiredTemplatePath, TaskDeletion } from "./task-deletion.js";

export interface TasksDeps {
  repo: SemanticRepository;
  deletion: SystemDeletion;
  files: VaultFiles;
  publish<T extends EventType>(type: T, payload: EventPayload<T>): void;
  zone(): string;
  now(): Date;
  /** Vault 内相对路径是文件、文件夹还是不存在；越界或不合法返回 null。 */
  pathKind(rel: string): "file" | "folder" | null;
  hasDispatchOccupancy?(task: TaskDto): boolean;
}

type TaskData = {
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

function executionWithDefault(type: TaskDto["type"], execution: TaskDto["execution"]): TaskDto["execution"] {
  if (type === "human" && execution?.spaceId?.startsWith("space-task")) return null;
  if (type === "human" || execution?.target) return execution;
  return { ...(execution ?? TaskExecutionSchema.parse({})), target: { mode: "new" } };
}

export function agentDispatchBlocker(task: TaskDto): string | undefined {
  if (task.status !== "open") return "任务已完成";
  if (task.readOnly) return "任务或 Vault 只读";
  if (task.type !== "agent") return "此任务无法开始新的 Agent 执行";
  if (task.recoveryProblem) return task.recoveryProblem;
  if (task.folderProblem) return task.folderProblem;
  const readinessIssue = taskReadinessBlocker(task);
  if (readinessIssue) return readinessIssue;
  if (task.problems.length) return "任务文件有结构问题";
  if (!task.body.trim()) return "任务内容为空";
  if (!task.execution?.spaceId) return "没有选择工作目录（Space）";
  if (task.execution.target?.mode !== "existing" && !task.execution.provider) return "没有选择 CLI";
  const historyIssue = historyDispatchBlocker(task.execution);
  if (historyIssue) return historyIssue;
  const invalid = task.references.find(
    (ref) =>
      ref.from === "task" &&
      (ref.path.startsWith("/") ||
        ref.path.split("/").includes("..") ||
        /^[a-z]:/i.test(ref.path) ||
        ref.path.includes("\\")),
  );
  return invalid ? `引用越界：${invalid.path}` : undefined;
}

function historyDispatchBlocker(execution: NonNullable<TaskDto["execution"]>): string | undefined {
  const target = execution.target;
  if (target?.mode !== "resume") return;
  if (execution.provider !== "codex") return "当前 CLI 不支持受控历史派遣";
  if (!target.history || target.history.spaceId !== execution.spaceId) return "请重新选择原生历史会话";
  if (execution.model || execution.effort || execution.fast)
    return "原生历史使用受控 Codex 配置，请重新选择原生历史会话";
}

function taskInputHash(body: string, execution: TaskDto["execution"]): string {
  // 显式 new 与旧文件的缺省 new 等价，保留现有派发输入身份。
  if (execution?.target?.mode === "new") {
    const { target: _target, ...config } = execution;
    return inputHash({ body, execution: config });
  }
  return inputHash({ body, execution });
}

/** 任务文件 → DTO：区段解析、引用解析、不可派发原因都是派生值，不写回文件。 */
function toDto(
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

export interface ListQuery {
  category?: TaskCategory;
  status?: TaskStatus[];
  type?: "human" | "agent";
  tags?: string[];
  query?: string;
  folderId?: string | null | undefined;
  includeDescendants?: boolean | undefined;
}

/** 带区段级重试的条件写：读取最新版本 → 修改区段 → patch(expectedVersion)；版本冲突时重新读取并重新应用，最多 3 次（spec §3.3）。 */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt < 3 && isHuhuError(e) && e.code === "VERSION_CONFLICT") continue;
      throw e;
    }
  }
}

/** 任务业务规则。 */
export class TasksService {
  private readonly writes = new WriteQueue();

  readonly folders: TaskFolders;
  readonly dependencies: TaskDependencies;
  readonly batch: TaskBatch;
  readonly removal: TaskDeletion;

  constructor(private readonly d: TasksDeps) {
    this.folders = new TaskFolders(d.files, d.now, (id, op) =>
      d.publish("entity.changed", { kind: "task-folder", id, op }),
    );
    const recovery = new TaskRecovery(d.files, d.repo);
    this.dependencies = new TaskDependencies(d.files.root, d.repo, d.now, d.zone, recovery);
    this.batch = new TaskBatch(this, d);
    this.removal = new TaskDeletion(this, d, recovery);
  }

  withTaskWrite<T>(taskId: string, write: () => Promise<T>): Promise<T> {
    return this.writes.run(taskId, write);
  }

  async drainWrites(): Promise<void> {
    await this.dependencies.drainWrites();
    await this.folders.drainWrites();
    await this.writes.drain();
  }

  private withRetriedTaskWrite<T>(taskId: string, write: () => Promise<T>): Promise<T> {
    return this.withTaskWrite(taskId, () => withRetry(write));
  }

  project(
    e: Entity,
    tree = this.folders.snapshot(),
    graph = this.dependencies.snapshot(),
    parsed?: TaskRegions,
  ): TaskDto {
    return toDto(this.d.files.readOnly ? { ...e, readOnly: true } : e, this.d.pathKind, tree, graph, parsed);
  }

  folderTree(): TaskFolderTree {
    const tree = this.folders.snapshot();
    return tree.list(
      this.dependencies
        .listEntities()
        .filter(({ data }) => data["status"] === "open")
        .map(({ data }) => (data as unknown as TaskData).folderId ?? null),
    );
  }

  /** 列表、看板和自动化“选择任务”共用的筛选（标签是“全部匹配”）。 */
  list(q: ListQuery = {}, now = this.d.now()): TaskDto[] {
    // Recovery may project the old folder and order, but it keeps the same task body.
    const parsedBodies = new Map<string, TaskRegions>();
    const graph = this.dependencies.snapshot(now, parsedBodies);
    const category = q.category ?? "all";
    const rank: Record<TaskStatus, number> = { open: 0, completed: 1 };
    const tree = this.folders.snapshot();
    const { folderId } = q;
    if (folderId !== undefined) tree.assertFolder(folderId);
    const folderRank = new Map<string | null, number>([
      [null, 0],
      ...tree.ordered.map(({ id }, index): [string, number] => [id, index + 1]),
    ]);
    const tasks = this.dependencies
      .listEntities(graph)
      .map((entity) => this.project(entity, tree, graph, parsedBodies.get(entity.id)))
      .filter((t) => folderId === undefined || tree.includes(folderId, t.folderId, q.includeDescendants ?? false))
      .filter((t) => inCategory(t, category, graph.board.today))
      .filter((t) => !q.status || q.status.length === 0 || q.status.includes(t.status))
      .filter((t) => !q.type || t.type === q.type)
      .filter((t) => !q.tags || matchesTags(t.tags, normalizeTags(q.tags)))
      .filter((t) => !q.query || matchesQuery(t, q.query));
    if (category === "next") return tasks.sort((a, b) => compareNextTasks(a, b, folderRank));
    if (category === "completed")
      return tasks.sort((a, b) => Date.parse(b.completedAt!) - Date.parse(a.completedAt!) || a.id.localeCompare(b.id));
    if (folderId !== undefined)
      return tasks.sort(
        (a, b) =>
          (folderRank.get(a.folderId) ?? folderRank.size) - (folderRank.get(b.folderId) ?? folderRank.size) ||
          compareTaskOrder(a, b),
      );
    return tasks.sort(
      (a, b) =>
        rank[a.status] - rank[b.status] ||
        (a.due ?? "9999").localeCompare(b.due ?? "9999") ||
        a.title.localeCompare(b.title),
    );
  }

  read(id: string): TaskDto {
    return this.dependencies.readProjected(id, (entity, graph) => this.project(entity, undefined, graph));
  }

  /** 执行和授权不等待监听合批，实体与前置状态必须来自同一份核盘结果。 */
  readCurrent(id: string): TaskDto {
    const graph = this.dependencies.snapshotForWrite();
    if (graph.problems.some((p) => problemReferencesTask(p, id))) throw errors.notFound(`task ${id} 无法核实`);
    return this.readFrom(id, graph);
  }

  private readFrom(id: string, graph: DependencySnapshot): TaskDto {
    const entity = graph.entities.find((task) => task.id === id);
    if (!entity) throw errors.notFound(`task ${id} 不存在`);
    return this.project(entity, undefined, graph);
  }

  dependencyGraph() {
    const { graphVersion, board } = this.dependencies.snapshot();
    return { graphVersion, edges: board.index.edges };
  }

  reachable(id: string): { graphVersion: string; dependents: TaskReachableDependent[] } {
    const { graphVersion, board } = this.dependencies.snapshot();
    if (!board.index.byId.has(id)) throw errors.notFound(`task ${id} 不存在`);
    return { graphVersion, dependents: reachableDependents(board, id) };
  }

  editDependency(input: DependencyEdit, action: "add" | "remove", beforeCommit?: () => void) {
    return this.dependencies.withWrite(() =>
      this.withTaskWrite(input.afterId, async () => {
        this.d.files.assertWritable();
        const { beforeId, afterId, expectedGraphVersion } = input;
        const snapshot = this.dependencies.snapshotForWrite();
        this.dependencies.assertSnapshotVersion(snapshot, expectedGraphVersion);
        const after = snapshot.entities.find(({ id }) => id === afterId);
        if (!after) throw errors.notFound(`task ${afterId} 不存在`);
        const ids = snapshot.board.index.before.get(afterId) ?? [];
        if ((action === "add") === ids.includes(beforeId))
          return { graphVersion: snapshot.graphVersion, changed: false };
        if (action === "add") this.dependencies.assertEdge(snapshot, beforeId, afterId);
        const prerequisiteIds = action === "add" ? [...ids, beforeId].sort() : ids.filter((id) => id !== beforeId);
        await this.d.repo.patch(
          "task",
          afterId,
          { prerequisiteIds, updatedAt: iso(this.d.now()) },
          after.version,
          undefined,
          () => {
            beforeCommit?.();
            this.dependencies.assertVersion(expectedGraphVersion);
          },
        );
        this.d.publish("entity.changed", { kind: "task", id: afterId, op: "updated" });
        return { graphVersion: this.dependencies.snapshot().graphVersion, changed: true };
      }),
    );
  }

  /** 文件级问题列表（健康中心）：旧 schema、无效状态等由仓储按 kind 报告。 */
  create(input: TaskWritable, origin: TaskOrigin, reservedId?: string, beforeCommit?: () => void): Promise<TaskDto> {
    const write = () => this.createTask(input, origin, reservedId, beforeCommit);
    return this.dependencies.withWrite(() => (input.folderId === null ? write() : this.folders.withWrite(write)));
  }

  private async createTask(
    input: TaskWritable,
    origin: TaskOrigin,
    reservedId?: string,
    beforeCommit?: () => void,
  ): Promise<TaskDto> {
    const tree = this.folders.snapshot();
    tree.assertFolder(input.folderId);
    const check = input.prerequisiteIds.length ? this.dependencies.snapshotForWrite() : undefined;
    for (const id of input.prerequisiteIds) {
      if (id === reservedId) throw errors.invalidInput(`任务依赖不能成环（${id} → ${id}）`, { cycle: [id, id] });
      this.dependencies.assertPrerequisite(check!, id);
    }
    const time = this.d.now();
    const now = iso(time);
    const data = {
      title: input.title,
      type: input.type,
      status: "open" as const,
      completedAt: null,
      tags: input.tags,
      due: input.due,
      availableAt: input.availableAt ? new Date(input.availableAt).toISOString() : null,
      prerequisiteIds: [...new Set(input.prerequisiteIds)].sort(),
      folderId: input.folderId,
      order: input.order ?? Math.max(0, time.getTime()),
      origin,
      execution: executionWithDefault(input.type, input.execution),
      inputRevision: 1,
      createdAt: now,
      updatedAt: now,
    };
    const e = await this.d.repo.create("task", data, buildTaskBody(input.body), reservedId, () => {
      beforeCommit?.();
      if (check || reservedId) {
        const live = this.dependencies.snapshotForWrite();
        if (
          reservedId &&
          (live.entities.some((e) => e.id === reservedId) ||
            live.problems.some((p) => problemReferencesTask(p, reservedId)))
        )
          throw new HuhuError("WRITE_PARTIAL", "预留任务标识已被占用", { details: { taskId: reservedId } });
        if (origin.kind === "automation" && reservedId && this.d.files.exists(retiredTemplatePath(reservedId)))
          throw errors.notFound("此模板任务已删除");
        if (check) this.dependencies.assertSnapshotVersion(live, check.graphVersion);
      }
    });
    this.d.publish("entity.changed", { kind: "task", id: e.id, op: "created" });
    return this.project(e, tree);
  }

  createFromRule(
    { taskId, ruleId, occurrenceId, title, body, execution }: RuleTemplateTask,
    beforeCommit?: () => void,
  ): Promise<TaskDto> {
    const type = execution === null ? "human" : "agent";
    const input = TaskWritableSchema.parse({ type, title, body, execution });
    const origin = { kind: "automation", ruleId, activationId: occurrenceId } as const;
    return this.dependencies.withWrite(() =>
      this.withTaskWrite(taskId, async () => {
        const graph = this.dependencies.snapshotForWrite();
        if (graph.problems.some((p) => problemReferencesTask(p, taskId)))
          throw new HuhuError("WRITE_PARTIAL", "无法读取原模板任务", { details: { taskId } });
        const entity = graph.entities.find((e) => e.id === taskId);
        if (entity) {
          const existing = this.project(entity, undefined, graph);
          const expectedBody = parseTaskBody(buildTaskBody(body)).task ?? "";
          if (
            existing.origin.kind !== "automation" ||
            existing.origin.ruleId !== ruleId ||
            existing.origin.activationId !== occurrenceId ||
            existing.type !== type ||
            existing.inputRevision !== 1 ||
            existing.inputHash !== taskInputHash(expectedBody, executionWithDefault(type, input.execution))
          ) {
            throw new HuhuError("VERSION_CONFLICT", "模板任务已变化，请查看原任务", {
              details: { reason: "stale_input" },
            });
          }
          return existing;
        }
        if (this.d.files.exists(retiredTemplatePath(taskId))) throw errors.notFound("此模板任务已删除");
        return this.createTask(input, origin, taskId, beforeCommit);
      }),
    );
  }

  /**
   * 更新可写字段。`<task>` 内容只替换 `<task>` 区段，评论与区段外的字节保持不变。
   * 版本变化后，在编辑快照仍匹配时重新应用补丁（B09）。旧输入哈希仅覆盖正文与执行配置。
   */
  async update(
    id: string,
    expectedVersion: string,
    patch: TaskPatch,
    baseInputHash?: string,
    baseEditHash?: string,
    authorize?: (current: TaskDto, type: TaskDto["type"], execution: TaskDto["execution"]) => void | Promise<void>,
    beforeCommit?: () => void,
  ): Promise<TaskDto> {
    const write = () =>
      this.withRetriedTaskWrite(id, async () => {
        const entity = this.d.repo.read("task", id);
        const cur = this.project(entity);
        if (cur.version !== expectedVersion) {
          const sameEdit =
            baseEditHash === undefined
              ? baseInputHash === cur.inputHash &&
                Object.keys(patch).every((key) => key === "body" || key === "execution")
              : baseEditHash === cur.editHash;
          if (!sameEdit) throw errors.versionConflict(cur.version);
        }
        const changes: Record<string, unknown> = { updatedAt: iso(this.d.now()) };
        if (patch.title !== undefined) changes["title"] = patch.title;
        if (patch.type !== undefined) changes["type"] = patch.type;
        if (patch.tags !== undefined) changes["tags"] = normalizeTags(patch.tags);
        if (patch.due !== undefined) changes["due"] = patch.due;
        if (patch.availableAt !== undefined)
          changes["availableAt"] = patch.availableAt === null ? null : new Date(patch.availableAt).toISOString();
        if (patch.folderId !== undefined) {
          this.folders.snapshot().assertFolder(patch.folderId);
          changes["folderId"] = patch.folderId;
        }
        if (patch.order !== undefined) changes["order"] = patch.order;
        let nextExec = cur.execution;
        if (patch.execution !== undefined || (patch.type !== undefined && patch.type !== cur.type)) {
          const requested = patch.execution === undefined ? cur.execution : patch.execution;
          const target = requested?.target ?? cur.execution?.target;
          nextExec = executionWithDefault(
            patch.type ?? cur.type,
            requested && target ? { ...requested, target } : requested,
          );
          changes["execution"] = nextExec;
        }
        await authorize?.(cur, patch.type ?? cur.type, nextExec);
        if (
          cur.mcpAuthorization &&
          ((patch.type ?? cur.type) !== "agent" || taskInputHash("", nextExec) !== taskInputHash("", cur.execution))
        ) {
          changes["mcpAuthorization"] = null;
        }
        const body = patch.body !== undefined ? replaceTaskSection(entity.body, patch.body) : undefined;
        const nextBody = body === undefined ? cur.body : (parseTaskBody(body).task ?? "");
        const inputDidChange = taskInputHash(nextBody, nextExec) !== cur.inputHash;
        if (inputDidChange) changes["inputRevision"] = cur.inputRevision + 1;
        const e = await this.d.repo.patch("task", id, changes, cur.version, body, beforeCommit);
        const dto = this.project(e);
        this.d.publish("entity.changed", { kind: "task", id, op: "updated" });
        if (inputDidChange)
          this.d.publish("task.inputChanged", {
            taskId: id,
            inputRevision: dto.inputRevision,
            inputHash: dto.inputHash,
          });
        return dto;
      });
    return this.dependencies.withWrite(() =>
      patch.folderId !== undefined || patch.order !== undefined ? this.folders.withWrite(write) : write(),
    );
  }

  async authorizeMcp(id: string, expectedVersion: string, tools: TaskMcpTool[], signal: AbortSignal): Promise<TaskDto> {
    return this.withTaskWrite(id, async () => {
      const cur = this.read(id);
      if (cur.version !== expectedVersion) throw errors.versionConflict(cur.version);
      if (
        tools.length &&
        (cur.type !== "agent" || cur.execution?.provider !== "codex" || (cur.execution.target?.mode ?? "new") !== "new")
      ) {
        throw errors.invalidInput("仅新的受控 Codex 会话可授权 MCP 工具");
      }
      const mcpAuthorization = tools.length ? { revision: randomUUID(), tools } : null;
      const entity = await this.d.repo.patch(
        "task",
        id,
        { mcpAuthorization, updatedAt: iso(this.d.now()) },
        cur.version,
        undefined,
        () => signal.throwIfAborted(),
      );
      this.d.publish("entity.changed", { kind: "task", id, op: "updated" });
      return this.project(entity);
    });
  }

  /** 完成或重开任务。派发占用只决定重开是否创建新的执行意图。 */
  async setStatus(
    id: string,
    status: TaskStatus,
    expectedVersion: string,
    confirmEarlyCompletion?: readonly string[],
    beforeCommit?: () => void,
  ): Promise<TaskDto> {
    return this.dependencies.withWrite(() =>
      this.withTaskWrite(id, async () => {
        this.d.files.assertWritable();
        const graph = this.dependencies.snapshotForWrite();
        const entity = graph.entities.find((task) => task.id === id);
        if (!entity) throw errors.notFound(`task ${id} 不存在`);
        const cur = this.project(entity, undefined, graph);
        if (cur.readOnly) throw errors.invalidInput("该文件由更新版本的 HUHU 创建，只读");
        if (cur.status === status) return cur;
        if (cur.version !== expectedVersion) throw errors.versionConflict(cur.version);

        const completing = status === "completed";
        const confirmed = new Set(confirmEarlyCompletion);
        const checkCompletion = (current: TaskDto) => {
          const reasons = current.waitingReasons;
          if (
            !completing ||
            (new Set(reasons).size === confirmed.size && reasons.every((reason) => confirmed.has(reason)))
          )
            return;
          throw new HuhuError("INVALID_INPUT", "等待原因已变化或尚未确认，请核对后再完成。" + reasons.join("；"), {
            details: { reason: "early_completion_required", reasons },
          });
        };
        checkCompletion(cur);
        const { changes, body, bump } = this.statusEdit(entity, cur, status);
        const e = await this.d.repo.patch("task", id, changes, expectedVersion, body, () => {
          beforeCommit?.();
          const live = this.dependencies.snapshotForWrite();
          const current = live.entities.find((task) => task.id === id);
          if (current?.version !== expectedVersion || current.path !== entity.path)
            throw errors.versionConflict(live.graphVersion);
          checkCompletion(this.project(current, undefined, live));
        });
        const dto = this.project(e);
        this.publishStatus(cur, status, bump);
        return dto;
      }),
    );
  }

  statusEdit(entity: Entity, task: TaskDto, status: TaskStatus) {
    const stamp = iso(this.d.now());
    const completing = status === "completed";
    const event = completing ? "close" : "reopen";
    const bump = !completing && task.type === "agent" && !this.d.hasDispatchOccupancy?.(task);
    const comment: NewComment = {
      id: `sys-${event}-${randomUUID()}`,
      at: stamp,
      source: "system",
      event,
      body: completing ? "完成" : "重开",
    };
    const changes = {
      status,
      completedAt: completing ? stamp : null,
      updatedAt: stamp,
      ...(bump && { inputRevision: task.inputRevision + 1 }),
    };
    return { changes, body: appendComment(entity.body, comment).body, bump };
  }

  publishStatus(task: TaskDto, status: TaskStatus, bump: boolean): void {
    this.d.publish("task.statusChanged", { taskId: task.id, from: task.status, to: status });
    this.d.publish("entity.changed", { kind: "task", id: task.id, op: "updated" });
    if (bump)
      this.d.publish("task.inputChanged", {
        taskId: task.id,
        inputRevision: task.inputRevision + 1,
        inputHash: task.inputHash,
      });
  }

  /** 追加评论：按 id 去重（已存在就视为成功）；区段级条件写，最多重试 3 次。 */
  async addComment(
    taskId: string,
    c: NewComment,
    beforeCommit?: () => void,
  ): Promise<{ comment: TaskComment; added: boolean }> {
    return this.withRetriedTaskWrite(taskId, async () => {
      const entity = this.d.repo.read("task", taskId);
      const next = appendComment(entity.body, c);
      if (!next.added) return { comment: this.project(entity).comments.find((x) => x.id === c.id)!, added: false };
      const e = await this.d.repo.patch("task", taskId, {}, entity.version, next.body, beforeCommit);
      this.d.publish("entity.changed", { kind: "task", id: taskId, op: "updated" });
      return { comment: this.project(e).comments.find((x) => x.id === c.id)!, added: true };
    });
  }

  async duplicate(
    id: string,
    origin: TaskOrigin,
    authorize?: (current: TaskDto) => void | Promise<void>,
  ): Promise<TaskDto> {
    const cur = this.read(id);
    await authorize?.(cur);
    return this.create(
      {
        title: `${cur.title} 副本`.slice(0, 200),
        type: cur.type,
        body: cur.body,
        tags: cur.tags,
        due: cur.due,
        availableAt: cur.availableAt ?? null,
        prerequisiteIds: [],
        folderId: cur.folderId,
        execution: cur.execution?.spaceId?.startsWith("space-task") ? null : cur.execution,
      },
      origin,
    );
  }

  async delete(id: string, options: DeletionOptions) {
    return this.removal.single(id, options);
  }
}
