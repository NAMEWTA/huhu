// @vitest-environment jsdom
import { createRequire } from "node:module";
import { switchBrowserDraftScope as activateDrafts } from "../../../packages/workbench/src/state/browser-drafts.js";
import { URL as FileURL } from "node:url";
import type { EngineClient, EngineEndpoint, ExitParticipant, ModuleEntryIntent } from "@huhu/workbench";
import { createUiStore, registerModuleLeaveGuard } from "../../../packages/workbench/src/state/ui-store.js";
import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import { act, useLayoutEffect, useRef, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "../../../packages/ui/test/fake-animate.js";
import {
  checkExitParticipants as canExit,
  localExitRequest as exitRequest,
} from "../../../packages/workbench/src/state/exit-participants.js";
import {
  bindOpenRequestSource,
  discardPendingOpenRequests,
  requestOpenTask,
} from "../../../packages/workbench/src/state/open-request.js";
import { filterStorageKey } from "../src/ui/device-prefs.js";
import type { TaskGraphViewProps } from "../src/ui/TaskGraphView.js";
import { deferred, makeTask } from "./ui-task-fixture.js";

const fixtureCapabilities = [
  "tasks.drafts.read",
  "tasks.drafts.write",
  "automations.plans.list",
  "automations.plans.update",
  "automations.plans.createUser",
];
const fixture = vi.hoisted(() => ({
  zone: {
    zone: "Asia/Taipei" as string | null,
    lastKnownZone: "Asia/Taipei" as string | null,
    error: null as Error | null,
    retry: vi.fn(),
  },
  draftRead: true,
  reminderWriteAllowed: true,
  engine: {
    vaultId: "vault",
    connectionGeneration: 1,
    endpoint: undefined as EngineEndpoint | undefined,
    readOperation: vi.fn(),
    call: vi.fn(),
  },
  cache: {
    invalidateQueries: vi.fn(),
    resetQueries: vi.fn(),
    getQueryData: vi.fn(),
    getQueryState: vi.fn(),
    setQueryData: vi.fn(),
    defaultQueryOptions: () => ({ queryHash: "snapshot" }),
    getQueryCache: () => ({ subscribe: () => () => {} }),
  },
  tasks: [] as TaskDto[],
  taskById: undefined as TaskDto | undefined,
  openPath: vi.fn(),
  listError: null as Error | null,
  plan: null as { planId: string; revision: string; nextAt: string } | null,
  navigate: vi.fn(),
  registerLeaveGuard: vi.fn<(guard: ExitParticipant) => () => void>(() => () => undefined),
  readOnly: false,
  flush: vi.fn<() => Promise<void>>(),
  renderMarkdownInput: vi.fn<(id: string) => void>(),
  reconnectBody: undefined as (() => void) | undefined,
  tree: undefined as TaskFolderTree | undefined,
  deletions: [] as unknown[],
  deletionPreview: undefined as unknown,
  picker: undefined as undefined | (() => Promise<string | null>),
  copyText: undefined as undefined | ((text: string) => Promise<void>),
  saveTextFile: undefined as undefined | ((name: string, text: string) => Promise<boolean>),
  request: 0,
  planRequest: 0,
  targets: {} as Record<string, unknown>,
  refetch: vi.fn(),
  summaryRequests: vi.fn(),
  width: 1280,
}));

const MockCapabilityError = vi.hoisted(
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

vi.mock("../../../packages/workbench/src/engine-client/react.js", () => ({
  useEngine: () => fixture.engine,
  useQueryClient: () => fixture.cache,
  useCapability: () => ({
    data: fixture.plan && {
      ...fixture.plan,
      policy: {
        allowedOperations: ["update"],
        fixedFields: [],
        editableFields: [{ path: "trigger.at", label: "执行时间", kind: "instant" }],
        fieldValues: { "trigger.at": { safeValue: fixture.plan.nextAt } },
      },
    },
    refetch: fixture.refetch,
  }),
}));
vi.mock("../../../packages/workbench/src/settings/WorkbenchTimeZone.js", () => ({
  useWorkbenchTimeZone: () => fixture.zone,
}));
vi.mock("@huhu/workbench", async () => ({
  useEngineEvents: () => {},
  useEngineEventStreamState: () => "connected",
  useReferenceIndex: referenceIndex,
  ...(await import("../../../packages/workbench/src/state/browser-drafts.js")),
  ...(await import("../../../packages/workbench/src/state/flushers.js")),
  browserSessionLifetime: (await import("../../../packages/workbench/src/engine-client/client.js"))
    .browserSessionLifetime,
  defineHomeWidgetContribution: (await import("../../../packages/workbench/src/contributions.js"))
    .defineHomeWidgetContribution,
  SystemDeleteDialog: (await import("../../../packages/workbench/src/resources/SystemDeleteDialog.js"))
    .SystemDeleteDialog,
  ...(await import("../../../packages/workbench/src/state/exit-participants.js")),
  useModuleIcons: () => ({ automations: true }),
  ...(await import("../../../packages/workbench/src/state/automation-navigation.js")),
  captureTransientIntentSource: (await import("../../../packages/workbench/src/state/open-request.js"))
    .captureTransientIntentSource,
  createPlanIntentId: () => "plan-intent-" + ++fixture.planRequest,
  host: () =>
    fixture.picker
      ? { pickOpenPath: fixture.picker, copyText: fixture.copyText, saveTextFile: fixture.saveTextFile }
      : undefined,
  CapabilityError: MockCapabilityError,
  onOpenTaskRequest: (await import("../../../packages/workbench/src/state/open-request.js")).onOpenTaskRequest,
  captureOpenRequestSource: (await import("../../../packages/workbench/src/state/open-request.js"))
    .captureOpenRequestSource,
  requestOpenPath: fixture.openPath,
  queryKey: (...args: unknown[]) => args,
  createRequestId: () => "intent-" + ++fixture.request,
  randomUuidV4: (await import("../../../packages/workbench/src/engine-client/client.js")).randomUuidV4,
  useCapability: (capability: string, input?: { id?: string }, options?: { enabled?: boolean }) => ({
    observedRequest:
      capability === "tasks.dispatch.summaries" && options?.enabled !== false
        ? fixture.summaryRequests(input)
        : undefined,
    data:
      capability === "automations.plans.list"
        ? {
            plans: fixture.plan
              ? [
                  {
                    ...fixture.plan,
                    title: "T2 提醒",
                    scheduleSummary: "一次性",
                    intent: "enabled",
                    availability: { state: "ready" },
                  },
                ]
              : [],
            nextCursor: null,
          }
        : capability === "tasks.list"
          ? fixture.tasks
          : capability === "tasks.read" && options?.enabled && input?.id === fixture.taskById?.id
            ? fixture.taskById
            : capability === "vault.info"
              ? { name: "库", readOnly: fixture.readOnly }
              : capability === "tasks.folders.list"
                ? fixture.tree
                : capability === "tasks.deletions.list"
                  ? fixture.deletions
                  : capability === "tasks.folders.deletePreview"
                    ? fixture.deletionPreview
                    : fixture.targets[capability],
    isLoading: false,
    error: capability === "tasks.list" ? fixture.listError : null,
    refetch: fixture.refetch,
  }),
  useEngine: () => fixture.engine,
  useHasCapability: (name: string) =>
    (name !== "tasks.drafts.read" || fixture.draftRead) && fixtureCapabilities.includes(name),
  useDiscoveredCapabilities: () => ({
    data: fixtureCapabilities
      .filter((name) => name !== "automations.plans.createUser" || fixture.reminderWriteAllowed)
      .map((name) => ({ name })),
  }),
  useQueryClient: () => fixture.cache,
  registerFlusher: () => () => undefined,
  useWorkbenchTimeZone: () => fixture.zone,
  WorkbenchTimeZoneStatus: ({ status }: { status: { error: Error | null; retry(): void } }) =>
    status.error ? (
      <div data-testid="zone-status">
        <p role="alert">{status.error.message}</p>
        <button onClick={() => status.retry()}>重试</button>
      </div>
    ) : null,
}));
vi.mock("../src/ui/TaskGraphView.js", () => ({
  default: (props: TaskGraphViewProps) => (
    <div
      data-testid="graph-stub"
      data-folder={[...props.folderIds].join(",")}
      data-across={String(props.across)}
      data-selected={String(props.selectedId)}
      data-surface-active={String(props.surfaceActive)}
      data-checked={[...(props.selection?.selected ?? [])].join(",")}
      data-eligible={[...(props.selection?.eligible ?? [])].join(",")}
    >
      <button
        data-testid="graph-node"
        data-task-id={fixture.tasks[0]?.id}
        onClick={() => props.onOpen(fixture.tasks[0]!)}
      />
      <button data-testid="graph-refresh" onClick={props.onChanged} />
      <button data-testid="graph-done-toggle" onClick={props.onToggleCompleted} />
    </div>
  ),
}));
const referenceIndex = vi.hoisted(() => {
  const ready = {
    pages: [{ path: "首页文案.md" }, { path: "项目/深层/会议 纪要.mdx" }],
    search: () => [],
    status: "ready",
    retry: () => {},
  };
  return vi.fn(() => ready);
});
vi.mock("@huhu/editor/rich", () => ({
  CompactMarkdownView({
    className,
    onOpenPath,
    pages,
    value,
  }: {
    className?: string;
    onOpenPath?(path: string): void;
    pages?: readonly { path: string }[];
    value: string;
  }) {
    const target = pages?.find(({ path }) => value.includes(`[[${path}]]`))?.path;
    return target ? (
      <button className={className} onClick={() => onOpenPath?.(target)}>
        {target}
      </button>
    ) : null;
  },
}));
vi.mock("../src/ui/compact.js", async (importOriginal) => ({
  TaskDescriptionView: (await importOriginal<typeof import("../src/ui/compact.js")>()).TaskDescriptionView,
  TaskMarkdownView: ({ value }: { value: string }) => <p>{value}</p>,
  TaskMarkdownInput: ({
    id,
    value,
    onChange,
    onPort,
  }: {
    id: string;
    value: string;
    onChange(value: string): void;
    onPort?(port: unknown): void;
  }) => {
    fixture.renderMarkdownInput(id);
    const field = useRef<HTMLTextAreaElement>(null);
    useLayoutEffect(() => {
      const connect = () =>
        onPort?.({ flush: fixture.flush, getDraft: () => field.current?.value ?? "", isComposing: () => false });
      if (id.startsWith("task-body-")) fixture.reconnectBody = connect;
      connect();
      return () => onPort?.(null);
    }, [id, onPort]);
    return (
      <textarea
        ref={field}
        aria-label={id.startsWith("comment-input") ? "评论" : "正文"}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    );
  },
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const { CrossfadeSwitch, MotionProvider } = await import("@huhu/ui");
const { TasksModule } = await import("../src/ui/TasksModule.js");

const { bindTaskQuickDraftVault, TaskQuickDraftConnection, taskDraftStorage } =
  await import("../src/ui/task-drafts.js");
const desktopCleanups = new Set<() => void>();

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let animations: FakeAnimation[];

class FakeResizeObserver {
  observe() {}
  disconnect() {}
  unobserve() {}
}

const render = (onCreateReady?: (show: () => void) => () => void) =>
  act(() =>
    root.render(
      <MotionProvider preference="full">
        <TasksModule
          section=""
          onSection={vi.fn()}
          onNavigate={fixture.navigate}
          registerLeaveGuard={fixture.registerLeaveGuard}
          {...(onCreateReady && { onCreateReady })}
        />
      </MotionProvider>,
    ),
  );
const get = <T extends HTMLElement>(id: string) => host.querySelector<T>(`[data-testid="${id}"]`)!;
const all = (id: string) => [...host.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const circle = (taskId: string) =>
  host.querySelector<HTMLButtonElement>(`[data-task-id="${taskId}"] [data-testid="task-status"]`)!;
const settle = () => act(async () => void animations.forEach((animation) => animation.finish()));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.setSystemTime(new Date("2026-12-01T23:45:00Z"));
  vi.clearAllMocks();
  fixture.navigate
    .mockReset()
    .mockImplementation((_module: string, _section?: string, entry?: { isCurrent(): boolean; beforeEnter(): void }) => {
      if (entry?.isCurrent()) entry.beforeEnter();
    });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const width =
      this.classList.contains("tasks-workspace") || this.classList.contains("hu-master-detail") ? fixture.width : 0;
    return {
      width,
      height: 700,
      top: 0,
      left: 0,
      right: width,
      bottom: 700,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect;
  });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => setTimeout(() => callback(0), 0));
  animations = installFakeAnimate();
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
  });
  fixture.zone = { zone: "Asia/Taipei", lastKnownZone: "Asia/Taipei", error: null, retry: vi.fn() };
  fixture.tasks = [];
  fixture.taskById = undefined;
  fixture.listError = null;
  fixture.readOnly = false;
  fixture.plan = null;
  fixture.tree = undefined;
  fixture.deletions = [];
  fixture.deletionPreview = undefined;
  fixture.picker = undefined;
  fixture.copyText = undefined;
  fixture.saveTextFile = undefined;
  fixture.request = 0;
  fixture.planRequest = 0;
  fixture.draftRead = true;
  fixture.reminderWriteAllowed = true;
  fixture.engine.vaultId = "vault";
  fixture.engine.connectionGeneration = 1;
  fixture.targets = {};
  fixture.summaryRequests.mockClear();
  fixture.flush.mockReset().mockResolvedValue(undefined);
  fixture.engine.endpoint = {
    baseUrl: location.origin,
    vaultId: "vault",
    host: { kind: "browser", sessionId: "t2", generation: "one", draftScopeId: "default" },
  };
  activateDrafts(fixture.engine.endpoint);
  fixture.engine.readOperation.mockReset();
  fixture.engine.call.mockReset();
  fixture.cache.getQueryData.mockImplementation(() => fixture.tasks);
  fixture.cache.invalidateQueries.mockReset();
  fixture.width = 1280;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  act(() => root.unmount());
  const desktop = desktopCleanups.size > 0;
  for (const release of desktopCleanups) release();
  desktopCleanups.clear();
  activateDrafts(null);
  host.remove();
  removeFakeAnimate();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (desktop) await expectExit(true);
});

test("首次读取时区失败只显示读取状态与重试，不渲染工作台", () => {
  fixture.zone = { zone: null, lastKnownZone: null, error: new Error("settings 失败"), retry: fixture.zone.retry };
  render();
  expect(get("zone-status")).not.toBeNull();
  expect(get("task-workspace")).toBeNull();
});

test("Agent 详情、列表和运行面板只订阅同一批输入摘要，外部命中按实际版本加入", async () => {
  const key = (task: TaskDto) => ({ taskId: task.id, inputRevision: task.inputRevision, inputHash: task.inputHash });
  const a = makeTask("agent-sum-a", { type: "agent", inputHash: "0123456789abcdef" });
  const b = makeTask("agent-sum-b", { type: "agent", inputHash: "fedcba9876543210" });
  const c = makeTask("agent-sum-c", { type: "agent", inputRevision: 4, inputHash: "123456789abcdef0" });
  fixture.tasks = [a, makeTask("ordinary-human"), b];
  fixture.taskById = c;
  fixture.targets["tasks.dispatch.summaries"] = [a, b, c].map((task) => ({
    ...key(task),
    state: "unsubmitted",
    occupied: false,
    occupiedByOtherInput: false,
  }));
  let live = { inputs: [key(a), key(b)] };
  render();
  await act(async () => requestOpenTask(a.id));
  expect(get("task-detail").dataset["detailTaskId"]).toBe(a.id);
  expect(fixture.summaryRequests.mock.calls.length).toBeGreaterThan(0);
  expect(fixture.summaryRequests.mock.calls.every(([input]) => JSON.stringify(input) === JSON.stringify(live))).toBe(
    true,
  );
  fixture.summaryRequests.mockClear();
  live = { inputs: [key(a), key(b), key(c)] };
  await act(async () => requestOpenTask(c.id));
  expect(get("task-detail").dataset["detailTaskId"]).toBe(c.id);
  expect(fixture.summaryRequests).toHaveBeenCalledWith(live);
  expect(
    fixture.summaryRequests.mock.calls.every(([input]) => {
      const n = (input as { inputs: unknown[] }).inputs.length;
      return n === 2 || n === 3;
    }),
  ).toBe(true);
});

test("按命中身份打开任务：首次时区读取期间收到请求，列表尚未包含任务时也能显示详情", async () => {
  fixture.zone = { ...fixture.zone, zone: null, lastKnownZone: null };
  fixture.tasks = [makeTask("same-title", { title: "定位任务甲" })];
  fixture.taskById = makeTask("search-hit", { title: "定位任务甲", body: "打开命中的任务正文" });
  render();
  act(() => requestOpenTask("search-hit"));
  expect(get("task-detail")).toBeNull();
  fixture.zone = { ...fixture.zone, zone: "Asia/Taipei", lastKnownZone: "Asia/Taipei" };
  await act(async () => render());
  expect(get<HTMLInputElement>("detail-title").value).toBe("定位任务甲");
  expect(get("task-body").querySelector("textarea")?.value).toBe("打开命中的任务正文");
});

