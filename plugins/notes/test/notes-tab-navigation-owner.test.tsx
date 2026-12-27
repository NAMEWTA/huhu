// @vitest-environment jsdom
import { ARCHIVE_ROOT, type DocTab } from "@huhu/contracts";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useReducer, useRef, type Dispatch, type ReactNode, type RefObject } from "react";
import ts from "typescript";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { FileTreeCommand, NoteRef } from "../src/ui/NoteExplorer.js";
import { activeTab, tabFilePath, tabKey } from "../src/ui/tabs/docTabs.js";
import {
  archiveRecordTab,
  fileTab,
  restoreShellState,
  shellReducer,
  type ShellAction,
  type ShellState,
} from "../src/ui/tabs/shellState.js";

type Presentation = "detail" | "catalog";
type NavigationOptions = {
  shell: ShellState;
  dispatch: Dispatch<ShellAction>;
  tab: DocTab | null;
  selected: string | null;
  vaultId: string;
  vaultRef: RefObject<string>;
  generation: number;
  every: { readonly data: readonly NoteRef[] | undefined };
  narrow: boolean;
  setBrowse(open: boolean): void;
  setKnowledgeView(view: "files"): void;
  setSection(section: "all"): void;
  resetLocateSearch(path: string): void;
  prepareViewerOpen(path: string, restricted: boolean, presentation: Presentation): void;
  setError(error: string): void;
};
type Navigation = {
  selectedFolder: string | null;
  currentFolder: string;
  fileCommand: FileTreeCommand | undefined;
  directory: string;
  browseState: { path: string; expanded: readonly string[] } | undefined;
  openNote(path: string, restricted?: boolean, presentation?: Presentation, agentsTree?: boolean): void;
  openTarget(path: string): void;
  openArchive(path: string): void;
  openArchiveType(path: string): void;
  openArchivesHome(): void;
  openRequestedPath(path: string, folder: boolean | undefined, currentNotes: readonly NoteRef[] | undefined): void;
  restoreWebSelection(
    path: string | null,
    fileRefs: readonly NoteRef[],
    retainedViewer: { vaultId: string; path: string } | null,
  ): void;
  focusTab(key: string): void;
  closeTab(key: string): void;
  runFileCommand(command: FileTreeCommand): void;
  chooseFolder(folder: string): void;
  rememberDirectory(record: string, path: string, expanded?: readonly string[]): void;
  remapSelected(from: string, to: string): void;
  resetDirectories(): void;
};
type Owner = (options: NavigationOptions) => Navigation;

const fixture = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("../src/ui/documents/useDocumentSession.js", () => ({
  documentSessions: { get: fixture.get },
}));

