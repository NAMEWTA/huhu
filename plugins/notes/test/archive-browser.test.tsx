// @vitest-environment jsdom
import { MotionProvider } from "@huhu/ui";
import { EngineProvider } from "@huhu/workbench";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ArchiveBrowser } from "../src/ui/archives/ArchiveBrowser.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const ok = (data: unknown) => Response.json({ ok: true, data });
const fail = (message: string) => Response.json({ ok: false, error: { code: "INTERNAL", message } });
const TYPE = "Archives/通讯录/";
const record = (name: string, phone: string) => ({ path: TYPE + name + "/", name, type: TYPE, updatedAt: "2026-01-02T03:04:05Z", fields: { 电话: phone }, invalidFields: [], version: "v1" });
const contacts = [record("张三", "123"), record("李四", "456")];
const type = { path: TYPE, name: "通讯录", icon: "folder", count: 2, fields: [{ name: "电话", type: "text" }] };

type Call = { capability: string; input: Record<string, unknown> };
let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let calls: Call[];
let handlers: Record<string, (input: Record<string, unknown>) => Response | Promise<Response>>;
let paneWidth = 1000;
let preference: "full" | "reduced" = "full";
const observers = new Set<(entries: { contentRect: { width: number } }[]) => void>();
const animate = vi.fn(() => ({ finished: Promise.resolve(), cancel() {}, finish() {} }));
const opened = vi.fn();
const removed = vi.fn();
let serial = 0;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly callback: (entries: { contentRect: { width: number } }[]) => void;
      constructor(callback: (entries: { contentRect: { width: number } }[]) => void) {
        this.callback = callback;
      }
      observe() {
        observers.add(this.callback);
      }
      unobserve() {}
      disconnect() {
        observers.delete(this.callback);
      }
    },
  );
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  const original = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const rect = original.call(this);
    return this.classList.contains("hu-master-detail") ? ({ ...rect, width: paneWidth, height: 600 } as DOMRect) : rect;
  });
  Object.assign(HTMLElement.prototype, { animate });
  animate.mockClear();
  paneWidth = 1000;
  preference = "full";
  calls = [];
  handlers = { "archives.types.list": () => ok([type]), "archives.list": (input) => ok(contacts.filter((item) => !input.query || item.name.includes(String(input.query)))) };
  opened.mockClear();
  removed.mockClear();
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    const { capability, input } = JSON.parse(String(init.body)) as Call;
    calls.push({ capability, input });
    return Promise.resolve((handlers[capability] ?? (() => ok(null)))(input));
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  observers.clear();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const flush = () => act(() => delay(0));
async function waitFor(assert: () => void) {
  await vi.waitFor(async () => {
    await act(() => delay(0));
    assert();
  });
}

function Harness({ initial = null }: { initial?: string | null }) {
  const [open, setOpen] = useState<string | null>(initial);
  return (
    <ArchiveBrowser
      typePath={TYPE}
      activePath={open}
      onOpenArchive={(path) => {
        opened(path);
        setOpen(path);
      }}
      onOpenHome={() => undefined}
      onArchiveRemoved={removed}
      onBack={() => setOpen(null)}
      record={
        open ? (
          <div data-testid="record-page" data-detail-focus tabIndex={-1}>
            <input data-testid="record-input" aria-label="记录输入" />
          </div>
        ) : null
      }
    />
  );
}

