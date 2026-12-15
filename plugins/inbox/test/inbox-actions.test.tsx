// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, useSyncExternalStore, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "../../../packages/ui/test/fake-animate.js";

interface Row {
  path: string;
  id: string;
  title: string;
  body: string;
  source: string;
  status: "pending" | "processed" | "dismissed";
  result: { kind: string; id: string } | null;
  version: string;
  createdAt: string;
}

const store = vi.hoisted(() => ({
  version: 0,
  listeners: new Set<() => void>(),
  rows: [] as unknown[],
  readOnly: false,
  failNext: false,
  /** 删除回执已到，但 inbox.list 还没追上（慢刷新）。 */
  holdList: false,
  captures: [] as unknown[],
  writes: [] as { capability: string; id: string; expectedVersion: string | undefined }[],
  feedback: vi.fn<(message: string, kind?: string, options?: { duration: number; action: { label: string; onClick(event: MouseEvent): void } }) => void>(),
  refresh: vi.fn(),
  links: {} as Record<string, unknown>,
  navigate: vi.fn(),
  failId: "",
  revoked: "",
  conversions: [] as { id: string; target: string; fields: Record<string, unknown>; resume?: boolean }[],
  keepReceiptAhead: false,
  waitForWrite: undefined as ((id: string) => Promise<void>) | undefined,
  accepted: new Map<string, unknown>(),
  notify() {
    store.version++;
    for (const listener of store.listeners) listener();
  },
}));

vi.mock("@huhu/ui", async (load) => ({
  ...(await load<typeof import("@huhu/ui")>()),
  useWorkbenchFeedback: () => store.feedback,
}));
vi.mock("@huhu/editor/reading", () => ({
  CompactMarkdownReader: ({ value }: { value: string }) => <div data-testid="reader-body">{value}</div>,
}));
vi.mock("@huhu/editor/rich", () => ({ CompactMarkdownView: () => null, CompactMarkdownInput: () => null }));
vi.mock("@huhu/workbench", () => {
  const call = vi.fn(async (capability: string, input: { id?: string; expectedVersion?: string; title?: string; body?: string; source?: string }) => {
    if (capability === "inbox.dismiss" || capability === "inbox.restore" || capability === "inbox.undo") {
      const id = input.id!;
      store.writes.push({ capability, id, expectedVersion: input.expectedVersion });
      await store.waitForWrite?.(id);
      const previous = (store.accepted.get(id) as Row | undefined) ?? (store.rows as Row[]).find((row) => row.id === id)!;
      if (id === store.failId || previous.version !== input.expectedVersion) throw new Error("记录已变化");
      const status = capability === "inbox.dismiss" ? "dismissed" : capability === "inbox.restore" && previous.result ? "processed" : "pending";
      const changed = { ...previous, status, version: String(Number(previous.version) + 1), result: capability === "inbox.undo" ? null : previous.result };
      store.accepted.set(id, changed);
      if (!store.keepReceiptAhead) {
        store.rows = (store.rows as Row[]).map((row) => (row.id === id ? changed : row));
        store.notify();
      }
      return changed;
    }
    if (capability === "vault.list" || capability === "archives.types.list") return store.links[capability];
    if (capability === "inbox.convert") {
      const params = input as (typeof store.conversions)[number];
      store.conversions.push(params);
      await store.waitForWrite?.(params.id);
      if (store.failNext) {
        store.failNext = false;
        throw new Error("目标不可写");
      }
      const original = (store.rows as Row[]).find((entry) => entry.id === params.id)!;
      const change = { ...original, version: "2", status: "processed", pendingConversion: null, result: { kind: params.target, id: "target-id" } };
      store.rows = (store.rows as Row[]).map((entry) => (entry.id === params.id ? change : entry));
      store.notify();
      return change;
    }
    if (capability !== "inbox.capture") return;
    store.captures.push(input);
    if (store.failNext) {
      store.failNext = false;
      throw new Error("写入失败，请重试");
    }
    const created: Row = {
      path: `.huhu/inbox/captures/new-${store.captures.length}.md`,
      id: `new-${store.captures.length}`,
      title: input.title ?? input.body?.trim().split("\n")[0] ?? "",
      body: input.body ?? "",
      source: input.source ?? "quick",
      status: "pending",
      result: null,
      version: "1",
      createdAt: "2026-12-02T08:00:00.000Z",
    };
    store.rows = [...store.rows, created];
    store.notify();
    return created;
  });
  const engine = { vaultId: "vault", call };
  const subscribe = (listener: () => void) => {
    store.listeners.add(listener);
    return () => store.listeners.delete(listener);
  };
  return {
    // The real dialog is covered in the workbench package; this double speaks its public contract.
    WidgetReadStatus: () => null,
    SystemDeleteDialog: ({ entries, onClose, onRemoved }: { entries: { path: string; input: { id: string } }[]; onClose(): void; onRemoved?(result: unknown): void }) => (
      <div data-testid="delete-double">
        {entries.map((entry) => (
          <span key={entry.path} data-testid="delete-path">
            {entry.path}
          </span>
        ))}
        <button type="button" data-testid="delete-cancel" onClick={onClose} />
        <button
          type="button"
          data-testid="delete-confirm"
          onClick={() => {
            if (!store.holdList) {
              store.rows = (store.rows as Row[]).filter((row) => !entries.some((entry) => entry.input.id === row.id));
              store.notify();
            }
            for (const entry of entries.toReversed()) onRemoved?.({ status: "removed", path: entry.path });
            onClose();
          }}
        />
      </div>
    ),
    requestOpenMailDelivery: vi.fn(),
    requestOpenPath: vi.fn(),
    requestOpenTask: vi.fn(),
    useQuickActions: () => [],
    useDiscoveredCapabilities: () => ({
      data: ["inbox.list", "inbox.capture", "inbox.update", "inbox.convert", "inbox.dismiss", "inbox.restore", "inbox.undo", "inbox.delete", "tasks.create", "notes.create", "archives.create", "archives.types.list", "vault.list"]
        .filter((name) => name !== store.revoked)
        .map((name) => ({ name })),
    }),
    useEngine: () => engine,
    useQueryClient: () => ({
      invalidateQueries: (options: unknown) => {
        store.refresh(options);
        store.notify();
        return Promise.resolve();
      },
    }),
    useReferenceIndex: () => ({ pages: [], search: () => [] }),
    useTaskAutomationViews: () => undefined,
    useCapability: (capability: string) => {
      useSyncExternalStore(subscribe, () => store.version);
      const fixed: Record<string, unknown> = { "vault.info": { readOnly: store.readOnly }, "archives.types.list": [], "tasks.attention": [], "mail.outbox.list": { operations: [] } };
      return { data: capability === "inbox.list" ? store.rows : (store.links[capability] ?? fixed[capability]), isPending: false, error: null, refetch: vi.fn() };
    },
  };
});