function requireOwner() {
  const source = ts.createSourceFile(
    "NotesModule.tsx",
    readFileSync(new FileURL("../src/ui/NotesModule.tsx", import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const imported = source.statements
    .filter(ts.isImportDeclaration)
    .find(
      (node) => ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === "./useNotesTabNavigation.js",
    );
  const named = imported?.importClause?.namedBindings;
  expect(imported?.importClause?.isTypeOnly).toBe(false);
  expect(
    named &&
      ts.isNamedImports(named) &&
      named.elements.some((part) => part.name.text === "useNotesTabNavigation" && !part.isTypeOnly),
  ).toBe(true);
  const calls: string[] = [];
  function collect(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) calls.push(node.expression.text);
    ts.forEachChild(node, collect);
  }
  collect(source);
  expect(calls.filter((name) => name === "useNotesTabNavigation")).toHaveLength(1);
  // The original persistent state/permissions and input/flush transaction remain here.
  expect(source.text).toContain("useReducer(shellReducer, vaultId");
  expect(source.text).toContain("notesMain.current.inert = true;");
  expect(source.text).toContain("documentSessions.flushPaths(vaultId, [note.path])");
  expect(source.text).toContain("registerFlush={registerFlush}");
  expect(source.text).toContain("useWebSelection(");
  expect(source.text).toContain("return onOpenRequest(take);");
  expect(source.text).not.toContain("pendingArchive.current");
  expect(source.text).not.toContain("const [directories, setDirectories]");
  expect(source.text).not.toContain("const [folderSelection, setFolderSelection]");
}
async function owner(): Promise<Owner> {
  // Old tests-first must register. Only the structural case is eligible on the old source.
  requireOwner();
  return (await vi.importActual<{ useNotesTabNavigation: Owner }>("../src/ui/useNotesTabNavigation.js"))
    .useNotesTabNavigation;
}

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const vaultId = "navigation-fixture";
const record = `${ARCHIVE_ROOT}/type/record`;
const sibling = `${ARCHIVE_ROOT}/type/record-other`;
const indexPath = `${record}/index.md`;
const rows = [
  { path: "old/a.md", id: null, title: "a" },
  { path: "Folder/index.md", id: null, title: "Folder" },
  { path: indexPath, id: null, title: "record" },
  { path: "other.md", id: null, title: "other" },
] satisfies NoteRef[];
let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let current: Navigation | undefined;
let liveShell: ShellState | undefined;
const browse = vi.fn();
const showView = vi.fn();
const chooseSection = vi.fn();
const resetSearch = vi.fn();
const prepareViewer = vi.fn();
const report = vi.fn();
function api() {
  if (!current) throw new Error("导航 owner 未挂载");
  return current;
}
function shell() {
  if (!liveShell) throw new Error("真实 Notes shell reducer 未提交");
  return liveShell;
}
function tab() {
  return activeTab(shell().tabs);
}
function mount(useOwner: Owner, initialTab = fileTab(vaultId, "old/a.md")) {
  function Harness({ generation }: { generation: number }) {
    const [state, dispatch] = useReducer(shellReducer, undefined, () =>
      restoreShellState(vaultId, { tabs: [initialTab], activeKey: tabKey(initialTab) }),
    );
    const active = activeTab(state.tabs);
    const vaultRef = useRef(vaultId);
    liveShell = state;
    const navigation = useOwner({
      shell: state,
      dispatch,
      tab: active,
      selected: active ? tabFilePath(active) : null,
      vaultId,
      vaultRef,
      generation,
      every: { data: rows },
      narrow: true,
      setBrowse: browse,
      setKnowledgeView: showView,
      setSection: chooseSection,
      resetLocateSearch: resetSearch,
      prepareViewerOpen: prepareViewer,
      setError: report,
    });
    current = navigation;
    return <div>{navigation.currentFolder}</div>;
  }
  return (generation = 1) => act(async () => root.render(<Harness generation={generation} />));
}
const step = (run: () => void) => act(async () => run());

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  current = undefined;
  liveShell = undefined;
  fixture.get.mockReset();
  for (const fn of [browse, showView, chooseSection, resetSearch, prepareViewer, report]) fn.mockClear();
});
afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

test("Notes shell delegates visit navigation without moving the document lifecycle or subscriptions", () => {
  requireOwner();
});

test("folder cursor is independent of the file tab and an explicit same-path open supersedes it", async () => {
  const render = mount(await owner());
  await render();
  expect(api().currentFolder).toBe("old");
  const original = tab();
  await step(() => api().chooseFolder("target/sub"));
  expect(api().currentFolder).toBe("target/sub");
  expect(api().selectedFolder).toBe("target/sub");
  expect(tab()).toBe(original);
  await step(() => api().openNote("old/a.md"));
  expect(api().selectedFolder).toBeNull();
  expect(api().currentFolder).toBe("old");
  expect(prepareViewer).toHaveBeenLastCalledWith("old/a.md", false, "detail");
  const command: FileTreeCommand = { kind: "locate", path: "old/a.md" };
  await step(() => api().runFileCommand(command));
  expect(resetSearch).toHaveBeenCalledExactlyOnceWith("old/a.md");
  expect(browse).toHaveBeenLastCalledWith(true);
  expect(api().fileCommand).toBe(command);
  await step(() => api().openNote("other.md"));
  expect(api().fileCommand).toBeUndefined();
  if (!original) throw new Error("原标签未真实注册");
  await step(() => api().focusTab(tabKey(original)));
  expect(api().fileCommand).toBeUndefined();
  await step(() => api().chooseFolder("new-folder"));
  await render(2);
  expect(api().selectedFolder).toBeNull();
  expect(api().currentFolder).toBe("old");
});

