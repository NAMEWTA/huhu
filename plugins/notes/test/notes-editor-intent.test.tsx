// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { ARCHIVE_ROOT, formatWebLocation } from "@huhu/contracts";
import { createUiStore } from "@huhu/workbench";
import { BrowserNavigation, createBrowserNavigation } from "@huhu/workbench/web-location";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { bindDocumentProviderScope, releaseDocumentProviders } from "@huhu/editor/document-provider-lifetime";
import { NotesModule } from "../src/ui/NotesModule.js";
import { docNameOf } from "../src/ui/comments/commentAdapter.js";
import { archivesHomeTab, fileTab } from "../src/ui/tabs/shellState.js";
import { tabKey } from "../src/ui/tabs/docTabs.js";
import type { useNotesTabNavigation } from "../src/ui/useNotesTabNavigation.js";

const fixture = vi.hoisted(() => ({
  engine: { vaultId: "cold-intent", connectionGeneration: 3, endpoint: { host: { kind: "web" } } },
  navigation: undefined as ReturnType<typeof useNotesTabNavigation> | undefined,
  create: undefined as ((folder: string) => void) | undefined,
  every: {} as { data?: { path: string; title: string; id: null }[]; isError?: boolean; isFetching?: boolean },
  snapshot: {} as { data?: { entries: { type: "file"; path: string }[] } },
  observeIndex: vi.fn<(enabled: boolean) => void>(),
  rich: vi.fn(),
  preload: vi.fn(),
  catalog: vi.fn<(locale: string) => Promise<void>>().mockResolvedValue(undefined),
  language: "en" as "en" | "zh-Hans" | null,
  dismiss: vi.fn(),
  start: vi.fn(),
  drop: vi.fn(),
  posted: new Set<() => void>(),
  opened: new Set<() => void>(),
}));

function richModule() {
  fixture.rich();
  const subscribe = (handlers: Set<() => void>) => (handler: () => void) => {
    handlers.add(handler);
    return () => handlers.delete(handler);
  };
  return {
    onCommentPosted: subscribe(fixture.posted),
    onCommentThreadOpened: subscribe(fixture.opened),
    startComment: fixture.start,
    dismissOpenCommentThread: fixture.dismiss,
    dropProvider: fixture.drop,
  };
}
vi.mock("@huhu/editor/rich", () => richModule());
vi.mock("../src/ui/NoteDocument.js", () => ({
  preloadEditorSurface: fixture.preload,
  NoteDocument: ({ onAddComment, detail }: { onAddComment(): void; detail: ReactNode }) => (
    <>
      <button onClick={onAddComment}>添加批注</button>
      {detail}
    </>
  ),
}));
vi.mock("../src/ui/knowledge-view-assets.js", () => ({
  inspectorViewAssets: {
    peek: () => ({
      NoteInspector: ({ open, tab, onClose }: { open: boolean; tab: string; onClose(): void }) =>
        open ? <button onClick={onClose}>{tab}</button> : null,
    }),
  },
}));
vi.mock("../src/ui/viewers/FileViewer.js", () => ({ FileViewer: () => null, UnindexedFileViewer: () => null }));
vi.mock("../src/ui/viewers/AgentsTextViewer.js", () => ({ AgentsTextViewer: () => null }));
vi.mock("../src/ui/NotesModuleHeader.js", () => ({ NotesModuleHeader: () => null }));
vi.mock("../src/ui/NotesModuleDialogs.js", () => ({ NotesModuleDialogs: () => null }));
vi.mock("../src/ui/NoteContextMenu.js", () => ({ NoteContextMenu: () => null }));
vi.mock("@huhu/editor/locale-preload", () => ({ preloadKnowledgeLocale: fixture.catalog }));
vi.mock("../src/ui/NotesArchiveGate.js", () => ({ NotesArchiveGate: () => null }));
vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
  useEngine: () => fixture.engine,
  useQueryClient: () => ({}),
  useCapability: (name: string, _input: unknown, options?: { enabled?: boolean }) => {
    if (name === "vault.indexSnapshot") {
      fixture.observeIndex(options?.enabled !== false);
      return fixture.snapshot;
    }
    return name === "settings.get" && fixture.language
      ? { data: { editor: { knowledgeLocale: fixture.language }, dateTime: {} }, isSuccess: true }
      : {};
  },
  useDiscoveredCapabilities: () => ({ data: [{ name: "notes.create" }] }),
  useEngineEvents: () => undefined,
  onOpenRequest: () => () => undefined,
}));
vi.mock("@huhu/ui", async (original) => ({
  ...(await original<typeof import("@huhu/ui")>()),
  useNarrowNavigation: () => false,
  useWorkbenchFeedback: () => ({}),
}));
vi.mock("../src/ui/useNotesSecondaryViews.js", () => ({
  useNotesSecondaryViews: () => ({
    knowledgeView: "files",
    setKnowledgeView: () => undefined,
    inspectorIntent: { run: (_asset: unknown, commit: () => void) => commit(), pending: () => false },
    vault: { data: { readOnly: false } },
    availableViews: () => ({}),
    renderStatus: () => ({}),
    renderPanes: () => [],
    renderRememberDialog: () => null,
  }),
}));
vi.mock("../src/ui/NotesModuleExplorer.js", async (original) => ({
  ...(await original<typeof import("../src/ui/NotesModuleExplorer.js")>()),
  useNotesExplorerFilters: () => ({ section: "all", query: "", textQuery: "", canSearch: false }),
  useNotesExplorerLists: () => ({ every: fixture.every, list: fixture.every, folders: {}, dailyDates: new Set() }),
  useNotesRequestHandler: () => () => undefined,
  renderNotesExplorer: (
    _filters: unknown,
    _lists: unknown,
    _search: unknown,
    navigation: ReturnType<typeof useNotesTabNavigation>,
    actions: { createNote(folder: string): void },
  ) => {
    fixture.navigation = navigation;
    fixture.create = actions.createNote;
    return null;
  },
}));