const { requestOpenPath, requestOpenTask } = await import("@huhu/workbench");
const { InboxModule } = await import("../src/ui/InboxModule.js");
const { InboxHomeWidget } = await import("../src/ui/HomeWidget.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let animations: FakeAnimation[] = [];
const observers = new Set<(entries: { contentRect: { width: number } }[]) => void>();

const row = (id: string, title: string, source = "quick", status: Row["status"] = "pending"): Row => ({
  path: `.huhu/inbox/captures/${id}.md`,
  id,
  title,
  body: `${title}的正文`,
  source,
  status,
  result: null,
  version: "1",
  createdAt: "2026-12-01T08:00:00.000Z",
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: (entries: { contentRect: { width: number } }[]) => void) {}
      observe() {
        observers.add(this.callback);
      }
      disconnect() {
        observers.delete(this.callback);
      }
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
    const width = this.classList.contains("hu-master-detail") ? 1000 : 0;
    return { width, height: 600, top: 0, left: 0, right: width, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, writable: true, value: vi.fn() });
  store.rows = [row("c1", "第一条", "quick"), row("c2", "第二条", "homecli"), row("c3", "第三条", "quick"), row("p1", "已整理的想法", "quick", "processed")];
  store.readOnly = false;
  store.failNext = false;
  store.holdList = false;
  store.captures = [];
  store.writes = [];
  store.links = {};
  store.failId = "";
  store.revoked = "";
  store.conversions = [];
  store.keepReceiptAhead = false;
  store.waitForWrite = undefined;
  store.accepted.clear();
  store.feedback.mockClear();
  store.refresh.mockClear();
  store.navigate.mockClear();
  vi.mocked(requestOpenPath).mockClear();
  vi.mocked(requestOpenTask).mockClear();
  observers.clear();
  animations = [];
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  removeFakeAnimate();
  delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const mount = (preference: "full" | "reduced" = "reduced") =>
  act(() =>
    root.render(
      <MotionProvider preference={preference}>
        <InboxModule onNavigate={store.navigate} />
      </MotionProvider>,
    ),
  );
const rows = () => Array.from(host.querySelectorAll<HTMLElement>('[role="tabpanel"]:not([inert]) [data-record-id]'));
const titles = () => rows().map((element) => element.querySelector("strong")?.textContent);
const tab = (value: string) => host.querySelector<HTMLButtonElement>(`[role="tab"][data-value="${value}"]`)!;
const tabCount = (value: string) => tab(value).querySelector(".hu-swipe-count")?.textContent;
const byLabel = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const byText = (text: string) => Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent?.trim() === text)!;
const click = (element: Element) => act(() => (element as HTMLElement).click());
const clickAsync = (element: Element) => act(async () => (element as HTMLElement).click());
const quick = () => host.querySelector<HTMLDialogElement>('[data-testid="quick-capture-dialog"]');
const titleInput = () => quick()!.querySelector<HTMLInputElement>('input[name="title"]')!;
const sourceSelect = (dialog: Element) => dialog.querySelector<HTMLSelectElement>('select[name="source"]')!;
const typeInto = (input: HTMLInputElement | HTMLSelectElement, value: string) =>
  act(() => {
    const proto = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
const cancelEvent = (dialog: Element) => act(() => void dialog.dispatchEvent(new Event("cancel", { cancelable: true })));
const outsidePress = (dialog: Element) => act(() => void dialog.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: -5, clientY: -5 })));