test("后台刷新时区失败不卸载工作台：编辑草稿与撤销窗口存活，显示重试条且沿用全局时区", async () => {
  fixture.tasks = [makeTask("demo", { title: "待完成的任务", due: "2026-12-02", effectiveDue: "2026-12-02" })];
  render();
  act(() => circle("demo").click());
  expect(circle("demo").getAttribute("aria-label")).toBe("撤销完成 待完成的任务");
  act(() => get("task-new").click());
  const input = editorTitle();
  typeInput(input, "未保存的标题");
  // 台北已是 12-02：今天组而不是浏览器时区的 12-01。
  expect(host.querySelector('[data-group="today"]')).not.toBeNull();

  fixture.zone = {
    zone: null,
    lastKnownZone: "Asia/Taipei",
    error: new Error("后台刷新失败"),
    retry: fixture.zone.retry,
  };
  render();
  expect(get("task-workspace")).not.toBeNull();
  expect(get("zone-status").textContent).toContain("后台刷新失败");
  expect(editorTitle()).toBe(input);
  expect(input.value).toBe("未保存的标题");
  expect(circle("demo").getAttribute("aria-label")).toBe("撤销完成 待完成的任务");

  act(() => circle("demo").click());
  expect(circle("demo").getAttribute("aria-label")).toBe("完成 待完成的任务");
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("已有时区的工作台在后台读取失败后仍能重试", () => {
  render();
  fixture.zone = { ...fixture.zone, zone: null, error: new Error("后台刷新失败") };
  render();
  act(() => get<HTMLButtonElement>("zone-status").querySelector("button")!.click());
  expect(fixture.zone.retry).toHaveBeenCalledOnce();
});

test("接下来只显示非空分组，顺序为已逾期、今天、7 天内、以后、无截止时间，组标题带条数", () => {
  fixture.tasks = [
    makeTask("none"),
    makeTask("later", { effectiveDue: "2027-03-01" }),
    makeTask("week", { effectiveDue: "2026-12-06" }),
    makeTask("today", { effectiveDue: "2026-12-02" }),
    makeTask("over-1", { effectiveDue: "2026-11-20" }),
    makeTask("over-2", { effectiveDue: "2026-11-25" }),
  ];
  render();
  const groups = all("task-group");
  expect(groups.map((group) => group.dataset["group"])).toEqual(["overdue", "today", "week", "later", "none"]);
  expect(groups[0]!.querySelector(".tasks-group-title")!.textContent).toContain("2 项");
  expect(groups[0]!.querySelector("button")!.getAttribute("data-content-tone")).toBe("danger");
  expect(groups[1]!.querySelector("button")!.getAttribute("data-content-tone")).toBe("warning");
  expect(all("task-row").map((row) => row.dataset["taskId"])).toEqual([
    "over-1",
    "over-2",
    "today",
    "week",
    "later",
    "none",
  ]);
  // 点整行标题折叠。
  act(() => groups[0]!.querySelector("button")!.click());
  expect(groups[0]!.querySelector<HTMLElement>(".tasks-groupbox")!.hidden).toBe(true);
});

test("接下来长组保留标题顺序，前段增删后后段标题仍持有焦点和选择", () => {
  const tasks = Array.from({ length: 65 }, (_, index) => makeTask(`task-${index}`, { order: index }));
  fixture.tasks = tasks;
  render();
  const group = get("task-group");
  const batches = () => Array.from(group.querySelectorAll(".tasks-next-row-batch"));
  const titles = () => Array.from(group.querySelectorAll<HTMLButtonElement>('[data-testid="task-open"]'));
  expect(batches().map((batch) => batch.children.length)).toEqual([...Array<number>(32).fill(2), 1]);
  expect(titles().map(({ title }) => title)).toEqual(tasks.map(({ title }) => title));

  const chosen = titles()[24]!;
  const chosenBatch = chosen.closest(".tasks-next-row-batch");
  const successor = titles()[25]!;
  act(() => chosen.click());
  chosen.focus();
  expect(chosen.getAttribute("aria-current")).toBe("true");
  fixture.tasks = [makeTask("new-first", { order: -1 }), ...tasks];
  render();
  expect(titles()[25]).toBe(chosen);
  expect(chosen.getAttribute("aria-current")).toBe("true");
  expect(document.activeElement).toBe(chosen);

  fixture.tasks = tasks.slice(0, 24).concat(tasks.slice(25));
  render();
  expect(titles()[24]).toBe(successor);
  expect(successor.getAttribute("aria-label")).toBe("打开任务 task-25");
  expect(chosenBatch?.contains(successor)).toBe(true);
});

test.each([2, 1000])("接下来 %i 项首组前插后保留第二行的展开与焦点", (count) => {
  const tasks = Array.from({ length: count }, (_, order) =>
    makeTask("prefix-" + order, { order, ...(order === 1 ? { dependentIds: ["later"] } : {}) }),
  );
  fixture.tasks = [
    ...tasks,
    makeTask("later", { readiness: "waiting", nextGroup: "none", prerequisiteIds: ["prefix-1"] }),
  ];
  render();
  const toggle = () => get("task-list").querySelector<HTMLButtonElement>('[data-testid="task-chain-toggle"]')!;
  const original = toggle();
  act(() => original.click());
  original.focus();
  expect(original.getAttribute("aria-expanded")).toBe("true");
  fixture.tasks = [makeTask("prefix-new", { order: -1 }), ...fixture.tasks];
  render();
  expect(toggle()).toBe(original);
  expect(document.activeElement).toBe(original);
  expect(original.getAttribute("aria-expanded")).toBe("true");
});

test("千条 Next 分组只装配窗口内的任务，跨窗口保留集合位置和焦点", () => {
  fixture.tasks = Array.from({ length: 1000 }, (_, order) => makeTask(`row-${order}`, { order }));
  render();
  const list = get("task-list");
  const row = (position: number) => list.querySelector<HTMLElement>(`[role="listitem"][aria-posinset="${position}"]`);
  expect(list.querySelectorAll('[role="listitem"]').length).toBeLessThan(36);
  expect(row(1)?.getAttribute("aria-setsize")).toBe("1000");
  expect(row(1000)?.textContent).toContain("row-999");
  expect(row(501)).toBeNull();

  // jsdom has no layout; the virtualizer uses its initial viewport and row
  // estimate here. The three-density Electron case exercises real geometry.
  act(() => {
    list.scrollTop = 500 * 58;
    list.dispatchEvent(new Event("scroll"));
  });
  const title = row(501)?.querySelector<HTMLButtonElement>('[data-testid="task-open"]');
  expect(title?.title).toBe("row-500");
  act(() => title!.focus());
  act(() => {
    list.scrollTop = 0;
    list.dispatchEvent(new Event("scroll"));
  });
  expect(document.activeElement).toBe(title);
  expect(row(501)?.getAttribute("aria-setsize")).toBe("1000");
  expect(row(500)).not.toBeNull();
  expect(row(502)).not.toBeNull();
  expect(row(751)).toBeNull();
});

test("筛选后没有可做任务：显示筛选空状态，「看全部」清除筛选", () => {
  fixture.tasks = [makeTask("a")];
  localStorage.setItem(filterStorageKey("vault"), JSON.stringify({ folders: [], type: "agent", tags: [] }));
  render();
  expect(all("task-row")).toHaveLength(0);
  expect(get("task-empty").textContent).toContain("这些条件下暂时没有可做的任务");
  act(() => get("task-filter-clear").click());
  expect(all("task-row")).toHaveLength(1);
  expect(JSON.parse(localStorage.getItem(filterStorageKey("vault"))!)).toEqual({ folders: [], type: "", tags: [] });
});

test("U05 五秒内同步更新接下来、日期组和父子分类数量，撤销不移动行或写入", async () => {
  const parent = folderFixture("parent", { openCount: 2 });
  const child = folderFixture("child", { parentId: parent.id, openCount: 2, path: [parent.id, "child"] });
  organizeFolders([parent, child]);
  fixture.tasks = [makeTask("first", { folderId: child.id }), makeTask("second", { folderId: child.id })];
  render();
  const original = row("first");
  const counts = () =>
    [get("task-nav-next"), get("task-group").querySelector("h2")!, folderLine(parent.id), folderLine(child.id)].map(
      (node) => node.querySelector(".tasks-count")!.textContent,
    );
  expect(counts()).toEqual(["2", "2 项", "2", "2"]);
  await click(circle("first"));
  expect(row("first")).toBe(original);
  expect(counts()).toEqual(["1", "1 项", "1", "1"]);
  await click(get("task-undo"));
  expect(counts()).toEqual(["2", "2 项", "2", "2"]);
  await click(circle("first"));
  await click(circle("first"));
  await act(() => vi.advanceTimersByTimeAsync(5100));
  expect(row("first")).toBe(original);
  expect(get("task-detail")).toBeNull();
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("U05 详情勾选立即写入，失败前后均不画完成或提供撤销", async () => {
  const task = makeTask("direct");
  fixture.tasks = [task];
  const response = deferred<TaskDto>();
  fixture.engine.call.mockReturnValueOnce(response.promise);
  render();
  await click(get("task-open"));
  const toggle = get("task-detail").querySelector<HTMLButtonElement>('[data-testid="task-status"]')!;
  await click(toggle);
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.setStatus",
    { id: task.id, status: "completed", expectedVersion: task.version },
    { write: true },
  );
  expect(toggle.dataset.status).toBe("open");
  expect(toggle.getAttribute("aria-busy")).toBe("true");
  expect(get("task-undo")).toBeNull();
  await act(async () => response.reject(new Error("写入失败")));
  expect(toggle.dataset.status).toBe("open");
  expect(toggle.hasAttribute("aria-disabled")).toBe(false);
  expect(circle(task.id).dataset.status).toBe("open");
});

test("完成预览不写盘；5 秒到期后才写入 tasks.setStatus", async () => {
  fixture.tasks = [makeTask("demo", { title: "发布" })];
  fixture.engine.call.mockResolvedValue({
    ...fixture.tasks[0]!,
    status: "completed",
    completedAt: "2026-12-01T23:45:05Z",
  });
  render();
  act(() => circle("demo").click());
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(4900));
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(200));
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  expect(fixture.engine.call.mock.calls[0]![0]).toBe("tasks.setStatus");
  expect(fixture.engine.call.mock.calls[0]![1]).toMatchObject({ id: "demo", status: "completed" });
});

test("完成回执与读取先到时，原任务行保留至收行动画结束", async () => {
  const task = makeTask("exit", { order: 1 });
  const neighbor = makeTask("neighbor", { order: 2 });
  const receipt = deferred<TaskDto>();
  fixture.tasks = [task, neighbor];
  fixture.engine.call.mockReturnValueOnce(receipt.promise);
  render();
  const original = row(task.id);
  const shell = original.closest<HTMLElement>("[data-swipe-variant]")!;
  await click(circle(task.id));
  expect(circle(task.id).dataset.status).toBe("completed");
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(shell.hasAttribute("data-collapsing")).toBe(false);
  const completed = { ...task, status: "completed" as const, nextGroup: null, completedAt: "2026-12-01T23:45:05Z" };
  fixture.cache.invalidateQueries.mockImplementationOnce(async () => {
    fixture.tasks = [completed, neighbor];
    render();
  });
  await act(async () => receipt.resolve(completed));
  expect(row(task.id)).toBe(original);
  expect(shell.hasAttribute("data-collapsing")).toBe(true);
  await act(() => vi.advanceTimersByTimeAsync(0));
  await settle();
  expect(row(task.id)).toBeNull();
  expect(row(neighbor.id)).toBeTruthy();
});

test.each(["search", "completed"] as const)("A19 %s 长列表有界装配，保留集合位置与离屏原焦点", async (page) => {
  fixture.tasks = Array.from({ length: 600 }, (_, order) =>
    makeTask(`result-${String(order).padStart(3, "0")}`, {
      order,
      title: `归档标本 ${String(order).padStart(3, "0")}`,
      ...(page === "completed" ? { status: "completed", completedAt: "2026-12-01T02:00:00Z" } : {}),
    }),
  );
  render();
  if (page === "search") typeInput(get<HTMLInputElement>("task-search"), "归档标本");
  else act(() => get("task-nav-completed").click());
  await settle();
  const list = host.querySelector<HTMLElement>('.tasks-views > [data-layer="active"] [data-testid="task-list"]')!;
  expect(list).toBeTruthy();
  const item = (position: number) => list.querySelector<HTMLElement>(`[role="listitem"][aria-posinset="${position}"]`);
  expect(list.querySelectorAll('[data-testid="task-row"]').length).toBeLessThan(36);
  expect(item(1)?.getAttribute("aria-setsize")).toBe("600");
  expect(item(600)?.textContent).toContain("归档标本");
  expect(item(301)).toBeNull();
  act(() => {
    list.scrollTop = 300 * 58;
    list.dispatchEvent(new Event("scroll"));
  });
  const control = item(301)?.querySelector<HTMLButtonElement>('[data-testid="task-open"]');
  expect(control).toBeTruthy();
  act(() => control!.focus());
  act(() => {
    list.scrollTop = 0;
    list.dispatchEvent(new Event("scroll"));
  });
  expect(document.activeElement).toBe(control);
  expect(item(301)?.getAttribute("aria-setsize")).toBe("600");
});

test("A19 数百个完成日期仅装配可见日，跨日期保留折叠、逻辑多选和原焦点", async () => {
  const instant = (day: number) => new Date(Date.UTC(2026, 11, 1 - day, 3)).toISOString();
  const dayId = (day: number) => `done-${instant(day).slice(0, 10)}`;
  fixture.tasks = Array.from({ length: 450 }, (_, day) =>
    Array.from({ length: (day % 2) + 1 }, (_, order) =>
      makeTask(`date-${day}-${order}`, { order, status: "completed", completedAt: instant(day) }),
    ),
  ).flat();
  render();
  act(() => get("task-nav-completed").click());
  await settle();
  const list = host.querySelector<HTMLElement>('.tasks-views > [data-layer="active"] [data-testid="task-list"]')!;
  const activeDay = (day: number) => list.querySelector<HTMLElement>(`[data-group="${dayId(day)}"]`);
  const currentRow = (day: number, order = 0) =>
    list.querySelector<HTMLElement>(`[data-testid="task-row"][data-task-id="date-${day}-${order}"]`);
  const heading = (day: number) => activeDay(day)?.querySelector<HTMLButtonElement>("h2 button");
  const first = currentRow(0);
  expect(first).toBeTruthy();
  expect(list.querySelectorAll('[data-testid="task-group"]').length).toBeLessThan(30);
  expect(list.querySelectorAll('[data-testid="task-row"]').length).toBeLessThan(60);
  expect(activeDay(449)).not.toBeNull();
  expect(activeDay(220)).toBeNull();

  // The jsdom fixture uses the product's initial estimated group dimensions;
  // real density/row geometry still needs the native browser acceptance.
  const scrollTo = (offset: number) =>
    act(() => {
      list.scrollTop = offset;
      list.dispatchEvent(new Event("scroll"));
    });
  const offset = (day: number) => day * (48 + 58) + Math.floor(day / 2) * 58;
  scrollTo(offset(210));
  const control = currentRow(210)?.querySelector<HTMLButtonElement>('[data-testid="task-open"]');
  expect(control).toBeTruthy();
  act(() => control!.focus());
  scrollTo(0);
  expect(document.activeElement).toBe(control);
  expect(currentRow(210)?.querySelector('[data-testid="task-open"]')).toBe(control);
  expect(activeDay(209)).not.toBeNull();
  expect(activeDay(211)).not.toBeNull();
  expect(activeDay(300)).toBeNull();

  scrollTo(offset(210));
  await click(heading(211)!);
  expect(heading(211)?.getAttribute("aria-expanded")).toBe("false");
  const controlled = document.getElementById(heading(211)!.getAttribute("aria-controls")!);
  expect(controlled?.hidden).toBe(true);
  expect(controlled?.hasAttribute("inert")).toBe(true);
  act(() => heading(0)!.focus());
  scrollTo(0);
  expect(activeDay(211)).toBeNull();
  scrollTo(offset(210));
  expect(heading(211)?.getAttribute("aria-expanded")).toBe("false");
  expect(heading(211)?.textContent).toContain("2");

  await click(button("批量选择"));
  await click(button("全选"));
  expect(get("task-page-title").textContent).toBe("已选 673 项"); // 675 minus the two folded rows.
  const checkbox = currentRow(210)?.querySelector<HTMLInputElement>('input[type="checkbox"]');
  expect(checkbox?.checked).toBe(true);
  await click(checkbox!);
  expect(get("task-page-title").textContent).toBe("已选 672 项");
  act(() => heading(0)!.focus());
  scrollTo(0);
  expect(activeDay(210)).toBeNull();
  scrollTo(offset(210));
  expect(currentRow(210)?.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(false);
  expect(get("task-page-title").textContent).toBe("已选 672 项");
  expect(list.querySelectorAll('[data-testid="task-row"]').length).toBeLessThan(60);
});

test("A19 小日期与同日长组混合仍由外层日期和内层任务各自限制装配", async () => {
  const instant = (day: number) => new Date(Date.UTC(2026, 11, 1 - day, 3)).toISOString();
  fixture.tasks = Array.from({ length: 180 }, (_, day) =>
    Array.from({ length: day === 75 ? 600 : 1 }, (_, order) =>
      makeTask(`mixed-${day}-${String(order).padStart(3, "0")}`, {
        order,
        status: "completed",
        completedAt: instant(day),
      }),
    ),
  ).flat();
  // jsdom has no layout. Give the two real virtualizers a shared mock
  // scrollport and the actual positioned date origin from the outer batch.
  vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
    let top = 0;
    if (this.classList.contains("hu-virtual-row-groups")) {
      const outer = this.closest<HTMLElement>(".tasks-completed-day-batch");
      const scroll = this.closest<HTMLElement>(".tasks-scroll");
      top = (outer ? Number.parseFloat(outer.style.insetBlockStart || "0") + 48 : 0) - (scroll?.scrollTop ?? 0);
    }
    const width = 1280;
    return {
      width,
      height: 700,
      top,
      left: 0,
      right: width,
      bottom: top + 700,
      x: 0,
      y: top,
      toJSON: () => ({}),
    } as DOMRect;
  });
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
    return (this.classList.contains("hu-virtual-row-groups")
      ? [this.getBoundingClientRect()]
      : []) as unknown as DOMRectList;
  });
  render();
  act(() => get("task-nav-completed").click());
  await settle();
  const list = host.querySelector<HTMLElement>('.tasks-views > [data-layer="active"] [data-testid="task-list"]')!;
  const date = (day: number) => list.querySelector<HTMLElement>(`[data-group="done-${instant(day).slice(0, 10)}"]`);
  expect(date(75)).toBeNull();
  expect(list.querySelectorAll('[data-testid="task-row"]').length).toBeLessThan(36);
  const scrollTo = (offset: number) =>
    act(() => {
      list.scrollTop = offset;
      list.dispatchEvent(new Event("scroll"));
    });
  scrollTo(75 * (48 + 58));
  const long = date(75);
  expect(long).toBeTruthy();
  expect(long!.querySelectorAll('[data-testid="task-row"]').length).toBeLessThan(36);
  expect(long!.querySelector('[aria-posinset="1"]')?.getAttribute("aria-setsize")).toBe("600");
  expect(long!.querySelector('[aria-posinset="600"]')?.getAttribute("aria-setsize")).toBe("600");
  expect(long!.querySelector('[aria-posinset="301"]')).toBeNull();
  scrollTo(75 * (48 + 58) + 48 + 300 * 58);
  const control = long!.querySelector<HTMLButtonElement>('[aria-posinset="301"] [data-testid="task-open"]');
  // The two nested windows share the same scrollport, not the origin.
  expect(control).toBeTruthy();
  act(() => control!.focus());
  scrollTo(0);
  expect(document.activeElement).toBe(control);
  expect(date(75)).toBe(long);
  expect(long!.querySelector('[aria-posinset="301"] [data-testid="task-open"]')).toBe(control);
  expect(list.querySelectorAll('[data-testid="task-row"]').length).toBeLessThan(80);
});

test("已完成页按完成日分组，新到旧", () => {
  fixture.tasks = [
    makeTask("old", { status: "completed", completedAt: "2026-11-30T03:00:00Z" }),
    makeTask("new", { status: "completed", completedAt: "2026-12-01T20:00:00Z" }),
    makeTask("mid", { status: "completed", completedAt: "2026-12-01T01:00:00Z" }),
  ];
  render();
  act(() => get("task-nav-completed").click());
  expect(all("task-group").map((group) => group.dataset["group"])).toEqual([
    "done-2026-12-02",
    "done-2026-12-01",
    "done-2026-11-30",
  ]);
  expect(all("task-row").map((row) => row.dataset["taskId"])).toEqual(["new", "mid", "old"]);
});

test("只读 Vault：提示只读，快速添加与圆圈都不可用", () => {
  fixture.readOnly = true;
  fixture.tasks = [makeTask("demo")];
  render();
  expect(host.textContent).toContain("只读");
  expect(get<HTMLInputElement>("task-quick-title").disabled).toBe(true);
  expect(circle("demo").getAttribute("aria-disabled")).toBe("true");
  act(() => circle("demo").click());
  expect(circle("demo").dataset["status"]).toBe("open");
});

test("任务读取失败：显示原因与重新读取，重试重新请求列表", () => {
  fixture.listError = new Error("读取失败 503");
  render();
  expect(get("task-load-error").textContent).toContain("读取失败 503");
  act(() => get("task-load-error").querySelector("button")!.click());
  expect(fixture.refetch).toHaveBeenCalled();
});

test("三栏按容器宽度：≥980 有两条分隔线，中等宽度没有，窄容器单栏", () => {
  fixture.tasks = [makeTask("a", { title: "甲" })];
  render();
  expect(get("task-workspace").dataset["tier"]).toBe("wide");
  expect(host.querySelectorAll('[role="separator"][data-column="sidebar"]')).toHaveLength(1);
  expect(host.querySelectorAll('[role="separator"][data-column="detail"]')).toHaveLength(0);
  expect(get("task-workspace").style.getPropertyValue("--tasks-detail-width")).toBe("400px");
  act(() => get("task-open").click());
  expect(host.querySelectorAll('[role="separator"][data-column="detail"]')).toHaveLength(1);
  expect(get<HTMLInputElement>("detail-title").value).toContain("甲");
  expect(get("detail-title").closest(".hu-motion-fade-in")).toBe(get("detail-content"));
  expect(get("detail-content").classList.contains("hu-motion-fade-in")).toBe(true);
  expect(get("detail-content").contains(get("detail-props"))).toBe(true);
  expect(get("task-workspace").style.getPropertyValue("--tasks-detail-width")).toBe("400px");

  fixture.width = 800;
  act(() => root.unmount());
  root = createRoot(host);
  render();
  expect(get("task-workspace").dataset["tier"]).toBe("mid");
  expect(host.querySelectorAll('[role="separator"]')).toHaveLength(0);

  fixture.width = 600;
  act(() => root.unmount());
  root = createRoot(host);
  render();
  expect(get("task-workspace").dataset["tier"]).toBe("narrow");
});

test("详情高度变化时露出当前编辑字段，不抢回已经移出详情的焦点", () => {
  let resize: (() => void) | undefined;
  class PaneObserver extends FakeResizeObserver {
    private readonly callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      super();
      this.callback = callback;
    }
    override observe(element?: Element) {
      if (element?.matches(".tasks-detail-pane")) resize = () => this.callback([], this);
    }
  }
  vi.stubGlobal("ResizeObserver", PaneObserver);
  fixture.tasks = [makeTask("a", { title: "甲" })];
  render();
  act(() => get("task-open").click());
  const field = get("task-detail-editor").querySelector<HTMLInputElement>('input[aria-required="true"]')!;
  field.scrollIntoView = vi.fn();
  act(() => field.focus());
  resize!();
  expect(field.scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
  act(() => get("task-open").focus());
  resize!();
  expect(field.scrollIntoView).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(get("task-open"));
});

test("宽屏关闭时在移除详情前归还原行焦点", async () => {
  fixture.tasks = [makeTask("a", { title: "甲" }), makeTask("b", { title: "乙" })];
  render();
  const row = all("task-open")[1]!;
  row.focus();
  act(() => row.click());
  await settle();
  const close = get("detail-close");
  close.focus();
  const beforeDetach: boolean[] = [];
  row.addEventListener("focus", () => beforeDetach.push(close.isConnected), { once: true });
  act(() => close.click());
  await settle();
  await act(() => vi.advanceTimersByTimeAsync(50));
  expect(beforeDetach).toEqual([true]);
  expect(document.activeElement).toBe(row);
});

test("wide detail focus return cannot reclaim the old row when a newer detail is open", async () => {
  fixture.tasks = [makeTask("return-old"), makeTask("return-new")];
  render();
  const origin = row("return-old").querySelector<HTMLButtonElement>('[data-testid="task-open"]')!;
  origin.focus();
  await click(origin);
  await settle();
  const frames: FrameRequestCallback[] = [];
  const schedule = vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((frame) => frames.push(frame));
  const scroll = vi.fn();
  Object.defineProperty(origin, "scrollIntoView", { configurable: true, value: scroll });
  try {
    act(() => get("detail-close").click());
    expect(frames.length).toBeGreaterThan(0);
    act(() => requestOpenTask("return-new"));
    const target = get<HTMLInputElement>("detail-title");
    target.focus();
    act(() => frames.splice(0).forEach((frame) => frame(0)));
    expect(get("task-detail").dataset["detailTaskId"]).toBe("return-new");
    expect(document.activeElement).toBe(target);
    expect(scroll).not.toHaveBeenCalled();
  } finally {
    schedule.mockRestore();
  }
});

test("窄容器进入详情后返回，焦点回到列表里的任务标题", async () => {
  fixture.width = 600;
  fixture.tasks = [makeTask("a", { title: "甲" }), makeTask("b", { title: "乙" })];
  render();
  const row = all("task-open")[1]!;
  row.focus();
  act(() => row.click());
  await settle();
  expect(get("task-detail")).not.toBeNull();
  expect(document.activeElement).toBe(get("detail-title"));
  act(() => get("detail-close").click());
  await settle();
  await act(() => vi.advanceTimersByTimeAsync(50));
  expect(document.activeElement?.getAttribute("data-testid")).toBe("task-open");
  expect(host.contains(document.activeElement)).toBe(true);
});

test("只读人工任务详情先显示属性和描述，再列资源、标签及前后关系", () => {
  fixture.readOnly = true;
  fixture.tasks = [
    makeTask("draft", {
      title: "写文案",
      body: "补齐发布页文案",
      dependentIds: ["publish"],
      effectiveDue: "2026-12-02",
      effectiveDueSourceId: "publish",
      references: [{ from: "task", path: "文档/发布计划.md", kind: "file", exists: true }],
      tags: ["发布"],
    }),
    makeTask("publish", { title: "发布上线", prerequisiteIds: ["draft"], readiness: "waiting" }),
  ];
  render();
  act(() => get("task-open").click());
  const detail = get("task-detail");
  expect(detail.textContent).not.toContain("人工任务");
  expect(get("detail-state").textContent?.trim()).toBe("可做");
  expect(get("detail-props").textContent).toMatch(/分类.*标签.*截止.*提醒/);
  expect(get("detail-effective-due").textContent?.replace(/\s+/g, "")).toBe("后续「发布上线」今天截止");
  expect([...detail.querySelectorAll("h3")].map((heading) => heading.textContent)).toEqual(
    expect.arrayContaining(["描述", "相关资源", "依赖关系"]),
  );
  expect(get("detail-body").querySelector("[data-compact-paragraphs] p")?.textContent).toBe("补齐发布页文案");
  expect(get("detail-references").textContent).toContain("文档/发布计划.md");
  expect(get("detail-props").textContent).toContain("发布");
  expect(get("detail-source")).toBeNull();
  act(() => get("detail-effective-due").querySelector("button")!.click());
  expect(get("task-detail").dataset["detailTaskId"]).toBe("publish");
});

test("详情只保留截止日期日历，并在取消后回到属性按钮", async () => {
  fixture.tasks = [makeTask("schedule", { due: "2026-12-17" })];
  render();
  await click(get("task-open"));
  const trigger = get("task-due").querySelector<HTMLButtonElement>("[data-date-trigger]")!;
  expect(get("task-due").textContent).toContain("截止");
  trigger.focus();
  await click(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  const popup = document.querySelector<HTMLElement>(".hu-date-popover")!;
  expect(popup.querySelector('[role="grid"]')).toBeTruthy();
  await act(async () =>
    popup.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
  );
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("只读纯文本详情没有富文本消费者时不请求整个资料库的引用索引", async () => {
  fixture.readOnly = true;
  fixture.tasks = [makeTask("draft", { body: "普通正文" })];
  referenceIndex.mockClear();
  render();
  await act(async () => get("task-open").click());
  expect(get("detail-body").textContent).toContain("普通正文");
  expect(referenceIndex).not.toHaveBeenCalled();
});

test.each(["首页文案.md", "项目/深层/会议 纪要.mdx"])(
  "只读详情描述的 wiki 链接 %s 使用内嵌阅读布局并保持宿主路径",
  async (path) => {
    fixture.readOnly = true;
    fixture.tasks = [makeTask("draft", { body: "参照 [[" + path + "]]。" })];
    render();
    await act(async () => get("task-open").click());
    await act(async () => {
      await import("@huhu/editor/rich");
    });
    const link = get("detail-body").querySelector<HTMLButtonElement>("button")!;
    expect(link.classList.contains("editor-ok-compact-view-embedded")).toBe(true);
    expect(link.textContent).toBe(path);
    act(() => link.click());
    expect(fixture.openPath).toHaveBeenCalledWith(path, true);
  },
);

test("真实保留面板仅为已接收的笔记打开恢复原任务身份，普通离场仍收起", async () => {
  const path = "项目/深层/会议 纪要.mdx";
  fixture.readOnly = true;
  fixture.tasks = [makeTask("return-note", { body: "[[" + path + "]]" })];
  const route = (activeKey: "tasks" | "notes") =>
    act(() =>
      root.render(
        <MotionProvider preference="reduced">
          <CrossfadeSwitch
            mode="instant"
            activeKey={activeKey}
            panes={[
              { key: "tasks", node: <TasksModule section="" onSection={vi.fn()} onNavigate={fixture.navigate} /> },
              { key: "notes", node: <div>笔记</div> },
            ]}
          />
        </MotionProvider>,
      ),
    );
  const link = () => get("detail-body").querySelector<HTMLButtonElement>("button")!;
  route("tasks");
  await click(get("task-open"));
  await act(async () => {
    await import("@huhu/editor/rich");
  });
  fixture.navigate.mockImplementationOnce(() => {});
  await click(link());
  expect(fixture.openPath).not.toHaveBeenCalled();
  route("notes");
  route("tasks");
  expect(get("task-detail")).toBeNull();
  await click(get("task-open"));
  await click(link());
  expect(fixture.openPath).toHaveBeenCalledExactlyOnceWith(path, true);
  route("notes");
  expect(get("task-detail")).toBeNull();
  route("tasks");
  expect(get("task-detail").dataset["detailTaskId"]).toBe("return-note");
  route("notes");
  route("tasks");
  expect(get("task-detail")).toBeNull();
  const unbind = bindOpenRequestSource(fixture.engine, () => true);
  try {
    await click(get("task-open"));
    await click(link());
    expect(fixture.openPath).toHaveBeenCalledTimes(2);
    route("notes");
    discardPendingOpenRequests(fixture.engine, "tasks");
    route("tasks");
    expect(get("task-detail")).toBeNull();
    expect(fixture.openPath).toHaveBeenCalledTimes(2);
  } finally {
    unbind();
  }
});

const folderTree = {
  treeVersion: "t1",
  root: { id: null, openCount: 2, directOpenCount: 0 },
  folders: [
    {
      id: "f",
      parentId: null,
      name: "网站",
      order: 0,
      colorSlot: 0,
      icon: null,
      version: "v1",
      createdAt: "",
      updatedAt: "",
      path: ["网站"],
      openCount: 2,
      directOpenCount: 2,
    },
  ],
};

test("文件夹页的列表/关系图切换：默认列表（带依赖轨道），切到关系图才加载并与列表共用同一选中任务和详情", async () => {
  fixture.tree = folderTree;
  fixture.tasks = [
    makeTask("a", { title: "甲", folderId: "f" }),
    makeTask("b", { title: "乙", folderId: "f", prerequisiteIds: ["a"] }),
  ];
  render();
  act(() =>
    all("task-folder-link")
      .find((link) => link.textContent?.includes("网站"))!
      .click(),
  );
  expect(get("task-page-title").textContent).toBe("网站");
  expect(get("task-rail-list").dataset["rail"]).toBe("lines");
  expect(get("graph-stub")).toBeNull();
  const graphRadio = [...get("task-folder-view").querySelectorAll<HTMLElement>("[role='radio'], button")].find(
    (element) => element.textContent?.includes("关系图"),
  )!;
  const heading = get("task-page-title");
  act(() => graphRadio.focus());
  await act(async () => graphRadio.click());
  await act(() => vi.advanceTimersByTimeAsync(50));
  expect(document.activeElement).toBe(graphRadio);
  expect(get("task-page-title")).toBe(heading);
  expect(get("graph-stub").dataset).toMatchObject({ folder: "f", across: "true", selected: "null" });
  // 列表与关系图是交叉渐变：动画结束后旧的页面才卸载。
  await settle();
  expect(get("task-rail-list")).toBeNull();
  // 在图上点节点 = 打开同一个右侧详情。
  await act(async () => get("graph-node").click());
  expect(get<HTMLInputElement>("detail-title").value).toContain("甲");
  expect(get("graph-stub").dataset["selected"]).toBe("a");
  await click(get("detail-close"));
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(document.activeElement).toBe(get("graph-node"));
});

test("窄容器里关系图竖排", async () => {
  fixture.width = 600;
  fixture.tree = folderTree;
  fixture.tasks = [makeTask("a", { title: "甲", folderId: "f" })];
  render();
  act(() => get("task-nav-toggle").click());
  act(() =>
    all("task-folder-link")
      .find((link) => link.textContent?.includes("网站"))!
      .click(),
  );
  const graphRadio = [...get("task-folder-view").querySelectorAll<HTMLElement>("[role='radio'], button")].find(
    (element) => element.textContent?.includes("关系图"),
  )!;
  await act(async () => graphRadio.click());
  await act(() => vi.advanceTimersByTimeAsync(50));
  expect(get("graph-stub").dataset["across"]).toBe("false");
});

test.each(["导航", "堆叠详情"] as const)("窄屏%s覆盖关系图时，Esc 交给当前可交互表面", async (surface) => {
  fixture.width = 600;
  fixture.tree = folderTree;
  fixture.tasks = [makeTask("a", { title: "甲", folderId: "f" })];
  render();
  await click(get("task-nav-toggle"));
  await click(folderLine("f").querySelector<HTMLElement>('[data-testid="task-folder-link"]')!);
  await settle();
  await click(button("关系图", get("task-folder-view")));
  await act(() => vi.advanceTimersByTimeAsync(50));
  expect(get("graph-stub").dataset["surfaceActive"]).toBe("true");

  const navigation = surface === "导航";
  await click(get(navigation ? "task-nav-toggle" : "graph-node"));
  const visibleControl = get(navigation ? "task-nav-next" : "task-pane-back");
  expect(get("graph-stub").dataset["surfaceActive"]).toBe("false");
  await act(async () =>
    navigation
      ? get("task-nav-drawer").dispatchEvent(new Event("cancel", { cancelable: true }))
      : visibleControl.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
  );
  expect(get("task-workspace").dataset[navigation ? "sidebar" : "detail"]).toBe("closed");
  expect(get("graph-stub").dataset["surfaceActive"]).toBe("true");
});

type Folder = TaskFolderTree["folders"][number];
const folderFixture = (id: string, fields: Partial<Folder> = {}): Folder => ({
  id,
  name: id,
  parentId: null,
  order: 0,
  colorSlot: 0,
  icon: null,
  version: `version-${id}`,
  path: [id],
  openCount: 0,
  directOpenCount: 0,
  createdAt: "",
  updatedAt: "",
  ...fields,
});

function organizeFolders(folders: Folder[]) {
  fixture.tree = { root: { id: null, openCount: 0, directOpenCount: 0 }, treeVersion: "tree-v1", folders };
}
const element = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
const row = (id: string) => element(`[data-task-id="${id}"]`);
const folderLine = (id: string) => element(`[data-folder-id="${id}"]`);
const button = (name: string, within: ParentNode = host) =>
  [...within.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => entry.textContent?.trim() === name || entry.getAttribute("aria-label") === name,
  )!;
const click = (target: HTMLElement) => act(async () => target.click());
const change = (target: HTMLSelectElement, value: string) =>
  act(() => {
    target.value = value;
    target.dispatchEvent(new Event("change", { bubbles: true }));
  });
const openFolder = async (id: string) => {
  await click(folderLine(id).querySelector<HTMLElement>('[data-testid="task-folder-link"]')!);
  await settle();
};
const openMenu = async (action: string, treeId?: string) => {
  await click(
    treeId ? folderLine(treeId).querySelector<HTMLElement>("[data-folder-menu]")! : get("task-folder-menu-open"),
  );
  const menu = document.querySelector<HTMLElement>('[data-testid="task-folder-menu"]')!;
  await click(button(action, menu));
  expect(menu.isConnected).toBe(false);
  await settle();
};

test("详情从独立卡片添加前置和后续，移除先确认两个端点", async () => {
  const before = makeTask("before", { title: "准备材料", readiness: "waiting" });
  const task = makeTask("current", { title: "写文案", dependentIds: ["after"], nextGroup: "none" });
  const after = makeTask("after", { title: "发布文案", prerequisiteIds: ["current"], readiness: "waiting" });
  const other = makeTask("other", { title: "备份文案", readiness: "waiting" });
  const readOnly = makeTask("locked", { title: "只读任务", readOnly: true, readiness: "waiting" });
  fixture.tasks = [before, task, after, other, readOnly];
  fixture.engine.call.mockResolvedValue({});
  render();
  await click(button("打开任务 写文案"));
  const panel = get("task-dependencies");
  expect([...panel.querySelectorAll("h3")].map((heading) => heading.textContent)).toEqual(["依赖关系"]);
  expect(panel.querySelector("select")).toBeNull();

  await click(button("添加前置", panel));
  let add = get("detail-dependency-add");
  let picker = add.querySelector<HTMLInputElement>('[role="combobox"]')!;
  typeInput(picker, before.title);
  expect(add.querySelector('[role="option"]')?.textContent).toContain(before.title);
  await click(add.querySelector<HTMLElement>('[role="option"]')!);
  await click(button("添加", add));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.dependencies.add",
    { beforeId: before.id, afterId: task.id, expectedGraphVersion: task.graphVersion },
    { write: true },
  );
  await settle();

  await click(button("添加后续", panel));
  add = get("detail-dependency-add");
  picker = add.querySelector<HTMLInputElement>('[role="combobox"]')!;
  typeInput(picker, after.title);
  expect(add.querySelector('[role="option"]')).toBeNull();
  typeInput(picker, other.title);
  await click(add.querySelector<HTMLElement>('[role="option"]')!);
  await click(button("添加", add));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.dependencies.add",
    { beforeId: task.id, afterId: other.id, expectedGraphVersion: task.graphVersion },
    { write: true },
  );
  await settle();

  const removeTrigger = button("移除关联 发布文案", panel);
  await click(removeTrigger);
  let remove = get("detail-dependency-remove");
  expect([...remove.querySelectorAll("dd")].map((endpoint) => endpoint.textContent)).toEqual([task.title, after.title]);
  expect(document.activeElement).toBe(button("取消", remove));
  await click(button("取消", remove));
  await settle();
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
  await click(removeTrigger);
  remove = get("detail-dependency-remove");
  await click(button("删除依赖", remove));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.dependencies.remove",
    { beforeId: task.id, afterId: after.id, expectedGraphVersion: task.graphVersion },
    { write: true },
  );
  await settle();
  expect(get("detail-dependency-remove")).toBeNull();
  expect(document.activeElement).toBe(button("添加后续", panel));
});

