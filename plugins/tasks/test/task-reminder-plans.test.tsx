// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { AutomationPlanSummarySchema, TaskDto } from "@huhu/contracts";
import { CapabilityError, type ModuleEntryIntent } from "@huhu/workbench";
import {
  bindOpenRequestSource,
  discardPendingOpenRequests,
} from "../../../packages/workbench/src/state/open-request.js";
import { createUiStore, registerModuleLeaveGuard } from "../../../packages/workbench/src/state/ui-store.js";
import type { z } from "zod";
type PlanSummary = z.infer<typeof AutomationPlanSummarySchema>;
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate } from "../../../packages/ui/test/fake-animate.js";
import { deferred, makeTask } from "./ui-task-fixture.js";

const fixture = vi.hoisted(() => ({
  zone: "Asia/Taipei" as string | null,
  plans: new Map<string, PlanSummary>(),
  planListState: "ready" as "ready" | "loading" | "failed",
  capabilities: [] as { name: string }[],
  call: vi.fn(),
  engine: null as { vaultId: string; call: (capability: string, input: unknown) => Promise<unknown> } | null,
  intent: vi.fn(),
  refetch: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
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
          ? {
              ...fixture.plans.get(input!.planId),
              policy: {
                fixedFields: [],
                fieldValues: { "trigger.kind": { safeValue: "once" } },
                editableFields: [{ path: "trigger.at" }],
                allowedOperations: ["update", "delete"],
              },
            }
          : fixture.planListState === "ready"
            ? { plans: [...fixture.plans.values()], nextCursor: null }
            : undefined,
    ...(capability === "automations.plans.list" && fixture.planListState === "failed"
      ? { error: new Error("提醒列表读取故障") }
      : {}),
    refetch: fixture.refetch,
  }),
  useWorkbenchTimeZone: () => ({ zone: fixture.zone, lastKnownZone: fixture.zone ?? "Asia/Taipei" }),
  WorkbenchTimeZoneStatus: () => null,
  useModuleIcons: () => ({ automations: true }),
  localExitRequest: () => ({ signal: new AbortController().signal, waitForUser: (p: Promise<boolean>) => p }),
}));
vi.mock("@huhu/workbench/automation-plan-fields", async (original) => ({
  ...(await original<typeof import("@huhu/workbench/automation-plan-fields")>()),
  SourcePlanFields: () => null,
}));
vi.mock("../../../packages/workbench/src/engine-client/react.js", async (original) => ({
  ...(await original<typeof import("../../../packages/workbench/src/engine-client/react.js")>()),
  useEngine: () => fixture.engine,
  useQueryClient: () => ({ invalidateQueries: async () => {} }),
}));
const { registerTaskDetailSession } = await import("../src/ui/detail-draft.js");
const { TaskFollowUp } = await import("../src/ui/TaskFollowUp.js");
const { MotionProvider } = await import("@huhu/ui");
const { TaskReminderEditor } = await import("../../automations/src/ui/TaskReminderEditor.js");
const { TaskReminderPlans, reminderSchedule } = await import("../src/ui/TaskReminderPlans.js");
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(node: Element): { render(node: ReactNode): void; unmount(): void };
};

const task = makeTask("task");
let root: ReturnType<typeof createRoot>;
let host: HTMLDivElement;
const trigger = () => host.querySelector<HTMLButtonElement>('[data-testid="task-reminders"]')!;
const panel = () => document.querySelector<HTMLElement>('[data-testid="detail-reminders"]')!;
const render = async (writable = true, preference: "reduced" | "full" = "reduced", selected: TaskDto | null = task) => {
  await act(async () =>
    root.render(
      <MotionProvider preference={preference}>
        {selected ? (
          <TaskReminderPlans key={selected.id} task={selected} writable={writable} onNavigate={fixture.navigate} />
        ) : null}
      </MotionProvider>,
    ),
  );
  if (selected && trigger().getAttribute("aria-expanded") !== "true") await click(trigger());
};
const buttons = (within: ParentNode = document) => [...within.querySelectorAll<HTMLButtonElement>("button")];
const button = (label: string, within?: ParentNode) =>
  buttons(within).find((entry) => entry.textContent?.trim() === label)!;
const click = (target: HTMLElement) => act(async () => target.click());
const row = (id: string) => document.querySelector<HTMLElement>(`[data-plan-id="${id}"]`)!;

async function fillPart(part: string, value: string) {
  const segment = document.querySelector<HTMLElement>(`[data-segment="${part}"]`)!;
  await act(() => segment.focus());
  for (const digit of value) {
    await act(() =>
      segment.dispatchEvent(
        new InputEvent("beforeinput", { data: digit, inputType: "insertText", bubbles: true, cancelable: true }),
      ),
    );
  }
}

async function fillSchedule(day: string, month = "12", year = "2026") {
  for (const [part, value] of Object.entries({ year, month, day, hour: "09", minute: "30" }))
    await fillPart(part, value);
}