test("new opens as a centred dialog with the first field focused; an empty capture is called out and focused, nothing is written", async () => {
  await mount();
  click(byText("展开完整编辑"));
  expect(quick()?.hasAttribute("open")).toBe(true);
  expect(quick()?.classList.contains("hu-modal-compact")).toBe(true);
  expect(quick()?.querySelector(".hu-modal-head p")).toBeNull();
  expect(document.activeElement).toBe(titleInput());
  expect(titleInput().labels?.item(0)?.textContent).toBe("标题");
  expect(sourceSelect(quick()!)).toBeNull();
  await clickAsync(byText("收进收件箱"));
  expect(quick()?.textContent).toContain("请输入标题或内容");
  expect(document.activeElement).toBe(titleInput());
  expect(store.captures).toHaveLength(0);
});

test("closing, Esc and a press on the backdrop only fold the dialog; the draft comes back on reopening", async () => {
  await mount();
  for (const close of [() => click(byText("关闭（保留草稿）")), () => cancelEvent(quick()!), () => outsidePress(quick()!)]) {
    click(byText("展开完整编辑"));
    typeInto(titleInput(), "半截想法");
    close();
    expect(quick()).toBeNull();
    expect(store.captures).toHaveLength(0);
    click(byText("展开完整编辑"));
    expect(titleInput().value).toBe("半截想法");
    close();
  }
});

test("a failed write keeps the draft and the message; the retry adds exactly one record, updates the count and clears the draft", async () => {
  await mount();
  click(byText("展开完整编辑"));
  typeInto(titleInput(), "要保存的想法");
  store.failNext = true;
  await clickAsync(byText("收进收件箱"));
  expect(quick()?.textContent).toContain("写入失败，请重试");
  expect(titleInput().value).toBe("要保存的想法");
  expect(tabCount("pending")).toBe("3");

  await clickAsync(byText("收进收件箱"));
  expect(store.captures).toHaveLength(2);
  expect(quick()).toBeNull();
  expect(tabCount("pending")).toBe("4");
  expect(titles().filter((title) => title === "要保存的想法")).toHaveLength(1);
  click(byText("展开完整编辑"));
  expect(titleInput().value).toBe("");
});

test("a read-only vault disables every write entry", async () => {
  store.readOnly = true;
  await mount();
  expect(byText("展开完整编辑").disabled).toBe(true);
  expect(host.querySelector<HTMLButtonElement>(".hu-swipe-row-delete")!.disabled).toBe(true);
  expect(host.querySelector<HTMLInputElement>('input[aria-label="快速捕获想法"]')!.disabled).toBe(true);
});