test("关系图重读后已开的详情移除删掉的前置，该任务可再次添加", async () => {
  fixture.tree = folderTree;
  const extra = makeTask("extra", { title: "补充素材", folderId: "f" });
  const review = makeTask("review", { title: "评审文案", folderId: "f" });
  const publish = makeTask("publish", {
    title: "发布上线",
    folderId: "f",
    prerequisiteIds: [review.id, extra.id],
    readiness: "waiting",
  });
  fixture.tasks = [publish, review, extra];
  render();
  await openFolder("f");
  await click(button("关系图", get("task-folder-view")));
  await settle();
  await click(get("graph-node"));
  const panel = get("task-dependencies");
  expect(button(extra.title, panel)).toBeDefined();
  await click(get("graph-refresh"));
  expect(fixture.cache.invalidateQueries).toHaveBeenCalledWith({
    queryKey: ["vault", "tasks.list", { category: "all" }],
  });

  fixture.tasks = [{ ...publish, prerequisiteIds: [review.id], graphVersion: "graph-v2" }, review, extra];
  render();
  expect(get("task-detail").dataset["detailTaskId"]).toBe(publish.id);
  expect(button(extra.title, panel)).toBeUndefined();
  expect(button(review.title, panel)).toBeDefined();
  expect(panel.textContent).not.toContain(extra.title);
  await click(button("添加前置", panel));
  const picker = get("detail-dependency-add").querySelector<HTMLInputElement>('[role="combobox"]')!;
  await click(picker);
  expect(
    [...get("detail-dependency-add").querySelectorAll('[role="option"]')].map((option) => option.textContent),
  ).toEqual([expect.stringContaining(extra.title)]);
});

const group = (id: string) => element(`[data-group="${id}"]`);
const pickedIds = () =>
  [...host.querySelectorAll<HTMLInputElement>("[data-task-id] input[type=checkbox]:checked")].map(
    (input) => input.closest<HTMLElement>("[data-task-id]")?.dataset["taskId"],
  );

test("分类复制、移动校验、删除预览版本及刷新后原操作恢复", async () => {
  const source = folderFixture("源");
  const child = folderFixture("子", { parentId: source.id, path: [source.name, "子"] });
  const destination = folderFixture("目标");
  const duplicate = folderFixture("同名", {
    name: source.name,
    parentId: destination.id,
    path: [destination.name, source.name],
  });
  const existing = folderFixture("目标里的子分类", {
    parentId: duplicate.id,
    path: [...duplicate.path, "目标里的子分类"],
  });
  const copiedRoot = folderFixture("new-root", { name: "源 副本" });
  organizeFolders([source, child, destination, duplicate, existing]);
  const task = makeTask("inside", { folderId: source.id, recoveryProblem: "任务相关的写入或删除正在恢复，派发已暂停" });
  fixture.tasks = [task];
  const preview = {
    folderIds: [source.id, child.id],
    tasks: [{ id: task.id, expectedVersion: "preview-task-version", path: task.path, title: task.title }],
    crossingEdges: [[task.id, "outside"]],
    folderCount: 2,
    taskCount: 1,
    crossingEdgeCount: 1,
    treeVersion: "preview-tree",
    graphVersion: "preview-graph",
  };
  fixture.deletionPreview = preview;
  const receipt = {
    operationId: "69790048-428d-4d54-b339-153cb1f90b92",
    folderId: source.id,
    foldersRemoved: [],
    state: "needs_attention",
    items: [
      {
        id: task.id,
        result: {
          status: "confirm-permanent",
          path: task.path,
          revision: "trash-revision",
          token: "9079e090-46fd-40cc-8dc7-00a06280c458",
        },
      },
      { id: "old", result: { status: "removed", path: ".huhu/tasks/items/old.md", disposition: "trash" } },
      { id: "conflict", result: { status: "conflict", path: ".huhu/tasks/items/conflict.md", reason: "版本已变化" } },
    ],
  };
  fixture.engine.call.mockImplementation(async (capability: string) => {
    if (capability === "tasks.folders.copy") {
      organizeFolders([source, child, destination, duplicate, existing, copiedRoot]);
      return { folderId: "new-root", name: "源 副本", folderCount: 2, taskCount: 1 };
    }
    if (capability === "tasks.folders.move") {
      const moved = { ...source, parentId: duplicate.id, path: [...duplicate.path, source.name] };
      organizeFolders([
        destination,
        duplicate,
        existing,
        moved,
        { ...child, path: [...moved.path, child.name] },
        copiedRoot,
      ]);
      return { folder: moved };
    }
    if (capability === "tasks.folders.delete") {
      fixture.deletions = [receipt];
      return receipt;
    }
    if (capability === "tasks.deletions.resume")
      return {
        ...receipt,
        state: "complete",
        items: [{ id: task.id, result: { status: "removed", path: task.path, disposition: "deleted" } }],
      };
    return { folder: source };
  });
  render();
  await openMenu("复制分类", source.id);
  await click(button("复制", get("task-copy-dialog")));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.folders.copy",
    { folderId: source.id, parentId: null, expectedTreeVersion: "tree-v1" },
    { write: true, intentKey: "intent-1" },
  );
  expect(get("task-copy-dialog").hasAttribute("data-closing")).toBe(true);
  expect(get("task-copy-receipt")).toBeNull();
  await settle();
  const copied = get("task-copy-receipt");
  expect(copied.textContent).toContain("源 副本");
  expect(copied.querySelector("p")?.getAttribute("data-folder-id")).toBe("new-root");
  expect(get("task-page-title").textContent).toBe("源 副本");
  expect(fixture.refetch).toHaveBeenCalled();
  await click(button("关闭", copied));
  expect(copied.hasAttribute("data-closing")).toBe(true);
  await settle();

  await click(button("折叠 目标 / 源", folderLine(duplicate.id)));
  expect(folderLine(existing.id)).toBeNull();
  await openMenu("移到另一父分类", source.id);
  const parent = [...host.querySelectorAll<HTMLSelectElement>("dialog select")][0]!;
  expect([...parent.options].map((option) => option.value)).toEqual([
    "",
    destination.id,
    duplicate.id,
    existing.id,
    copiedRoot.id,
  ]);
  expect(button("保存分类").disabled).toBe(true);
  expect(host.querySelector('dialog select[name="before"]')).toBeNull();
  change(parent, destination.id);
  await click(button("保存分类"));
  expect(host.textContent).toContain("目标分类已有同名子分类");
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  change(parent, duplicate.id);
  await click(button("保存分类"));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.folders.move",
    { id: source.id, parentId: duplicate.id, expectedVersion: source.version, expectedTreeVersion: "tree-v1" },
    { write: true, intentKey: "intent-2" },
  );

  await settle();
  expect(folderLine(source.id).querySelector('[data-testid="task-folder-link"]')?.getAttribute("title")).toBe(
    "目标 / 源 / 源",
  );
  expect(folderLine(child.id).querySelector('[data-testid="task-folder-link"]')?.getAttribute("title")).toBe(
    "目标 / 源 / 源 / 子",
  );
  await openFolder(source.id);
  expect(row(task.id).textContent).toContain(task.recoveryProblem);
  await openMenu("删除分类");
  expect(get("task-folder-delete-dialog").textContent).toContain("2 个分类、1 项待办、1 条跨界关系");
  await click(button("取消", get("task-folder-delete-dialog")));
  await settle();
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
  await openMenu("删除分类");
  await click(button("确认", get("task-folder-delete-dialog")));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.folders.delete",
    {
      folderId: source.id,
      expectedTreeVersion: "preview-tree",
      expectedGraphVersion: "preview-graph",
      tasks: [{ id: task.id, expectedVersion: "preview-task-version" }],
    },
    { write: true, intentKey: "intent-3" },
  );
  await settle();
  expect(get("task-delete-receipt").textContent).toContain("回收站拒收");
  expect(get("task-delete-receipt").textContent).toContain("已移入回收站");
  expect(get("task-delete-receipt").textContent).toContain("未处理，发生冲突（版本已变化）");

  act(() => root.unmount());
  root = createRoot(host);
  render();
  await click(element(`[data-testid="task-deletion-recovery"] [data-operation-id="${receipt.operationId}"]`));
  expect(get("task-deletion-recovery").textContent).toContain("暂停自动派发");
  await click(button("确认永久删除…", get("task-delete-receipt")));
  expect(fixture.engine.call).toHaveBeenCalledTimes(3);
  await click(button("永久删除", get("task-delete-receipt")));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.deletions.resume",
    {
      operationId: receipt.operationId,
      confirmations: [
        { id: task.id, confirmation: { revision: "trash-revision", token: "9079e090-46fd-40cc-8dc7-00a06280c458" } },
      ],
    },
    { write: true, intentKey: "intent-4" },
  );
  await settle();
  expect(get("task-delete-receipt").textContent).toContain("已永久删除");
});

test("批量仅全选当前可见行，串联按顺序，成环与冲突可见，混合状态可完成、重开及移动", async () => {
  organizeFolders([folderFixture("f"), folderFixture("target")]);
  const a = makeTask("a", { folderId: "f", order: 0 });
  const b = makeTask("b", { folderId: "f", order: 1, readiness: "waiting", waitingReasons: ["等待前置「a」（a）"] });
  const done = makeTask("done", {
    folderId: "f",
    status: "completed",
    readiness: "completed",
    completedAt: "2026-12-01T23:00:00Z",
  });
  fixture.tasks = [b, makeTask("outside"), done, a];
  fixture.engine.call
    .mockRejectedValueOnce(new MockCapabilityError("INVALID_INPUT", "不能成环", { cycle: ["a", "b", "a"] }))
    .mockResolvedValueOnce({ changedIds: ["b"] })
    .mockResolvedValueOnce({ changedIds: ["a", "b"] })
    .mockResolvedValueOnce({ changedIds: ["done"] })
    .mockRejectedValueOnce(new MockCapabilityError("VERSION_CONFLICT", "版本已变化", { taskId: "b" }))
    .mockResolvedValueOnce([a, { ...b, version: "b-latest" }, done])
    .mockResolvedValueOnce({ changedIds: ["a", "b"] });
  render();
  await openFolder("f");
  const bulk = (name: string) => button(name, element('[aria-label="批量操作"]'));
  const select = async () => {
    await click(button("批量选择"));
    await click(button("全选"));
  };
  await select();
  expect(get("task-page-title").textContent).toBe("已选 2 项");
  expect(pickedIds()).toEqual(["a", "b"]);
  expect(row("a").querySelector('[data-testid="task-status"]')).toBeNull();
  await click(row("a").querySelector<HTMLElement>('[data-testid="task-open"]')!);
  expect(get("task-detail")).not.toBeNull();
  expect(pickedIds()).toEqual(["a", "b"]);
  await click(get("detail-close"));
  await click(row("a").querySelector<HTMLInputElement>('input[type="checkbox"]')!);
  expect(pickedIds()).toEqual(["b"]);
  expect(get("task-detail")).toBeNull();
  await click(button("全选"));
  await click(bulk("按顺序串联"));
  await click(button("确认", get("task-chain-dialog")));
  expect(get("task-chain-dialog").textContent).toContain("a → b → a");
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.batch.chain",
    {
      tasks: [
        { id: a.id, expectedVersion: a.version },
        { id: b.id, expectedVersion: b.version },
      ],
      expectedGraphVersion: a.graphVersion,
    },
    { write: true, intentKey: "intent-1" },
  );
  await click(button("确认", get("task-chain-dialog")));
  expect(get("task-chain-dialog").hasAttribute("data-closing")).toBe(true);
  await settle();
  expect(get("task-chain-dialog")).toBeNull();

  await click(group("ended-f").querySelector("button")!);
  await select();
  expect(pickedIds()).toEqual(["a", "b", "done"]);
  await click(bulk("完成"));
  expect(get("task-status-dialog").textContent).toContain("等待前置「a」");
  await click(button("取消", get("task-status-dialog")));
  await settle();
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
  await click(bulk("完成"));
  await click(button("确认", get("task-status-dialog")));
  await settle();
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.batch.setStatus",
    {
      tasks: [a, b, done].map(({ id, version }) => ({ id, expectedVersion: version })),
      status: "completed",
      confirmedEarlyTasks: [{ id: b.id, reasons: b.waitingReasons }],
    },
    { write: true, intentKey: "intent-2" },
  );

  await select();
  await click(bulk("重开"));
  await click(button("确认", get("task-status-dialog")));
  await settle();
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.batch.setStatus",
    { tasks: [a, b, done].map(({ id, version }) => ({ id, expectedVersion: version })), status: "open" },
    { write: true, intentKey: "intent-3" },
  );

  await click(group("ended-f").querySelector("button")!);
  await select();
  await click(bulk("移动"));
  change(get("task-move-dialog").querySelector("select")!, "target");
  await click(button("确认", get("task-move-dialog")));
  expect(get("task-move-dialog").textContent).toContain("涉及：b");
  expect(fixture.refetch).toHaveBeenCalled();
  expect(button("确认", get("task-move-dialog")).disabled).toBe(true);
  const callsBeforeReview = fixture.engine.call.mock.calls.length;
  await click(button("按最新列表继续", get("task-move-dialog")));
  expect(fixture.engine.call.mock.calls.slice(callsBeforeReview)).toEqual([["tasks.list", { category: "all" }]]);
  expect(get("task-move-dialog").querySelector("select")?.value).toBe("target");
  await click(button("确认", get("task-move-dialog")));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.batch.move",
    {
      tasks: [
        { id: a.id, expectedVersion: a.version },
        { id: b.id, expectedVersion: "b-latest" },
      ],
      folderId: "target",
    },
    { write: true, intentKey: "intent-5" },
  );

  await settle();
  await click(get("task-nav-completed"));
  await settle();
  await select();
  const actions = element('[aria-label="批量操作"]');
  expect([...actions.querySelectorAll("button")].map((entry) => entry.textContent)).toEqual(["重开", "删除"]);
  await click(bulk("删除"));
  await click(button("取消", get("task-batch-delete-dialog")));
  await settle();
  expect(fixture.engine.call).toHaveBeenCalledTimes(7);
  fixture.engine.call.mockResolvedValueOnce({
    operationId: "2f92394c-0bee-4273-a4d7-2bf8cebf1f12",
    folderId: null,
    foldersRemoved: [],
    state: "complete",
    items: [{ id: done.id, result: { status: "removed", path: done.path, disposition: "trash" } }],
  });
  await click(bulk("删除"));
  await click(button("确认", get("task-batch-delete-dialog")));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.batch.delete",
    { tasks: [{ id: done.id, expectedVersion: done.version }], expectedGraphVersion: done.graphVersion },
    { write: true, intentKey: "intent-6" },
  );
  await settle();
  expect(get("task-delete-receipt").textContent).toContain("已移入回收站");
});

test("父分类批选在列表和图切换时保留可见勾选，只提交仍勾选的一项", async () => {
  organizeFolders([folderFixture("a"), folderFixture("a1", { parentId: "a" }), folderFixture("b")]);
  const t2 = makeTask("t2", { folderId: "a1", version: "t2-version" });
  const done = makeTask("done", {
    folderId: "a1",
    status: "completed",
    readiness: "completed",
    completedAt: "2026-12-01T23:00:00Z",
  });
  fixture.tasks = [
    makeTask("t1", { folderId: "a" }),
    t2,
    makeTask("unchecked", { folderId: "a1", prerequisiteIds: ["outside"] }),
    done,
    makeTask("outside", { folderId: "b" }),
  ];
  fixture.engine.call.mockResolvedValueOnce({ changedIds: [t2.id] });

  render();
  await openFolder("a");
  const foldCompleted = () => click(group("ended-a").querySelector("button")!);
  await foldCompleted();
  await click(button("批量选择"));
  await click(row(t2.id).querySelector<HTMLInputElement>('input[type="checkbox"]')!);
  await click(row(done.id).querySelector<HTMLInputElement>('input[type="checkbox"]')!);
  expect(pickedIds()).toEqual([t2.id, done.id]);
  await click(button("关系图", get("task-folder-view")));
  await settle();
  expect(get("graph-stub").dataset).toMatchObject({ folder: "a,a1", checked: "t2,done" });
  expect(get("graph-stub").dataset["eligible"]!.split(",").sort()).toEqual(["done", "t1", "t2", "unchecked"]);
  await click(get("graph-done-toggle"));
  expect(get("graph-stub").dataset["checked"]).toBe(t2.id);
  await click(get("graph-done-toggle"));
  expect(get("graph-stub").dataset["checked"]).toBe(t2.id);
  await click(button("列表", get("task-folder-view")));
  await settle();
  expect(pickedIds()).toEqual([t2.id]);
  await click(row(done.id).querySelector<HTMLInputElement>('input[type="checkbox"]')!);
  await foldCompleted();
  await foldCompleted();
  expect(pickedIds()).toEqual([t2.id]);

  await click(button("完成", element('[aria-label="批量操作"]')));
  await click(button("确认", get("task-status-dialog")));
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.batch.setStatus",
    { tasks: [{ id: t2.id, expectedVersion: t2.version }], status: "completed" },
    { write: true, intentKey: "intent-1" },
  );
});

test("按 ID 聚合分类、同名分支分开，折叠选中分类只改变导航", async () => {
  const a = folderFixture("A", { openCount: 3, directOpenCount: 1 });
  const a1 = folderFixture("a1", { parentId: a.id, path: ["A", "a1"], openCount: 1, directOpenCount: 1 });
  const deep = folderFixture("deep", { parentId: a1.id, path: ["A", "a1", "deep"] });
  const a2 = folderFixture("a2", { parentId: a.id, path: ["A", "a2"], openCount: 1, directOpenCount: 1 });
  const a3 = folderFixture("a3", { parentId: a.id, path: ["A", "a3"] });
  const b = folderFixture("B", { openCount: 1 });
  const b1 = folderFixture("b1", { parentId: b.id, name: "a1", path: ["B", "a1"], openCount: 1, directOpenCount: 1 });
  const c = folderFixture("C");
  organizeFolders([a, a1, deep, a2, a3, b, b1, c]);
  fixture.tree!.root.openCount = 6;
  const t2 = makeTask("T2", { folderId: a1.id, tags: ["待审"] });
  fixture.tasks = [
    makeTask("T1", { folderId: a.id }),
    t2,
    makeTask("T3", { folderId: deep.id, status: "completed", completedAt: "2026-12-02T00:00:00Z" }),
    makeTask("T4", { folderId: a2.id, readiness: "waiting", prerequisiteIds: ["T5"] }),
    makeTask("T5", { folderId: b1.id }),
    makeTask("T6"),
    makeTask("missing", { folderId: "unknown", folderProblem: "任务的分类不存在（unknown）" }),
  ];

  const rows = () =>
    all("task-row")
      .filter((item) => !item.closest("[hidden], [inert]"))
      .map((item) => item.dataset["taskId"])
      .sort();
  render();
  await openFolder(a.id);
  expect(rows()).toEqual(["T1", "T2", "T4"]);
  expect(row("T2").querySelector('[data-testid="task-path"]')?.textContent).toBe("a1");
  expect(row("T2").querySelector('[data-testid="task-tag-badge"]')?.textContent).toBe("#待审");
  expect(folderLine(a.id).textContent).toContain("3");
  expect(get("task-quick-target").textContent).toContain("A");
  expect(get("task-subfolder")).toBeNull();
  expect(host.querySelector("[data-sortable-handle], [data-sortable-move]")).toBeNull();

  const fold = button("折叠 A", folderLine(a.id));
  act(() => fold.focus());
  await click(fold);
  expect(document.activeElement).toBe(fold);
  expect(fold.getAttribute("aria-expanded")).toBe("false");
  expect(folderLine(a.id).querySelector('[aria-current="page"]')).not.toBeNull();
  expect(folderLine(a1.id)).toBeNull();
  expect(rows()).toEqual(["T1", "T2", "T4"]);
  await click(fold);
  await click(group("ended-A").querySelector("button")!);
  expect(rows()).toEqual(["T1", "T2", "T3", "T4"]);
  await openFolder(a1.id);
  expect(rows()).toEqual(["T2"]);
  await openFolder(b1.id);
  expect(rows()).toEqual(["T5"]);
  expect(folderLine(b1.id).querySelector('[aria-current="page"]')?.getAttribute("aria-label")).toContain("B / a1");
  await openFolder(deep.id);
  await click(group("ended-deep").querySelector("button")!);
  expect(rows()).toEqual(["T3"]);
  for (const empty of [a3.id, c.id]) {
    await openFolder(empty);
    expect(rows()).toEqual([]);
    expect(get("task-empty")).not.toBeNull();
  }
  await openFolder("@root");
  expect(rows()).toEqual(["T1", "T2", "T4", "T5", "T6", "missing"]);
  expect(row("missing").textContent).toContain("分类不可用");
  expect(row("missing").querySelector('[data-testid="task-path"]')).toBeNull();
  const badge = (id: string) => row(id).querySelector<HTMLButtonElement>('[data-testid="task-path"]')!;
  expect(badge("T2").textContent).toBe("A / a1");
  expect(badge("T5").textContent).toBe("B / a1");
  expect(badge("T6").textContent).toBe("未分类");
  await click(button("折叠 A", folderLine(a.id)));
  await click(badge("T2"));
  await settle();
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(rows()).toEqual(["T2"]);
  expect(get("task-detail")).toBeNull();
  expect(document.activeElement).toBe(folderLine(a1.id).querySelector('[aria-current="page"]'));
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("树保留分类颜色、同级顺序与改父级入口", async () => {
  organizeFolders([
    folderFixture("c", { order: 2, colorSlot: 8 }),
    folderFixture("a", { colorSlot: 3, icon: "briefcase" }),
    folderFixture("b", { order: 1, colorSlot: 4 }),
  ]);
  render();
  const glyph = folderLine("a").querySelector<HTMLElement>(".tasks-folder-glyph")!;
  expect(glyph.style.getPropertyValue("--tasks-folder-ink-light")).toBe("var(--tag-4-text)");
  expect(glyph.querySelector("svg")?.classList.contains("lucide-briefcase")).toBe(true);
  const extended = folderLine("c").querySelector<HTMLElement>(".tasks-folder-glyph")!;
  expect(extended.style.getPropertyValue("--tasks-folder-ink-light")).toBe("hsl(24 52% 33%)");
  expect(extended.style.getPropertyValue("--tasks-folder-ink-dark")).toBe("hsl(24 59% 73%)");
  expect(
    all("task-folder-link").map((link) => link.closest("[data-folder-id]")?.getAttribute("data-folder-id")),
  ).toEqual(["@root", "a", "b", "c"]);

  await act(async () =>
    folderLine("a").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })),
  );
  const menu = document.querySelector<HTMLElement>('[role="menu"][data-testid="task-folder-menu"]')!;
  expect(menu.textContent).not.toMatch(/手工排序|置顶|上移|下移/);
  expect(menu.querySelector('[role="menuitem"][data-menu-action="move"]')?.textContent).toBe("移到另一父分类");
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("U05 日历方向键跨月保留日期焦点、每天的输入草稿和同日顺序", async () => {
  const day = "2027-01-01";
  fixture.tasks = [makeTask("second", { due: day, order: 9 }), makeTask("first", { due: day, order: 1 })];
  render();
  await click(get("task-nav-calendar"));
  await settle();
  const date = (day: string) => element<HTMLButtonElement>(`[data-date="${day}"]`);
  await click(date("2026-12-31"));
  typeInput(get<HTMLInputElement>("task-quick-title"), "年底草稿");
  const move = (key: string) =>
    act(() => {
      const selected = element<HTMLButtonElement>('.tasks-calendar-grid [aria-pressed="true"]');
      selected.focus();
      selected.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });
  move("ArrowRight");
  expect(document.activeElement).toBe(date(day));
  expect(get<HTMLInputElement>("task-quick-title").value).toBe("");
  expect(all("task-row").map((row) => row.dataset["taskId"])).toEqual(["first", "second"]);
  move("ArrowDown");
  expect(document.activeElement).toBe(date("2027-01-08"));
  move("ArrowUp");
  move("ArrowLeft");
  expect(document.activeElement).toBe(date("2026-12-31"));
  expect(get<HTMLInputElement>("task-quick-title").value).toBe("年底草稿");
});

test("月历跨月、工作台时区切换与选日预填，截止完成同日只列一行", async () => {
  fixture.tasks = [
    makeTask("both", {
      due: "2026-12-02",
      status: "completed",
      readiness: "completed",
      completedAt: "2026-12-01T23:30:00Z",
    }),
    makeTask("inherited", { due: null, effectiveDue: "2026-12-04", effectiveDueSourceId: "both" }),
  ];
  const created = makeTask("new-calendar", { due: "2027-01-04" });
  fixture.engine.call.mockImplementation(async () => {
    fixture.tasks = [...fixture.tasks, created];
    return created;
  });
  render();
  await click(get("task-nav-calendar"));
  await settle();
  const date = (day: string) => element<HTMLButtonElement>(`[data-date="${day}"]`);
  const marks = (id: string) =>
    [...row(id).querySelectorAll<HTMLElement>("[data-calendar-mark]")].map((entry) => entry.dataset["calendarMark"]);
  expect(get("calendar-month").textContent).toMatch(/2026.*12/);
  expect(date("2026-12-02").getAttribute("aria-label")).toBe("2026-12-02 有截止 有完成");
  expect(get("calendar-day").querySelectorAll('[data-task-id="both"]')).toHaveLength(1);
  expect(marks("both")).toEqual(["due", "completed"]);
  const group = get("calendar-day").querySelector<HTMLButtonElement>("h2 button")!;
  await click(group);
  expect(group.getAttribute("aria-expanded")).toBe("false");
  expect(row("both").closest(".tasks-groupbox")?.hasAttribute("hidden")).toBe(true);
  await click(group);
  expect(date("2026-12-04").getAttribute("aria-label")).toBe("2026-12-04");
  await click(row("both").querySelector<HTMLElement>('[data-testid="task-open"]')!);
  expect(get<HTMLInputElement>("detail-title").value).toContain("both");
  await click(get("detail-close"));

  await click(date("2026-12-02"));
  fixture.zone = { ...fixture.zone, zone: "UTC", lastKnownZone: "UTC" };
  render();
  expect(marks("both")).toEqual(["due"]);
  await click(date("2026-12-01"));
  expect(marks("both")).toEqual(["completed"]);
  expect(
    date("2026-12-01").querySelector('.tasks-calendar-dots[aria-hidden="true"] > [data-calendar-mark="completed"]'),
  ).not.toBeNull();
  expect(date("2026-12-01").getAttribute("aria-label")).toBe("2026-12-01 有完成");
  expect(
    date("2026-12-02").querySelector('.tasks-calendar-dots[aria-hidden="true"] > [data-calendar-mark="due"]'),
  ).not.toBeNull();
  await click(button("下个月"));
  expect(get("calendar-month").textContent).toMatch(/2027.*01/);
  await click(date("2027-01-04"));
  const input = get<HTMLInputElement>("task-quick-title");
  expect(input.placeholder).toContain("2027-01-04");
  const dueDescription = document.getElementById(input.getAttribute("aria-describedby")!);
  expect(dueDescription?.hidden).toBe(true);
  expect(dueDescription?.textContent).toContain("2027-01-04");
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, created.title);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(get("task-quick-send"));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.create",
    { title: created.title, folderId: null, due: "2027-01-04" },
    { write: true, intentKey: "intent-1" },
  );
  render();
  expect(marks(created.id)).toEqual(["due"]);
  await click(button("今天", get("task-calendar")));
  expect(date("2026-12-01").getAttribute("aria-pressed")).toBe("true");
  await act(() => vi.advanceTimersByTimeAsync(15 * 60_000));
  expect(date("2026-12-02").getAttribute("aria-pressed")).toBe("true");
});