const scope = "cold-intent:3";
const mount = () => render(<NotesModule section="" onSection={() => undefined} />);
const close = (path: string) => fixture.navigation!.closeTab(tabKey(fileTab(fixture.engine.vaultId, path)));
const settle = () => act(async () => vi.dynamicImportSettled());

afterEach(() => {
  cleanup();
  fixture.catalog.mockClear();
  fixture.language = "en";
  fixture.every = {};
  fixture.snapshot = {};
  fixture.observeIndex.mockClear();
  fixture.preload.mockClear();
  releaseDocumentProviders(scope);
  localStorage.removeItem("huhu.notes.tabs.v1:" + fixture.engine.vaultId);
});

test("恢复档案首页和浏览类型不预取词典，打开档案正文后跟随已确认的语言", async () => {
  const home = archivesHomeTab(fixture.engine.vaultId);
  localStorage.setItem(
    "huhu.notes.tabs.v1:" + fixture.engine.vaultId,
    JSON.stringify({ tabs: [home], activeKey: tabKey(home) }),
  );
  const view = mount();
  expect(fixture.navigation!.archiveTab).toEqual(home);
  await act(async () => fixture.navigation!.openArchiveType(`${ARCHIVE_ROOT}/通讯录/`));
  expect(fixture.navigation!.archiveTab?.kind).toBe("archive-type");
  expect(fixture.catalog).not.toHaveBeenCalled();
  fixture.language = null;
  await act(async () => fixture.navigation!.openArchive(`${ARCHIVE_ROOT}/通讯录/示例/`));
  expect(fixture.navigation!.archiveTab?.kind).toBe("archive-record");
  expect(fixture.catalog).not.toHaveBeenCalled();
  fixture.language = "en";
  view.rerender(<NotesModule section="" onSection={() => undefined} />);
  expect(fixture.catalog.mock.calls).toEqual([["en"]]);
  fixture.language = "zh-Hans";
  view.rerender(<NotesModule section="" onSection={() => undefined} />);
  expect(fixture.catalog.mock.calls).toEqual([["en"], ["zh-Hans"]]);
});

