// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { MotionProvider } from "@huhu/ui";
import { EngineProvider, queryKey, useQueryClient } from "@huhu/workbench";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { URL as FileURL } from "node:url";
import type { RichEditorPort } from "@huhu/editor/rich";
import { act, useEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ArchiveBrowser } from "../src/ui/archives/ArchiveBrowser.js";
import { ArchiveView } from "../src/ui/archives/ArchivesViews.js";
import { ArchiveNavigationContext, remapArchiveType, type ArchiveNavigation } from "../src/ui/archives/typeChange.js";
import { documentSessions } from "../src/ui/documents/useDocumentSession.js";
import { activeTab, tabFilePath, tabKey } from "../src/ui/tabs/docTabs.js";
import {
  archiveRecordTab,
  archiveTypeTab,
  createShellState,
  fileTab,
  shellReducer,
} from "../src/ui/tabs/shellState.js";
import { DocumentSession } from "../src/ui/documents/DocumentSession.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const ok = (data: unknown) => Response.json({ ok: true, data });
const fail = (message: string, code = "INTERNAL") => Response.json({ ok: false, error: { code, message } });
const TYPE = ".huhu/notes/archives/通讯录/";
const record = (name: string, phone: string) => ({
  path: TYPE + name + "/",
  name,
  type: TYPE,
  updatedAt: "2026-01-02T03:04:05Z",
  fields: { 电话: phone },
  invalidFields: [],
  version: "v1",
  deletionRevision: `dir-${phone}`,
});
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
const animate = vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => ({
  finished: Promise.resolve(),
  cancel() {},
  finish() {},
}));
const opened = vi.fn();
const removed = vi.fn();
let serial = 0;
let socket: WebSocket;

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
      constructor() {
        socket = this as unknown as WebSocket;
      }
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
  handlers = {
    "archives.types.list": () => ok([type]),
    "archives.list": (input) => ok(contacts.filter((item) => !input.query || item.name.includes(String(input.query)))),
  };
  opened.mockClear();
  removed.mockClear();
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    if (String(_url) === "http://archive-browser.test/api/v1/capabilities?view=names")
      return Promise.resolve(Response.json([{ name: "notes.save" }]));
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

function Harness({ initial = null, navigation }: { initial?: string | null; navigation: ArchiveNavigation }) {
  const [open, setOpen] = useState<string | null>(initial);
  return (
    <ArchiveBrowser
      typePath={TYPE}
      navigation={navigation}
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
async function mount(initial: string | null = null, navigation = openArchiveTabs(vault())) {
  const id = navigation.shell.tabs.vaultId;
  await act(async () =>
    root.render(
      <MotionProvider preference={preference}>
        <EngineProvider
          endpoint={{
            baseUrl: "http://archive-browser.test",
            vaultId: id,
            host: {
              kind: "browser" as const,
              sessionId: "test-session",
              draftScopeId: "test-draft-scope",
              generation: "test-generation",
            },
          }}
        >
          <Harness initial={initial} navigation={navigation} />
        </EngineProvider>
      </MotionProvider>,
    ),
  );
  await waitFor(() => expect(rowButtons().length).toBeGreaterThan(0));
  return id;
}
const archiveChange = (vaultId: string, path: string, op: "updated" | "deleted") =>
  act(async () =>
    socket.onmessage?.(
      new MessageEvent("message", {
        data: JSON.stringify({
          seq: 1,
          type: "entity.changed",
          vaultId,
          payload: { kind: "archive", id: path, path, op },
        }),
      }),
    ),
  );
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
const buttonNamed = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.getAttribute("aria-label") === name || item.textContent?.trim() === name,
  )!;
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
  await click(buttonNamed("删除 " + name));
}
const dialog = () => document.querySelector<HTMLDialogElement>("dialog[open]");