const editorTitle = () => get("task-editor").querySelector<HTMLInputElement>('input[aria-required="true"]')!;

test("目录选择返回时草稿已切换为人工任务，不登记迟到的本机目录、不重开执行配置", async () => {
  const picked = deferred<string | null>();
  const choose = vi.fn(() => picked.promise);
  fixture.picker = choose;
  render();
  await click(get("task-new"));
  typeInput(editorTitle(), "保持人工草稿");
  change(get<HTMLSelectElement>("task-type"), "agent");
  await click(get("task-pick-dir"));
  expect(choose).toHaveBeenCalledExactlyOnceWith("directory");
  change(get<HTMLSelectElement>("task-type"), "human");
  await act(async () => picked.resolve("/synthetic/unused-task-folder"));
  expect(get("task-agent-fields")).toBeNull();
  expect(editorTitle().value).toBe("保持人工草稿");
  expect(
    fixture.engine.call.mock.calls.filter(([name]) => name === "tasks.dispatch.directory" || name === "tasks.create"),
  ).toHaveLength(0);
});

test("任务目录取消不写入，过滤已删除机器，更换目录清除模型与会话", async () => {
  const picker = vi.fn(async () => null);
  fixture.picker = picker;
  fixture.targets = {
    "homecli.workspaces.local.list": [{ id: "local", name: "项目", root: "/work" }],
    "homecli.machines.list": { machines: [{ id: "active" }] },
    "homecli.workspaces.list": [
      { id: "remote", machineId: "active", name: "远程", root: "/a" },
      { id: "gone", machineId: "deleted", name: "已删除", root: "/b" },
    ],
    "tasks.dispatch.targets": [
      { provider: "codex", mode: "new", available: true },
      { provider: "codex", mode: "existing", sessionId: "first", available: true },
    ],
  };
  render();
  await click(get("task-new"));
  change(get<HTMLSelectElement>("task-type"), "agent");
  const fields = get("task-agent-fields");
  const directory = fields.querySelector<HTMLSelectElement>(".tasks-directory select")!;
  expect(directory.textContent).not.toContain("已删除");
  expect(directory.textContent).toContain("active");
  await click(get("task-pick-dir"));
  expect(picker).toHaveBeenCalledWith("directory");
  expect(fixture.engine.call).not.toHaveBeenCalledWith("tasks.dispatch.directory", expect.anything());
  change(directory, "local");
  const pair = () => fields.querySelector(".tasks-execution-pair")!.querySelectorAll<HTMLSelectElement>("select");
  expect(pair()).toHaveLength(2);
  change(pair()[0]!, "codex");
  change(pair()[1]!, pair()[1]!.options[1]!.value);
  const target = fields.querySelector<HTMLSelectElement>("select[name=executionTarget]")!;
  change(target, "session:first");
  change(directory, "remote");
  expect(fields.querySelector<HTMLSelectElement>("select[name=executionTarget]")!.value).toBe("new");
  expect(pair()[1]!.value).toBe("");
  expect(pair()[0]!.value).toBe("");
  expect(fields.textContent).not.toContain("Asia/Taipei");
  fixture.targets["homecli.machines.list"] = { machines: [] };
  render();
  expect(fields.textContent).toContain("远端机器已删除");
  expect(directory.querySelector<HTMLOptionElement>("option:checked")?.disabled).toBe(true);
});

test("未安装 CLI 时，切到 Agent 仍显示执行目标，选目录后说明不可用原因", async () => {
  fixture.targets = {
    "homecli.workspaces.local.list": [{ id: "local", name: "项目", root: "/work" }],
    "tasks.dispatch.targets": [{ provider: "codex", mode: "new", available: false, reason: "provider_not_installed" }],
  };
  render();
  await click(get("task-new"));
  expect(get("task-agent-fields")).toBeNull();
  change(get<HTMLSelectElement>("task-type"), "agent");
  const fields = get<HTMLFieldSetElement>("task-agent-fields");
  expect(fields.hidden).toBe(false);
  const cli = fields.querySelector<HTMLSelectElement>('select[aria-label="任务 CLI"]')!;
  expect(cli.disabled).toBe(true);
  expect(cli.textContent).toContain("先选择工作目录");
  change(fields.querySelector<HTMLSelectElement>(".tasks-directory select")!, "local");
  const codex = cli.querySelector<HTMLOptionElement>('option[value="codex"]')!;
  expect(codex.disabled).toBe(true);
  expect(codex.textContent).toContain("在执行机器上未找到该 CLI");
  expect(fields.querySelector<HTMLSelectElement>('select[aria-label="模型"]')!.disabled).toBe(true);
  expect(fields.querySelector<HTMLOptionElement>('select[name="executionTarget"] option[value="new"]')!.disabled).toBe(
    true,
  );
});

test("tasks.new 经导航确认后打开详细新建，首次加载期间重复请求只开一次", async () => {
  const { createTasksContributions } = await import("../src/ui/contributions.js");
  const { TasksModule } = await import("../src/ui/TasksModule.js");
  const { TasksHomeWidget, TasksHomeWidgetConfig } = await import("../src/ui/HomeWidget.js");
  const navigate = vi.fn<(onOpen: () => void) => void>();
  const tasks = createTasksContributions(navigate, { TasksModule, TasksHomeWidget, TasksHomeWidgetConfig });
  const View = tasks.modules[0]!.component;
  const command = tasks.commands[0]!;
  expect(command).toMatchObject({ id: "tasks.new", title: "新建任务", plugin: "tasks" });
  const show = () =>
    act(() =>
      root.render(
        <MotionProvider preference="full">
          <View section="" onSection={vi.fn()} />
        </MotionProvider>,
      ),
    );
  fixture.zone = { ...fixture.zone, zone: null, lastKnownZone: null };
  command.run();
  show();
  expect(get("task-editor")).toBeNull();
  navigate.mock.calls[0]![0]();
  command.run();
  navigate.mock.calls[1]![0]();
  fixture.zone = { ...fixture.zone, zone: "Asia/Taipei", lastKnownZone: "Asia/Taipei" };
  show();
  expect(all("task-editor")).toHaveLength(1);
  expect(editorTitle().value).toBe("");
  expect(fixture.engine.call).not.toHaveBeenCalledWith("tasks.create", expect.anything(), expect.anything());
});

test("详细新建按原型顺序排列通用字段，Agent 目标接在正文之后", async () => {
  render();
  await click(get("task-new"));
  const editor = get("task-editor");
  const fields = [
    editorTitle(),
    ...["task-body", "task-folder", "task-tags", "task-due", "task-type"].map((id) => get(id)),
  ];
  function expectFieldOrder(order: HTMLElement[]) {
    for (const [index, field] of order.slice(1).entries()) {
      expect(order[index]!.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  }
  expectFieldOrder(fields);
  expect(get("task-start-at")).toBeNull();
  expect(editor.querySelector(".hu-form-aside, .hu-form-advanced")).toBeNull();
  expect(get("task-agent-fields")).toBeNull();
  change(get<HTMLSelectElement>("task-type"), "agent");
  const agent = get("task-agent-fields");
  expectFieldOrder([...fields, agent, get("task-available-at")]);
  expect(agent.querySelector("legend")?.textContent).toBe("Agent 执行目标");
  expect(agent.contains(get("task-available-at"))).toBe(true);
  expect(agent.textContent).toContain("浏览器无法选择本机目录");
  expect(get("task-pick-dir")).toBeNull();
});

test("U05 新建草稿保留前置，目标失效时阻止提交并允许清除", async () => {
  const prerequisite = makeTask("prior", { title: "校稿" });
  fixture.tasks = [prerequisite];
  fixture.engine.call.mockResolvedValue(makeTask("saved"));
  render();
  await click(get("task-new"));
  typeInput(editorTitle(), "印刷");
  await click(get("task-planning"));
  const picker = () => get("task-editor").querySelector<HTMLInputElement>('[aria-label="前置任务"]')!;
  typeInput(picker(), "校稿");
  act(
    () => void picker().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })),
  );
  await click(button("取消", get("task-editor")));
  await settle();
  await click(get("task-new"));
  expect(picker().value).toContain("校稿");
  fixture.tasks = [];
  render();
  await click(get("task-save"));
  expect(get("task-editor").textContent).toContain("前置任务已不可用");
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await click(button("清除前置", get("task-editor")));
  await click(get("task-save"));
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.create",
    expect.objectContaining({ title: "印刷" }),
    { write: true, intentKey: "intent-1" },
  );
  expect(fixture.engine.call.mock.calls[0]![1]).not.toHaveProperty("prerequisiteIds");
});

test("保存后在退场动画中重开编辑器，聚焦干净的新标题并忽略旧退场", async () => {
  fixture.engine.call.mockResolvedValue(makeTask("saved", { title: "刚保存的任务" }));
  render();
  const trigger = get("task-new");
  trigger.focus();
  await click(trigger);
  typeInput(editorTitle(), "刚保存的任务");
  const previous = get("task-editor");
  await click(get("task-save"));
  expect(previous.hasAttribute("data-closing")).toBe(true);
  await click(trigger);
  expect(editorTitle().value).toBe("");
  expect(document.activeElement).toBe(editorTitle());
  await settle();
  expect(get("task-editor")).not.toBe(previous);
  expect(get("task-editor").hasAttribute("open")).toBe(true);
});

test("列表与详情切换布局中，保存新任务后直接打开该任务的详情", async () => {
  const created = makeTask("saved", { title: "刚保存的任务" });
  fixture.width = 900;
  fixture.engine.call.mockImplementation(async () => {
    fixture.tasks = [created];
    return created;
  });
  render();
  await click(get("task-new"));
  typeInput(editorTitle(), created.title);
  await click(get("task-save"));
  await settle();

  const detail = get("task-detail");
  expect(get("task-editor")).toBeNull();
  expect(detail.dataset["detailTaskId"]).toBe(created.id);
  expect(detail.getAttribute("aria-label")).toBe(`任务详情 ${created.title}`);
  expect(detail.closest('[aria-hidden="true"], [inert]')).toBeNull();
  const row = get("task-open");
  expect(row.getAttribute("aria-label")).toBe(`打开任务 ${created.title}`);
  expect(row.closest('[aria-hidden="true"][inert]')).not.toBeNull();
});

test("2099 年月历新任务的行归位后可立刻打开详情", async () => {
  vi.setSystemTime(new Date("2099-04-10T04:00:00Z"));
  const task = makeTask("calendar-now", { title: "选日新建的两条提醒", due: "2099-05-04", effectiveDue: "2099-05-04" });
  fixture.engine.call.mockImplementation(async (capability: string) => {
    expect(capability).toBe("tasks.create");
    fixture.tasks = [task];
    return task;
  });
  render();
  await click(get("task-nav-calendar"));
  await click(button("下个月"));
  await click(element('[data-date="2099-05-04"]'));
  typeInput(get<HTMLInputElement>("task-quick-title"), task.title);
  await click(get("task-quick-send"));
  render();
  await act(() => {
    row(task.id).closest(".hu-swipe-row-scroller")!.dispatchEvent(new Event("scroll"));
    row(task.id).closest(".hu-swipe-row-scroller")!.dispatchEvent(new Event("scrollend"));
    row(task.id).querySelector<HTMLElement>('[data-testid="task-open"]')!.click();
  });
  expect(get<HTMLInputElement>("detail-title").value).toBe(task.title);
});
function typeInput(control: HTMLInputElement | HTMLTextAreaElement, value: string) {
  act(() => {
    const type = control instanceof HTMLInputElement ? HTMLInputElement : HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(type.prototype, "value")!.set!.call(control, value);
    control.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

test.each(["success", "error"] as const)("日历日期切换后，迟到的 %s 回执只影响提交日草稿", async (result) => {
  const first = "2026-12-02";
  const second = "2026-12-03";
  const date = (day: string) => element<HTMLButtonElement>(`[data-date="${day}"]`);
  const response = deferred<TaskDto>();
  const created = makeTask("new", { title: "同名任务", due: first });
  fixture.engine.call.mockReturnValueOnce(response.promise).mockResolvedValueOnce(created);
  render();
  await click(get("task-nav-calendar"));
  await settle();
  const quick = get<HTMLInputElement>("task-quick-title");
  typeInput(quick, created.title);
  await click(get("task-quick-send"));
  await click(date(second));
  expect(quick.value).toBe("");
  typeInput(quick, created.title);
  await act(async () => {
    if (result === "success") response.resolve(created);
    else response.reject(new Error("回执丢失"));
  });
  expect(quick.value).toBe(created.title);
  expect(host.textContent).not.toContain("回执丢失");
  expect(get<HTMLButtonElement>("task-quick-send").disabled).toBe(false);

  await click(date(first));
  if (result === "success") {
    expect(quick.value).toBe("");
  } else {
    expect(quick.value).toBe(created.title);
    expect(host.textContent).toContain("回执丢失");
    fixture.engine.readOperation.mockRejectedValueOnce(new MockCapabilityError("NOT_FOUND", "未受理"));
    await click(get("task-quick-send"));
    expect(fixture.engine.readOperation).toHaveBeenCalledWith({ capability: "tasks.create", intentKey: "intent-1" });
    expect(fixture.engine.call.mock.calls[1]).toEqual(fixture.engine.call.mock.calls[0]);
  }
  expect(fixture.engine.call).toHaveBeenNthCalledWith(
    1,
    "tasks.create",
    { title: created.title, folderId: null, due: first },
    { write: true, intentKey: "intent-1" },
  );
});

test("滤选取消和应用都保留共享离场，取消丢弃未应用选项", async () => {
  render();
  await click(get("task-filter-open"));
  const filter = get<HTMLDialogElement>("task-filter-dialog");
  const type = filter.querySelector("select")!;
  change(type, "agent");
  await click(button("取消", filter));
  expect(filter.hasAttribute("data-closing")).toBe(true);
  await settle();
  expect(get("task-filter-dialog")).toBeNull();
  await click(get("task-filter-open"));
  expect(get("task-filter-dialog").querySelector("select")!.value).toBe("");
  await click(get("task-filter-apply"));
  expect(get("task-filter-dialog").hasAttribute("data-closing")).toBe(true);
  await settle();
  expect(get("task-filter-dialog")).toBeNull();
});

test.each(["cancel", "esc", "backdrop"] as const)("详细新建经 %s 关闭且恢复字段，保存后清空", async (entry) => {
  organizeFolders([folderFixture("work")]);
  fixture.engine.call.mockResolvedValue(makeTask("created"));
  render();
  await click(get("task-new"));
  const editor = get<HTMLDialogElement>("task-editor");
  typeInput(editorTitle(), "详细草稿");
  typeInput(editor.querySelector("textarea")!, "待恢复正文");
  change(get<HTMLSelectElement>("task-folder"), "work");
  if (entry === "cancel") await click(button("取消", editor));
  else if (entry === "esc") await act(async () => editor.dispatchEvent(new Event("cancel", { cancelable: true })));
  else {
    expect(editor.getAttribute("closedby")).toBe("any");
    const outside = (type: "pointerdown" | "pointerup") =>
      act(() => {
        editor.dispatchEvent(
          new PointerEvent(type, { bubbles: true, pointerId: 1, isPrimary: true, button: 0, clientX: -1, clientY: -1 }),
        );
      });
    await outside("pointerdown");
    expect(editor.open).toBe(true);
    expect(editor.hasAttribute("data-closing")).toBe(false);
    expect(editorTitle().value).toBe("详细草稿");
    await outside("pointerup");
  }
  expect(editor.hasAttribute("data-closing")).toBe(true);
  await settle();
  expect(get("task-editor")).toBeNull();
  await click(get("task-new"));
  expect(editorTitle().value).toBe("详细草稿");
  expect(get("task-editor").querySelector("textarea")!.value).toBe("待恢复正文");
  expect(get<HTMLSelectElement>("task-folder").value).toBe("work");
  await click(get("task-save"));
  expect(get("task-editor").hasAttribute("data-closing")).toBe(true);
  await settle();
  await click(get("task-new"));
  expect(editorTitle().value).toBe("");
  expect(get("task-editor").querySelector("textarea")!.value).toBe("");
  expect(get<HTMLSelectElement>("task-folder").value).toBe("");
});

test.each(["Esc", "Enter"])("单栏导航搜索 %s 后焦点回到当前页标题", async (key) => {
  fixture.width = 600;
  render();
  await click(get("task-nav-toggle"));
  await act(() => vi.advanceTimersByTimeAsync(0));
  const search = get<HTMLInputElement>("task-search");
  expect(document.activeElement).toBe(search);
  if (key === "Esc")
    await act(async () => get("task-nav-drawer").dispatchEvent(new Event("cancel", { cancelable: true })));
  else {
    typeInput(search, "测试");
    await act(async () => search.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  }
  await settle();
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(document.activeElement).toBe(get("task-page-title"));
  expect(get("task-workspace").dataset["sidebar"]).toBe("closed");
});

test("详情来源被删除时避开折叠组，返焦到仍可见的相邻任务", async () => {
  fixture.width = 600;
  fixture.tasks = [
    makeTask("hidden", { effectiveDue: "2026-11-01" }),
    makeTask("origin"),
    makeTask("neighbor", { order: 10 }),
  ];
  render();
  await click(group("overdue").querySelector("button")!);
  const original = row("origin").querySelector<HTMLButtonElement>('[data-testid="task-open"]')!;
  original.focus();
  await click(original);
  await settle();
  fixture.tasks = fixture.tasks.filter(({ id }) => id !== "origin");
  render();
  await settle();
  expect(document.activeElement).toBe(row("neighbor").querySelector('[data-testid="task-open"]'));
});

test("A19 一批任务消失后按原逻辑邻序还焦，每轮不重复从可见行查所有旧 ID", async () => {
  fixture.width = 600;
  const missing = Array.from({ length: 64 }, (_, index) => makeTask(`missing-${index}`, { order: index + 1 }));
  fixture.tasks = [
    makeTask("origin"),
    ...missing,
    makeTask("preferred", { order: 80 }),
    makeTask("other", { order: 81 }),
  ];
  render();
  const origin = row("origin").querySelector<HTMLButtonElement>('[data-testid="task-open"]')!;
  origin.focus();
  await click(origin);
  await settle();
  // The two survivors trade DOM positions. The original order still gives "preferred" priority.
  const reads = vi.spyOn(Element.prototype, "closest");
  try {
    fixture.tasks = [makeTask("other", { order: 1 }), makeTask("preferred", { order: 2 })];
    render();
    await settle();
    expect(document.activeElement).toBe(row("preferred").querySelector('[data-testid="task-open"]'));
    const lookups = reads.mock.calls.filter(([selector], index) => {
      const element: unknown = reads.mock.contexts[index];
      return (
        selector === "[data-task-id]" &&
        element instanceof Element &&
        element.getAttribute("data-testid") === "task-open"
      );
    });
    expect(lookups.length).toBeGreaterThan(0);
    // Allow multiple physical focus transitions, but not a full DOM walk for each of 64 unseen identities.
    expect(lookups.length).toBeLessThan(32);
  } finally {
    reads.mockRestore();
  }
});

test("行删除事件先于回执，原位保留至收缩结束后交接焦点", async () => {
  const response = deferred<unknown>();
  fixture.engine.call.mockReturnValueOnce(response.promise);
  fixture.tasks = [makeTask("before", { order: 1 }), makeTask("origin", { order: 2 }), makeTask("after", { order: 3 })];
  render();
  const original = row("origin");
  const shell = original.closest<HTMLElement>("[data-swipe-variant]")!;
  const deleteButton = shell.querySelector<HTMLButtonElement>(".hu-swipe-row-delete")!;
  deleteButton.focus();
  await click(deleteButton);
  await click(button("移到系统回收站", get("task-row-delete-dialog")));
  expect(fixture.engine.call).toHaveBeenCalledOnce();

  fixture.tasks = fixture.tasks.filter(({ id }) => id !== "origin");
  render();
  expect(all("task-row").map((task) => task.dataset["taskId"])).toEqual(["before", "origin", "after"]);
  expect(row("origin")).toBe(original);
  expect(shell.hasAttribute("data-collapsing")).toBe(false);
  await act(async () => response.resolve({ status: "removed" }));
  expect(shell.hasAttribute("data-collapsing")).toBe(true);
  expect(shell.hasAttribute("inert")).toBe(true);
  await settle();
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(row("origin")).toBeNull();
  expect(document.activeElement).toBe(row("after").querySelector('[data-testid="task-open"]'));
});

const blurDetail = async (field: HTMLElement = get("detail-title")) => {
  await act(async () => {
    field.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  });
};
test("原操作结果未知时重试只核对，确认成功后保留在途新输入", async () => {
  const first = makeTask("lost", { title: "初稿", version: "v1" });
  fixture.tasks = [first];
  fixture.engine.call
    .mockRejectedValueOnce(new Error("响应丢失"))
    .mockResolvedValueOnce({ ...first, title: "第一次", version: "v2" })
    .mockResolvedValueOnce({ ...first, title: "第二次", version: "v3" });
  fixture.engine.readOperation
    .mockResolvedValueOnce({ capability: "tasks.update", state: "unknown", operationId: "x" })
    .mockResolvedValueOnce({
      capability: "tasks.update",
      state: "completed",
      operationId: "x",
      result: { ok: true, data: { id: first.id } },
    });
  render();
  await click(get("task-open"));
  const title = get<HTMLInputElement>("detail-title");
  typeInput(title, "第一次");
  await blurDetail(title);
  typeInput(title, "第二次");
  await click(button("重试"));
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  await click(button("重试"));
  expect(fixture.engine.readOperation).toHaveBeenCalledTimes(2);
  expect(fixture.engine.call.mock.calls.map(([name]) => name)).toEqual(["tasks.update", "tasks.read", "tasks.update"]);
  expect(fixture.engine.call.mock.calls[2]?.[1]).toMatchObject({ expectedVersion: "v2", patch: { title: "第二次" } });
  expect(title.value).toBe("第二次");
});
test.each([
  ["重试", "撤权"],
  ["重试", "卸载"],
  ["核对草稿与原操作", "撤权"],
  ["核对草稿与原操作", "卸载"],
])("%s 等待更新回执时%s，停止读取并保留原意图供再次核对", async (action, change) => {
  const { browserDraftStorage } = await import("../../../packages/workbench/src/state/browser-drafts.js");
  const task = makeTask("pending-update", { title: "原任务", version: "v1" });
  const storage = browserDraftStorage(fixture.engine.endpoint!, "tasks/" + task.id)!;
  const latest = { ...task, title: "已提交标题", version: "v2" };
  const receipt = {
    capability: "tasks.update",
    state: "completed",
    operationId: "original",
    result: { ok: true, data: { id: task.id } },
  };
  const first = deferred<typeof receipt>();
  fixture.tasks = [task];
  fixture.engine.call.mockRejectedValueOnce(new Error("响应丢失")).mockResolvedValueOnce(latest);
  fixture.engine.readOperation.mockReturnValueOnce(first.promise).mockResolvedValueOnce(receipt);
  render();
  await click(get("task-open"));
  typeInput(get<HTMLInputElement>("detail-title"), latest.title);
  await blurDetail(get("detail-title"));
  const intentKey = fixture.engine.call.mock.calls[0]![2].intentKey;
  const reopen = async () => {
    act(() => root.render(null));
    render();
    await click(get("task-open"));
  };
  if (action !== "重试") await reopen();
  await click(button(action));
  expect(fixture.engine.readOperation).toHaveBeenCalledExactlyOnceWith({ capability: "tasks.update", intentKey });
  if (change === "卸载") act(() => root.render(null));
  else {
    fixture.readOnly = true;
    render();
    expect(get("task-detail-editor").textContent).toContain("复制本地修改");
  }
  await act(async () => first.resolve(receipt));
  expect(fixture.engine.call.mock.calls.map(([cap]) => cap)).toEqual(["tasks.update"]);
  expect(JSON.parse(storage.read()!)).toMatchObject({
    inFlight: { intentKey, capability: "tasks.update" },
    patch: { title: latest.title },
  });

  if (change === "卸载") await reopen();
  else {
    fixture.readOnly = false;
    render();
  }
  await click(button(change === "卸载" ? "核对草稿与原操作" : action));
  expect(fixture.engine.readOperation).toHaveBeenNthCalledWith(2, { capability: "tasks.update", intentKey });
  expect(fixture.engine.call.mock.calls.map(([cap]) => cap)).toEqual(["tasks.update", "tasks.read"]);
  expect(storage.read()).toBeNull();
});

test("其他窗口只改了正文时合并最新基线并自动重交标题", async () => {
  const row = makeTask("distinct", { title: "旧标题", body: "旧正文", version: "v1" });
  const fresh = { ...row, body: "他人修改", version: "v2", editHash: "fresh" };
  fixture.tasks = [row];
  fixture.engine.call
    .mockRejectedValueOnce(new MockCapabilityError("VERSION_CONFLICT", "冲突"))
    .mockResolvedValueOnce(fresh)
    .mockResolvedValueOnce({ ...fresh, title: "新标题", version: "v3" });
  render();
  await click(get("task-open"));
  typeInput(get<HTMLInputElement>("detail-title"), "新标题");
  await blurDetail();
  expect(fixture.engine.call.mock.calls[2]?.[1]).toMatchObject({
    expectedVersion: "v2",
    baseEditHash: "fresh",
    patch: { title: "新标题" },
  });
  expect(get("task-body").querySelector("textarea")!.value).toBe("他人修改");
});
test("采用新版仅放弃冲突标题，同时保存未冲突正文", async () => {
  const first = makeTask("merge", { title: "初稿", body: "原文", version: "v1" });
  const next = { ...first, title: "外部标题", version: "v2" };
  fixture.tasks = [first];
  fixture.engine.call
    .mockRejectedValueOnce(new MockCapabilityError("VERSION_CONFLICT", "版本冲突"))
    .mockResolvedValueOnce(next)
    .mockResolvedValueOnce({ ...next, body: "新正文", version: "v3" });
  render();
  await click(get("task-open"));
  typeInput(get<HTMLInputElement>("detail-title"), "我的标题");
  typeInput(get("task-body").querySelector("textarea")!, "新正文");
  await blurDetail();
  await click(button("采用新版"));
  expect(fixture.engine.call.mock.calls[2]?.[1].patch).toEqual({ body: "新正文" });
  expect(get<HTMLInputElement>("detail-title").value).toBe("外部标题");
});
test("中文组合期间离焦仅在结束后保存一次，旧回执不覆盖后续编辑", async () => {
  const original = makeTask("ime", { title: "甲", version: "v1" });
  fixture.tasks = [original];
  const receipt = deferred<TaskDto>();
  fixture.engine.call
    .mockReturnValueOnce(receipt.promise)
    .mockResolvedValueOnce({ ...original, title: "最终稿", version: "v3" });
  render();
  await click(get("task-open"));
  const title = get<HTMLInputElement>("detail-title");
  act(() => title.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true })));
  typeInput(title, "拼");
  await blurDetail(title);
  expect(fixture.engine.call).not.toHaveBeenCalled();
  typeInput(title, "拼音");
  await act(async () => {
    title.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  });
  expect(fixture.engine.call.mock.calls[0]?.[1].patch).toEqual({ title: "拼音" });
  typeInput(title, "最终稿");
  await blurDetail(title);
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  await act(async () => receipt.resolve({ ...original, title: "拼音", version: "v2" }));
  expect(fixture.engine.call.mock.calls[1]?.[1]).toMatchObject({ expectedVersion: "v2", patch: { title: "最终稿" } });
  expect(title.value).toBe("最终稿");
  expect(get("task-save-state").textContent).toBe("已保存");
});

function dispatchTask(availableAt: string | null) {
  const task = makeTask("dispatch", {
    type: "agent",
    execution: { spaceId: "space", provider: "codex", model: null, effort: null, fast: false },
    availableAt,
    due: "2099-12-01",
  });
  fixture.targets["tasks.dispatch.summaries"] = [
    {
      taskId: task.id,
      inputRevision: task.inputRevision,
      inputHash: task.inputHash,
      state: "unsubmitted",
      occupied: false,
      occupiedByOtherInput: false,
    },
  ];
  return task;
}

async function typeDispatchTime(parts: Record<string, string>) {
  for (const [part, digits] of Object.entries(parts)) {
    const segment = get("task-available-at").querySelector<HTMLElement>(`[data-segment="${part}"]`)!;
    await act(() => segment.focus());
    for (const data of digits)
      await act(() =>
        segment.dispatchEvent(
          new InputEvent("beforeinput", { data, inputType: "insertText", bubbles: true, cancelable: true }),
        ),
      );
  }
}

test("最早派遣时间从夏令时缺口逐段改成重复时刻，只提交选定的较晚时刻", async () => {
  fixture.zone = { ...fixture.zone, zone: "America/New_York", lastKnownZone: "America/New_York" };
  const task = dispatchTask(null);
  const availableAt = "2026-11-01T06:30:00.000Z";
  fixture.tasks = [task];
  fixture.engine.call.mockResolvedValueOnce({ ...task, availableAt, version: "v2" });
  render();
  await click(get("task-open"));
  await typeDispatchTime({ year: "2026", month: "03", day: "08", hour: "02", minute: "30" });
  await act(() => get("detail-title").focus());
  expect(get("task-available-at").textContent).toContain("此时区没有这个时间");
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await typeDispatchTime({ year: "2026", month: "11", day: "01", hour: "01", minute: "30" });
  const trigger = button("选择最早派遣时间");
  await act(() => trigger.focus());
  await click(trigger);
  expect(get("task-save-state").textContent).toBe("待处理");
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await click(document.querySelector<HTMLElement>('.hu-date-occurrences input[value="later"]')!.closest("label")!);
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.update",
    expect.objectContaining({ id: task.id, patch: { availableAt } }),
    expect.objectContaining({ write: true }),
  );
  expect(get("task-save-state").textContent).toBe("已保存");
});