test("the filter applies only on 应用筛选; cancel and Esc drop the pending change", async () => {
  await mount();
  const filter = () => host.querySelector<HTMLDialogElement>('[data-testid="inbox-filter-dialog"]');
  const source = () => sourceSelect(filter()!);
  click(byLabel("筛选"));
  expect(filter()?.hasAttribute("open")).toBe(true);
  expect(filter()?.classList.contains("hu-modal-compact")).toBe(true);
  expect(filter()?.querySelector(".hu-modal-head p")).toBeNull();
  expect(source().labels?.item(0)?.textContent).toBe("来源");
  expect(document.activeElement).toBe(source());
  typeInto(source(), "homecli");
  click(byText("取消"));
  expect(filter()).toBeNull();
  expect(titles()).toHaveLength(3);

  click(byLabel("筛选"));
  expect(source().value).toBe("");
  typeInto(source(), "homecli");
  cancelEvent(filter()!);
  expect(titles()).toHaveLength(3);

  click(byLabel("筛选"));
  typeInto(source(), "homecli");
  click(byText("应用筛选"));
  expect(filter()).toBeNull();
  expect(titles()).toEqual(["第二条"]);
  expect(tabCount("pending")).toBe("1");
  expect(tabCount("processed")).toBe("0");
  expect(host.querySelector('button[aria-label^="清除来源筛选："]')?.textContent).toBe("来源：Agent 终端");

  click(byLabel("筛选"));
  expect(source().value).toBe("homecli");
  click(byText("取消"));
  click(host.querySelector('button[aria-label^="清除来源筛选："]')!);
  expect(titles()).toHaveLength(3);
});

test("a filter without matches shows the empty state and keeps the filter entry", async () => {
  store.rows = [row("c1", "只有快速捕获", "quick"), row("c2", "另一个来源", "import")];
  await mount();
  click(byLabel("筛选"));
  typeInto(host.querySelector<HTMLSelectElement>('[data-testid="inbox-filter-dialog"] select')!, "import");
  click(byText("应用筛选"));
  click(tab("processed"));
  expect(rows()).toHaveLength(0);
  expect(host.textContent).toContain("这个来源下没有匹配的记录");
  expect(byLabel("筛选")).toBeTruthy();
  click(byText("清除筛选"));
  expect(host.querySelector('button[aria-label^="清除来源筛选："]')?.closest("[inert]")).not.toBeNull();
});

test("批量选择与预览独立，勾选另一行不切换当前记录", async () => {
  await mount();
  const current = () => host.querySelector('[data-testid="capture-item"][aria-current="true"]');
  const preview = current();
  expect(preview?.textContent).toContain("第三条");
  const checkbox = host.querySelector<HTMLInputElement>('input[aria-label="选择收集记录 第二条"]')!;
  click(checkbox);
  expect(checkbox.checked).toBe(true);
  expect(current()).toBe(preview);
});

test("every row offers the same delete through its … button, named after the record", async () => {
  await mount();
  const first = rows()[0]!;
  const swipeRow = first.closest(".hu-swipe-row")!;
  const record = first.querySelector('[data-testid="capture-item"]')!;
  expect(record.getAttribute("aria-current")).toBe("true");
  expect(byLabel("第三条的操作")).toBeTruthy();
  expect(byLabel("删除 第三条")).toBeTruthy();
  click(byLabel("第三条的操作"));
  expect(document.activeElement).toBe(byLabel("删除 第三条"));
  expect(swipeRow.hasAttribute("data-open")).toBe(true);
  expect(record.getAttribute("aria-current")).toBe("true");
  click(byLabel("删除 第三条"));
  expect(host.querySelector("[data-testid=delete-path]")?.textContent).toBe(".huhu/inbox/captures/c3.md");
});

test("cancelling the confirmation keeps the row untouched", async () => {
  await mount();
  click(byLabel("删除 第三条"));
  click(host.querySelector("[data-testid=delete-cancel]")!);
  expect(host.querySelector("[data-testid=delete-double]")).toBeNull();
  expect(titles()).toEqual(["第三条", "第二条", "第一条"]);
  expect(tabCount("pending")).toBe("3");
  expect(host.querySelector(".hu-swipe-row[data-collapsing]")).toBeNull();
});