function openArchiveTabs(id: string) {
  let shell = createShellState(id);
  const typeTab = archiveTypeTab(id, TYPE)!;
  for (const tab of [
    typeTab,
    archiveRecordTab(id, TYPE + "张三/")!,
    archiveRecordTab(id, TYPE + "李四/")!,
    fileTab(id, TYPE + "张三/index.md", "source"),
    fileTab(id, TYPE + "张三/校样/跟进.md"),
    fileTab(id, ".huhu/notes/archives/通讯录副本/张三/index.md"),
  ])
    shell = shellReducer(shell, { type: "open", tab });
  shell = shellReducer(shell, { type: "open", tab: typeTab });
  shell = shellReducer(shell, {
    type: "sidebar",
    action: { type: "expand", path: ".huhu/notes/archives/通讯录", context: "archives", open: true },
  });
  const navigation: ArchiveNavigation = {
    get shell() {
      return shell;
    },
    vaultRef: { current: id },
    dispatch(action) {
      shell = shellReducer(shell, action);
    },
    holdOpenPaths: async (_from, move) => move(),
    remapSelected(from, to) {
      shell = shellReducer(shell, { type: "remap", from, to });
    },
  };
  return navigation;
}

test("U04 类型改名按回执重映射全部标签，未保存或写入失败时保留表单和原位置", async () => {
  preference = "reduced";
  const id = vault();
  const navigation = openArchiveTabs(id);
  const before = navigation.shell;
  const hold = vi.spyOn(navigation, "holdOpenPaths");
  const flushPaths = vi.spyOn(documentSessions, "flushPaths").mockResolvedValueOnce(false).mockResolvedValue(true);
  handlers["archives.types.save"] = () => fail("模板写入失败");
  await mount(null, navigation);
  await click(container.querySelector('[data-testid="archive-edit-fields"]')!);
  const name = dialog()!.querySelector<HTMLInputElement>('input[aria-label="类型名称"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "联系人");
    name.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const submit = () => click(dialog()!.querySelector('[data-testid="archive-category-save"]')!);
  await submit();
  await waitFor(() => expect(dialog()?.textContent).toContain("未能保存"));
  expect(flushPaths).toHaveBeenCalledWith(id, [".huhu/notes/archives/通讯录"]);
  expect(calls.some(({ capability }) => capability === "archives.types.save")).toBe(false);
  await submit();
  await waitFor(() => expect(dialog()?.textContent).toContain("模板写入失败"));
  expect(name.value).toBe("联系人");
  expect(navigation.shell).toBe(before);
  handlers["archives.types.save"] = () =>
    ok({ ...type, name: "联系人-1234", path: ".huhu/notes/archives/联系人-1234/" });
  await submit();
  await waitFor(() =>
    expect(activeTab(navigation.shell.tabs)).toEqual(archiveTypeTab(id, ".huhu/notes/archives/联系人-1234")),
  );
  expect(hold).toHaveBeenCalledTimes(3);
  expect(opened).not.toHaveBeenCalled();
  expect(navigation.shell.tabs.tabs.map(tabFilePath)).toEqual([
    null,
    ".huhu/notes/archives/联系人-1234/张三/index.md",
    ".huhu/notes/archives/联系人-1234/李四/index.md",
    ".huhu/notes/archives/联系人-1234/张三/index.md",
    ".huhu/notes/archives/联系人-1234/张三/校样/跟进.md",
    ".huhu/notes/archives/通讯录副本/张三/index.md",
  ]);
  expect(navigation.shell.tabs.tabs[3]).toMatchObject({ view: "source" });
  expect(navigation.shell.sidebar.views.archives.expanded).toEqual([".huhu/notes/archives/联系人-1234"]);
});

test("U04 从记录详情改名时不会重开已经关闭的类型标签", () => {
  const id = vault();
  const navigation = openArchiveTabs(id);
  navigation.dispatch({ type: "open", tab: archiveRecordTab(id, TYPE + "张三/")! });
  navigation.dispatch({ type: "close", key: tabKey(archiveTypeTab(id, TYPE)!) });
  const count = navigation.shell.tabs.tabs.length;
  remapArchiveType(navigation, ".huhu/notes/archives/通讯录", ".huhu/notes/archives/同事");
  expect(navigation.shell.tabs.tabs).toHaveLength(count);
  expect(navigation.shell.tabs.tabs.every((tab) => tabFilePath(tab) !== null)).toBe(true);
  expect(activeTab(navigation.shell.tabs)).toEqual(archiveRecordTab(id, ".huhu/notes/archives/同事/张三"));
});

test("U04 类型改名保留当前记录，切库后丢弃迟到回执", () => {
  const id = vault();
  const navigation = openArchiveTabs(id);
  navigation.dispatch({ type: "open", tab: archiveRecordTab(id, TYPE + "李四/")! });
  remapArchiveType(navigation, ".huhu/notes/archives/通讯录", ".huhu/notes/archives/同事");
  expect(activeTab(navigation.shell.tabs)).toEqual(archiveRecordTab(id, ".huhu/notes/archives/同事/李四"));
  const before = navigation.shell;
  remapArchiveType(
    { ...navigation, vaultRef: { current: vault() } },
    ".huhu/notes/archives/同事",
    ".huhu/notes/archives/朋友",
  );
  expect(navigation.shell).toBe(before);
});

test("行上的删除先进入确认：焦点在取消，取消后行与对象都保留", async () => {
  await mount();
  await askDelete("张三");
  expect(dialog()?.textContent).toContain("张三");
  expect(document.activeElement?.textContent?.trim()).toBe("取消");
  await click(buttonNamed("取消"));
  await flush();
  expect(calls.some((call) => call.capability === "archives.delete")).toBe(false);
  expect(row("张三")).toBeTruthy();
  expect(row("张三").closest("[inert]")).toBeNull();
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
  expect(row("张三").closest("[inert]")).toBeNull();
  expect(container.querySelector("[data-collapsing]")).toBeNull();
  expect(removed).not.toHaveBeenCalled();
});

test("回收站不可用：只进入永久删除确认，行保持", async () => {
  handlers["archives.delete"] = () =>
    ok({
      status: "confirm-permanent",
      path: TYPE + "张三/",
      revision: "r1",
      token: "3f6c2d0e-4f2e-4e0e-9d2a-1a2b3c4d5e6f",
    });
  await mount();
  await askDelete("张三");
  await click(document.querySelector('[data-testid="archive-row-delete-confirm"]')!);
  await flush();
  expect(dialog()?.textContent).toContain("永久删除");
  expect(row("张三")).toBeTruthy();
  expect(row("张三").closest("[inert]")).toBeNull();
  expect(container.querySelector("[data-collapsing]")).toBeNull();
});

// Exercise the real ArchiveView → BodyEditor → DocumentSession path with a controllable IME port.
const preload = vi.hoisted(() => vi.fn<(locale: string) => Promise<void>>(() => Promise.resolve()));
vi.mock("@huhu/editor/locale-preload", () => ({ preloadKnowledgeLocale: preload }));
vi.mock("@huhu/editor/rich", () => ({
  CompactMarkdownView({ value, locale }: { value: string; locale?: string | null }) {
    return (
      <div data-testid="archive-body-read" data-locale={locale}>
        {value}
      </div>
    );
  },
  CompactMarkdownInput({
    value,
    locale,
    onChange,
    onPort,
  }: {
    value: string;
    locale?: string | null;
    onChange(text: string): void;
    onPort(port: Pick<RichEditorPort, "flush" | "isComposing" | "onCompositionSettled"> | null): void;
  }) {
    const composing = useRef(false);
    const settled = useRef(new Set<() => void>());
    useEffect(() => {
      onPort({
        flush: async () => {},
        isComposing: () => composing.current,
        onCompositionSettled(listener) {
          settled.current.add(listener);
          return () => settled.current.delete(listener);
        },
      });
      return () => onPort(null);
    }, [onPort]);
    return (
      <textarea
        data-locale={locale === null ? "waiting" : locale}
        defaultValue={value}
        onInput={(event) => onChange(event.currentTarget.value)}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
          for (const listener of settled.current) listener();
        }}
      />
    );
  },
}));

