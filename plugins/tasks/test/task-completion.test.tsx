// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { TaskDto, TaskStatus } from "@huhu/contracts";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TaskTable } from "../src/ui/TaskViews.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const base: TaskDto = {
  id: "t1",
  path: "Tasks/t1.md",
  version: "v1",
  title: "写发布说明",
  body: "",
  type: "human",
  status: "open",
  completedAt: null,
  tags: ["发布"],
  due: "2026-12-02",
  folderId: "folder-huhu",
  order: 0,
  folderPath: ["Huhu"],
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

const onStatus = vi.fn<(task: TaskDto, next: TaskStatus) => void>();
let container: HTMLElement;
let root: ReturnType<typeof createRoot>;

async function render(tasks: TaskDto[], pending: string[] = []) {
  await act(async () =>
    root.render(
      <TaskTable
        tasks={tasks}
        pending={new Set(pending)}
        selectedId={null}
        previewStatus={() => undefined}
        today="2026-12-01"
        loading={false}
        onStatus={onStatus}
        onOpen={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onOpenFolder={vi.fn()}
      />,
    ),
  );
}

const trigger = (id: string) => container.querySelector<HTMLButtonElement>(`[data-task-id="${id}"] [data-testid="task-status"]`)!;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  onStatus.mockClear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

test("每行只有一个圆圈，点击完成或重新打开对应任务", async () => {
  const completed = { ...base, id: "t2", title: "已发布", status: "completed" as const, completedAt: "2026-12-02T00:00:00Z" };
  await render([base, completed]);
  for (const [id, label] of [
    ["t1", "完成 写发布说明"],
    ["t2", "重新打开 已发布"],
  ] as const) {
    const row = container.querySelector(`[data-task-id="${id}"]`)!;
    expect(row.firstElementChild).toBe(trigger(id));
    expect(trigger(id).getAttribute("aria-label")).toBe(label);
    expect(row.querySelectorAll('[data-testid="task-status"]')).toHaveLength(1);
  }
  await act(async () => trigger("t1").click());
  await act(async () => trigger("t2").click());
  expect(onStatus.mock.calls).toEqual([
    [base, "completed"],
    [completed, "open"],
  ]);
});

test("只读和正在写入的圆圈仍可获得焦点，激活时不提交", async () => {
  await render(
    [
      { ...base, readOnly: true },
      { ...base, id: "p1", title: "写入中" },
    ],
    ["p1"],
  );
  for (const id of ["t1", "p1"]) {
    const button = trigger(id);
    button.focus();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute("aria-disabled")).toBe("true");
    await act(async () => button.click());
  }
  expect(onStatus).not.toHaveBeenCalled();
});