const vault = () => "archive-browser-" + ++serial;
async function mount(initial: string | null = null) {
  const id = vault();
  await act(async () =>
    root.render(
      <MotionProvider preference={preference}>
        <EngineProvider endpoint={{ baseUrl: "http://archive-browser.test", vaultId: id }}>
          <Harness initial={initial} />
        </EngineProvider>
      </MotionProvider>,
    ),
  );
  await waitFor(() => expect(rowButtons().length).toBeGreaterThan(0));
}
const setWidth = (width: number) => {
  paneWidth = width;
  return act(async () => observers.forEach((callback) => callback([{ contentRect: { width } }])));
};
const rowButtons = () => [...container.querySelectorAll<HTMLButtonElement>('[data-testid="archive-row"]')];
const row = (name: string) => rowButtons().find((item) => item.textContent?.includes(name))!;
const pane = () => container.querySelector<HTMLElement>('[data-testid="archive-browser"]')!;
const master = () => container.querySelector<HTMLElement>(".hu-master-detail-master")!;
const detail = () => container.querySelector<HTMLElement>(".hu-master-detail-detail")!;
const back = () => container.querySelector<HTMLButtonElement>('[data-testid="archive-browser-back"]');
const buttonNamed = (name: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.getAttribute("aria-label") === name || item.textContent?.trim() === name)!;
const click = (element: Element) => act(async () => (element as HTMLElement).click());

test("宽屏分栏：列表与档案页同时可见，点行只填充右侧，当前行被标出", async () => {
  await mount();
  expect(pane().dataset["layout"]).toBe("split");
  expect(container.querySelector('[data-testid="record-page"]')).toBeNull();
  expect(container.textContent).toContain("选择一条档案查看");
  await click(row("张三"));
  expect(opened).toHaveBeenCalledWith(TYPE + "张三/");
  expect(container.querySelector('[data-testid="record-page"]')).not.toBeNull();
  expect(back()).toBeNull();
  expect(master().hasAttribute("inert")).toBe(false);
  expect(row("张三").getAttribute("aria-current")).toBe("true");
  expect(row("李四").hasAttribute("aria-current")).toBe(false);
});

test("窄屏推入与返回：列表实例不重建，搜索词、滚动位置和原来那一行的焦点都在", async () => {
  await setWidth(500);
  await mount();
  expect(pane().dataset["layout"]).toBe("stack");
  const search = container.querySelector<HTMLInputElement>('input[aria-label="搜索档案"]')!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setValue.call(search, "张");
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await waitFor(() => expect(rowButtons().map((item) => item.textContent)).toHaveLength(1));
  const scroller = container.querySelector<HTMLElement>(".notes-archive-view")!;
  scroller.scrollTop = 137;
  const list = container.querySelector(".notes-archive-list");
  const original = row("张三");
  await act(async () => original.focus());
  await click(original);
  expect(pane().dataset["detail"]).toBe("open");
  expect(master().hasAttribute("inert")).toBe(true);
  expect(master().getAttribute("aria-hidden")).toBe("true");
  expect(back()?.textContent).toBe("返回通讯录");
  expect(detail().contains(document.activeElement)).toBe(true);

  await click(back()!);
  await flush();
  expect(pane().dataset["detail"]).toBe("closed");
  expect(master().hasAttribute("inert")).toBe(false);
  expect(container.querySelector(".notes-archive-list")).toBe(list);
  expect(container.querySelector<HTMLInputElement>('input[aria-label="搜索档案"]')!.value).toBe("张");
  expect(container.querySelector<HTMLElement>(".notes-archive-view")!.scrollTop).toBe(137);
  expect(document.activeElement).toBe(original);
  expect(animate).toHaveBeenCalled();
});

test("宽窄切换保持当前档案，焦点留在档案页内而不落到页面", async () => {
  await mount(TYPE + "张三/");
  const page = container.querySelector('[data-testid="record-page"]');
  const input = container.querySelector<HTMLInputElement>('[data-testid="record-input"]')!;
  await act(async () => input.focus());
  await setWidth(500);
  expect(pane().dataset["layout"]).toBe("stack");
  expect(container.querySelector('[data-testid="record-page"]')).toBe(page);
  expect(detail().contains(document.activeElement)).toBe(true);
  await setWidth(1000);
  expect(pane().dataset["layout"]).toBe("split");
  expect(container.querySelector('[data-testid="record-page"]')).toBe(page);
  expect(detail().contains(document.activeElement)).toBe(true);
  expect(document.activeElement).not.toBe(document.body);
  expect(row("张三").getAttribute("aria-current")).toBe("true");
});

