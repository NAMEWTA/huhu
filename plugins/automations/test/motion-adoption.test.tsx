// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { CrossfadeSwitch, MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const harness = vi.hoisted(() => ({
  calls: [] as { capability: string; input: unknown }[],
  readOnly: false,
  planReads: [] as string[],
  offPage: false,
  historyFixture: false,
  receipts: false,
  receiptPage: "a",
  knowledgeAllowed: true,
  sourceAccess: null as "allowed" | "revoked" | null,
  jobReads: 0,
  focusRead: "changed" as "same" | "changed" | "revoked",
  searchInputs: [] as string[],
  panelWidth: 1000,
  hasHistory: false,
  historical: null as "completed" | "failed" | "skipped" | null,
  revision: "r1",
  pauseRevision: "pause-r2",
  paused: false,
  allowResume: true,
  intervened: false,
  delayPause: false,
  loadingPlan: false,
  release: undefined as undefined | (() => void),
  feedback: vi.fn<
    (
      text: string,
      tone?: string,
      options?: {
        duration?: number;
        action?: { label: string; onClick(): void };
        onAutoClose?(): void;
        onDismiss?(): void;
      },
    ) => void
  >(),
}));

const plan = (id: string, title: string) => ({
  planId: id,
  title,
  revision: "r1",
  intent: "enabled",
  state: "scheduled",
  managementKind: "user",
  scheduleSummary: "每五分钟",
  actionId: "test.action",
  target: { kind: "task", id },
  availability: { state: "ready" },
  trigger: { kind: "interval", every: 5, unit: "minutes" },
  businessSchedule: null,
  action: {
    title: "提醒",
    fields: [],
    targetSelectorId: "task",
    selectors: [{ selectorId: "task", kind: "task", label: "关联任务" }],
  },
  policy: { allowedOperations: ["pause", "delete"], editableFields: [], fixedFields: [], fieldValues: {} },
  source: { plugin: "automations", object: { kind: "automation", id } },
  actions: ["pause", "delete"],
  lastOccurrence: null,
  nextAt: null,
  owner: { scope: "vault" },
});
const occurrence = {
  occurrence: {
    occurrenceId: "original-occurrence",
    plan: { planId: "plan-1", revision: "r1" },
    timing: { trigger: "manual" },
    phase: "acknowledged",
    state: "unknown",
  },
  effects: ["unknown", "completed", "failed"].map((state, i) => ({
    effectId: "effect-" + i,
    occurrenceId: "original-occurrence",
    domainRef: { kind: "task", id: "target" },
    state,
    operationRef: "op-" + i,
    safeSummary: "任务效果",
  })),
};
const plans = [plan("plan-1", "晨间提醒"), plan("plan-2", "周报整理")];

function planView(row: (typeof plans)[number]) {
  if (!harness.paused || row.planId !== "plan-1") return row;
  return {
    ...row,
    revision: harness.pauseRevision,
    intent: "paused",
    state: "paused",
    policy: { ...row.policy, allowedOperations: harness.allowResume ? ["resume", "delete"] : ["delete"] },
  };
}

vi.mock("@huhu/ui", async (load) => ({
  ...(await load<typeof import("@huhu/ui")>()),
  useWorkbenchFeedback: () => harness.feedback,
}));

vi.mock("@huhu/workbench", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/workbench")>();
  const engine = {
    vaultId: "vault-auto",
    endpoint: {
      baseUrl: "http://automations.test",
      vaultId: "vault-auto",
      host: { kind: "desktop", token: "fixture" },
    },
    call: (capability: string, input: unknown) => {
      harness.calls.push({ capability, input });
      if (capability === "knowledge.jobs.list") {
        const pairs = (input as { pairs: { planId: string; occurrenceId: string }[] }).pairs;
        return Promise.resolve({
          jobs: pairs.map(({ planId, occurrenceId }) => ({
            planId: occurrenceId.endsWith("-2") ? "foreign" : planId,
            occurrenceId,
            jobId: occurrenceId,
            stage: "consolidate",
            state: "no-op",
            reason: "no-material",
          })),
        });
      }
      if (capability === "automations.plans.read") {
        const selected = plans.map(planView).find(({ planId }) => planId === (input as { planId: string }).planId);
        if (selected && harness.intervened)
          return Promise.resolve({ ...selected, revision: "other-r3", intent: "enabled", state: "scheduled" });
        if (selected?.planId === "plan-2" && harness.focusRead !== "changed")
          return Promise.resolve(
            harness.focusRead === "revoked"
              ? null
              : { ...selected, source: { plugin: "kernel", object: { kind: "focus-session", id: "session" } } },
          );
        return Promise.resolve(selected?.planId === "plan-2" ? { ...selected, revision: "changed" } : selected);
      }
      if (capability === "automations.plans.pause")
        return Promise.resolve({ outcome: "completed", plan: { ...plans[0], revision: "pause-r2", intent: "paused" } });
      if (capability === "automations.plans.resume")
        return Promise.resolve({ outcome: "completed", plan: { ...plans[0], revision: "restore-r3" } });
      if (capability === "automations.plans.delete")
        return new Promise((resolve) => (harness.release = () => resolve({ outcome: "completed", plan: plans[0] })));
      return Promise.resolve(occurrence);
    },
  };
  const result = (data: unknown) => ({
    data,
    error: null,
    isPending: false,
    isError: false,
    isFetching: false,
    isSuccess: true,
    refetch: async () => undefined,
  });
  return {
    ...actual,
    useEngine: () => engine,
    useQueryClient: () => ({ invalidateQueries: async () => undefined }),
    useWorkbenchTimeZone: () => ({
      zone: "Asia/Taipei",
      lastKnownZone: "Asia/Taipei",
      error: null,
      retry: () => undefined,
    }),
    WorkbenchTimeZoneStatus: () => null,
    useModuleIcons: () => ({ kernel: true }),
    useHasCapability: (name: string) => name !== "knowledge.jobs.read" || harness.knowledgeAllowed,
    useDiscoveredCapabilities: () => result([]),
    useTaskAutomationViews: () => undefined,
    useCapability: (name: string, input?: { planId?: string | null }, options?: { enabled?: boolean }) => {
      switch (name) {
        case "automations.terminal.approval.review":
          return result({
            revision: "r1",
            target: "target",
            command: "printf example",
            shell: "sh",
            space: { root: "fixture" },
            approved: false,
            approvalId: null,
            rejected: harness.calls.some(({ capability }) => capability === "automations.terminal.approval.reject"),
          });
        case "automations.plans.readOccurrence":
          if (harness.historical) {
            return result({
              occurrence: {
                ...occurrence.occurrence,
                state: harness.historical,
                timing: { trigger: "scheduled", scheduledFor: "2098-12-31T16:30:00Z" },
                actualAt: harness.historical === "skipped" ? null : "2098-12-31T16:31:00Z",
                reason:
                  harness.historical === "skipped"
                    ? "overlap"
                    : harness.historical === "failed"
                      ? "credentials-unavailable"
                      : null,
              },
              effects: [],
            });
          }
          if (harness.sourceAccess)
            return result({
              ...occurrence,
              effects: ["task-automation", "homecli-session", "task"].map((kind, i) => ({
                ...occurrence.effects[i],
                domainRef: { kind, id: "cached" },
              })),
            });
          return result(occurrence);
        case "knowledge.jobs.read":
          if (options?.enabled !== false) harness.jobReads++;
          return result(undefined);
        case "automations.plans.history":
          if (harness.receipts)
            return result({
              occurrences: [1, 2].map((n) => ({
                ...occurrence.occurrence,
                state: "no-change",
                occurrenceId: harness.receiptPage + "-" + n,
              })),
              nextCursor: null,
              planTitles: [{ planId: "plan-1", title: "当前整理", knowledgeConsolidation: true }],
            });
          return result({
            occurrences: harness.historyFixture
              ? [
                  { ...occurrence.occurrence, planTitle: "历史晨间提醒" },
                  { ...occurrence.occurrence, occurrenceId: "old-unknown" },
                ]
              : [occurrence.occurrence],
            nextCursor: null,
            planTitles: [{ planId: "plan-1", title: "晨间提醒", knowledgeConsolidation: false }],
          });
        case "automations.plans.list": {
          harness.searchInputs.push((input as { query?: string }).query ?? "");
          const listed = (harness.offPage ? plans.slice(0, 1) : plans).map(planView);
          return result({
            plans: listed,
            sources: ["automations", "kernel"],
            nextCursor: harness.offPage ? "next" : null,
            permissions: listed.map((row) => ({
              planId: row.planId,
              revision: row.revision,
              allowedOperations: row.planId === "plan-1" ? row.policy.allowedOperations : [],
            })),
          });
        }
        case "automations.plans.read": {
          if (input?.planId && options?.enabled !== false) harness.planReads.push(input.planId);
          if (harness.loadingPlan) return { ...result(undefined), isPending: true };
          const selected = plans.map(planView).find(({ planId }) => planId === input?.planId);
          return result(
            selected
              ? {
                  ...selected,
                  ...(harness.hasHistory && {
                    lastOccurrence: {
                      occurrenceId: "original-occurrence",
                      at: "2098-12-31T16:30:00Z",
                      state: "unknown",
                    },
                  }),
                  actionId: "tasks.observe.activity",
                  ...(selected.planId === "plan-2" && {
                    source: { plugin: "kernel", object: { kind: "focus-session", id: "session" } },
                  }),
                }
              : null,
          );
        }
        case "vault.info":
          return result({ readOnly: harness.readOnly });
        case "tasks.automation.receipt":
          return result({ createdTaskId: "cached", executions: [] });
        case "homecli.sessions.list":
          return {
            ...result([{ id: "cached", spaceId: "example" }]),
            error: harness.sourceAccess === "revoked" ? new Error("denied") : null,
          };
        case "tasks.read":
          if (harness.sourceAccess)
            return {
              ...result({ id: "cached", title: "撤权前任务名" }),
              error: harness.sourceAccess === "revoked" ? new Error("denied") : null,
            };
          return result(
            (input as { id?: string } | undefined)?.id === "t1"
              ? { id: "t1", title: "核对采购", status: "open", readOnly: false }
              : { title: "来源真实标题" },
          );
        case "tasks.picker":
          return result({
            choices: [{ id: "t1", title: "核对采购", status: "open", readOnly: false }],
            nextCursor: null,
          });
        case "tasks.list":
          return result([{ id: "t1", title: "核对采购" }]);
        default:
          return result(undefined);
      }
    },
  };
});

