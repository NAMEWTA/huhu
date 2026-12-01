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
  status: "not_started",
  completedAt: null,
  tags: ["发布"],
  due: "2026-12-02",
  project: "Huhu",
  origin: { kind: "desktop" },
  execution: null,
  reminders: [],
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
    root.render(<TaskTable tasks={tasks} pending={new Set(pending)} selectedId={null} groupStatus={(task) => task.status} today="2026-12-01" loading={false} onStatus={onStatus} onOpen={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />),
  );
}

const trigger = (id: string) => container.querySelector<HTMLButtonElement>(`[data-task-id="${id}"] [data-testid="task-status"]`)!;
const menu = () => document.querySelector<HTMLElement>('[role="menu"]');
const items = () => Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'));
const key = (target: Element, name: string) => act(async () => void target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));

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

test("普通、已完成、只读任务行首都只有一个状态菜单触发器，没有 checkbox 或仿圆", async () => {
  await render([base, { ...base, id: "t2", title: "已发布", status: "completed" }, { ...base, id: "t3", title: "只读来源", readOnly: true, status: "in_progress" }]);
  expect(container.querySelectorAll('[role="checkbox"], input[type="checkbox"]')).toHaveLength(0);
  for (const [id, label] of [
    ["t1", "任务状态 写发布说明 · 未开始"],
    ["t2", "任务状态 已发布 · 已完成"],
    ["t3", "任务状态 只读来源 · 进行中"],
  ] as const) {
    const row = container.querySelector(`[data-task-id="${id}"]`)!;
    expect(row.firstElementChild).toBe(trigger(id));
    expect(trigger(id).getAttribute("aria-label")).toBe(label);
    expect(row.querySelectorAll('[data-testid="task-status"]')).toHaveLength(1);
  }
  expect(trigger("t3").getAttribute("aria-disabled")).toBe("true");
});

test("ArrowDown 打开并聚焦首个可用项，三项标记当前状态，Enter 对应的点击只选择一次", async () => {
  await render([{ ...base, status: "in_progress" }]);
  const button = trigger("t1");
  button.focus();
  await key(button, "ArrowDown");
  await settle();
  expect(menu()?.getAttribute("aria-label")).toBe("任务状态 写发布说明");
  expect(items().map((item) => [item.textContent, item.getAttribute("aria-checked")])).toEqual([
    ["未开始", "false"],
    ["进行中", "true"],
    ["已完成", "false"],
  ]);
  expect(document.activeElement).toBe(items()[0]);
  await key(items()[0]!, "End");
  expect(document.activeElement).toBe(items()[2]);
  await key(items()[2]!, "ArrowDown");
  expect(document.activeElement).toBe(items()[0]);
  await key(items()[0]!, "Home");
  expect(document.activeElement).toBe(items()[0]);
  await key(items()[0]!, "ArrowUp");
  expect(document.activeElement).toBe(items()[2]);
  await act(async () => items()[2]!.click());
  expect(onStatus).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "t1" }), "completed");
  await settle();
  expect(menu()).toBeNull();
});

test("ArrowUp 聚焦末项，Esc 取消且回到触发器、不写状态", async () => {
  await render([base]);
  const button = trigger("t1");
  button.focus();
  await key(button, "ArrowUp");
  await settle();
  expect(document.activeElement).toBe(items()[2]);
  await key(items()[2]!, "Escape");
  await settle();
  expect(menu()).toBeNull();
  expect(document.activeElement).toBe(button);
  expect(onStatus).not.toHaveBeenCalled();
});

test("未开始的 Agent 任务禁用直选「进行中」，个人任务可选", async () => {
  await render([
    { ...base, id: "a1", title: "Agent 任务", type: "agent" },
    { ...base, id: "h1", title: "个人任务" },
  ]);
  await act(async () => trigger("a1").click());
  await settle();
  expect(items().find((item) => item.textContent === "进行中")?.disabled).toBe(true);
  expect(items().filter((item) => item.disabled)).toHaveLength(1);
  await key(items()[0]!, "Escape");
  await settle();
  await act(async () => trigger("h1").click());
  await settle();
  expect(items().every((item) => !item.disabled)).toBe(true);
});

test("readOnly 与 pending 不能打开菜单，也不写状态", async () => {
  await render(
    [
      { ...base, readOnly: true },
      { ...base, id: "p1", title: "写入中" },
    ],
    ["p1"],
  );
  for (const id of ["t1", "p1"]) {
    trigger(id).focus();
    await act(async () => trigger(id).click());
    await key(trigger(id), "ArrowDown");
    await key(trigger(id), "ArrowUp");
    await settle();
    expect(menu()).toBeNull();
  }
  expect(onStatus).not.toHaveBeenCalled();
});