test.each(["移出分段", "直接切换任务"])("最早派遣时间逐段改写后%s只提交完整值", async (finish) => {
  const task = dispatchTask("2026-11-01T01:30:00.000Z");
  const availableAt = "2027-11-02T01:30:00.000Z";
  fixture.tasks = [task, makeTask("next")];
  fixture.engine.call.mockResolvedValueOnce({ ...task, availableAt, version: "v2" });
  render();
  await act(async () => requestOpenTask(task.id));
  await typeDispatchTime({ year: "2027", day: "02" });
  expect(fixture.engine.call).not.toHaveBeenCalled();
  if (finish === "移出分段") await act(async () => get("detail-title").focus());
  else {
    await act(async () => requestOpenTask("next"));
    expect(get("task-detail").dataset["detailTaskId"]).toBe("next");
  }
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.update",
    expect.objectContaining({ id: task.id, patch: { availableAt } }),
    expect.objectContaining({ write: true }),
  );
});

test("详情不展示排序值，差量保存只提交修改的正文", async () => {
  const original = makeTask("plan", { order: 41, editHash: "base", body: "待办正文" });
  fixture.tasks = [original];
  fixture.engine.call.mockResolvedValueOnce({ ...original, body: "新的待办正文" });
  render();
  await click(get("task-open"));
  expect(get("task-order")).toBeNull();
  expect(get("task-detail").textContent).not.toMatch(/排序优先级|最早可做时间/);
  typeInput(get("task-body").querySelector("textarea")!, "新的待办正文");
  await blurDetail(get("task-body").querySelector("textarea")!);
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.update",
    { id: original.id, expectedVersion: original.version, baseEditHash: "base", patch: { body: "新的待办正文" } },
    { write: true, intentKey: "intent-1" },
  );
  expect(get("detail-save")).toBeNull();
});

test("正文端口就绪不重渲任务表单，保存仍刷新并读取正文", async () => {
  const original = makeTask("draft", { body: "原正文" });
  fixture.tasks = [original];
  fixture.engine.call.mockResolvedValueOnce({ ...original, body: "新正文" });
  render();
  await click(get("task-open"));
  expect(fixture.renderMarkdownInput).toHaveBeenCalledWith("task-body-draft");
  fixture.renderMarkdownInput.mockClear();
  act(() => fixture.reconnectBody!());
  expect(fixture.renderMarkdownInput).not.toHaveBeenCalledWith("task-body-draft");

  typeInput(get("task-body").querySelector("textarea")!, "新正文");
  await blurDetail();
  expect(fixture.flush).toHaveBeenCalledOnce();
  expect(fixture.engine.call.mock.calls[0]?.[1].patch).toEqual({ body: "新正文" });
});

test("打开详情接收外部正文和新修订，已有本地草稿时保留编辑基线", async () => {
  const original = makeTask("external", { body: "原正文", version: "v1", editHash: "hash1" });
  fixture.tasks = [original];
  render();
  await click(get("task-open"));
  const body = get("task-body").querySelector("textarea")!;
  const latest = { ...original, body: "外部正文", version: "v2", editHash: "hash2" };
  fixture.tasks = [latest];
  render();
  expect(body.value).toBe("外部正文");
  typeInput(body, "本地正文");
  fixture.tasks = [{ ...latest, body: "后来的修改", version: "v3", editHash: "hash3" }];
  render();
  expect(body.value).toBe("本地正文");
  fixture.engine.call
    .mockRejectedValueOnce(new MockCapabilityError("VERSION_CONFLICT", "版本冲突"))
    .mockResolvedValueOnce(fixture.tasks[0]);
  await blurDetail();
  expect(fixture.engine.call.mock.calls[0]?.[1]).toEqual({
    id: original.id,
    expectedVersion: "v2",
    baseEditHash: "hash2",
    patch: { body: "本地正文" },
  });
});

test("缺失分类的标题差量沿用原版本，冲突核对后只重交本人编辑", async () => {
  const original = makeTask("name", {
    title: "原始标题",
    body: "原来第一行\r\n原来第二行",
    folderId: "missing",
    folderProblem: "分类不存在",
    version: "old",
    editHash: "old-hash",
  });
  const latest = { ...original, title: "外部修改", body: "新正文", version: "new", editHash: "new-hash" };
  fixture.tasks = [original];
  fixture.engine.call
    .mockRejectedValueOnce(new MockCapabilityError("VERSION_CONFLICT", "版本冲突"))
    .mockResolvedValueOnce(latest)
    .mockResolvedValueOnce({ ...latest, title: "我的草稿" });
  render();
  await click(get("task-open"));

  typeInput(get("task-detail-editor").querySelector<HTMLInputElement>('input[aria-required="true"]')!, "我的草稿");
  await blurDetail();
  expect(fixture.engine.call.mock.calls[0]?.[1]).toEqual({
    id: original.id,
    expectedVersion: "old",
    baseEditHash: "old-hash",
    patch: { title: "我的草稿" },
  });
  expect(get("task-detail-editor").querySelector<HTMLInputElement>('input[aria-required="true"]')!.value).toBe(
    "我的草稿",
  );
  expect(host.textContent).toContain("外部修改");
  expect(button("采用新版")).toBeDefined();
  const table = get("task-detail-editor").querySelector('table[aria-label="字段冲突对比"]')!;
  expect(table.textContent).toContain("我的草稿");
  expect(table.textContent).not.toContain('"我的草稿"');
  expect(table.textContent).toContain("外部修改");
  expect(table.textContent).not.toContain("任务内容");
  await click(button("取消离开"));
  expect(get("task-detail").dataset["detailTaskId"]).toBe(original.id);
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
  await click(button("继续核对版本"));
  await click(button("基于最新版本重提"));
  expect(get("task-body").querySelector("textarea")?.value).toBe("新正文");
  expect(fixture.engine.call.mock.calls[2]?.[1]).toEqual({
    id: original.id,
    expectedVersion: "new",
    baseEditHash: "new-hash",
    patch: { title: "我的草稿" },
  });
  expect(get("task-detail").dataset["detailTaskId"]).toBe(original.id);
});