vi.mock("../../../packages/workbench/src/engine-client/react.js", async (original) => {
  const actual = await original<typeof import("../../../packages/workbench/src/engine-client/react.js")>();
  // Submission state belongs to one Engine session across re-renders.
  const engine = {
    vaultId: "vault-auto",
    call: (capability: string, input: unknown) => {
      harness.calls.push({ capability, input });
      if (capability === "automations.plans.createUser")
        return Promise.resolve({
          outcome: "not-accepted",
          error: { kind: "field-validation", fields: [{ path: "params.note", message: "请调整补充说明" }] },
        });
      if (capability === "automations.plans.pause") {
        function finish() {
          harness.paused = true;
          return { outcome: "completed", plan: { ...plans[0], revision: harness.pauseRevision, intent: "paused" } };
        }
        if (harness.delayPause)
          return new Promise((resolve) => {
            harness.release = () => resolve(finish());
          });
        return Promise.resolve(finish());
      }
      return new Promise(
        (resolve) =>
          (harness.release = () =>
            resolve({
              outcome: "completed",
              plan: capability === "automations.plans.delete" ? { ...plans[0], state: "retired" } : plans[0],
            })),
      );
    },
  };
  return {
    ...actual,
    useCapability: (name: string) => ({
      isSuccess: true,
      data:
        name === "plugins.list"
          ? [{ id: "automations", title: "自动化" }]
          : name === "tasks.read"
            ? { title: "来源真实标题" }
            : name === "automations.plans.preview"
              ? {
                  timeZone: "UTC",
                  safeSummary: "可派遣任务 23 项",
                  next: [],
                  details: {
                    candidateCount: 23,
                    candidates: [{ title: "有资格的任务" }],
                    skippedCount: 3,
                    skipped: [{ title: "等待任务", reason: "task-blocked", detail: "依赖采购确认" }],
                  },
                }
              : { ...plans[0], revision: harness.revision },
      refetch: async () => undefined,
    }),
    useQueryClient: () => ({ invalidateQueries: async () => undefined }),
    useEngine: () => engine,
  };
});

vi.mock("../../../packages/workbench/src/settings/WorkbenchTimeZone.js", () => ({
  useWorkbenchTimeZone: () => ({ zone: "UTC" }),
}));
const { PlanDirectory } = await import("../src/ui/PlanDirectory.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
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
    const w = this.classList.contains("automations-plan-list-panel")
      ? harness.panelWidth
      : this.getAttribute("data-testid") === "plan-pane"
        ? width
        : 0;
    return { width: w, height: 600, top: 0, left: 0, right: w, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
  harness.calls = [];
  harness.planReads = [];
  harness.offPage = false;
  harness.historyFixture = false;
  harness.receipts = false;
  harness.receiptPage = "a";
  harness.knowledgeAllowed = true;
  harness.sourceAccess = null;
  harness.jobReads = 0;
  harness.focusRead = "changed";
  harness.searchInputs = [];
  harness.panelWidth = 1000;
  harness.readOnly = false;
  harness.hasHistory = false;
  harness.historical = null;
  harness.revision = "r1";
  harness.pauseRevision = "pause-r2";
  harness.paused = false;
  harness.allowResume = true;
  harness.intervened = false;
  harness.delayPause = false;
  harness.loadingPlan = false;
  harness.release = undefined;
  harness.feedback.mockClear();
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
const click = (element: Element | null | undefined) =>
  act(
    async () =>
      void (element as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })),
  );
const rowOf = (title: string) => host.querySelector<HTMLElement>(`[aria-label="打开计划 ${title}"]`)!;
const mountDirectory = async () => {
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <PlanDirectory
          active
          onNavigate={undefined}
          registerLeaveGuard={undefined}
          onOpenRuns={() => undefined}
          requestedPlan={null}
        />
      </MotionProvider>,
    ),
  );
  await settle();
};
const planDrawer = () => host.querySelector<HTMLDialogElement>('dialog[open][data-testid="plan-pane"]');

test("计划表的名称、时间、结果与单元格留白都从右侧查看，关闭后保留列表", async () => {
  width = 1000;
  await mountDirectory();
  const list = host.querySelector<HTMLElement>(".automations-plan-list-panel")!;
  const row = rowOf("晨间提醒").closest("tr")!;
  expect(planDrawer()).toBeNull();
  for (const target of [rowOf("晨间提醒"), ...row.querySelectorAll("td:not(.hu-data-table-action-cell)")]) {
    await click(target);
    const drawer = planDrawer()!;
    expect(drawer.getAttribute("data-side")).toBe("right");
    expect(drawer.style.width).toBe("420px");
    expect(drawer.textContent).toContain("尚未触发");
    expect(drawer.textContent).not.toMatch(/计划编号|计划 ID|plan-1|修订/);
    expect(drawer.querySelector("details")).toBeNull();
    expect(drawer.querySelector('[data-testid="rule-detail"]')?.textContent).toContain("晨间提醒");
    await click(drawer.querySelector('[aria-label="关闭详情"]'));
    await settle();
    expect(planDrawer()).toBeNull();
    expect(host.querySelector(".automations-plan-list-panel")).toBe(list);
  }
  expect(harness.calls).toEqual([]);
});

test("由外部模块直达计划后关闭抽屉，焦点回到当前计划行", async () => {
  const { writeAutomationPlanLink } = await import("@huhu/workbench");
  width = 1000;
  writeAutomationPlanLink("vault-auto", "plan-2");
  await mountDirectory();
  expect(planDrawer()?.textContent).toContain("周报整理");
  await click(planDrawer()!.querySelector('[aria-label="关闭详情"]'));
  await settle();
  expect(planDrawer()).toBeNull();
  expect(document.activeElement).toBe(rowOf("周报整理"));
});

