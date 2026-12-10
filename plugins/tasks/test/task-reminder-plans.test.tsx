// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { AutomationPlanSummarySchema, TaskDto } from "@huhu/contracts";
import type { z } from "zod";
type PlanSummary = z.infer<typeof AutomationPlanSummarySchema>;
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate } from "../../../packages/ui/test/fake-animate.js";
import { deferred, makeTask } from "./ui-task-fixture.js";

const fixture = vi.hoisted(() => ({
  plans: new Map<string, PlanSummary>(),
  capabilities: [] as { name: string }[],
  call: vi.fn(),
  engine: null as { vaultId: string; call: (capability: string, input: unknown) => Promise<unknown> } | null,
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
vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
  CapabilityError,
  createPlanIntentId: fixture.intent,
  registerExitParticipant: () => () => undefined,
  useEngine: () => fixture.engine,
  useHasCapability: (name: string) => fixture.capabilities.some((c) => c.name === name),
  useDiscoveredCapabilities: () => ({ data: fixture.capabilities }),
  useCapability: (capability: string, input?: { planId: string }) => ({
    data:
      capability === "tasks.list"
        ? [task]
        : capability === "automations.plans.read"
          ? { ...fixture.plans.get(input!.planId), policy: { fieldValues: {}, editableFields: [{ path: "trigger.at" }], allowedOperations: ["update", "delete"] } }
          : { plans: [...fixture.plans.values()], nextCursor: null },
    refetch: fixture.refetch,
  }),
  SourcePlanFields: () => null,
  useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei", lastKnownZone: "Asia/Taipei" }),
  WorkbenchTimeZoneStatus: () => null,
  useModuleIcons: () => ({ automations: true }),
  writeAutomationPlanLink: vi.fn(),
  localExitRequest: () => ({ signal: new AbortController().signal, waitForUser: (p: Promise<boolean>) => p }),
}));
vi.mock("../../../packages/workbench/src/engine-client/react.js", async (original) => ({
  ...(await original<typeof import("../../../packages/workbench/src/engine-client/react.js")>()),
  useEngine: () => fixture.engine,
  useQueryClient: () => ({ invalidateQueries: async () => {} }),
}));
const { TaskFollowUp } = await import("../src/ui/TaskFollowUp.js");
const { MotionProvider } = await import("@huhu/ui");
const { TaskReminderEditor } = await import("../../automations/src/ui/TaskReminderEditor.js");
const { TaskReminderPlans } = await import("../src/ui/TaskReminderPlans.js");
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(node: Element): { render(node: ReactNode): void; unmount(): void };
};

const task = makeTask("task");
let root: ReturnType<typeof createRoot>;
let host: HTMLDivElement;
const render = (writable = true, preference: "reduced" | "full" = "reduced", selected: TaskDto | null = task) =>
  act(async () => root.render(<MotionProvider preference={preference}>{selected ? <TaskReminderPlans key={selected.id} task={selected} writable={writable} onNavigate={fixture.navigate} /> : null}</MotionProvider>));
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

async function fillSchedule(day: string, month = "12", year = "2026") {
  for (const [part, value] of Object.entries({ year, month, day, hour: "09", minute: "30" })) await fillPart(part, value);
}

const planFor = (planId: string, scheduledFor: string): PlanSummary => ({
  planId,
  revision: "rev-1",
  title: `任务提醒：${task.title}`,
  managementKind: "user",
  state: "scheduled",
  scheduleSummary: scheduledFor,
  actionId: "tasks.todo.remind",
  target: { kind: "task", id: task.id },
  intent: "enabled",
  availability: { state: "ready" },
  source: { plugin: "tasks", object: { kind: "task", id: task.id } },
  owner: { scope: "vault", vaultId: "test-vault" },
  nextAt: scheduledFor,
  lastOccurrence: null,
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T00:00:00Z"));
  fixture.engine = { vaultId: "test-vault", call: fixture.call };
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
  fixture.capabilities = ["automations.plans.list", "automations.plans.createUser", "automations.plans.update"].map((name) => ({ name }));
  fixture.call.mockReset();
  fixture.intent.mockReset();
  fixture.navigate.mockReset();
  fixture.refetch.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  removeFakeAnimate();
  vi.unstubAllGlobals();
});