test("ordinary folder, archive record, explicit file and Web restore use the existing actual routes", async () => {
  await mount(await owner())();
  await step(() => api().openTarget("folder/"));
  expect(tabFilePath(tab()!)).toBe("Folder/index.md");
  await step(() => api().openTarget(record + "/"));
  expect(tab()).toEqual(archiveRecordTab(vaultId, record));
  await step(() => api().openArchiveType(`${ARCHIVE_ROOT}/type/`));
  expect(tab()?.kind).toBe("archive-type");
  await step(() => api().openArchivesHome());
  expect(tab()?.kind).toBe("archives-home");
  await step(() => api().openRequestedPath("Folder", true, rows));
  expect(tabFilePath(tab()!)).toBe("Folder/index.md");
  await step(() => api().openRequestedPath("ordinary/subfolder", true, rows));
  expect(shell().sidebar.views.files.expanded).toContain("ordinary/subfolder");
  expect(chooseSection).toHaveBeenLastCalledWith("all");
  const file = { path: "folder/pic.png", id: null, title: "pic.png", file: { size: 8, mtimeMs: 1 } };
  await step(() => api().restoreWebSelection(file.path, [file], null));
  expect(tabFilePath(tab()!)).toBe(file.path);
  const beforeMissing = tab();
  await step(() => api().restoreWebSelection("missing.md", [file], null));
  expect(tab()).toBe(beforeMissing);
  expect(browse).toHaveBeenLastCalledWith(true);
  expect(report).toHaveBeenLastCalledWith("此文件不存在或当前身份无法访问。");
});

test("Web 回到已关闭详情的图片目录时不重放打开意图，显式再开和重新载入仍有效", async () => {
  const path = "folder/pic.png";
  const file = { path, id: null, title: "pic.png", file: { size: 8, mtimeMs: 1 } };
  const retained = { vaultId, path };
  await mount(await owner(), fileTab(vaultId, path))();
  // A persisted tab alone cannot consume a fresh deep link.
  await step(() => api().restoreWebSelection(path, [file], null));
  expect(prepareViewer).toHaveBeenCalledExactlyOnceWith(path, false, "detail");
  prepareViewer.mockClear();
  await step(() => api().restoreWebSelection(path, [file], retained));
  expect(prepareViewer).not.toHaveBeenCalled();
  expect(browse).toHaveBeenLastCalledWith(false);
  await step(() => api().openNote(path));
  expect(prepareViewer).toHaveBeenCalledExactlyOnceWith(path, false, "detail");
  prepareViewer.mockClear();
  await step(() => api().restoreWebSelection(path, [file], { vaultId: "other", path }));
  expect(prepareViewer).toHaveBeenCalledExactlyOnceWith(path, false, "detail");
  prepareViewer.mockClear();
  await step(() => api().restoreWebSelection(path, [], retained));
  expect(report).toHaveBeenLastCalledWith("此文件不存在或当前身份无法访问。");
  expect(prepareViewer).not.toHaveBeenCalled();
});

test("B11 跨模块目录请求只打开同一目录的首页，不跳到不同大小写的相邻目录", async () => {
  await mount(await owner())();
  const original = tab();
  await step(() => api().openRequestedPath("folder", true, rows));
  expect(tab()).toBe(original);
  expect(shell().sidebar.views.files.expanded).toContain("folder");
  const exact = { path: "folder/index.md", id: null, title: "folder" };
  await step(() => api().openRequestedPath("folder", true, [...rows, exact]));
  expect(tabFilePath(tab()!)).toBe(exact.path);
});

