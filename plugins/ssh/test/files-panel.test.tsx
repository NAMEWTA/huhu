// @vitest-environment jsdom
import { SlideDrawer } from "@huhu/ui";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate } from "../../../packages/ui/test/fake-animate.js";
import type { DirectoryFollowState, FileDirectory, FileSearch, FileSession } from "../src/shared/files.js";
import { FilesPanel } from "../src/ui/FilesPanel.js";

// Reuse the desktop renderer for the component test.
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

type FixtureReply =
  | DirectoryFollowState
  | FileDirectory
  | FileSearch
  | { cancelled: boolean }
  | { text: string }
  | { paths: string[] }
  | Record<string, never>;
function isFileDirectory(reply: FixtureReply): reply is FileDirectory {
  return "entries" in reply && Array.isArray(reply.entries) && typeof reply.path === "string";
}
const call = vi.fn(
  async (
    capability: string,
    _input?: Record<string, unknown>,
    _options?: { write?: boolean; signal?: AbortSignal },
  ): Promise<FixtureReply> => {
    if (capability === "ssh.fileSessions.bookmarks.get") return { paths: [] as string[] };
    if (capability === "ssh.fileSessions.directory") return { state: "unsupported", revision: 0 };
    if (capability === "ssh.sftp.list") {
      return {
        path: "/home/test",
        entries: [
          { name: "docs", type: "dir", size: 0, mtime: 1_700_000_000_000, mode: "755" },
          { name: "notes.txt", type: "file", size: 12, mtime: 1_700_000_000_000, mode: "644" },
          { name: ".hidden", type: "file", size: 1, mtime: 1_700_000_000_000, mode: "600" },
        ],
      };
    }
    return {};
  },
);
const engine = { call };
vi.mock("@huhu/workbench", async () => ({
  randomUuidV4: (await import("../../../packages/workbench/src/engine-client/client.js")).randomUuidV4,
  useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }),
  useEngine: () => engine,
  useCapability: () => ({ data: undefined, isPending: true, refetch: async () => ({}) }),
  useEngineEvents: () => undefined,
  CapabilityError: class CapabilityError extends Error {},
  createRequestId: () => "request",
  host: () => undefined,
}));

const session: FileSession = {
  fileSessionId: "file-session",
  connectionId: "connection",
  hostId: "host",
  name: "SSH fixture",
  host: "localhost",
  user: "fixture",
  port: 22,
  state: "ready",
};

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  call.mockClear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  Reflect.deleteProperty(globalThis, "huhuHost");
  vi.unstubAllGlobals();
});

