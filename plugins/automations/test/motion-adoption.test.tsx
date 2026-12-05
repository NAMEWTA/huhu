// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const harness = vi.hoisted(() => ({
  calls: [] as { capability: string; input: unknown }[],
  release: undefined as undefined | (() => void),
}));

const plan = (id: string, title: string) => ({
  planId: id,
  title,
  revision: "r1",
  intent: "enabled",
  needsAttention: false,
  availability: { state: "available" },
  trigger: { kind: "interval", every: 5, unit: "minutes" },
  businessSchedule: null,
  action: { capability: "automations.runNow", summary: "执行规则" },
  source: { plugin: "automations", object: { kind: "automation", id } },
  actions: ["pause", "delete"],
  lastOccurrence: null,
  nextAt: null,
  owner: { scope: "vault" },
});
const plans = [plan("plan-1", "晨间提醒"), plan("plan-2", "周报整理")];

vi.mock("@huhu/workbench", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/workbench")>();
  const engine = {
    vaultId: "vault-auto",
    endpoint: { baseUrl: "http://automations.test", vaultId: "vault-auto", host: { kind: "desktop", token: "fixture" } },
    call: (capability: string, input: unknown) => {
      harness.calls.push({ capability, input });
      if (capability === "automations.plans.updateObservation") return new Promise((resolve) => (harness.release = () => resolve(null)));
      return Promise.resolve(null);
    },
  };
  const result = (data: unknown) => ({ data, error: null, isPending: false, isError: false, isFetching: false, isSuccess: true, refetch: async () => undefined });
  return {
    ...actual,
    useEngine: () => engine,
    useQueryClient: () => ({ invalidateQueries: async () => undefined }),
    useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei", lastKnownZone: "Asia/Taipei", error: null, retry: () => undefined }),
    useModuleIcons: () => ({}),
    useDiscoveredCapabilities: () => result([]),
    useTaskAutomationViews: () => undefined,
    useCapability: (name: string, input?: { planId?: string | null }) => {
      switch (name) {
        case "automations.plans.list":
          return result({ plans, nextCursor: null });
        case "automations.plans.read":
          return result(plans.find(({ planId }) => planId === input?.planId) ?? null);
        case "vault.info":
          return result({ readOnly: false });
        case "tasks.list":
          return result([{ id: "t1", title: "核对采购" }]);
        default:
          return result(undefined);
      }
    },
  };
});

const { PlanDirectory } = await import("../src/ui/PlanDirectory.js");
const { ObservationEditor } = await import("../src/ui/ObservationEditor.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let width = 1000;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const w = this.getAttribute("data-testid") === "plan-pane" ? width : 0;
    return { width: w, height: 600, top: 0, left: 0, right: w, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
  harness.calls = [];
  harness.release = undefined;
  window.history.replaceState(null, "", "/");
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
const click = (element: Element | null | undefined) => act(async () => void (element as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const rowOf = (title: string) => host.querySelector<HTMLElement>(`[aria-label="打开自动化 ${title}"]`)!;
const mountDirectory = async () => {
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <PlanDirectory active onNavigate={undefined} registerLeaveGuard={undefined} onOpenRuns={() => undefined} requestedPlan={null} />
      </MotionProvider>,
    ),
  );
  await settle();
};
const backButton = () => host.querySelector<HTMLElement>('[data-testid="plan-pane-back"]');

test("宽度足够时目录与详情并排：选中计划后目录仍在、没有返回键", async () => {
  width = 1000;
  await mountDirectory();
  const master = host.querySelector(".hu-master-detail-master")!;
  expect(host.querySelector('[data-testid="plan-pane"]')?.getAttribute("data-layout")).toBe("split");
  await click(rowOf("晨间提醒"));
  expect(host.querySelector('[data-testid="rule-detail"]')?.textContent).toContain("晨间提醒");
  expect(master.hasAttribute("inert")).toBe(false);
  expect(backButton()).toBeNull();
  expect(host.querySelector(".hu-master-detail-master")).toBe(master);
});

test("变窄后目录与详情单栏推入：返回键把焦点交还给打开详情的那一行，目录节点与滚动位置不变", async () => {
  width = 500;
  await mountDirectory();
  const master = host.querySelector<HTMLElement>(".hu-master-detail-master")!;
  const list = master.querySelector<HTMLElement>(".automations-plan-list-panel")!;
  list.scrollTop = 120;
  const row = rowOf("周报整理");
  row.focus();
  await click(row);
  expect(host.querySelector('[data-testid="plan-pane"]')?.getAttribute("data-layout")).toBe("stack");
  expect(master.hasAttribute("inert")).toBe(true);
  expect(backButton()?.textContent).toBe("返回计划目录");
  expect(host.querySelector('[data-testid="rule-detail"]')?.textContent).toContain("周报整理");
  await click(backButton());
  await settle();
  expect(master.hasAttribute("inert")).toBe(false);
  expect(host.querySelector(".hu-master-detail-master")).toBe(master);
  expect(host.querySelector(".automations-plan-list-panel")).toBe(list);
  expect(list.scrollTop).toBe(120);
  expect(document.activeElement).toBe(rowOf("周报整理"));
});

test("删除确认的初始焦点在取消上，且说明删除的是哪个计划", async () => {
  width = 1000;
  await mountDirectory();
  await click(host.querySelector('[aria-label="更多操作 · 晨间提醒"]'));
  const del = Array.from(document.querySelectorAll("button")).find((entry) => entry.textContent?.trim() === "删除计划")!;
  await click(del);
  const dialog = document.querySelector<HTMLDialogElement>("dialog[aria-labelledby]:last-of-type")!;
  const cancel = Array.from(dialog.querySelectorAll("button")).find((entry) => entry.textContent?.trim() === "取消")!;
  expect(document.activeElement).toBe(cancel);
  expect(dialog.textContent).toContain("删除「晨间提醒」");
});

test("状态观察保存中重复提交只生效一次，对话框标记忙碌并忽略关闭", async () => {
  const initial = { planId: "plan-obs", revision: "r9", title: "观察采购", target: { kind: "task", id: "t1" }, everySeconds: 60, condition: { kind: "change" }, repeat: false, stopAtTerminal: true, effect: "notification" };
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <ObservationEditor initial={initial as never} onClose={() => undefined} onSaved={async () => undefined} registerLeaveGuard={undefined} />
      </MotionProvider>,
    ),
  );
  await settle();
  const form = document.querySelector("form")!;
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  expect(harness.calls.filter(({ capability }) => capability === "automations.plans.updateObservation")).toHaveLength(1);
  expect(document.querySelector("dialog")?.getAttribute("aria-busy")).toBe("true");
  expect((document.querySelector('button[aria-label="关闭"]') as HTMLButtonElement).disabled).toBe(true);
  await act(async () => harness.release?.());
});