let recordQueries: ReturnType<typeof useQueryClient>;
function LiveRecord(props: Omit<ComponentProps<typeof ArchiveView>, "snapshot">) {
  const queries = useQueryClient();
  useEffect(() => {
    recordQueries = queries;
  }, [queries]);
  const snapshot = useSyncExternalStore(props.session.subscribe, props.session.getSnapshot);
  return <ArchiveView {...props} snapshot={snapshot} />;
}

async function mountRecord(session: DocumentSession, autosave = true) {
  const id = session.id.vaultId;
  handlers["vault.info"] ??= () => ok({ id, view: "metadata", readOnly: false });
  const original = contacts[0]!;
  const noop = () => undefined;
  await act(async () => {
    root.render(
      <EngineProvider
        endpoint={{
          baseUrl: "http://archive-browser.test",
          vaultId: id,
          host: {
            kind: "browser" as const,
            sessionId: "test-session",
            draftScopeId: "test-draft-scope",
            generation: "test-generation",
          },
        }}
      >
        <ArchiveNavigationContext.Provider value={openArchiveTabs(id)}>
          <LiveRecord
            path={original.path}
            directory={{ path: "", expanded: [], navigate: noop, open: noop, rename: noop, remove: noop }}
            session={session}
            autosave={autosave}
            onOpenType={noop}
            onOpenFile={noop}
            onOpenFolder={noop}
            onGone={removed}
          />
        </ArchiveNavigationContext.Provider>
      </EngineProvider>,
    );
  });
  await waitFor(() => expect(container.querySelector("h2")?.textContent).toBe(original.name));
}