test("直达其他页计划，原生取消后聚焦当前目录搜索框", async () => {
  const { writeAutomationPlanLink } = await import("@huhu/workbench");
  harness.offPage = true;
  writeAutomationPlanLink("vault-auto", "plan-2");
  await mountDirectory();
  expect(planDrawer()?.textContent).toContain("周报整理");
  expect(rowOf("周报整理")).toBeNull();
  await act(async () => {
    planDrawer()!.dispatchEvent(new Event("cancel", { cancelable: true }));
  });
  await settle();
  expect(planDrawer()).toBeNull();
  expect(document.activeElement).toBe(host.querySelector('input[aria-label="搜索计划"]'));
  expect(rowOf("晨间提醒")).not.toBeNull();
});

test("窄屏打开计划后关闭抽屉，焦点回到原行，目录滚动位置不变", async () => {
  width = 390;
  await mountDirectory();
  const list = host.querySelector<HTMLElement>(".automations-plan-list-panel")!;
  list.scrollTop = 120;
  const row = rowOf("周报整理").closest("tr")!;
  await click(row.querySelector("td"));
  expect(planDrawer()?.textContent).toContain("周报整理");
  await click(planDrawer()!.querySelector('[aria-label="关闭详情"]'));
  await settle();
  expect(planDrawer()).toBeNull();
  expect(document.activeElement).toBe(row);
  expect(host.querySelector(".automations-plan-list-panel")).toBe(list);
  expect(list.scrollTop).toBe(120);
});

test("最近触发复用计划抽屉，返回保留滚动和焦点，只读不可修改", async () => {
  harness.hasHistory = true;
  harness.readOnly = true;
  await mountDirectory();
  const list = host.querySelector<HTMLElement>(".automations-plan-list-panel")!;
  list.scrollTop = 83;
  await click(rowOf("晨间提醒"));
  const pane = planDrawer()!;
  expect(pane.textContent).toContain("当前资料库只读");
  expect(pane.textContent).not.toContain("删除计划");
  const latest = () => [...pane.querySelectorAll("button")].find((button) => button.textContent?.includes("最近触发"));
  expect(latest()?.textContent).toContain("2099年1月1日 00:30");
  await click(latest());
  expect(document.querySelectorAll("dialog[open]")).toHaveLength(1);
  expect(planDrawer()).toBe(pane);
  expect(pane.querySelector('[data-testid="occurrence-detail"]')?.getAttribute("data-occurrence-id")).toBe(
    "original-occurrence",
  );
  expect(document.activeElement?.textContent).toBe("返回计划详情");
  await act(() => void pane.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(document.activeElement).toBe(latest());
  expect(list.scrollTop).toBe(83);
  expect(harness.calls).toEqual([]);
});

test("删除确认的初始焦点在取消上，且说明删除的是哪个计划", async () => {
  width = 1000;
  await mountDirectory();
  await click(rowOf("晨间提醒"));
  const button = (label: string) =>
    Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.trim() === label)!;
  await click(button("删除计划"));
  const dialog = document.querySelector<HTMLDialogElement>('dialog[open]:not([data-testid="plan-pane"])')!;
  expect(document.activeElement).toBe(button("取消"));
  expect(dialog.textContent).toContain("删除计划「晨间提醒」");
  const submit = button("确认删除计划");
  await act(async () => {
    submit.click();
    submit.click();
  });
  expect(harness.calls.filter((c) => c.capability === "automations.plans.delete")).toHaveLength(1);
  expect(dialog.getAttribute("aria-busy")).toBe("true");
  expect(button("取消").disabled).toBe(true);
  await act(async () => submit.click());
  expect(harness.calls.filter((c) => c.capability === "automations.plans.delete")).toHaveLength(1);
  expect(dialog.getAttribute("aria-busy")).toBe("true");
  await act(async () => harness.release?.());
  expect(dialog.hasAttribute("open")).toBe(false);
});

test.each([
  ["completed", "已完成"],
  ["skipped", "上一轮仍在处理"],
  ["failed", "凭据不可用"],
] as const)("历史详情使用原发生的时间和结果（%s）", async (state, text) => {
  harness.historical = state;
  const { OccurrenceDetail } = await import("../src/ui/OccurrenceDetail.js");
  await act(() =>
    root.render(<OccurrenceDetail id="original-occurrence" expectedPlanId="plan-1" onNavigate={undefined} />),
  );
  expect(host.textContent).toContain(text);
  expect(host.textContent).toContain("2099年1月1日 00:30");
  expect(host.textContent).toContain(state === "skipped" ? "暂无开始记录" : "2099年1月1日 00:31");
  expect(host.textContent).not.toMatch(/每五分钟|Asia|UTC|计划 ID/);
});

test("核实和重试各自的原效果，已完成效果和只读详情没有写入口", async () => {
  const { OccurrenceDetail } = await import("../src/ui/OccurrenceDetail.js");
  const show = () => act(() => root.render(<OccurrenceDetail id="original-occurrence" onNavigate={undefined} />));
  await show();
  const receipt = host.querySelector('[aria-label="运行结果与操作回执"]')!;
  expect(receipt.textContent).toContain("3 条操作回执");
  expect(host.querySelector("details")).toBeNull();
  expect(host.textContent).not.toMatch(/original-occurrence|plan-1|计划修订|发生 ID|执行时区/);
  expect(host.textContent).toContain("1 项操作未完成");
  expect(receipt.querySelector("article")?.dataset.effectId).toBe("effect-2");
  for (const [id, label] of [
    ["effect-0", "核实该效果"],
    ["effect-2", "重试该效果"],
  ]) {
    const article = host.querySelector(`[data-effect-id="${id}"]`)!;
    const button = article.querySelector("button");
    expect(button?.textContent).toBe(label);
    await click(button);
    expect(harness.calls.at(-1)).toEqual({
      capability: "automations.plans.recoverEffect",
      input: { planId: "plan-1", occurrenceId: "original-occurrence", effectId: id },
    });
  }
  expect(host.querySelector('[data-effect-id="effect-1"] button')).toBeNull();
  harness.readOnly = true;
  await show();
  expect(host.textContent).not.toMatch(/核实该效果|重试该效果/);
});
test("来源暂停提交确认时看到的原修订，只读来源没有写入口", async () => {
  const { SourcePlanFields } = await import("@huhu/workbench/automation-plan-fields");
  const show = (writable: boolean) =>
    act(() => root.render(<SourcePlanFields planId="plan-1" writable={writable} changed={async () => {}} />));
  const button = (label: string) =>
    Array.from(document.querySelectorAll("button")).find((b) => b.textContent === label);
  await show(false);
  expect(button("暂停计划")).toBeUndefined();
  await show(true);
  await click(button("暂停计划"));
  harness.revision = "r2";
  await show(true);
  await click(button("确认暂停计划"));
  expect(harness.calls).toMatchObject([
    {
      capability: "automations.plans.pause",
      input: { planId: "plan-1", expectedRevision: "r1", intentId: expect.any(String) },
    },
  ]);
  await act(async () => harness.release?.());
});

test("预览分别展示候选、真实跳过原因和超出展示范围的数量，预览不创建计划", async () => {
  const { PlanPreviewSave } = await import("@huhu/workbench/automation-plan-fields");
  await act(() =>
    root.render(
      <PlanPreviewSave
        scope="preview"
        saved={() => {}}
        writable
        draft={{
          actionId: "tasks.dispatch.scan",
          target: { kind: "vault", id: "v" },
          trigger: { kind: "interval", every: 5, unit: "minutes" },
          intent: "paused",
          params: {},
        }}
        reasonLabel={(reason) => (reason === "task-blocked" ? "前置任务尚未完成" : reason)}
      />,
    ),
  );
  const preview = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === "预览计划");
  await click(preview);
  const group = host.querySelector('[aria-label="候选与跳过"]');
  expect(group?.textContent).toContain("候选任务（23）有资格的任务另有 22 项候选未列出。");
  expect(group?.textContent).toContain("跳过任务（3）等待任务 · 前置任务尚未完成 · 依赖采购确认另有 2 项跳过未列出。");
  expect(harness.calls).toEqual([]);
});

