// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as paletteModel from "../src/command-palette/palette-model.js";
import {
  CommandPalette,
  ContributionRegistry,
  QuickActionsProvider,
  createUiStore,
  type EngineClient,
  type ModuleContribution,
  type PaletteSearchHit,
} from "../src/index.js";

const permissions = vi.hoisted(() => ({ readOnly: false, create: true, call: vi.fn() }));
vi.mock("../src/engine-client/react.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/engine-client/react.js")>()),
  useEngine: () => ({ call: permissions.call }),
  useCapability: (name: string) => {
    if (name === "vault.info") return { data: { readOnly: permissions.readOnly } };
    if (name === "settings.get") return { data: { dateTime: { zone: "Asia/Taipei" } } };
    if (name === "notes.templates.list") return { data: ["模板/走访.md"] };
    throw new Error("未设置查询结果 " + name);
  },
  useDiscoveredCapabilities: () => ({ data: permissions.create ? [{ name: "notes.create" }] : [] }),
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

interface Pending {
  query: string;
  signal: AbortSignal;
  resolve(hits: PaletteSearchHit[]): void;
}

const module = (id: string, title: string): ModuleContribution => ({
  id,
  plugin: "kernel",
  title,
  group: "primary",
  order: 1,
  icon: null,
  component: () => null,
});
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let registry: ContributionRegistry;
let ui: ReturnType<typeof createUiStore>;
let pending: Pending[];
let opened: PaletteSearchHit[];

const clientNamed = (name: string) =>
  ({
    vaultId: name,
    call: vi.fn((method: string, params: { query?: string }, options?: { signal: AbortSignal }) => {
      if (method !== "vault.search") return Promise.resolve([]);
      return new Promise((resolve) =>
        pending.push({
          query: params.query ?? "",
          signal: options!.signal,
          resolve: (hits) => resolve({ indexing: false, hits }),
        }),
      );
    }),
  }) as unknown as EngineClient;

beforeEach(() => {
  vi.useFakeTimers();
  permissions.readOnly = false;
  permissions.create = true;
  permissions.call.mockReset();
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (name: string) => store.get(name) ?? null,
    setItem: (name: string, value: string) => void store.set(name, value),
    removeItem: (name: string) => void store.delete(name),
  });
  pending = [];
  opened = [];
  registry = new ContributionRegistry();
  registry.register({ modules: [module("home", "工作台"), module("mail", "邮件")] });
  ui = createUiStore({ activeModule: "home", openTabs: ["home"] });
  host = document.body.appendChild(document.createElement("div"));
  host.className = "hu-app";
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const mount = (client: EngineClient | null = clientNamed("vault-a")) =>
  act(async () => {
    root.render(
      <CommandPalette registry={registry} ui={ui} client={client} onOpenResult={(hit) => opened.push(hit)} />,
    );
  });
const toggle = () => host.querySelector<HTMLButtonElement>('[data-testid="search-toggle"]')!;
const panel = () => host.querySelector<HTMLElement>('[data-testid="command-palette"]');
const input = () => host.querySelector<HTMLInputElement>('input[role="combobox"]')!;
const options = () =>
  [...host.querySelectorAll<HTMLElement>('[data-testid="palette-item"]')].map(
    (option) => option.querySelector("strong")!.textContent,
  );
const key = (target: EventTarget, init: KeyboardEventInit & { keyCode?: number }) =>
  act(async () => {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  });
const modK = (target: EventTarget = document.body) => key(target, { key: "k", ctrlKey: true });
const type = (value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), value);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
const debounce = () => act(async () => void vi.advanceTimersByTime(200));

const mountNotes = async () => {
  const run = vi.fn();
  registry.register({
    modules: [{ ...module("notes", "知识库"), plugin: "notes" }],
    commands: [{ plugin: "notes", id: "notes.new", title: "新建笔记", run }],
  });
  registry.setEnabledPlugins(["notes"]);
  await act(async () => {
    root.render(
      <QuickActionsProvider registry={registry} ready>
        <CommandPalette registry={registry} ui={ui} />
      </QuickActionsProvider>,
    );
  });
  return run;
};