test("a removed receipt updates the count and the detail at once and collapses only that row, which unmounts after the collapse", async () => {
  animations = installFakeAnimate();
  await mount("full");
  const detailTitle = () => host.querySelector('[data-layer="active"] h2.inbox-knowledge-inbox-detail-title')?.textContent;
  expect(detailTitle()).toBe("第三条");
  click(byLabel("删除 第三条"));
  await clickAsync(host.querySelector("[data-testid=delete-confirm]")!);

  expect(tabCount("pending")).toBe("2");
  expect(host.querySelectorAll(".hu-swipe-row[data-collapsing]")).toHaveLength(1);
  expect(host.querySelector(".hu-swipe-row[data-collapsing] strong")?.textContent).toBe("第三条");
  expect(detailTitle()).not.toBe("第三条");
  const collapse = animations.find((animation) => animation.frames.some((frame) => frame.scale === "1 0"));
  expect(collapse).toBeTruthy();

  await act(async () => collapse!.finish());
  expect(host.querySelector(".hu-swipe-row[data-collapsing]")).toBeNull();
  expect(titles()).toEqual(["第二条", "第一条"]);
});

test("under reduced motion the removed row is gone immediately and focus lands on a neighbour, not the body", async () => {
  await mount("reduced");
  click(byLabel("删除 第二条"));
  await clickAsync(host.querySelector("[data-testid=delete-confirm]")!);
  await act(async () => undefined);
  expect(titles()).toEqual(["第三条", "第一条"]);
  expect(document.activeElement).not.toBe(document.body);
});

test("a slow list refresh does not bring the removed row, the count or the selection back after the collapse", async () => {
  animations = installFakeAnimate();
  store.holdList = true;
  await mount("full");
  const detailTitle = () => host.querySelector('[data-layer="active"] h2.inbox-knowledge-inbox-detail-title')?.textContent;
  expect(detailTitle()).toBe("第三条");
  click(byLabel("删除 第三条"));
  await clickAsync(host.querySelector("[data-testid=delete-confirm]")!);
  expect(tabCount("pending")).toBe("2");

  const collapse = animations.find((animation) => animation.frames.some((frame) => frame.scale === "1 0"));
  await act(async () => collapse!.finish());
  // The collapse is over but inbox.list still returns the old row.
  expect(host.querySelector(".hu-swipe-row[data-collapsing]")).toBeNull();
  expect(titles()).toEqual(["第二条", "第一条"]);
  expect(tabCount("pending")).toBe("2");
  expect(detailTitle()).not.toBe("第三条");
  expect(host.querySelector("[data-record-id=c3]")).toBeNull();

  // The cache catches up: nothing flickers.
  store.rows = (store.rows as Row[]).filter((entry) => entry.id !== "c3");
  await act(async () => store.notify());
  expect(titles()).toEqual(["第二条", "第一条"]);
  expect(tabCount("pending")).toBe("2");
});

test("a read-only vault also blocks the detail delete and the empty-list capture, so no request can start", async () => {
  store.readOnly = true;
  await mount();
  expect(host.querySelector<HTMLButtonElement>('button[aria-label="删除收集记录"]')!.disabled).toBe(true);
  click(host.querySelector('button[aria-label="删除收集记录"]')!);
  expect(host.querySelector("[data-testid=delete-double]")).toBeNull();

  store.rows = [];
  await act(async () => store.notify());
  expect(host.querySelector('[role="tabpanel"]:not([inert])')?.textContent).toContain("收件箱已清空");
  expect(byText("捕获新想法")).toBeUndefined();
  const newCapture = byText("展开完整编辑");
  const quickCapture = host.querySelector<HTMLInputElement>('input[aria-label="快速捕获想法"]')!;
  const submit = quickCapture.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  expect(newCapture.disabled).toBe(true);
  expect(quickCapture.disabled).toBe(true);
  expect(submit.disabled).toBe(true);
  click(newCapture);
  click(submit);
  expect(quick()).toBeNull();
  expect(store.captures).toHaveLength(0);
});

test("after Esc cancels the new-capture dialog, an Enter during the exit cannot save", async () => {
  animations = installFakeAnimate();
  await mount("full");
  click(byText("展开完整编辑"));
  typeInto(titleInput(), "不该被保存");
  cancelEvent(quick()!);
  expect(quick()?.hasAttribute("inert")).toBe(true);
  click(byText("收进收件箱"));
  expect(store.captures).toHaveLength(0);
});