test("目录筛选用独立标签命名；专注注册在 kernel，入口返回 home 并保留原计划", async () => {
  harness.focusRead = "same";
  const navigate = vi.fn();
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <PlanDirectory
          active
          onNavigate={navigate}
          registerLeaveGuard={undefined}
          onOpenRuns={() => {}}
          requestedPlan={null}
        />
      </MotionProvider>,
    ),
  );
  await click(host.querySelector('button[aria-label="筛选计划"]'));
  const popup = document.querySelector('[role="dialog"][aria-label="筛选计划"]')!;
  for (const name of ["管理方式", "来源", "动作", "状态"]) {
    const select = [...popup.querySelectorAll("select")].find((el) => el.labels?.[0]?.textContent === name);
    expect(select).toBeDefined();
  }
  await click([...popup.querySelectorAll("button")].find((el) => el.textContent === "应用筛选"));
  expect(document.querySelector('[role="dialog"][aria-label="筛选计划"]')).toBeNull();
  await click(rowOf("周报整理"));
  const source = Array.from(host.querySelectorAll("button")).find(
    (b) => b.getAttribute("aria-label") === "打开来源专注",
  );
  await click(source);
  expect(navigate).toHaveBeenCalledWith("home");
  expect(harness.calls).toContainEqual({ capability: "automations.plans.read", input: { planId: "plan-2" } });
  navigate.mockClear();
  for (const reason of ["revoked", "changed"] as const) {
    harness.focusRead = reason;
    await click(source);
    expect(navigate).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="rule-detail"] [role="alert"]')).not.toBeNull();
  }
});

test("创建弹窗的动作、目标、排期与领域选择器由可见标签精确命名", async () => {
  const { NewPlanDialog } = await import("../src/ui/NewPlanDialog.js");
  const fields = ["触发方式", "任务派遣窗口", "Agent"].map((label, i) => ({
    label,
    path: ["trigger.kind", "params.window", "params.provider"][i]!,
    required: true,
    nullable: false,
    kind: "enum" as const,
    choices: [{ value: "cron", label: "选项" }],
  }));
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <NewPlanDialog
          close={() => {}}
          saved={() => {}}
          registerLeaveGuard={undefined}
          actions={[
            {
              actionId: "test.form",
              version: "1",
              pluginId: "tasks",
              title: "测试动作",
              description: "",
              triggers: ["cron"],
              fields: [
                ...fields,
                { path: "params.text", label: "提醒文本", kind: "text", required: true, nullable: false },
              ],
              selectors: [{ selectorId: "space", kind: "space", label: "工作区" }],
              targetSelectorId: "space",
              missed: { allowed: [{ kind: "skip" }], default: { kind: "skip" } },
              externalUse: "write",
              workbenchUse: "desktop",
              operations: ["update"],
              userCreationAllowed: true,
            },
          ]}
        />
      </MotionProvider>,
    ),
  );
  const names = Array.from(
    document.querySelectorAll("dialog[open] select"),
    (s) => document.getElementById(s.getAttribute("aria-labelledby") ?? "")?.textContent,
  );
  expect(names).toEqual(["动作", "工作区", "任务派遣窗口", "Agent", "保存后", "触发方式"]);
  const dialog = document.querySelector("dialog[open]")!;
  await click([...dialog.querySelectorAll("button")].find((button) => button.textContent === "预览计划"));
  expect(dialog.textContent).toContain("暂无可选目标");
  const first = dialog.querySelector<HTMLInputElement>('[data-plan-field="target"] select')!;
  expect(first.getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(first);
  expect(document.getElementById(first.getAttribute("aria-describedby")!)?.textContent).toContain("工作区");
  const text = dialog.querySelector<HTMLInputElement>('[data-plan-field="params.text"] input')!;
  expect(document.getElementById(text.getAttribute("aria-labelledby")!)?.textContent).toBe("提醒文本");
  expect(document.getElementById(text.getAttribute("aria-describedby")!)?.textContent).toBe("请填写提醒文本");
});

test("折起的动作选项收到校验错误后自动展开，聚焦并保留原输入", async () => {
  const { NewPlanDialog } = await import("../src/ui/NewPlanDialog.js");
  await act(() =>
    root.render(
      <NewPlanDialog
        close={() => {}}
        saved={() => {}}
        registerLeaveGuard={undefined}
        actions={[
          {
            actionId: "test.options",
            pluginId: "tasks",
            version: "1",
            title: "校验选项",
            description: "",
            triggers: ["cron"],
            fields: [
              {
                path: "trigger.kind",
                label: "触发方式",
                kind: "enum",
                choices: [{ value: "cron", label: "高级 Cron" }],
                required: true,
                nullable: false,
              },
              { path: "trigger.expression", label: "表达式", kind: "text", required: true, nullable: false },
              { path: "params.note", label: "补充说明", kind: "text", required: false, nullable: false },
            ],
            selectors: [{ selectorId: "vault", kind: "vault", label: "资料库" }],
            targetSelectorId: "vault",
            missed: { allowed: [{ kind: "skip" }], default: { kind: "skip" } },
            externalUse: "write",
            workbenchUse: "desktop",
            operations: ["update"],
            userCreationAllowed: true,
          },
        ]}
      />,
    ),
  );
  const dialog = document.querySelector("dialog[open]")!;
  const button = (label: string) =>
    [...dialog.querySelectorAll("button")].find((item) => item.textContent?.trim() === label)!;
  const fill = async (path: string, value: string) => {
    const input = dialog.querySelector<HTMLInputElement>(`[data-plan-field="${path}"] input`)!;
    await act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    return input;
  };
  await fill("trigger.expression", "0 9 * * *");
  const toggle = button("更多动作选项");
  await click(toggle);
  const note = await fill("params.note", "原输入");
  await click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  await click(button("预览计划"));
  await click(button("保存计划"));
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(note.value).toBe("原输入");
  expect(document.activeElement).toBe(note);
  expect(dialog.textContent).toContain("请调整补充说明");
});

test.each(["window", "vault"] as const)(
  "新建计划的未编辑离场许可在另一实际参与者等待期间收到新输入后失效（%s）",
  async (reason) => {
    const { NewPlanDialog } = await import("../src/ui/NewPlanDialog.js");
    const { checkExitParticipants, registerExitParticipant } = await import("@huhu/workbench");
    const close = vi.fn();
    const saved = vi.fn();
    await act(() =>
      root.render(
        <MotionProvider preference="reduced">
          <NewPlanDialog
            close={close}
            saved={saved}
            registerLeaveGuard={undefined}
            actions={[
              {
                actionId: "test.exit-form",
                pluginId: "tasks",
                version: "1",
                title: "离场校验",
                description: "",
                triggers: ["cron"],
                fields: [
                  {
                    path: "trigger.kind",
                    label: "触发方式",
                    kind: "enum",
                    choices: [{ value: "cron", label: "高级 Cron" }],
                    required: true,
                    nullable: false,
                  },
                  { path: "trigger.expression", label: "表达式", kind: "text", required: true, nullable: false },
                ],
                selectors: [{ selectorId: "vault", kind: "vault", label: "资料库" }],
                targetSelectorId: "vault",
                missed: { allowed: [{ kind: "skip" }], default: { kind: "skip" } },
                externalUse: "write",
                workbenchUse: "desktop",
                operations: ["update"],
                userCreationAllowed: true,
              },
            ]}
          />
        </MotionProvider>,
      ),
    );
    const request = {
      signal: new AbortController().signal,
      reason,
      waitForUser: <T,>(decision: Promise<T>) => decision,
    };
    // The form registers first. Obtain a real global approval, then exercise the
    // same registration again while a later participant holds the exit.
    let earlier: import("@huhu/workbench").ExitApproval | undefined;
    expect(await checkExitParticipants(request, (permit) => (earlier = permit))).toBe(true);
    expect(earlier?.current()).toBe(true);

    let entered!: () => void;
    const waiting = new Promise<void>((resolve) => (entered = resolve));
    let release!: () => void;
    const held = new Promise<boolean>((resolve) => (release = () => resolve(true)));
    const later = vi.fn(async (request: import("@huhu/workbench").ExitRequest) => {
      entered();
      return request.waitForUser(held);
    });
    const unregister = registerExitParticipant(later);
    try {
      let departure!: Promise<boolean>;
      await act(async () => {
        departure = checkExitParticipants(request);
        await waiting;
      });
      // The earlier permit is not inspected again until the temporary participant
      // unregisters, so this second exit specifically witnesses the changed form.
      const input = document.querySelector<HTMLInputElement>(
        'dialog[open] [data-plan-field="trigger.expression"] input',
      )!;
      await act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "0 9 * * *");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(input.value).toBe("0 9 * * *");
      await act(() => release());
      await expect(departure).resolves.toBe(false);
      expect(later).toHaveBeenCalledTimes(1);
      expect(close).not.toHaveBeenCalled();
      expect(saved).not.toHaveBeenCalled();
      expect(harness.calls.filter(({ capability }) => capability === "automations.plans.createUser")).toHaveLength(0);
      unregister();
      expect(earlier?.current()).toBe(false);

      // The original explicit discard remains a separate user choice.
      let fresh!: Promise<boolean>;
      await act(async () => {
        fresh = checkExitParticipants(request);
      });
      const discard = [...document.querySelectorAll("dialog[open] button")].find(
        (button) => button.textContent?.trim() === "放弃更改",
      );
      expect(discard).toBeDefined();
      await click(discard);
      await expect(fresh).resolves.toBe(true);
      expect(close).toHaveBeenCalledTimes(1);
    } finally {
      release();
      unregister();
    }
  },
);

