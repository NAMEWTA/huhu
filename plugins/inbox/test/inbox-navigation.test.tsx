// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, useSyncExternalStore, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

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
  const call = vi.fn(async (capability: string, input: { id: string }) => {
    if (capability === "inbox.dismiss") {
      const row = (store.rows as Row[]).find((entry) => entry.id === input.id)!;
      const archived = { ...row, status: "dismissed", version: "2" };
      store.rows = (store.rows as Row[]).map((entry) => (entry.id === input.id ? archived : entry));
      return archived;
    }
  });
  const engine = { vaultId: "vault", call };
  const subscribe = (listener: () => void) => {
    store.listeners.add(listener);
    return () => store.listeners.delete(listener);
  };
  const empty: Record<string, unknown> = { "vault.info": { readOnly: false }, "archives.types.list": [], "tasks.attention": [], "mail.outbox.list": { operations: [] } };
  return {
    SystemDeleteDialog: () => null,
    requestOpenMailDelivery: vi.fn(),
    requestOpenPath: vi.fn(),
    requestOpenTask: vi.fn(),
    useQuickActions: () => [],
    useDiscoveredCapabilities: () => ({ data: ["inbox.capture", "inbox.dismiss", "inbox.delete", "inbox.update"].map((name) => ({ name })) }),
    useEngine: () => engine,
    useQueryClient: () => ({ invalidateQueries: () => store.notify() }),
    useReferenceIndex: () => ({ pages: [], search: () => [] }),
    useTaskAutomationViews: () => undefined,
    useCapability: (capability: string) => {
      useSyncExternalStore(subscribe, () => store.version);
      return { data: capability === "inbox.list" ? store.rows : empty[capability], isPending: false, error: null };
    },
  };
});

const { InboxModule } = await import("../src/ui/InboxModule.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let paneWidth = 1000;
const observers = new Set<(entries: { contentRect: { width: number } }[]) => void>();

const row = (id: string, title: string, status: Row["status"], body = `${title}的正文`): Row => ({
  path: `.huhu/inbox/captures/${id}.md`,
  id,
  title,
  body,
  source: "quick",
  status,
  result: status === "processed" ? { kind: "note", id: "n1" } : null,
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
      unobserve() {}
      disconnect() {
        observers.delete(this.callback);
      }
    },
  );
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const width = this.classList.contains("hu-master-detail") ? paneWidth : 0;
    return { width, height: 600, top: 0, left: 0, right: width, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
  store.rows = [row("c1", "第一条", "pending"), row("c2", "第二条", "pending"), row("c3", "第三条", "pending"), row("p1", "已整理的想法", "processed"), row("d1", "已归档的想法", "dismissed")];
  paneWidth = 1000;
  observers.clear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  delete document.documentElement.dataset.density;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function mount() {
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <InboxModule />
      </MotionProvider>,
    ),
  );
}
const resize = (width: number) => {
  paneWidth = width;
  act(() => {
    for (const callback of observers) callback([{ contentRect: { width } }]);
  });
};
const pane = () => host.querySelector<HTMLElement>(".hu-master-detail")!;
const rows = () => Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tabpanel"]:not([inert]) [data-testid="capture-item"]'));
const rowOf = (title: string) => rows().find((button) => button.textContent?.includes(title))!;
const heading = () => host.querySelector("h2.inbox-knowledge-inbox-detail-title")?.textContent;
const tab = (value: string) => host.querySelector<HTMLButtonElement>(`[role="tab"][data-value="${value}"]`)!;
const click = (element: Element) => act(() => (element as HTMLElement).click());
const back = () => host.querySelector<HTMLButtonElement>(".hu-master-detail-back");

test("wide: rows keep a stable identity and a click only swaps the detail", async () => {
  await mount();
  expect(pane().dataset.layout).toBe("split");
  expect(rows().map((button) => button.closest("[data-record-id]")?.getAttribute("data-record-id"))).toEqual(["c3", "c2", "c1"]);
  // 默认选中列表第一条，右侧直接有详情
  expect(heading()).toBe("第三条");
  const list = host.querySelector(".hu-resource-list")!;
  click(rowOf("第一条"));
  expect(heading()).toBe("第一条");
  expect(host.querySelector(".hu-resource-list")).toBe(list);
  expect(back()).toBeNull();
  expect(rowOf("第一条").closest(".inbox-knowledge-inbox-item")?.classList.contains("active")).toBe(true);
});