const quickNote = () => host.querySelector<HTMLDialogElement>('dialog[open][data-testid="quick-new-note"]');
const modShiftN = () => key(document.body, { key: "N", ctrlKey: true, shiftKey: true });

test("Mod+Shift+N 与命令面板预选速记收集，取消不创建，停用后移除两项笔记命令", async () => {
  vi.setSystemTime(new Date("2026-12-19T16:30:00Z"));
  const run = await mountNotes();
  await key(document.body, { key: "N", metaKey: true, shiftKey: true, isComposing: true });
  expect(quickNote()).toBeNull();
  await modShiftN();
  expect(quickNote()?.querySelector("select")?.value).toBe("quick-note");
  expect(quickNote()?.querySelector("input")?.value).toBe("2026-12-20 ");
  expect(quickNote()?.querySelector("textarea")).toBeNull();
  expect(document.activeElement).toBe(quickNote()?.querySelector("input"));
  await act(async () => {
    quickNote()!.dispatchEvent(new Event("cancel", { cancelable: true }));
  });
  expect(quickNote()).toBeNull();
  await modK();
  expect(options()).toEqual(expect.arrayContaining(["新建笔记", "速记收集"]));
  await type("速记");
  await key(input(), { key: "Enter" });
  expect(panel()).toBeNull();
  expect(quickNote()?.querySelector("select")?.value).toBe("quick-note");
  await act(async () => {
    quickNote()!.dispatchEvent(new Event("cancel", { cancelable: true }));
  });
  await modK();
  await act(async () => registry.setEnabledPlugins([]));
  expect(options()).not.toContain("速记收集");
  expect(options()).not.toContain("新建笔记");
  await modShiftN();
  expect(quickNote()).toBeNull();
  expect(ui.getState().paletteOpen).toBe(true);
  expect(run).not.toHaveBeenCalled();
  expect(permissions.call).not.toHaveBeenCalled();
});

