// @vitest-environment jsdom
import { ARCHIVE_ROOT } from "@huhu/contracts";
import { EngineClient } from "@huhu/workbench";
import { act, cleanup, fireEvent, render, renderHook } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { URL as FileURL } from "node:url";
import ts from "typescript";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { NoteRef } from "../src/ui/NoteExplorer.js";
import { notesFeature } from "../src/ui/notes-feature-intent.js";
import { renderNotesInspector, useNotesInspector } from "../src/ui/NotesModuleInspector.js";
import { fileTab } from "../src/ui/tabs/shellState.js";
import { useNotesFeatureIntent } from "../src/ui/useNotesFeatureIntent.js";

const fake = vi.hoisted(() => ({
  emit: undefined as ((event: { type: string }) => void) | undefined,
  responses: new Map<string, unknown>(),
  calls: [] as { capability: string; input: unknown; enabled: boolean | undefined }[],
  grants: new Set<string>(),
  engine: undefined as EngineClient | undefined,
  wiki: vi.fn<() => Promise<{ KnowledgeWiki: () => null }>>(),
  memory: vi.fn<() => Promise<{ KnowledgeMemoryPanel: () => null }>>(),
  remember: vi.fn<() => Promise<{ RememberMemory: () => null }>>(),
  inspector: undefined as typeof import("../src/ui/knowledge-view-assets.js").inspectorViewAssets | undefined,
  refetch: vi.fn(),
}));

vi.mock("@huhu/workbench", async (importOriginal) => {
  const original = await importOriginal<typeof import("@huhu/workbench")>();
  return {
    ...original,
    useCapability: (capability: string, input?: unknown, options?: { enabled?: boolean }) => {
      fake.calls.push({ capability, input, enabled: options?.enabled });
      return { data: fake.responses.get(capability), error: null, isFetching: false, refetch: fake.refetch };
    },
    useEngineEvents: (listener: (event: { type: string }) => void) => {
      fake.emit = listener;
    },
    useHasCapability: (capability: string) => fake.grants.has(capability),
    useEngine: () => {
      if (!fake.engine) throw new Error("没有合成 EngineClient");
      return fake.engine;
    },
    takeAutomationSource: () => undefined,
  };
});

vi.mock("../src/ui/knowledge-view-assets.js", async () => {
  const { notesFeature } = await import("../src/ui/notes-feature-intent.js");
  return {
    knowledgeStatusAssets: { peek: () => ({ KnowledgeJobs: () => null, VaultTextIndex: () => null }) },
    wikiViewAssets: notesFeature(() => fake.wiki()),
    memoryViewAssets: notesFeature(() => fake.memory()),
    rememberViewAssets: notesFeature(() => fake.remember()),
    get inspectorViewAssets() {
      return fake.inspector;
    },
  };
});

vi.mock("../src/ui/comments/CommentsHost.js", () => ({ CommentsHost: () => <div data-testid="comments-host" /> }));
vi.mock("../src/ui/KnowledgeSources.js", () => ({ KnowledgeSources: () => <div data-testid="sources-host" /> }));

