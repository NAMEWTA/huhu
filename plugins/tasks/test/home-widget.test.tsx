// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { HomeTaskCardContext } from "@huhu/workbench";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TasksHomeWidget } from "../src/ui/HomeWidget.js";
import { deferred, makeTask } from "./ui-task-fixture.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const fixture = vi.hoisted(() => ({
  engine: { vaultId: "home", call: vi.fn() },
  query: { invalidateQueries: vi.fn(), getQueryState: vi.fn(), getQueryData: vi.fn() },
  feedback: vi.fn(),
  tasks: [] as ReturnType<typeof makeTask>[],
  readOnly: false,
}));

vi.mock("@huhu/ui", async (original) => ({
  ...(await original<typeof import("@huhu/ui")>()),
  useWorkbenchFeedback: () => fixture.feedback,
  dismissWorkbenchFeedback: vi.fn(),
}));
vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
  useEngine: () => fixture.engine,
  useQueryClient: () => fixture.query,
  useQuickActions: () => [],
  useCapability: (name: string) => ({
    isSuccess: true,
    data:
      name === "tasks.list"
        ? fixture.tasks
        : name === "vault.info"
          ? { readOnly: fixture.readOnly }
          : { dateTime: { zone: "UTC" } },
    refetch: vi.fn(),
  }),
  useDiscoveredCapabilities: () => ({ isSuccess: true, data: [{ name: "tasks.setStatus" }] }),
}));

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const reportCount = vi.fn(() => () => {});
const done = () => container.querySelectorAll<HTMLButtonElement>('button[aria-label="完成任务 提案"]');

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-14T08:00:00Z"));
  vi.clearAllMocks();
  fixture.engine = { vaultId: "home", call: vi.fn().mockResolvedValue({}) };
  fixture.readOnly = false;
  fixture.tasks = [
    makeTask("a", { title: "提案", due: "2026-12-14" }),
    makeTask("b"),
    makeTask("c", { status: "completed" }),
  ];
  fixture.feedback.mockReturnValue("undo");
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function render(reduced = false) {
  await act(() =>
    root.render(
      <MotionProvider preference={reduced ? "reduced" : "full"}>
        {["all", "today"].map((filter) => (
          <HomeTaskCardContext.Provider
            key={filter}
            value={{ title: filter === "all" ? "全部工作" : "当天工作", reportCount }}
          >
            <TasksHomeWidget config={{ filter }} onNavigate={vi.fn()} />
          </HomeTaskCardContext.Provider>
        ))}
      </MotionProvider>,
    ),
  );
}

test("跨卡预览和撤销只改变显示数量，保留独立标题与筛选，不发完成或重开请求", async () => {
  await render();
  expect(done()).toHaveLength(2);
  expect(reportCount).toHaveBeenLastCalledWith(2);
  expect([...container.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(["全部工作 2", "当天工作 1"]);
  await act(() => done()[1]!.click());
  expect(container.querySelectorAll("[data-checking]")).toHaveLength(1);
  expect(reportCount).toHaveBeenLastCalledWith(1);
  expect(done()).toHaveLength(0);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(4999);
  });
  expect(container.querySelector("[data-checking]")).toBeNull();
  const toast = fixture.feedback.mock.calls.find(([message]) => String(message).includes("5 秒内可撤销"));
  expect(toast?.[2].action.label).toBe("撤销");
  await act(() => {
    toast![2].action.onClick();
  });
  expect(done()).toHaveLength(2);
  expect(reportCount).toHaveBeenLastCalledWith(2);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("勾选中途切到减少动效，恢复标准时不重放离场，五秒内仍能撤销", async () => {
  await render();
  await act(() => done()[0]!.click());
  expect(container.querySelectorAll("[data-checking]")).toHaveLength(1);
  await render(true);
  expect(container.querySelector("[data-checking]")).toBeNull();
  await render();
  expect(container.querySelector("[data-checking]")).toBeNull();
  expect(reportCount).toHaveBeenLastCalledWith(1);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(4999);
  });
  const undo = fixture.feedback.mock.calls.find(([message]) => String(message).includes("5 秒内可撤销"));
  await act(() => {
    undo![2].action.onClick();
  });
  expect(done()).toHaveLength(2);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("减少动效直接移出列表，到期只按原版本提交一次，两卡共用重读结果", async () => {
  await render(true);
  await act(() => done()[0]!.click());
  expect(container.querySelector("[data-checking]")).toBeNull();
  expect(fixture.engine.call).not.toHaveBeenCalled();
  fixture.query.invalidateQueries.mockImplementationOnce(async () => {
    fixture.tasks = fixture.tasks.map((task) => (task.id === "a" ? { ...task, status: "completed" as const } : task));
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  expect(fixture.engine.call).toHaveBeenCalledWith(
    "tasks.setStatus",
    { id: "a", status: "completed", expectedVersion: "v1" },
    { write: true },
  );
  expect(fixture.query.invalidateQueries).toHaveBeenCalledWith(
    { queryKey: ["home", "tasks.list", { category: "all" }], exact: true, refetchType: "all" },
    { throwOnError: true },
  );
  expect(done()).toHaveLength(0);
  expect(reportCount).toHaveBeenLastCalledWith(1);
});

test("只读禁止提交，写入失败后只在发起卡片报错并恢复两处任务", async () => {
  fixture.readOnly = true;
  await render();
  expect([...done()].every((button) => button.disabled)).toBe(true);
  fixture.readOnly = false;
  await render();
  fixture.engine.call.mockRejectedValueOnce(new Error("VERSION_CONFLICT"));
  const reread = deferred<void>();
  fixture.query.invalidateQueries.mockReturnValueOnce(reread.promise);
  await act(() => done()[1]!.click());
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  await act(async () => {
    reread.resolve();
  });
  expect(done()).toHaveLength(2);
  expect(reportCount).toHaveBeenLastCalledWith(2);
  const cards = container.querySelectorAll(".tasks-home-widget");
  expect(cards[0]!.querySelector('[role="alert"]')).toBeNull();
  expect(cards[1]!.querySelector('[role="alert"]')?.textContent).toContain("任务已被修改");
});