test("档案正文等到英文设置，切换只读和语言后保留编辑稿并保存原字段和新正文", async () => {
  const settings = Promise.withResolvers<Response>();
  handlers["settings.get"] = () => settings.promise;
  preload.mockClear();
  const id = vault();
  const original = contacts[0]!;
  const path = original.path + "index.md";
  const header = '---\n电话: "123"\n---\n\n';
  const writes: unknown[] = [];
  const session = new DocumentSession({
    id: { vaultId: id, path, epoch: 1 },
    pollMs: 0,
    autosave: () => false,
    engine: {
      async call<T>(name: string, input: unknown): Promise<T> {
        if (name === "notes.read") return { path, text: header + "原文", version: "v1" } as T;
        if (name === "notes.draft.get") return null as T;
        if (name === "notes.save") {
          writes.push(input);
          return { version: "v2" } as T;
        }
        throw new Error(name);
      },
    },
  });
  try {
    await session.load();
    handlers["archives.read"] = () => ok({ ...original, undefinedFields: [], files: [], outgoing: [], backlinks: [] });
    await mountRecord(session, false);
    const input = () => container.querySelector<HTMLTextAreaElement>('[data-testid="archive-body"] textarea');
    const save = () => container.querySelector<HTMLButtonElement>('[data-testid="archive-save"]')!;
    const setReadOnly = (readOnly: boolean) => {
      recordQueries.setQueryData(queryKey(id, "vault.info", { view: "metadata" }), { id, view: "metadata", readOnly });
    };
    await waitFor(() => expect(input()?.dataset.locale).toBe("waiting"));
    expect(preload).not.toHaveBeenCalled();
    await act(async () => settings.resolve(ok({ editor: { knowledgeLocale: "en" } })));
    await waitFor(() => expect(input()?.dataset.locale).toBe("en"));
    expect(preload).toHaveBeenCalledExactlyOnceWith("en");
    expect(input()?.value).toBe("原文");
    await act(async () => {
      input()!.value = "活动编辑稿";
      input()!.dispatchEvent(new Event("input", { bubbles: true }));
      setReadOnly(true);
    });
    await waitFor(() => {
      expect(input()).toBeNull();
      expect(container.querySelector('[data-testid="archive-body-read"][data-locale="en"]')?.textContent).toBe(
        "活动编辑稿",
      );
      expect(save().disabled).toBe(true);
    });
    await click(save());
    expect(writes).toEqual([]);
    await act(async () => setReadOnly(false));
    await waitFor(() => expect(input()?.value).toBe("活动编辑稿"));
    const draft = input();
    await act(async () => {
      recordQueries.setQueryData(queryKey(id, "settings.get", {}), { editor: { knowledgeLocale: "zh-Hans" } });
    });
    await waitFor(() => expect(input()?.dataset.locale).toBe("zh-Hans"));
    expect(input()).toBe(draft);
    expect(input()?.value).toBe("活动编辑稿");
    expect(writes).toEqual([]);
    await click(save());
    await waitFor(() =>
      expect(writes).toEqual([expect.objectContaining({ path, text: header + "活动编辑稿", expectedVersion: "v1" })]),
    );
  } finally {
    await act(async () => root.render(null));
    await session.dispose();
  }
});