const planFor = (planId: string, scheduledFor: string): PlanSummary => ({
  planId,
  revision: "rev-1",
  title: `任务提醒：${task.title}`,
  managementKind: "user",
  state: "scheduled",
  scheduleSummary: "一次性 · 12月18日 09:30",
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
  fixture.zone = "Asia/Taipei";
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
  fixture.planListState = "ready";
  fixture.capabilities = ["automations.plans.list", "automations.plans.createUser", "automations.plans.update"].map(
    (name) => ({ name }),
  );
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

test("0 和 21 项提醒含暂停项，删除须确认，取消回到列表", async () => {
  await render();
  expect(trigger().textContent).toContain("0 个计划");
  expect(button("添加提醒")).toBeDefined();
  fixture.capabilities.push({ name: "automations.plans.delete" });
  for (let i = 0; i < 21; i++)
    fixture.plans.set(String(i), { ...planFor(String(i), "2099-04-13T01:30:00Z"), intent: i ? "enabled" : "paused" });
  await render();
  expect(trigger().textContent).toContain("21 个计划");
  expect(row("0").textContent).toContain("已暂停");
  expect(row("20")).toBeTruthy();
  await click(row("20").querySelector<HTMLButtonElement>('[aria-label="删除提醒"]')!);
  expect(document.activeElement).toBe(button("取消"));
  await click(button("取消"));
  expect(fixture.call).not.toHaveBeenCalled();
});
test("暂停和删除使用列表修订，删除最后一条后仍能添加", async () => {
  fixture.capabilities.push(
    { name: "automations.plans.pause" },
    { name: "automations.plans.resume" },
    { name: "automations.plans.delete" },
  );
  const original = planFor("only", "2099-02-02T01:30:00Z");
  fixture.plans.set(original.planId, original);
  fixture.call.mockImplementation(async (name, input) => {
    if (name === "automations.plans.pause") {
      expect(input).toMatchObject({ planId: "only", expectedRevision: "rev-1" });
      fixture.plans.set(original.planId, { ...original, revision: "rev-2", intent: "paused", state: "paused" });
    } else if (name === "automations.plans.delete") {
      expect(input).toMatchObject({ planId: "only", expectedRevision: "rev-2" });
      fixture.plans.clear();
    }
    return { outcome: "completed", plan: original };
  });
  await render();
  await click(row("only").querySelector<HTMLButtonElement>('[role="switch"]')!);
  expect(row("only").textContent).toContain("已暂停");
  await click(row("only").querySelector<HTMLButtonElement>('[aria-label="删除提醒"]')!);
  await click(button("确认删除"));
  expect(fixture.call).toHaveBeenCalledTimes(2);
  expect(trigger().textContent).toContain("0 个计划");
  expect(button("添加提醒")).toBeDefined();
});
test("每周提醒按资料库日期决定星期，每日不附带星期", () => {
  expect(reminderSchedule("2026-12-18T17:30:00Z", "weekly", "Asia/Taipei")).toEqual({
    kind: "calendar",
    frequency: "weekly",
    time: "01:30",
    startOn: "2026-12-19",
    weekdays: [6],
  });
  expect(reminderSchedule("2026-12-18T17:30:00Z", "daily", "America/New_York")).toEqual({
    kind: "calendar",
    frequency: "daily",
    time: "12:30",
    startOn: "2026-12-18",
  });
});
test.each(["只读", "撤销创建", "撤销改期", "更换时区", "时区暂缺"])(
  "B13 %s 后冻结未保存的提醒，恢复原权限与时区后继续编辑",
  async (change) => {
    const original = planFor("existing", "2026-12-17T01:30:00.000Z");
    const updating = change === "撤销改期";
    if (updating) fixture.plans.set(original.planId, original);
    const capabilities = fixture.capabilities;
    fixture.intent.mockReturnValue("draft-intent");
    fixture.call.mockResolvedValue({ outcome: "completed", plan: original });
    await render();
    if (updating) {
      await click(row(original.planId).querySelector<HTMLButtonElement>('[aria-label="编辑提醒"]')!);
      await fillPart("day", "18");
    } else {
      await click(button("添加提醒"));
      await fillSchedule("18");
    }
    const save = () => button(updating ? "应用更改" : "保存提醒");
    const clock = () => panel().querySelector<HTMLButtonElement>("[data-date-trigger]")!;
    const rule = () => panel().querySelector<HTMLSelectElement>('select[aria-label="重复规则"]')!;
    const value = (part: string) => panel().querySelector(`[data-segment="${part}"]`)?.getAttribute("aria-valuenow");
    expect(save().disabled).toBe(false);
    if (change === "更换时区") fixture.zone = "America/New_York";
    if (change === "时区暂缺") fixture.zone = null;
    if (change.startsWith("撤销"))
      fixture.capabilities = capabilities.filter(({ name }) => !name.endsWith(updating ? ".update" : ".createUser"));
    await render(change !== "只读");
    expect(clock().disabled).toBe(true);
    expect(rule().disabled).toBe(true);
    expect(save().disabled).toBe(true);
    expect([value("day"), value("hour"), value("minute")]).toEqual(["18", "9", "30"]);
    await fillPart("minute", "45");
    await act(() => {
      rule().value = "weekly";
      rule().dispatchEvent(new Event("change", { bubbles: true }));
    });
    await click(save());
    expect(fixture.call).not.toHaveBeenCalled();
    fixture.zone = "Asia/Taipei";
    fixture.capabilities = capabilities;
    await render();
    expect(clock().disabled).toBe(false);
    expect(rule().disabled).toBe(false);
    expect(rule().value).toBe("once");
    expect([value("day"), value("hour"), value("minute")]).toEqual(["18", "9", "30"]);
    await fillPart("minute", "31");
    await click(save());
    expect(fixture.call).toHaveBeenCalledOnce();
    const at = "2026-12-18T01:31:00.000Z";
    expect(fixture.call.mock.calls[0]!.slice(0, 2)).toMatchObject(
      updating
        ? [
            "automations.plans.update",
            { planId: original.planId, expectedRevision: original.revision, patch: { "trigger.at": at } },
          ]
        : ["automations.plans.createUser", { trigger: { kind: "once", at } }],
    );
  },
);

test("2099 年新建成功返回同一浮层，可再次添加", async () => {
  vi.setSystemTime(new Date("2099-04-10T04:00:00Z"));
  fixture.intent.mockReturnValue("2099-intent");
  const plan = planFor("reminder-2099", "2099-04-13T01:30:00.000Z");
  fixture.call.mockResolvedValue({ outcome: "completed", plan });
  await render();
  await click(button("添加提醒"));
  await fillSchedule("13", "04", "2099");
  await click(button("保存提醒"));
  expect(fixture.call).toHaveBeenCalledWith(
    "automations.plans.createUser",
    expect.objectContaining({ trigger: { kind: "once", at: plan.nextAt } }),
    expect.anything(),
  );
  await click(button("添加提醒"));
  expect(button("保存提醒").disabled).toBe(true);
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
  expect(panel().textContent).toContain("响应丢失");
  await click(button("核对原提醒", panel()));
  expect(fixture.call.mock.calls[0]).toEqual(fixture.call.mock.calls[1]);
  expect(fixture.call.mock.calls[0]).toEqual([
    "automations.plans.createUser",
    expect.objectContaining({
      target: { kind: "task", id: task.id },
      trigger: { kind: "once", at: "2026-12-18T01:30:00.000Z" },
      intentId: "first",
    }),
    { write: true, idempotencyKey: "first" },
  ]);
  expect(fixture.plans.size).toBe(1);

  await click(button("添加提醒"));
  await fillSchedule("19");
  await click(button("保存提醒"));
  expect(fixture.plans.size).toBe(2);
  expect(row("plan-first")).not.toBeNull();
  expect(row("plan-second")).not.toBeNull();
  await click(panel().querySelector<HTMLButtonElement>('[aria-label="在自动化中查看"]')!);
  expect(fixture.navigate).toHaveBeenCalledWith("automations", undefined, expect.any(Object));
});

test.each(["提醒", "跟进"])("%s入口等离场许可，拒绝、换计划、撤权或换连接后都不改地址", async (kind) => {
  const ui = createUiStore({ activeModule: "tasks", openTabs: ["tasks"] });
  const original = location.href;
  let gate = deferred<boolean>();
  const release = registerModuleLeaveGuard(ui, "tasks", () => gate.promise);
  let unbind = bindOpenRequestSource(fixture.engine!, () => true);
  fixture.navigate.mockImplementation((id: string, _section?: string, entry?: ModuleEntryIntent) =>
    ui.getState().openModule(id, entry),
  );
  async function show(planId: string) {
    fixture.plans.clear();
    fixture.plans.set(planId, planFor(planId, "2099-12-18T01:30:00.000Z"));
    if (kind === "提醒") return render(false);
    await act(async () =>
      root.render(
        <MotionProvider preference="reduced">
          <TaskFollowUp task={{ ...task, readOnly: true }} onNavigate={fixture.navigate} />
        </MotionProvider>,
      ),
    );
  }
  const open = () =>
    click(
      kind === "提醒"
        ? panel().querySelector<HTMLButtonElement>('[aria-label="在自动化中查看"]')!
        : button("管理原跟进计划"),
    );
  try {
    await show("first");
    const detail = deferred<boolean>();
    const detach = registerTaskDetailSession(fixture.engine!, {
      taskId: task.id,
      leave: () => detail.promise,
      flush: async () => task,
      freeze: () => null,
    });
    try {
      await open();
      discardPendingOpenRequests(fixture.engine!, "tasks");
      await act(async () => detail.resolve(true));
      expect(fixture.navigate).not.toHaveBeenCalled();
      expect(location.href).toBe(original);
    } finally {
      detach();
    }
    for (const change of ["拒绝", "换计划", "撤权", "换连接", "允许"]) {
      gate = deferred<boolean>();
      fixture.navigate.mockClear();
      await open();
      expect(fixture.navigate).toHaveBeenCalledExactlyOnceWith("automations", undefined, expect.any(Object));
      expect(location.href).toBe(original);
      if (change === "换计划") await show("second");
      if (change === "撤权") discardPendingOpenRequests(fixture.engine!, "automations");
      if (change === "换连接") {
        fixture.engine = { ...fixture.engine! };
        await show("second");
        unbind();
        unbind = bindOpenRequestSource(fixture.engine, () => true);
      }
      gate.resolve(change !== "拒绝");
      const accepted = change === "允许";
      expect(await fixture.navigate.mock.results[0]!.value).toBe(accepted);
      expect(ui.getState().activeModule).toBe(accepted ? "automations" : "tasks");
      if (!accepted) expect(location.href).toBe(original);
    }
    const url = new URL(location.href);
    expect(url.searchParams.get("automation-vault")).toBe("test-vault");
    expect(url.searchParams.get("automation-plan")).toBe("second");
  } finally {
    gate.resolve(false);
    unbind();
    release();
    history.replaceState(history.state, "", original);
  }
});

test("自动化缺失时显示原因；读取现有计划可用但写入受限时仍提供中心入口", async () => {
  fixture.capabilities = [];
  await render();
  expect(panel().textContent).toContain("自动化计划不可用");
  expect(button("添加提醒")).toBeUndefined();
  expect(fixture.call).not.toHaveBeenCalled();

  fixture.capabilities = [{ name: "automations.plans.list" }];
  fixture.plans.set("existing", planFor("existing", "2026-12-18T01:30:00.000Z"));
  await render();
  expect(panel().textContent).toContain("自动化计划能力受限");
  expect(row("existing")).not.toBeNull();
  expect(button("暂停", row("existing"))).toBeUndefined();
  await render(false);
  expect(panel().querySelector('[aria-label="在自动化中查看"]')).toBeTruthy();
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
  const dialog = panel();
  expect(document.activeElement).toBe(dialog.querySelector("[data-segment]"));
  await fillSchedule("18");
  await click(button("保存提醒", dialog));
  expect(dialog.textContent).toContain("回执丢失");
  if (entry === "cancel") await click(button("返回", dialog));
  else {
    if (entry === "close") await click(dialog.querySelector<HTMLButtonElement>('[aria-label="关闭提醒"]')!);
    else
      await act(async () =>
        dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
      );
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    await act(async () => animations.forEach((animation) => animation.finish()));
    await click(trigger());
  }
  expect(button("添加提醒")).toBeUndefined();
  await click(button("核对原提醒"));
  const reopened = panel();
  expect(reopened.textContent).toContain("原提醒");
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
  await click(button("保存提醒", panel()));
  await render(true, "reduced", transition === "close" ? null : makeTask("other"));
  expect(button("核对原提醒")).toBeUndefined();
  if (transition === "switch") expect(button("添加提醒")).toBeDefined();
  await render();
  await click(button("核对原提醒"));
  await click(button("核对原提醒", panel()));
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
  await click(button("保存提醒", panel()));
  await render(true, "reduced", null);
  await render();
  expect(button("核对原提醒").disabled).toBe(true);
  await click(button("核对原提醒"));
  expect(panel().querySelector(".tasks-reminder-form")).toBeNull();
  await act(async () =>
    response.resolve({ outcome: "completed", plan: planFor("task-reminder-pending", "2026-12-18T01:30:00.000Z") }),
  );
  expect(button("添加提醒").disabled).toBe(false);
  expect(fixture.call).toHaveBeenCalledOnce();
});

test("已过和恰好到达的绝对时间不可保存启用提醒", async () => {
  vi.setSystemTime(new Date("2026-12-18T01:30:00Z"));
  await render();
  await click(button("添加提醒"));
  const dialog = panel();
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
  fixture.call
    .mockRejectedValueOnce(new Error("响应中断"))
    .mockResolvedValueOnce({ outcome: "completed", plan: planFor("task-reminder-late", "2026-12-18T01:30:00.000Z") });
  await render();
  await click(button("添加提醒"));
  await fillSchedule("18");
  await click(button("保存提醒", panel()));
  await click(button("返回", panel()));
  vi.setSystemTime(new Date("2026-12-18T02:00:00Z"));
  await click(button("核对原提醒"));
  await click(button("核对原提醒", panel()));
  expect(fixture.call.mock.calls[1]).toEqual(fixture.call.mock.calls[0]);
  expect(panel().querySelector(".tasks-reminder-form")).toBeNull();
  expect(fixture.intent).toHaveBeenCalledOnce();
  expect(fixture.call.mock.calls.map(([capability]) => capability)).toEqual([
    "automations.plans.createUser",
    "automations.plans.createUser",
  ]);
});

test("引擎确认到期提醒未创建后退出核对，可重新填写有效时间", async () => {
  fixture.intent.mockReturnValueOnce("missing").mockReturnValueOnce("replacement");
  fixture.call
    .mockRejectedValueOnce(new Error("连接中断"))
    .mockRejectedValueOnce(new Error("引擎尚未到原提醒时间"))
    .mockResolvedValueOnce({ outcome: "not-accepted", error: { kind: "invalid" } })
    .mockResolvedValueOnce({
      outcome: "completed",
      plan: planFor("task-reminder-replacement", "2026-12-19T01:30:00.000Z"),
    });
  await render();
  await click(button("添加提醒"));
  const dialog = panel();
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
  expect(panel().querySelector(".tasks-reminder-form")).toBeNull();
  expect(fixture.call.mock.calls[3]?.[1]).toMatchObject({
    intentId: "replacement",
    trigger: { kind: "once", at: "2026-12-19T01:30:00.000Z" },
  });
});

test("自动化中心复用同一意图核对，明确以暂停状态创建", async () => {
  fixture.intent.mockReturnValueOnce("center");
  fixture.call
    .mockRejectedValueOnce(new CapabilityError("UNAUTHENTICATED", "需重新连接"))
    .mockResolvedValueOnce({ outcome: "completed", plan: planFor("task-reminder-center", "2026-12-18T01:30:00.000Z") });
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
  expect(fixture.call.mock.calls[0]![1]).toMatchObject({
    target: { kind: "task", id: task.id },
    intent: "paused",
    intentId: "center",
  });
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
  expect(fixture.call.mock.calls[0]).toMatchObject([
    "automations.plans.update",
    { planId: original.planId, expectedRevision: "rev-1", patch: { "trigger.at": "2026-12-18T01:30:00.000Z" } },
    { write: true },
  ]);
  await click(button("取消跟进"));
  fixture.plans.set(original.planId, { ...original, revision: "rev-2" });
  await show(false);
  await click(button("确认取消"));
  expect(fixture.call.mock.calls[1]).toMatchObject([
    "automations.plans.delete",
    { planId: original.planId, expectedRevision: "rev-1" },
    { write: true },
  ]);
});

test("提醒真实浮层以同一正文区展示加载、失败重试和空态，保留外层头部", async () => {
  fixture.planListState = "loading";
  await render();
  const surface = panel().closest<HTMLElement>(".hu-anchored-surface")!;
  expect(surface.hasAttribute("data-task-reminder-surface")).toBe(true);
  const body = panel().querySelector<HTMLElement>(".tasks-reminder-body")!;
  expect(body).toBeTruthy();
  expect(body.contains(panel().querySelector("header"))).toBe(false);
  expect(body.querySelector('[role="status"]')?.textContent).toContain("正在读取提醒");
  expect(button("添加提醒", body)).toBeUndefined();
  fixture.planListState = "failed";
  await render();
  expect(body.querySelector('[role="alert"]')?.textContent).toContain("提醒列表读取故障");
  await click(button("重新读取", body));
  expect(fixture.refetch).toHaveBeenCalledOnce();
  fixture.planListState = "ready";
  await render();
  expect(body.textContent).toContain("还没有提醒计划");
  expect(button("添加提醒", body)).toBeDefined();
  expect(fixture.call).not.toHaveBeenCalled();
});

test("提醒删除取消回原删除键、成功回相邻可用键，正文滚动保持而计划操作仅执行一次", async () => {
  fixture.capabilities.push({ name: "automations.plans.delete" });
  for (const id of ["before", "middle", "after"]) fixture.plans.set(id, planFor(id, "2099-04-13T01:30:00Z"));
  fixture.call.mockImplementation(async (name, input) => {
    expect(name).toBe("automations.plans.delete");
    expect(input).toMatchObject({ planId: "middle", expectedRevision: "rev-1" });
    fixture.plans.delete("middle");
    return { outcome: "completed", plan: planFor("middle", "2099-04-13T01:30:00Z") };
  });
  await render();
  const scroll = panel().querySelector<HTMLElement>(".tasks-reminder-body")!;
  scroll.scrollTop = 86;
  const remove = (id: string) => row(id).querySelector<HTMLButtonElement>('[aria-label="删除提醒"]')!;
  await click(remove("middle"));
  expect(document.activeElement).toBe(button("取消", panel()));
  await click(button("取消", panel()));
  expect(document.activeElement).toBe(remove("middle"));
  expect(scroll.scrollTop).toBe(86);
  expect(fixture.call).not.toHaveBeenCalled();
  await click(remove("middle"));
  await click(button("确认删除", panel()));
  expect(row("middle")).toBeNull();
  expect(document.activeElement).toBe(remove("after"));
  expect(fixture.call).toHaveBeenCalledOnce();
});

test("断续显示的已知长排期可查看完整文字，关闭提醒恢复原触发者", async () => {
  const summary = "不可见详细排期的长中文提醒：" + "观测窗口及长名称".repeat(20);
  fixture.capabilities = [{ name: "automations.plans.list" }];
  fixture.plans.set("masked", {
    ...planFor("masked", "2099-04-13T01:30:00Z"),
    scheduleSummary: summary,
    nextAt: null,
  });
  await render(false);
  const text = row("masked").querySelector("time")!;
  expect(text.textContent).toBe(summary);
  expect(text.title).toBe(summary);
  const close = panel().querySelector<HTMLButtonElement>('[aria-label="关闭提醒"]')!;
  await act(() => close.focus());
  await click(close);
  expect(trigger().getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger());
  expect(fixture.call).not.toHaveBeenCalled();
});

test("真实保存中的 Esc 不关闭提醒、不将焦点移出；结算后再 Esc 正常只关闭外层且只写一次", async () => {
  const response = deferred<{ outcome: "completed"; plan: PlanSummary }>();
  fixture.intent.mockReturnValueOnce("busy-escape");
  fixture.call.mockReturnValueOnce(response.promise);
  await render();
  await click(button("添加提醒"));
  await fillSchedule("18");
  await click(button("保存提醒", panel()));
  const surface = panel().closest<HTMLElement>(".hu-anchored-surface")!;
  await act(() => surface.focus());
  expect(document.activeElement).toBe(surface);
  const busyEscape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  await act(() => surface.dispatchEvent(busyEscape));
  expect(busyEscape.defaultPrevented).toBe(true);
  expect(trigger().getAttribute("aria-expanded")).toBe("true");
  expect(document.activeElement).toBe(surface);
  expect(panel().querySelector(".tasks-reminder-form")).not.toBeNull();
  expect(fixture.call).toHaveBeenCalledOnce();
  const saved = planFor("busy-escape", "2026-12-18T01:30:00.000Z");
  fixture.plans.set(saved.planId, saved);
  await act(async () => response.resolve({ outcome: "completed", plan: saved }));
  const add = button("添加提醒", panel());
  expect(row(saved.planId)).toBeTruthy();
  expect(document.activeElement).toBe(add);
  await act(() => add.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
  expect(trigger().getAttribute("aria-expanded")).toBe("false");
  expect(document.querySelector('[data-testid="detail-reminders"]')).toBeNull();
  expect(document.activeElement).toBe(trigger());
  expect(fixture.call).toHaveBeenCalledOnce();
  expect(fixture.intent).toHaveBeenCalledOnce();
});

test("保存中拒绝 Esc 后断线仍能逐层关闭并重新核对原提醒，绝不重复提交", async () => {
  const failure = deferred<{ outcome: "completed"; plan: PlanSummary }>();
  fixture.intent.mockReturnValueOnce("busy-disconnect");
  fixture.call.mockReturnValueOnce(failure.promise);
  await render();
  await click(button("添加提醒"));
  await fillSchedule("18");
  await click(button("保存提醒", panel()));
  const surface = panel().closest<HTMLElement>(".hu-anchored-surface")!;
  await act(() => surface.focus());
  await act(() =>
    surface.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
  );
  expect(document.activeElement).toBe(surface);
  expect(trigger().getAttribute("aria-expanded")).toBe("true");
  await act(async () => failure.reject(new Error("连接中断")));
  expect(panel().textContent).toContain("连接中断");
  const retry = button("核对原提醒", panel());
  expect(retry.disabled).toBe(false);
  await act(() => retry.focus());
  await act(() =>
    retry.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
  );
  expect(trigger().getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger());
  expect(fixture.call).toHaveBeenCalledOnce();
  await click(trigger());
  await click(button("核对原提醒", panel()));
  expect(panel().querySelector(".tasks-reminder-form")).not.toBeNull();
  expect(fixture.call).toHaveBeenCalledOnce();
  expect(fixture.intent).toHaveBeenCalledOnce();
});

test("列表撤权时不保留计划摘要或确认删除，恢复后必须重新选择", async () => {
  fixture.capabilities.push({ name: "automations.plans.delete" });
  const existing = planFor("held", "2099-02-02T01:30:00Z");
  fixture.plans.set(existing.planId, existing);
  await render();
  await click(row(existing.planId).querySelector<HTMLButtonElement>('[aria-label="删除提醒"]')!);
  expect(panel().textContent).toContain(existing.scheduleSummary);
  fixture.capabilities = fixture.capabilities.filter(({ name }) => name !== "automations.plans.list");
  await render();
  expect(panel().textContent).not.toContain(existing.scheduleSummary);
  expect(button("确认删除")).toBeUndefined();
  fixture.capabilities.push({ name: "automations.plans.list" });
  await render();
  expect(button("确认删除")).toBeUndefined();
  expect(row(existing.planId)).toBeTruthy();
  expect(fixture.call).not.toHaveBeenCalled();
});

test("单次提醒待核对期间失去创建能力，恢复后才可按原意图核对", async () => {
  fixture.intent.mockReturnValueOnce("held");
  fixture.call.mockRejectedValueOnce(new Error("响应中断")).mockResolvedValueOnce({
    outcome: "completed",
    plan: planFor("confirmed", "2026-12-18T01:30:00.000Z"),
  });
  await render();
  await click(button("添加提醒"));
  await fillSchedule("18");
  await click(button("保存提醒", panel()));
  fixture.capabilities = fixture.capabilities.filter(({ name }) => name !== "automations.plans.createUser");
  await render();
  expect(button("核对原提醒", panel()).disabled).toBe(true);
  await click(button("核对原提醒", panel()));
  expect(fixture.call).toHaveBeenCalledOnce();
  fixture.capabilities.push({ name: "automations.plans.createUser" });
  await render();
  await click(button("核对原提醒", panel()));
  expect(fixture.call.mock.calls[1]).toEqual(fixture.call.mock.calls[0]);
  expect(fixture.intent).toHaveBeenCalledOnce();
});

test("暂停计划在途时重开详情不能提前核对，断线后撤去暂停权限也不重发", async () => {
  const response = deferred<{ outcome: "completed"; plan: PlanSummary }>();
  fixture.call.mockReturnValueOnce(response.promise);
  fixture.capabilities.push({ name: "automations.plans.pause" });
  const existing = planFor("held", "2099-02-02T01:30:00Z");
  fixture.plans.set(existing.planId, existing);
  await render();
  await click(row(existing.planId).querySelector<HTMLButtonElement>('[role="switch"]')!);
  await render(true, "reduced", null);
  await render();
  expect(button("核对原请求")).toBeUndefined();
  await act(async () => response.reject(new Error("暂停响应中断")));
  expect(button("核对原请求").disabled).toBe(false);
  fixture.capabilities = fixture.capabilities.filter(({ name }) => name !== "automations.plans.pause");
  await render();
  expect(button("核对原请求").disabled).toBe(true);
  await click(button("核对原请求"));
  expect(fixture.call).toHaveBeenCalledOnce();
  fixture.capabilities.push({ name: "automations.plans.pause" });
  fixture.call.mockResolvedValueOnce({ outcome: "completed", plan: existing });
  await render();
  await click(button("核对原请求"));
  expect(fixture.call.mock.calls[1]).toEqual(fixture.call.mock.calls[0]);
});

test.each(["unmounted", "revoked"] as const)("提醒写入回执迟到后不再触发旧详情回读 %s", async (transition) => {
  const response = deferred<{ outcome: "completed"; plan: PlanSummary }>();
  fixture.call.mockReturnValueOnce(response.promise);
  await render();
  await click(button("添加提醒"));
  await fillSchedule("18");
  await click(button("保存提醒", panel()));
  if (transition === "unmounted") await render(true, "reduced", null);
  else {
    fixture.capabilities = [];
    await render();
  }
  await act(async () => response.resolve({ outcome: "completed", plan: planFor("held", "2026-12-18T01:30:00.000Z") }));
  expect(fixture.call).toHaveBeenCalledOnce();
  expect(fixture.refetch).not.toHaveBeenCalled();
});

test.each(["写权限恢复前", "写权限恢复后", "列表权限恢复前"])(
  "B12 %s单次提醒成功，只回读一次并退出草稿",
  async (when) => {
    const response = deferred<{ outcome: "completed"; plan: PlanSummary }>();
    const saved = planFor("saved", "2026-12-18T01:30:00.000Z");
    fixture.intent.mockReturnValueOnce("in-flight");
    fixture.call.mockReturnValueOnce(response.promise);
    await render();
    await click(button("添加提醒"));
    await fillSchedule("18");
    await click(button("保存提醒"));
    const capabilities = fixture.capabilities;
    if (when === "列表权限恢复前") fixture.capabilities = [];
    await render(false);
    if (when === "写权限恢复后") {
      await render();
      expect(button("核对原提醒").disabled).toBe(true);
    }
    fixture.plans.set(saved.planId, saved);
    await act(async () => response.resolve({ outcome: "completed", plan: saved }));
    if (when === "列表权限恢复前") {
      expect(fixture.refetch).not.toHaveBeenCalled();
      expect(row(saved.planId)).toBeNull();
    }
    fixture.capabilities = capabilities;
    await render();
    expect(fixture.refetch).toHaveBeenCalledOnce();
    expect(row(saved.planId)).toBeTruthy();
    expect(button("保存提醒")).toBeUndefined();
    expect(button("添加提醒").disabled).toBe(false);
    expect(fixture.call).toHaveBeenCalledOnce();
    expect(fixture.intent).toHaveBeenCalledOnce();
  },
);

test("B12 切换资料库后旧请求成功，不回读或清空同名任务的新草稿", async () => {
  const response = deferred<{ outcome: "completed"; plan: PlanSummary }>();
  fixture.intent.mockReturnValueOnce("old-vault");
  fixture.call.mockReturnValueOnce(response.promise);
  await render();
  await click(button("添加提醒"));
  await fillSchedule("18");
  await click(button("保存提醒"));
  await render(true, "reduced", null);
  const otherCall = vi.fn();
  fixture.engine = { vaultId: "other-vault", call: otherCall };
  await render();
  await click(button("添加提醒"));
  await fillSchedule("19");
  await act(async () => response.resolve({ outcome: "completed", plan: planFor("held", "2026-12-18T01:30:00.000Z") }));
  expect(fixture.refetch).not.toHaveBeenCalled();
  expect(button("保存提醒").disabled).toBe(false);
  expect(panel().querySelector('[data-segment="day"]')?.getAttribute("aria-valuenow")).toBe("19");
  expect(otherCall).not.toHaveBeenCalled();
});

async function prepareNewReminder(recurring: boolean) {
  await render();
  await click(button("添加提醒"));
  await fillSchedule("18");
  if (recurring) {
    const rule = panel().querySelector("select")!;
    await act(() => {
      rule.value = "daily";
      rule.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
}

test.each(["周期", "一次性 UTC"])("B13 %s提醒已保存但回执丢失，核对被拒时保留原键与时区", async (kind) => {
  const recurring = kind === "周期";
  const saved = planFor("saved", "2026-12-18T01:30:00.000Z");
  fixture.intent.mockReturnValueOnce("once-original");
  fixture.call.mockImplementationOnce(async () => {
    fixture.plans.set(saved.planId, saved);
    throw new CapabilityError("INTERNAL", "回执中断", { outcome: "unknown" });
  });
  await prepareNewReminder(recurring);
  await click(button("保存提醒"));
  const first = fixture.call.mock.calls[0]!;
  expect(first[1].intentId).toEqual(expect.any(String));
  expect(first[2].idempotencyKey).toBe(first[1].intentId);
  const check = () => button(recurring ? "核对原请求" : "核对原提醒");
  const failures = [
    new CapabilityError("PERMISSION_DENIED", "入口失权", { outcome: "not-accepted" }),
    new CapabilityError("READ_ONLY_VAULT", "资料库只读"),
    new CapabilityError("CAPABILITY_NOT_EXPOSED", "能力未开放"),
    new CapabilityError("PLUGIN_DISABLED", "插件停用"),
    new CapabilityError("CAPABILITY_NOT_FOUND", "能力未就绪"),
    { outcome: "not-accepted", error: { kind: "read-only" } },
    { outcome: "not-accepted", error: { kind: "forbidden" } },
  ];
  for (const failure of failures) {
    if (failure instanceof CapabilityError) fixture.call.mockRejectedValueOnce(failure);
    else fixture.call.mockResolvedValueOnce(failure);
    await click(check());
    expect(check()).toBeTruthy();
    expect(panel().textContent).not.toContain("原提醒未创建");
    expect(fixture.call.mock.calls.at(-1)).toEqual(first);
  }
  await render(true, "reduced", null);
  fixture.zone = "America/New_York";
  await render();
  fixture.call.mockResolvedValueOnce({ outcome: "completed", plan: saved });
  await click(check());
  expect(fixture.call).toHaveBeenCalledTimes(1 + failures.length);
  if (recurring) {
    expect(panel().textContent).toContain("Asia/Taipei");
    expect(panel().textContent).toContain("America/New_York");
    await click(button("确认按当前时区核对"));
  } else await click(check());
  expect(fixture.call.mock.calls).toEqual(Array(failures.length + 2).fill(first));
  expect(check()).toBeUndefined();
  expect(row(saved.planId)).toBeTruthy();
});

test.each(["周期", "一次性 UTC"])("B13 %s提醒首次明确拒绝、核对得到字段错误后均可继续编辑", async (kind) => {
  const recurring = kind === "周期";
  fixture.intent.mockReturnValueOnce("rejected").mockReturnValueOnce("lost").mockReturnValueOnce("accepted");
  fixture.call
    .mockRejectedValueOnce(new CapabilityError("PERMISSION_DENIED", "首次入口受限", { outcome: "not-accepted" }))
    .mockRejectedValueOnce(new CapabilityError("INTERNAL", "响应丢失", { outcome: "unknown" }))
    .mockResolvedValueOnce({
      outcome: "not-accepted",
      error: {
        kind: "field-validation",
        fields: [{ path: recurring ? "trigger.time" : "trigger.at", reason: "out-of-range", message: "请调整时刻" }],
      },
    })
    .mockResolvedValueOnce({ outcome: "completed", plan: planFor("next", "2026-12-18T01:32:00.000Z") });
  await prepareNewReminder(recurring);
  await click(button("保存提醒"));
  expect(button("保存提醒").disabled).toBe(false);
  await fillPart("minute", "31");
  await click(button("保存提醒"));
  await click(button(recurring ? "核对原请求" : "核对原提醒"));
  expect(panel().textContent).toContain("请调整时刻");
  expect(button("保存提醒").disabled).toBe(false);
  await fillPart("minute", "32");
  await click(button("保存提醒"));
  const calls = fixture.call.mock.calls;
  expect(calls).toHaveLength(4);
  expect(calls[2]).toEqual(calls[1]);
  expect(new Set(calls.map(([, input]) => input.intentId)).size).toBe(3);
});

test.each(["创建", "改期"])("B13 周期提醒%s未决，跨实例重开后先确认新时区，再用同一意图核对", async (operation) => {
  const original = planFor("calendar", "2026-12-17T01:30:00.000Z");
  const updating = operation === "改期";
  if (updating) fixture.plans.set(original.planId, original);
  fixture.call
    .mockRejectedValueOnce(new Error("连接中断"))
    .mockResolvedValueOnce({ outcome: "completed", plan: original });
  const peer = document.body.appendChild(document.createElement("div"));
  const second = createRoot(peer);
  const refresh = (writable = true) =>
    act(async () =>
      second.render(
        <MotionProvider preference="reduced">
          <TaskReminderPlans task={task} writable={writable} onNavigate={fixture.navigate} />
        </MotionProvider>,
      ),
    );
  try {
    await render();
    await refresh();
    if (updating) {
      await click(row(original.planId).querySelector<HTMLButtonElement>('[aria-label="编辑提醒"]')!);
      await fillPart("day", "18");
    } else {
      await click(button("添加提醒"));
      await fillSchedule("18");
    }
    const rule = panel().querySelector("select")!;
    await act(() => {
      rule.value = "daily";
      rule.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await click(button(updating ? "应用更改" : "保存提醒"));
    expect(fixture.call).toHaveBeenCalledOnce();
    const [capability, input, options] = fixture.call.mock.calls[0]!;
    expect(capability).toBe("automations.plans." + (updating ? "update" : "createUser"));
    expect(input).toMatchObject(
      updating
        ? {
            planId: original.planId,
            expectedRevision: original.revision,
            patch: { "trigger.kind": "calendar", "trigger.time": "09:30" },
          }
        : { trigger: { kind: "calendar", frequency: "daily", time: "09:30" } },
    );
    expect(options.idempotencyKey).toBe(input.intentId);
    expect(JSON.stringify(input)).not.toContain("Asia/Taipei");
    await render(true, "reduced", null);
    fixture.zone = null;
    await refresh();
    await click(peer.querySelector<HTMLButtonElement>('[data-testid="task-reminders"]')!);
    expect(button("核对原请求").disabled).toBe(true);
    await click(button("核对原请求"));
    fixture.zone = "America/New_York";
    await refresh();
    await click(button("核对原请求"));
    expect(fixture.call).toHaveBeenCalledOnce();
    expect(panel().textContent).toContain("Asia/Taipei");
    expect(panel().textContent).toContain("America/New_York");
    expect(panel().textContent).toContain("09:30");
    const confirm = () => button("确认按当前时区核对");
    expect(confirm()).toBeTruthy();
    await click(button("取消"));
    expect(confirm()).toBeUndefined();
    await click(button("核对原请求"));
    await refresh(false);
    await refresh();
    expect(confirm()).toBeUndefined();
    await click(button("核对原请求"));
    fixture.zone = "Europe/London";
    await refresh();
    expect(confirm()).toBeUndefined();
    expect(fixture.call).toHaveBeenCalledOnce();
    if (updating) {
      fixture.zone = "Asia/Taipei";
      await refresh();
      await click(button("核对原请求"));
    } else {
      await click(button("核对原请求"));
      expect(panel().textContent).toContain("Europe/London");
      await click(confirm());
    }
    expect(fixture.call.mock.calls).toEqual([
      [capability, input, options],
      [capability, input, options],
    ]);
    expect(button("核对原请求")).toBeUndefined();
  } finally {
    await act(() => second.unmount());
    peer.remove();
  }
});

test("B13 两小时回拨的较晚一次不能改为周期，切回一次性仍提交原 UTC", async () => {
  fixture.zone = "Antarctica/Troll";
  const later = "2099-10-25T01:30:00.000Z";
  const original = planFor("overlap", later);
  fixture.plans.set(original.planId, original);
  fixture.call.mockResolvedValueOnce({ outcome: "completed", plan: original });
  await render();
  await click(row(original.planId).querySelector<HTMLButtonElement>('[aria-label="编辑提醒"]')!);
  const rule = panel().querySelector<HTMLSelectElement>('[aria-label="重复规则"]')!;
  const change = (value: string) =>
    act(() => {
      rule.value = value;
      rule.dispatchEvent(new Event("change", { bubbles: true }));
    });
  for (const value of ["daily", "weekly"]) {
    await change(value);
    expect(rule.value).toBe(value);
    expect(panel().textContent).toContain("较晚一次请选择");
    expect(button("应用更改").disabled).toBe(true);
    await click(button("应用更改"));
    expect(fixture.call).not.toHaveBeenCalled();
  }
  await change("once");
  expect(button("应用更改").disabled).toBe(false);
  await click(button("应用更改"));
  expect(fixture.call).toHaveBeenCalledOnce();
  expect(fixture.call.mock.calls[0]![1].patch).toEqual({ "trigger.kind": "once", "trigger.at": later });
});

test("B13 一次性 UTC 改期未决，切换时区仍按原绝对时刻核对", async () => {
  const original = planFor("absolute", "2026-12-17T01:30:00.000Z");
  fixture.plans.set(original.planId, original);
  fixture.call
    .mockRejectedValueOnce(new Error("响应中断"))
    .mockResolvedValueOnce({ outcome: "completed", plan: original });
  await render();
  await click(row(original.planId).querySelector<HTMLButtonElement>('[aria-label="编辑提醒"]')!);
  await fillPart("day", "18");
  await click(button("应用更改"));
  fixture.zone = "America/New_York";
  await render();
  await click(button("核对原请求"));
  expect(fixture.call).toHaveBeenCalledTimes(2);
  expect(fixture.call.mock.calls[1]).toEqual(fixture.call.mock.calls[0]);
  expect(fixture.call.mock.calls[1]![1].patch).toEqual({
    "trigger.kind": "once",
    "trigger.at": "2026-12-18T01:30:00.000Z",
  });
});

test("B12 失权时改期回执丢失，恢复后手动核对原意图，核对在途再失权仍能结算", async () => {
  const original = planFor("update", "2026-12-17T01:30:00.000Z");
  const saved = { ...original, revision: "rev-2", nextAt: "2026-12-18T01:30:00.000Z" };
  const first = deferred<never>();
  const retry = deferred<{ outcome: "completed"; plan: PlanSummary }>();
  fixture.plans.set(original.planId, original);
  fixture.call.mockReturnValueOnce(first.promise).mockReturnValueOnce(retry.promise);
  await render();
  await click(row(original.planId).querySelector<HTMLButtonElement>('[aria-label="编辑提醒"]')!);
  await fillPart("day", "18");
  await click(button("应用更改"));
  await render(false);
  await act(async () => first.reject(new Error("响应中断")));
  expect(button("核对原请求").disabled).toBe(true);
  await render();
  expect(fixture.call).toHaveBeenCalledOnce();
  await click(button("核对原请求"));
  expect(fixture.call.mock.calls[1]).toEqual(fixture.call.mock.calls[0]);
  await render(false);
  await render();
  fixture.plans.set(saved.planId, saved);
  await act(async () => retry.resolve({ outcome: "completed", plan: saved }));
  expect(fixture.refetch).toHaveBeenCalledOnce();
  expect(row(saved.planId).dataset["planRevision"]).toBe(saved.revision);
  expect(button("应用更改")).toBeUndefined();
  expect(fixture.call).toHaveBeenCalledTimes(2);
});

test("B12 另一端改期后原修订被拒，保留输入，确认新修订后才允许写入", async () => {
  const original = planFor("shared", "2026-12-17T01:30:00.000Z");
  const other = { ...original, revision: "rev-2", nextAt: "2026-12-19T01:30:00.000Z", scheduleSummary: "19 日" };
  const mine = { ...original, revision: "rev-3", nextAt: "2026-12-18T01:30:00.000Z" };
  const response = deferred<unknown>();
  fixture.plans.set(original.planId, original);
  fixture.call.mockReturnValueOnce(response.promise).mockImplementationOnce(async () => {
    fixture.plans.set(mine.planId, mine);
    return { outcome: "completed", plan: mine };
  });
  await render();
  await click(row(original.planId).querySelector<HTMLButtonElement>('[aria-label="编辑提醒"]')!);
  await fillPart("day", "18");
  await click(button("应用更改"));
  await render(false);
  fixture.plans.set(other.planId, other);
  await act(async () =>
    response.resolve({
      outcome: "not-accepted",
      error: { kind: "revision-conflict", currentRevision: other.revision },
    }),
  );
  await render();
  expect(fixture.refetch).toHaveBeenCalledOnce();
  expect(panel().textContent).toContain("排期已变化：" + other.scheduleSummary);
  expect(button("应用更改").disabled).toBe(true);
  expect(fixture.call).toHaveBeenCalledOnce();
  await click(button("核对后保留我的修改"));
  expect(fixture.call).toHaveBeenCalledOnce();
  await click(button("应用更改"));
  expect(fixture.call.mock.calls.map(([, input]) => input)).toMatchObject(
    [original, other].map(({ planId, revision }) => ({
      planId,
      expectedRevision: revision,
      patch: { "trigger.at": mine.nextAt },
    })),
  );
  expect(row(mine.planId).dataset["planRevision"]).toBe(mine.revision);
});