const source = () =>
  ts.createSourceFile(
    "NotesModule.tsx",
    readFileSync(new FileURL("../src/ui/NotesModule.tsx", import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
function owns(name: string, module: string) {
  const root = source();
  const binding = root.statements
    .filter(ts.isImportDeclaration)
    .find(
      (node) => ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === "./" + module + ".js",
    )?.importClause;
  expect(binding?.isTypeOnly).toBe(false);
  expect(
    binding?.namedBindings &&
      ts.isNamedImports(binding.namedBindings) &&
      binding.namedBindings.elements.some((part) => part.name.text === name && !part.isTypeOnly),
  ).toBe(true);
  const calls: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) calls.push(node.expression.text);
    ts.forEachChild(node, visit);
  }
  visit(root);
  expect(calls.filter((call) => call === name)).toHaveLength(1);
}

beforeEach(() => {
  fake.emit = undefined;
  fake.responses.clear();
  fake.calls.length = 0;
  fake.grants.clear();
  fake.engine = undefined;
  fake.refetch.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("architecture: explorer queries and adapted view have one real owner", () => {
  for (const name of [
    "useNotesExplorerFilters",
    "useNotesExplorerLists",
    "useNotesExplorerSearch",
    "renderNotesExplorer",
  ])
    owns(name, "NotesModuleExplorer");
  expect(source().text).not.toContain('useCapability<NoteRef[]>("notes.list"');
  expect(source().text).not.toContain("<NoteExplorer");
});

test("architecture: Wiki and memory visit state belong to one existing feature intent owner", () => {
  owns("useNotesSecondaryViews", "useNotesSecondaryViews");
  expect(source().text).not.toContain("const [knowledgeView, commitKnowledgeView]");
  expect(source().text).toContain("<CrossfadeSwitch");
  expect(source().text).toContain('key: "files"');
});

test("architecture: Inspector intent, comments and headings are independently owned", () => {
  for (const name of [
    "useNotesInspector",
    "useNotesInspectorComments",
    "useNotesInspectorHeadings",
    "renderNotesInspector",
  ])
    owns(name, "NotesModuleInspector");
  expect(source().text).not.toContain("const [inspector, commitInspector]");
  expect(source().text).toContain("registerFlush={registerFlush}");
});

test("新建笔记仅在首次选中时等待弹窗关闭，切走再返回不抢焦点，也不丢后续请求", async () => {
  const { useCreatedNoteFocus } = await import("../src/ui/notes-dialog-actions.js");
  const root = document.createElement("div");
  root.innerHTML =
    '<dialog open></dialog><section data-testid="markdown-editor"><div class="ProseMirror" tabindex="0" contenteditable="true"></div></section>';
  document.body.append(root);
  const modal = root.querySelector("dialog")!;
  const editor = root.querySelector<HTMLElement>(".ProseMirror")!;
  const ref = { current: root };
  const { result, rerender, unmount } = renderHook((path: string) => useCreatedNoteFocus(ref, path), {
    initialProps: "B.md",
    reactStrictMode: true,
  });
  try {
    result.current.current = { path: "A.md" };
    rerender("A.md");
    expect(document.activeElement).not.toBe(editor);
    rerender("B.md");
    rerender("A.md");
    modal.removeAttribute("open");
    await Promise.resolve();
    expect(document.activeElement).not.toBe(editor);

    modal.setAttribute("open", "");
    result.current.current = { path: "C.md" };
    rerender("C.md");
    result.current.current = { path: "D.md" };
    rerender("D.md");
    expect(document.activeElement).not.toBe(editor);
    modal.removeAttribute("open");
    await Promise.resolve();
    expect(document.activeElement).toBe(editor);
    editor.blur();
    root.append(document.createElement("span"));
    await Promise.resolve();
    expect(document.activeElement).not.toBe(editor);
  } finally {
    unmount();
    root.remove();
  }
});

test("architecture: NotesModule meets its hard cap while retaining the one document and move authority", () => {
  owns("notesDialogActions", "notes-dialog-actions");
  const root = source().text;
  expect(root.trimEnd().split("\n").length).toBeLessThanOrEqual(950);
  for (const name of [
    "NotesModuleExplorer.tsx",
    "useNotesSecondaryViews.tsx",
    "NotesModuleInspector.tsx",
    "notes-dialog-actions.ts",
  ]) {
    const body = readFileSync(new FileURL("../src/ui/" + name, import.meta.url), "utf8");
    expect(body.trimEnd().split("\n").length).toBeLessThanOrEqual(name.endsWith(".tsx") ? 450 : 500);
  }
  for (const retained of [
    "<NoteDocument",
    "<FileViewer",
    "<ArchiveBrowser",
    "useReducer(shellReducer, vaultId",
    "notesMain.current.inert = true;",
    "documentSessions.flushPaths(vaultId, [note.path])",
    "registerFlush={registerFlush}",
    "onSelectionChange={updateSourceSelection}",
    "useWebSelection(",
    "return onOpenRequest(take);",
    "const [requestedDialog, setRequestedDialog] = useState<DialogState>(null)",
  ]) {
    expect(root).toContain(retained);
  }
});

test("actual explorer hooks preserve local search, explicit full-text submit, tag scope and authorized index projection", async () => {
  owns("useNotesExplorerSearch", "NotesModuleExplorer");
  const { useNotesExplorerFilters, useNotesExplorerLists, useNotesExplorerSearch } = await vi.importActual<
    typeof import("../src/ui/NotesModuleExplorer.js")
  >("../src/ui/NotesModuleExplorer.js");
  fake.grants.add("vault.search");
  const note: NoteRef = { path: "a.md", title: "Alpha", id: null, tags: ["work"] };
  const second: NoteRef = { path: "b.md", title: "Beta", id: null, tags: ["personal"] };
  fake.responses.set("notes.list", [note, second]);
  fake.responses.set("notes.tags", [
    { tag: "work", count: 1 },
    { tag: "personal", count: 1 },
  ]);
  fake.responses.set("notes.folders", ["folder"]);
  fake.responses.set("vault.indexSnapshot", {
    revision: 1,
    entries: [
      { path: "a.md", type: "file" },
      { path: "folder/photo.png", type: "file", size: 5, mtimeMs: 7 },
      { path: ".internal/no.png", type: "file" },
      { path: ARCHIVE_ROOT + "/kind/record/photo.png", type: "file" },
    ],
  });
  fake.responses.set("vault.search", {
    hits: [{ path: "b.md" }, { path: "missing.md" }, { path: "a.md" }],
    indexing: false,
  });
  const { result, rerender } = renderHook(
    ({ context }: { context: "files" | "archives" }) => {
      const filters = useNotesExplorerFilters();
      const lists = useNotesExplorerLists(filters, null, new Date("2026-12-25T00:00:00Z"), "UTC");
      return { filters, lists, search: useNotesExplorerSearch(filters, lists, context, true) };
    },
    { initialProps: { context: "files" } },
  );
  expect(result.current.search.fileRefs.map((row) => row.path)).toEqual([
    "folder/photo.png",
    ARCHIVE_ROOT + "/kind/record/photo.png",
  ]);
  expect(result.current.lists.calendarToday).toBe("2026-12-25");
  await act(async () => result.current.filters.setQuery("alpha"));
  expect(result.current.search.searching).toBe(false);
  expect(result.current.search.notes.map((row) => row.path)).toEqual(["a.md"]);
  await act(async () => result.current.filters.setTextQuery("alpha"));
  expect(result.current.search.searching).toBe(true);
  expect(result.current.search.notes.map((row) => row.path)).toEqual(["b.md", "a.md"]);
  expect(fake.calls.filter((call) => call.capability === "vault.search").at(-1)).toEqual({
    capability: "vault.search",
    input: { query: "alpha", limit: 200 },
    enabled: true,
  });
  rerender({ context: "archives" });
  expect(result.current.search.searching).toBe(false);
  rerender({ context: "files" });
  await act(async () => {
    result.current.filters.setQuery("");
    result.current.filters.setTextQuery("");
    result.current.filters.setTag("work");
  });
  expect(result.current.search.notes.map((row) => row.path)).toEqual(["a.md"]);
});

test("actual secondary owner cannot reveal a stale cold Wiki request after returning to files", async () => {
  owns("useNotesSecondaryViews", "useNotesSecondaryViews");
  const { useNotesSecondaryViews } = await vi.importActual<typeof import("../src/ui/useNotesSecondaryViews.js")>(
    "../src/ui/useNotesSecondaryViews.js",
  );
  const gate = Promise.withResolvers<{ KnowledgeWiki: () => null }>();
  fake.wiki.mockImplementation(() => gate.promise);
  const refuseNetwork = vi.fn(async () => {
    throw new Error("此测试不应请求真实网络");
  });
  const engine = new EngineClient(
    { baseUrl: "http://notes-owner.test", vaultId: "notes-owner", host: { kind: "desktop", token: "fixture" } },
    refuseNetwork,
  );
  fake.engine = engine;
  fake.responses.set("vault.info", { name: "合成", readOnly: false });
  const report = vi.fn();
  const { result } = renderHook(() => useNotesSecondaryViews(engine, true, true, "a.md", report));
  const actions = { openKnowledgePath: vi.fn(), manageKnowledgeSource: vi.fn(), onNavigate: undefined };
  expect(result.current.knowledgeView).toBe("files");
  await act(async () => result.current.setKnowledgeView("wiki"));
  expect(result.current.knowledgeView).toBe("files");
  await act(async () => result.current.setKnowledgeView("files"));
  await act(async () => gate.resolve({ KnowledgeWiki: () => null }));
  expect(result.current.knowledgeView).toBe("files");
  expect(result.current.renderPanes(result.current.availableViews(), actions)).toEqual([]);
  await act(async () => result.current.setKnowledgeView("wiki"));
  expect(result.current.knowledgeView).toBe("wiki");
  expect(result.current.renderPanes(result.current.availableViews(), actions).map((pane) => pane.key)).toEqual([
    "wiki",
  ]);
  expect(refuseNetwork).not.toHaveBeenCalled();
});

function mountInspector() {
  const pending = Promise.withResolvers<typeof import("../src/ui/NoteInspector.js")>();
  fake.inspector = notesFeature(() => pending.promise);
  const report = vi.fn();
  function Fixture() {
    const owner = useNotesInspector(useNotesFeatureIntent("fixture", report));
    const show = (tab: "comments" | "sources") => {
      owner.setInspectorTab(tab);
      owner.setInspector(true);
    };
    return (
      <>
        <button onClick={(event) => owner.toggleInspector(event.currentTarget)}>详情</button>
        <textarea aria-label="正文" />
        <button onClick={() => show("comments")}>打开批注</button>
        <button onClick={() => show("sources")}>打开来源</button>
        {renderNotesInspector(owner, {
          selected: "a.md",
          tab: fileTab("fixture", "a.md"),
          restrictedFile: false,
          inspectorActive: true,
          headings: [],
          every: { data: [] },
          flushForComments: async () => true,
          historyGeneration: 0,
          editorPort: null,
          vaultId: "fixture",
          vault: { data: { readOnly: false } },
          openLinked: vi.fn(),
          onNavigate: undefined,
        })}
      </>
    );
  }
  const view = render(<Fixture />, { reactStrictMode: true });
  return {
    ...view,
    trigger: view.getByText("详情"),
    editor: view.getByRole("textbox"),
    load: () => act(async () => pending.resolve(await import("../src/ui/NoteInspector.js"))),
  };
}

test("手动打开文档详情时，首次挂载和再次显示都聚焦关闭按钮，关闭后返回原触发器", async () => {
  const view = mountInspector();
  fireEvent.click(view.trigger);
  expect(view.queryByTestId("note-inspector")).toBeNull();
  await view.load();
  const close = view.getByTestId("note-inspector-close");
  expect(document.activeElement).toBe(close);
  fireEvent.keyDown(close, { key: "Escape" });
  expect(view.getByTestId("note-inspector").hidden).toBe(true);
  expect(document.activeElement).toBe(view.trigger);
  fireEvent.click(view.trigger);
  expect(view.getByTestId("note-inspector").hidden).toBe(false);
  expect(document.activeElement).toBe(close);
  fireEvent.click(close);
  expect(document.activeElement).toBe(view.trigger);
});

test("手动打开文档详情后继续编辑，迟到的面板保留正文焦点和选区", async () => {
  const view = mountInspector();
  view.trigger.focus();
  fireEvent.click(view.trigger);
  expect(view.queryByTestId("note-inspector")).toBeNull();
  const editor = view.editor as HTMLTextAreaElement;
  editor.focus();
  fireEvent.change(editor, { target: { value: "继续编辑" } });
  editor.setSelectionRange(1, 3);
  await view.load();
  expect(view.getByTestId("note-inspector").hidden).toBe(false);
  expect(document.activeElement).toBe(editor);
  expect([editor.selectionStart, editor.selectionEnd]).toEqual([1, 3]);
});

test("加载中取消文档详情，迟到的结果不挂载面板也不抢回焦点", async () => {
  const view = mountInspector();
  fireEvent.click(view.trigger);
  fireEvent.click(view.trigger);
  expect(document.activeElement).toBe(view.trigger);
  view.editor.focus();
  await view.load();
  expect(view.queryByTestId("note-inspector")).toBeNull();
  expect(document.activeElement).toBe(view.editor);
  act(() => {
    view.trigger.click();
    view.trigger.click();
  });
  expect(view.getByTestId("note-inspector").hidden).toBe(true);
  expect(document.activeElement).toBe(view.trigger);
  fireEvent.click(view.trigger);
  expect(document.activeElement).toBe(view.getByTestId("note-inspector-close"));
});

test("批注取代等待中的手动打开，随后自动打开来源都不抢正文焦点", async () => {
  const view = mountInspector();
  fireEvent.click(view.trigger);
  view.editor.focus();
  fireEvent.click(view.getByText("打开批注"));
  await view.load();
  expect(view.getByTestId("comments-host")).toBeTruthy();
  expect(document.activeElement).toBe(view.editor);
  fireEvent.click(view.getByTestId("note-inspector-close"));
  view.editor.focus();
  fireEvent.click(view.getByText("打开来源"));
  expect(view.getByTestId("note-inspector").hidden).toBe(false);
  expect(view.getByTestId("sources-host")).toBeTruthy();
  expect(document.activeElement).toBe(view.editor);
});

test("actual dialog commands keep the move barrier, failed flush and stale-vault creation receipt", async () => {
  owns("notesDialogActions", "notes-dialog-actions");
  const { notesDialogActions } = await vi.importActual<typeof import("../src/ui/notes-dialog-actions.js")>(
    "../src/ui/notes-dialog-actions.js",
  );
  const calls: string[] = [];
  const createReceipt = Promise.withResolvers<{ path: string }>();
  const engine = new EngineClient(
    { baseUrl: "http://notes-actions.test", vaultId: "source", host: { kind: "desktop", token: "fixture" } },
    async (_url, init) => {
      const req: unknown = JSON.parse(String(init?.body));
      if (!req || typeof req !== "object" || !("capability" in req) || typeof req.capability !== "string")
        throw new Error("fixture request");
      calls.push(req.capability);
      if (req.capability === "notes.create") return Response.json({ ok: true, data: await createReceipt.promise });
      if (req.capability === "notes.move")
        return Response.json({ ok: true, data: { moved: { "a.md": "target/a.md" } } });
      throw new Error("unexpected capability");
    },
  );
  const vaultRef = { current: "source" };
  const newNote: { current: { path: string } | null } = { current: null };
  const creatingNote = { current: false };
  const beforeMove = vi.fn(async () => false);
  const setDialog = vi.fn();
  const openNote = vi.fn();
  const remapSelected = vi.fn();
  const actions = notesDialogActions({
    allowCreate: true,
    creatingNote,
    newNote,
    vaultRef,
    vaultId: "source",
    run: <T,>(capability: string, input: unknown) => engine.call<T>(capability, input, { write: true }),
    setDialog,
    setError: vi.fn(),
    openNote,
    expandTo: vi.fn(),
    beforeMove,
    remapSelected,
    holdOpenPaths: async (from, move) => {
      calls.push("hold:" + from);
      try {
        return await move();
      } finally {
        calls.push("release:" + from);
      }
    },
    feedback: () => "fixture",
    refresh: async () => {},
  });
  const note: NoteRef = { id: null, path: "a.md", title: "A" };
  await actions.onRename(note, "B");
  expect(calls).toEqual(["hold:a.md", "release:a.md"]);
  expect(setDialog).not.toHaveBeenCalled();
  beforeMove.mockResolvedValue(true);
  await actions.onMove(note, "target");
  expect(calls).toEqual(["hold:a.md", "release:a.md", "hold:a.md", "notes.move", "release:a.md"]);
  expect(remapSelected).toHaveBeenCalledExactlyOnceWith("a.md", "target/a.md");
  setDialog.mockClear();
  const create = actions.onCreateNote({ name: "A", folder: "", template: "blank" });
  expect(creatingNote.current).toBe(true);
  await actions.onCreateNote({ name: "duplicate", folder: "", template: "blank" });
  vaultRef.current = "other";
  createReceipt.resolve({ path: "A.md" });
  await create;
  expect(calls.filter((name) => name === "notes.create")).toHaveLength(1);
  expect(creatingNote.current).toBe(false);
  expect(newNote.current).toBeNull();
  expect(setDialog).not.toHaveBeenCalled();
  expect(openNote).not.toHaveBeenCalled();
});

test("撤权等待中的选区必须丢弃，不能在草稿保存返回后再打开记忆写入框", async () => {
  const { useNotesSecondaryViews } = await vi.importActual<typeof import("../src/ui/useNotesSecondaryViews.js")>(
    "../src/ui/useNotesSecondaryViews.js",
  );
  const engine = new EngineClient(
    { baseUrl: "http://notes.test", vaultId: "v", host: { kind: "desktop", token: "fixture" } },
    vi.fn(),
  );
  fake.engine = engine;
  fake.grants.add("knowledge.sources.configure");
  fake.responses.set("vault.info", { readOnly: false });
  const report = vi.fn();
  const { result } = renderHook(() => useNotesSecondaryViews(engine, true, true, "a.md", report));
  const pending = Promise.withResolvers<boolean>();
  const capture = result.current.rememberFromEditor;
  const request = {
    editorPort: { getSourceSelection: () => ({ quote: "此选区已撤权" }) },
    flushForComments: () => pending.promise,
    activeTabRef: { current: { kind: "file", path: "a.md" } },
    vaultRef: { current: "v" },
  } as unknown as Parameters<typeof capture>[0];
  let attempt: Promise<void>;
  act(() => {
    attempt = capture(request);
  });
  expect(result.current.rememberPending).toBe(true);
  act(() => fake.emit?.({ type: "knowledge.policyChanged" }));
  expect(result.current.rememberPending).toBe(false);
  await act(async () => {
    pending.resolve(true);
    await attempt;
  });
  expect(fake.memory).not.toHaveBeenCalled();
  expect(fake.remember).not.toHaveBeenCalled();
  expect(report).not.toHaveBeenCalled();
});
test("隐藏大纲时不解析正文，恢复后只读取当前正文", async () => {
  const { useNotesInspectorHeadings } = await vi.importActual<typeof import("../src/ui/NotesModuleInspector.js")>(
    "../src/ui/NotesModuleInspector.js",
  );
  const getOutline = vi.fn((title: string) => [{ title, line: 0, level: 1 }]);
  const port = { getOutline } as unknown as Parameters<typeof useNotesInspectorHeadings>[0];
  const { result, rerender } = renderHook(({ text, visible }) => useNotesInspectorHeadings(port, text, visible), {
    initialProps: { text: "初稿", visible: false },
  });
  rerender({ text: "修订", visible: false });
  expect(getOutline).not.toHaveBeenCalled();
  rerender({ text: "修订", visible: true });
  expect(result.current[0]?.title).toBe("修订");
  expect(getOutline).toHaveBeenCalledOnce();
});
