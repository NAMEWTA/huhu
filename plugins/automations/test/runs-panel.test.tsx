// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  zone: "Asia/Taipei" as string | null,
  terminalRows: [{ id: "run-1", state: "completed", title: "终端自动化", startedAt: "2026-12-01T04:05:00Z" }],
}));

vi.mock("@huhu/workbench", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@huhu/workbench")>()),
  useCapability: (name: string) => ({ data: name === "automations.runs.list" ? mocks.terminalRows : [], error: null, isPending: false, refetch: vi.fn() }),
  useEngine: () => ({}),
  useTaskAutomationViews: () => undefined,
  useWorkbenchTimeZone: () => ({ zone: mocks.zone, lastKnownZone: mocks.zone, error: null, retry: vi.fn() }),
  WorkbenchTimeZoneStatus: () => null,
}));

const { RunsPanel } = await import("../src/ui/RunsPanel.js");
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let container: HTMLElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const rowTime = () => container.querySelector('[data-testid="run-row"] > span:last-child')?.textContent;

test("运行列表按工作台全局时区显示开始时间，不用浏览器时区", () => {
  mocks.zone = "Asia/Taipei";
  act(() => root.render(<RunsPanel />));
  expect(rowTime()).toBe("2026/12/1 12:05:00 (GMT+8)");
  mocks.zone = "America/New_York";
  act(() => root.render(<RunsPanel key="other" />));
  expect(rowTime()).toBe("2026/11/30 23:05:00 (GMT-5)");
});

test("全局时区未取得时不显示任何本地换算的时间", () => {
  mocks.zone = null;
  act(() => root.render(<RunsPanel />));
  expect(rowTime()).toBe("—");
});
