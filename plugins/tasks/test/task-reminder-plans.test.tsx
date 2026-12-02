// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { PlanSummary, PlanWrite } from "@huhu/contracts";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { makeTask } from "./ui-task-fixture.js";

const fixture = vi.hoisted(() => ({
  plans: new Map<string, PlanSummary>(),
  capabilities: [] as { name: string }[],
  call: vi.fn(),
  intent: vi.fn(),
  refetch: vi.fn(),
  navigate: vi.fn(),
}));
const CapabilityError = vi.hoisted(
  () =>
    class extends Error {
      constructor(
        readonly code: string,
        message: string,
        readonly details?: Record<string, unknown>,
      ) {
        super(message);
      }
    },
);
vi.mock("@huhu/workbench", () => ({
  CapabilityError,
  createPlanIntentId: fixture.intent,
  registerExitParticipant: () => () => undefined,
  useEngine: () => ({ vaultId: "test-vault", call: fixture.call }),
  useDiscoveredCapabilities: () => ({ data: fixture.capabilities }),
  useCapability: () => ({ data: { plans: [...fixture.plans.values()], nextCursor: null }, refetch: fixture.refetch }),
  useTaskAutomationViews: () => ({ PlanScheduleControls }),
  useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei", lastKnownZone: "Asia/Taipei" }),
  WorkbenchTimeZoneStatus: () => null,
  AutomationPlanLink: ({ planId, label }: { planId: string; label: string }) => <button onClick={() => fixture.navigate(planId)}>{label}</button>,
}));
const { MotionProvider } = await import("@huhu/ui");
const { PlanScheduleControls } = await import("../../automations/src/ui/PlanScheduleControls.js");
const { TaskReminderPlans } = await import("../src/ui/TaskReminderPlans.js");
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(node: Element): { render(node: ReactNode): void; unmount(): void };
};

const task = makeTask("task");
let root: ReturnType<typeof createRoot>;
let host: HTMLDivElement;
const render = (writable = true) =>
  act(async () =>
    root.render(
      <MotionProvider preference="reduced">
        <TaskReminderPlans task={task} writable={writable} onNavigate={fixture.navigate} />
      </MotionProvider>,
    ),
  );
const buttons = (within: ParentNode = host) => [...within.querySelectorAll<HTMLButtonElement>("button")];
const button = (label: string, within?: ParentNode) => buttons(within).find((entry) => entry.textContent?.trim() === label)!;
const click = (target: HTMLElement) => act(async () => target.click());
const row = (id: string) => host.querySelector<HTMLElement>(`[data-plan-id="${id}"]`)!;

async function fillPart(part: string, value: string) {
  const segment = host.querySelector<HTMLElement>(`dialog [data-segment="${part}"]`)!;
  await act(() => segment.focus());
  for (const digit of value) {
    await act(() => segment.dispatchEvent(new InputEvent("beforeinput", { data: digit, inputType: "insertText", bubbles: true, cancelable: true })));
  }
}

async function fillSchedule(day: string) {
  for (const [part, value] of Object.entries({ year: "2026", month: "12", day, hour: "09", minute: "30" })) await fillPart(part, value);
}

