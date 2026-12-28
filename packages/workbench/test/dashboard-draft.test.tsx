// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { defaultDashboardBoard, type DashboardBoard, type DashboardView } from "@huhu/contracts";
import { CrossfadeSwitch } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ContributionRegistry, createUiStore } from "../src/index.js";
import { checkExitParticipants } from "../src/state/exit-participants.js";

const fixture = vi.hoisted(() => ({
  call: vi.fn(),
  view: undefined as DashboardView | undefined,
  setQueryData: vi.fn(),
}));
vi.mock("../src/engine-client/react.js", () => ({
  useEngine: () => engine,
  useQueryClient: () => qc,
  useCapability: (name: string) => ({
    data: name === "home.dashboard.get" ? fixture.view : name === "plugins.list" ? [] : undefined,
    isSuccess: true,
    isError: false,
    refetch: vi.fn(),
  }),
  useDiscoveredCapabilities: () => ({ data: [{ name: "home.dashboard.update" }], isSuccess: true, refetch: vi.fn() }),
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const { CapabilityError } = await import("../src/engine-client/client.js");
const { reorderPlacements } = await import("../src/home/dashboard-layout.js");
const { useDashboard } = await import("../src/home/useDashboard.js");
const { HomeModule } = await import("../src/home/HomeModule.js");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let api!: ReturnType<typeof useDashboard>;
const ui = createUiStore({ activeModule: "home", openTabs: ["home"] });

let mode: (() => "durable" | "ordinary" | undefined) | undefined;
function Probe() {
  api = useDashboard(ui, undefined, mode);
  return null;
}

const view = (board: DashboardBoard): DashboardView => ({
  vaultId: "vault-1",
  board,
  writable: true,
  source: "stored",
});
const ids = (board: DashboardBoard) => board.layout.map((item) => item.instanceId);
const original = defaultDashboardBoard();
const reorder = (board: DashboardBoard, next: string[]): DashboardBoard => ({
  ...board,
  layout: reorderPlacements(board.layout, next)!,
});
// A single-column drag or key press proposes this order and the dashboard packs it into the draft.
const moved = ["default-metrics", "default-notes", "default-tasks", "default-focus"];
const movedAgain = ["default-focus", "default-metrics", "default-notes", "default-tasks"];

const mockEngine = () => ({
  call: fixture.call,
  capabilities: async () => [{ name: "home.dashboard.update" }],
  dashboardIntentSupported: () => mode?.() === "durable",
  readOperation: vi.fn(),
  vaultId: "vault-1",
  endpoint: { baseUrl: "http://dashboard.test", vaultId: "vault-1", host: { kind: "desktop", token: "token" } },
});
let engine: ReturnType<typeof mockEngine>;
const qc = { cancelQueries: async () => undefined, setQueryData: fixture.setQueryData };
beforeEach(async () => {
  mode = undefined;
  engine = mockEngine();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fixture.call.mockReset();
  fixture.setQueryData.mockReset();
  fixture.view = view(original);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<Probe />));
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

test("取消编辑恢复初始顺序，再次进入编辑从已保存布局开始", async () => {
  await act(async () => api.start());
  await act(async () => api.update(reorder(api.draft!.board, moved)));
  expect(api.dirty).toBe(true);
  expect(ids(api.draft!.board)).toEqual(moved);

  await act(async () => api.cancel());
  expect(api.draft).toBeUndefined();
  expect(fixture.call).not.toHaveBeenCalled();

  await act(async () => api.start());
  expect(ids(api.draft!.board)).toEqual(ids(original));
  expect(api.dirty).toBe(false);
});

test("保存失败保留当前草稿并提示可重试；重试只提交当前草稿，同一份草稿沿用同一次写入标识", async () => {
  await act(async () => api.start());
  await act(async () => api.update(reorder(api.draft!.board, moved)));
  fixture.call.mockRejectedValueOnce(new CapabilityError("VALIDATION", "磁盘暂时不可写"));
  await act(async () => void (await api.save()));
  expect(api.draft).toBeDefined();
  expect(ids(api.draft!.board)).toEqual(moved);
  expect(api.notice).toMatchObject({ error: true });
  expect(api.notice?.text).toContain("草稿仍在");
  expect(fixture.setQueryData).not.toHaveBeenCalled();

  // Retry the unchanged draft: same layout, same idempotency key, nothing else is submitted.
  fixture.call.mockRejectedValueOnce(new CapabilityError("VALIDATION", "磁盘暂时不可写"));
  await act(async () => void (await api.save()));
  const [first, second] = fixture.call.mock.calls;
  expect(second?.[1]).toEqual(first?.[1]);
  expect(second?.[2]).toEqual(first?.[2]);

  // Edit again after the failure, then retry: only the current draft goes out, under a fresh key.
  await act(async () => api.update(reorder(api.draft!.board, movedAgain)));
  const saved = { ...reorder(original, movedAgain), revision: "1" };
  fixture.call.mockResolvedValueOnce(view(saved));
  await act(async () => void (await api.save()));
  const third = fixture.call.mock.calls[2]!;
  expect(third[0]).toBe("home.dashboard.update");
  expect(ids({ ...original, layout: third[1].layout })).toEqual(movedAgain);
  expect(third[1].baseRevision).toBe(original.revision);
  expect(third[2].idempotencyKey).not.toBe(first?.[2].idempotencyKey);
  expect(fixture.call).toHaveBeenCalledTimes(3);
  expect(api.draft).toBeUndefined();
  expect(api.notice?.text).toBe("布局已保存。");
  expect(fixture.setQueryData).toHaveBeenCalledWith(expect.anything(), view(saved));
});

test("修订冲突后继续编辑仍须对照，失权时不能回填旧对照，恢复后按选定修订提交新稿", async () => {
  await act(async () => api.start());
  await act(async () => api.update(reorder(original, moved)));
  fixture.call.mockRejectedValueOnce(new CapabilityError("VERSION_CONFLICT", "布局已更改"));
  await act(async () => {
    expect(await api.save()).toBe(false);
  });
  await act(async () => api.update(reorder(original, movedAgain)));
  expect(api.notice?.action).toBe("compare");
  expect(api.canSave).toBe(false);
  expect(ids(api.draft!.board)).toEqual(movedAgain);
  await act(async () => {
    expect(await api.save()).toBe(false);
  });
  expect(fixture.call).toHaveBeenCalledTimes(1);

  const peer = view({ ...original, revision: "peer" });
  fixture.call.mockResolvedValueOnce(peer);
  await act(async () => api.checkLatest());
  expect(api.latest).toEqual(peer);
  const edited = api.draft!;
  fixture.view = { ...peer, writable: false };
  await act(async () => root.render(<Probe />));
  await act(async () => api.resolveCompare(false));
  await act(async () => api.resolveCompare(true));
  expect(api.draft).toBe(edited);
  expect(fixture.setQueryData).not.toHaveBeenCalled();

  await act(async () => api.closeCompare());
  fixture.view = peer;
  await act(async () => root.render(<Probe />));
  fixture.call.mockResolvedValueOnce(peer);
  await act(async () => api.checkLatest());
  await act(async () => api.resolveCompare(false));
  expect(api.draft!.requestId).not.toBe(edited.requestId);
  expect(api.canSave).toBe(true);
  fixture.call.mockResolvedValueOnce(view({ ...edited.board, revision: "saved" }));
  await act(async () => {
    expect(await api.save()).toBe(true);
  });
  expect(fixture.call).toHaveBeenCalledTimes(4);
  expect(fixture.call.mock.calls[3]?.[1]).toMatchObject({ baseRevision: "peer", layout: edited.board.layout });
  expect(api.draft).toBeUndefined();
});

test("未读到本库布局时保留草稿，不能修改或提交", async () => {
  await act(async () => api.start());
  await act(async () => api.update(reorder(original, moved)));
  const previous = api;
  const draft = api.draft;
  for (const snapshot of [undefined, { ...view(original), vaultId: "other" }]) {
    fixture.view = snapshot;
    await act(async () => root.render(<Probe />));
    await act(async () => previous.update(reorder(original, movedAgain)));
    await act(async () => {
      expect(await previous.save()).toBe(false);
      expect(await api.save()).toBe(false);
    });
    expect(api.draft).toBe(draft);
    expect(api.notice?.text).toContain("草稿仍在");
    expect(fixture.call).not.toHaveBeenCalled();
  }
});

test("核实到原操作失败且原件已更新时，保留草稿并先对照，不按旧修订重试", async () => {
  mode = () => "durable";
  await act(async () => root.render(<Probe />));
  await act(async () => api.start());
  await act(async () => api.update(reorder(original, moved)));
  fixture.call.mockRejectedValueOnce(new Error("请求中断"));
  await act(async () => void (await api.save()));
  engine.readOperation.mockResolvedValueOnce({
    operationId: "failed",
    state: "failed",
    capability: "home.dashboard.update",
    result: { ok: false },
  });
  fixture.call.mockResolvedValueOnce(view({ ...original, revision: "peer" }));
  await act(async () => api.checkLatest());
  expect(api.notice?.action).toBe("compare");
  expect(ids(api.draft!.board)).toEqual(moved);
  await act(async () => {
    expect(await api.save()).toBe(false);
  });
  expect(fixture.call).toHaveBeenCalledTimes(2);
});

test("保存成功后重开编辑，按实例 ID 读回相同顺序与位置", async () => {
  await act(async () => api.start());
  await act(async () => api.update(reorder(api.draft!.board, moved)));
  const saved = { ...reorder(original, moved), revision: "1" };
  fixture.call.mockResolvedValueOnce(view(saved));
  await act(async () => void (await api.save()));
  expect(api.draft).toBeUndefined();

  // The query cache now holds the committed view, which is what the next edit session starts from.
  fixture.view = view(saved);
  await act(async () => root.render(<Probe />));
  await act(async () => api.start());
  expect(ids(api.draft!.board)).toEqual(moved);
  expect(api.draft!.board.layout).toEqual(saved.layout);
  expect(api.draft!.board.instances.map((item) => item.instanceId).sort()).toEqual(
    original.instances.map((item) => item.instanceId).sort(),
  );
  expect(api.dirty).toBe(false);
});

test("无法确认保存结果时不会再次提交，必须先核对已提交布局", async () => {
  await act(async () => api.start());
  await act(async () => api.update(reorder(api.draft!.board, moved)));
  fixture.call.mockRejectedValueOnce(new Error("连接中断"));
  await act(async () => void (await api.save()));
  expect(api.notice?.action).toBe("verify");
  await act(async () => void (await api.save()));
  expect(fixture.call).toHaveBeenCalledTimes(1);
  expect(ids(api.draft!.board)).toEqual(moved);
});

test("发现标志缺失禁写，未受理的意图必须原键显式重试，不能降级重交", async () => {
  let available: "durable" | "ordinary" | undefined;
  mode = () => available;
  await act(async () => root.render(<Probe />));
  await act(async () => api.start());
  await act(async () => api.update(reorder(original, moved)));
  const id = api.draft!.requestId;
  expect(api.canSave).toBe(false);
  expect(api.notice?.text).toContain("写入权限");
  await act(async () => {
    expect(await api.save()).toBe(false);
  });
  expect(fixture.call).not.toHaveBeenCalled();
  available = "durable";
  fixture.call.mockRejectedValueOnce(new Error("lost"));
  await act(async () => {
    await api.save();
  });
  engine.readOperation.mockRejectedValueOnce(new CapabilityError("NOT_FOUND", "无记录"));
  fixture.call.mockResolvedValueOnce(view(original));
  await act(async () => {
    await api.checkLatest();
  });
  expect(engine.readOperation).toHaveBeenCalledWith({ capability: "home.dashboard.update", intentKey: id });
  expect(api.retry).toBe(true);
  await act(async () => api.update(reorder(original, movedAgain)));
  expect(api.draft!.requestId).toBe(id);
  available = "ordinary";
  await act(async () => {
    expect(await api.save()).toBe(false);
  });
  expect(fixture.call).toHaveBeenCalledTimes(2);
  available = "durable";
  fixture.call.mockResolvedValueOnce(view({ ...api.draft!.board, revision: "new" }));
  await act(async () => {
    expect(await api.save()).toBe(true);
  });
  expect(fixture.call.mock.calls[0]?.[2]).toEqual({ write: true, idempotencyKey: id, intentKey: id });
  expect(fixture.call.mock.calls[2]).toEqual(fixture.call.mock.calls[0]);
});

test("原操作号与回执必须相符，已完成也只回填最新布局", async () => {
  mode = () => "durable";
  await act(async () => root.render(<Probe />));
  await act(async () => api.start());
  await act(async () => api.update(reorder(original, moved)));
  const key = api.draft!.requestId;
  fixture.call.mockRejectedValueOnce(
    new CapabilityError("VERSION_CONFLICT", "unknown", { outcome: "unknown", operationId: "original" }),
  );
  await act(async () => {
    await api.save();
  });
  const reply = {
    state: "completed",
    operationId: "original",
    capability: "home.dashboard.update",
    result: { ok: true, data: view({ ...api.draft!.board, revision: "saved" }) },
  };
  engine.readOperation.mockRejectedValueOnce(new CapabilityError("NOT_FOUND", "无记录"));
  for (const invalid of [
    undefined,
    { operationId: "other" },
    { capability: "tasks.update" },
    { state: "paused" },
    { state: "invalid-output" },
    { state: "unknown" },
    { result: { ok: true, data: { ...view(original), vaultId: "other" } } },
  ]) {
    if (invalid) engine.readOperation.mockResolvedValueOnce({ ...reply, ...invalid });
    await act(async () => {
      await api.checkLatest();
      expect(await api.save()).toBe(false);
    });
    expect(api.notice?.action).toBe("verify");
    expect(api.draft!.requestId).toBe(key);
    expect(fixture.call).toHaveBeenCalledTimes(1);
  }
  engine.readOperation.mockResolvedValueOnce(reply);
  const newer = view({ ...original, revision: "newer" });
  fixture.call.mockResolvedValueOnce(newer);
  await act(async () => {
    await api.checkLatest();
  });
  expect(api.draft).toBeUndefined();
  expect(fixture.setQueryData).toHaveBeenCalledWith(expect.anything(), newer);
  expect(fixture.call).toHaveBeenCalledTimes(2);
});

test.each([true, false])("布局恢复写入单独核实，不会重放备份或转成布局保存 %s", async (hasId) => {
  fixture.call.mockResolvedValueOnce({ confirmation: { vaultId: "vault-1" }, writable: true });
  await act(async () => {
    await api.previewRecovery({ action: "repair" });
  });
  fixture.call.mockRejectedValueOnce(
    new CapabilityError("INTERNAL", "lost", { outcome: "unknown", ...(hasId && { operationId: "restore" }) }),
  );
  await act(async () => {
    api.confirmRecovery();
  });
  expect(fixture.call.mock.calls[1]?.[0]).toBe("home.dashboard.recovery.commit");
  expect(fixture.call.mock.calls[1]?.[2]).toEqual({ write: true, idempotencyKey: expect.any(String) });
  expect(api.notice?.action).toBe("verify");
  await act(async () => {
    expect(await api.save()).toBe(false);
  });
  if (hasId)
    engine.readOperation.mockResolvedValueOnce({
      operationId: "restore",
      state: "completed",
      capability: "home.dashboard.recovery.commit",
      result: { ok: true, data: { view: view(original), preservedPath: null } },
    });
  fixture.call.mockResolvedValueOnce(view(original));
  await act(async () => {
    await api.checkLatest();
  });
  if (hasId) expect(engine.readOperation).toHaveBeenCalledWith({ operationId: "restore" });
  else expect(engine.readOperation).not.toHaveBeenCalled();
  expect(api.locked).toBe(false);
  expect(fixture.call.mock.calls.map(([name]) => name)).toEqual([
    "home.dashboard.recovery.preview",
    "home.dashboard.recovery.commit",
    "home.dashboard.get",
  ]);
});

test("保留的看板忽略隐藏时的零宽度，恢复测量，并结束已离开的干净编辑会话", async () => {
  const observers = new Map<Element, ResizeObserverCallback>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      private target: Element | undefined;
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(target: Element) {
        this.target = target;
        observers.set(target, this.callback);
      }
      disconnect() {
        if (this.target) observers.delete(this.target);
      }
    },
  );
  const initialWidth = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
  try {
    const registry = new ContributionRegistry();
    const panes = [
      { key: "home", node: <HomeModule ui={ui} registry={registry} /> },
      { key: "other", node: <p>其他模块</p> },
    ];
    const show = (activeKey: string) =>
      act(() => root.render(<CrossfadeSwitch activeKey={activeKey} panes={panes} mode="instant" />));
    await show("home");
    const dashboard = container.querySelector<HTMLElement>('[data-testid="home-dashboard"]')!;
    const grid = () => container.querySelector(".hu-dashboard-canvas");
    const customize = () => container.querySelector<HTMLButtonElement>('[data-testid="home-customize"]')!;
    const resize = (width: number) =>
      act(async () => {
        const notify = observers.get(dashboard)!;
        notify([{ contentRect: { width } } as ResizeObserverEntry], {} as ResizeObserver);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      });
    const originalGrid = grid()!;
    expect(originalGrid.hasAttribute("data-dashboard-narrow")).toBe(false);
    await show("other");
    await resize(0);
    await show("home");
    expect(grid()).toBe(originalGrid);
    expect(originalGrid.hasAttribute("data-dashboard-narrow")).toBe(false);
    await resize(560);
    expect(originalGrid.hasAttribute("data-dashboard-narrow")).toBe(true);

    expect(customize().disabled).toBe(true);
    await act(() => registry.setEnabledPlugins([]));
    expect(customize().disabled).toBe(false);
    await act(() => customize().click());
    const save = () => container.querySelector<HTMLButtonElement>('[data-testid="home-dashboard-save"]');
    expect(customize()).toBeNull();
    expect(save()?.disabled).toBe(true);
    await show("other");
    await show("home");
    expect(save()).toBeNull();
    expect(customize().disabled).toBe(false);
    expect(fixture.call).not.toHaveBeenCalled();
  } finally {
    initialWidth.mockRestore();
  }
});

test("B15 卡片设置按实例分区；修改标题与尺寸、复制及移除只进入同一个看板草稿", async () => {
  const { Dashboard } = await import("../src/home/Dashboard.js");
  const { tasksHomeWidget } = await import("../../../plugins/tasks/src/shared/home-widget.js");
  const { homeWidgetType, kernelHomeWidgets } = await import("@huhu/contracts");
  const { appendPlacement } = await import("../src/home/dashboard-layout.js");
  const { MotionProvider } = await import("@huhu/ui");
  const task = original.instances.find((item) => item.instanceId === "default-tasks")!;
  const duplicate = { ...task, instanceId: "same-name", title: "同名卡片", config: { filter: "today" } };
  const startBoard: DashboardBoard = {
    ...original,
    instances: [
      ...original.instances.map((item) =>
        item.instanceId === task.instanceId ? { ...item, title: duplicate.title } : item,
      ),
      duplicate,
    ],
    layout: [...original.layout, appendPlacement(original.layout, { instanceId: duplicate.instanceId, w: 3, h: 3 })],
  };
  fixture.view = view(startBoard);
  const definitions = new Map(
    [tasksHomeWidget, ...Object.values(kernelHomeWidgets)].map((def) => [homeWidgetType(def.owner, def.id), def]),
  );
  let allowed = true;
  let writable = true;
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
  const showModal = HTMLDialogElement.prototype.showModal;
  const closeModal = HTMLDialogElement.prototype.close;
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  let configure: ((config: typeof task.config) => void) | undefined;
  function Cards() {
    api = useDashboard(ui);
    return (
      <MotionProvider preference="reduced">
        <Dashboard
          state={api}
          definitions={definitions}
          definitionsReady
          allowed={(type) => allowed || type !== task.widgetType}
          unavailableReason={() => "暂不可用"}
          sourceName={(owner) => owner}
          renderWidget={() => <div>合成卡片内容</div>}
          configureWidget={(item, update, disabled) => {
            configure = update;
            return item.widgetType === task.widgetType && allowed ? (
              <label>
                任务范围
                <select
                  value={String(item.config["filter"] ?? "all")}
                  disabled={disabled}
                  onChange={(event) => update({ filter: event.target.value })}
                >
                  <option value="all">全部</option>
                  <option value="today">今天</option>
                </select>
              </label>
            ) : null;
          }}
        />
      </MotionProvider>
    );
  }
  const draw = () => act(async () => root.render(<Cards />));
  const button = (parent: ParentNode, name: string) =>
    [...parent.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent === name || b.getAttribute("aria-label") === name,
    )!;
  const opener = (id: string) =>
    container.querySelector<HTMLButtonElement>(`[data-instance-id="${id}"] [data-dashboard-settings-trigger]`)!;
  const dialog = () =>
    container.querySelector<HTMLDialogElement>('dialog[data-testid="home-dashboard-card-settings"]')!;
  const input = () => dialog().querySelector<HTMLInputElement>('input[aria-label="卡片标题"]')!;
  const rename = (value: string) =>
    act(async () => {
      const field = input();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const click = (element: HTMLButtonElement) => act(async () => element.click());
  const open = async (id: string) => {
    const trigger = opener(id);
    expect(trigger).toBeTruthy();
    trigger.focus();
    await click(trigger);
    expect(dialog().open).toBe(true);
    const title = input();
    expect(document.activeElement).toBe(title);
    await act(async () => vi.dynamicImportSettled());
    expect(document.activeElement).toBe(title);
  };
  try {
    await draw();
    const grid = container.querySelector(".hu-dashboard-canvas");
    expect(grid).not.toBeNull();
    expect(opener(task.instanceId)).toBeNull();
    await act(async () => api.start());
    await act(async () => vi.dynamicImportSettled());
    expect(container.querySelector(".hu-dashboard-canvas")).toBe(grid);
    const handle = container.querySelector("[data-dashboard-drag]")!;
    expect(handle.getAttribute("aria-describedby")).toBe(container.querySelector(".hu-dashboard-layout-help")?.id);
    await open(task.instanceId);
    const groups = [...dialog().querySelectorAll("fieldset")].map((el) => el.querySelector("legend")?.textContent);
    expect(groups).toEqual(["标题", "插件配置", "卡片尺寸", "常用操作", "移除实例"]);
    expect(button(dialog(), "移除卡片").closest("fieldset")?.querySelector("legend")?.textContent).toBe("移除实例");
    expect(button(dialog(), "完成").closest(".hu-modal-footer")).not.toBeNull();
    const initial = api.draft!.board.layout.find((p) => p.instanceId === task.instanceId)!;
    const oldConfigure = configure!;
    await rename("只改第一项");
    await act(async () => oldConfigure({ filter: "all" }));
    expect(api.draft!.board.instances.find((i) => i.instanceId === task.instanceId)?.title).toBe("只改第一项");

    const configuration = dialog().querySelector<HTMLSelectElement>("select")!;
    await act(async () => {
      configuration.value = "today";
      configuration.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await click(button(dialog(), "增大宽度"));
    const resized = api.draft!.board.layout.find((p) => p.instanceId === task.instanceId)!;
    expect(resized.w).toBe(initial.w + 1);
    expect(resized.h).toBe(initial.h);
    expect(api.draft!.board.instances.find((p) => p.instanceId === duplicate.instanceId)).toEqual(duplicate);
    await click(button(dialog(), "恢复推荐尺寸"));
    expect(api.draft!.board.layout.find((p) => p.instanceId === task.instanceId)).toMatchObject(
      tasksHomeWidget.defaultSize,
    );
    expect(api.draft!.board.instances.find((p) => p.instanceId === task.instanceId)).toMatchObject({
      title: "只改第一项",
      config: { filter: "today" },
    });
    const savedDialog = dialog();
    const afterClose = configure!;
    await click(button(savedDialog, "完成"));
    expect(savedDialog.open).toBe(false);
    expect(savedDialog.isConnected).toBe(false);
    expect(container.querySelector('dialog[data-testid="home-dashboard-card-settings"]')).toBeNull();
    expect(document.activeElement).toBe(opener(task.instanceId));
    expect(fixture.call).not.toHaveBeenCalled();
    await open(task.instanceId);
    expect(input().value).toBe("只改第一项");
    const beforeStale = api.draft;
    await act(async () => afterClose({ filter: "all" }));
    expect(api.draft).toBe(beforeStale);
    await click(button(dialog(), "复制卡片"));
    const copied = api.draft!.board.instances.find(
      (p) => !startBoard.instances.some((x) => x.instanceId === p.instanceId),
    )!;
    expect(copied).toMatchObject({ title: "只改第一项", config: { filter: "today" } });
    expect(copied.instanceId).not.toBe(task.instanceId);
    expect(copied.config).not.toBe(api.draft!.board.instances.find((p) => p.instanceId === task.instanceId)!.config);
    await open(copied.instanceId);
    await click(button(dialog(), "移除卡片"));
    expect(api.draft!.board.instances.find((p) => p.instanceId === copied.instanceId)).toBeUndefined();
    expect(api.draft!.board.instances.find((p) => p.instanceId === task.instanceId)).toBeTruthy();
    expect(document.activeElement?.matches("[data-dashboard-settings-trigger]")).toBe(true);
    await act(async () => api.cancel());
    expect(fixture.call).not.toHaveBeenCalled();
    await act(async () => api.start());
    expect(api.draft!.board).toEqual(startBoard);

    await open("default-metrics");
    expect(button(dialog(), "复制卡片")).toBeUndefined();
    await click(button(dialog(), "完成"));
    await open(task.instanceId);
    await rename("撤权前草稿");
    const revokedConfig = configure!;
    allowed = false;
    await draw();
    expect(button(dialog(), "复制卡片")).toBeUndefined();
    expect(dialog().querySelector("select")).toBeNull();
    const beforeRevoked = api.draft;
    await act(async () => revokedConfig({ filter: "today" }));
    expect(api.draft).toBe(beforeRevoked);
    allowed = true;
    writable = false;
    fixture.view = { ...view(startBoard), writable };
    await draw();
    expect(input().disabled).toBe(true);
    expect(button(dialog(), "增大宽度").disabled).toBe(true);
    expect(button(dialog(), "移除卡片").disabled).toBe(true);
    expect(button(dialog(), "完成").disabled).toBe(false);
    const readOnlyDialog = dialog();
    await click(button(readOnlyDialog, "完成"));
    expect(readOnlyDialog.open).toBe(false);
    expect(readOnlyDialog.isConnected).toBe(false);
    expect(container.querySelector('dialog[data-testid="home-dashboard-card-settings"]')).toBeNull();
    const save = () => container.querySelector<HTMLButtonElement>('[data-testid="home-dashboard-save"]')!;
    expect(save().disabled).toBe(true);
    expect(button(container, "取消编辑").disabled).toBe(false);
    expect(container.querySelector('[role="status"]')?.textContent).toContain("草稿仍在");
    await act(async () => {
      expect(await api.save()).toBe(false);
    });
    let closing!: Promise<boolean>;
    await act(async () => {
      closing = checkExitParticipants({
        reason: "window",
        signal: new AbortController().signal,
        waitForUser: (decision) => decision,
      });
    });
    const leave = container.querySelector<HTMLButtonElement>('[data-testid="home-dashboard-save-leave"]')!;
    expect(leave.disabled).toBe(true);
    expect(leave.closest("dialog")?.textContent).toContain("草稿仍在");
    expect(button(container, "放弃并离开").disabled).toBe(false);
    await click(button(container, "继续编辑"));
    expect(await closing).toBe(false);
    expect(api.draft).toBe(beforeRevoked);
    expect(fixture.call).not.toHaveBeenCalled();
    writable = true;
    fixture.view = { ...view(startBoard), writable };
    await draw();
    expect(save().disabled).toBe(false);
    await open(task.instanceId);
    expect(input().value).toBe("撤权前草稿");
    await rename("已保存的标题");
    await click(button(dialog(), "增大宽度"));
    await click(button(dialog(), "完成"));
    const saved = { ...api.draft!.board, revision: "B15" };
    fixture.call.mockResolvedValueOnce(view(saved));
    await act(async () => void (await api.save()));
    expect(fixture.call).toHaveBeenCalledTimes(1);
    expect(api.draft).toBeUndefined();
    fixture.view = view(saved);
    await draw();
    await act(async () => api.start());
    await open(task.instanceId);
    expect(input().value).toBe("已保存的标题");
    expect(api.draft!.board.layout.find((p) => p.instanceId === task.instanceId)?.w).toBe(initial.w + 1);
    expect(api.draft!.board.instances.find((p) => p.instanceId === duplicate.instanceId)).toEqual(duplicate);
    await click(button(dialog(), "完成"));
    for (const instanceId of api.draft!.board.instances.map((item) => item.instanceId)) {
      await open(instanceId);
      await click(button(dialog(), "移除卡片"));
    }
    expect(api.draft!.board.instances).toEqual([]);
    expect(api.draft!.board.layout).toEqual([]);
    expect(document.activeElement).toBe(container.querySelector("[data-testid=home-dashboard-add]"));
    await act(async () => api.cancel());
    expect(fixture.call).toHaveBeenCalledTimes(1);
  } finally {
    try {
      // A failed assertion may leave a live dialog. Unmount before restoring the jsdom prototype.
      await act(async () => root.render(null));
    } finally {
      width.mockRestore();
      HTMLDialogElement.prototype.showModal = showModal;
      HTMLDialogElement.prototype.close = closeModal;
    }
  }
});