test.each([
  ["", null],
  ["new-folder", "new-folder"],
])("显式选择分类 %s 才写入归属", async (choice, folderId) => {
  const task = makeTask("lost", { folderId: "missing" });
  fixture.tasks = [task];
  organizeFolders([folderFixture("new-folder")]);
  fixture.engine.call.mockResolvedValueOnce({ ...task, folderId });
  render();
  await click(get("task-open"));
  const select = get<HTMLSelectElement>("task-folder");
  act(() => {
    select.value = choice ?? "";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
  expect(fixture.engine.call.mock.calls[0]?.[1].patch).toEqual({ folderId });
});

test("Agent 未选 CLI 时允许切页和点击空白收起，重新打开恢复草稿，不提交无效配置", async () => {
  const { localExitRequest } = await import("../../../packages/workbench/src/state/exit-participants.js");
  const original = makeTask("agent-incomplete");
  fixture.tasks = [original];
  render();
  await click(get("task-open"));
  await click(button("Agent 执行", get("task-mode")));
  expect(get("task-agent-fields")).not.toBeNull();
  typeInput(get("task-body").querySelector("textarea")!, "尚未选 CLI 的正文");
  typeInput(get("comment-input").querySelector("textarea")!, "未发表的评论");
  const guard = fixture.registerLeaveGuard.mock.calls.at(-1)![0];
  await act(async () => {
    expect(await guard(localExitRequest("vault"))).toBe(false);
    expect(await guard(localExitRequest("navigation"))).toBe(true);
  });
  await click(get("task-list"));
  await settle();
  expect(get("task-workspace").dataset["detail"]).toBe("closed");
  await click(get("task-open"));
  expect(get("task-agent-fields")).not.toBeNull();
  expect(get("task-body").querySelector("textarea")!.value).toBe("尚未选 CLI 的正文");
  expect(get("comment-input").querySelector("textarea")!.value).toBe("未发表的评论");
  await click(get("detail-close"));
  await settle();
  expect(get("task-workspace").dataset["detail"]).toBe("closed");
  expect(fixture.engine.call.mock.calls.some(([name]) => name === "tasks.update")).toBe(false);
});

test("切换任务先处理原正文，失败保留草稿，重试保存后才导航", async () => {
  const task = makeTask("T2");
  fixture.tasks = [task, makeTask("T1")];
  render();
  await click(row("T2").querySelector("button[data-testid=task-open]")!);
  typeInput(get("task-body").querySelector("textarea")!, "未保存正文");
  fixture.engine.call
    .mockRejectedValueOnce(new MockCapabilityError("INVALID_INPUT", "写入失败"))
    .mockResolvedValueOnce({ ...task, body: "未保存正文" });
  await act(async () => {
    requestOpenTask("T1");
  });
  expect(get("task-detail").dataset["detailTaskId"]).toBe("T2");
  expect(get("task-body").querySelector("textarea")?.value).toBe("未保存正文");
  expect(host.textContent).toContain("写入失败");
  await click(button("重试"));
  await act(async () => {
    requestOpenTask("T1");
  });
  expect(get("task-detail").dataset["detailTaskId"]).toBe("T1");
  expect(fixture.engine.call.mock.calls[1]?.[1].patch).toEqual({ body: "未保存正文" });
});

test("two external task opens settling in reverse order keep the newer accepted target", async () => {
  const { registerTaskDetailSession } = await import("../src/ui/detail-draft.js");
  const first = makeTask("late-open-first");
  const second = makeTask("late-open-second");
  fixture.tasks = [first, second];
  render();
  const earlierLeave = deferred<boolean>();
  const laterLeave = deferred<boolean>();
  const leave = vi
    .fn<ExitParticipant>()
    .mockReturnValueOnce(earlierLeave.promise)
    .mockReturnValueOnce(laterLeave.promise);
  const release = registerTaskDetailSession(fixture.engine, {
    taskId: "synthetic-pending-editor",
    leave,
    flush: async () => false,
    freeze: () => null,
  });
  try {
    act(() => {
      requestOpenTask(first.id);
      requestOpenTask(second.id);
    });
    expect(leave).toHaveBeenCalledTimes(2);
    await act(async () => laterLeave.resolve(true));
    expect(get("task-detail").dataset["detailTaskId"]).toBe(second.id);
    await act(async () => earlierLeave.resolve(true));
    expect(get("task-detail").dataset["detailTaskId"]).toBe(second.id);
  } finally {
    release();
  }
});

test("a pending task open cannot cross source invalidation even when the same grant returns", async () => {
  const { registerTaskDetailSession } = await import("../src/ui/detail-draft.js");
  const target = makeTask("revoked-open");
  const fresh = makeTask("fresh-open");
  fixture.tasks = [target, fresh];
  let allowed = true;
  const unbind = bindOpenRequestSource(fixture.engine, (destination) => destination !== "tasks" || allowed);
  const gate = deferred<boolean>();
  try {
    render();
    const leave = vi.fn<ExitParticipant>().mockReturnValueOnce(gate.promise).mockReturnValue(true);
    const release = registerTaskDetailSession(fixture.engine, {
      taskId: "synthetic-pending-editor",
      leave,
      flush: async () => false,
      freeze: () => null,
    });
    try {
      act(() => requestOpenTask(target.id));
      expect(leave).toHaveBeenCalledTimes(1);
      allowed = false;
      discardPendingOpenRequests(fixture.engine, "tasks");
      allowed = true;
      await act(async () => gate.resolve(true));
      expect(get("task-detail")).toBeNull();
      act(() => requestOpenTask(fresh.id));
      expect(get("task-detail").dataset["detailTaskId"]).toBe(fresh.id);
    } finally {
      release();
    }
  } finally {
    unbind();
  }
});

test("已离开的任务才收到版本冲突时不再读旧任务，也不污染新打开的详情", async () => {
  const first = makeTask("old-write-owner", { title: "旧任务", version: "v1" });
  const next = makeTask("next-write-owner", { title: "新任务" });
  const response = deferred<TaskDto>();
  fixture.tasks = [first];
  fixture.engine.call.mockImplementation(async (capability) => {
    if (capability === "tasks.update") return response.promise;
    if (capability === "tasks.read") return { ...first, title: "迟到的冲突版本", version: "v2" };
    throw new Error("意外任务调用");
  });
  render();
  act(() => requestOpenTask(first.id));
  typeInput(get<HTMLInputElement>("detail-title"), "仅提交给旧任务");
  await blurDetail();
  expect(fixture.engine.call.mock.calls.filter(([name]) => name === "tasks.update")).toHaveLength(1);
  await act(async () => root.render(null));
  fixture.tasks = [next];
  render();
  act(() => requestOpenTask(next.id));
  await act(async () => {
    response.reject(new MockCapabilityError("VERSION_CONFLICT", "合成普通写入的迟到回执"));
  });
  expect(fixture.engine.call.mock.calls.filter(([name]) => name === "tasks.read")).toHaveLength(0);
  expect(fixture.engine.call.mock.calls.filter(([name]) => name === "tasks.update")).toHaveLength(1);
  expect(get("task-detail").dataset["detailTaskId"]).toBe(next.id);
  expect(get<HTMLInputElement>("detail-title").value).toBe(next.title);
});

test("A19 与编辑内容无关的重绘不发脏信号，原任务卸载后不再保留或写入草稿", async () => {
  const bridge = await import("@huhu/workbench");
  const flushers = await import("../../../packages/workbench/src/state/flushers.js");
  const watch = vi.spyOn(bridge, "registerDirtyDoc");
  let unwatch = () => {};
  try {
    const original = makeTask("dirty-owner", { title: "观察编辑记录", type: "human" });
    fixture.tasks = [original];
    render();
    act(() => requestOpenTask(original.id));
    await settle();
    expect(watch).toHaveBeenCalledTimes(1);
    const held = watch.mock.calls[0]![0];
    const reads = vi.spyOn(held, "isDirty");
    unwatch = flushers.installBrowserDraftGuard(window, document);
    expect(reads).toHaveBeenCalled();
    reads.mockClear();
    render(() => () => {});
    expect(reads).not.toHaveBeenCalled();
    typeInput(get<HTMLInputElement>("detail-title"), "当前已修改的任务标题");
    expect(reads).toHaveBeenCalled();
    const prompt = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(prompt);
    expect(prompt.defaultPrevented).toBe(true);
    expect(held.isDirty()).toBe(true);
    const revision = held.revision();
    expect(revision).toBeGreaterThan(0);
    await act(async () => root.render(null));
    expect(held.isDirty()).toBe(false);
    expect(held.checkpoint?.()).toBe(false);
    expect(await held.save()).toBe(false);
    expect(await held.saveRevision({ revision, current: () => true })).toBe(false);
    await expect(held.keepDraft()).rejects.toMatchObject({ name: "AbortError" });
    expect(fixture.engine.call.mock.calls.filter(([name]) => name === "tasks.update")).toHaveLength(0);
  } finally {
    unwatch();
    watch.mockRestore();
  }
});

test("A19 同一任务仅有一个已提交详情会话，旧会话卸载后不能再冻结或保存", async () => {
  const detail = await import("../src/ui/detail-draft.js");
  const registration = vi.spyOn(detail, "registerTaskDetailSession");
  try {
    const task = makeTask("session-owner", { type: "human", version: "initial", editHash: "initial-hash" });
    fixture.tasks = [task];
    render();
    act(() => requestOpenTask(task.id));
    await settle();
    expect(registration).toHaveBeenCalledTimes(1);
    const original = registration.mock.calls[0]![1];
    const input = get<HTMLInputElement>("detail-title");
    typeInput(input, "只在原会话保存的标题");
    render();
    expect(registration).toHaveBeenCalledTimes(1);
    expect(original.freeze()).toMatchObject({
      taskId: task.id,
      expectedVersion: task.version,
      patch: { title: "只在原会话保存的标题" },
    });
    await act(async () => root.render(null));
    expect(original.freeze()).toBeNull();
    expect(await original.flush()).toBe(false);
    expect(await original.leave(exitRequest("navigation"))).toBe(false);
    expect(fixture.engine.call.mock.calls.filter(([capability]) => capability === "tasks.update")).toHaveLength(0);
  } finally {
    registration.mockRestore();
  }
});

test("失效同步冻结 Agent 正文差量及在途操作，不触发额外写入", async () => {
  const task = makeTask("T2", { type: "agent", version: "before", editHash: "before-hash" });
  fixture.tasks = [task];
  const receipt = deferred<TaskDto>();
  fixture.engine.call.mockReturnValueOnce(receipt.promise);
  render();
  act(() => requestOpenTask("T2"));
  typeInput(get("task-body").querySelector("textarea")!, "草稿");
  await blurDetail();
  const { freezeTaskDetailDraft } = await import("../src/ui/detail-draft.js");
  act(() => {
    expect(freezeTaskDetailDraft(fixture.engine)).toEqual({
      taskId: "T2",
      expectedVersion: "before",
      baseEditHash: "before-hash",
      patch: { body: "草稿" },
      inFlight: { capability: "tasks.update", intentKey: "intent-1", patch: { body: "草稿" } },
    });
  });
  await act(async () => receipt.resolve(task));
  await blurDetail();
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
});

test("发表评论并完成先送出评论，完成预览仍可撤销且不写状态", async () => {
  const task = makeTask("comment-close");
  const commented = { ...task, version: "after-comment" };
  fixture.tasks = [task];
  fixture.engine.call.mockResolvedValueOnce({}).mockResolvedValueOnce(commented);
  render();
  await click(get("task-open"));
  const send = get<HTMLButtonElement>("comment-submit-close");
  expect(send.disabled).toBe(true);
  typeInput(get("comment-input").querySelector("textarea")!, "已核对");
  await click(send);
  expect(fixture.engine.call.mock.calls).toEqual([
    ["tasks.comments.add", { taskId: task.id, body: "已核对" }, { write: true }],
    ["tasks.read", { id: task.id }],
  ]);
  expect(circle(task.id).dataset.status).toBe("completed");
  await click(circle(task.id));
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(circle(task.id).dataset.status).toBe("open");
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
});

test.each(["vault", "task"])("只读 %s 保留评论时间线，评论、快捷键、状态和提醒均零写入", async (kind) => {
  fixture.plan = { planId: "plan-task-t2", revision: "r1", nextAt: "2099-12-16T01:30:00.000Z" };
  const original = makeTask("T2", {
    comments: [{ id: "C1", source: "human", body: "原评论", at: "2026-12-01T00:00:00Z" }],
  });
  fixture.tasks = [original];
  render();
  act(() => requestOpenTask("T2"));
  const composer = get("comment-input").querySelector("textarea")!;
  typeInput(composer, "待发表");
  const flushing = deferred<void>();
  fixture.flush.mockReturnValueOnce(flushing.promise);
  act(() => get("comment-submit-close").click());
  if (kind === "vault") fixture.readOnly = true;
  else fixture.tasks = [{ ...original, readOnly: true }];
  render();
  await act(async () => flushing.resolve());
  expect(get("task-timeline").textContent).toContain("原评论");
  expect(get("comment-submit")).toBeNull();
  expect(get("comment-submit-close")).toBeNull();
  const section = get("task-detail");
  act(() => {
    section.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }));
    section.querySelector<HTMLButtonElement>('[data-testid="task-status"]')!.click();
    expect(get("task-detail-editor")).toBeNull();
  });
  await click(get("task-reminders"));
  expect(document.querySelector('[data-testid="detail-reminders"]')?.textContent).not.toContain("添加提醒");
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("T2 来源改期独立递增计划修订，中心跳转保护正文", async () => {
  const task = makeTask("T2", { body: "原正文" });
  fixture.tasks = [task];
  fixture.plan = { planId: "plan-task-t2", revision: "r1", nextAt: "2099-12-16T01:30:00.000Z" };
  fixture.engine.call.mockImplementation(async (capability, input) => {
    expect(capability).toBe("automations.plans.update");
    expect(input).toMatchObject({
      planId: "plan-task-t2",
      expectedRevision: "r1",
      patch: { "trigger.at": "2099-12-17T01:30:00.000Z" },
    });
    fixture.plan = { planId: input.planId, revision: "r2", nextAt: input.patch["trigger.at"] };
    return { outcome: "completed" };
  });
  render();
  act(() => requestOpenTask(task.id));
  typeInput(get("task-body").querySelector("textarea")!, "未保存正文");
  await click(get("task-reminders"));
  const source = document.querySelector<HTMLElement>('[data-testid="detail-reminders"]')!;
  await click(button("编辑提醒", source));
  const day = source.querySelector<HTMLElement>('[data-segment="day"]')!;
  await act(() => day.focus());
  for (const data of "17")
    await act(() =>
      day.dispatchEvent(
        new InputEvent("beforeinput", { data, inputType: "insertText", bubbles: true, cancelable: true }),
      ),
    );
  await click(button("应用更改", source));
  expect(fixture.plan.revision).toBe("r2");
  expect(task.version).toBe("v1");
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  expect(get("task-body").querySelector("textarea")?.value).toBe("未保存正文");
  fixture.engine.call.mockResolvedValueOnce({ ...task, body: "未保存正文", version: "v2" });
  await click(button("在自动化中查看", source));
  expect(fixture.navigate).toHaveBeenCalledWith("automations", undefined, expect.any(Object));
  expect(new URLSearchParams(window.location.search).get("automation-plan")).toBe("plan-task-t2");
  expect(fixture.engine.call.mock.calls[1]?.[1]).toMatchObject({ patch: { body: "未保存正文" } });
});

test("工作台切模块与窗口退出共用写入屏障，失败时保留表单", async () => {
  const { checkExitParticipants, localExitRequest } =
    await import("../../../packages/workbench/src/state/exit-participants.js");
  fixture.tasks = [makeTask("T2")];
  render();
  act(() => requestOpenTask("T2"));
  typeInput(get("task-body").querySelector("textarea")!, "继续写");
  const guard = fixture.registerLeaveGuard.mock.calls.at(-1)![0];
  fixture.flush.mockRejectedValue(new Error("正文未就绪"));
  const controller = new AbortController();
  let result!: Promise<boolean> | boolean;
  act(() => {
    result = guard({ ...localExitRequest("navigation"), signal: controller.signal });
  });
  act(() => controller.abort());
  await act(async () => {
    expect(await result).toBe(false);
  });
  await act(async () => {
    expect(await checkExitParticipants(localExitRequest("vault"))).toBe(false);
  });
  fixture.flush.mockReset();
  expect(get("task-body").querySelector("textarea")?.value).toBe("继续写");
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("正文 flush 期间确认失效只导出差量，flush 结束也不发送原提交", async () => {
  const { freezeTaskDetailDraft } = await import("../src/ui/detail-draft.js");
  fixture.tasks = [makeTask("T2", { version: "v1", editHash: "A" })];
  render();
  act(() => requestOpenTask("T2"));
  typeInput(get("task-body").querySelector("textarea")!, "未提交的正文");
  const flushing = deferred<void>();
  fixture.flush.mockReturnValueOnce(flushing.promise);
  await blurDetail();
  act(() => {
    expect(freezeTaskDetailDraft(fixture.engine)).toEqual({
      taskId: "T2",
      expectedVersion: "v1",
      baseEditHash: "A",
      patch: { body: "未提交的正文" },
      inFlight: null,
    });
  });
  await act(async () => flushing.resolve());
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("正文 flush 失败与输入法确认均保留当前位置，重试前零写入", async () => {
  fixture.tasks = [makeTask("T2")];
  render();
  act(() => requestOpenTask("T2"));
  const title = get("task-detail-editor").querySelector("input")!;
  typeInput(title, "中文标题");
  act(() => title.dispatchEvent(new Event("compositionstart", { bubbles: true })));
  await blurDetail();
  expect(fixture.engine.call).not.toHaveBeenCalled();
  fixture.flush.mockRejectedValueOnce(new Error("正文未就绪"));
  await act(async () => {
    title.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  });
  expect(get("task-detail").textContent).toContain("正文未就绪");
  expect(title.value).toBe("中文标题");
  expect(button("重试")).toBeDefined();
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("完成前置的回执后仍显示原投影，权威列表到齐才一起移走前置并解锁后续", async () => {
  const prerequisite = makeTask("first", { dependentIds: ["second"], unlocksCount: 1 });
  const following = makeTask("second", { prerequisiteIds: ["first"], readiness: "waiting" });
  fixture.tasks = [prerequisite, following];
  const refresh = deferred<void>();
  fixture.cache.invalidateQueries.mockReturnValueOnce(refresh.promise);
  fixture.engine.call.mockResolvedValueOnce({ ...prerequisite, status: "completed" });
  render();
  await click(circle("first"));
  await act(() => vi.advanceTimersByTimeAsync(5_000));
  expect(row("first")).not.toBeNull();
  expect(row("second")).toBeNull();
  expect(circle("first").getAttribute("aria-disabled")).toBe("true");
  fixture.tasks = [
    { ...prerequisite, status: "completed" },
    { ...following, readiness: "ready" },
  ];
  await act(async () => refresh.resolve());
  render();
  expect(row("first")?.closest("[data-swipe-variant]")?.hasAttribute("data-collapsing")).toBe(true);
  await act(() => vi.advanceTimersByTimeAsync(0));
  await settle();
  expect(row("first")).toBeNull();
  expect(row("second")).not.toBeNull();
});

test.each(["cancel", "refuse", "error"] as const)("取消、拒收或失败（%s）不执行删除收缩", async (entry) => {
  fixture.tasks = [makeTask("keep")];
  const failure = entry === "error" ? new Error("磁盘失败") : null;
  if (failure) fixture.engine.call.mockRejectedValueOnce(failure);
  else
    fixture.engine.call.mockResolvedValueOnce({
      status: "confirm-permanent",
      path: ".huhu/tasks/items/keep.md",
      token: "token",
      revision: "version",
    });
  render();
  const original = row("keep");
  const shell = original.closest<HTMLElement>("[data-swipe-variant]")!;
  await click(shell.querySelector<HTMLButtonElement>(".hu-swipe-row-delete")!);
  const dialog = get("task-row-delete-dialog");
  if (entry !== "cancel") await click(button("移到系统回收站", dialog));
  if (entry === "refuse") expect(dialog.textContent).toContain("永久删除");
  if (failure) expect(dialog.textContent).toContain(failure.message);
  expect(shell.hasAttribute("data-collapsing")).toBe(false);
  await click(button("取消", dialog));
  await settle();
  expect(get("task-row-delete-dialog")).toBeNull();
  expect(row("keep")).toBe(original);
});

test("A19 外部新建动作只随接收者订阅且始终使用最新已提交草稿", async () => {
  const stopFirst = vi.fn();
  const first = vi.fn<(_show: () => void) => () => void>(() => stopFirst);
  render(first);
  await settle();
  expect(first).toHaveBeenCalledTimes(1);
  const originalAction = first.mock.calls[0]![0];
  const quick = get<HTMLInputElement>("task-quick-title");
  typeInput(quick, "新的已提交输入");
  render(first);
  expect(first).toHaveBeenCalledTimes(1);
  expect(stopFirst).not.toHaveBeenCalled();
  await act(async () => originalAction());
  expect(editorTitle().value).toBe("新的已提交输入");
  await click(button("取消", get("task-editor")));
  await settle();
  const stopSecond = vi.fn();
  const second = vi.fn<(_show: () => void) => () => void>(() => stopSecond);
  render(second);
  expect(stopFirst).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
  typeInput(quick, "另一次已提交输入");
  await act(async () => second.mock.calls[0]![0]());
  expect(editorTitle().value).toBe("另一次已提交输入");
  render();
  expect(stopSecond).toHaveBeenCalledTimes(1);
});

test("A23 releasing an external create action makes its retained callback inert before a replacement opens", async () => {
  const stop = vi.fn();
  const first = vi.fn<(_show: () => void) => () => void>(() => stop);
  const next = vi.fn<(_show: () => void) => () => void>(() => () => {});
  render(first);
  await settle();
  const stale = first.mock.calls[0]![0];
  render(next);
  expect(stop).toHaveBeenCalledTimes(1);
  const quick = get<HTMLInputElement>("task-quick-title");
  typeInput(quick, "新接收者的草稿");
  await act(async () => stale());
  expect(get("task-editor")).toBeNull();
  expect(quick.value).toBe("新接收者的草稿");
  expect(fixture.engine.call.mock.calls.some(([name]) => name === "tasks.create")).toBe(false);
  await act(async () => next.mock.calls[0]![0]());
  expect(editorTitle().value).toBe("新接收者的草稿");
});

test("未修改详细表单时，重新打开使用当前快速草稿", async () => {
  render();
  const quick = get<HTMLInputElement>("task-quick-title");
  typeInput(quick, "第一次草稿");
  await click(get("task-new"));
  expect(editorTitle().value).toBe("第一次草稿");
  await click(button("取消", get("task-editor")));
  await settle();
  typeInput(quick, "当前草稿");
  await click(get("task-new"));
  expect(editorTitle().value).toBe("当前草稿");
});

test("Plus 双击保留原始标题和直属分类，创建失败后按同一意图重试", async () => {
  const target = folderFixture("work", { name: "工作", path: ["工作"] });
  organizeFolders([target]);
  fixture.engine.readOperation.mockRejectedValueOnce(new MockCapabilityError("NOT_FOUND", "未受理"));
  fixture.engine.call
    .mockRejectedValueOnce(new Error("连接中断"))
    .mockResolvedValueOnce(makeTask("new", { folderId: target.id }));
  render();
  await openFolder(target.id);
  const quick = get<HTMLInputElement>("task-quick-title");
  typeInput(quick, "  待写的任务  ");
  await act(async () => {
    get("task-new").click();
    get("task-new").click();
  });
  expect(all("task-editor")).toHaveLength(1);
  expect(editorTitle().value).toBe("  待写的任务  ");
  expect(get<HTMLSelectElement>("task-folder").value).toBe(target.id);

  await act(async () => editorTitle().dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true })));
  const confirmCandidate = new KeyboardEvent("keydown", {
    key: "Enter",
    isComposing: true,
    bubbles: true,
    cancelable: true,
  });
  await act(async () => editorTitle().dispatchEvent(confirmCandidate));
  expect(confirmCandidate.defaultPrevented).toBe(true);
  await click(get("task-save"));
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(async () => editorTitle().dispatchEvent(new CompositionEvent("compositionend", { bubbles: true })));

  await act(async () => {
    get("task-save").click();
    get("task-save").click();
  });
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  expect(get("task-editor").textContent).toContain("连接中断");
  expect(editorTitle().value).toBe("  待写的任务  ");
  await click(button("取消", get("task-editor")));
  await settle();
  expect(quick.value).toBe("  待写的任务  ");
  await click(get("task-new"));
  await click(get("task-save"));
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
  expect(fixture.engine.call.mock.calls[0]).toEqual(fixture.engine.call.mock.calls[1]);
  expect(fixture.engine.readOperation).toHaveBeenCalledWith({ capability: "tasks.create", intentKey: "intent-1" });
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.create",
    expect.objectContaining({ title: "待写的任务", folderId: target.id }),
    { write: true, intentKey: "intent-1" },
  );
  expect(quick.value).toBe("");
});

test("当前分类下新建子分类只填名称，失败保留原输入和写入意图", async () => {
  const parent = folderFixture("work", { name: "工作", path: ["工作"] });
  const child = folderFixture("child", { name: "周报", parentId: parent.id, path: ["工作", "周报"], colorSlot: 1 });
  organizeFolders([parent]);
  fixture.engine.call.mockRejectedValueOnce(new Error("暂时无法保存")).mockImplementationOnce(async () => {
    organizeFolders([parent, child]);
    return { folder: child };
  });
  render();
  await openFolder(parent.id);
  await click(get("task-folder-new"));
  const form = element("dialog[open]");
  const name = form.querySelector<HTMLInputElement>('input[name="name"]')!;
  const save = button("创建分类", form);
  expect(form.textContent).toContain("父分类 · 工作");
  expect(form.querySelectorAll("input, select")).toHaveLength(1);
  typeInput(name, " 周报 ");
  await click(save);
  expect(form.textContent).toContain("暂时无法保存");
  expect(name.value).toBe(" 周报 ");
  await click(save);
  expect(fixture.engine.call.mock.calls).toEqual(
    Array.from({ length: 2 }, () => [
      "tasks.folders.create",
      { name: "周报", parentId: parent.id, expectedTreeVersion: "tree-v1" },
      { write: true, intentKey: "intent-1" },
    ]),
  );
  await settle();
  expect(get("task-page-title").textContent).toBe("周报");
});

test.each(["甲", "乙"])("恢复详细草稿后保存，只在胶囊仍是来源版本时清空（%s）", async (capsule) => {
  fixture.engine.call.mockResolvedValue(makeTask("created"));
  render();
  const quick = get<HTMLInputElement>("task-quick-title");
  typeInput(quick, "甲");
  await click(get("task-new"));
  typeInput(editorTitle(), "甲的详细草稿");
  await click(button("取消", get("task-editor")));
  await settle();
  if (capsule !== "甲") typeInput(quick, capsule);
  await click(get("task-new"));
  expect(editorTitle().value).toBe("甲的详细草稿");
  await click(get("task-save"));
  expect(quick.value).toBe(capsule === "甲" ? "" : capsule);
});

test("分类删除首次无缓存，预览到达后冻结版本和计数，刷新后仍提交首次范围", async () => {
  organizeFolders([folderFixture("f")]);
  const old = {
    folderIds: ["f"],
    folderCount: 1,
    taskCount: 1,
    crossingEdgeCount: 0,
    crossingEdges: [],
    treeVersion: "tree-initial",
    graphVersion: "graph-initial",
    tasks: [{ id: "a", path: ".huhu/tasks/items/a.md", title: "甲", expectedVersion: "v1" }],
  };
  const fresh = {
    ...old,
    treeVersion: "tree-fresh",
    graphVersion: "graph-fresh",
    taskCount: 2,
    tasks: [
      { ...old.tasks[0]!, expectedVersion: "v2" },
      { id: "b", path: ".huhu/tasks/items/b.md", title: "乙", expectedVersion: "v1" },
    ],
  };
  fixture.engine.call
    .mockRejectedValueOnce(new MockCapabilityError("VERSION_CONFLICT", "版本已变化"))
    .mockResolvedValueOnce(fresh);
  render();
  await openFolder("f");
  await openMenu("删除分类");
  const dialog = get("task-folder-delete-dialog");
  expect(dialog.textContent).toContain("正在读取删除预览");
  expect(button("确认", dialog).disabled).toBe(true);
  fixture.deletionPreview = old;
  render();
  expect(dialog.textContent).toContain("1 项待办");
  fixture.deletionPreview = fresh;
  render();
  expect(dialog.textContent).toContain("1 项待办");
  await click(button("确认", dialog));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.folders.delete",
    {
      folderId: "f",
      expectedTreeVersion: "tree-initial",
      expectedGraphVersion: "graph-initial",
      tasks: [{ id: "a", expectedVersion: "v1" }],
    },
    { write: true, intentKey: "intent-1" },
  );
  expect(dialog.textContent).toContain("请重新预览后确认删除");
  await click(button("重新预览删除", dialog));
  expect(dialog.textContent).toContain("2 项待办");
  expect(button("确认", dialog).disabled).toBe(false);
  expect(document.activeElement).toBe(button("取消", dialog));
});

test.each(["新增等待项", "同项新增等待原因"] as const)(
  "批量完成遇到%s时重新披露，等再次确认才提交新集合",
  async (change) => {
    organizeFolders([folderFixture("f")]);
    const a = makeTask("a", { folderId: "f", waitingReasons: ["等待前置「校对」（review）"], order: 0 });
    const b = makeTask("b", { folderId: "f", order: 1 });
    const external = "等待前置「外部」（external）";
    const waiting =
      change === "新增等待项"
        ? [
            { id: a.id, reasons: a.waitingReasons },
            { id: b.id, reasons: [external] },
          ]
        : [{ id: a.id, reasons: [...a.waitingReasons, external] }];
    fixture.tasks = [a, b];
    fixture.engine.call
      .mockRejectedValueOnce(
        new MockCapabilityError("INVALID_INPUT", "需重新确认", {
          reason: "early_completion_required",
          waiting,
        }),
      )
      .mockResolvedValueOnce({ changedIds: ["a", "b"] });
    render();
    await openFolder("f");
    await click(button("批量选择"));
    await click(button("全选"));
    await click(button("完成", element('[aria-label="批量操作"]')));
    const dialog = get("task-status-dialog");
    expect(document.activeElement).toBe(button("取消", dialog));
    expect(dialog.textContent).toContain("等待前置「校对」");
    await click(button("确认", dialog));
    expect(fixture.engine.call.mock.calls[0]![1]).toMatchObject({
      confirmedEarlyTasks: [{ id: a.id, reasons: a.waitingReasons }],
    });
    expect(dialog.textContent).toContain("等待任务已变化");
    expect(dialog.textContent).toContain("等待前置「外部」");
    expect(document.activeElement).toBe(button("取消", dialog));
    expect(fixture.engine.call).toHaveBeenCalledOnce();
    await click(button("确认", dialog));
    expect(fixture.engine.call.mock.calls[1]![1]).toMatchObject({ confirmedEarlyTasks: waiting });
  },
);

test("S7 分类回滚后重开工作台，继续恢复只提交原删除号", async () => {
  organizeFolders([folderFixture("f")]);
  const operationId = "69790048-428d-4d54-b339-153cb1f90b92";
  const pending = {
    operationId,
    folderId: "f",
    foldersRemoved: [],
    state: "needs_attention",
    items: [{ id: "old", result: { status: "removed", path: ".huhu/tasks/items/old.md", disposition: "trash" } }],
  };
  fixture.deletions = [pending];
  fixture.engine.call.mockResolvedValueOnce({
    ...pending,
    items: [{ id: "old", result: { status: "uncertain", path: ".huhu/tasks/items/old.md", reason: "移除后任务重现" } }],
  });
  render();
  await click(button("继续恢复", get("task-deletion-recovery")));
  await click(button("继续原删除", get("task-delete-receipt")));
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.deletions.resume",
    { operationId },
    { write: true, intentKey: "intent-1" },
  );
  await settle();
  expect(get("task-delete-receipt").textContent).toContain("移除后任务重现");
});

test("已清边但分类仍在的删除操作刷新后可打开回执，并重新预览该分类", async () => {
  organizeFolders([folderFixture("f")]);
  const operationId = "69790048-428d-4d54-b339-153cb1f90b92";
  fixture.deletions = [
    {
      operationId,
      folderId: "f",
      foldersRemoved: [],
      state: "partial",
      folderConflictReason: "分类结构已变化。分类未移除，请重新预览后确认删除。",
      items: [{ id: "old", result: { status: "removed", path: ".huhu/tasks/items/old.md", disposition: "trash" } }],
    },
  ];
  const preview = {
    folderIds: ["f"],
    folderCount: 1,
    taskCount: 0,
    crossingEdgeCount: 0,
    crossingEdges: [],
    treeVersion: "now",
    graphVersion: "now-graph",
    tasks: [],
  };
  fixture.engine.call.mockResolvedValueOnce(preview);
  render();
  await click(get("task-deletion-recovery").querySelector<HTMLElement>(`[data-operation-id="${operationId}"]`)!);
  const receipt = get("task-delete-receipt");
  expect(receipt.textContent).toContain("分类未移除");
  await click(button("重新预览删除", receipt));
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith("tasks.folders.deletePreview", { folderId: "f" });
  expect(receipt.hasAttribute("data-closing")).toBe(true);
  await settle();
  expect(get("task-folder-delete-dialog").textContent).toContain("0 项待办");
  expect(document.activeElement).toBe(button("取消", get("task-folder-delete-dialog")));
});

test("浏览器 T2 失效先冻结，异 Key/Vault 隔离，同 Key 显式核对版本后恢复", async () => {
  const { switchBrowserDraftScope, browserDraftStorage } =
    await import("../../../packages/workbench/src/state/browser-drafts.js");
  const { checkpointBrowserDrafts } = await import("../../../packages/workbench/src/state/flushers.js");
  const { browserSessionLifetime } = await import("../../../packages/workbench/src/engine-client/client.js");
  function session(sessionId: string, draftScopeId: string, vaultId = "vault"): EngineEndpoint {
    return {
      baseUrl: location.origin,
      vaultId,
      host: { kind: "browser", generation: "generation", sessionId, draftScopeId },
    };
  }
  const original = session("one", "key-a");
  fixture.engine.endpoint = original;
  switchBrowserDraftScope(original);
  const task = makeTask("T2", { body: "原文", editHash: "old-hash" });
  fixture.tasks = [task];
  render();
  act(() => requestOpenTask("T2"));
  typeInput(get("task-body").querySelector("textarea")!, "最后一个字");
  act(() => {
    browserSessionLifetime(original)!.abort();
    checkpointBrowserDrafts();
  });
  await blurDetail();
  expect(fixture.engine.call).not.toHaveBeenCalled();
  const payload = browserDraftStorage(original, "tasks/T2")!.read()!;
  expect(JSON.parse(payload)).toMatchObject({
    taskId: "T2",
    expectedVersion: task.version,
    baseEditHash: "old-hash",
    patch: { body: "最后一个字" },
  });
  act(() => root.render(null));
  for (const other of [session("two", "key-b"), session("three", "key-a", "another")]) {
    switchBrowserDraftScope(other);
    expect(browserDraftStorage(other, "tasks/T2")!.read()).toBeNull();
  }
  const next = session("four", "key-a");
  switchBrowserDraftScope(next);
  fixture.engine.endpoint = next;
  const latest = { ...task, version: "v2", editHash: "new-hash", body: "外部正文" };
  fixture.tasks = [latest];
  fixture.engine.call.mockResolvedValueOnce(latest);
  render();
  act(() => requestOpenTask("T2"));
  expect(get("task-body").querySelector("textarea")?.value).toBe("外部正文");
  await click(button("核对草稿与原操作"));
  expect(host.textContent).toContain("版本已变化");
  expect(host.querySelector('table[aria-label="字段冲突对比"]')?.textContent).toContain("本地修改");
  await click(button("恢复到编辑器"));
  expect(get("task-body").querySelector("textarea")?.value).toBe("最后一个字");
  expect(fixture.engine.call.mock.calls.map(([cap]) => cap)).toEqual(["tasks.read"]);
  switchBrowserDraftScope(null);
});

test("浏览器恢复核对原意图，结果未知保持冻结，完成回执不重发", async () => {
  const { switchBrowserDraftScope, browserDraftStorage } =
    await import("../../../packages/workbench/src/state/browser-drafts.js");
  const endpoint: EngineEndpoint = {
    baseUrl: location.origin,
    vaultId: "vault",
    host: { kind: "browser", generation: "relogin", sessionId: "two", draftScopeId: "key-a" },
  };
  switchBrowserDraftScope(endpoint);
  fixture.engine.endpoint = endpoint;
  const task = makeTask("T2");
  const storage = browserDraftStorage(endpoint, "tasks/T2")!;
  storage.write(
    JSON.stringify({
      taskId: task.id,
      expectedVersion: task.version,
      patch: { body: "原意图" },
      inFlight: {
        capability: "tasks.update",
        intentKey: "original",
        operationId: "receipt",
        patch: { body: "原意图" },
      },
    }),
  );
  fixture.tasks = [task];
  fixture.engine.readOperation
    .mockResolvedValueOnce({ capability: "tasks.update", operationId: "receipt", state: "unknown" })
    .mockResolvedValueOnce({
      capability: "tasks.update",
      operationId: "receipt",
      state: "completed",
      result: { ok: true, data: { id: task.id } },
    });
  fixture.engine.call.mockResolvedValueOnce(task);
  render();
  act(() => requestOpenTask(task.id));
  await click(button("核对草稿与原操作"));
  expect(host.textContent).toContain("原操作结果尚未确认");
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await click(button("核对草稿与原操作"));
  expect(fixture.engine.readOperation).toHaveBeenCalledWith({ capability: "tasks.update", intentKey: "original" });
  expect(fixture.engine.call.mock.calls.map(([cap]) => cap)).toEqual(["tasks.read"]);
  expect(storage.read()).toBeNull();
  switchBrowserDraftScope(null);
});

test("新任务失焦、关窗与重开只保留草稿，切换身份不可见，原身份明确保存才创建", async () => {
  const original = fixture.engine.endpoint!;
  const reconnect = (scope: string) => {
    act(() => root.render(null));
    const next: EngineEndpoint = {
      ...original,
      host: { kind: "browser", generation: "next", sessionId: "login-" + scope, draftScopeId: scope },
    };
    activateDrafts(next);
    fixture.engine.endpoint = next;
    render();
  };
  render();
  await click(get("task-new"));
  typeInput(editorTitle(), "离线整理材料");
  await blurDetail(editorTitle());
  await click(button("取消", get("task-editor")));
  await settle();
  reconnect("other");
  await click(get("task-new"));
  expect(editorTitle().value).toBe("");
  reconnect("default");
  await click(get("task-new"));
  expect(editorTitle().value).toBe("离线整理材料");
  expect(fixture.engine.call).not.toHaveBeenCalled();
  fixture.engine.call.mockResolvedValueOnce(makeTask("saved", { title: "离线整理材料" }));
  await click(get("task-save"));
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.create",
    expect.objectContaining({ title: "离线整理材料" }),
    { write: true, intentKey: "intent-1" },
  );
});

test("并发修改冲突可通过宿主复制完整本地字段，拒绝和成功均有反馈，取消离开保留编辑", async () => {
  const writeText = vi.fn(async (_text: string) => undefined).mockRejectedValueOnce(new Error("denied"));
  const first = makeTask("rescue", { body: "完整正文\n第二行", tags: ["本地标签"], due: "2026-12-31" });
  fixture.tasks = [first];
  fixture.engine.call
    .mockRejectedValueOnce(new MockCapabilityError("VERSION_CONFLICT", "冲突"))
    .mockResolvedValueOnce({ ...first, title: "另一端", version: "v2" });
  fixture.picker = vi.fn();
  fixture.copyText = writeText;
  render();
  await click(get("task-open"));
  typeInput(get<HTMLInputElement>("detail-title"), "本地标题");
  await blurDetail(get("detail-title"));
  const editor = get("task-detail-editor");
  const table = editor.querySelector("table")!;
  expect(table.querySelector("textarea")).toBeNull();
  expect(table.querySelectorAll("tbody tr")).toHaveLength(1);
  expect([...table.querySelectorAll("td")].map((node) => node.textContent)).toEqual(["本地标题", "另一端"]);
  await click(button("复制本地修改"));
  expect(editor.textContent).toContain("复制失败");
  await click(button("复制本地修改"));
  expect(editor.textContent).toContain("已复制");
  const copied = writeText.mock.calls[1]![0];
  for (const part of ["本地标题", "完整正文\n第二行", "本地标签", "2026-12-31"]) expect(copied).toContain(part);
  await click(button("取消离开"));
  expect(get<HTMLInputElement>("detail-title").value).toBe("本地标题");
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
});