test.each([
  { selection: "quick-note", template: { template: "quick-note" } },
  { selection: "模板/走访.md", template: { templatePath: "模板/走访.md" } },
])("速记选择 $selection 后只在提交时创建，同名错误保留名称与模板", async ({ selection, template }) => {
  await mountNotes();
  permissions.call.mockRejectedValueOnce(new Error("这个文件夹中已有同名文件"));
  await key(document.body, { key: "n", metaKey: true, shiftKey: true });
  const name = quickNote()!.querySelector("input")!;
  const picker = quickNote()!.querySelector("select")!;
  await act(async () => {
    picker.value = selection;
    picker.dispatchEvent(new Event("change", { bubbles: true }));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "散步路线");
    name.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(permissions.call).not.toHaveBeenCalled();
  await act(async () => {
    quickNote()!
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  expect(permissions.call).toHaveBeenCalledExactlyOnceWith(
    "notes.create",
    { name: "散步路线", ...template },
    { write: true },
  );
  expect(quickNote()?.querySelector('[role="alert"]')?.textContent).toContain("同名");
  expect(quickNote()?.querySelector("input")?.value).toBe("散步路线");
  expect(quickNote()?.querySelector("select")?.value).toBe(selection);
  expect(ui.getState().activeModule).toBe("home");
});

test.each([
  { readOnly: true, create: true },
  { readOnly: false, create: false },
])("资料库或权限限制 %o 时速记无副作用", async (policy) => {
  Object.assign(permissions, policy);
  const run = await mountNotes();
  await modShiftN();
  expect(quickNote()).toBeNull();
  await modK();
  expect(options()).not.toContain("速记收集");
  expect(options()).not.toContain("新建笔记");
  expect(run).not.toHaveBeenCalled();
  expect(permissions.call).not.toHaveBeenCalled();
});

test("Q2-A 初始是放大镜，点击后仅一个居中原生对话框聚焦输入", async () => {
  await mount();
  expect(panel()).toBeNull();
  expect(toggle().getAttribute("aria-expanded")).toBe("false");
  const focus = vi.spyOn(HTMLElement.prototype, "focus");
  try {
    await act(async () => toggle().click());
    expect(focus.mock.contexts).toEqual([input()]);
  } finally {
    focus.mockRestore();
  }
  expect(panel()).not.toBeNull();
  expect(panel()!.getAttribute("role")).toBe("search");
  expect(document.activeElement).toBe(input());
  expect(toggle().getAttribute("aria-expanded")).toBe("true");
  expect(host.querySelectorAll("dialog[open]")).toHaveLength(1);
  expect(panel()!.closest("dialog")).toBe(host.querySelector("dialog[open]"));
  expect(options()).toEqual(["工作台", "邮件"]);
});

test("共享模态搜索控件：按钮、对话框和组合框贯穿键盘与点击的同一条真实焦点路径", async () => {
  await mount();
  const button = toggle();
  expect(button.getAttribute("data-button-layout")).toBe("titlebar-search");
  expect(button.getAttribute("aria-label")).toBe("搜索与命令");
  expect(button.getAttribute("type")).toBe("button");
  expect(panel()).toBeNull();
  await modK();
  const region = panel()!;
  const field = input();
  expect(region.classList.contains("hu-titlebar-search-panel")).toBe(true);
  expect(region.getAttribute("role")).toBe("search");
  expect(region.querySelector(".hu-palette-search > input")).toBe(field);
  expect(field.getAttribute("aria-controls")).toBe(button.getAttribute("aria-controls"));
  expect(document.activeElement).toBe(field);
  await key(field, { key: "Escape", isComposing: true });
  expect(ui.getState().paletteOpen).toBe(true);
  await key(field, { key: "Escape" });
  expect(ui.getState().paletteOpen).toBe(false);
  expect(document.activeElement).toBe(button);
  await act(async () => button.click());
  expect(document.activeElement).toBe(input());
  expect(input().value).toBe("");
});

test("扩展命令重挂后按当前可见清单排序，坏记录和路径不参与", async () => {
  const call = vi.fn(async (name: string) =>
    name === "plugins.commands.list" ? [{ pluginId: "sample", id: "clip", title: "样例命令" }] : { result: "ok" },
  );
  const client = { vaultId: "a", call } as unknown as EngineClient;
  const recent = "huhu.palette.recents";
  localStorage.setItem(
    recent,
    JSON.stringify([
      null,
      "res:secret.md",
      "mod:mail",
      "mod:mail",
      "cmd:../x",
      "cmd:a\\b",
      "cmd:a\0b",
      "cmd:a\u001fb",
      "cmd:a\u007fb",
      "ext::bad",
      "cmd:归档",
    ]),
  );
  registry.setEnabledPlugins(["sample"]);
  await mount(client);
  await modK();
  expect(options()[0]).toBe("邮件");
  const rows = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-testid="palette-item"]'));
  await act(async () => rows.find((el) => el.querySelector("strong")?.textContent === "样例命令")!.click());
  expect(call.mock.calls.filter(([name]) => name === "plugins.commands.run")).toHaveLength(1);
  expect(JSON.parse(localStorage.getItem(recent)!)).toEqual(["ext:sample:clip", "mod:mail", "cmd:归档"]);
  await act(async () => root.render(null));
  await mount(client);
  await modK();
  expect(options()[0]).toBe("样例命令");
  await act(async () => registry.setEnabledPlugins([]));
  expect(options()).toEqual(["邮件", "工作台"]);
});

test("扩展命令等待当前 Vault 的列表，停用时从已打开的搜索面板移除", async () => {
  const call = vi.fn(async (name: string) =>
    name === "plugins.commands.list" ? [{ pluginId: "sample", id: "clip", title: "样例命令" }] : { result: "完成" },
  );
  await mount({ vaultId: "vault-a", call } as unknown as EngineClient);
  await modK();
  expect(call).not.toHaveBeenCalled();
  expect(options()).not.toContain("样例命令");

  await act(async () => registry.setEnabledPlugins(["sample"]));
  expect(call).toHaveBeenCalledWith("plugins.commands.list", {});
  expect(options()).toContain("样例命令");
  const selected = () => {
    const row = host.querySelector<HTMLElement>('[role="option"][aria-selected="true"]')!;
    expect(input().getAttribute("aria-activedescendant")).toBe(row.id);
    expect(row.querySelector("kbd")?.textContent).toBe("Enter");
    return row.querySelector("strong")!.textContent;
  };
  await key(input(), { key: "End" });
  expect(selected()).toBe("样例命令");
  await act(async () => registry.setEnabledPlugins([]));
  expect(options()).not.toContain("样例命令");
  expect(selected()).toBe(options().at(-1));
  await key(input(), { key: "ArrowUp" });
  expect(selected()).toBe(options()[0]);
  expect(call.mock.calls.every(([name]) => name === "plugins.commands.list")).toBe(true);
});

test("命令行提供固定图槽和选中项的 Enter 提示，Esc 回到实际入口", async () => {
  await mount(null);
  const opener = document.body.appendChild(document.createElement("button"));
  try {
    opener.focus();
    await modK(opener);
    const rows = [...host.querySelectorAll<HTMLButtonElement>('[role="listbox"] [role="option"]')];
    expect(rows.map((row) => row.querySelector(".shell-command-icon")?.getAttribute("aria-hidden"))).toEqual([
      "true",
      "true",
    ]);
    const shortcuts = () => rows.map((row) => row.querySelector("kbd")?.textContent);
    expect(shortcuts()).toEqual(["Enter", ""]);
    await key(input(), { key: "ArrowDown" });
    expect(shortcuts()).toEqual(["", "Enter"]);
    await key(input(), { key: "Escape" });
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(opener);
  } finally {
    opener.remove();
  }
});

test("Mod+K 展开、再按收起并把焦点还给放大镜；被模态对话框遮住或在编辑器链接快捷键里时忽略", async () => {
  await mount();
  await modK();
  expect(panel()).not.toBeNull();
  expect(document.activeElement).toBe(input());
  await modK(input());
  expect(panel()).toBeNull();
  expect(document.activeElement).toBe(toggle());

  const dialog = document.body.appendChild(document.createElement("dialog"));
  dialog.setAttribute("open", "");
  await modK();
  expect(panel()).toBeNull();
  dialog.remove();

  const editor = document.body.appendChild(document.createElement("div"));
  editor.setAttribute("data-editor-link-shortcut", "");
  editor.innerHTML = '<div class="ProseMirror" contenteditable="true"></div>';
  await modK(editor.querySelector(".ProseMirror")!);
  expect(panel()).toBeNull();
  editor.remove();

  await key(document.body, { key: "k", ctrlKey: true, isComposing: true });
  expect(panel()).toBeNull();
});

test("Esc 收起并恢复放大镜焦点；输入法合成中的 Esc 和 Enter 都留给输入法", async () => {
  await mount();
  await modK();
  await type("邮");
  await key(input(), { key: "Enter", isComposing: true });
  await key(input(), { key: "Enter", keyCode: 229 });
  expect(ui.getState().activeModule).toBe("home");
  await key(input(), { key: "Escape", isComposing: true });
  await key(input(), { key: "Escape", keyCode: 229 });
  expect(panel()).not.toBeNull();

  await key(input(), { key: "Escape" });
  expect(panel()).toBeNull();
  expect(document.activeElement).toBe(toggle());
});

test("↑↓ 选择，Enter 打开对应模块；执行后收起且不把焦点留在 body 之外的旧位置", async () => {
  await mount();
  await modK();
  await key(input(), { key: "ArrowDown" });
  expect(host.querySelector('[role="option"][aria-selected="true"] strong')!.textContent).toBe("邮件");
  await key(input(), { key: "Enter" });
  expect(ui.getState().activeModule).toBe("mail");
  expect(panel()).toBeNull();
  expect(ui.getState().paletteOpen).toBe(false);
});

test("点击外部或焦点离开时干净收起，重新展开没有残留查询与高亮", async () => {
  await mount();
  await modK();
  await type("邮");
  await key(input(), { key: "ArrowDown" });
  const outside = document.body.appendChild(document.createElement("button"));
  await act(async () => void outside.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })));
  expect(panel()).toBeNull();
  expect(document.activeElement).not.toBe(toggle());

  await modK();
  expect(input().value).toBe("");
  expect(host.querySelector('[role="option"][aria-selected="true"] strong')!.textContent).toBe("工作台");

  await act(async () => {
    outside.focus();
    input().dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: outside }));
  });
  expect(panel()).toBeNull();
  outside.remove();
});