test("selecting a capture leaves the other row previews mounted and skips formatting them again", async () => {
  store.rows = Array.from({ length: 60 }, (_, index) => row(`capture-${index}`, `收集 ${index}`, "pending"));
  const formatDate = vi.spyOn(Date.prototype, "toLocaleDateString");
  await mount();
  const before = rows();
  expect(before).toHaveLength(60);
  formatDate.mockClear();

  click(rowOf("收集 42"));

  expect(heading()).toBe("收集 42");
  expect(rows()).toEqual(before);
  expect(formatDate.mock.calls.length).toBeLessThanOrEqual(2);
});

test("removing a preceding capture preserves the focused control at a render-block boundary", async () => {
  const records = Array.from({ length: 48 }, (_, i) => row(`c${i}`, `记录 ${i}`, "pending"));
  store.rows = records;
  await mount();
  const blocks = host.querySelectorAll(".inbox-capture-block");
  expect(blocks.length).toBeGreaterThan(1);
  const target = blocks[1]!.querySelector<HTMLButtonElement>('[data-testid="capture-item"]')!;
  target.focus();
  const original = rows();
  const removedId = original[0]!.closest<HTMLElement>("[data-record-id]")!.dataset.recordId;
  act(() => {
    store.rows = records.filter((entry) => entry.id !== removedId);
    store.notify();
  });

  expect(rows()).toHaveLength(original.length - 1);
  expect(document.activeElement).toBe(target);
  expect(target.closest(".inbox-capture-block")).toBe(blocks[1]);
});

test.each([
  ["compact", 82],
  ["default", 96],
  ["touch", 118],
] as const)("千条收集在 %s 行高下保留逻辑位置、勾选与归档后的原相邻项", async (density, height) => {
  paneWidth = 700;
  document.documentElement.dataset.density = density;
  store.rows = Array.from({ length: 1000 }, (_, index) => row(`capture-${index}`, `收集 ${index}`, "pending"));
  // jsdom supplies no boxes. Use explicit measurements here; the browser test
  // below the plugin exercises the actual CSS at each density.
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains("inbox-capture-block")) return this.childElementCount * height;
    if (this.hasAttribute("data-capture-row")) return height;
    return this.classList.contains("hu-resource-list") ? 600 : 0;
  });
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
    return [this.getBoundingClientRect()] as unknown as DOMRectList;
  });
  await mount();
  const list = host.querySelector<HTMLElement>(".hu-resource-list")!;
  const at = (position: number) => list.querySelector<HTMLElement>(`[role="listitem"][aria-posinset="${position}"]`);
  expect(tab("pending").textContent).toBe("待处理1000");
  expect(rows().length).toBeLessThan(100);
  expect(at(1000)?.getAttribute("aria-setsize")).toBe("1000");
  expect(at(999)).toBeNull();
  expect(at(501)).toBeNull();

  act(() => {
    list.scrollTop = 500 * height;
    list.dispatchEvent(new Event("scroll"));
  });
  const original = at(501)!;
  const next = at(502)!.querySelector<HTMLButtonElement>('[data-testid="capture-item"]')!;
  const check = original.querySelector<HTMLInputElement>("input")!;
  click(check);
  expect(check.checked).toBe(true);
  const trigger = original.querySelector<HTMLButtonElement>('[data-testid="capture-item"]')!;
  act(() => trigger.focus());
  click(trigger);
  expect(heading()).toBe("收集 499");
  const archive = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent?.includes("归档记录"))!;
  await act(async () => archive.click());
  click(back()!);
  expect(tab("pending").textContent).toBe("待处理999");
  expect(document.activeElement).toBe(next);
  expect(next.closest("[role=listitem]")?.getAttribute("aria-posinset")).toBe("501");
});