test("断线未决更新在原身份重开后先查原意图，再比对最新版本并沿用未受理的原键", async () => {
  const { browserDraftStorage } = await import("../../../packages/workbench/src/state/browser-drafts.js");
  const original = fixture.engine.endpoint!;
  const task = makeTask("offline", { title: "初始内容", editHash: "a" });
  fixture.tasks = [task];
  fixture.engine.call.mockRejectedValueOnce(new Error("网络断开"));
  render();
  await click(get("task-open"));
  typeInput(get<HTMLInputElement>("detail-title"), "离线标题");
  await blurDetail(get("detail-title"));
  const firstKey = fixture.engine.call.mock.calls[0]![2].intentKey;
  expect(firstKey).toBe("intent-1");
  const stored = browserDraftStorage(original, "tasks/offline")!;
  expect(JSON.parse(stored.read()!)).toMatchObject({
    inFlight: { intentKey: firstKey, capability: "tasks.update" },
    patch: { title: "离线标题" },
  });
  act(() => root.render(null));
  const switchTo = (scope: string) => {
    const endpoint: EngineEndpoint = {
      ...original,
      host: { kind: "browser", generation: "again", sessionId: "login-" + scope, draftScopeId: scope },
    };
    activateDrafts(endpoint);
    fixture.engine.endpoint = endpoint;
    render();
    act(() => requestOpenTask(task.id));
    return browserDraftStorage(endpoint, "tasks/offline")!;
  };
  expect(switchTo("other").read()).toBeNull();
  expect(host.textContent).not.toContain("核对草稿与原操作");
  expect(get<HTMLInputElement>("detail-title").value).toBe("初始内容");
  act(() => root.render(null));
  const recovered = switchTo("default");
  fixture.engine.readOperation
    .mockRejectedValueOnce(new Error("仍未连接"))
    .mockRejectedValueOnce(new MockCapabilityError("NOT_FOUND", "未受理"));
  await click(button("核对草稿与原操作"));
  expect(recovered.read()).toContain("离线标题");
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  const latest = { ...task, title: "远端标题", version: "v2", editHash: "b" };
  fixture.engine.call
    .mockResolvedValueOnce(latest)
    .mockResolvedValueOnce({ ...latest, title: "离线标题", version: "v3" });
  await click(button("核对草稿与原操作"));
  expect(fixture.engine.readOperation).toHaveBeenLastCalledWith({ capability: "tasks.update", intentKey: firstKey });
  expect(fixture.engine.readOperation.mock.invocationCallOrder[1]).toBeLessThan(
    fixture.engine.call.mock.invocationCallOrder[1]!,
  );
  expect(fixture.engine.call.mock.calls[1]).toEqual(["tasks.read", { id: task.id }]);
  const table = host.querySelector('table[aria-label="字段冲突对比"]')!;
  expect(table.textContent).toContain("离线标题");
  expect(table.textContent).toContain("远端标题");
  await click(button("基于最新版本重提"));
  expect(fixture.engine.call.mock.calls[2]).toEqual([
    "tasks.update",
    { id: task.id, expectedVersion: "v2", baseEditHash: "b", patch: { title: "离线标题" } },
    { write: true, intentKey: firstKey },
  ]);
  expect(fixture.request).toBe(1);
  expect(recovered.read()).toBeNull();
});

test("已有任务编辑中撤权，失焦拒写并保留可复制的修改", async () => {
  const task = makeTask("revoked");
  fixture.tasks = [task];
  render();
  await click(get("task-open"));
  const field = get<HTMLInputElement>("detail-title");
  typeInput(field, "撤权前尚未保存的输入");
  fixture.readOnly = true;
  render();
  await blurDetail(field);
  expect(fixture.engine.call).not.toHaveBeenCalled();
  expect(get("task-detail-editor").textContent).toContain("复制本地修改");
  expect(field.value).toBe("撤权前尚未保存的输入");
});

test("失联回执完成后保留发送期间撤回的字段，以最新版本显示差异", async () => {
  const { browserDraftStorage } = await import("../../../packages/workbench/src/state/browser-drafts.js");
  const task = makeTask("revert", { title: "起始标题" });
  const latest = { ...task, title: "已提交标题", version: "v2" };
  const result = deferred<typeof task>();
  fixture.tasks = [task];
  fixture.engine.call.mockReturnValueOnce(result.promise);
  render();
  await click(get("task-open"));
  typeInput(get<HTMLInputElement>("detail-title"), latest.title);
  await blurDetail();
  typeInput(get<HTMLInputElement>("detail-title"), task.title);
  await act(async () => result.reject(new Error("响应丢失")));
  const storage = browserDraftStorage(fixture.engine.endpoint!, "tasks/revert")!;
  expect(JSON.parse(storage.read()!)).toMatchObject({
    patch: {},
    draft: { title: task.title },
    inFlight: { patch: { title: latest.title } },
  });
  act(() => root.render(null));
  fixture.tasks = [latest];
  fixture.engine.readOperation.mockResolvedValueOnce({
    capability: "tasks.update",
    operationId: "op",
    state: "completed",
    result: { ok: true, data: { id: task.id } },
  });
  fixture.engine.call.mockResolvedValueOnce(latest);
  render();
  act(() => requestOpenTask(task.id));
  await click(button("核对草稿与原操作"));
  const table = host.querySelector('table[aria-label="字段冲突对比"]')!;
  expect([...table.querySelectorAll("td")].map((cell) => cell.textContent)).toEqual([task.title, latest.title]);
  expect(storage.read()).not.toBeNull();
  expect(fixture.engine.call.mock.calls.map(([cap]) => cap)).toEqual(["tasks.update", "tasks.read"]);
});

const quickResource = "tasks-quick/next";
const quickKey = (vaultId = "vault", resource = quickResource) => JSON.stringify([vaultId, resource]);
const switchVault = () => canExit(exitRequest("vault"));
const closeWindow = () => canExit({ ...exitRequest("vault"), reason: "window" });
async function expectExit(allowed: boolean) {
  expect(await switchVault()).toBe(allowed);
  expect(await closeWindow()).toBe(allowed);
  const { signal, waitForUser } = exitRequest("vault");
  expect(await canExit({ signal, waitForUser })).toBe(allowed);
}

function desktopDrafts() {
  const values = new Map<string, string>();
  const state = { offline: false };
  activateDrafts(null);
  function client(vaultId = "vault") {
    const call = vi
      .fn()
      .mockImplementation(async (cap: string, input: { resource: string; value: string | null; title: string }) => {
        if (cap === "tasks.create") return makeTask("created", { title: input.title });
        if (state.offline) throw new Error("引擎不可达");
        const key = quickKey(vaultId, input.resource);
        if (cap === "tasks.drafts.read") return { value: values.get(key) ?? null };
        if (cap !== "tasks.drafts.write") throw new Error(cap);
        if (input.value === null) values.delete(key);
        else values.set(key, input.value);
        return { saved: input.value !== null };
      });
    const generation = fixture.engine.connectionGeneration + 1;
    fixture.engine = {
      ...fixture.engine,
      call,
      vaultId,
      connectionGeneration: generation,
      endpoint: { baseUrl: location.origin, vaultId, host: { kind: "desktop", token: "desktop-" + generation } },
    };
    return fixture.engine;
  }
  function bind() {
    const release = bindTaskQuickDraftVault(fixture.engine.vaultId);
    desktopCleanups.add(release);
    return release;
  }
  function connect() {
    const provider = createRoot(document.createElement("div"));
    act(() => provider.render(<TaskQuickDraftConnection />));
    const disconnect = () => {
      desktopCleanups.delete(disconnect);
      act(() => provider.unmount());
    };
    desktopCleanups.add(disconnect);
    return disconnect;
  }
  const store = (resource = quickResource) => taskDraftStorage(fixture.engine as unknown as EngineClient, resource);
  const first = client();
  const unbind = bind();
  const disconnect = connect();
  return { values, state, client, bind, connect, first, store, unbind, disconnect };
}

test("桌面快速栏断线写失败保护离开与关窗，换连接代次保留最后修订，恢复后无须击键即可补写回读", async () => {
  const { values, state, disconnect, client, connect } = desktopDrafts();
  const input = () => get<HTMLInputElement>("task-quick-title");
  const leave = () => fixture.registerLeaveGuard.mock.calls.at(-1)![0](exitRequest("navigation"));
  await act(async () => render());
  await act(async () => typeInput(input(), "上次落盘"));
  state.offline = true;
  await act(async () => typeInput(input(), "中间修订"));
  await act(async () => typeInput(input(), "最后修订"));
  expect(host.textContent).toContain("尚未保存");
  expect(await leave()).toBe(false);
  expect(await closeWindow()).toBe(false);
  expect(JSON.parse(values.get(quickKey())!).text).toBe("上次落盘");
  disconnect();
  client();
  const detach = connect();
  await act(async () => render());
  expect(input().value).toBe("最后修订");
  expect(await closeWindow()).toBe(false);
  state.offline = false;
  await act(() => vi.advanceTimersByTimeAsync(3100));
  expect(JSON.parse(values.get(quickKey())!).text).toBe("最后修订");
  expect(host.textContent).not.toContain("尚未保存");
  expect(await leave()).toBe(true);
  expect(await closeWindow()).toBe(true);
  detach();
  client();
  connect();
  await act(async () => render());
  expect(input().value).toBe("最后修订");
  expect(fixture.engine.call.mock.calls.at(-1)).toEqual(["tasks.drafts.read", { resource: "tasks-quick/next" }]);
  expect(fixture.engine.call.mock.calls.some(([cap]) => cap === "tasks.create")).toBe(false);
});

test.each(["desktop", "browser"])("%s 从存储独立恢复的详情 A 不消费新快速草稿 B", async (kind) => {
  if (kind === "desktop") desktopDrafts();
  else fixture.engine.call.mockResolvedValue(makeTask("created", { title: "详情 A" }));
  const reload = async () => {
    act(() => root.render(null));
    await act(async () => render());
  };
  const input = () => get<HTMLInputElement>("task-quick-title");
  await act(async () => render());
  await click(get("task-new"));
  typeInput(editorTitle(), "详情 A");
  await click(button("取消", get("task-editor")));
  await settle();
  await reload();
  await act(async () => typeInput(input(), "快速草稿 B"));
  await click(get("task-new"));
  expect(editorTitle().value).toBe("详情 A");
  await click(get("task-save"));
  expect(input().value).toBe("快速草稿 B");
  await reload();
  expect(input().value).toBe("快速草稿 B");
  expect(fixture.engine.call.mock.calls.filter(([cap]) => cap === "tasks.create")).toEqual([
    ["tasks.create", expect.objectContaining({ title: "详情 A" }), { write: true, intentKey: "intent-1" }],
  ]);
});

test("标签输入法确认和停留的标点不提前建标签或提交，结束后仅确认按钮创建", async () => {
  fixture.engine.call.mockResolvedValue(makeTask("created"));
  render();
  await click(get("task-new"));
  typeInput(editorTitle(), "组合输入标签");
  const group = get("task-tags");
  const input = group.querySelector<HTMLInputElement>("input")!;
  await act(async () => input.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true })));
  typeInput(input, "候选，");
  await act(async () =>
    input.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        isComposing: true,
        keyCode: 229,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  expect(group.querySelector(".tasks-tag")).toBeNull();
  expect(input.value).toBe("候选，");
  typeInput(input, "选定标签");
  await act(async () => input.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true })));
  const imeConfirm = new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, bubbles: true, cancelable: true });
  await act(async () => input.dispatchEvent(imeConfirm));
  expect(group.querySelector(".tasks-tag")).toBeNull();
  const confirmTag = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
  await act(async () => input.dispatchEvent(confirmTag));
  expect(confirmTag.defaultPrevented).toBe(true);
  expect(group.querySelector(".tasks-tag")?.textContent).toBe("选定标签");
  expect(input.value).toBe("");
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await click(get("task-save"));
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.create",
    expect.objectContaining({ title: "组合输入标签", tags: ["选定标签"] }),
    expect.objectContaining({ write: true }),
  );
});