const planFor = (planId: string, scheduledFor: string): PlanSummary => ({
  planId,
  revision: "rev-1",
  title: `任务提醒：${task.title}`,
  createdAt: "2026-12-02T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  intent: "enabled",
  availability: { state: "ready" },
  actions: ["reschedule", "pause", "delete"],
  source: { plugin: "tasks", object: { kind: "task", id: task.id } },
  owner: { scope: "vault", vaultId: "test-vault" },
  trigger: { kind: "once", scheduledFor },
  action: { capability: "notifications.create", object: { kind: "task", id: task.id }, summary: "递送任务提醒" },
  nextAt: scheduledFor,
  lastOccurrence: null,
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
  document.documentElement.lang = "zh-CN";
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  fixture.plans.clear();
  fixture.capabilities = ["automations.plans.list", "automations.plans.createTaskReminder", "automations.plans.submit"].map((name) => ({ name }));
  fixture.call.mockReset();
  fixture.intent.mockReset();
  fixture.navigate.mockReset();
  fixture.refetch.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

test("创建时间按全局时区解释，响应丢失用原意图核对，多条提醒共享中心的 planId 与 revision", async () => {
  fixture.intent.mockReturnValueOnce("first").mockReturnValueOnce("second").mockReturnValue("change-intent");
  let lost = true;
  fixture.call.mockImplementation(async (capability: string, input: { intentId: string; scheduledFor: string } & PlanWrite) => {
    if (capability === "automations.plans.createTaskReminder") {
      const planId = `plan-${input.intentId}`;
      const plan = fixture.plans.get(planId) ?? planFor(planId, input.scheduledFor);
      fixture.plans.set(planId, plan);
      if (lost) {
        lost = false;
        throw new Error("响应丢失");
      }
      return plan;
    }
    const current = fixture.plans.get(input.planId)!;
    expect(capability).toBe("automations.plans.submit");
    expect(input.expectedRevision).toBe(current.revision);
    if (input.change === "delete") {
      fixture.plans.delete(input.planId);
      return { outcome: "completed", plan: current };
    }
    const intent = input.change === "set-intent" ? input.intent : current.intent;
    const next: PlanSummary = {
      ...current,
      intent,
      revision: `next-${current.revision}`,
      trigger: input.change === "reschedule" ? input.trigger : current.trigger,
      actions: ["reschedule", intent === "paused" ? "resume" : "pause", "delete"],
    };
    fixture.plans.set(input.planId, next);
    return { outcome: "completed", plan: next };
  });
  await render();
  await click(button("添加提醒"));
  await fillSchedule("18");
  await click(button("保存提醒"));
  expect(host.textContent).toContain("响应丢失");
  await click(button("核对原提醒"));
  expect(fixture.call.mock.calls[0]).toEqual(fixture.call.mock.calls[1]);
  expect(fixture.call.mock.calls[0]).toEqual(["automations.plans.createTaskReminder", { taskId: task.id, scheduledFor: "2026-12-18T01:30:00.000Z", intentId: "first" }, { write: true, idempotencyKey: "first", intentKey: "first" }]);
  expect(fixture.plans.size).toBe(1);

  await click(button("添加提醒"));
  await fillSchedule("19");
  await click(button("保存提醒"));
  expect(fixture.plans.size).toBe(2);
  expect(row("plan-first")).not.toBeNull();
  expect(row("plan-second")).not.toBeNull();

  await click(button("改期", row("plan-first")));
  await fillPart("day", "20");
  await click(button("保存"));
  await render();
  expect(row("plan-first").querySelector("time")?.dateTime).toBe("2026-12-20T01:30:00.000Z");
  expect(row("plan-second").querySelector("time")?.dateTime).toBe("2026-12-19T01:30:00.000Z");
  await click(button("暂停", row("plan-first")));
  await render();
  expect(row("plan-first").textContent).toContain("已暂停");
  await click(button("启用", row("plan-first")));
  await render();
  expect(row("plan-first").textContent).toContain("待触发");
  await click(button(`在中心管理 · 任务提醒：${task.title}`, row("plan-first")));
  expect(fixture.navigate).toHaveBeenCalledWith("plan-first");
  await click(button("删除", row("plan-second")));
  await click(button("删除计划"));
  await render();
  expect(row("plan-second")).toBeNull();
  expect(row("plan-first")).not.toBeNull();
});

test("自动化缺失时显示原因；读取现有计划可用但写入受限时仍提供中心入口", async () => {
  fixture.capabilities = [];
  await render();
  expect(host.textContent).toContain("自动化计划不可用");
  expect(button("添加提醒")).toBeUndefined();
  expect(fixture.call).not.toHaveBeenCalled();

  fixture.capabilities = [{ name: "automations.plans.list" }];
  fixture.plans.set("existing", planFor("existing", "2026-12-18T01:30:00.000Z"));
  await render();
  expect(host.textContent).toContain("自动化计划能力受限");
  expect(row("existing")).not.toBeNull();
  expect(button("暂停", row("existing"))).toBeUndefined();
  await render(false);
  expect(host.textContent).toContain("只读");
  expect(button(`在中心管理 · 任务提醒：${task.title}`, row("existing"))).toBeDefined();
});
