// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { PlanDirectory } from "../src/ui/PlanDirectory.js";

// Keep the actual directory, card/table actions and SlideDrawer. Only supply
// the read projections, detail body and the native modal methods absent in jsdom.
const data = vi.hoisted(() => ({
  engine: { vaultId: "fixture" },
  plans: ["first", "second"].map((planId) => ({
    planId,
    title: "同名计划",
    revision: "r1",
    target: { kind: "vault" },
    source: { plugin: "automations" },
    state: "scheduled",
  })),
}));
vi.mock("@huhu/workbench", async (load) => ({
  ...(await load<typeof import("@huhu/workbench")>()),
  useEngine: () => data.engine,
  useQueryClient: () => ({}),
  useWorkbenchTimeZone: () => ({ zone: "UTC" }),
  useModuleIcons: () => ({}),
  useSettingsPages: () => [],
  readAutomationPlanLink: () => null,
  writeAutomationPlanLink: vi.fn(),
  useCapability(name: string, input: { planId?: string }) {
    if (name === "automations.plans.list") return { data: { plans: data.plans } };
    if (name === "automations.plans.read") return { data: data.plans.find((p) => p.planId === input.planId) };
    if (name === "vault.info") return { data: { readOnly: true } };
    return {};
  },
}));
vi.mock("@huhu/ui", async (load) => ({
  ...(await load<typeof import("@huhu/ui")>()),
  useWorkbenchFeedback: () => vi.fn(),
}));
vi.mock("@huhu/workbench/automation-plan-fields", () => ({
  useAutomationPlanTargetName: () => undefined,
  usePlanSubmission: () => ({ busy: false }),
}));
vi.mock("../src/ui/page-knowledge-receipts.js", () => ({ usePageKnowledgeReceipts: () => () => null }));
vi.mock("../src/ui/AutomaticRunControl.js", () => ({ AutomaticRunControl: () => null }));
vi.mock("../src/ui/PlanInspector.js", () => ({ PlanInspector: () => <h2 tabIndex={-1}>计划详情</h2> }));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

test("窄卡直接打开、替换列表后 Escape 仍回同一计划，主动转焦与重开不被旧入口覆盖", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let resize: (width: number) => void = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly notify: ResizeObserverCallback;
      constructor(notify: ResizeObserverCallback) {
        this.notify = notify;
      }
      observe(node: Element) {
        if (node.classList.contains("automations-plan-list-panel"))
          resize = (width) =>
            this.notify([{ target: node, contentRect: new DOMRect(0, 0, width, 600) } as ResizeObserverEntry], this);
      }
      unobserve() {}
      disconnect() {}
    },
  );
  const original = Object.getOwnPropertyDescriptors(HTMLDialogElement.prototype);
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
      if (this.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    },
  });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const opener = (id: string) =>
    host.querySelector<HTMLButtonElement>('[data-plan-id="' + id + '"] [data-testid="rule-row"]')!;
  const drawer = () => host.querySelector<HTMLDialogElement>("dialog[open]");
  async function open(button: HTMLButtonElement) {
    await act(async () => button.click());
    const heading = drawer()!.querySelector<HTMLElement>("h2[tabindex]")!;
    heading.focus();
    expect(document.activeElement).toBe(heading);
  }
  const escape = async () =>
    act(async () => {
      drawer()!.dispatchEvent(new Event("cancel", { cancelable: true }));
    });
  const beforeLeave = vi.fn(async () => true);
  const render = (active: boolean, requestedPlan: { id: string } | null = null) =>
    act(() =>
      root.render(
        <MotionProvider preference="reduced">
          <PlanDirectory
            active={active}
            beforeLeave={beforeLeave}
            onNavigate={undefined}
            registerLeaveGuard={undefined}
            onOpenRuns={() => undefined}
            requestedPlan={requestedPlan}
          />
        </MotionProvider>,
      ),
    );
  try {
    await render(true);
    await act(() => resize(390));
    const second = opener("second");
    expect(second.closest("li")).toBeTruthy();
    opener("first").focus();
    await open(second);
    await escape();
    expect(drawer()).toBeNull();
    expect(document.activeElement).toBe(second);

    await open(second);
    await act(() => resize(850));
    expect(second.isConnected).toBe(false);
    beforeLeave.mockResolvedValueOnce(false);
    await escape();
    expect(drawer()).toBeTruthy();
    await escape();
    expect(document.activeElement).toBe(opener("second"));

    await open(opener("first"));
    const more = host.querySelector<HTMLButtonElement>('[data-plan-id="second"] [aria-haspopup="menu"]')!;
    more.focus();
    await escape();
    expect(drawer()).toBeNull();
    expect(document.activeElement).toBe(more);

    await open(opener("second"));
    await render(false);
    expect(drawer()).toBeNull();
    await render(true, { id: "second" });
    const heading = drawer()!.querySelector<HTMLElement>("h2[tabindex]")!;
    heading.focus();
    await escape();
    expect(document.activeElement).toBe(opener("second"));
  } finally {
    await act(() => root.unmount());
    host.remove();
    for (const key of ["showModal", "close"] as const) {
      const descriptor = original[key];
      if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, key, descriptor);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
    }
    vi.unstubAllGlobals();
  }
});