test("旧查询的晚到响应不会改写新查询的结果，并且旧请求被中止", async () => {
  await mount();
  await modK();
  await type("蜻蜓");
  await debounce();
  expect(pending.map((request) => request.query)).toEqual(["蜻蜓"]);
  await type("蜻蜓观察");
  expect(pending[0]!.signal.aborted).toBe(true);
  await debounce();
  expect(pending.map((request) => request.query)).toEqual(["蜻蜓", "蜻蜓观察"]);

  await act(async () => pending[1]!.resolve([{ path: "notes/new.md", kind: "note", title: "新的命中" }]));
  expect(options()).toContain("新的命中");
  await act(async () => pending[0]!.resolve([{ path: "notes/old.md", kind: "note", title: "旧的命中" }]));
  expect(options()).toContain("新的命中");
  expect(options()).not.toContain("旧的命中");
});

test("单字中文搜索保留上一轮命中，且旧项在新请求完成前无法打开", async () => {
  await mount();
  await modK();
  await type("税");
  await debounce();
  expect(pending.map((request) => request.query)).toEqual(["税"]);
  await act(async () => pending[0]!.resolve([{ path: "税.md", kind: "note", title: "税表" }]));

  await type("税务");
  const stale = [...host.querySelectorAll<HTMLButtonElement>('[role="option"]')].find((row) =>
    row.textContent?.includes("税表"),
  )!;
  expect(stale.getAttribute("aria-disabled")).toBe("true");
  await act(async () => stale.click());
  expect(opened).toEqual([]);
  expect(panel()).not.toBeNull();
  await debounce();
  await act(async () => pending[1]!.resolve([{ path: "新税.md", kind: "note", title: "税务明细" }]));
  expect(options()).toEqual(["税务明细"]);
});