test("wide: selecting the same long record keeps the reading position, another record starts at the top", async () => {
  await mount();
  const main = host.querySelector<HTMLElement>(".inbox-knowledge-inbox-main")!;
  click(rowOf("第一条"));
  main.scrollTop = 320;
  click(rowOf("第一条"));
  expect(main.scrollTop).toBe(320);
  click(rowOf("第二条"));
  expect(main.scrollTop).toBe(0);
});

test("categories are a tablist whose counts match the lists and whose switch clears the selection", async () => {
  await mount();
  const tablist = host.querySelector('[role="tablist"]')!;
  expect(tablist.getAttribute("aria-label")).toBe("收集状态");
  expect(Array.from(host.querySelectorAll('[role="tab"]')).map((element) => element.textContent)).toEqual(["待处理3", "已整理1", "已归档1"]);
  expect(tab("pending").getAttribute("aria-selected")).toBe("true");

  click(tab("processed"));
  expect(tab("processed").getAttribute("aria-selected")).toBe("true");
  expect(rows().map((button) => button.textContent)).toEqual([expect.stringContaining("已整理的想法")]);
  expect(host.querySelector('[role="tabpanel"]')?.getAttribute("aria-labelledby")).toBe(tab("processed").id);
  expect(heading()).toBe("已整理的想法");
  expect(host.querySelector(".inbox-converted-result")).not.toBeNull();
});

test("an empty category shows its own empty state and a cleared detail", async () => {
  store.rows = [row("c1", "第一条", "pending")];
  await mount();
  click(tab("dismissed"));
  expect(rows()).toHaveLength(0);
  expect(host.textContent).toContain("暂无记录");
  expect(host.textContent).toContain("选择一条收集内容");
});

test("narrow: the list stays in front, a row pushes the detail and back restores the trigger row", async () => {
  paneWidth = 700;
  await mount();
  expect(pane().dataset.layout).toBe("stack");
  expect(pane().dataset.detail).toBe("closed");
  expect(heading()).toBeUndefined();

  rowOf("第二条").focus();
  click(rowOf("第二条"));
  expect(pane().dataset.detail).toBe("open");
  expect(heading()).toBe("第二条");
  expect(back()?.textContent).toBe("返回收件箱");
  expect(document.activeElement).toBe(host.querySelector("h2.inbox-knowledge-inbox-detail-title"));
  expect(host.querySelector(".hu-master-detail-master")?.hasAttribute("inert")).toBe(true);
  const quickCapture = host.querySelector('input[aria-label="快速捕获想法"]');
  expect(host.querySelector(".hu-master-detail-master")?.contains(quickCapture)).toBe(true);
  expect(host.querySelector(".hu-master-detail-detail .inbox-attention")).toBeNull();

  click(back()!);
  expect(pane().dataset.detail).toBe("closed");
  expect(document.activeElement).toBe(rowOf("第二条"));
  // 返回后选中仍在，筛选和分类也没变
  expect(rowOf("第二条").closest(".inbox-knowledge-inbox-item")?.classList.contains("active")).toBe(true);
  expect(tab("pending").getAttribute("aria-selected")).toBe("true");
});

test("narrow: Esc inside the detail goes back", async () => {
  paneWidth = 700;
  await mount();
  click(rowOf("第一条"));
  expect(pane().dataset.detail).toBe("open");
  const title = host.querySelector("h2.inbox-knowledge-inbox-detail-title")!;
  act(() => void title.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
  expect(pane().dataset.detail).toBe("closed");
});

test("narrow: when the opened record left the group, back lands on the adjacent row", async () => {
  paneWidth = 700;
  await mount();
  rowOf("第二条").focus();
  click(rowOf("第二条"));
  const archive = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent?.includes("归档记录"))!;
  await act(async () => archive.click());
  // 详情仍显示已归档的这一条，可以干净退出
  expect(heading()).toBe("第二条");
  click(back()!);
  expect(rows().map((button) => button.textContent)).toEqual([expect.stringContaining("第三条"), expect.stringContaining("第一条")]);
  expect(rows()).toContain(document.activeElement);
  expect(document.activeElement).not.toBe(document.body);
});