test("body-only full capture derives its title through the same write as the inline entry", async () => {
  await mount();
  typeInto(host.querySelector<HTMLInputElement>('input[aria-label="快速捕获想法"]')!, "正文首行");
  click(byText("展开完整编辑"));
  expect(titleInput().value).toBe("");
  await clickAsync(byText("收进收件箱"));
  expect(store.captures).toEqual([{ body: "正文首行" }]);
  expect(titles()).toContain("正文首行");
  expect(host.querySelector<HTMLInputElement>('input[aria-label="快速捕获想法"]')?.value).toBe("");
});

test("archive and undo project accepted versions before the list catches up", async () => {
  store.keepReceiptAhead = true;
  await mount();
  await clickAsync(byText("归档记录"));
  expect(titles()).toEqual(["第二条", "第一条"]);
  expect(tabCount("pending")).toBe("2");
  expect(tabCount("dismissed")).toBe("1");
  expect(store.writes).toEqual([{ capability: "inbox.dismiss", id: "c3", expectedVersion: "1" }]);
  expect(store.refresh.mock.calls).toEqual([[{ queryKey: ["vault", "inbox.list"] }]]);
  const undo = store.feedback.mock.calls.find(([message]) => message === "记录已归档")?.[2];
  expect(undo?.duration).toBe(5000);
  expect(undo?.action.label).toBe("撤销");
  await act(async () => undo!.action.onClick(new MouseEvent("click", { cancelable: true })));
  expect(store.writes.at(-1)).toEqual({ capability: "inbox.restore", id: "c3", expectedVersion: "2" });
  expect(titles()).toEqual(["第三条", "第二条", "第一条"]);
  expect(tabCount("pending")).toBe("3");
  expect(tabCount("dismissed")).toBe("0");
});

test("batch archive ignores a repeated submit, invalidates once and undoes only successful writes", async () => {
  await mount();
  store.failId = "c2";
  const select = (name: string) => click(host.querySelector(`input[aria-label="选择收集记录 ${name}"]`)!);
  select("第三条");
  select("第二条");
  const archive = byText("归档");
  await act(async () => {
    archive.click();
    archive.click();
  });
  expect(store.writes.map(({ id }) => id)).toEqual(["c3", "c2"]);
  expect(store.refresh).toHaveBeenCalledTimes(1);
  expect(titles()).toEqual(["第二条", "第一条"]);
  expect(host.textContent).toContain("1 条记录未能归档");
  const undo = store.feedback.mock.calls.find(([message]) => message === "记录已归档")?.[2];
  await act(async () => undo!.action.onClick(new MouseEvent("click", { cancelable: true })));
  expect(store.writes.at(-1)?.id).toBe("c3");
  expect(store.writes.filter(({ capability }) => capability === "inbox.restore")).toHaveLength(1);
});

test.each([
  ["task", "任务", "tasks.read", { title: "真实任务名称" }, "真实任务名称", "tasks", null],
  ["note", "笔记", "notes.list", [{ id: "raw-id", path: "资料/真实笔记.md", title: "真实笔记名称" }], "真实笔记名称", "notes", "资料/真实笔记.md"],
  ["archive", "档案", "archives.read", { name: "真实档案名称", path: ".huhu/notes/archives/类型/真实档案名称/", version: "v1" }, "真实档案名称", "notes", ".huhu/notes/archives/类型/真实档案名称/index.md"],
  ["archive", "档案", "archives.read", { name: "仅有目录", path: ".huhu/notes/archives/类型/仅有目录/", version: null }, "仅有目录", "notes", ".huhu/notes/archives/类型/仅有目录/"],
] as const)("shows the actual %s title and opens its destination; undo clears the link directly", async (kind, label, capability, data, title, module, path) => {
  store.links[capability] = data;
  store.rows = [{ ...row("c1", "原始收件条目", "homecli", "processed"), result: { kind, id: "raw-id" } }];
  await mount();
  click(tab("processed"));
  expect(host.textContent).toContain(title);
  expect(host.textContent).not.toContain("raw-id");
  expect(host.textContent).toContain("Agent 终端");
  click(byText(`打开原${label}`));
  expect(store.navigate).toHaveBeenCalledWith(module);
  if (path) expect(requestOpenPath).toHaveBeenCalledWith(path, true);
  else expect(requestOpenTask).toHaveBeenCalledWith("raw-id");

  await clickAsync(byText("撤销处理"));
  expect(host.querySelector("dialog[open]")).toBeNull();
  expect(store.writes).toEqual([{ capability: "inbox.undo", id: "c1", expectedVersion: "1" }]);
  expect(tabCount("pending")).toBe("1");
  expect(tabCount("processed")).toBe("0");
  expect(byText(`打开原${label}`)).toBeUndefined();
});