test("减少动效：推入与返回不播放位移，直接是终态", async () => {
  preference = "reduced";
  await setWidth(500);
  await mount();
  await click(row("李四"));
  expect(pane().dataset["detail"]).toBe("open");
  await click(back()!);
  expect(pane().dataset["detail"]).toBe("closed");
  expect(animate).not.toHaveBeenCalled();
});

async function askDelete(name: string) {
  await click(buttonNamed(name + "的操作"));
  await click(buttonNamed("删除 " + name));
}
const dialog = () => document.querySelector<HTMLDialogElement>("dialog[open]");

test("行上的删除先进入确认：焦点在取消，取消后行与对象都保留", async () => {
  await mount();
  await askDelete("张三");
  expect(dialog()?.textContent).toContain("张三");
  expect(document.activeElement?.textContent?.trim()).toBe("取消");
  await click(buttonNamed("取消"));
  await flush();
  expect(calls.some((call) => call.capability === "archives.delete")).toBe(false);
  expect(row("张三")).toBeTruthy();
  expect(removed).not.toHaveBeenCalled();
});

test("删除失败：行不收起，错误留在确认框里", async () => {
  handlers["archives.delete"] = () => fail("磁盘只读");
  await mount();
  await askDelete("张三");
  await click(container.ownerDocument.querySelector('[data-testid="archive-row-delete-confirm"]')!);
  await flush();
  expect(dialog()?.textContent).toContain("磁盘只读");
  expect(row("张三")).toBeTruthy();
  expect(container.querySelector("[data-collapsing]")).toBeNull();
  expect(removed).not.toHaveBeenCalled();
});

test("回收站不可用：只进入永久删除确认，行保持", async () => {
  handlers["archives.delete"] = () => ok({ status: "confirm-permanent", path: TYPE + "张三/", revision: "r1", token: "3f6c2d0e-4f2e-4e0e-9d2a-1a2b3c4d5e6f" });
  await mount();
  await askDelete("张三");
  await click(document.querySelector('[data-testid="archive-row-delete-confirm"]')!);
  await flush();
  expect(dialog()?.textContent).toContain("永久删除");
  expect(row("张三")).toBeTruthy();
  expect(container.querySelector("[data-collapsing]")).toBeNull();
});

test("收到 removed 回执后才收起：先标记收起，动画结束后卸载并把焦点交给相邻行", async () => {
  const pending: (() => void)[] = [];
  animate.mockImplementation(() => ({ finished: new Promise<void>((resolve) => pending.push(resolve)), cancel() {}, finish() {} }) as never);
  handlers["archives.delete"] = () => ok({ status: "removed", path: TYPE + "张三/", disposition: "trash" });
  await mount();
  await askDelete("张三");
  expect(container.querySelector("[data-collapsing]")).toBeNull();
  await click(document.querySelector('[data-testid="archive-row-delete-confirm"]')!);
  await flush();
  expect(removed).toHaveBeenCalledWith(TYPE + "张三/");
  expect(container.querySelector("[data-collapsing]")).not.toBeNull();
  expect(rowButtons()).toHaveLength(2);
  await act(async () => pending.splice(0).forEach((resolve) => resolve()));
  await waitFor(() => expect(rowButtons()).toHaveLength(1));
  await waitFor(() => expect(document.activeElement).toBe(row("李四")));
});

test("减少动效：回执之后行直接移除", async () => {
  preference = "reduced";
  handlers["archives.delete"] = () => ok({ status: "removed", path: TYPE + "张三/", disposition: "trash" });
  await mount();
  await askDelete("张三");
  await click(document.querySelector('[data-testid="archive-row-delete-confirm"]')!);
  await waitFor(() => expect(rowButtons()).toHaveLength(1));
  expect(animate).not.toHaveBeenCalled();
});