test("固定条件可展开查看执行目标与锁定原因，不披露技术编号", async () => {
  const { AutomationPlanFields } = await import("@huhu/workbench/automation-plan-fields");
  const detail = {
    ...plans[0],
    createdVia: "centre",
    policy: {
      ...plans[0]!.policy,
      fixedFields: [
        { path: "revision", safeValue: "原修订标识", reason: "修订由系统维护" },
        { path: "target", safeValue: { kind: "task", id: "原目标标识" }, reason: "目标在创建后固定" },
        { path: "createdVia", safeValue: "centre", reason: "创建入口由宿主记录" },
      ],
    },
  } as unknown as import("@huhu/workbench/automation-plan-fields").AutomationPlanDetail;
  await act(() =>
    root.render(
      <AutomationPlanFields
        plan={detail}
        targetName="核对采购"
        sourceName="任务"
        writable={false}
        reload={async () => {}}
      />,
    ),
  );
  expect(host.querySelector("details")).toBeNull();
  const conditions = [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === "固定条件");
  expect(conditions?.getAttribute("aria-expanded")).toBe("false");
  await click(conditions);
  expect(conditions?.getAttribute("aria-expanded")).toBe("true");
  expect(host.textContent).toContain("执行目标核对采购");
  expect(host.textContent).toContain("创建计划时已选定目标");
  expect(host.textContent).not.toMatch(/原目标标识|原修订标识|planId/);
});

test.each(["固定", "可编辑"])(
  "采用当前修订后，仅写回本地修改，其他触发方式的必填项不阻止保存（%s触发方式）",
  async (kindPolicy) => {
    const { AutomationPlanFields } = await import("@huhu/workbench/automation-plan-fields");
    const reload = vi.fn(async () => undefined);
    const editableFields = [
      { path: "trigger.expression", label: "Cron", kind: "text", required: true },
      { path: "trigger.every", label: "间隔", kind: "number", required: true },
      { path: "trigger.startOn", label: "开始日期", kind: "date", required: true },
      { path: "params.window.start", label: "窗口开始", kind: "instant", required: false },
      { path: "params.instructions", label: "指令", kind: "text", required: true },
      { path: "params.maxConcurrent", label: "并发数", kind: "number", required: true },
    ];
    const show = (revision: string, instructions: string, concurrent: number) => {
      const detail = {
        ...plans[0],
        revision,
        policy: {
          allowedOperations: ["update"],
          editableFields:
            kindPolicy === "固定"
              ? editableFields
              : [
                  {
                    path: "trigger.kind",
                    label: "触发方式",
                    kind: "enum",
                    choices: [{ label: "高级 Cron", value: "cron" }],
                  },
                  ...editableFields,
                ],
          fixedFields: kindPolicy === "固定" ? [{ path: "trigger.kind", safeValue: "cron", reason: "扫描计划" }] : [],
          fieldValues: {
            ...(kindPolicy === "可编辑" && { "trigger.kind": { safeValue: "cron" } }),
            "trigger.expression": { safeValue: "0 9 * * *" },
            "params.instructions": { safeValue: instructions },
            "params.maxConcurrent": { safeValue: concurrent },
          },
        },
      } as unknown as import("@huhu/workbench/automation-plan-fields").AutomationPlanDetail;
      return act(() => root.render(<AutomationPlanFields plan={detail} writable reload={reload} />));
    };
    await show("r1", "初版", 3);
    const input = [...host.querySelectorAll("label")]
      .find((label) => label.textContent === "指令")!
      .querySelector("input")!;
    await act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "本地草稿");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await show("r2", "另一端已保存", 2);
    const submit = host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(input.value).toBe("本地草稿");
    expect(submit.disabled).toBe(true);
    await click([...host.querySelectorAll("button")].find((button) => button.textContent === "按当前修订继续编辑"));
    expect(host.querySelector("form")?.checkValidity()).toBe(true);
    expect(host.querySelector('input[type="number"]')?.getAttribute("value")).toBe("2");
    await act(() => submit.click());
    expect(harness.calls).toEqual([
      {
        capability: "automations.plans.update",
        input: {
          intentId: expect.any(String),
          planId: "plan-1",
          expectedRevision: "r2",
          patch: { "params.instructions": "本地草稿" },
        },
      },
    ]);
    await act(() => harness.release!());
    expect(reload).toHaveBeenCalledTimes(1);
  },
);

const detailButton = (name: string) =>
  [...planDrawer()!.querySelectorAll("button")].find((item) => item.textContent?.trim() === name);
async function pauseInsidePlan() {
  await mountDirectory();
  await click(rowOf("晨间提醒"));
  await click(detailButton("暂停"));
  await click([...document.querySelectorAll("dialog[open] button")].find((item) => item.textContent === "确认暂停"));
  expect(planDrawer()).not.toBeNull();
  // The mock cache does not publish on invalidation. Keep the same root and deliver the actual read result.
  expect(harness.paused).toBe(true);
  expect(detailButton("撤销")).toBeUndefined();
  await mountDirectory();
  expect(planDrawer()).not.toBeNull();
  return harness.feedback.mock.calls.find(([label]) => label === "计划已暂停")?.[2];
}

test("详情暂停保留抽屉，抽屉内和全局撤销共享同一新修订和单次意图", async () => {
  const toast = await pauseInsidePlan();
  expect(toast?.duration).toBe(5000);
  expect(detailButton("撤销")).toBeDefined();
  await click(detailButton("撤销"));
  expect(detailButton("撤销")).toBeUndefined();
  await act(async () => toast!.action!.onClick());
  const inverse = harness.calls.filter((call) => call.capability === "automations.plans.resume");
  expect(inverse).toHaveLength(1);
  expect(inverse[0]?.input).toMatchObject({ planId: "plan-1", expectedRevision: "pause-r2" });
});

test.each(["onAutoClose", "onDismiss"] as const)("详情暂停后 %s 收起撤销且旧动作不再写入", async (event) => {
  const toast = await pauseInsidePlan();
  expect(detailButton("撤销")).toBeDefined();
  await act(async () => toast![event]!());
  expect(detailButton("撤销")).toBeUndefined();
  await act(async () => toast!.action!.onClick());
  expect(harness.calls.filter((call) => call.capability === "automations.plans.resume")).toHaveLength(0);
});

test("回执之后另一端已启用时，不将已过期的暂停状态报告为当前结果", async () => {
  harness.intervened = true;
  await pauseInsidePlan();
  expect(harness.feedback.mock.calls.map(([message]) => message)).toEqual(["计划已变化，请重新查看计划"]);
  expect(detailButton("撤销")).toBeUndefined();
});