test("2099 年固定时钟下可添加提醒并在上一个弹窗退场时再次打开", async () => {
  vi.setSystemTime(new Date("2099-04-10T04:00:00Z"));
  fixture.intent.mockReturnValue("2099-intent");
  const plan = planFor("reminder-2099", "2099-04-13T01:30:00.000Z");
  fixture.call.mockResolvedValue({ outcome: "completed", plan });
  const animations = installFakeAnimate();
  try {
    await render(true, "full");
    await click(button("添加提醒"));
    const dialog = host.querySelector("dialog")!;
    const time = dialog.querySelector<HTMLElement>(".tasks-reminder-time")!;
    expect(time.closest(".hu-form-primary")).not.toBeNull();
    expect(dialog.querySelector(".hu-form-aside")).toBeNull();
    expect(time.querySelector(".hu-date-description")?.textContent).toBe("Asia/Taipei");
    expect(time.dataset["hasTime"]).toBe("false");
    expect(time.contains(document.activeElement)).toBe(true);
    await fillSchedule("13", "04", "2099");
    expect(time.dataset["hasTime"]).toBe("true");
    await click(button("保存提醒", dialog));
    expect(fixture.call).toHaveBeenCalledWith("automations.plans.createUser", expect.objectContaining({ target: { kind: "task", id: task.id }, trigger: { kind: "once", at: plan.nextAt }, intentId: "2099-intent" }), expect.anything());
    expect(dialog.hasAttribute("data-closing")).toBe(true);
    await click(button("添加提醒"));
    await act(async () => animations.forEach((animation) => animation.finish()));
    expect(host.querySelector("dialog")?.hasAttribute("open")).toBe(true);
    expect(button("保存提醒", host.querySelector("dialog")!).disabled).toBe(true);
  } finally {
    removeFakeAnimate();
  }
});