test("档案正文组合中会话同步但不写盘，取消无写入，确认仅保存最终正文与原有字段", async () => {
  const id = vault();
  const original = contacts[0]!;
  const path = original.path + "index.md";
  const header = '---\n电话: "123"\n---\n\n';
  const baseline = header + "base";
  const writes: unknown[] = [];
  const session = new DocumentSession({
    id: { vaultId: id, path, epoch: 1 },
    pollMs: 0,
    engine: {
      async call<T>(name: string, input: unknown): Promise<T> {
        if (name === "notes.read") return { path, text: baseline, version: "v1" } as T;
        if (name === "notes.save") {
          writes.push(input);
          return { version: "v2" } as T;
        }
        if (name === "notes.draft.get") return null as T;
        throw new Error(name);
      },
    },
  });
  await session.load();
  handlers["archives.read"] = () => ok({ ...original, undefinedFields: [], files: [], outgoing: [], backlinks: [] });
  await mountRecord(session);
  const body = () => container.querySelector<HTMLTextAreaElement>('[data-testid="archive-body"] textarea');
  await waitFor(() => expect(body()?.value).toBe("base"));
  const field = body()!;
  const compose = (type: string) =>
    act(() => {
      field.dispatchEvent(new CompositionEvent(type, { bubbles: true }));
    });
  const change = (text: string) =>
    act(() => {
      field.value = text;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      expect(session.currentText()).toBe(header + text);
    });
  vi.useFakeTimers();
  try {
    for (const finalText of ["base", "base你"]) {
      compose("compositionstart");
      change("base-ni");
      await vi.advanceTimersByTimeAsync(1000);
      expect(writes).toEqual([]);
      change(finalText);
      // Force the timer to expire while still composing. Only the settlement notification may resume autosave.
      await vi.advanceTimersByTimeAsync(1000);
      expect(writes).toEqual([]);
      compose("compositionend");
      await vi.advanceTimersByTimeAsync(1000);
      if (finalText === "base") expect(writes).toEqual([]);
    }
    expect(writes).toEqual([expect.objectContaining({ path, expectedVersion: "v1", text: header + "base你" })]);
    expect(session.getSnapshot().state).toBe("saved");
  } finally {
    vi.useRealTimers();
    await act(async () => root.render(null));
    await session.dispose();
  }
});

test.each(["列表", "详情"])("%s确认绑定打开时展示的档案，查询刷新后仍提交原修订", async (entry) => {
  const original = contacts[0]!;
  const replacement = record(original.name, "789");
  let id: string;
  if (entry === "列表") {
    id = await mount();
    await askDelete(original.name);
  } else {
    id = vault();
    handlers["archives.read"] = () => ok({ ...original, undefinedFields: [], files: [], outgoing: [], backlinks: [] });
    const session = new DocumentSession({
      id: { vaultId: id, path: original.path + "index.md", epoch: 1 },
      engine: { call: vi.fn() },
    });
    await mountRecord(session);
    await click(buttonNamed("删除档案"));
  }

  handlers["archives.list"] = () => ok([replacement, contacts[1]]);
  handlers["archives.read"] = () => ok({ ...replacement, undefinedFields: [], files: [], outgoing: [], backlinks: [] });
  handlers["archives.delete"] = (input) =>
    input.expectedVersion === replacement.deletionRevision
      ? ok({ status: "removed" })
      : fail("档案已变化，请关闭对话框并重新确认删除", "VERSION_CONFLICT");
  const replacementVisible = () => {
    if (entry === "详情") expect(container.querySelector('[data-testid="archive-fields"] dd')?.textContent).toBe("789");
    else expect(row(original.name).textContent).toContain("789");
  };
  await archiveChange(id, original.path, "updated");
  await waitFor(replacementVisible);
  await click(document.querySelector('dialog[open] [data-testid$="delete-confirm"]')!);
  await waitFor(() => expect(dialog()?.textContent).toContain("重新确认删除"));
  expect(calls.filter(({ capability }) => capability === "archives.delete")).toEqual([
    { capability: "archives.delete", input: { path: original.path, expectedVersion: original.deletionRevision } },
  ]);
  expect(removed).not.toHaveBeenCalled();
  replacementVisible();
});

