// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { ARCHIVE_ROOT } from "@huhu/contracts";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { bindDocumentProviderScope, releaseDocumentProviders } from "@huhu/editor/document-provider-lifetime";
import { NotesModule } from "../src/ui/NotesModule.js";
import { docNameOf } from "../src/ui/comments/commentAdapter.js";
import { archivesHomeTab, fileTab } from "../src/ui/tabs/shellState.js";
import { tabKey } from "../src/ui/tabs/docTabs.js";
import type { useNotesTabNavigation } from "../src/ui/useNotesTabNavigation.js";

const fixture = vi.hoisted(() => ({
  engine: { vaultId: "cold-intent", connectionGeneration: 3 },
  navigation: undefined as ReturnType<typeof useNotesTabNavigation> | undefined,
  create: undefined as ((folder: string) => void) | undefined,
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
vi.mock("@huhu/workbench/web-location", () => ({ useWebSelection: () => undefined }));
vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
  useEngine: () => fixture.engine,
  useQueryClient: () => ({}),
  useCapability: (name: string) =>
    name === "settings.get" && fixture.language
      ? { data: { editor: { knowledgeLocale: fixture.language }, dateTime: {} }, isSuccess: true }
      : {},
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
vi.mock("../src/ui/NotesModuleExplorer.js", () => ({
  useNotesExplorerFilters: () => ({ section: "all" }),
  useNotesExplorerLists: () => ({ every: {}, folders: {}, dailyDates: new Set() }),
  useNotesExplorerSearch: () => ({ fileRefs: [], indexEntries: {} }),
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