test("changing the search keeps the processed detail and undo on a matching record", async () => {
  const makeProcessed = (id: string, title: string): Row => ({ ...row(id, title, "quick", "processed"), result: { kind: "task", id: "task-" + id } });
  store.rows = [makeProcessed("follow", "需要跟进"), makeProcessed("archive", "需要归档")];
  await mount();
  click(tab("processed"));
  const activeId = () => host.querySelector<HTMLElement>('[data-layer="active"] article[data-detail-capture-id]')?.dataset.detailCaptureId;
  const search = host.querySelector<HTMLInputElement>('input[aria-label="搜索收集内容…"]')!;
  expect(activeId()).toBe("archive");
  typeInto(search, "需要");
  expect(activeId()).toBe("archive");
  typeInto(search, "需要跟进");
  expect(activeId()).toBe("follow");
  await clickAsync(byText("撤销处理"));
  expect(store.writes).toEqual([{ capability: "inbox.undo", id: "follow", expectedVersion: "1" }]);
  expect((store.rows as Row[]).find((item) => item.id === "archive")?.status).toBe("processed");
});

test("batch keeps rows together through an early Engine refresh and collapses them only once the group settles", async () => {
  let release = () => {};
  const second = new Promise<void>((resolve) => {
    release = resolve;
  });
  store.waitForWrite = (id) => (id === "c2" ? second : Promise.resolve());
  await mount();
  click(host.querySelector('input[aria-label="选择收集记录 第三条"]')!);
  click(host.querySelector('input[aria-label="选择收集记录 第二条"]')!);
  await clickAsync(byText("归档"));
  expect(store.accepted.has("c3")).toBe(true);
  expect(store.accepted.has("c2")).toBe(false);
  expect(titles()).toEqual(["第三条", "第二条", "第一条"]);
  expect(tabCount("pending")).toBe("3");
  expect(byText("归档").getAttribute("aria-busy")).toBe("true");
  await act(async () => release());
  expect(titles()).toEqual(["第一条"]);
  expect(tabCount("pending")).toBe("1");
  expect(tabCount("dismissed")).toBe("2");
  expect(store.refresh).toHaveBeenCalledTimes(1);
});

test("the Home widget uses the same readable source name", async () => {
  store.rows = [row("c2", "终端捕获", "homecli")];
  await act(() => root.render(<InboxHomeWidget onNavigate={store.navigate} config={{}} />));
  expect(host.querySelector(".shell-inbox-preview small")?.textContent).toBe("Agent 终端");
  click(byLabel("打开收件 终端捕获"));
  expect(store.navigate).toHaveBeenCalledWith("inbox");
});

test("U06 筛选后全选锁定可处理 ID，刷新后保留交集，批删回执按路径关联", async () => {
  store.rows = [row("a", "校样甲"), row("b", "校样乙"), row("c", "未选"), { ...row("d", "校样待核实"), pendingConversion: "task" }];
  await mount();
  const search = host.querySelector<HTMLInputElement>('input[aria-label="搜索收集内容…"]')!;
  typeInto(search, "校样");
  click(host.querySelector('input[aria-label="选择收集记录 校样甲"]')!);
  click(byText("全选"));
  expect(host.textContent).toContain("已选 2 条");
  store.rows = [row("a", "校样甲"), row("b", "移出筛选"), row("c", "未选"), row("e", "校样丙")];
  await act(async () => store.notify());
  expect(host.textContent).toContain("已选 1 条");
  click(byText("全选"));
  click([...host.querySelectorAll('[aria-label="所选记录"] button')].find((button) => button.textContent === "删除")!);
  const paths = () => [...host.querySelectorAll('[data-testid="delete-path"]')].map((node) => node.textContent);
  expect(paths()).toEqual([".huhu/inbox/captures/e.md", ".huhu/inbox/captures/a.md"]);
  await clickAsync(host.querySelector('[data-testid="delete-confirm"]')!);
  typeInto(search, "");
  expect(titles()).toEqual(["未选", "移出筛选"]);
  expect(host.querySelectorAll("input:checked")).toHaveLength(0);
});