async function render(props: Partial<Parameters<typeof FilesPanel>[0]> = {}) {
  await act(async () => {
    root.render(<FilesPanel session={session} compact {...props} />);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return container.querySelector<HTMLElement>("[data-testid='files-panel']")!;
}
/** 条目文字不含 aria-hidden 的勾选标记。 */
const itemLabel = (node: Element) =>
  node.querySelector(":scope > .hu-action-menu-label")?.textContent ?? node.textContent;
const labels = (nodes: Iterable<Element>) =>
  [...nodes].map((node) => node.getAttribute("aria-label") ?? node.textContent);

const menuByName = (name: string) => document.querySelector<HTMLElement>(`[role="menu"][aria-label="${name}"]`)!;
const toggleMenu = (surface: Element, name: string) =>
  act(async () =>
    surface.querySelector<HTMLButtonElement>(`button[aria-haspopup="menu"][aria-label="${name}"]`)!.click(),
  );

test("抽屉默认态：地址栏与单行操作栏之下就是文件列表，没有裸 details 和按钮墙", async () => {
  const panel = await render();
  expect(panel.querySelector("details")).toBeNull();
  const toolbar = panel.querySelector("[role='toolbar'][aria-label='远端文件操作']")!;
  expect(labels(toolbar.querySelectorAll(":scope > button, :scope > button[aria-haspopup='menu']"))).toEqual([
    "上传",
    "新建文件夹",
    "搜索",
    "书签",
    "更多",
  ]);
  for (const control of toolbar.querySelectorAll(":scope > button")) {
    expect(control.getAttribute("aria-label")).toBe(control.getAttribute("title"));
  }
  expect(panel.querySelector("[data-testid='files-path']")?.textContent).toBe("/home/test");
  expect(panel.querySelector("[role='search']")).toBeNull();
  expect(panel.querySelector(".ssh-files-notices")).toBeNull();
  expect([...panel.querySelectorAll("[data-testid='files-open']")].map((node) => node.textContent)).toEqual([
    "docs",
    ".hidden",
    "notes.txt",
  ]);
  expect(panel.querySelector("table")?.closest(".ssh-file-list")).not.toBeNull();
  expect(panel.querySelector('td[data-file-column="mtime"]')?.textContent).toContain("11月15日 06:13");
});

test("更多菜单按三组排列，勾选项以 aria-checked 呈现状态；桌面端才有 ZIP 与文件后端", async () => {
  const web = await render({
    openStandalone: { label: "在新页签打开独立文件视图", busy: false, disabled: false, run() {} },
  });
  await toggleMenu(web, "更多");
  const menu = menuByName("更多");
  const entries = () =>
    [...menu.children].map((node) =>
      node.tagName === "HR"
        ? "—"
        : node.getAttribute("role") +
          ":" +
          itemLabel(node) +
          (node.hasAttribute("aria-checked") ? `=${node.getAttribute("aria-checked")}` : ""),
    );
  expect(entries()).toEqual([
    "menuitem:新建文件",
    "menuitem:新建符号链接",
    "menuitem:回到登录目录",
    "—",
    "menuitemcheckbox:显示隐藏文件=true",
    "menuitemcheckbox:终端与目录跟随=mixed",
    "—",
    "menuitem:在新页签打开独立文件视图",
  ]);
  // 默认偏好只开了「Shell → 文件」一个方向：菜单显示混合态而不是未勾选；没有活动 Shell 时整项禁用。
  expect(menu.querySelector("[role='menuitemcheckbox'][aria-checked='mixed']")?.hasAttribute("disabled")).toBe(true);

  Object.assign(globalThis, { huhuHost: { pickOpenPath: async () => null, pickSavePath: async () => null } });
  await render({ openStandalone: { label: "在新页签打开独立文件视图", busy: false, disabled: false, run() {} } });
  const desktopMenu = menuByName("更多");
  expect([...desktopMenu.querySelectorAll("[role^='menuitem']")].map(itemLabel)).toEqual([
    "新建文件",
    "新建符号链接",
    "回到登录目录",
    "显示隐藏文件",
    "终端与目录跟随",
    "远端 ZIP 归档…",
    "文件后端与权限…",
    "在新页签打开独立文件视图",
  ]);
});

test("勾选文件后在列表原位出现批量栏，清除后收起；属性、重命名、删除在行末菜单", async () => {
  const panel = await render();
  expect(panel.querySelector("[aria-label='已选文件']")).toBeNull();
  const pick = panel.querySelector<HTMLInputElement>("input[aria-label='选择 notes.txt']")!;
  await act(async () => pick.click());
  const batch = panel.querySelector("[role='toolbar'][aria-label='已选文件']")!;
  expect(batch.textContent).toContain("已选 1 项");
  const selectAll = panel.querySelector<HTMLInputElement>("thead input[type='checkbox']")!;
  expect(selectAll.indeterminate).toBe(true);
  expect(pick.closest("tr")?.getAttribute("data-selected")).toBe("true");
  await act(async () => selectAll.click());
  expect(batch.textContent).toContain("已选 3 项");
  expect(selectAll.checked).toBe(true);
  expect(selectAll.indeterminate).toBe(false);
  expect(
    batch.compareDocumentPosition(panel.querySelector(".ssh-file-list")!) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  await act(async () => batch.querySelector<HTMLButtonElement>("button[aria-label='清除选择']")!.click());
  expect(panel.querySelector("[aria-label='已选文件']")).toBeNull();
  expect(selectAll.checked).toBe(false);

  const operation = panel.querySelector('[aria-label="操作 notes.txt"]')!;
  expect(operation.closest("[data-row-actions]")?.getAttribute("data-testid")).toBe("files-row");
  expect(operation.getAttribute("data-row-action")).toBe("on-interaction");
  await toggleMenu(panel, "操作 notes.txt");
  const rowMenu = menuByName("操作 notes.txt");
  expect(labels(rowMenu.querySelectorAll('[role="menuitem"]'))).toEqual(["编辑", "下载", "属性", "重命名", "删除"]);
  expect(rowMenu.querySelectorAll(":scope > [role='group']")).toHaveLength(3);
  expect(rowMenu.querySelectorAll(":scope > hr")).toHaveLength(2);
  expect(rowMenu.querySelector('[data-tone="danger"]')?.textContent).toBe("删除");
  await toggleMenu(panel, "操作 notes.txt");
  await toggleMenu(panel, "操作 docs");
  const folderMenu = menuByName("操作 docs");
  expect(labels(folderMenu.querySelectorAll('[role="menuitem"]'))).toEqual(["属性", "重命名", "删除"]);
  expect(folderMenu.querySelectorAll(":scope > [role='group']")).toHaveLength(2);
  expect(folderMenu.querySelectorAll(":scope > hr")).toHaveLength(1);
});

async function editSearch(input: HTMLInputElement, value: string) {
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function searchEscape(input: HTMLElement, options: KeyboardEventInit = {}) {
  const parent = vi.fn();
  document.body.addEventListener("keydown", parent);
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, ...options });
  try {
    await act(() => {
      input.dispatchEvent(event);
    });
    expect(parent).not.toHaveBeenCalled();
    return event.defaultPrevented;
  } finally {
    document.body.removeEventListener("keydown", parent);
  }
}

test("文件搜索 Escape 在选词时保留默认行为，先清当前目录筛选，再收起回焦", async () => {
  const panel = await render();
  const trigger = panel.querySelector<HTMLButtonElement>("button[aria-label='搜索']")!;
  await act(() => trigger.click());
  await act(() => panel.querySelector<HTMLInputElement>("[role='search'] input[role='switch']")!.click());
  const input = panel.querySelector<HTMLInputElement>("input[aria-label='筛选当前目录']")!;
  input.focus();
  await editSearch(input, "笔记");
  expect(panel.querySelectorAll("[data-testid='files-open']")).toHaveLength(0);
  for (const options of [{ isComposing: true }, { keyCode: 229 }]) {
    expect(await searchEscape(input, options)).toBe(false);
    expect(input.value).toBe("笔记");
    expect(document.activeElement).toBe(input);
  }
  expect(await searchEscape(input)).toBe(true);
  expect(input.value).toBe("");
  expect(document.activeElement).toBe(input);
  expect(panel.querySelectorAll("[data-testid='files-open']")).toHaveLength(3);
  expect(await searchEscape(input, { isComposing: true })).toBe(false);
  expect(document.activeElement).toBe(input);
  expect(await searchEscape(input)).toBe(true);
  expect(panel.querySelector("[role='search']")).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(call.mock.calls.some(([name]) => name === "ssh.fileSessions.cancelSearch")).toBe(false);
});

test("文件搜索内的开关和按钮先处理 Escape，清词回焦后才能收起", async () => {
  const panel = await render();
  const trigger = panel.querySelector<HTMLButtonElement>("button[aria-label='搜索']")!;
  await act(() => trigger.click());
  const form = panel.querySelector("[role='search']")!;
  const input = form.querySelector<HTMLInputElement>("input[type='search']")!;
  const controls = form.querySelectorAll<HTMLElement>("[role='switch'], button");
  expect(controls).toHaveLength(3);
  for (const control of controls) {
    await editSearch(input, "docs");
    control.focus();
    expect(await searchEscape(control, { keyCode: 229 })).toBe(false);
    expect(input.value).toBe("docs");
    expect(document.activeElement).toBe(control);
    expect(await searchEscape(control)).toBe(true);
    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
  }
  const cancel = form.querySelector<HTMLButtonElement>("button[aria-label='取消搜索']")!;
  cancel.focus();
  expect(await searchEscape(cancel)).toBe(true);
  expect(panel.querySelector("[role='search']")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

test("切换目录同步清除筛选词并显示新目录下未匹配的文件", async () => {
  const panel = await render();
  await act(() => panel.querySelector<HTMLButtonElement>("button[aria-label='搜索']")!.click());
  await act(() => panel.querySelector<HTMLInputElement>("[role='search'] input[role='switch']")!.click());
  const input = panel.querySelector<HTMLInputElement>("input[aria-label='筛选当前目录']")!;
  await editSearch(input, "docs");
  call.mockResolvedValueOnce({
    path: "/home/test/docs",
    entries: [{ name: "other.txt", type: "file", size: 1, mtime: 1, mode: "644" }],
  });
  await act(async () => filesButton(panel, "docs").click());
  expect(panel.querySelector("[data-testid='files-path']")?.textContent).toBe("/home/test/docs");
  expect(input.value).toBe("");
  expect(filesButton(panel, "other.txt")).toBeDefined();
});

function searchHit(name: string): FileSearch {
  return {
    hits: [{ folder: "/home/test", entry: { name, type: "file", size: 1, mtime: 1, mode: "644" } }],
    limited: false,
    skipped: 0,
  };
}

test("文件搜索仅在首份目录发布后可用，已开的表单也不能用空路径搜索新会话", async () => {
  const original = call.getMockImplementation()!;
  let publish!: (directory: FileDirectory) => void;
  call.mockImplementation(async (capability, input, options) => {
    if (capability === "ssh.sftp.list")
      return new Promise<FileDirectory>((resolve) => {
        publish = resolve;
      });
    if (capability === "ssh.fileSessions.search") return searchHit("found.txt");
    return original(capability, input, options);
  });
  onTestFinished(() => {
    call.mockImplementation(original);
  });
  const searches = () => call.mock.calls.filter(([name]) => name === "ssh.fileSessions.search");
  const panel = await render();
  const trigger = panel.querySelector<HTMLButtonElement>("button[aria-label='搜索']")!;
  expect(trigger.disabled).toBe(true);
  await act(() => trigger.click());
  expect(panel.querySelector("[role='search']")).toBeNull();
  expect(searches()).toEqual([]);
  await act(() => publish({ path: "/first", entries: [] }));
  expect(trigger.disabled).toBe(false);
  await act(() => trigger.click());
  const next = await render({ session: otherFileSession });
  const form = next.querySelector<HTMLFormElement>("[role='search']")!;
  const input = form.querySelector<HTMLInputElement>("input[type='search']")!;
  const start = form.querySelector<HTMLButtonElement>("button[aria-label='开始搜索']")!;
  await editSearch(input, "found");
  expect(start.disabled).toBe(true);
  await act(() => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  expect(searches()).toEqual([]);
  await act(() => publish({ path: "/second", entries: [] }));
  expect(start.disabled).toBe(false);
  await act(() => start.click());
  expect(searches()).toHaveLength(1);
  expect(searches()[0]![1]).toMatchObject({
    fileSessionId: otherFileSession.fileSessionId,
    path: "/second",
    query: "found",
  });
  expect(next.querySelector("[aria-label='文件名搜索结果']")?.textContent).toContain("found.txt");
});

const searchOrders = ["清词后结果先到", "显式关闭后取消先到", "改词", "原生清除", "旧取消失败"];
test.each(searchOrders)("递归搜索 Escape 不让旧请求影响新搜索，%s", async (order) => {
  const panel = await render();
  const trigger = panel.querySelector<HTMLButtonElement>("button[aria-label='搜索']")!;
  const input = () => panel.querySelector<HTMLInputElement>("input[aria-label='递归搜索文件名']")!;
  const start = () => act(() => panel.querySelector<HTMLButtonElement>("button[aria-label='开始搜索']")!.click());
  const calls = (cap: string) => call.mock.calls.filter(([name]) => name === cap).map(([, request]) => request);
  const searches = () => calls("ssh.fileSessions.search");
  const cancellations = () => calls("ssh.fileSessions.cancelSearch");
  let finish!: (result: FileSearch) => void;
  let fail!: (error: Error) => void;
  let cancelled!: (result: { cancelled: boolean }) => void;
  let cancelFailed!: (error: Error) => void;
  const pending = new Promise<FileSearch>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  const cancelling = new Promise<{ cancelled: boolean }>((resolve, reject) => {
    cancelled = resolve;
    cancelFailed = reject;
  });
  await act(() => trigger.click());
  await editSearch(input(), "旧文件");
  call.mockImplementationOnce(() => pending);
  await start();
  const uuid = expect.stringMatching(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i);
  expect(searches()).toEqual([
    { fileSessionId: session.fileSessionId, path: "/home/test", query: "旧文件", searchId: uuid },
  ]);
  const firstId = searches()[0]!.searchId;
  for (const options of [{ isComposing: true }, { keyCode: 229 }]) {
    expect(await searchEscape(input(), options)).toBe(false);
    expect(input().value).toBe("旧文件");
    expect(cancellations()).toEqual([]);
  }
  call.mockImplementationOnce(() => cancelling);
  if (order === "清词后结果先到" || order === "旧取消失败") {
    expect(await searchEscape(input())).toBe(true);
  } else if (order === "显式关闭后取消先到") {
    await act(() => panel.querySelector<HTMLButtonElement>("button[aria-label='取消搜索']")!.click());
    expect(panel.querySelector("[role='search']")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await act(() => trigger.click());
  } else {
    await editSearch(input(), order === "改词" ? "新" : "");
  }
  expect(input().value).toBe(order === "改词" ? "新" : "");
  expect(document.activeElement).toBe(input());
  expect(cancellations()).toEqual([{ fileSessionId: session.fileSessionId, searchId: firstId }]);
  if (order === "显式关闭后取消先到") {
    await editSearch(input(), "尚未发出的搜索");
    await start();
    expect(await searchEscape(input())).toBe(true);
    expect(cancellations()).toHaveLength(1);
    expect(searches()).toHaveLength(1);
  }
  await editSearch(input(), "新文件");
  await start();
  const lateCancel = order === "清词后结果先到" || order === "旧取消失败";
  if (!lateCancel) await act(() => cancelled({ cancelled: true }));
  expect(searches()).toHaveLength(1);
  expect(panel.querySelector("[aria-label='文件名搜索结果']")).toBeNull();
  expect(input().value).toBe("新文件");
  call.mockResolvedValueOnce(searchHit("new.txt"));
  if (lateCancel) {
    await act(() => finish(searchHit("old.txt")));
    try {
      expect(searches()).toHaveLength(2);
      expect(panel.querySelector("[aria-label='文件名搜索结果']")?.textContent).toContain("new.txt");
    } finally {
      if (order === "旧取消失败") await act(() => cancelFailed(new Error("未收到取消回执")));
      else await act(() => cancelled({ cancelled: false }));
    }
  } else await act(() => fail(new Error("旧请求迟到")));
  expect(searches().map((request) => request?.query)).toEqual(["旧文件", "新文件"]);
  expect(searches()[1]!.searchId).toEqual(uuid);
  expect(searches()[1]!.searchId).not.toBe(firstId);
  expect(cancellations()).toHaveLength(1);
  expect(panel.querySelector("[data-testid='files-error']")).toBeNull();
  expect(panel.querySelector("[aria-label='文件名搜索结果']")?.textContent).toContain("new.txt");
  expect(document.activeElement).toBe(input());
  expect(await searchEscape(input())).toBe(true);
  expect(panel.querySelector("[aria-label='文件名搜索结果']")).toBeNull();
  expect(document.activeElement).toBe(input());
  expect(await searchEscape(input())).toBe(true);
  expect(document.activeElement).toBe(trigger);
  expect(cancellations()).toHaveLength(1);
});

test("搜索在工具栏下方展开一行：递归关闭时即时筛选当前目录，取消后恢复列表", async () => {
  const panel = await render();
  const search = panel.querySelector<HTMLButtonElement>("button[aria-label='搜索']")!;
  expect(search.getAttribute("aria-pressed")).toBe("false");
  await act(async () => search.click());
  expect(search.getAttribute("aria-pressed")).toBe("true");
  const form = panel.querySelector("[role='search']")!;
  expect(form.querySelector("input[aria-label='递归搜索文件名']")).not.toBeNull();
  const recursive = form.querySelector<HTMLInputElement>("input[role='switch']")!;
  expect(recursive.checked).toBe(true);
  await act(async () => recursive.click());
  const input = form.querySelector<HTMLInputElement>("input[aria-label='筛选当前目录']")!;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(input, "note");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect([...panel.querySelectorAll("[data-testid='files-open']")].map((node) => node.textContent)).toEqual([
    "notes.txt",
  ]);
  await act(async () => form.querySelector<HTMLButtonElement>("button[aria-label='取消搜索']")!.click());
  expect(panel.querySelector("[role='search']")).toBeNull();
  expect(panel.querySelectorAll("[data-testid='files-open']")).toHaveLength(3);
});

test("终端与目录跟随：已连接抽屉传入活动 Shell 后可用，单向偏好显示混合态，点击一起打开、再点一起关闭", async () => {
  Object.assign(globalThis, { huhuHost: { pickOpenPath: async () => null, pickSavePath: async () => null } });
  const key = "huhu.ssh.device-preferences.v1";
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (name: string) => store.get(name) ?? null,
    setItem: (name: string, value: string) => void store.set(name, value),
    removeItem: (name: string) => void store.delete(name),
  });
  const panel = await render({ session: { ...session, shellId: "shell" }, followDirectory: true });
  expect(panel.querySelector(".ssh-files-notices")).toBeNull();
  const follow = () =>
    [...menuByName("更多").querySelectorAll<HTMLButtonElement>("[role='menuitemcheckbox']")].find(
      (item) => itemLabel(item) === "终端与目录跟随",
    )!;
  const more = panel.querySelector<HTMLButtonElement>("button[aria-label='更多']")!;
  await act(async () => more.click());
  // 默认偏好只有「Shell → 文件」一个方向，菜单显示混合态而不是未勾选。
  expect(follow().disabled).toBe(false);
  expect(follow().getAttribute("aria-checked")).toBe("mixed");
  await act(async () => follow().click());
  await act(async () => Promise.resolve());
  expect(JSON.parse(store.get(key)!)).toMatchObject({ followShellDirectory: true, followFileDirectory: true });
  await act(async () => more.click());
  expect(follow().getAttribute("aria-checked")).toBe("true");
  await act(async () => follow().click());
  await act(async () => Promise.resolve());
  expect(JSON.parse(store.get(key)!)).toMatchObject({ followShellDirectory: false, followFileDirectory: false });
  await act(async () => more.click());
  expect(follow().getAttribute("aria-checked")).toBe("false");
});

function filesButton(panel: Element, label: string) {
  return [...panel.querySelectorAll<HTMLButtonElement>('[data-testid="files-open"]')].find(
    (button) => button.textContent === label,
  )!;
}

function pendingText() {
  let resolve!: (value: { text: string }) => void;
  let reject!: (error: Error) => void;
  const request = new Promise<{ text: string }>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  call.mockImplementationOnce(async () => request);
  return { resolve, reject };
}

// jsdom supplies no native top layer. Exercise the real shared drawer, DOM and
// application state here; the two existing real SSH journeys cover browser focus/geometry.
function dialogAdapter() {
  const prototype = HTMLDialogElement.prototype;
  const originalShow = Object.getOwnPropertyDescriptor(prototype, "showModal");
  const originalClose = Object.getOwnPropertyDescriptor(prototype, "close");
  Object.defineProperties(prototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.setAttribute("open", "");
        this.querySelector<HTMLButtonElement>("button")?.focus();
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.removeAttribute("open");
      },
    },
  });
  onTestFinished(() => {
    if (originalShow) Object.defineProperty(prototype, "showModal", originalShow);
    else Reflect.deleteProperty(prototype, "showModal");
    if (originalClose) Object.defineProperty(prototype, "close", originalClose);
    else Reflect.deleteProperty(prototype, "close");
  });
}

test("A20 文件预览独立于滚动列表，读取期间能退出，正文以纯文本呈现并回到原行", async () => {
  dialogAdapter();
  const panel = await render();
  const button = filesButton(panel, "notes.txt");
  const wait = pendingText();
  await act(async () => {
    button.focus();
    button.click();
  });
  const dialog = panel.querySelector<HTMLDialogElement>('dialog[data-testid="files-preview-drawer"]')!;
  expect(dialog?.open).toBe(true);
  expect(dialog.dataset.dialogLayout).toBe("detail-drawer");
  expect(dialog.closest(".ssh-file-list")).toBeNull();
  expect(dialog.querySelector('[role="status"]')?.textContent).toContain("读取");
  expect(call.mock.calls.at(-1)?.slice(0, 2)).toEqual([
    "ssh.sftp.read",
    { fileSessionId: session.fileSessionId, path: "/home/test/notes.txt" },
  ]);
  expect(call.mock.calls.at(-1)?.[2]).toMatchObject({ write: true, signal: expect.any(AbortSignal) });
  await act(async () => wait.resolve({ text: "第一行\n<notes>原文</notes>" }));
  const text = dialog.querySelector('[data-testid="files-preview"]')!;
  expect(text.textContent).toBe("第一行\n<notes>原文</notes>");
  expect(text.childElementCount).toBe(0);
  await act(async () => dialog.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(dialog.open).toBe(false);
  expect(document.activeElement).toBe(button);
  expect(filesButton(panel, "notes.txt")).toBe(button);
});

test("A20 待读取关闭时立即撤销，晚到失败不影响下一次打开或上层提示", async () => {
  dialogAdapter();
  const panel = await render();
  const button = filesButton(panel, "notes.txt");
  const first = pendingText();
  await act(async () => {
    button.focus();
    button.click();
  });
  const signal = call.mock.calls.at(-1)?.[2]?.signal;
  const dialog = panel.querySelector<HTMLDialogElement>('dialog[data-testid="files-preview-drawer"]')!;
  expect(dialog?.open).toBe(true);
  await act(async () => dialog.querySelector<HTMLButtonElement>('button[aria-label="关闭"]')!.click());
  expect(signal?.aborted).toBe(true);
  const second = pendingText();
  await act(async () => button.click());
  await act(async () => second.resolve({ text: "当前打开的内容" }));
  await act(async () => first.reject(new Error("旧读取不应提示")));
  expect(panel.querySelector('[data-testid="files-preview"]')?.textContent).toBe("当前打开的内容");
  expect(panel.textContent).not.toContain("旧读取不应提示");
});

test("A20 同路径换远端会话，旧读取消且迟到正文不能替代新会话的预览", async () => {
  dialogAdapter();
  const panel = await render();
  const original = pendingText();
  await act(async () => filesButton(panel, "notes.txt").click());
  const signal = call.mock.calls.at(-1)?.[2]?.signal;
  const nextSession = { ...session, fileSessionId: "second-session", connectionId: "other-connection" };
  const next = await render({ session: nextSession });
  expect(next.querySelector("dialog[open]")).toBeNull();
  expect(signal?.aborted).toBe(true);
  const current = pendingText();
  await act(async () => filesButton(next, "notes.txt").click());
  expect(call.mock.calls.at(-1)?.[1]).toEqual({
    fileSessionId: nextSession.fileSessionId,
    path: "/home/test/notes.txt",
  });
  await act(async () => current.resolve({ text: "新的工作区" }));
  await act(async () => original.resolve({ text: "过去工作区的旧文件" }));
  expect(next.querySelector('[data-testid="files-preview"]')?.textContent).toBe("新的工作区");
  expect(next.textContent).not.toContain("过去工作区的旧文件");
});

test("A20 窄屏已有 SSH 面板抽屉时，子预览可独立关闭而不移除文件面板", async () => {
  dialogAdapter();
  const closeParent = vi.fn();
  await act(async () => {
    root.render(
      <SlideDrawer open onClose={closeParent} title="SSH 面板" side="right" variant="panel">
        <FilesPanel session={session} compact />
      </SlideDrawer>,
    );
  });
  const parent = container.querySelector<HTMLDialogElement>("dialog.hu-slide-drawer")!;
  const panel = parent.querySelector<HTMLElement>('[data-testid="files-panel"]')!;
  const button = filesButton(panel, "notes.txt");
  const wait = pendingText();
  await act(async () => {
    button.focus();
    button.click();
  });
  await act(async () => wait.resolve({ text: "抽屉内的文件" }));
  const child = panel.querySelector<HTMLDialogElement>('dialog[data-testid="files-preview-drawer"]')!;
  expect(child?.open).toBe(true);
  expect(parent.open).toBe(true);
  await act(async () => child.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(parent.open).toBe(true);
  expect(closeParent).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(button);
});

test("A20 新会话列表尚未发布时不显示旧行，也不能用新会话读取旧列表条目", async () => {
  dialogAdapter();
  const oldPanel = await render();
  const oldButton = filesButton(oldPanel, "notes.txt");
  let publish!: (reply: FileDirectory) => void;
  const newList = new Promise<FileDirectory>((resolve) => {
    publish = resolve;
  });
  call.mockImplementationOnce(async () => newList);
  const nextSession = { ...session, fileSessionId: "second-session", connectionId: "other-connection" };
  const next = await render({ session: nextSession });
  expect(next.querySelector('[data-testid="files-open"]')).toBeNull();
  expect(oldButton.isConnected).toBe(false);
  await act(async () => oldButton.click());
  expect(call.mock.calls.filter(([capability]) => capability === "ssh.sftp.read")).toHaveLength(0);
  await act(async () =>
    publish({ path: "/home/test", entries: [{ name: "notes.txt", type: "file", size: 2, mtime: 1, mode: "644" }] }),
  );
  const read = pendingText();
  await act(async () => filesButton(next, "notes.txt").click());
  await act(async () => read.resolve({ text: "当前会话已发布" }));
  expect(next.querySelector('[data-testid="files-preview"]')?.textContent).toBe("当前会话已发布");
});

test("A20 退出动画尚在播放时再次打开同文件，新读取期间不复用旧正文", async () => {
  dialogAdapter();
  const animations = installFakeAnimate();
  onTestFinished(() => removeFakeAnimate());
  const panel = await render();
  const button = filesButton(panel, "notes.txt");
  const first = pendingText();
  await act(async () => {
    button.focus();
    button.click();
  });
  await act(async () => first.resolve({ text: "上次的正文" }));
  const original = panel.querySelector<HTMLDialogElement>('dialog[data-testid="files-preview-drawer"]')!;
  expect(original?.querySelector("pre")?.textContent).toBe("上次的正文");
  await act(async () => {
    for (const animation of animations) if (animation.state === "running") animation.finish();
  });
  await act(async () => original.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(original.hasAttribute("data-closing")).toBe(true);
  const next = pendingText();
  await act(async () => button.click());
  const newDrawer = panel.querySelector<HTMLDialogElement>('dialog[data-testid="files-preview-drawer"]')!;
  expect(newDrawer.querySelector("pre")).toBeNull();
  expect(newDrawer.querySelector('[role="status"]')?.textContent).toContain("读取");
  await act(async () => next.resolve({ text: "此次读取" }));
  expect(newDrawer.querySelector("pre")?.textContent).toBe("此次读取");
  expect(panel.querySelectorAll("dialog[open]")).toHaveLength(1);
  await act(async () => {
    for (const animation of animations) if (animation.state === "running") animation.finish();
  });
});

test("A20 宿主收起且保留文件组件时，中止旧读；恢复原面板不会自动重新打开文件", async () => {
  dialogAdapter();
  const panel = await render();
  const read = pendingText();
  await act(async () => filesButton(panel, "notes.txt").click());
  const signal = call.mock.calls.at(-1)?.[2]?.signal;
  const closed = await render({ previewActive: false });
  expect(signal?.aborted).toBe(true);
  expect(closed.querySelector("dialog[open]")).toBeNull();
  await act(async () => read.resolve({ text: "旧面板返回" }));
  const visible = await render({ previewActive: true });
  expect(visible.querySelector("dialog[open]")).toBeNull();
  expect(visible.textContent).not.toContain("旧面板返回");
  expect(call.mock.calls.filter(([capability]) => capability === "ssh.sftp.read")).toHaveLength(1);
});

function bookmarkMenuEntries() {
  return [...(menuByName("书签")?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
}
function bookmarkDriver(
  extra?: (
    name: string,
    input: Record<string, unknown>,
    options?: { write?: boolean; signal?: AbortSignal },
  ) => Promise<unknown> | undefined,
) {
  const previous = call.getMockImplementation()!;
  const records = new Map<string, string[]>();
  const base = session.fileSessionId;
  const hosts = new Map([[base, session.hostId]]);
  call.mockImplementation(async (name, input = {}, options) => {
    const custom = extra?.(name, input, options);
    if (custom) return (await custom) as Awaited<ReturnType<typeof previous>>;
    const host = hosts.get(String(input.fileSessionId)) ?? String(input.fileSessionId);
    if (name === "ssh.fileSessions.bookmarks.get") return { paths: records.get(host) ?? [] };
    if (name === "ssh.fileSessions.bookmarks.set") {
      const before = records.get(host) ?? [],
        p = String(input.path);
      const paths = input.present ? (before.includes(p) ? before : [...before, p]) : before.filter((x) => x !== p);
      records.set(host, paths);
      return { paths };
    }
    return previous(name, input, options);
  });
  onTestFinished(() => {
    call.mockImplementation(previous);
  });
  return { records, hosts };
}

test("目录书签通过当前文件会话读写，重新挂载后仍可导航；不向客户端提交主机或本机路径", async () => {
  const { records, hosts } = bookmarkDriver();
  records.set(session.hostId, ["/already-here"]);
  let pane = await render();
  await toggleMenu(pane, "书签");
  expect(bookmarkMenuEntries().map(itemLabel)).toContain("/already-here");
  const add = bookmarkMenuEntries().find((n) => itemLabel(n) === "添加当前目录书签")!;
  await act(async () => add.click());
  expect(call).toHaveBeenCalledWith(
    "ssh.fileSessions.bookmarks.set",
    { fileSessionId: session.fileSessionId, path: "/home/test", present: true },
    { write: true, signal: expect.any(AbortSignal) },
  );
  expect(records.get(session.hostId)).toEqual(["/already-here", "/home/test"]);
  const otherSession = "new-file-same-host";
  hosts.set(otherSession, session.hostId);
  pane = await render({ session: { ...session, fileSessionId: otherSession } });
  await toggleMenu(pane, "书签");
  expect(bookmarkMenuEntries().map(itemLabel)).toContain("删除当前目录书签");
  await act(async () =>
    bookmarkMenuEntries()
      .find((n) => itemLabel(n) === "/already-here")!
      .click(),
  );
  expect(
    call.mock.calls.some(
      ([name, input]) =>
        name === "ssh.sftp.list" && input?.fileSessionId === otherSession && input.path === "/already-here",
    ),
  ).toBe(true);
});
test("相同显示名换主机：旧书签读取的迟到答复不覆盖新会话", async () => {
  let finish!: (v: { paths: string[] }) => void;
  const wait = new Promise<{ paths: string[] }>((r) => {
    finish = r;
  });
  const { records, hosts } = bookmarkDriver((name, input) =>
    name === "ssh.fileSessions.bookmarks.get" && input.fileSessionId === session.fileSessionId ? wait : undefined,
  );
  const other = { ...session, fileSessionId: "right-files", hostId: "right", connectionId: "right-generation" };
  hosts.set(other.fileSessionId, other.hostId);
  records.set(other.hostId, ["/right-only"]);
  await render();
  const original = call.mock.calls.find(
    ([name, input]) => name === "ssh.fileSessions.bookmarks.get" && input?.fileSessionId === session.fileSessionId,
  );
  expect(original?.[2]?.signal?.aborted).toBe(false);
  const panel = await render({ session: other });
  expect(original?.[2]?.signal?.aborted).toBe(true);
  await act(async () => finish({ paths: ["/late-left"] }));
  await toggleMenu(panel, "书签");
  expect(bookmarkMenuEntries().map(itemLabel)).toContain("/right-only");
  expect(bookmarkMenuEntries().map(itemLabel)).not.toContain("/late-left");
});
test("未确认的设备书签写入可以重新读取，失败不能伪装成已保存", async () => {
  let fail = true;
  const { records } = bookmarkDriver((name) =>
    name === "ssh.fileSessions.bookmarks.set" && fail ? Promise.reject(new Error("write unavailable")) : undefined,
  );
  const pane = await render();
  await toggleMenu(pane, "书签");
  await act(async () =>
    bookmarkMenuEntries()
      .find((n) => itemLabel(n) === "添加当前目录书签")!
      .click(),
  );
  expect(pane.textContent).toContain("未能确认书签是否已保存");
  await toggleMenu(pane, "书签");
  await act(async () =>
    bookmarkMenuEntries()
      .find((n) => itemLabel(n) === "重新读取该主机的书签")!
      .click(),
  );
  expect(pane.textContent).not.toContain("未能确认书签是否已保存");
  fail = false;
  await toggleMenu(pane, "书签");
  expect(bookmarkMenuEntries().map(itemLabel)).not.toContain("删除当前目录书签");
  await act(async () =>
    bookmarkMenuEntries()
      .find((n) => itemLabel(n) === "添加当前目录书签")!
      .click(),
  );
  expect(records.get(session.hostId)).toEqual(["/home/test"]);
});
test("停放或外部文件会话不读取本机书签，恢复当前工作台才读取", async () => {
  bookmarkDriver();
  const pane = await render({ previewActive: false });
  expect(pane.querySelector<HTMLButtonElement>('button[aria-label="书签"]')!.disabled).toBe(true);
  expect(call.mock.calls.filter(([name]) => name === "ssh.fileSessions.bookmarks.get")).toHaveLength(0);
  await render({ session: { ...session, source: "external" } });
  expect(call.mock.calls.filter(([name]) => name === "ssh.fileSessions.bookmarks.get")).toHaveLength(0);
  await render();
  expect(call.mock.calls.filter(([name]) => name === "ssh.fileSessions.bookmarks.get")).toHaveLength(1);
});

test("换主机时未完成的旧写入不改新菜单，也不把旧路径写给新主机", async () => {
  let finish!: (v: { paths: string[] }) => void;
  const wait = new Promise<{ paths: string[] }>((r) => {
    finish = r;
  });
  const { records, hosts } = bookmarkDriver((name, input) =>
    name === "ssh.fileSessions.bookmarks.set" && input.fileSessionId === session.fileSessionId ? wait : undefined,
  );
  const other = { ...session, fileSessionId: "new-writing-owner", hostId: "right", connectionId: "new-generation" };
  hosts.set(other.fileSessionId, other.hostId);
  records.set(other.hostId, ["/right-write-owner"]);
  let panel = await render();
  await toggleMenu(panel, "书签");
  await act(async () =>
    bookmarkMenuEntries()
      .find((n) => itemLabel(n) === "添加当前目录书签")!
      .click(),
  );
  const original = call.mock.calls.find(([name]) => name === "ssh.fileSessions.bookmarks.set");
  expect(original?.[2]?.signal?.aborted).toBe(false);
  panel = await render({ session: other });
  expect(original?.[2]?.signal?.aborted).toBe(true);
  await act(async () => finish({ paths: ["/old-writer"] }));
  await toggleMenu(panel, "书签");
  expect(bookmarkMenuEntries().map(itemLabel)).toContain("/right-write-owner");
  expect(bookmarkMenuEntries().map(itemLabel)).not.toContain("/old-writer");
  expect(call.mock.calls.filter(([n]) => n === "ssh.fileSessions.bookmarks.set")).toHaveLength(1);
});

test("并排的同主机菜单于两笔写入重叠时，在第一笔迟到答复后仍重新读取真正的合并目录", async () => {
  let release!: (v: { paths: string[] }) => void;
  const late = new Promise<{ paths: string[] }>((r) => {
    release = r;
  });
  const disks: string[] = [];
  const a = { ...session, fileSessionId: "side-a", connectionId: "a" },
    b = { ...session, fileSessionId: "side-b", connectionId: "b" };
  bookmarkDriver((name, input) => {
    const sid = String(input.fileSessionId);
    if (name === "ssh.sftp.list")
      return Promise.resolve({ path: sid === "side-a" ? "/first-folder" : "/second-folder", entries: [] });
    if (name === "ssh.fileSessions.bookmarks.get") return Promise.resolve({ paths: [...disks] });
    if (name === "ssh.fileSessions.bookmarks.set") {
      disks.push(String(input.path));
      return sid === "side-a" ? late : Promise.resolve({ paths: [...disks] });
    }
  });
  await act(async () => {
    root.render(
      <>
        <FilesPanel session={a} compact />
        <FilesPanel session={b} compact />
      </>,
    );
    await new Promise((r) => setTimeout(r, 0));
  });
  const [left, right] = [...container.querySelectorAll<HTMLElement>('[data-testid="files-panel"]')];
  await toggleMenu(left!, "书签");
  await act(async () =>
    bookmarkMenuEntries()
      .find((n) => itemLabel(n) === "添加当前目录书签")!
      .click(),
  );
  await toggleMenu(right!, "书签");
  await act(async () =>
    bookmarkMenuEntries()
      .find((n) => itemLabel(n) === "添加当前目录书签")!
      .click(),
  );
  expect(disks).toEqual(["/first-folder", "/second-folder"]);
  await act(async () => release({ paths: ["/first-folder"] }));
  await toggleMenu(left!, "书签");
  expect(bookmarkMenuEntries().map(itemLabel)).toEqual(["删除当前目录书签", "/first-folder", "/second-folder"]);
});

const selectedToolbar = (panel: HTMLElement) =>
  panel.querySelector<HTMLElement>("[role='toolbar'][aria-label='已选文件']");
const pickFile = (panel: HTMLElement, name: string) =>
  act(async () => panel.querySelector<HTMLInputElement>(`input[aria-label='选择 ${name}']`)!.click());
const batchDelete = (panel: HTMLElement) =>
  act(async () =>
    [...selectedToolbar(panel)!.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.trim() === "删除")!
      .click(),
  );
const activeRemovalDialog = () =>
  [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].find(
    (node) => !node.closest("[inert]") && node.textContent?.includes("删除所选"),
  );
const confirmRemoval = () =>
  act(async () =>
    [...activeRemovalDialog()!.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.trim() === "删除所选")!
      .click(),
  );
const otherFileSession = {
  ...session,
  fileSessionId: "other-session",
  connectionId: "other-connection",
  hostId: "other-host",
};

test("A20 同名同目录切换真实当前文件会话不会继承旧版选择或尚未确认的删除", async () => {
  dialogAdapter();
  const first = await render();
  await pickFile(first, "notes.txt");
  expect(selectedToolbar(first)?.textContent).toContain("已选 1 项");
  await batchDelete(first);
  expect(activeRemovalDialog()?.textContent).toContain("notes.txt");
  const next = await render({ session: otherFileSession });
  expect(next.querySelector("[data-testid='files-path']")?.textContent).toBe("/home/test");
  expect(selectedToolbar(next)).toBeNull();
  expect(next.querySelector<HTMLInputElement>("input[aria-label='选择 notes.txt']")?.checked).toBe(false);
  expect(activeRemovalDialog()).toBeUndefined();
  expect(call.mock.calls.filter(([name]) => name === "ssh.sftp.delete")).toHaveLength(0);
  await pickFile(next, "notes.txt");
  expect(selectedToolbar(next)?.textContent).toContain("已选 1 项");
  await batchDelete(next);
  await confirmRemoval();
  expect(call.mock.calls.filter(([name]) => name === "ssh.sftp.delete")).toEqual([
    [
      "ssh.sftp.delete",
      { fileSessionId: otherFileSession.fileSessionId, path: "/home/test/notes.txt" },
      { write: true },
    ],
  ]);
});

test("A20 同一会话离开并返回原目录仍保留选择，但不恢复旧确认", async () => {
  dialogAdapter();
  const original = call.getMockImplementation()!;
  call.mockImplementation(async (name, input, options) => {
    const response = await original(name, input, options);
    return name === "ssh.sftp.list" && isFileDirectory(response)
      ? { ...response, path: input?.path === "/home/test/docs" ? "/home/test/docs" : "/home/test" }
      : response;
  });
  onTestFinished(() => {
    call.mockImplementation(original);
  });
  const first = await render();
  await pickFile(first, "notes.txt");
  await batchDelete(first);
  expect(activeRemovalDialog()).toBeDefined();
  const second = await render({ focus: { path: "/home/test/docs/notes.txt" } });
  expect(second.querySelector("[data-testid='files-path']")?.textContent).toBe("/home/test/docs");
  expect(selectedToolbar(second)).toBeNull();
  expect(activeRemovalDialog()).toBeUndefined();
  const back = await render({ focus: { path: "/home/test/notes.txt" } });
  expect(back.querySelector("[data-testid='files-path']")?.textContent).toBe("/home/test");
  expect(selectedToolbar(back)?.textContent).toContain("已选 1 项");
  expect(back.querySelector<HTMLInputElement>("input[aria-label='选择 notes.txt']")?.checked).toBe(true);
  expect(activeRemovalDialog()).toBeUndefined();
  expect(call.mock.calls.filter(([name]) => name === "ssh.sftp.delete")).toHaveLength(0);
});

test("A20 已提交的原批删自然结算，切会话停止余项而不清新选择或回刷新旧目录", async () => {
  dialogAdapter();
  const original = call.getMockImplementation()!;
  let settle!: (value: Awaited<ReturnType<typeof original>>) => void;
  const accepted = new Promise<Awaited<ReturnType<typeof original>>>((resolve) => {
    settle = resolve;
  });
  call.mockImplementation(async (name, input, options) =>
    name === "ssh.sftp.delete" && input?.fileSessionId === session.fileSessionId
      ? accepted
      : original(name, input, options),
  );
  onTestFinished(() => {
    call.mockImplementation(original);
  });
  const first = await render();
  await act(async () => first.querySelector<HTMLInputElement>("thead input[type='checkbox']")!.click());
  expect(selectedToolbar(first)?.textContent).toContain("已选 3 项");
  await batchDelete(first);
  await confirmRemoval();
  const deletes = () => call.mock.calls.filter(([name]) => name === "ssh.sftp.delete");
  expect(deletes()).toHaveLength(1);
  expect(deletes()[0]?.[1]).toMatchObject({ fileSessionId: session.fileSessionId, path: "/home/test/docs" });
  const next = await render({ session: otherFileSession });
  expect(next.textContent).toContain("原目录已提交的删除正在结束");
  expect(selectedToolbar(next)).toBeNull();
  await pickFile(next, "notes.txt");
  expect(selectedToolbar(next)?.textContent).toContain("已选 1 项");
  const callsBeforeSettlement = call.mock.calls.length;
  await act(async () => settle({}));
  expect(deletes()).toHaveLength(1);
  expect(
    call.mock.calls
      .slice(callsBeforeSettlement)
      .some(([name, input]) => name === "ssh.sftp.list" && input?.fileSessionId === session.fileSessionId),
  ).toBe(false);
  expect(selectedToolbar(next)?.textContent).toContain("已选 1 项");
  expect(next.querySelector<HTMLInputElement>("input[aria-label='选择 notes.txt']")?.checked).toBe(true);
  expect(next.textContent).toContain("完成 1 项，失败 0 项，未提交 2 项");
});

test("A20 无批量Provider的5000项真实表头全选保持完整并有界读取名称", async () => {
  const original = call.getMockImplementation()!;
  let reads = 0;
  const entries = Array.from({ length: 5000 }, (_, index): FileDirectory["entries"][number] => {
    const name = `fixture-${String(index).padStart(4, "0")}.txt`;
    return {
      get name() {
        reads++;
        return name;
      },
      type: "file",
      size: index,
      mtime: 1_700_000_000_000,
      mode: "644",
    };
  });
  call.mockImplementation(async (name, input, options) =>
    name === "ssh.sftp.list" ? { path: "/home/test", entries } : original(name, input, options),
  );
  onTestFinished(() => {
    call.mockImplementation(original);
  });
  const panel = await render();
  const checkbox = panel.querySelector<HTMLInputElement>("thead input[type='checkbox']")!;
  reads = 0;
  await act(async () => checkbox.click());
  expect(selectedToolbar(panel)?.textContent).toContain("已选 5000 项");
  expect(checkbox.checked).toBe(true);
  expect(reads).toBeGreaterThanOrEqual(5000);
  expect(reads).toBeLessThan(50_000);
  expect(panel.querySelectorAll("tbody tr[data-file-row-name]").length).toBeLessThan(100);
});
