import type { TaskDto } from "@huhu/contracts";

/** UI 测试共用的任务样例：可做、无截止、根目录的个人待办。 */
export const baseTask: TaskDto = {
  id: "t1",
  path: ".huhu/tasks/items/t1.md",
  version: "v1",
  title: "写发布说明",
  body: "",
  type: "human",
  status: "open",
  completedAt: null,
  tags: [],
  due: null,
  folderId: null,
  order: 0,
  folderPath: [],
  folderProblem: null,
  prerequisiteIds: [],
  startAt: null,
  graphVersion: "graph-v1",
  dependentIds: [],
  readiness: "ready",
  waitingReasons: [],
  dependencyProblems: [],
  effectiveDue: null,
  effectiveDueSourceId: null,
  unlocksCount: 0,
  chainProgress: null,
  nextGroup: "none",
  origin: { kind: "desktop" },
  execution: null,
  inputRevision: 1,
  inputHash: "body",
  createdAt: "",
  updatedAt: "",
  readOnly: false,
  comments: [],
  references: [],
  problems: [],
  dispatchBlockers: [],
};

export const makeTask = (id: string, patch: Partial<TaskDto> = {}): TaskDto => ({ ...baseTask, id, path: `.huhu/tasks/items/${id}.md`, title: patch.title ?? id, ...patch });

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((accept, decline) => {
    resolve = accept;
    reject = decline;
  });
  return { promise, resolve, reject };
}