test("空白、附件、技能和受限文件不唤醒富编辑器；正文与重开只订阅一次并按原标签释放", async () => {
  const first = mount();
  await settle();
  expect(fixture.rich).not.toHaveBeenCalled();
  expect(fixture.preload).not.toHaveBeenCalled();
  for (const [path, restricted, agents] of [
    ["sample.txt", false, false],
    ["sample.mdx", false, false],
    ["manual.md", true, false],
    [".agents/guide.md", true, true],
    [".huhu/private.md", false, false],
  ] as const) {
    await act(async () => fixture.navigation!.openNote(path, restricted, "detail", agents));
    await settle();
    await act(async () => close(path));
    await settle();
    expect(fixture.rich, path).not.toHaveBeenCalled();
    expect(fixture.preload, path).not.toHaveBeenCalled();
    expect(fixture.catalog, path).not.toHaveBeenCalled();
  }
  const path = "正文.MD";
  const cold = Promise.withResolvers<void>();
  const entered = vi.fn();
  vi.doMock("@huhu/editor/rich", async () => {
    entered();
    await cold.promise;
    return richModule();
  });
  await act(async () => {
    fixture.navigation!.openNote(path);
    expect(fixture.preload).toHaveBeenCalled();
  });
  await vi.waitFor(() => expect(entered).toHaveBeenCalledOnce());
  expect(fixture.catalog.mock.calls).toEqual([["en"]]);
  await act(async () => first.getByText("添加批注").click());
  await act(async () => {
    cold.reject(new Error("synthetic editor failure"));
    await vi.dynamicImportSettled();
  });
  expect(fixture.posted.size).toBe(0);
  expect(fixture.opened.size).toBe(0);
  expect(fixture.dismiss).not.toHaveBeenCalled();
  expect(fixture.start).not.toHaveBeenCalled();
  const second = Promise.withResolvers<void>();
  vi.doMock("@huhu/editor/rich", async () => {
    await second.promise;
    return richModule();
  });
  await act(async () => first.getByRole("button", { name: "重试加载批注" }).click());
  await act(async () => first.getByText("添加批注").click());
  first.rerender(<NotesModule section="" active={false} onSection={() => undefined} />);
  first.rerender(<NotesModule section="" active onSection={() => undefined} />);
  await act(async () => {
    second.resolve();
    await vi.dynamicImportSettled();
  });
  expect(first.queryByText("重试加载批注")).toBeNull();
  expect(fixture.start).not.toHaveBeenCalled();
  expect(fixture.posted.size).toBe(1);
  expect(fixture.opened.size).toBe(1);
  expect(fixture.dismiss).toHaveBeenCalledOnce();
  await act(async () => first.getByText("添加批注").click());
  await settle();
  expect(fixture.start).toHaveBeenCalledOnce();
  for (const handlers of [fixture.posted, fixture.opened]) {
    const before = fixture.dismiss.mock.calls.length;
    await act(async () => first.getByText("comments").click());
    await settle();
    expect(fixture.dismiss).toHaveBeenCalledTimes(before + 1);
    await act(async () => {
      for (const dispatch of handlers) dispatch();
    });
    expect(first.getByText("comments")).toBeTruthy();
  }
  bindDocumentProviderScope(scope, vi.fn(), fixture.drop);
  first.unmount();
  expect(fixture.posted.size).toBe(0);
  expect(fixture.opened.size).toBe(0);
  expect(fixture.drop).not.toHaveBeenCalled();

  fixture.preload.mockClear();
  const restored = mount();
  await settle();
  expect(restored.getByText("添加批注")).toBeTruthy();
  expect(fixture.preload).toHaveBeenCalled();
  expect(fixture.posted.size).toBe(1);
  expect(fixture.opened.size).toBe(1);
  await act(async () => close(path));
  await settle();
  expect(fixture.drop.mock.calls).toEqual([[docNameOf(path)]]);
  expect(fixture.posted.size).toBe(0);
  expect(fixture.opened.size).toBe(0);

  fixture.preload.mockClear();
  fixture.catalog.mockClear();
  await act(async () => {
    fixture.create!("");
    expect(fixture.preload).toHaveBeenCalled();
  });
  expect(fixture.catalog.mock.calls).toEqual([["en"]]);
});

function webEntry(path: string) {
  fixture.every = { isFetching: true };
  window.history.replaceState({}, "", formatWebLocation({ module: "notes", target: path }));
  const navigation = createBrowserNavigation(createUiStore({ activeModule: "notes" }), window);
  const stop = navigation.start();
  const pane = () => (
    <BrowserNavigation.Provider value={navigation}>
      <NotesModule section="" onSection={() => undefined} />
    </BrowserNavigation.Provider>
  );
  const view = render(pane());
  return { ...view, update: () => view.rerender(pane()), stop };
}

const listed = (path: string) => ({ path, title: path, id: null });

test("Web 直达先核对列表并启动正文，再订阅索引，到达时不重开正文", async () => {
  const path = "文档/笔记.MD";
  const view = webEntry(path);
  try {
    expect(fixture.observeIndex).toHaveBeenCalledWith(false);
    expect(view.queryByText("添加批注")).toBeNull();
    fixture.every = { data: [listed(path)], isFetching: true };
    view.update();
    expect(view.queryByText("添加批注")).toBeNull();
    fixture.every = { data: [listed(path)] };
    view.update();
    expect(view.getByText("添加批注")).toBeTruthy();
    expect(fixture.observeIndex).not.toHaveBeenCalledWith(true);
    // A session may still be waiting for an older lease to settle.
    await waitFor(() => expect(fixture.observeIndex).toHaveBeenLastCalledWith(true));
    fixture.preload.mockClear();
    fixture.snapshot = { data: { entries: [] } };
    view.update();
    expect(fixture.preload).not.toHaveBeenCalled();
    expect(view.getByText("添加批注")).toBeTruthy();
  } finally {
    stopWeb(view);
  }
});

function stopWeb(view: ReturnType<typeof webEntry>) {
  view.unmount();
  view.stop();
  window.history.replaceState({}, "", "/");
}