test("opening the same index in the archive waits for its real editor drain and advances one exact document route", async () => {
  const drainGate = Promise.withResolvers<void>();
  const drain = vi.fn(() => drainGate.promise);
  fixture.get.mockReturnValue({ drainEditors: drain });
  await mount(await owner(), fileTab(vaultId, indexPath))();
  const firstTab = tab();
  await step(() => api().openArchive(record));
  expect(fixture.get).toHaveBeenCalledExactlyOnceWith(vaultId, indexPath);
  expect(drain).toHaveBeenCalledTimes(1);
  expect(tab()).toBe(firstTab);
  await act(async () => drainGate.resolve());
  expect(tab()).toEqual(archiveRecordTab(vaultId, record));
  expect(tabFilePath(tab()!)).toBe(indexPath);
  expect(report).not.toHaveBeenCalled();
});

test("a later explicit file selection wins against the old pending archive drain, including its eventual error", async () => {
  const gate = Promise.withResolvers<void>();
  fixture.get.mockReturnValue({ drainEditors: () => gate.promise });
  await mount(await owner(), fileTab(vaultId, indexPath))();
  await step(() => api().openArchive(record));
  expect(fixture.get).toHaveBeenCalledTimes(1);
  const original = tab();
  if (!original) throw new Error("原标签未真实注册");
  await step(() => api().openNote("other.md"));
  // Same-path ABA: the previously active file is selected again before the old drain resolves.
  await step(() => api().focusTab(tabKey(original)));
  const returned = tab();
  await act(async () => gate.resolve());
  expect(tab()).toBe(returned);
  expect(tab()?.kind).toBe("file");
  expect(tabFilePath(tab()!)).toBe(indexPath);
  expect(report).not.toHaveBeenCalled();
  const staleError = Promise.withResolvers<void>();
  fixture.get.mockReturnValue({ drainEditors: () => staleError.promise });
  await step(() => api().openArchive(record));
  await step(() => api().openNote("other.md"));
  const later = tab();
  await act(async () => staleError.reject(new Error("旧编辑器未完成")));
  expect(tab()).toBe(later);
  expect(tabFilePath(tab()!)).toBe("other.md");
  expect(report).not.toHaveBeenCalled();
  const retry = Promise.withResolvers<void>();
  fixture.get.mockReturnValue({ drainEditors: () => retry.promise });
  await step(() => api().openNote(indexPath));
  await step(() => api().openArchive(record));
  await act(async () => retry.reject(new Error("当前编辑器未完成")));
  expect(tab()?.kind).toBe("file");
  expect(tabFilePath(tab()!)).toBe(indexPath);
  expect(report).toHaveBeenCalledExactlyOnceWith("当前编辑器未完成");
});

test("archive directory cursor and expanded paths relocate on exact remap without moving a sibling prefix", async () => {
  const old = archiveRecordTab(vaultId, record);
  if (!old) throw new Error("真实档案记录路径无效");
  await mount(await owner(), old)();
  await step(() =>
    api().rememberDirectory(record + "/", record + "/child", [record + "/child", record + "/child/deep"]),
  );
  await step(() => api().rememberDirectory(record + "/", record + "/next"));
  expect(api().browseState?.expanded).toEqual([record + "/child", record + "/child/deep"]);
  await step(() => api().openArchive(sibling));
  await step(() => api().rememberDirectory(sibling + "/", sibling + "/own", [sibling + "/own"]));
  const renamed = `${ARCHIVE_ROOT}/type/renamed`;
  await step(() => api().remapSelected(record, renamed));
  expect(api().directory).toBe(sibling + "/own");
  expect(api().browseState?.expanded).toEqual([sibling + "/own"]);
  await step(() => api().openArchive(renamed));
  expect(api().directory).toBe(renamed + "/next");
  expect(api().browseState?.expanded).toEqual([renamed + "/child", renamed + "/child/deep"]);
  expect(shell().tabs.tabs.some((item) => tabKey(item) === tabKey(old))).toBe(false);
  await step(() => api().resetDirectories());
  expect(api().directory).toBe("");
  expect(api().browseState).toBeUndefined();
});