test("切换 Vault 的客户端后，旧 Vault 的响应被丢弃；关闭后迟到响应也不出现", async () => {
  const first = clientNamed("vault-a");
  await mount(first);
  await modK();
  await type("档案");
  await debounce();
  expect(pending).toHaveLength(1);

  await mount(clientNamed("vault-b"));
  await act(async () => pending[0]!.resolve([{ path: "a/old.md", kind: "note", title: "旧库命中" }]));
  expect(options()).not.toContain("旧库命中");

  await type("档案库");
  await debounce();
  await key(input(), { key: "Escape" });
  await act(async () => pending.at(-1)!.resolve([{ path: "b/late.md", kind: "note", title: "迟到命中" }]));
  expect(panel()).toBeNull();
  await modK();
  expect(options()).not.toContain("迟到命中");
  expect(input().value).toBe("");
});

test("选中命中项交给 onOpenResult，并随之收起", async () => {
  await mount();
  await modK();
  await type("观察");
  await debounce();
  const result: PaletteSearchHit = {
    path: ".huhu/tasks/items/renamed.md",
    kind: "task",
    id: "task-by-identity",
    title: "蜻蜓观察",
  };
  await act(async () => pending[0]!.resolve([result]));
  const hit = [...host.querySelectorAll<HTMLElement>('[data-testid="palette-item"]')].find((item) =>
    item.textContent?.includes("蜻蜓观察"),
  )!;
  await act(() => hit.focus());
  expect(panel()).not.toBeNull();
  await act(async () => hit.click());
  expect(opened).toEqual([result]);
  expect(panel()).toBeNull();
});

test("扩展返回空清单时保留已有排序和当前键盘选择", async () => {
  let release!: (items: unknown[]) => void;
  const call = vi.fn((name: string) =>
    name === "plugins.commands.list" ? new Promise((resolve) => (release = resolve)) : Promise.resolve([]),
  );
  registry.setEnabledPlugins(["demo"]);
  await mount({ vaultId: "empty", call } as unknown as EngineClient);
  await modK();
  expect(call).toHaveBeenCalledWith("plugins.commands.list", {});
  await key(input(), { key: "ArrowDown" });
  const selected = input().getAttribute("aria-activedescendant");
  expect(selected).toBeTruthy();
  const rank = vi.spyOn(paletteModel, "rankItems");
  try {
    await act(async () => release([]));
    expect(input().getAttribute("aria-activedescendant")).toBe(selected);
    expect(rank).not.toHaveBeenCalled();
    await type("邮");
    expect(options()).toEqual(["邮件"]);
    expect(rank).toHaveBeenCalled();
  } finally {
    rank.mockRestore();
  }
});