test("narrow: with every row gone back lands on the quick capture input", async () => {
  store.rows = [row("c1", "唯一一条", "pending")];
  paneWidth = 700;
  await mount();
  rowOf("唯一一条").focus();
  click(rowOf("唯一一条"));
  const archive = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent?.includes("归档记录"))!;
  await act(async () => archive.click());
  click(back()!);
  expect(rows()).toHaveLength(0);
  expect((document.activeElement as HTMLElement).getAttribute("aria-label")).toBe("快速捕获想法");
});

test("switching category in the narrow layout keeps the list in front", async () => {
  paneWidth = 700;
  await mount();
  click(tab("processed"));
  expect(pane().dataset.detail).toBe("closed");
  expect(rows()).toHaveLength(1);
});

test("crossing the breakpoint keeps the selected record: narrow stops on the detail, wide shows both", async () => {
  await mount();
  click(rowOf("第一条"));
  resize(700);
  expect(pane().dataset.layout).toBe("stack");
  expect(pane().dataset.detail).toBe("open");
  expect(heading()).toBe("第一条");
  resize(1000);
  expect(pane().dataset.layout).toBe("split");
  expect(heading()).toBe("第一条");
  expect(rowOf("第一条").closest(".inbox-knowledge-inbox-item")?.classList.contains("active")).toBe(true);
  expect(back()).toBeNull();
});

test("a request to open a capture pushes the detail in the narrow layout", async () => {
  paneWidth = 700;
  await mount();
  const { requestOpenCapture } = await import("../src/ui/open-capture.js");
  const { useEngine } = await import("@huhu/workbench");
  act(() => requestOpenCapture(useEngine(), "c3"));
  expect(pane().dataset.detail).toBe("open");
  expect(heading()).toBe("第三条");
});

test("narrow: reopening the same long record restores its reading position, another record starts at the top", async () => {
  paneWidth = 700;
  await mount();
  click(rowOf("第二条"));
  let main = host.querySelector<HTMLElement>(".inbox-knowledge-inbox-main")!;
  main.scrollTop = 280;
  act(() => void main.dispatchEvent(new Event("scroll")));
  click(back()!);
  expect(host.querySelector(".inbox-knowledge-inbox-main")).toBeNull();

  click(rowOf("第二条"));
  main = host.querySelector<HTMLElement>(".inbox-knowledge-inbox-main")!;
  expect(main.scrollTop).toBe(280);

  click(back()!);
  click(rowOf("第三条"));
  main = host.querySelector<HTMLElement>(".inbox-knowledge-inbox-main")!;
  expect(main.scrollTop).toBe(0);
  click(back()!);
  click(rowOf("第二条"));
  expect(host.querySelector<HTMLElement>(".inbox-knowledge-inbox-main")!.scrollTop).toBe(0);
});

test("U06 同标题记录重排后以 ID 缩窄、返回、重开并读回最新正文", async () => {
  const a = { ...row("cap-uxmotion0", "采访", "pending"), body: "甲稿" };
  const b = { ...row("cap-uxmotion1", "采访", "pending"), body: "乙稿" };
  store.rows = [a, b];
  await mount();
  const trigger = (id: string) => host.querySelector<HTMLButtonElement>(`[data-record-id="${id}"] [data-testid="capture-item"]`)!;
  const current = () => host.querySelector('[data-layer="active"] article')?.getAttribute("data-detail-capture-id");
  click(trigger(a.id));
  expect(current()).toBe(a.id);
  const original = trigger(b.id);
  original.focus();
  click(original);
  store.rows = [{ ...b, body: "乙稿修订", version: "2" }, a];
  await act(async () => store.notify());
  resize(390);
  expect(current()).toBe(b.id);
  expect(host.querySelector('[data-layer="active"] article')?.textContent).toContain("乙稿修订");
  click(back()!);
  expect(document.activeElement).toBe(trigger(b.id));
  expect(trigger(b.id).getAttribute("aria-current")).toBe("true");
  click(trigger(b.id));
  resize(1280);
  expect(current()).toBe(b.id);
  expect(trigger(a.id).hasAttribute("aria-current")).toBe(false);
});