test("详情暂停缺少恢复权限时只报告已暂停，删除权限不代表可恢复", async () => {
  harness.allowResume = false;
  expect(await pauseInsidePlan()).toBeUndefined();
  expect(detailButton("撤销")).toBeUndefined();
  expect(detailButton("删除计划")).toBeDefined();
  expect(harness.feedback.mock.calls.map(([message]) => message)).toContain("计划已暂停");
});

test("行内暂停落在旧目录卸载后，不把旧撤销交给重开的目录", async () => {
  harness.delayPause = true;
  await mountDirectory();
  await click(host.querySelector('button[aria-label="暂停计划 晨间提醒"]'));
  expect(harness.release).toBeDefined();
  await act(() => root.render(null));
  await mountDirectory();
  await act(async () => harness.release!());
  expect(harness.paused).toBe(true);
  expect(harness.feedback).not.toHaveBeenCalled();
});

test("旧目录发出的撤销动作在卸载后不再写入原资料库", async () => {
  const toast = await pauseInsidePlan();
  expect(toast?.action).toBeDefined();
  await act(() => root.render(null));
  await mountDirectory();
  await act(async () => toast!.action!.onClick());
  expect(harness.calls.filter((c) => c.capability === "automations.plans.resume")).toHaveLength(0);
});

test("菜单请求仍在读详情时关掉，重开同一计划不弹旧确认", async () => {
  harness.loadingPlan = true;
  await mountDirectory();
  await click(host.querySelector('button[aria-label="更多操作 晨间提醒"]'));
  await click([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent === "暂停"));
  expect(planDrawer()?.textContent).toContain("正在读取计划");
  await click(planDrawer()!.querySelector('[aria-label="关闭详情"]'));
  expect(planDrawer()).toBeNull();
  harness.loadingPlan = false;
  await click(rowOf("晨间提醒"));
  expect(detailButton("暂停")).toBeDefined();
  expect(document.querySelector('dialog[open]:not([data-testid="plan-pane"])')).toBeNull();
});

test("详情暂停未取得新修订时不发出撤销", async () => {
  harness.pauseRevision = "r1";
  expect(await pauseInsidePlan()).toBeUndefined();
  expect(harness.feedback).toHaveBeenCalledWith("回执与请求不符，请重新读取计划", "error");
});

test("行操作菜单保留锚点，计划暂停的撤销绑定已获回执的新修订", async () => {
  await mountDirectory();
  const anchor = host.querySelector<HTMLButtonElement>('button[aria-label="更多操作 晨间提醒"]')!;
  anchor.focus();
  await click(anchor);
  const menu = document.querySelector('[role="menu"][aria-label="更多操作 晨间提醒"]')!;
  expect(menu).not.toBeNull();
  expect(document.querySelector("dialog[open]")).toBeNull();
  await click([...menu.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent === "暂停"));
  const confirm = document.querySelector('dialog[open]:not([data-testid="plan-pane"])')!;
  expect(confirm.textContent).toContain("晨间提醒");
  await click([...confirm.querySelectorAll("button")].find((item) => item.textContent === "确认暂停"));
  expect(harness.calls.find(({ capability }) => capability === "automations.plans.pause")?.input).toMatchObject({
    planId: "plan-1",
    expectedRevision: "r1",
  });
  expect(planDrawer()).toBeNull();
  expect(document.activeElement).toBe(anchor);
  const toast = harness.feedback.mock.calls.find(([label]) => label === "计划已暂停")?.[2];
  expect(toast).toMatchObject({ duration: 5000, action: { label: "撤销" } });
  await act(async () => {
    toast!.action!.onClick();
    toast!.action!.onClick();
  });
  const reverse = harness.calls.filter(({ capability }) => capability === "automations.plans.resume");
  expect(reverse).toHaveLength(1);
  expect(reverse[0]?.input).toMatchObject({ planId: "plan-1", expectedRevision: "pause-r2" });
});

test("工作台保留有范围的触发记录，并在同一运行结果里切换执行与计划回执", async () => {
  const { AutomationsModule } = await import("../src/ui/AutomationsModule.js");
  await act(async () =>
    root.render(
      <MotionProvider preference="reduced">
        <AutomationsModule section="" onSection={() => {}} />
      </MotionProvider>,
    ),
  );
  const visible = (text: string) =>
    [...host.querySelectorAll("button")].find(
      (item) => item.textContent?.trim() === text && !item.closest("[inert], [hidden]"),
    );
  await click(rowOf("晨间提醒"));
  await click(visible("查看触发记录"));
  expect(visible("查看全部触发记录")).toBeDefined();
  await click(visible("返回计划详情"));
  const list = host.querySelector<HTMLElement>(".automations-plan-list-panel")!;
  list.scrollTop = 109;
  await click(visible("查看触发记录"));
  await click(visible("返回计划详情"));
  expect(host.querySelector(".automations-plan-list-panel")).toBe(list);
  expect(list.scrollTop).toBe(109);
  expect(host.querySelector('[data-testid="rule-detail"]')?.textContent).toContain("晨间提醒");
  await click(visible("查看触发记录"));
  await click(visible("运行结果"));
  expect(visible("任务与终端执行")?.getAttribute("aria-selected")).toBe("true");
  await click(visible("计划运行回执"));
  expect(visible("计划运行回执")?.getAttribute("aria-selected")).toBe("true");
  await click(visible("触发记录"));
  expect(visible("查看全部触发记录")).toBeDefined();
  await click(visible("查看全部触发记录"));
  expect(visible("查看全部触发记录")).toBeUndefined();
  expect(host.querySelector('[data-layer="active"] [data-occurrence-id="original-occurrence"]')).not.toBeNull();
});

test("本页排序保留输入顺序和行标识，未排期和从未触发的计划排在末尾", async () => {
  const { sortPlanPage } = await import("../src/ui/plan-directory-model.js");
  const rows = [
    plan("none", "提醒 10"),
    { ...plan("late", "提醒 2"), nextAt: "2026-12-15T00:00:00Z", lastOccurrence: { at: "2026-12-14T08:00:00Z" } },
    { ...plan("early", "提醒 1"), nextAt: "2026-12-14T00:00:00Z", lastOccurrence: { at: "2026-12-14T07:00:00Z" } },
  ] as unknown as Parameters<typeof sortPlanPage>[0];
  const ids = (order: string) => sortPlanPage(rows, order).map((item) => item.planId);
  expect(ids("next")).toEqual(["early", "late", "none"]);
  expect(ids("recent")).toEqual(["late", "early", "none"]);
  expect(ids("title")).toEqual(["early", "late", "none"]);
  expect(ids("default")).toEqual(["none", "late", "early"]);
});

test("批量取消不发请求，确认时跳过修订已变化的计划并分别显示结果", async () => {
  await mountDirectory();
  const action = (text: string) =>
    [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === text);
  await click(action("批量操作"));
  await click(host.querySelector('[aria-label="选择全部行"]'));
  await click(action("批量暂停"));
  expect(document.querySelector("dialog[open]")?.textContent).toContain("本页选中 2 条计划");
  await click(action("取消"));
  await settle();
  expect(harness.calls).toHaveLength(0);
  await click(action("批量暂停"));
  await click(action("确认批量暂停"));
  await settle();
  expect(harness.calls).toMatchObject([
    { capability: "automations.plans.read", input: { planId: "plan-1" } },
    { capability: "automations.plans.pause", input: { planId: "plan-1", expectedRevision: "r1" } },
    { capability: "automations.plans.read", input: { planId: "plan-2" } },
  ]);
  const items = document.querySelectorAll("dialog[open] li");
  expect(items[0]?.textContent).toContain("已暂停");
  expect(items[1]?.textContent).toContain("计划已变化或不可访问，未执行");
});