test("没有扩展和远端命中时，移动选中项复用排序，修改查询仍更新候选", async () => {
  await mount(null);
  await modK();
  const rank = vi.spyOn(paletteModel, "rankItems");
  try {
    await key(input(), { key: "ArrowDown" });
    expect(host.querySelector('[role="option"][aria-selected="true"] strong')?.textContent).toBe("邮件");
    expect(rank).not.toHaveBeenCalled();
    await type("邮");
    expect(rank).toHaveBeenCalled();
    expect(options()).toEqual(["邮件"]);
  } finally {
    rank.mockRestore();
  }
});

test("键盘移动选中项会把它滚进可视区（nearest），鼠标悬停不触发", async () => {
  const scroll = vi.fn();
  Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, writable: true, value: scroll });
  try {
    await mount();
    await modK();
    scroll.mockClear();
    await key(input(), { key: "ArrowDown" });
    expect(scroll).toHaveBeenLastCalledWith({ block: "nearest" });
    expect((scroll.mock.contexts.at(-1) as HTMLElement).id).toBe(input().getAttribute("aria-activedescendant"));
    await key(input(), { key: "End" });
    expect((scroll.mock.contexts.at(-1) as HTMLElement).id).toBe(input().getAttribute("aria-activedescendant"));
    await key(input(), { key: "Home" });
    expect(scroll).toHaveBeenLastCalledWith({ block: "nearest" });
    scroll.mockClear();
    await act(
      async () =>
        void host.querySelectorAll("[role=option]")[1]!.dispatchEvent(new MouseEvent("pointermove", { bubbles: true })),
    );
    expect(scroll).not.toHaveBeenCalled();
  } finally {
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  }
});

test("换了客户端：旧端点的扩展命令立刻消失，新清单回来之前不显示", async () => {
  const extension = { pluginId: "demo", id: "run", title: "旧端点命令" };
  const first = {
    vaultId: "vault-a",
    call: vi.fn(async (method: string) => (method === "plugins.commands.list" ? [extension] : [])),
  } as unknown as EngineClient;
  let release!: (value: unknown[]) => void;
  const second = {
    vaultId: "vault-b",
    call: vi.fn((method: string) =>
      method === "plugins.commands.list" ? new Promise((resolve) => (release = resolve)) : Promise.resolve([]),
    ),
  } as unknown as EngineClient;
  registry.setEnabledPlugins(["demo"]);
  await mount(first);
  await modK();
  expect(options()).toContain("旧端点命令");
  await act(async () => registry.setEnabledPlugins("pending"));
  await mount(second);
  expect(options()).not.toContain("旧端点命令");
  await act(async () => registry.setEnabledPlugins(["demo"]));
  await act(async () => release([]));
  expect(options()).not.toContain("旧端点命令");
});

