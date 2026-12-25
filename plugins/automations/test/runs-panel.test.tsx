// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  zone: "Asia/Taipei" as string | null,
  terminalRows: [
    { id: "run-1", state: "completed", title: "终端自动化", startedAt: "2026-12-01T04:05:00Z" as string | null },
  ],
  terminalError: null as Error | null,
  tasksError: null as Error | null,
  pending: false,
  listReads: 0,
  renamed: false,
  retry: vi.fn(),
}));

vi.mock("@huhu/workbench", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@huhu/workbench")>()),
  useCapability: (name: string) => {
    if (name === "automations.plans.list") {
      mocks.listReads++;
      return {
        data: {
          plans: mocks.terminalRows.map(({ id, title }) => ({
            planId: id,
            title: mocks.renamed ? "当前运行计划" : title,
          })),
        },
      };
    }
    return name === "automations.plans.history"
      ? {
          data: {
            planTitles: mocks.terminalRows.map(({ id, title }) => ({
              planId: id,
              title: mocks.renamed ? "当前运行计划" : title,
              knowledgeConsolidation: false,
            })),
            occurrences: mocks.terminalRows.map(({ id, state, startedAt, title }) => ({
              occurrenceId: id,
              planTitle: title,
              plan: { planId: id },
              state,
              actualAt: startedAt,
              timing: { trigger: "manual" },
            })),
          },
          error: mocks.terminalError,
          isPending: mocks.pending,
          refetch: mocks.retry,
        }
      : { data: [], error: mocks.tasksError, isPending: false, refetch: mocks.retry };
  },
  useEngine: () => ({}),
  useTaskAutomationViews: () => undefined,
  useWorkbenchTimeZone: () => ({ zone: mocks.zone, lastKnownZone: mocks.zone, error: null, retry: vi.fn() }),
  WorkbenchTimeZoneStatus: () => null,
}));

const { RunsPanel } = await import("../src/ui/RunsPanel.js");
const { CapabilityError } = await import("@huhu/workbench");
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let container: HTMLElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  mocks.zone = "Asia/Taipei";
  mocks.terminalRows = [{ id: "run-1", state: "completed", title: "终端自动化", startedAt: "2026-12-01T04:05:00Z" }];
  mocks.terminalError = null;
  mocks.tasksError = null;
  mocks.pending = false;
  mocks.listReads = 0;
  mocks.renamed = false;
  mocks.retry.mockClear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const rowTime = () => container.querySelector('[data-testid="run-row"] time')?.textContent;

test("运行列表按工作台全局时区显示开始时间，不用浏览器时区", () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-16T00:00:00Z"));
  mocks.zone = "Asia/Taipei";
  act(() => root.render(<RunsPanel />));
  expect(rowTime()).toBe("12月1日 12:05");
  mocks.zone = "America/New_York";
  act(() => root.render(<RunsPanel />));
  expect(rowTime()).toBe("11月30日 23:05");
});

test("全局时区未取得时不显示任何本地换算的时间", () => {
  mocks.zone = null;
  act(() => root.render(<RunsPanel />));
  expect(rowTime()).toBe("时间暂不可用");
  expect(container.querySelector('[data-testid="run-row"]')?.textContent).not.toMatch(/\d/);
});

test("加载、失败重试、原始空和恢复正常使用各自的表格状态", () => {
  const onCreatePlan = vi.fn();
  const render = () => act(() => root.render(<RunsPanel onCreatePlan={onCreatePlan} />));
  const message = () => container.querySelector(".hu-data-table-message")?.textContent;
  mocks.terminalRows = [];
  mocks.pending = true;
  render();
  expect(message()).toBe("正在读取运行记录…");
  mocks.pending = false;
  mocks.terminalError = new Error("读取终端失败");
  render();
  expect(message()).toContain("读取终端失败");
  act(() => container.querySelector<HTMLButtonElement>(".hu-data-table-message button")!.click());
  expect(mocks.retry).toHaveBeenCalledOnce();

  mocks.terminalError = null;
  render();
  expect(message()).toContain("尚无运行记录");
  act(() => container.querySelector<HTMLButtonElement>(".hu-data-table-message button")!.click());
  expect(onCreatePlan).toHaveBeenCalledOnce();

  mocks.terminalRows = [{ id: "run-2", state: "completed", title: "已恢复的运行", startedAt: null }];
  render();
  expect(message()).toBeUndefined();
  expect(container.querySelectorAll('[data-testid="run-row"]')).toHaveLength(1);
  mocks.terminalError = new Error("终端回执已不可访问");
  render();
  expect(message()).toContain("终端回执已不可访问");
  expect(container.textContent).not.toContain("已恢复的运行");
});

test("任务来源单独失败或停用时仍可查看终端运行", () => {
  mocks.tasksError = new Error("任务来源暂不可用");
  act(() => root.render(<RunsPanel />));
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("任务来源暂不可用");
  expect(container.querySelectorAll('[data-testid="run-row"]')).toHaveLength(1);
  mocks.tasksError = new CapabilityError("PLUGIN_DISABLED", "任务已停用");
  act(() => root.render(<RunsPanel />));
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(container.querySelector('[role="status"]')?.textContent).toContain("任务插件已停用");
  expect(container.querySelectorAll('[data-testid="run-row"]')).toHaveLength(1);
});

test("终端运行表直接使用授权历史页，历史和当前名称分开且均可筛选", async () => {
  mocks.renamed = true;
  act(() => root.render(<RunsPanel />));
  const row = () => container.querySelector('[data-testid="run-row"]');
  expect(row()?.textContent).toContain("终端自动化");
  expect(row()?.textContent).toContain("当前：当前运行计划");
  expect(mocks.listReads).toBe(0);
  const input = container.querySelector<HTMLInputElement>('input[aria-label="筛选运行记录"]')!;
  for (const value of ["当前运行计划", "终端自动化"]) {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(row()).not.toBeNull();
  }
});
