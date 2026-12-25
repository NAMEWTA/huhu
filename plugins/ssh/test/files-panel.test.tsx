// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { FileSession } from "../src/shared/files.js";
import { FilesPanel } from "../src/ui/FilesPanel.js";

// Reuse the desktop renderer for the component test.
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const call = vi.fn(async (capability: string) => {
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
});
const engine = { call };
vi.mock("@huhu/workbench", () => ({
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
  node.querySelector(":scope > span:not(.ssh-menu-mark)")?.textContent ?? node.textContent;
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