test("Q2-A 原生命令面板只让命令进入 >，空前缀保留可执行项，撤下插件同时撤下命令", async () => {
  const run = vi.fn();
  registry.register({ commands: [{ id: "demo.collect", plugin: "demo", title: "录入样本", run }] });
  registry.setEnabledPlugins(["demo"]);
  await mount();
  await modK();
  const modal = panel()?.closest("dialog");
  expect(modal?.open).toBe(true);
  await type(">");
  expect(options()).toEqual(["录入样本"]);
  await type(">录入");
  expect(options()).toEqual(["录入样本"]);
  expect(host.querySelector("mark")?.textContent).toBe("录入");
  await debounce();
  expect(pending).toHaveLength(0);
  await act(async () => registry.setEnabledPlugins([]));
  expect(options()).toEqual([]);
  await key(input(), { key: "Enter" });
  expect(run).not.toHaveBeenCalled();
});
test("Q2-A @ 分组、字面转义、输入法和保留上次命中时的可见进度", async () => {
  registry.register({ modules: [{ ...module("notes", "知识库"), plugin: "notes" }] });
  registry.setEnabledPlugins(["notes"]);
  await mount();
  await modK();
  await type("@税");
  await debounce();
  expect(pending[0]?.query).toBe("税");
  await act(async () =>
    pending[0]!.resolve([
      { kind: "task", path: "bad", title: "无关任务" },
      { kind: "note", path: "税.md", title: "税单" },
    ]),
  );
  expect(options()).toEqual(["税单"]);
  await type("@税表");
  expect(host.querySelector('[role="progressbar"]')).not.toBeNull();
  await debounce();
  await act(async () => registry.setEnabledPlugins([]));
  expect(options()).not.toContain("税单");
  expect(pending[1]?.signal.aborted).toBe(true);
  await act(async () => pending[1]!.resolve([{ kind: "note", path: "税表.md", title: "撤权后的税表" }]));
  expect(options()).not.toContain("撤权后的税表");
  await act(async () => registry.setEnabledPlugins(["notes"]));
  for (const term of ['"@甲"', " @甲"]) {
    await type(term);
    await debounce();
    expect(pending.at(-1)?.query).toBe("@甲");
  }
});
test("Q2-A 标签仅查当前可见标签，失败可在面板内重试，: 默认项只列未完成任务与模块", async () => {
  registry.register({ modules: [module("notes", "知识库"), module("tasks", "任务")] });
  registry.setEnabledPlugins(["notes", "tasks"]);
  let fetches = 0;
  const call = vi.fn(async (method: string) => {
    if (method === "notes.tags") {
      if (!fetches++) throw new Error("内部错误");
      return [
        { tag: "乙", count: 1 },
        { tag: "甲", count: 7 },
      ];
    }
    if (method === "tasks.picker")
      return {
        choices: [
          { id: "1", title: "待办甲", status: "open" },
          { id: "2", title: "结束乙", status: "done" },
        ],
        nextCursor: null,
      };
    return [];
  });
  await mount({ vaultId: "测试", call } as unknown as EngineClient);
  await modK();
  await type("#");
  await debounce();
  const retry = host.querySelector<HTMLButtonElement>('[data-testid="palette-retry"]');
  expect(retry).not.toBeNull();
  await act(async () => retry!.click());
  await debounce();
  expect(options()).toEqual(["#甲", "#乙"]);
  await type("#乙");
  await debounce();
  expect(options()).toEqual(["#乙"]);
  await type(":");
  await debounce();
  expect(options()).toContain("待办甲");
  expect(options()).toContain("任务");
  expect(options()).not.toContain("结束乙");
  expect(call.mock.calls.some(([method]) => method === "vault.search")).toBe(false);
});

test("Q2-A 同一连接失权限立即清掉旧项，不调用已撤下能力，行内重试请求重读权限", async () => {
  const client = clientNamed("x");
  const refreshAccess = vi.fn();
  registry.register({ modules: [module("notes", "知识库")] });
  const mountWith = (names: string[]) =>
    act(async () => {
      root.render(
        <CommandPalette
          registry={registry}
          ui={ui}
          client={client}
          capabilities={new Set(names)}
          refreshAccess={refreshAccess}
        />,
      );
    });
  await mountWith(["notes.read", "vault.search"]);
  await modK();
  await type("@文");
  await debounce();
  await act(async () => pending[0]!.resolve([{ kind: "note", path: "文章.md", title: "文章" }]));
  expect(options()).toEqual(["文章"]);
  await type("@文件");
  await debounce();
  await mountWith(["notes.read"]);
  expect(options()).toEqual([]);
  expect(pending[1]?.signal.aborted).toBe(true);
  await act(async () => pending[1]!.resolve([{ kind: "note", path: "文件.md", title: "文件" }]));
  await debounce();
  expect(options()).toEqual([]);
  expect(pending).toHaveLength(2);
  await act(async () => host.querySelector<HTMLButtonElement>('[data-testid="palette-retry"]')!.click());
  expect(refreshAccess).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(input());
});