test("U06 批量还原按关联目标回到两个队列，失败只保留原 ID", async () => {
  store.rows = [row("a", "甲", "quick", "dismissed"), { ...row("b", "乙", "quick", "dismissed"), result: { kind: "note", id: "note-b" } }, row("c", "丙", "quick", "dismissed")];
  store.failId = "c";
  await mount();
  click(tab("dismissed"));
  click(host.querySelector('input[aria-label="选择收集记录 甲"]')!);
  click(byText("全选"));
  await clickAsync(byText("还原"));
  expect(tabCount("pending")).toBe("1");
  expect(tabCount("processed")).toBe("1");
  expect(titles()).toEqual(["丙"]);
  expect(host.querySelector("input:checked")?.getAttribute("aria-label")).toBe("选择收集记录 丙");
  expect(host.textContent).toContain("1 条记录未能恢复");
});

test("U06 转档案保留分类型草稿，字段无效、重名和撤权都不写来源，失败可重试", async () => {
  const path = ".huhu/notes/archives/通讯录/";
  store.links["archives.types.list"] = [
    { path: ".huhu/notes/archives/项目/", name: "项目", fields: [] },
    {
      path,
      name: "通讯录",
      templateVersion: "v1",
      fields: [
        { name: "人数", type: "number" },
        { name: "电话", type: "text" },
      ],
    },
  ];
  store.links["vault.list"] = { entries: [{ name: "第三条" }] };
  await mount();
  click(byText("转为档案"));
  const form = host.querySelector('[data-testid="convert-dialog"]')!;
  const types = form.querySelector<HTMLSelectElement>('select[aria-label="档案类型"]')!;
  const field = (label: string) => form.querySelector<HTMLInputElement>('input[aria-label="' + label + '"]')!;
  const save = byText("创建档案并完成处理");
  expect(form.querySelector('[data-testid="inbox-convert-source"]')?.textContent).toContain("第三条");
  typeInto(types, path);
  typeInto(field("人数"), "无效");
  await clickAsync(save);
  expect(form.textContent).toContain("需要数字");
  typeInto(field("人数"), "12");
  typeInto(field("电话"), "0123");
  typeInto(types, ".huhu/notes/archives/项目/");
  expect(field("电话")).toBeNull();
  typeInto(types, path);
  expect(field("电话").value).toBe("0123");
  await clickAsync(save);
  expect(form.textContent).toContain("同名");
  store.revoked = "archives.create";
  await act(async () => store.notify());
  expect(save.disabled).toBe(true);
  expect(store.conversions).toHaveLength(0);
  store.revoked = "";
  store.failNext = true;
  await act(async () => store.notify());
  typeInto(field("档案名称"), "张三");
  await clickAsync(save);
  expect(form.textContent).toContain("目标不可写");
  expect(field("电话").value).toBe("0123");
  expect(tabCount("pending")).toBe("3");
  await clickAsync(save);
  expect(store.conversions).toHaveLength(2);
  expect(store.conversions[1]).toMatchObject({
    id: "c3",
    target: "archive",
    fields: {
      type: path,
      name: "张三",
      fields: { 电话: "0123", 人数: 12 },
      expected: {
        path: path + "张三/",
        templateVersion: "v1",
        fields: [
          { name: "人数", type: "number" },
          { name: "电话", type: "text" },
        ],
      },
    },
  });
  expect(tabCount("pending")).toBe("2");
});

test("U06 待核实条目只恢复原转换，不能编辑、删除或重新创建", async () => {
  store.rows = [{ ...row("a", "待核实"), pendingConversion: "task" }];
  await mount();
  expect(byLabel("编辑收集条目").disabled).toBe(true);
  expect(byLabel("删除收集记录").disabled).toBe(true);
  click(byText("核实原转换"));
  const dialog = host.querySelector('[data-testid="convert-dialog"]')!;
  const resume = [...dialog.querySelectorAll("button")].find((button) => button.textContent === "核实原转换")!;
  await act(async () => {
    resume.click();
    resume.click();
  });
  expect(store.conversions).toEqual([{ id: "a", expectedVersion: "1", target: "task", fields: {}, resume: true }]);
});