test("原计划或发生不符时不开放结果与重试入口", async () => {
  const { OccurrenceDetail } = await import("../src/ui/OccurrenceDetail.js");
  for (const [id, planId] of [
    ["original-occurrence", "plan-2"],
    ["different", "plan-1"],
  ] as const) {
    await act(() => root.render(<OccurrenceDetail id={id} expectedPlanId={planId} onNavigate={undefined} />));
    expect(host.textContent).toContain("原触发记录已移除或不可访问");
    expect(host.querySelector("[data-effect-id]")).toBeNull();
  }
});

test("整理回执分开表示等待、空材料、失败和提交，只报告本次已提交时间", async () => {
  const { consolidationResult } = await import("../src/ui/KnowledgeReceipt.js");
  const id = "50f88246-bac4-4c4c-aa7c-b21dff50299a";
  const job: import("@huhu/contracts").KnowledgeCapabilityOutput<"knowledge.jobs.read"> = {
    jobId: id,
    occurrenceId: id,
    planId: "plan-archive",
    planRevision: "r1",
    trigger: "manual",
    scheduledFor: null,
    actualAt: "2026-12-14T09:58:00Z",
    completedAt: null,
    batchId: null,
    lastSuccessfulAt: null,
    updatedAt: "2026-12-14T10:00:00Z",
    stage: "consolidate",
    state: "no-op",
    maintenance: {
      attempt: 0,
      changes: [],
      usage: { calls: 0, chargedTokens: 0, dayTokens: 0, maxTokens: 100, dailyLimit: 100 },
    },
  };
  for (const [reason, label] of [
    ["waiting-time", "等待整理 · 未满 24 小时"],
    ["waiting-sessions", "等待整理 · 未满 5 条独立会话"],
    ["waiting-retry", "等待整理 · 等待重试"],
    ["no-material", "无变化 · 暂无材料"],
  ] as const) {
    expect(
      consolidationResult({ ...job, maintenance: { ...job.maintenance!, reason } }, job.planId, id, "no-change"),
    ).toMatchObject({ label, committedAt: null, work: { calls: 0, total: 0 } });
  }
  expect(consolidationResult({ ...job, occurrenceId: "other" }, job.planId, id, "completed")).toBeNull();
  expect(consolidationResult({ ...job, jobId: "other" }, job.planId, id, "completed")).toBeNull();
  expect(consolidationResult({ ...job, stage: "reflect" }, job.planId, id, "completed")).toBeNull();
  expect(consolidationResult({ ...job, state: "retry" }, job.planId, id, "failed")?.label).toContain("可重试");
  expect(consolidationResult({ ...job, state: "dead-letter" }, job.planId, id, "failed")?.label).toContain(
    "已停止重试",
  );
  expect(consolidationResult(job, "other", id, "completed")).toBeNull();
  const completedAt = "2026-12-14T09:59:00Z";
  expect(consolidationResult({ ...job, completedAt }, job.planId, id, "no-change")?.committedAt).toBe(completedAt);
  expect(consolidationResult({ ...job, state: "committed" }, job.planId, id, "completed")?.committedAt).toBeNull();
  const committed: typeof job = {
    ...job,
    completedAt,
    state: "committed",
    maintenance: {
      ...job.maintenance!,
      attempt: 1,
      usage: { ...job.maintenance!.usage, calls: 3 },
      changes: [
        { kind: "merged", reason: "private" },
        { kind: "skipped", reason: "private" },
        { kind: "merged", reason: "private" },
      ],
    },
  };
  for (const state of ["failed", "running", "unknown", "cancelled", "no-change", "waiting"] as const) {
    expect(consolidationResult(committed, job.planId, id, state)?.committedAt).toBeNull();
  }
  const projected = consolidationResult(committed, job.planId, id, "completed");
  expect(JSON.stringify(projected)).not.toContain("private");
  expect(projected).toMatchObject({
    label: "整理已提交",
    committedAt: completedAt,
    counts: "合并 2、跳过 1",
    work: { calls: 3, total: 3 },
  });
});

test("菜单使用本页同修订权限，立即展示且打开菜单不逐行读取详情", async () => {
  await mountDirectory();
  harness.planReads = [];
  const anchor = host.querySelector<HTMLButtonElement>('button[aria-label="更多操作 晨间提醒"]')!;
  await click(anchor);
  const menu = document.querySelector('[role="menu"][aria-label="更多操作 晨间提醒"]')!;
  expect([...menu.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)).toEqual([
    "打开计划",
    "查看触发记录",
    "暂停",
    "删除计划",
  ]);
  expect(harness.planReads).toEqual([]);
  await click(anchor);
  const other = host.querySelector<HTMLButtonElement>('button[aria-label="更多操作 周报整理"]')!;
  await click(other);
  const otherMenu = document.querySelector('[role="menu"][aria-label="更多操作 周报整理"]')!;
  expect([...otherMenu.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)).toEqual([
    "打开计划",
    "查看触发记录",
  ]);
  expect(harness.planReads).toEqual([]);
});

