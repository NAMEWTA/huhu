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
  notify() {
    store.version++;
    for (const listener of store.listeners) listener();
  },
}));

vi.mock("@huhu/editor/reading", () => ({
  CompactMarkdownReader: ({ value }: { value: string }) => <div data-testid="reader-body">{value}</div>,
}));
vi.mock("@huhu/editor/rich", () => ({ CompactMarkdownView: () => null, CompactMarkdownInput: () => null }));
vi.mock("@huhu/workbench", () => {
  const call = vi.fn(async (capability: string, input: { title?: string; body?: string; source?: string }) => {
    if (capability !== "inbox.capture") return;
    store.captures.push(input);
    if (store.failNext) {
      store.failNext = false;
      throw new Error("写入失败，请重试");
    }
    const created: Row = {
      path: `Inbox/new-${store.captures.length}.md`,
      id: `new-${store.captures.length}`,
      title: input.title ?? "",
      body: input.body ?? "",
      source: input.source ?? "quick",
      status: "pending",
      result: null,
      version: "1",
      createdAt: "2026-12-02T08:00:00.000Z",
    };
    store.rows = [...store.rows, created];
    store.notify();
  });
  const engine = { vaultId: "vault", call };
  const subscribe = (listener: () => void) => {
    store.listeners.add(listener);
    return () => store.listeners.delete(listener);
  };
  return {
    // The real dialog is covered in the workbench package; this double speaks its public contract.
    SystemDeleteDialog: ({ entries, onClose, onRemoved }: { entries: { path: string; input: { id: string } }[]; onClose(): void; onRemoved?(result: unknown): void }) => (
      <div data-testid="delete-double">
        <span data-testid="delete-path">{entries[0]!.path}</span>
        <button type="button" data-testid="delete-cancel" onClick={onClose} />
        <button
          type="button"
          data-testid="delete-confirm"
          onClick={() => {
            if (!store.holdList) {
              store.rows = (store.rows as Row[]).filter((row) => row.id !== entries[0]!.input.id);
              store.notify();
            }
            onRemoved?.({ status: "removed", path: entries[0]!.path });
            onClose();
          }}
        />
      </div>
    ),
    requestOpenMailDelivery: vi.fn(),
    requestOpenPath: vi.fn(),
    requestOpenTask: vi.fn(),
    useDiscoveredCapabilities: () => ({ data: [] }),
    useEngine: () => engine,
    useQueryClient: () => ({ invalidateQueries: () => store.notify() }),
    useReferenceIndex: () => ({ pages: [], search: () => [] }),
    useTaskAutomationViews: () => undefined,
    useCapability: (capability: string) => {
      useSyncExternalStore(subscribe, () => store.version);
      const fixed: Record<string, unknown> = { "vault.info": { readOnly: store.readOnly }, "archives.types.list": [], "tasks.attention": [], "mail.outbox.list": { operations: [] } };
      return { data: capability === "inbox.list" ? store.rows : fixed[capability], isPending: false, error: null };
    },
  };
});

const { InboxModule } = await import("../src/ui/InboxModule.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let animations: FakeAnimation[] = [];
const observers = new Set<(entries: { contentRect: { width: number } }[]) => void>();

const row = (id: string, title: string, source = "quick", status: Row["status"] = "pending"): Row => ({
  path: `Inbox/${id}.md`,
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
        <InboxModule />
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

test("new opens as a centred dialog with the first field focused; an empty title is called out and focused, nothing is written", async () => {
  await mount();
  click(byLabel("新建收集条目"));
  expect(quick()?.hasAttribute("open")).toBe(true);
  expect(quick()?.classList.contains("hu-modal-compact")).toBe(true);
  expect(quick()?.querySelector(".hu-modal-head p")).toBeNull();
  expect(document.activeElement).toBe(titleInput());
  expect(titleInput().labels?.item(0)?.textContent).toBe("标题");
  click(byText("收进收件箱"));
  expect(quick()?.textContent).toContain("请输入标题");
  expect(document.activeElement).toBe(titleInput());
  expect(store.captures).toHaveLength(0);
});

test("closing, Esc and a press on the backdrop only fold the dialog; the draft comes back on reopening", async () => {
  await mount();
  for (const close of [() => click(byText("关闭（保留草稿）")), () => cancelEvent(quick()!), () => outsidePress(quick()!)]) {
    click(byLabel("新建收集条目"));
    typeInto(titleInput(), "半截想法");
    typeInto(sourceSelect(quick()!), "homecli");
    close();
    expect(quick()).toBeNull();
    expect(store.captures).toHaveLength(0);
    click(byLabel("新建收集条目"));
    expect(titleInput().value).toBe("半截想法");
    expect(sourceSelect(quick()!).value).toBe("homecli");
    close();
  }
});

test("a failed write keeps the draft and the message; the retry adds exactly one record, updates the count and clears the draft", async () => {
  await mount();
  click(byLabel("新建收集条目"));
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
  click(byLabel("新建收集条目"));
  expect(titleInput().value).toBe("");
});

test("a read-only vault disables every write entry", async () => {
  store.readOnly = true;
  await mount();
  expect(byLabel("新建收集条目").disabled).toBe(true);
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
  expect(host.querySelector(".inbox-knowledge-inbox-source-chip")?.textContent).toBe("来源：homecli");

  click(byLabel("筛选"));
  expect(source().value).toBe("homecli");
  click(byText("取消"));
  click(host.querySelector(".inbox-knowledge-inbox-source-chip")!);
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
  expect(host.querySelector(".inbox-knowledge-inbox-source-chip")).toBeNull();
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
  expect(host.querySelector("[data-testid=delete-path]")?.textContent).toBe("Inbox/c3.md");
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
  const detailTitle = () => host.querySelector("h2.inbox-knowledge-inbox-detail-title")?.textContent;
  expect(detailTitle()).toBe("第三条");
  click(byLabel("删除 第三条"));
  await clickAsync(host.querySelector("[data-testid=delete-confirm]")!);

  expect(tabCount("pending")).toBe("2");
  expect(host.querySelectorAll(".hu-swipe-row[data-collapsing]")).toHaveLength(1);
  expect(host.querySelector(".hu-swipe-row[data-collapsing] strong")?.textContent).toBe("第三条");
  expect(detailTitle()).not.toBe("第三条");
  const collapse = animations.find((animation) => animation.frames.some((frame) => frame["height"] === "0px"));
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
  const detailTitle = () => host.querySelector("h2.inbox-knowledge-inbox-detail-title")?.textContent;
  expect(detailTitle()).toBe("第三条");
  click(byLabel("删除 第三条"));
  await clickAsync(host.querySelector("[data-testid=delete-confirm]")!);
  expect(tabCount("pending")).toBe("2");

  const collapse = animations.find((animation) => animation.frames.some((frame) => frame["height"] === "0px"));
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
  const newCapture = byLabel("新建收集条目");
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
  click(byLabel("新建收集条目"));
  typeInto(titleInput(), "不该被保存");
  cancelEvent(quick()!);
  expect(quick()?.hasAttribute("inert")).toBe(true);
  click(byText("收进收件箱"));
  expect(store.captures).toHaveLength(0);
});
