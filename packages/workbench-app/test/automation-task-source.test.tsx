// @vitest-environment jsdom
import { builtinPluginMeta } from "@huhu/contracts/builtin-plugin-meta";
import {
  bindOpenRequestSource,
  captureTransientIntentSource,
  discardPendingOpenRequests,
  EngineClient,
  onOpenTaskRequest,
} from "@huhu/workbench";
import type { AutomationPlanDetail } from "@huhu/workbench/automation-plan-fields";
import { act, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test, vi } from "vitest";
import { PlanInspector } from "../../../plugins/automations/src/ui/PlanInspector.js";
import { usePlanSource } from "../../../plugins/automations/src/ui/plan-source.js";
import { bindTaskOpenReceiver } from "../../../plugins/tasks/src/ui/task-open-receiver.js";
import { builtinUiModule } from "../src/builtin-ui-module.js";
import { BuiltinUiRegistry } from "../src/builtin-ui-registry.js";

vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
  useEngine: () => engine,
  useQueryClient: () => ({}),
  useWorkbenchTimeZone: () => ({ zone: "UTC" }),
}));
vi.mock("@huhu/workbench/automation-plan-fields", () => ({
  AutomationPlanFields: () => null,
  usePlanSubmission: () => ({ busy: false }),
}));

const engine = new EngineClient({
  baseUrl: "http://localhost:4691",
  host: { kind: "desktop", token: "fixture" },
  vaultId: "automation-source",
});
const plan = {
  planId: "reminder",
  revision: "paused",
  actionId: "tasks.reminder",
  title: "任务提醒",
  state: "paused",
  intent: "paused",
  availability: { state: "ready" },
  target: { kind: "task", id: "original" },
  source: { plugin: "tasks", object: { kind: "task", id: "original" } },
  policy: { allowedOperations: [] },
} as unknown as AutomationPlanDetail;

function delayedRead() {
  let resolve!: (data: AutomationPlanDetail) => void;
  const pending = new Promise<AutomationPlanDetail>((done) => {
    resolve = done;
  });
  return { pending, resolve };
}

async function setup() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const registry = new BuiltinUiRegistry();
  registry.registerBuiltin(
    builtinUiModule(
      builtinPluginMeta.tasks,
      {},
      async () => ({}),
      () => ({}),
    ),
  );
  registry.setEnabledPlugins(["tasks"]);
  const release = bindOpenRequestSource(engine, (id) => registry.canDeliverIntent(id));
  const open = vi.fn();
  let stop: (() => void) | undefined;
  const navigate = vi.fn((id: string) => {
    if (id === "tasks") stop ??= bindTaskOpenReceiver(engine, (accept) => accept(), open);
  });
  const read = vi.spyOn(engine, "call").mockResolvedValue(plan);
  const host = document.createElement("div");
  const root = createRoot(host);
  onTestFinished(() => {
    act(() => root.unmount());
    stop?.();
    release();
    read.mockRestore();
    vi.unstubAllGlobals();
  });
  function Inspector() {
    // The shell subscribes to this snapshot. An installed icon, the displayed
    // plan and its source callback are all present before rediscovery finishes.
    useSyncExternalStore(registry.subscribe, registry.getSnapshot);
    const { openSource } = usePlanSource({
      engine,
      active: true,
      id: plan.planId,
      available: true,
      beforeLeave: undefined,
      onNavigate: navigate,
    });
    return (
      <PlanInspector
        active
        plan={plan}
        returning={{ current: false }}
        beforeLeave={undefined}
        registerLeaveGuard={undefined}
        openRecord={vi.fn()}
        paused={false}
        writable
        reload={vi.fn()}
        source={() => void openSource(plan, vi.fn())}
        sourceName="任务"
        targetName="核对采购付款"
        history={vi.fn()}
        actions={{ feedback: vi.fn(), offerUndo: vi.fn() }}
        request={null}
        handled={vi.fn()}
      />
    );
  }
  await act(async () => root.render(<Inspector />));
  const button = () => host.querySelector<HTMLButtonElement>('button[aria-label="打开来源任务"]');
  const disable = () => {
    for (const target of registry.observePluginIntentState("tasks", "disabled"))
      discardPendingOpenRequests(engine, target);
  };
  return { button, disable, registry, open, navigate, read };
}

test("计划已恢复但任务插件仍未挂载，确认可接收后仅新点击能定位原任务", async () => {
  const { button, disable, registry, open, navigate, read } = await setup();
  expect(button()).not.toBeNull();
  act(() => {
    disable();
    registry.setEnabledPlugins([]);
    registry.observePluginIntentState("tasks", "active");
  });
  expect(button()).toBeNull();
  act(() => registry.setEnabledPlugins(["tasks"]));
  expect(read).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
  await act(async () => button()!.click());
  expect(read).toHaveBeenCalledExactlyOnceWith("automations.plans.read", { planId: plan.planId }, expect.anything());
  expect(open).toHaveBeenCalledExactlyOnceWith("original", undefined);
  expect(navigate).toHaveBeenCalledExactlyOnceWith("tasks");
});

test("独立确认必须匹配当前代际，只通知一次且不复活停用前的跳转", async () => {
  const { button, disable, registry, open, navigate, read } = await setup();
  const before = captureTransientIntentSource(engine, "tasks");
  const { pending, resolve } = delayedRead();
  read.mockReturnValueOnce(pending);
  act(() => button()!.click());
  expect(read).toHaveBeenCalledOnce();
  const stale = registry.intentListFence();
  act(() => {
    disable();
    registry.setEnabledPlugins(["tasks"]);
  });
  expect(button()).toBeNull();
  const blocked = captureTransientIntentSource(engine, "tasks");
  const changed = vi.fn();
  const unsubscribe = registry.subscribe(changed);
  onTestFinished(unsubscribe);
  const active = new Set(["tasks"]);
  const current = registry.intentListFence();
  act(() => registry.confirmFreshIntentList(stale, active));
  expect(changed).not.toHaveBeenCalled();
  expect(button()).toBeNull();
  act(() => {
    registry.confirmFreshIntentList(current, active);
    registry.confirmFreshIntentList(current, active);
  });
  expect(changed).toHaveBeenCalledOnce();
  expect(button()).not.toBeNull();
  expect(before.canDeliver()).toBe(false);
  expect(blocked.canDeliver()).toBe(false);
  await act(async () => resolve(plan));
  const stop = onOpenTaskRequest(open);
  stop();
  expect(open).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
});

test("换主体后同一计划的晚到回读不得交付给新任务页", async () => {
  const { button, read, navigate } = await setup();
  const { pending, resolve } = delayedRead();
  read.mockReturnValueOnce(pending);
  act(() => button()!.click());
  expect(read).toHaveBeenCalledOnce();
  const release = bindOpenRequestSource({}, () => true);
  const receive = vi.fn();
  const stop = onOpenTaskRequest(receive);
  try {
    await act(async () => resolve(plan));
    expect(receive).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  } finally {
    stop();
    release();
  }
});