test("历史页原生下拉仅同步文本，按历史或当前计划名筛选而不读每条详情", async () => {
  harness.historyFixture = true;
  const { OccurrenceHistory } = await import("../src/ui/OccurrenceHistory.js");
  await act(async () =>
    root.render(
      <MotionProvider preference="reduced">
        <OccurrenceHistory active planId={null} openPlan={() => {}} back={() => {}} onNavigate={() => {}} />
      </MotionProvider>,
    ),
  );
  const choices = host.querySelector<HTMLSelectElement>('select[aria-label="筛选本页来源计划"]')!;
  expect(Array.from(choices.options).map((option) => [option.value, option.text])).toEqual([
    ["", "本页全部计划"],
    ["plan-1", "晨间提醒"],
  ]);
  expect(Array.from(choices.options).every((option) => option.childElementCount === 0)).toBe(true);
  expect(host.querySelector('[data-occurrence-id="original-occurrence"]')?.textContent).toContain("历史晨间提醒");
  expect(host.querySelector('[data-occurrence-id="old-unknown"]')?.textContent).toContain("未记录历史计划名");
  const input = host.querySelector<HTMLInputElement>('input[aria-label="筛选本页触发记录"]')!;
  const search = async (value: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  await search("历史晨间提醒");
  expect(host.querySelectorAll("tr[data-occurrence-id]")).toHaveLength(1);
  await search("晨间提醒");
  expect(host.querySelectorAll("tr[data-occurrence-id]")).toHaveLength(2);
  expect(harness.planReads).toEqual([]);
});

test("保留挂载的自动化中心由来源账本再次打开同一计划时，把真实焦点交还详情标题", async () => {
  const { AutomationsModule } = await import("../src/ui/AutomationsModule.js");
  const { writeAutomationPlanLink } = await import("@huhu/workbench");
  const render = async (active: boolean) => {
    await act(async () =>
      root.render(
        <MotionProvider preference="reduced">
          <CrossfadeSwitch
            activeKey={active ? "automation" : "ledger"}
            panes={[
              {
                key: "automation",
                node: <AutomationsModule active={active} section="" onSection={() => undefined} />,
              },
              { key: "ledger", node: <button data-testid="ledger-return">在自动化中心管理计划</button> },
            ]}
          />
        </MotionProvider>,
      ),
    );
    await settle();
  };
  await render(true);
  await click(rowOf("晨间提醒"));
  const heading = () => planDrawer()?.querySelector<HTMLElement>("[data-detail-focus]");
  expect(heading()?.textContent).toContain("晨间提醒");
  expect(document.activeElement).toBe(heading());
  const retainedHeading = heading();
  const list = host.querySelector<HTMLElement>(".automations-plan-list-panel")!;
  list.scrollTop = 109;
  await render(false);
  const from = host.querySelector<HTMLButtonElement>("[data-testid=ledger-return]")!;
  from.focus();
  expect(document.activeElement).toBe(from);
  // The real Ledger center(plan) writes this existing URL plan link before changing the shell pane.
  writeAutomationPlanLink("vault-auto", "plan-1");
  await render(true);
  expect(host.querySelector(".automations-plan-list-panel")).toBe(list);
  expect(list.scrollTop).toBe(109);
  expect(heading()).toBe(retainedHeading);
  expect(heading()?.textContent).toContain("晨间提醒");
  expect(document.activeElement).toBe(heading());
  // 已经挂载的页面还要消费来自其他模块的新计划，而非沿用上次的详情。
  await render(false);
  writeAutomationPlanLink("vault-auto", "plan-2");
  await render(true);
  expect(heading()?.textContent).toContain("周报整理");
  expect(new URL(location.href).searchParams.get("automation-plan")).toBe("plan-2");
  expect(host.querySelector(".automations-plan-list-panel")).toBe(list);
  expect(harness.calls).toEqual([]);
});

test("行内暂停只向有权计划开放，不打开详情并用返回修订撤销一次", async () => {
  await mountDirectory();
  expect(host.querySelector('button[aria-label="暂停计划 周报整理"]')).toBeNull();
  const pause = host.querySelector('button[aria-label="暂停计划 晨间提醒"]');
  expect(pause).not.toBeNull();
  await click(pause);
  expect(document.querySelector("dialog[open]")).toBeNull();
  expect(
    harness.calls.filter(({ capability }) => capability === "automations.plans.pause").map(({ input }) => input),
  ).toEqual([expect.objectContaining({ planId: "plan-1", expectedRevision: "r1" })]);
  const action = harness.feedback.mock.calls.find(([text]) => text === "计划已暂停")?.[2];
  expect(action).toMatchObject({ duration: 5000, action: { label: "撤销" } });
  await act(async () => {
    action!.action!.onClick();
    action!.action!.onClick();
  });
  expect(
    harness.calls.filter(({ capability }) => capability === "automations.plans.resume").map(({ input }) => input),
  ).toEqual([expect.objectContaining({ planId: "plan-1", expectedRevision: "pause-r2" })]);
});
test("只读资料库的行内操作不提供暂停", async () => {
  harness.readOnly = true;
  await mountDirectory();
  expect(host.querySelector('button[aria-label="暂停计划 晨间提醒"]')).toBeNull();
});
test("目录筛选提供本页外的授权来源，显示已应用条件数并可清除", async () => {
  await mountDirectory();
  const trigger = () => host.querySelector('button[aria-label^="筛选计划"]')!;
  const dialog = () => document.querySelector('[role="dialog"][aria-label="筛选计划"]')!;
  await click(trigger());
  const field = (name: string) =>
    Array.from(dialog().querySelectorAll("select")).find((el) => el.labels?.[0]?.textContent === name)!;
  expect(Array.from(field("来源").options).map((o) => o.value)).toEqual(["", "automations", "kernel"]);
  for (const [name, value] of [
    ["来源", "kernel"],
    ["管理方式", "user"],
  ] as const) {
    await act(async () => {
      const select = field(name);
      select.value = value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  await click([...dialog().querySelectorAll("button")].find((el) => el.textContent === "应用筛选"));
  expect(trigger().getAttribute("aria-label")).toContain("2");
  await click(trigger());
  expect(field("来源").value).toBe("kernel");
  await click([...dialog().querySelectorAll("button")].find((el) => el.textContent === "清除筛选"));
  expect(trigger().getAttribute("aria-label")).toBe("筛选计划");
});

test("键入后立即打开当前计划，关闭后保留检索且迟到计时器不关闭详情", async () => {
  await mountDirectory();
  const input = host.querySelector<HTMLInputElement>('input[aria-label="搜索计划"]')!;
  vi.useFakeTimers();
  try {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "晨间");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click(rowOf("晨间提醒"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect(planDrawer()).not.toBeNull();
    await click(planDrawer()!.querySelector('[aria-label="关闭详情"]'));
    expect(planDrawer()).toBeNull();
    expect(input.value).toBe("晨间");
    expect(harness.searchInputs.at(-1)).toBe("晨间");
  } finally {
    vi.useRealTimers();
  }
});

test("计划检索即时回显，防抖后只提交最终关键词", async () => {
  await mountDirectory();
  vi.useFakeTimers();
  try {
    const input = host.querySelector<HTMLInputElement>('input[aria-label="搜索计划"]')!;
    const type = async (value: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    harness.searchInputs = [];
    await type("晨");
    await type("晨间");
    expect(input.value).toBe("晨间");
    expect(harness.searchInputs.filter(Boolean)).toEqual([]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect([...new Set(harness.searchInputs.filter(Boolean))]).toEqual(["晨间"]);
  } finally {
    vi.useRealTimers();
  }
});
test("窄屏计划用标准卡片保留批量全选和可聚焦入口，宽屏保留表格", async () => {
  harness.panelWidth = 390;
  await mountDirectory();
  expect(host.querySelector("table")).toBeNull();
  expect(rowOf("晨间提醒").closest("article.hu-card")).not.toBeNull();
  expect(host.querySelector('button[aria-label="暂停计划 晨间提醒"]')).not.toBeNull();
  await click([...host.querySelectorAll("button")].find((el) => el.textContent === "批量操作"));
  await click(host.querySelector('[aria-label="选择全部行"]'));
  expect(host.textContent).toContain("已选择 2 项");
  const opener = rowOf("晨间提醒");
  opener.focus();
  await click(opener);
  expect(planDrawer()?.textContent).toContain("晨间提醒");
});

test("桌面审批可拒绝已核对的命令，旧修订禁用决策且拒绝不会批准", async () => {
  const { TerminalPlanApproval } = await import("../src/ui/TerminalApproval.js");
  const render = (revision: string) =>
    act(async () => root.render(<TerminalPlanApproval planId="plan-1" revision={revision} />));
  const reject = () => [...host.querySelectorAll("button")].find((b) => b.textContent === "拒绝此命令");
  await render("stale");
  expect(reject()?.disabled).toBe(true);
  await render("r1");
  await click(reject());
  expect(harness.calls).toEqual([
    {
      capability: "automations.terminal.approval.reject",
      input: { planId: "plan-1", expectedRevision: "r1", target: "target", expectedApprovalId: null },
    },
  ]);
  expect(host.textContent).toContain("本机已拒绝此命令");
  expect(reject()).toBeUndefined();
});

test("同页整理回执仅一次查询精确计划与发生配对，拒绝错配并在撤权时清空", async () => {
  harness.receipts = true;
  const { OccurrenceHistory } = await import("../src/ui/OccurrenceHistory.js");
  const render = () =>
    act(async () =>
      root.render(
        <MotionProvider preference="reduced">
          <OccurrenceHistory active planId={null} openPlan={() => {}} back={() => {}} onNavigate={() => {}} />
        </MotionProvider>,
      ),
    );
  for (const page of ["a", "b"]) {
    harness.receiptPage = page;
    harness.calls = [];
    await render();
    expect(harness.calls).toEqual([
      {
        capability: "knowledge.jobs.list",
        input: {
          pairs: [
            { planId: "plan-1", occurrenceId: page + "-1" },
            { planId: "plan-1", occurrenceId: page + "-2" },
          ],
        },
      },
    ]);
    expect(host.querySelector('[data-occurrence-id="' + page + '-1"]')?.textContent).toContain("无变化 · 暂无材料");
    expect(host.querySelector('[data-occurrence-id="' + page + '-2"]')?.textContent).toContain("无法核对本次整理回执");
  }
  harness.calls = [];
  harness.knowledgeAllowed = false;
  await render();
  expect(host.textContent).not.toContain("暂无材料");
  expect(host.textContent).toContain("整理回执不可访问");
  expect(harness.calls).toEqual([]);
  expect(harness.jobReads).toBe(0);
});

test("任务和会话撤权后即使有缓存也不再显示来源标题和跳转", async () => {
  const { OccurrenceDetail } = await import("../src/ui/OccurrenceDetail.js");
  const render = () =>
    act(async () =>
      root.render(<OccurrenceDetail id="original-occurrence" expectedPlanId="plan-1" onNavigate={() => {}} />),
    );
  harness.sourceAccess = "allowed";
  await render();
  expect(host.textContent).toContain("撤权前任务名");
  expect(host.textContent).toContain("打开原会话");
  expect(host.textContent).toContain("打开原任务");
  harness.sourceAccess = "revoked";
  await render();
  expect(host.textContent).not.toMatch(/撤权前任务名|打开原会话|打开原任务/);
  expect(host.textContent).toContain("原任务不可访问");
});