test("收到 removed 回执后才收起：先标记收起，动画结束后卸载并把焦点交给相邻行", async () => {
  const pending: (() => void)[] = [];
  animate.mockImplementation(
    () => ({ finished: new Promise<void>((resolve) => pending.push(resolve)), cancel() {}, finish() {} }) as never,
  );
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

test("档案变化事件先刷新列表、回执后到：原行保持位置并在成功后完成收缩和回焦", async () => {
  const pending = Promise.withResolvers<Response>();
  const collapse = Promise.withResolvers<void>();
  const dialogExit = Promise.withResolvers<void>();
  const startCollapse = vi.fn();
  HTMLElement.prototype.animate = function (frames) {
    let finished: Promise<void> = Promise.resolve();
    if (this instanceof HTMLDialogElement && this.hasAttribute("data-closing")) finished = dialogExit.promise;
    if (this.hasAttribute("data-collapse-detached")) {
      startCollapse(frames);
      finished = collapse.promise;
    }
    return { finished, cancel() {}, finish() {} } as unknown as Animation;
  };
  handlers["archives.delete"] = () => pending.promise;
  const id = await mount();
  const original = row("张三");
  await askDelete("张三");
  await click(document.querySelector('[data-testid="archive-row-delete-confirm"]')!);
  await waitFor(() => expect(calls.some(({ capability }) => capability === "archives.delete")).toBe(true));
  handlers["archives.list"] = () => ok([record("李四", "987")]);
  await archiveChange(id, contacts[0]!.path, "deleted");
  await waitFor(() => expect(row("李四").textContent).toContain("987"));
  expect(rowButtons()).toEqual([original, row("李四")]);
  expect(original.closest("[inert]")).not.toBeNull();
  expect(startCollapse).not.toHaveBeenCalled();

  await act(async () => pending.resolve(ok({ status: "removed", path: contacts[0]!.path, disposition: "trash" })));
  expect(startCollapse).toHaveBeenCalledExactlyOnceWith([
    expect.objectContaining({ translate: expect.any(String), scale: "1 1", opacity: 1 }),
    expect.objectContaining({ translate: expect.any(String), scale: "1 0", opacity: 0 }),
  ]);
  expect(original.closest("[data-collapse-detached]")).not.toBeNull();
  expect(rowButtons()[0]).toBe(original);
  await act(async () => collapse.resolve());
  expect(rowButtons()).toEqual([row("李四")]);
  expect(document.activeElement).not.toBe(row("李四"));
  await act(async () => dialogExit.resolve());
  expect(document.activeElement).toBe(row("李四"));
  expect(removed).toHaveBeenCalledExactlyOnceWith(contacts[0]!.path);
});

test("减少动效：回执之后行直接移除", async () => {
  preference = "reduced";
  handlers["archives.list"] = () => ok([contacts[0]]);
  handlers["archives.delete"] = () => ok({ status: "removed", path: TYPE + "张三/", disposition: "trash" });
  await mount();
  await askDelete("张三");
  await click(document.querySelector('[data-testid="archive-row-delete-confirm"]')!);
  await waitFor(() => expect(rowButtons()).toHaveLength(0));
  expect(document.activeElement).toBe(container.querySelector('input[aria-label="搜索档案"]'));
  for (const [frames, timing] of animate.mock.calls) {
    expect(timing.duration).toBe(80);
    for (const frame of frames) expect(Object.keys(frame)).toEqual(["opacity"]);
  }
});

test.each([
  ["可写", false],
  ["只读", true],
] as const)("%s档案以真实能力目录与资料库状态决定字段操作，保留异常和未知字段且不写入", async (_mode, readOnly) => {
  const original = contacts[0]!;
  const sessionCalls: { name: string; write: boolean }[] = [];
  const engineCalls: { name: string; write: boolean }[] = [];
  const discoveryReads: { method: string; names: string[] }[] = [];
  const previousFetch = globalThis.fetch;
  const capabilityNames = ["archives.update", "archives.types.save"];
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) === "http://archive-browser.test/api/v1/capabilities?view=names") {
      const method = init?.method ?? "GET";
      expect(method).toBe("GET");
      expect(init?.body).toBeUndefined();
      discoveryReads.push({ method, names: [...capabilityNames] });
      // This route returns a bare capability array, not the capability-call envelope.
      return Promise.resolve(Response.json(capabilityNames.map((name) => ({ name }))));
    }
    if (String(input) === "http://archive-browser.test/api/v1/call" && typeof init?.body === "string") {
      const request = JSON.parse(init.body) as { capability: string; idempotencyKey?: string };
      // The real EngineClient assigns an idempotency key for write requests.
      engineCalls.push({ name: request.capability, write: request.idempotencyKey !== undefined });
    }
    return previousFetch(input, init);
  });
  const indexPath = original.path + "index.md";
  const session = new DocumentSession({
    id: { vaultId: vault(), path: indexPath, epoch: 1 },
    pollMs: 0,
    engine: {
      async call<T>(name: string, _input: unknown, opts?: { write?: boolean }): Promise<T> {
        sessionCalls.push({ name, write: opts?.write === true });
        if (name === "notes.read") return { path: indexPath, text: "合成正文", version: "v1" } as T;
        if (name === "notes.draft.get") return null as T;
        throw new Error(name);
      },
    },
  });
  const isWrite = ({ name, write }: { name: string; write: boolean }) =>
    write ||
    ["archives.update", "archives.types.save", "notes.save", "notes.draft.save", "notes.draft.delete"].includes(name);
  try {
    await session.load();
    handlers["vault.info"] = () => ok({ id: session.id.vaultId, view: "metadata", readOnly });
    handlers["archives.types.list"] = () => ok([{ ...type, fields: [...type.fields, { name: "备注", type: "text" }] }]);
    handlers["archives.read"] = () =>
      ok({
        ...original,
        fields: { 电话: "000", 旧字段: "原文" },
        invalidFields: [{ name: "电话", reason: "原字段校验提示" }],
        undefinedFields: ["旧字段"],
        files: [],
        outgoing: [],
        backlinks: [],
      });
    await mountRecord(session);
    const fields = () => container.querySelector('[data-testid="archive-fields"]');
    const edit = () => container.querySelector<HTMLButtonElement>('[data-testid="archive-record-fields"]');
    await waitFor(() => {
      expect(fields()?.querySelectorAll("dt")).toHaveLength(2);
      expect(discoveryReads).toContainEqual({ method: "GET", names: capabilityNames });
      expect(engineCalls).toContainEqual({ name: "vault.info", write: false });
      expect(edit()?.disabled).toBe(readOnly);
      expect(container.querySelector('[data-testid="archive-body-read"]')?.textContent).toBe("合成正文");
      expect(container.querySelector('[data-testid="archive-body"] textarea')).toBeNull();
    });
    expect(Array.from(fields()!.querySelectorAll("dt"), (node) => node.textContent)).toEqual(["电话", "备注"]);
    expect(fields()!.querySelector('[aria-label="电话"]')?.textContent).toBe("000");
    expect(fields()!.querySelector('[aria-label="备注"]')?.textContent).toBe("—");
    expect(fields()!.querySelector(".hu-field-error")?.textContent).toBe("原字段校验提示");
    expect(container.querySelector('[data-testid="archive-undefined"]')?.textContent).toContain("旧字段");
    await click(edit()!);
    if (readOnly) {
      expect(dialog()).toBeNull();
    } else {
      await waitFor(() => expect(dialog()?.dataset.testid).toBe("archive-values-dialog"));
      await click(buttonNamed("取消"));
      await waitFor(() => expect(dialog()).toBeNull());
    }
    expect(session.getSnapshot().text).toBe("合成正文");
  } finally {
    await act(async () => root.render(null));
    await session.dispose();
  }
  expect(sessionCalls).toContainEqual({ name: "notes.read", write: false });
  expect(sessionCalls.filter(isWrite)).toEqual([]);
  expect(engineCalls.filter(isWrite)).toEqual([]);
  expect(calls.filter(({ capability }) => capability === "archives.update" || capability === "notes.save")).toEqual([]);
});

test("档案首页、类型集合、记录和正文编辑均有各自有界所有者", () => {
  const lines = (file: string) => {
    const source = readFileSync(new FileURL("../src/ui/archives/" + file, import.meta.url));
    return source.reduce((n, byte) => n + Number(byte === 10), 0);
  };
  // Read the original owner first: on the baseline this fails on real size, not on an absent new file.
  expect(lines("ArchivesViews.tsx")).toBeLessThanOrEqual(450);
  for (const file of [
    "ArchivesHome.tsx",
    "ArchiveTypeCollection.tsx",
    "ArchiveBodyEditor.tsx",
    "ArchiveRecordFields.tsx",
  ])
    expect(lines(file)).toBeLessThanOrEqual(450);
  expect(lines("archive-view-lifecycle.ts")).toBeLessThanOrEqual(500);
});