test("新建详情空标签、加标签后再回车及原生隐式提交都不建单，确认按钮才创建", async () => {
  fixture.engine.call.mockResolvedValue(makeTask("created"));
  render();
  await click(get("task-new"));
  typeInput(editorTitle(), "仅确认建单");
  const tag = get("task-editor").querySelector<HTMLInputElement>('[placeholder="输入标签，回车添加"]')!;
  async function enter() {
    const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    await act(async () => void tag.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
    expect(fixture.engine.call).not.toHaveBeenCalled();
  }
  await enter();
  typeInput(tag, "本地标签");
  await enter();
  expect(tag.value).toBe("");
  await enter();
  await act(async () => void tag.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  expect(fixture.engine.call).not.toHaveBeenCalled();
  const confirm = get<HTMLButtonElement>("task-save");
  expect(confirm.type).toBe("button");
  expect(confirm.hasAttribute("data-form-commit")).toBe(true);
  await click(confirm);
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.create",
    expect.objectContaining({ title: "仅确认建单", tags: ["本地标签"] }),
    expect.objectContaining({ write: true }),
  );
});

test.each([false, true])("桌面按完整草稿判断 100,000 字符复制上限，超限可另存且不截断（超限 %s）", async (tooLong) => {
  const { rescueText } = await import("../src/ui/task-fields.js");
  const { draftFromTask } = await import("../src/shared/draft.js");
  const task = makeTask("large", { body: "", tags: ["必须保留"] });
  const title = "待抢救标题";
  const empty = { ...draftFromTask(task), title };
  task.body = "文".repeat(tooLong ? 100_000 : 100_000 - rescueText(empty, []).length);
  const expected = rescueText({ ...empty, body: task.body }, []);
  let clipboard = "";
  const copy = vi.fn(async (text: string) => {
    if (text.length <= 100_000) clipboard = text;
  });
  const save = vi.fn(async (_name: string, _text: string) => true).mockResolvedValueOnce(false);
  fixture.picker = vi.fn();
  fixture.copyText = copy;
  fixture.saveTextFile = save;
  fixture.tasks = [task];
  fixture.engine.call
    .mockRejectedValueOnce(new MockCapabilityError("VERSION_CONFLICT", "冲突"))
    .mockResolvedValueOnce({ ...task, title: "另端标题", version: "v2" });
  render();
  await click(get("task-open"));
  typeInput(get<HTMLInputElement>("detail-title"), title);
  await blurDetail();
  const control = button("复制本地修改");
  await click(control);
  if (tooLong) {
    expect(expected.length).toBeGreaterThan(100_000);
    expect(copy).not.toHaveBeenCalled();
    expect(control.title).not.toBe("已复制");
    expect(host.textContent).toContain("超过桌面剪贴板");
    expect(host.textContent).toContain("未复制");
    await click(button("另存完整草稿"));
    expect(host.textContent).toContain("草稿未保存");
    await click(button("另存完整草稿"));
    expect(save.mock.calls[1]).toEqual(["任务草稿.txt", expected]);
    expect(host.textContent).toContain("完整草稿已另存");
    const delayed = deferred<boolean>();
    save.mockReturnValueOnce(delayed.promise);
    await click(button("另存完整草稿"));
    await click(button("取消离开"));
    const changed = "继续修改后的标题 B";
    typeInput(get<HTMLInputElement>("detail-title"), changed);
    expect(host.textContent).not.toContain("完整草稿已另存");
    await act(async () => delayed.resolve(true));
    expect(host.textContent).not.toContain("完整草稿已另存");
    expect(host.textContent).not.toContain("未复制");
    await click(button("另存完整草稿"));
    const file = save.mock.calls[3]![1];
    expect(file).toBe(rescueText({ ...empty, title: changed, body: task.body }, []));
    expect(file).not.toContain(title);
    await click(button("继续核对版本"));
    await click(button("采用新版"));
    expect(button("另存完整草稿")).toBeUndefined();
    expect(host.textContent).not.toContain("完整草稿已另存");
  } else {
    expect(clipboard.length).toBe(100_000);
    expect(clipboard).toBe(expected);
    expect(control.title).toBe("已复制");
    expect(save).not.toHaveBeenCalled();
  }
});

test.each(["vault-readonly", "reminder-grant", "grant-with-existing", "closed"] as const)(
  "已接收原建单后 %s 不再派新提醒；恢复后核原件并使用原提醒身份",
  async (change) => {
    const { browserDraftStorage } = await import("../../../packages/workbench/src/state/browser-drafts.js");
    const storage = browserDraftStorage(fixture.engine.endpoint!, "tasks-new/next")!;
    const created = deferred<TaskDto>();
    const task = makeTask("accepted-task", { title: "保住原建单" });
    const scheduledFor = "2099-12-18T01:30:00.000Z";
    const calls = fixture.engine.call;
    calls.mockImplementation(async (capability: string) => {
      if (capability === "tasks.create") return created.promise;
      if (capability === "tasks.read") return task;
      if (capability === "automations.plans.list")
        return {
          plans: change === "grant-with-existing" ? [{ planId: "existing", nextAt: scheduledFor }] : [],
          nextCursor: null,
        };
      if (capability === "automations.plans.createUser")
        return { outcome: "completed", plan: { planId: "restored", nextAt: scheduledFor } };
      throw new Error("未登记的测试操作：" + capability);
    });
    fixture.engine.readOperation.mockResolvedValue({
      capability: "tasks.create",
      state: "completed",
      operationId: "accepted",
      result: { ok: true, data: { id: task.id } },
    });
    render();
    await click(get("task-new"));
    typeInput(editorTitle(), task.title);
    await click(get("task-planning"));
    for (const [part, value] of Object.entries({ year: "2099", month: "12", day: "18", hour: "09", minute: "30" })) {
      const segment = get("task-create-reminder").querySelector<HTMLElement>(`[data-segment="${part}"]`)!;
      await act(() => segment.focus());
      for (const digit of value)
        await act(() =>
          segment.dispatchEvent(
            new InputEvent("beforeinput", { data: digit, inputType: "insertText", bubbles: true, cancelable: true }),
          ),
        );
    }
    await click(get("task-save"));
    expect(calls.mock.calls.map(([name]) => name)).toEqual(["tasks.create"]);
    const original = JSON.parse(storage.read()!).intent;
    expect(original).toMatchObject({ intentKey: calls.mock.calls[0]![2].intentKey, reminderIntentId: "plan-intent-1" });

    if (change === "closed") act(() => root.render(null));
    else {
      fixture.readOnly = change === "vault-readonly";
      fixture.reminderWriteAllowed = change !== "reminder-grant" && change !== "grant-with-existing";
      render();
    }
    await act(async () => created.resolve(task));
    expect(calls.mock.calls.map(([name]) => name)).toEqual(["tasks.create"]);
    const held = JSON.parse(storage.read()!);
    expect(held).toMatchObject({ intent: original, draft: { reminderAt: scheduledFor } });
    if (change !== "closed") expect(held.intent.taskId).toBe(task.id);

    // A missing reminder grant permits an explicit readback, not an automatic retry write.
    if (change === "reminder-grant" || change === "grant-with-existing") {
      await click(get("task-save"));
      expect(calls.mock.calls.map(([name]) => name)).toEqual(["tasks.create", "tasks.read", "automations.plans.list"]);
      if (change === "grant-with-existing") {
        expect(storage.read()).toBeNull();
        return;
      }
      expect(JSON.parse(storage.read()!).intent.taskId).toBe(task.id);
    }
    fixture.readOnly = false;
    fixture.reminderWriteAllowed = true;
    render();
    if (change === "closed") await click(get("task-new"));
    await click(get("task-save"));
    const primary = calls.mock.calls.filter(([name]) => name === "tasks.create");
    const plans = calls.mock.calls.filter(([name]) => name === "automations.plans.createUser");
    expect(primary).toHaveLength(1);
    expect(plans).toHaveLength(1);
    expect(plans[0]![1]).toMatchObject({
      target: { kind: "task", id: task.id },
      trigger: { kind: "once", at: scheduledFor },
      intentId: original.reminderIntentId,
    });
    expect(plans[0]![2]).toMatchObject({ write: true, idempotencyKey: original.reminderIntentId });
    expect(storage.read()).toBeNull();
  },
);

test("核对建单回执期间关闭编辑器，迟到回执不再读取任务，重开沿用原意图", async () => {
  const { browserDraftStorage } = await import("../../../packages/workbench/src/state/browser-drafts.js");
  const storage = browserDraftStorage(fixture.engine.endpoint!, "tasks-new/next")!;
  const task = makeTask("created", { title: "等待原建单" });
  const receipt = {
    capability: "tasks.create",
    state: "completed",
    operationId: "created",
    result: { ok: true, data: { id: task.id } },
  };
  const first = deferred<typeof receipt>();
  fixture.engine.readOperation.mockReturnValueOnce(first.promise).mockResolvedValueOnce(receipt);
  fixture.engine.call.mockRejectedValueOnce(new Error("响应丢失")).mockResolvedValueOnce(task);
  render();
  await click(get("task-new"));
  typeInput(editorTitle(), task.title);
  await click(get("task-save"));
  const intentKey = fixture.engine.call.mock.calls[0]![2].intentKey;
  await click(get("task-save"));
  expect(fixture.engine.readOperation).toHaveBeenCalledExactlyOnceWith({ capability: "tasks.create", intentKey });
  act(() => root.render(null));
  await act(async () => first.resolve(receipt));
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  expect(JSON.parse(storage.read()!).intent.intentKey).toBe(intentKey);

  render();
  await click(get("task-new"));
  await click(get("task-save"));
  expect(fixture.engine.readOperation).toHaveBeenNthCalledWith(2, { capability: "tasks.create", intentKey });
  expect(fixture.engine.call.mock.calls.map(([cap]) => cap)).toEqual(["tasks.create", "tasks.read"]);
  expect(storage.read()).toBeNull();
});

async function createWithLostResponse() {
  const { browserDraftStorage } = await import("../../../packages/workbench/src/state/browser-drafts.js");
  const storage = browserDraftStorage(fixture.engine.endpoint!, "tasks-new/next")!;
  const task = makeTask("created", { title: "带提醒的任务" });
  const scheduledFor = "2099-12-18T01:30:00.000Z";
  const calls = fixture.engine.call;
  let beforeCreate: string | null = null;
  calls.mockImplementationOnce(async () => {
    beforeCreate = storage.read();
    throw new Error("已建单，响应丢失");
  });
  render();
  await click(get("task-new"));
  typeInput(editorTitle(), task.title);
  await click(get("task-planning"));
  for (const [part, value] of Object.entries({ year: "2099", month: "12", day: "18", hour: "09", minute: "30" })) {
    const segment = get("task-create-reminder").querySelector<HTMLElement>(`[data-segment="${part}"]`)!;
    await act(() => segment.focus());
    for (const digit of value)
      await act(() =>
        segment.dispatchEvent(
          new InputEvent("beforeinput", { data: digit, inputType: "insertText", bubbles: true, cancelable: true }),
        ),
      );
  }
  await click(get("task-save"));
  expect(calls).toHaveBeenCalledOnce();
  const key = calls.mock.calls[0]![2].intentKey;
  expect(beforeCreate).toBeTruthy();
  const { reminderIntentId } = JSON.parse(beforeCreate!).intent;
  expect(reminderIntentId).toBe("plan-intent-1");
  expect(fixture.planRequest).toBe(1);
  expect(JSON.parse(storage.read()!)).toMatchObject({
    intent: { intentKey: key, reminderIntentId },
    draft: { reminderAt: scheduledFor },
  });
  const reopen = async () => {
    act(() => root.render(null));
    render();
    await click(get("task-new"));
    expect(editorTitle().value).toBe(task.title);
    await click(get("task-save"));
  };
  fixture.engine.readOperation.mockResolvedValueOnce({
    capability: "tasks.create",
    state: "completed",
    operationId: "created",
    result: { ok: true, data: { id: task.id } },
  });
  calls.mockResolvedValueOnce(task);
  return { storage, task, scheduledFor, calls, key, reminderIntentId, reopen };
}

test.each(["缺失", "已存在", "核对失败后重开", "补写回执丢失"])(
  "已建单响应丢失后按原提醒时间核对且仅补缺失提醒（%s）",
  async (mode) => {
    const { storage, task, scheduledFor, calls, key, reminderIntentId, reopen } = await createWithLostResponse();
    if (mode === "核对失败后重开") {
      calls.mockRejectedValueOnce(new Error("读取提醒失败"));
      await reopen();
      expect(get("task-editor").textContent).toContain("任务已创建");
      expect(JSON.parse(storage.read()!)).toMatchObject({
        intent: { taskId: task.id, reminderIntentId },
        draft: { reminderAt: scheduledFor },
      });
      expect(calls.mock.calls.map(([cap]) => cap)).toEqual(["tasks.create", "tasks.read", "automations.plans.list"]);
      calls.mockResolvedValueOnce(task);
    }
    const plan = { planId: "one", nextAt: scheduledFor };
    calls
      .mockResolvedValueOnce({ plans: [], nextCursor: "page2" })
      .mockResolvedValueOnce({ plans: mode === "已存在" ? [plan] : [], nextCursor: null });
    if (mode === "补写回执丢失") {
      calls.mockRejectedValueOnce(new Error("提醒已落盘但响应丢失"));
      await reopen();
      expect(JSON.parse(storage.read()!)).toMatchObject({
        intent: { taskId: task.id, reminderIntentId },
        draft: { reminderAt: scheduledFor },
      });
      expect(get("task-editor").textContent).toContain("核对并续办提醒");
      calls
        .mockResolvedValueOnce(task)
        .mockResolvedValueOnce({ plans: [], nextCursor: "page2" })
        .mockResolvedValueOnce({ plans: [plan], nextCursor: null });
    } else calls.mockResolvedValueOnce({ outcome: "completed", plan });
    await reopen();
    expect(fixture.engine.readOperation).toHaveBeenCalledExactlyOnceWith({
      capability: "tasks.create",
      intentKey: key,
    });
    expect(calls.mock.calls.filter(([cap]) => cap === "tasks.create")).toHaveLength(1);
    const list = calls.mock.calls.filter(([cap]) => cap === "automations.plans.list");
    expect(list.at(-1)![1]).toEqual({ limit: 100, reminderTaskId: task.id, cursor: "page2" });
    const writes = calls.mock.calls.filter(([cap]) => cap === "automations.plans.createUser");
    expect(writes).toEqual(
      mode === "已存在"
        ? []
        : [
            [
              "automations.plans.createUser",
              expect.objectContaining({
                target: { kind: "task", id: task.id },
                trigger: { kind: "once", at: scheduledFor },
                intentId: reminderIntentId,
              }),
              { write: true, idempotencyKey: reminderIntentId },
            ],
          ],
    );
    expect(fixture.planRequest).toBe(1);
    expect(storage.read()).toBeNull();
  },
);

test.each(["成功", "失败"])("旧修订晚到%s不释放新修订，掉线后保持 A 绑定，B 的同名草稿独立", async (outcome) => {
  const { values, state, unbind, disconnect, client, bind, connect } = desktopDrafts();
  const first = deferred<{ saved: true }>();
  const input = () => get<HTMLInputElement>("task-quick-title");
  const leave = () => fixture.registerLeaveGuard.mock.calls.at(-1)![0](exitRequest("navigation"));
  await act(async () => render());
  fixture.engine.call.mockReturnValueOnce(first.promise);
  await act(async () => typeInput(input(), "写入中"));
  await expectExit(false);
  state.offline = true;
  await act(async () => typeInput(input(), "等待补写"));
  await expectExit(false);
  await act(async () => {
    if (outcome === "成功") first.resolve({ saved: true });
    else first.reject(new Error("旧写入失败"));
  });
  expect(await leave()).toBe(false);
  await expectExit(false);
  act(() => root.render(null));
  disconnect();
  await expectExit(false);
  unbind();
  state.offline = false;
  values.set(quickKey("other"), JSON.stringify({ text: "B 的原值", revision: "b" }));
  const other = client("other");
  const releaseB = bind();
  const detachB = connect();
  await act(async () => render());
  expect(input().value).toBe("B 的原值");
  expect(await leave()).toBe(true);
  await act(() => vi.advanceTimersByTimeAsync(3100));
  expect(values.size).toBe(1);
  expect(other.call.mock.calls).toEqual([["tasks.drafts.read", { resource: quickResource }]]);
  expect(await closeWindow()).toBe(false);
  expect(await switchVault()).toBe(true);
  act(() => root.render(null));
  detachB();
  releaseB();
  const writing = deferred<{ saved: true }>();
  const next = client();
  next.call
    .mockResolvedValueOnce({ value: null })
    .mockImplementationOnce(async (_cap: string, input: { resource: string; value: string }) => {
      const result = await writing.promise;
      values.set(quickKey("vault", input.resource), input.value);
      return result;
    });
  bind();
  connect();
  await act(async () => render());
  expect(input().value).toBe("等待补写");
  await expectExit(false);
  await act(async () => writing.resolve({ saved: true }));
  await expectExit(true);
  expect(JSON.parse(values.get(quickKey())!).text).toBe("等待补写");
  expect(JSON.parse(values.get(quickKey("other"))!).text).toBe("B 的原值");
  expect(await leave()).toBe(true);
});

const quickSnapshot = (revision: string, withAttempt = false) =>
  JSON.stringify({
    revision,
    text: "相同标题",
    target: "folder-B",
    ...(withAttempt && {
      attempt: { title: "相同标题", folderId: "folder-B", intentKey: "original", operationId: "op" },
    }),
  });

test("桌面快速稿写入中拒绝任务提醒跳转，结清后再次点击才提交原计划地址", async () => {
  const { first, store } = desktopDrafts();
  fixture.tasks = [makeTask("T2")];
  fixture.plan = { planId: "pending-plan", revision: "r1", nextAt: "2099-12-16T01:30:00.000Z" };
  const ui = createUiStore({ activeModule: "tasks", openTabs: ["tasks"] });
  fixture.navigate.mockImplementation((id: string, _section?: string, entry?: ModuleEntryIntent) =>
    ui.getState().openModule(id, entry),
  );
  await act(async () => render());
  act(() => requestOpenTask("T2"));
  await click(get("task-reminders"));
  const panel = document.querySelector<HTMLElement>('[data-testid="detail-reminders"]')!;
  const release = registerModuleLeaveGuard(ui, "tasks", fixture.registerLeaveGuard.mock.calls.at(-1)![0]);
  const original = location.href;
  const gate = deferred<{ saved: true }>();
  first.call.mockReturnValueOnce(gate.promise);
  let writing!: Promise<void>;
  await act(async () => {
    writing = store().write(quickSnapshot("pending"), "pending");
  });
  try {
    try {
      await click(button("在自动化中查看", panel));
      expect(fixture.navigate).toHaveBeenCalledOnce();
      expect(await fixture.navigate.mock.results[0]!.value).toBe(false);
      expect(ui.getState().activeModule).toBe("tasks");
      expect(location.href).toBe(original);
    } finally {
      await act(async () => {
        gate.resolve({ saved: true });
        await writing;
      });
    }
    await click(button("在自动化中查看", panel));
    expect(await fixture.navigate.mock.results[1]!.value).toBe(true);
    expect(ui.getState().activeModule).toBe("automations");
    expect(new URL(location.href).searchParams.get("automation-plan")).toBe("pending-plan");
  } finally {
    release();
    history.replaceState(history.state, "", original);
  }
});

test("旧连接排队工作不发出且不报成功，接管者只补同修订带 attempt 的最后快照", async () => {
  const { values, first, client, connect, store, disconnect } = desktopDrafts();
  const delayed = deferred<{ saved: true }>();
  first.call.mockReturnValueOnce(delayed.promise);
  const initial = store().write(quickSnapshot("r"), "r");
  await act(async () => {});
  expect(first.call).toHaveBeenCalledTimes(1);
  const latest = quickSnapshot("r", true);
  const queued = store().write(latest, "r");
  const settled = Promise.allSettled([initial, queued]);
  const next = client();
  connect();
  disconnect();
  await expectExit(false);
  expect(next.call).not.toHaveBeenCalled();
  await act(async () => delayed.resolve({ saved: true }));
  expect((await settled).map(({ status }) => status)).toEqual(["rejected", "rejected"]);
  expect(first.call).toHaveBeenCalledTimes(1);
  expect(next.call.mock.calls).toEqual([
    [
      "tasks.drafts.write",
      { resource: quickResource, value: latest },
      { write: true, idempotencyKey: expect.any(String) },
    ],
  ]);
  expect(values.get(quickKey())).toBe(latest);
  await expectExit(true);
});

test("新连接扫描早于旧回执，旧写已落盘仍由新连接直读确认，不重写也不回放业务", async () => {
  const { values, first, client, connect, store, unbind, bind, disconnect } = desktopDrafts();
  const snapshot = quickSnapshot("r1", true);
  const delayed = deferred<{ saved: true }>();
  const read = deferred<{ value: string }>();
  first.call.mockReturnValueOnce(delayed.promise);
  const sent = store().write(snapshot, "r1");
  await act(async () => {});
  const next = client();
  next.call.mockReturnValueOnce(read.promise);
  bind();
  connect();
  unbind();
  disconnect();
  expect(next.call).not.toHaveBeenCalled();
  await expectExit(false);
  values.set(quickKey(), snapshot);
  delayed.resolve({ saved: true });
  await expect(sent).rejects.toThrow();
  await act(async () => {});
  expect(next.call.mock.calls).toEqual([["tasks.drafts.read", { resource: quickResource }]]);
  await expectExit(false);
  await act(async () => read.resolve({ value: values.get(quickKey())! }));
  await expectExit(true);
  await act(() => vi.advanceTimersByTimeAsync(3100));
  expect(next.call).toHaveBeenCalledTimes(1);
});

test("回执丢失时读权限不足或读失败不重写，完整值不一致时沿用首次幂等键；清空 saved:false 结清", async () => {
  const { values, first, store, connect } = desktopDrafts();
  const snapshot = quickSnapshot("r", true);
  values.set(quickKey(), quickSnapshot("r"));
  first.call.mockRejectedValueOnce(new Error("回执丢失"));
  await expect(store().write(snapshot, "r")).rejects.toThrow();
  const original = first.call.mock.calls[0]!;
  expect(original[2]).toMatchObject({ write: true, idempotencyKey: expect.any(String) });
  fixture.draftRead = false;
  connect();
  await act(() => vi.advanceTimersByTimeAsync(3100));
  expect(first.call).toHaveBeenCalledTimes(1);
  await expectExit(false);
  first.call.mockRejectedValueOnce(new Error("读失败"));
  fixture.draftRead = true;
  connect();
  await act(async () => {});
  expect(first.call.mock.calls.slice(1)).toEqual([["tasks.drafts.read", { resource: quickResource }]]);
  await expectExit(false);
  await act(() => vi.advanceTimersByTimeAsync(3100));
  expect(first.call.mock.calls.slice(2)).toEqual([["tasks.drafts.read", { resource: quickResource }], original]);
  expect(values.get(quickKey())).toBe(snapshot);
  await expectExit(true);
  first.call.mockRejectedValueOnce(new MockCapabilityError("READ_ONLY_VAULT", "未受理"));
  await expect(store().write(null, "clear")).rejects.toThrow();
  await expectExit(false);
  await act(() => vi.advanceTimersByTimeAsync(3100));
  expect(first.call.mock.calls[4]).toEqual([
    "tasks.drafts.write",
    { resource: quickResource, value: null },
    { write: true, idempotencyKey: expect.any(String) },
  ]);
  expect(first.call.mock.calls.slice(5)).toEqual([first.call.mock.calls[4]]);
  expect(values.has(quickKey())).toBe(false);
  await expectExit(true);
});

test("未知写入已保存或已清空时只读确认，旧读取跨连接返回不能带旧权限续写", async () => {
  const { values, first, store, client, connect } = desktopDrafts();
  const saved = quickSnapshot("r1");
  first.call.mockRejectedValueOnce(new Error("未知"));
  await expect(store().write(saved, "r1")).rejects.toThrow();
  const read = deferred<{ value: null }>();
  first.call.mockReturnValueOnce(read.promise);
  await act(() => vi.advanceTimersByTimeAsync(3100));
  expect(first.call.mock.calls[1]?.[0]).toBe("tasks.drafts.read");
  const next = client();
  connect();
  values.set(quickKey(), saved);
  await act(async () => read.resolve({ value: null }));
  expect(first.call).toHaveBeenCalledTimes(2);
  expect(next.call.mock.calls).toEqual([["tasks.drafts.read", { resource: quickResource }]]);
  await expectExit(true);
  next.call.mockRejectedValueOnce(new Error("清空回执丢失"));
  await expect(store().write(null, "clear")).rejects.toThrow();
  values.delete(quickKey());
  await expectExit(false);
  await act(() => vi.advanceTimersByTimeAsync(3100));
  expect(next.call.mock.calls.map(([cap]) => cap)).toEqual([
    "tasks.drafts.read",
    "tasks.drafts.write",
    "tasks.drafts.read",
  ]);
  await expectExit(true);
});

test.each(["旧先卸载", "新先卸载"])("同库同代重复挂载，%s不误撤现任或复活旧连接，按资源各补写一次", async (order) => {
  const { first, values, store, client, bind, connect, disconnect, unbind } = desktopDrafts();
  const reject = new MockCapabilityError("READ_ONLY_VAULT", "未受理");
  const another = "tasks-quick/today";
  first.call.mockRejectedValue(reject);
  await expect(store().write(quickSnapshot("next"), "next")).rejects.toThrow();
  await expect(store(another).write(quickSnapshot("today"), "today")).rejects.toThrow();
  const releaseNew = bind();
  const detachNew = connect();
  await act(async () => {});
  expect(first.call).toHaveBeenCalledTimes(4);
  const next = client();
  if (order === "旧先卸载") {
    next.call.mockRejectedValueOnce(reject).mockRejectedValueOnce(reject);
    connect();
    await act(async () => {});
    disconnect();
    unbind();
    detachNew();
    await expectExit(false);
    expect(next.call.mock.calls).toEqual(first.call.mock.calls.slice(0, 2));
    next.call.mockClear();
    await act(() => vi.advanceTimersByTimeAsync(3100));
  } else {
    detachNew();
    releaseNew();
    expect(await switchVault()).toBe(true);
    expect(await closeWindow()).toBe(false);
    await act(() => vi.advanceTimersByTimeAsync(3100));
    expect(first.call).toHaveBeenCalledTimes(4);
    bind();
    connect();
  }
  await act(async () => {});
  expect(next.call.mock.calls).toEqual(first.call.mock.calls.slice(0, 2));
  expect(values.get(quickKey())).toBe(quickSnapshot("next"));
  expect(values.get(quickKey("vault", another))).toBe(quickSnapshot("today"));
  await act(() => vi.advanceTimersByTimeAsync(3100));
  expect(first.call).toHaveBeenCalledTimes(4);
  expect(next.call).toHaveBeenCalledTimes(2);
  await expectExit(true);
});

test("他端删除已建任务后重开可重试，确认放弃只清本地续办记录，同范围可以再新建", async () => {
  const { storage, task, scheduledFor, calls, reminderIntentId, reopen } = await createWithLostResponse();
  calls.mockRejectedValueOnce(new Error("读取提醒失败"));
  await reopen();
  const pending = storage.read();
  expect(JSON.parse(pending!)).toMatchObject({
    intent: { taskId: task.id, reminderIntentId },
    draft: { reminderAt: scheduledFor },
  });
  await click(button("取消", get("task-editor")));
  await settle();
  const missing = new MockCapabilityError("NOT_FOUND", "任务已删除");
  calls.mockRejectedValueOnce(missing).mockRejectedValueOnce(missing);
  await reopen();
  expect(storage.read()).toBe(pending);
  expect(get("task-editor").textContent).toContain("找不到原任务");
  expect(button("放弃续办提醒并打开任务")).toBeUndefined();
  await click(button("放弃续办记录"));
  expect(storage.read()).toBe(pending);
  await click(button("取消", get("task-discard-reminder")));
  await settle();
  expect(storage.read()).toBe(pending);
  await click(get("task-save"));
  expect(storage.read()).toBe(pending);
  expect(calls.mock.calls.slice(-2)).toEqual([
    ["tasks.read", { id: task.id }],
    ["tasks.read", { id: task.id }],
  ]);
  await click(button("放弃续办记录"));
  vi.spyOn(localStorage, "removeItem").mockImplementationOnce(() => {
    throw new Error("本地存储暂时不可用");
  });
  await click(button("确认放弃", get("task-discard-reminder")));
  expect(storage.read()).toBe(pending);
  expect(get("task-discard-reminder").textContent).toContain("无法删除本地续办记录");
  await click(button("确认放弃", get("task-discard-reminder")));
  await settle();
  expect(storage.read()).toBeNull();
  expect(get("task-detail")).toBeNull();
  expect(calls.mock.calls.map(([name]) => name)).toEqual([
    "tasks.create",
    "tasks.read",
    "automations.plans.list",
    "tasks.read",
    "tasks.read",
  ]);
  expect(fixture.engine.readOperation).toHaveBeenCalledOnce();
  expect(fixture.planRequest).toBe(1);
  await click(get("task-new"));
  expect(editorTitle().value).toBe("");
  typeInput(editorTitle(), "其他任务");
  calls.mockResolvedValueOnce(makeTask("other", { title: "其他任务" }));
  await click(get("task-save"));
  expect(calls.mock.calls.filter(([name]) => name === "tasks.create").map(([, input]) => input.title)).toEqual([
    task.title,
    "其他任务",
  ]);
});

test("放弃只读任务修改后移除超限另存入口，旧文件的迟到回执不报告新稿已保存", async () => {
  fixture.picker = vi.fn();
  fixture.copyText = vi.fn();
  const pending = deferred<boolean>();
  fixture.saveTextFile = vi.fn(() => pending.promise);
  const task = makeTask("lost-access", { body: "正".repeat(100_000) });
  fixture.tasks = [task];
  render();
  await click(get("task-open"));
  typeInput(get<HTMLInputElement>("detail-title"), "只读前的标题");
  fixture.readOnly = true;
  render();
  await click(button("复制本地修改"));
  await click(button("另存完整草稿"));
  expect(fixture.saveTextFile).toHaveBeenCalledOnce();
  await click(button("放弃本地修改"));
  expect(button("另存完整草稿")).toBeUndefined();
  expect(host.textContent).not.toContain("超过桌面剪贴板");
  await act(async () => pending.resolve(true));
  expect(host.textContent).not.toContain("完整草稿已另存");
});

test("详细新建展收规划及普通父刷新后保留同一标题正文与中文候选，取消可恢复原稿", async () => {
  fixture.tasks = [makeTask("presentation-prior", { title: "校稿" })];
  render();
  await click(get("task-new"));
  const title = editorTitle();
  const body = get("task-body").querySelector("textarea")!;
  const editor = get("task-editor");
  typeInput(title, "原中文草稿");
  typeInput(body, "原正文");
  await click(get("task-planning"));
  expect(get("task-planning").getAttribute("aria-expanded")).toBe("true");
  expect(editorTitle()).toBe(title);
  expect(get("task-body").querySelector("textarea")).toBe(body);
  await click(get("task-planning"));
  expect(get("task-planning").getAttribute("aria-expanded")).toBe("false");
  await act(() => {
    title.focus();
    title.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  });
  typeInput(title, "确认中文草稿");
  fixture.zone = { ...fixture.zone, zone: "UTC", lastKnownZone: "UTC" };
  render();
  expect(get("task-editor")).toBe(editor);
  expect(editorTitle()).toBe(title);
  expect(document.activeElement).toBe(title);
  expect(get("task-body").querySelector("textarea")).toBe(body);
  const enter = new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true });
  await act(() => title.dispatchEvent(enter));
  expect(enter.defaultPrevented).toBe(true);
  await click(get("task-save"));
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(() => title.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true })));
  await click(button("取消", editor));
  await settle();
  await click(get("task-new"));
  expect(editorTitle().value).toBe("确认中文草稿");
  expect(get("task-body").querySelector("textarea")!.value).toBe("原正文");
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("行内字段普通查询刷新保持同一实际输入与候选，合成完成后只写原任务一次", async () => {
  const task = makeTask("presentation-owned", { title: "旧标题", body: "原正文" });
  fixture.tasks = [task];
  fixture.engine.call.mockResolvedValueOnce({ ...task, version: "v2", title: "中文确认" });
  render();
  await click(get("task-open"));
  const title = get<HTMLInputElement>("detail-title");
  const body = get("task-body").querySelector("textarea")!;
  const editor = get("task-detail-editor");
  await act(() => {
    title.focus();
    title.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  });
  typeInput(title, "中文确认");
  fixture.tasks = [{ ...task }];
  render();
  expect(get("task-detail-editor")).toBe(editor);
  expect(get("detail-title")).toBe(title);
  expect(document.activeElement).toBe(title);
  expect(get("task-body").querySelector("textarea")).toBe(body);
  await blurDetail(title);
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(async () => {
    title.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  });
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  expect(fixture.engine.call.mock.calls[0]?.[0]).toBe("tasks.update");
  expect(fixture.engine.call.mock.calls[0]?.[1]).toMatchObject({ id: task.id, patch: { title: "中文确认" } });
  expect(get("task-body").querySelector("textarea")?.value).toBe("原正文");
});

test("A23 页面筛选、搜索、关闭详情和 Esc 继续使用原行身份与焦点", async () => {
  const hit = makeTask("page-hit", { title: "页面命中", tags: ["urgent"], order: 0 });
  const other = makeTask("page-other", { title: "另一任务", order: 1 });
  fixture.tasks = [hit, other];
  localStorage.setItem(filterStorageKey("vault"), JSON.stringify({ folders: [], type: "", tags: ["urgent"] }));
  render();
  const active = () => element(".tasks-views > [data-layer='active']");
  const pageName = () => {
    const node = active().querySelector<HTMLElement>('[data-testid="task-page"]');
    expect(node?.parentElement).toBe(active());
    return node?.dataset["page"];
  };
  const visibleRows = () =>
    [...active().querySelectorAll<HTMLElement>('[data-testid="task-row"]')]
      .filter((item) => !item.closest("[hidden], [inert]"))
      .map((item) => item.dataset["taskId"]);
  expect(pageName()).toBe("next");
  expect(visibleRows()).toEqual([hit.id]);
  const filterButton = get("task-filter-open");
  await click(button("移除筛选 #urgent", active()));
  expect(visibleRows()).toEqual([hit.id, other.id]);
  expect(document.activeElement).toBe(filterButton);
  expect(JSON.parse(localStorage.getItem(filterStorageKey("vault"))!)).toEqual({
    folders: [],
    type: "",
    tags: [],
  });

  typeInput(get<HTMLInputElement>("task-search"), hit.title);
  await settle();
  expect(pageName()).toBe("search");
  expect(visibleRows()).toEqual([hit.id]);
  const origin = active().querySelector<HTMLButtonElement>('[data-testid="task-open"]')!;
  origin.focus();
  await click(origin);
  await settle();
  expect(get("task-detail").dataset["detailTaskId"]).toBe(hit.id);
  fixture.tasks = [...fixture.tasks];
  render();
  expect(active().querySelector('[data-testid="task-open"]')).toBe(origin);
  expect(origin.getAttribute("aria-current")).toBe("true");

  await click(get("detail-close"));
  await settle();
  await act(() => vi.advanceTimersByTimeAsync(50));
  expect(document.activeElement).toBe(origin);
  await act(async () => origin.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await settle();
  expect(pageName()).toBe("next");
  expect(visibleRows()).toEqual([hit.id, other.id]);
  expect(get<HTMLInputElement>("task-search").value).toBe("");
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("A23 分类、完成和日历页面切换不会携带旧批选，撤权只保留可读界面", async () => {
  organizeFolders([folderFixture("page-owner")]);
  const a = makeTask("owner-open", { folderId: "page-owner" });
  const locked = makeTask("owner-readonly", { folderId: "page-owner", readOnly: true });
  const completed = makeTask("owner-done", {
    folderId: "page-owner",
    status: "completed",
    readiness: "completed",
    completedAt: "2026-12-01T23:00:00Z",
  });
  fixture.tasks = [a, locked, completed];
  render();
  await openFolder("page-owner");
  const active = () => element(".tasks-views > [data-layer='active']");
  const pageName = () => {
    const node = active().querySelector<HTMLElement>('[data-testid="task-page"]');
    expect(node?.parentElement).toBe(active());
    return node?.dataset["page"];
  };
  expect(pageName()).toBe("folder");
  await click(button("批量选择", active()));
  await click(button("全选", active()));
  expect(pickedIds()).toEqual([a.id]);
  expect(active().querySelector('[data-testid="task-page-title"]')?.textContent).toBe("已选 1 项");
  await click(get("task-nav-completed"));
  await settle();
  expect(pageName()).toBe("completed");
  expect(pickedIds()).toEqual([]);
  await click(button("批量选择", active()));
  await click(button("全选", active()));
  expect(pickedIds()).toEqual([completed.id]);

  fixture.readOnly = true;
  render();
  expect(button("批量选择", active()).disabled).toBe(true);
  expect(active().querySelector('[aria-label="批量操作"]')).toBeNull();
  expect(pickedIds()).toEqual([]);
  expect(active().querySelector('[data-testid="task-row"]')?.getAttribute("data-task-id")).toBe(completed.id);
  fixture.readOnly = false;
  render();
  await click(button("批量选择", active()));
  expect(pickedIds()).toEqual([]);
  await click(get("task-nav-calendar"));
  await settle();
  expect(pageName()).toBe("calendar");
  expect(active().querySelector('[data-testid="task-calendar"]')).not.toBeNull();
  expect(active().querySelector('[aria-label="批量操作"]')).toBeNull();
  expect(pickedIds()).toEqual([]);
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("A23 取消批量确认保留真实选中，重新核对后只提交当前版本和一次移动", async () => {
  organizeFolders([folderFixture("org-source"), folderFixture("org-target")]);
  const first = makeTask("org-first", { folderId: "org-source", order: 0 });
  const other = makeTask("org-other", { folderId: "org-source", order: 1 });
  fixture.tasks = [first, other];
  render();
  await openFolder("org-source");
  await click(button("批量选择"));
  await click(row(first.id).querySelector<HTMLInputElement>('input[type="checkbox"]')!);
  expect(pickedIds()).toEqual([first.id]);
  const bar = () => element('[aria-label="批量操作"]');
  await click(button("完成", bar()));
  const cancelled = get("task-status-dialog");
  await click(button("取消", cancelled));
  await settle();
  expect(get("task-status-dialog")).toBeNull();
  expect(pickedIds()).toEqual([first.id]);
  expect(fixture.engine.call).not.toHaveBeenCalled();

  const current = { ...first, version: "org-latest" };
  fixture.tasks = [current, other];
  render();
  expect(pickedIds()).toEqual([first.id]);
  await click(button("移动", bar()));
  const moving = get("task-move-dialog");
  change(moving.querySelector("select")!, "org-target");
  fixture.engine.call.mockImplementationOnce(async () => {
    fixture.tasks = [{ ...current, folderId: "org-target" }, other];
    return { changedIds: [first.id] };
  });
  fixture.refetch.mockClear();
  await click(button("确认", moving));
  await settle();
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.batch.move",
    { tasks: [{ id: first.id, expectedVersion: current.version }], folderId: "org-target" },
    { write: true, intentKey: "intent-1" },
  );
  expect(fixture.refetch).toHaveBeenCalledTimes(3);
  expect(get("task-move-dialog")).toBeNull();
  expect(pickedIds()).toEqual([]);
  expect(get("task-page-title").textContent).toBe("org-source");
  expect(row(first.id)).toBeNull();
  expect(row(other.id)).not.toBeNull();
});

test("A23 分类菜单取消后同源回焦，另一个分类的新建表单不继承原未提交输入", async () => {
  const first = folderFixture("org-a", { name: "甲分类", path: ["甲分类"] });
  const second = folderFixture("org-b", { name: "乙分类", path: ["乙分类"] });
  organizeFolders([first, second]);
  render();
  await openFolder(first.id);
  const firstMenu = get("task-folder-menu-open");
  firstMenu.focus();
  await openMenu("新建子分类");
  const firstForm = element<HTMLDialogElement>("dialog[open]");
  expect(firstForm.textContent).toContain("父分类 · 甲分类");
  typeInput(firstForm.querySelector<HTMLInputElement>('input[name="name"]')!, "不提交的子分类");
  await click(button("取消", firstForm));
  await settle();
  expect(host.querySelector("dialog[open]")).toBeNull();
  expect(document.activeElement).toBe(firstMenu);
  expect(get("task-folder-menu-open")).toBe(firstMenu);

  await openFolder(second.id);
  const secondMenu = get("task-folder-menu-open");
  secondMenu.focus();
  await openMenu("新建子分类");
  const secondForm = element<HTMLDialogElement>("dialog[open]");
  expect(secondForm).not.toBe(firstForm);
  expect(secondForm.textContent).toContain("父分类 · 乙分类");
  expect(secondForm.querySelector<HTMLInputElement>('input[name="name"]')?.value).toBe("");
  await click(button("取消", secondForm));
  await settle();
  expect(host.querySelector("dialog[open]")).toBeNull();
  expect(document.activeElement).toBe(secondMenu);
  expect(fixture.engine.call).not.toHaveBeenCalled();
});