test("创建时间按全局时区解释，响应丢失用原意图核对，多条提醒共享中心的 planId 与 revision", async () => {
  fixture.intent.mockReturnValueOnce("first").mockReturnValueOnce("second").mockReturnValue("change-intent");
  let lost = true;
  fixture.call.mockImplementation(async (capability: string, input: { intentId: string; trigger: { at: string } }) => {
    expect(capability).toBe("automations.plans.createUser");
    const planId = "plan-" + input.intentId;
    const plan = fixture.plans.get(planId) ?? planFor(planId, input.trigger.at);
    fixture.plans.set(planId, plan);
    if (lost) {
      lost = false;
      throw new Error("响应丢失");
    }
    return { outcome: "completed", plan };
  });
  await render();
  await click(button("添加提醒"));
  await fillSchedule("18");
  await click(button("保存提醒"));
  expect(host.textContent).toContain("响应丢失");
  await click(button("核对原提醒", host.querySelector("dialog")!));
  expect(fixture.call.mock.calls[0]).toEqual(fixture.call.mock.calls[1]);
  expect(fixture.call.mock.calls[0]).toEqual([
    "automations.plans.createUser",
    expect.objectContaining({ target: { kind: "task", id: task.id }, trigger: { kind: "once", at: "2026-12-18T01:30:00.000Z" }, intentId: "first" }),
    { write: true, idempotencyKey: "first" },
  ]);
  expect(fixture.plans.size).toBe(1);

  await click(button("添加提醒"));
  await fillSchedule("19");
  await click(button("保存提醒"));
  expect(fixture.plans.size).toBe(2);
  expect(row("plan-first")).not.toBeNull();
  expect(row("plan-second")).not.toBeNull();

  await click(button(`在中心管理 · 任务提醒：${task.title}`, row("plan-first")));
  expect(fixture.navigate).toHaveBeenCalledWith("automations");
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

test.each(["cancel", "escape", "close"] as const)("未知提醒经 %s 离场并重开，仍能核对原计划", async (entry) => {
  fixture.intent.mockReturnValueOnce("held");
  const animations = installFakeAnimate();
  const saved = planFor("plan-held", "2026-12-18T01:30:00.000Z");
  fixture.call
    .mockImplementationOnce(async () => {
      fixture.plans.set(saved.planId, saved);
      throw new CapabilityError("INTERNAL", "回执丢失", { outcome: "unknown" });
    })
    .mockResolvedValueOnce({ outcome: "completed", plan: saved });
  await render(true, "full");
  await click(button("添加提醒"));
  const dialog = host.querySelector("dialog")!;
  expect(document.activeElement).toBe(dialog.querySelector("[data-segment]"));
  await fillSchedule("18");
  await click(button("保存提醒", dialog));
  expect(dialog.textContent).toContain("回执丢失");
  if (entry === "cancel") await click(button("取消", dialog));
  else if (entry === "close") await click(dialog.querySelector<HTMLButtonElement>('[aria-label="关闭"]')!);
  else await act(async () => dialog.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(dialog.hasAttribute("data-closing")).toBe(true);
  await act(async () => animations.forEach((animation) => animation.finish()));
  expect(host.querySelector("dialog")).toBeNull();
  expect(button("添加提醒")).toBeUndefined();
  await click(button("核对原提醒"));
  const reopened = host.querySelector("dialog")!;
  expect(reopened.textContent).toContain("原提醒");
  expect(document.activeElement).toBe(button("取消", reopened));
  await click(button("核对原提醒", reopened));
  expect(fixture.call.mock.calls[0]).toEqual(fixture.call.mock.calls[1]);
  expect(fixture.intent).toHaveBeenCalledOnce();
  expect(fixture.plans.size).toBe(1);
  await act(async () => animations.forEach((animation) => animation.finish()));
  expect(button("添加提醒")).toBeDefined();
});

test.each(["close", "switch"] as const)("详情 %s 后重开，仍使用同一任务的未知提醒意图", async (transition) => {
  fixture.intent.mockReturnValueOnce("original");
  const saved = planFor("task-reminder-original", "2026-12-18T01:30:00.000Z");
  fixture.call
    .mockImplementationOnce(async () => {
      fixture.plans.set(saved.planId, saved);
      throw new Error("回执丢失");
    })
    .mockResolvedValueOnce({ outcome: "completed", plan: saved });
  await render();
  await click(button("添加提醒"));
  await fillSchedule("18");
  await click(button("保存提醒", host.querySelector("dialog")!));
  await render(true, "reduced", transition === "close" ? null : makeTask("other"));
  expect(button("核对原提醒")).toBeUndefined();
  if (transition === "switch") expect(button("添加提醒")).toBeDefined();
  await render();
  await click(button("核对原提醒"));
  await click(button("核对原提醒", host.querySelector("dialog")!));
  expect(fixture.call.mock.calls[0]).toEqual(fixture.call.mock.calls[1]);
  expect(fixture.intent).toHaveBeenCalledOnce();
  expect(fixture.plans.size).toBe(1);
  expect(button("添加提醒")).toBeDefined();
});

test("详情在原请求尚未结算时重挂，结算前不能从待核对入口重复创建", async () => {
  const response = deferred<{ outcome: "completed"; plan: PlanSummary }>();
  fixture.intent.mockReturnValueOnce("pending");
  fixture.call.mockReturnValueOnce(response.promise);
  await render();
  await click(button("添加提醒"));
  await fillSchedule("18");
  await click(button("保存提醒", host.querySelector("dialog")!));
  await render(true, "reduced", null);
  await render();
  expect(button("核对原提醒").disabled).toBe(true);
  await click(button("核对原提醒"));
  expect(host.querySelector("dialog")).toBeNull();
  await act(async () => response.resolve({ outcome: "completed", plan: planFor("task-reminder-pending", "2026-12-18T01:30:00.000Z") }));
  expect(button("添加提醒").disabled).toBe(false);
  expect(fixture.call).toHaveBeenCalledOnce();
});

test("已过和恰好到达的绝对时间不可保存启用提醒", async () => {
  vi.setSystemTime(new Date("2026-12-18T01:30:00Z"));
  await render();
  await click(button("添加提醒"));
  const dialog = host.querySelector("dialog")!;
  await fillSchedule("17");
  expect(button("保存提醒", dialog).disabled).toBe(true);
  expect(dialog.textContent).toContain("请选择未来时刻");
  await fillPart("day", "18");
  expect(button("保存提醒", dialog).disabled).toBe(true);
  await fillPart("day", "19");
  expect(button("保存提醒", dialog).disabled).toBe(false);
  vi.setSystemTime(new Date("2026-12-19T01:30:01Z"));
  await click(button("保存提醒", dialog));
  expect(fixture.call).not.toHaveBeenCalled();
  expect(dialog.textContent).toContain("请选择未来时刻");
});

test("未知提醒到时后按同一意图核对原计划", async () => {
  fixture.intent.mockReturnValueOnce("late");
  fixture.call.mockRejectedValueOnce(new Error("响应中断")).mockResolvedValueOnce({ outcome: "completed", plan: planFor("task-reminder-late", "2026-12-18T01:30:00.000Z") });
  await render();
  await click(button("添加提醒"));
  await fillSchedule("18");
  await click(button("保存提醒", host.querySelector("dialog")!));
  await click(button("取消", host.querySelector("dialog")!));
  vi.setSystemTime(new Date("2026-12-18T02:00:00Z"));
  await click(button("核对原提醒"));
  await click(button("核对原提醒", host.querySelector("dialog")!));
  expect(fixture.call.mock.calls[1]).toEqual(fixture.call.mock.calls[0]);
  expect(host.querySelector("dialog")).toBeNull();
  expect(fixture.intent).toHaveBeenCalledOnce();
  expect(fixture.call.mock.calls.map(([capability]) => capability)).toEqual(["automations.plans.createUser", "automations.plans.createUser"]);
});

test("引擎确认到期提醒未创建后退出核对，可重新填写有效时间", async () => {
  fixture.intent.mockReturnValueOnce("missing").mockReturnValueOnce("replacement");
  fixture.call
    .mockRejectedValueOnce(new Error("连接中断"))
    .mockRejectedValueOnce(new Error("引擎尚未到原提醒时间"))
    .mockResolvedValueOnce({ outcome: "not-accepted", error: { kind: "invalid" } })
    .mockResolvedValueOnce({ outcome: "completed", plan: planFor("task-reminder-replacement", "2026-12-19T01:30:00.000Z") });
  await render();
  await click(button("添加提醒"));
  const dialog = host.querySelector("dialog")!;
  await fillSchedule("18");
  await click(button("保存提醒", dialog));
  vi.setSystemTime(new Date("2026-12-18T02:00:00Z"));
  await click(button("核对原提醒", dialog));
  expect(button("核对原提醒", dialog)).toBeDefined();
  expect(dialog.querySelector('[role="alert"]')?.textContent).toContain("引擎尚未到原提醒时间");
  await click(button("核对原提醒", dialog));
  expect(dialog.querySelector('[role="alert"]')?.textContent).toContain("原提醒未创建");
  expect(button("核对原提醒", dialog)).toBeUndefined();
  expect(fixture.intent).toHaveBeenCalledOnce();
  await fillPart("day", "19");
  expect(dialog.textContent).not.toContain("原提醒未创建");
  expect(button("保存提醒", dialog).disabled).toBe(false);
  await click(button("保存提醒", dialog));
  expect(host.querySelector("dialog")).toBeNull();
  expect(fixture.call.mock.calls[3]?.[1]).toMatchObject({ intentId: "replacement", trigger: { kind: "once", at: "2026-12-19T01:30:00.000Z" } });
});

test("自动化中心复用同一意图核对，明确以暂停状态创建", async () => {
  fixture.intent.mockReturnValueOnce("center");
  fixture.call.mockRejectedValueOnce(new CapabilityError("UNAUTHENTICATED", "需重新连接")).mockResolvedValueOnce({ outcome: "completed", plan: planFor("task-reminder-center", "2026-12-18T01:30:00.000Z") });
  const saved = vi.fn();
  await act(async () =>
    root.render(
      <MotionProvider preference="reduced">
        <TaskReminderEditor onClose={vi.fn()} onSaved={saved} registerLeaveGuard={undefined} />
      </MotionProvider>,
    ),
  );
  const dialog = host.querySelector("dialog")!;
  const select = dialog.querySelector("select")!;
  await act(async () => {
    select.value = task.id;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await fillSchedule("18");
  await click(button("保存提醒", dialog));
  expect(button("取消", dialog).disabled).toBe(true);
  await click(button("核对原请求", dialog));
  expect(fixture.intent).toHaveBeenCalledOnce();
  expect(fixture.call.mock.calls[0]).toEqual(fixture.call.mock.calls[1]);
  expect(fixture.call.mock.calls[0]![1]).toMatchObject({ target: { kind: "task", id: task.id }, intent: "paused", intentId: "center" });
  expect(saved).toHaveBeenCalledExactlyOnceWith("task-reminder-center");
});

test("跟进面板在只读时仅允许返回原计划，改期与取消使用打开时的原修订", async () => {
  const original = planFor("follow-plan", "2026-12-17T01:30:00.000Z");
  fixture.plans.set(original.planId, original);
  fixture.call.mockResolvedValue({ outcome: "completed", plan: original });
  const show = async (readOnly: boolean) =>
    act(() =>
      root.render(
        <MotionProvider preference="reduced">
          <TaskFollowUp task={{ ...task, readOnly }} onNavigate={fixture.navigate} />
        </MotionProvider>,
      ),
    );
  await show(true);
  expect(button("管理原跟进计划")).toBeDefined();
  for (const label of ["改期", "取消跟进", "安排一次性跟进"]) expect(button(label)).toBeUndefined();
  expect(fixture.call).not.toHaveBeenCalled();
  await show(false);
  await click(button("改期"));
  await fillSchedule("18");
  await click(button("保存跟进"));
  expect(fixture.call.mock.calls[0]).toMatchObject(["automations.plans.update", { planId: original.planId, expectedRevision: "rev-1", patch: { "trigger.at": "2026-12-18T01:30:00.000Z" } }, { write: true }]);
  await click(button("取消跟进"));
  fixture.plans.set(original.planId, { ...original, revision: "rev-2" });
  await show(false);
  await click(button("确认取消"));
  expect(fixture.call.mock.calls[1]).toMatchObject(["automations.plans.delete", { planId: original.planId, expectedRevision: "rev-1" }, { write: true }]);
});