test("Web 未获列表授权的路径不启动正文，仍加载目录并显示原有提示", () => {
  const view = webEntry("不可见.md");
  try {
    fixture.every = { data: [listed("可见.md")] };
    view.update();
    expect(fixture.observeIndex).toHaveBeenLastCalledWith(true);
    fixture.snapshot = { data: { entries: [{ type: "file", path: "不可见.md" }] } };
    view.update();
    expect(view.getByText("此文件不存在或当前身份无法访问。")).toBeTruthy();
    expect(view.queryByText("添加批注")).toBeNull();
    expect(fixture.preload).not.toHaveBeenCalled();
  } finally {
    stopWeb(view);
  }
});

test.each(["图.png", "笔记.mdx", ".agents/private.md", ARCHIVE_ROOT + "/类型/记录/index.md"])(
  "Web 非普通正文入口 %s 仍并行加载索引",
  (path) => {
    const view = webEntry(path);
    try {
      expect(fixture.observeIndex).toHaveBeenCalledWith(true);
      expect(view.queryByText("添加批注")).toBeNull();
    } finally {
      stopWeb(view);
    }
  },
);

test("列表未到时浏览器改选，新位置生效，先前链接不抢回标签", async () => {
  const view = webEntry("先前.md");
  try {
    await act(async () => {
      window.history.replaceState({ huhuPosition: 1 }, "", "/notes/current.md");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    fixture.every = { data: [listed("先前.md"), listed("current.md")] };
    view.update();
    expect(view.queryByText("添加批注")).toBeNull();
    expect(fixture.observeIndex).toHaveBeenLastCalledWith(true);
    fixture.snapshot = { data: { entries: [] } };
    view.update();
    expect(view.getByText("添加批注")).toBeTruthy();
    expect(fixture.navigation?.activeTabRef.current).toMatchObject({ path: "current.md" });
    expect(window.location.pathname).toBe("/notes/current.md");
  } finally {
    stopWeb(view);
  }
});

test("Web 列表读取失败释放索引，旧列表不能提前启动正文", () => {
  const view = webEntry("旧稿.md");
  try {
    fixture.every = { data: [listed("旧稿.md")], isError: true };
    fixture.snapshot = { data: { entries: [] } };
    view.update();
    expect(fixture.observeIndex).toHaveBeenLastCalledWith(true);
    expect(view.queryByText("添加批注")).toBeNull();
    expect(fixture.preload).not.toHaveBeenCalled();
  } finally {
    stopWeb(view);
  }
});

test("旧列表和完整快照都有缓存，直达仍等待列表重取成功", () => {
  const path = "draft.md";
  const view = webEntry(path);
  try {
    fixture.every = { data: [listed(path)], isFetching: true };
    fixture.snapshot = { data: { entries: [] } };
    view.update();
    expect(view.queryByText("添加批注")).toBeNull();
    fixture.every = { data: [] };
    view.update();
    expect(view.queryByText("添加批注")).toBeNull();
    expect(view.getByText("此文件不存在或当前身份无法访问。")).toBeTruthy();
  } finally {
    stopWeb(view);
  }
});

test.each(["cancel", "missing"] as const)("直达列表 %s 也必须释放完整快照", (kind) => {
  const view = webEntry("empty.md");
  try {
    fixture.every = kind === "cancel" ? { isFetching: false } : { data: [] };
    view.update();
    expect(fixture.observeIndex).toHaveBeenLastCalledWith(true);
    if (kind === "missing") expect(view.getByText("此文件不存在或当前身份无法访问。")).toBeTruthy();
    expect(view.queryByText("添加批注")).toBeNull();
  } finally {
    stopWeb(view);
  }
});

test.each(["切换", "关闭"])("浏览器等待初始链接时本地%s恢复的标签，列表到达后不重放原链接", async (operation) => {
  const initial = fileTab(fixture.engine.vaultId, "saved.md");
  localStorage.setItem(
    "huhu.notes.tabs.v1:" + fixture.engine.vaultId,
    JSON.stringify({ tabs: [initial], activeKey: tabKey(initial) }),
  );
  const view = webEntry("url.md");
  try {
    expect(fixture.navigation?.activeTabRef.current).toMatchObject({ path: "saved.md" });
    await act(async () => {
      if (operation === "关闭") await close("saved.md");
      else fixture.navigation!.openNote("clicked.md");
    });
    expect(fixture.observeIndex).toHaveBeenLastCalledWith(true);
    fixture.every = { data: [listed("url.md"), listed("saved.md"), listed("clicked.md")] };
    fixture.snapshot = { data: { entries: [] } };
    view.update();
    if (operation === "关闭") {
      expect(view.queryByText("添加批注")).toBeNull();
      expect(window.location.pathname).toBe("/notes");
    } else {
      expect(fixture.navigation?.activeTabRef.current).toMatchObject({ path: "clicked.md" });
      expect(window.location.pathname).toBe("/notes/clicked.md");
    }
  } finally {
    stopWeb(view);
  }
});
