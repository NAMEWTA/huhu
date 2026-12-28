// @vitest-environment jsdom
import "./editor-range-geometry.js";
import { browserDraftEntries, switchBrowserDraftScope, useEngine } from "@huhu/workbench";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { Profiler, StrictMode, useEffect, useRef, type ReactNode } from "react";
import { NoteStatistics } from "../src/ui/NoteStatistics.js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { NoteDocument, preloadEditorSurface, type NoteDocumentProps } from "../src/ui/NoteDocument.js";
import { TextFileView } from "../src/ui/viewers/TextFileView.js";
import {
  desktopWikiPage,
  documentSessions,
  DocumentSessionConnection,
  hasDesktopWikiDraft,
} from "../src/ui/documents/useDocumentSession.js";
import type { NoteEditorSurfaceProps } from "../src/ui/documents/NoteEditorSurface.js";

const fault = vi.hoisted(() => ({
  pending: undefined as Promise<void> | undefined,
  attempts: vi.fn(),
  paint: vi.fn(),
  requests: vi.fn(),
}));
vi.mock("../src/ui/notes-feature-intent.js", async (original) => {
  const api = await original<typeof import("../src/ui/notes-feature-intent.js")>();
  return {
    ...api,
    notesFeature<M extends object>(load: () => Promise<M>) {
      const feature = api.notesFeature(async () => {
        if (fault.pending) {
          fault.attempts();
          await fault.pending;
        }
        return load();
      });
      return {
        ...feature,
        load: () => {
          if (fault.pending) fault.requests();
          return feature.load();
        },
      };
    },
  };
});

// Real document, session, timer and write queue. Only the editor surface and
// the workbench observations are supplied by the test.
let bridge: { pending: string | null } | undefined;
vi.mock("../src/ui/documents/NoteEditorSurface.js", () => ({
  preloadSourceMode: async () => {},
  default: function Surface({ readOnly, value, onChange, mode, onPort, path }: NoteEditorSurfaceProps) {
    fault.paint(mode);
    // RichMarkdownEditor renders the new callback before swapping the port in a passive effect.
    const latest = useRef(onChange);
    latest.current = onChange;
    useEffect(() => {
      if (!bridge) return;
      onPort({
        readOnly,
        focus: vi.fn(),
        getSelection: () => null,
        getSourceSelection: () => null,
        execute: () => false,
        canExecute: () => false,
        reveal: vi.fn(),
        gotoLine: vi.fn(),
        getOutline: () => [],
        getDraft: () => bridge?.pending ?? value,
        undo: vi.fn(),
        redo: vi.fn(),
        canUndo: () => false,
        canRedo: () => false,
        isComposing: () => false,
        onCompositionStarted: () => () => {},
        onCompositionSettled: () => () => {},
        flush: async () => {
          if (bridge?.pending) {
            const text = bridge.pending;
            bridge.pending = null;
            latest.current(text, () => false);
          }
        },
      });
      return () => onPort(null);
    }, [readOnly, onPort]);
    return (
      <textarea
        aria-label="正文"
        data-mode={mode}
        data-path={path}
        value={value}
        readOnly={readOnly}
        onChange={(e) => onChange(e.currentTarget.value, () => false)}
      />
    );
  },
}));
vi.mock("../src/ui/viewers/FileChrome.js", () => ({
  FileToolbar: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../src/ui/SourceMemories.js", () => ({ useSourceMemories: () => ({}) }));

const vaultId = "synthetic-vault";
const metadata = { view: "metadata", id: vaultId, readOnly: false };
const granted = [{ name: "notes.save" }];
const success = (data: unknown) => ({ status: "success", isSuccess: true, data });
const pending = { status: "pending", isPending: true };
const failure = (data: unknown) => ({ status: "error", isError: true, error: new Error("offline"), data });
const cache = new Map<string, object>();
const key = (name: string, input: unknown) => JSON.stringify([vaultId, name, input]);
const vaultKey = key("vault.info", { view: "metadata" });
const grantsKey = (connection: number) => key("capabilities.discovered", { connection });
const call = vi.fn();
let engine = {
  vaultId,
  connectionGeneration: 1,
  endpoint: { host: { kind: "desktop" } },
  call,
  onSessionObservation: () => () => {},
};
const retry = vi.fn();
let autosave = false;
let menu: ((action: { document: string; kind: string }) => void) | undefined;
let documentId = "";
const queries = {
  getQueryState: (query: unknown) => cache.get(JSON.stringify(query)),
  getQueryData: ([, name]: string[]) => (name === "settings.get" ? { editor: { autosave } } : undefined),
  invalidateQueries: vi.fn(),
};
vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
  host: () => ({
    appMenu: {
      document: (id: string) => (documentId = id),
      onAction: (handler: typeof menu) => {
        menu = handler;
        return () => (menu = undefined);
      },
    },
  }),
  useEngine: () => engine,
  useQueryClient: () => queries,
  useWorkbenchTimeZone: () => ({ zone: "UTC" }),
  useCapability: (name: string, input: unknown) => {
    if (name === "settings.get") return success({ editor: { autosave } });
    if (name === "notes.list") return success([]);
    if (name === "notes.textEncoding") return success({ state: "ok", encodings: [], version: "v1" });
    return { ...(cache.get(key(name, input)) ?? pending), refetch: retry };
  },
  useDiscoveredCapabilities: () => ({
    ...(cache.get(grantsKey(engine.connectionGeneration)) ?? pending),
    refetch: retry,
  }),
}));

let props: NoteDocumentProps;
let draft: object | null;
const session = () => documentSessions.get(vaultId, props.path)!;
const editor = () => screen.getByRole("textbox", { name: "正文" }) as HTMLTextAreaElement;
const writes = () => call.mock.calls.filter(([name]) => name === "notes.save").map(([, input]) => input);
const renderDocument = async () => {
  const view = render(<NoteDocument {...props} />);
  await screen.findByRole("textbox", { name: "正文" });
  return () => view.rerender(<NoteDocument {...props} />);
};
const save = () =>
  act(async () => {
    fireEvent.keyDown(editor(), { key: "s", ctrlKey: true });
  });

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
  cache.clear();
  engine = { ...engine, connectionGeneration: 1, endpoint: { host: { kind: "desktop" } } };
  autosave = false;
  bridge = undefined;
  draft = null;
  retry.mockReset();
  cache.set(vaultKey, success(metadata));
  cache.set(grantsKey(1), success(granted));
  props = {
    path: "合成-" + crypto.randomUUID() + ".md",
    detail: null,
    notes: [],
    referenceEntries: undefined,
    favorite: false,
    inspectorId: "details",
    inspectorOpen: false,
    sourceLocation: undefined,
    onAddComment: undefined,
    onOpen: vi.fn(),
    onRevealPath: vi.fn(),
    onMenu: vi.fn(),
    onClose: vi.fn(),
    onText: vi.fn(),
    onSelectionChange: vi.fn(),
    onSourceLocationHandled: vi.fn(),
    onToggleInspector: vi.fn(),
    onToggleFavorite: vi.fn(),
    registerFlush: vi.fn(),
    registerEditor: vi.fn(),
  };
  fault.paint.mockClear();
  call.mockReset().mockImplementation(async (name: string, input: { path: string }) => {
    if (name === "notes.read") return { path: input.path, text: "原文", version: "v1" };
    if (name === "notes.draft.get") return draft;
    if (name === "notes.save" || name === "notes.draft.save") return { version: "v2" };
    if (name === "notes.draft.discard") return {};
    throw new Error(name);
  });
});
afterEach(async () => {
  vi.useRealTimers();
  fault.pending = undefined;
  cleanup();
  await waitFor(() => expect(documentSessions.get(vaultId, props.path)).toBeUndefined());
  if (engine.endpoint.host.kind === "browser") switchBrowserDraftScope(null);
  vi.unstubAllGlobals();
});

test("预载和正文共用的首个编辑器请求失败，原页重试保留会话并可保存", async () => {
  const cold = Promise.withResolvers<void>();
  fault.pending = cold.promise;
  preloadEditorSurface();
  render(<NoteDocument {...props} />);
  await waitFor(() => expect(fault.requests.mock.calls.length).toBeGreaterThanOrEqual(2));
  const original = session();
  expect(original.currentText()).toBe("原文");
  expect(fault.attempts).toHaveBeenCalledOnce();
  await act(async () => {
    fault.pending = undefined;
    cold.reject(new Error("synthetic import failure"));
  });
  const retryLoad = await screen.findByRole("button", { name: "重试加载编辑器" });
  expect(screen.queryByRole("textbox", { name: "正文" })).toBeNull();
  expect(writes()).toEqual([]);
  fireEvent.click(retryLoad);
  await screen.findByRole("textbox", { name: "正文" });
  expect(session()).toBe(original);
  expect(editor().value).toBe("原文");
  fireEvent.change(editor(), { target: { value: "原文重试" } });
  await save();
  expect(writes()).toEqual([expect.objectContaining({ text: "原文重试" })]);
});

test("延后统计时首次提交不能把非空的正文显示为空文档，真实空文档仍有一行", async () => {
  const commits: string[] = [];
  const node = (text: string) => (
    <StrictMode>
      <Profiler id="stats" onRender={() => commits.push(document.body.textContent ?? "")}>
        <NoteStatistics text={text} />
      </Profiler>
    </StrictMode>
  );
  const result = render(node("正文\n第二行"));
  await screen.findByText("5 字");
  expect(screen.getByText("2 行")).toBeTruthy();
  expect(commits.some((text) => text.includes("0 字") || text.includes("1 行"))).toBe(false);
  result.rerender(node(""));
  await screen.findByText("0 字");
  expect(screen.getByText("1 行")).toBeTruthy();
});

test("热预载后普通正文首次仅渲染一次编辑面，延后统计不重复渲染，保存仍用最新正文", async () => {
  preloadEditorSurface();
  await vi.dynamicImportSettled();
  await renderDocument();
  const field = editor();
  await screen.findByText("2 字");
  expect(screen.getByText("1 行")).toBeTruthy();
  expect(fault.paint.mock.calls).toEqual([["rich"]]);
  expect(field.readOnly).toBe(false);

  fault.paint.mockClear();
  const text = "甲 \u3000乙\n\t丙\u00a0\n";
  fireEvent.change(field, { target: { value: text } });
  expect(session().currentText()).toBe(text);
  await screen.findByText("3 字");
  expect(screen.getByText("3 行")).toBeTruthy();
  expect(editor()).toBe(field);
  expect(fault.paint.mock.calls).toEqual([["rich"]]);
  expect(writes()).toEqual([]);
  await save();
  expect(writes()).toEqual([expect.objectContaining({ path: props.path, text, expectedVersion: "v1" })]);
  expect(session().getPersistedText()).toBe(text);
});

test("严格模式下从大文档切换至普通文档再重开，首次提交就显示各自的模式和正文", async () => {
  preloadEditorSurface();
  await vi.dynamicImportSettled();
  const large = props.path;
  const small = "短文-" + crypto.randomUUID() + ".md";
  const body = (path: string) => (path === large ? "长".repeat(256 * 1024 + 1) : "短文");
  const original = call.getMockImplementation()!;
  call.mockImplementation(async (name: string, input: { path: string }) =>
    name === "notes.read" ? { path: input.path, text: body(input.path), version: "v1" } : original(name, input),
  );
  const modes: { owner: string; path: string | undefined; mode: string | undefined; length: number }[] = [];
  const record = (owner: string) => {
    const field = document.querySelector<HTMLTextAreaElement>("textarea[data-mode]");
    if (field) modes.push({ owner, path: field.dataset.path, mode: field.dataset.mode, length: field.value.length });
  };
  const pane = (path: string) => (
    <StrictMode>
      <Profiler id={path} onRender={record}>
        <NoteDocument key={path} {...props} path={path} />
      </Profiler>
    </StrictMode>
  );
  const view = render(<></>);
  for (const path of [large, small, large]) {
    modes.length = 0;
    view.rerender(pane(path));
    await screen.findByRole("textbox", { name: "正文" });
    expect(editor().value).toBe(body(path));
    // React can finish a prior deferred update before committing the next keyed pane.
    // Every commit must belong to its own document, including that final old render.
    for (const commit of modes) expect(commit.path).toBe(commit.owner);
    expect(modes.find((commit) => commit.owner === path)).toEqual({
      owner: path,
      path,
      mode: path === large ? "source" : "rich",
      length: body(path).length,
    });
  }
  expect(writes()).toEqual([]);
});

test("小文档编辑中跨过大文档阈值不自动切源码，也不替换会话或编辑面", async () => {
  await renderDocument();
  const field = editor();
  const original = session();
  const text = "文".repeat(256 * 1024 + 1);
  fireEvent.change(field, { target: { value: text } });
  await screen.findByText("262145 字");
  expect(session()).toBe(original);
  expect(editor()).toBe(field);
  expect(field.dataset.mode).toBe("rich");
  expect(field.value).toBe(text);
  expect(writes()).toEqual([]);
  await save();
  expect(original.getPersistedText()).toBe(text);
});

test.each([256 * 1024, 256 * 1024 + 1])("热预载后 %i 字符文档首挂即选对模式，保留显式切换", async (length) => {
  preloadEditorSurface();
  await vi.dynamicImportSettled();
  const text = "# 标题" + "文".repeat(length - 4);
  call.mockImplementation(async (name: string) => {
    if (name === "notes.read") return { path: props.path, text, version: "v1" };
    if (name === "notes.draft.get") return null;
    throw new Error(name);
  });
  const update = await renderDocument();
  const large = length > 256 * 1024;
  const initial = large ? "source" : "rich";
  expect(fault.paint).toHaveBeenCalled();
  expect(new Set(fault.paint.mock.calls.map(([mode]) => mode))).toEqual(new Set([initial]));
  const chosen = large ? "live" : "source";
  await act(async () => {
    fireEvent.change(screen.getByTestId("note-toolbar").querySelector("select")!, { target: { value: chosen } });
  });
  update();
  expect(editor().dataset.mode).toBe(large ? "rich" : "source");
  expect(editor().value).toBe(text);
  expect(writes()).toEqual([]);
});

const wikiFolder = `.huhu/knowledge/wiki/wiki-${"a".repeat(24)}`;
const wikiHome = wikiFolder + "/_index.md";
const wikiEntity = wikiFolder + "/entities/wiki-" + "b".repeat(40) + ".md";

test("桌面受管 Wiki 仅首页和分类正文参与交接，普通目录、记忆和只读说明不参与", () => {
  const page = renderHook((path: string) => desktopWikiPage(useEngine(), path), { initialProps: wikiHome });
  expect(page.result.current).toBe(true);
  page.rerender(wikiEntity);
  expect(page.result.current).toBe(true);
  page.rerender(wikiFolder + "/topics/用户改名的专题.md");
  expect(page.result.current).toBe(true);
  for (const path of [
    "Wiki/_index.md",
    wikiEntity.replace(".huhu/knowledge/wiki", "Wiki"),
    wikiFolder + "/MEMORY.md",
    wikiFolder + "/memories/mem-" + "c".repeat(32) + ".md",
    wikiFolder + "/entities/mem-" + "c".repeat(32) + ".md",
    wikiFolder + "/memories/自行改名.md",
    wikiFolder + "/_schema.md",
    wikiFolder + "/USAGE.md",
  ]) {
    page.rerender(path);
    expect(page.result.current).toBe(false);
  }
});

test("Wiki 首页首次授权查询和会话读取都失败时，原页重试可重新载入正文", async () => {
  props.path = wikiHome;
  const readKey = key("notes.read", { path: props.path });
  cache.set(readKey, failure(undefined));
  call.mockRejectedValueOnce(new Error("首次会话读取失败"));
  const view = render(<NoteDocument {...props} />);
  await waitFor(() => expect(session()?.getSnapshot().flushError).toBe("首次会话读取失败"));
  const original = session();
  expect(screen.queryByRole("textbox")).toBeNull();
  const permitted = success({ path: props.path, text: "原文", version: "v1" });
  retry.mockImplementation(async () => {
    cache.set(readKey, permitted);
    return permitted;
  });
  call.mockRejectedValueOnce(new Error("会话尚未恢复"));
  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  await screen.findByText("会话尚未恢复");
  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  await screen.findByRole("textbox", { name: "正文" });
  expect(session()).toBe(original);
  expect(editor().value).toBe("原文");
  expect(original.getSnapshot().flushError).toBeNull();
  expect(writes()).toEqual([]);
  view.unmount();
});

function homeText(id: string, generator: string, body: string) {
  return [
    "---",
    "huhu: {kind: wiki, id: " + id + ", schema: 1}",
    "title: 我的首页",
    "wiki: {category: index, pageId: " + id + ", pageType: index, generatorVersion: " + generator + "}",
    "---",
    body,
  ].join("\n");
}

test("Wiki 改名首页依据已读身份交接，保留我的修改沿用新受管属性", async () => {
  props.path = wikiFolder + "/新首页.md";
  const readKey = key("notes.read", { path: props.path });
  const id = "wiki-12345";
  render(<DocumentSessionConnection />);
  const generated = (fact: string) =>
    "<!-- huhu:wiki:generated:start -->\n" + fact + "\n<!-- huhu:wiki:generated:end -->\n";
  const base = { path: props.path, version: "v1", text: homeText(id, "first", generated("旧结论") + "原文") };
  cache.set(readKey, success(base));
  call.mockResolvedValueOnce(base);
  const update = await renderDocument();
  fireEvent.change(editor(), { target: { value: base.text.replace("我的首页", "手工标题") + "与人工草稿" } });
  const eligible = renderHook(() => hasDesktopWikiDraft(useEngine(), props.path));
  expect(eligible.result.current).toBe(true);
  const current = { ...base, version: "v2", text: homeText(id, "second", generated("新结论") + "新正文") };
  cache.set(readKey, success(current));
  call.mockResolvedValueOnce(current);
  update();
  await waitFor(() => expect(session().getSnapshot().state).toBe("conflict"));
  call.mockResolvedValueOnce(current);
  await act(async () => session().keepMine());
  await save();
  expect(writes()).toHaveLength(1);
  const saved = writes()[0];
  expect(saved).toMatchObject({ expectedVersion: "v2", text: expect.stringContaining("手工标题") });
  expect(saved.text).toContain("原文与人工草稿");
  expect(saved.text).toContain("新结论");
  expect(saved.text).not.toContain("旧结论");
  expect(saved.text).toContain("generatorVersion: second");
  expect(saved.text).not.toContain("generatorVersion: first");
});

test.each(["恢复", "重连"])("Wiki %s遇到同页重编译，以实际原稿比较并保存", async (mode) => {
  props.path = wikiFolder + "/" + mode + ".md";
  const original = homeText("wiki-12345", "first", "人写的部分");
  const local = original + "与尚未落盘的编辑";
  const next = { path: props.path, version: "v2", text: homeText("wiki-12345", "second", "新版") };
  const initial = mode === "恢复" ? next : { path: props.path, version: "v1", text: original };
  cache.set(key("notes.read", { path: props.path }), success(initial));
  if (mode === "恢复")
    draft = { text: local, wikiBaseText: original, baseVersion: "v1", version: "d1", savedAt: "2026-06-01T02:00:00Z" };
  call.mockResolvedValueOnce(initial);
  await renderDocument();
  if (mode === "恢复") act(() => session().restoreDraft());
  else {
    fireEvent.change(editor(), { target: { value: local } });
    call.mockResolvedValueOnce(next);
    await act(async () => session().rebind({ engine: { call }, autosave: () => false }));
  }
  expect(session().getSnapshot().state).toBe("conflict");
  expect(writes()).toEqual([]);
  call.mockResolvedValueOnce(next);
  await act(async () => session().keepMine());
  expect(session().getSnapshot().state).toBe("dirty");
  await save();
  expect(writes()).toHaveLength(1);
  expect(writes()[0]).toMatchObject({
    expectedVersion: "v2",
    text: expect.stringContaining("generatorVersion: second"),
  });
  expect(writes()[0].text).toContain("人写的部分与尚未落盘的编辑");
});

test("Wiki 保留修改前接收富文本尚未交付的末字", async () => {
  props.path = wikiFolder + "/结算输入.md";
  const text = homeText("wiki-12345", "first", "原文");
  const base = { path: props.path, version: "v1", text };
  cache.set(key("notes.read", { path: props.path }), success(base));
  call.mockResolvedValueOnce(base);
  await renderDocument();
  fireEvent.change(editor(), { target: { value: text + "未存" } });
  call.mockResolvedValueOnce({ ...base, text: homeText("wiki-12345", "second", "新正文"), version: "v2" });
  const detach = session().attachDrainer(() => session().setText(text + "未存末字"));
  try {
    await act(async () => session().keepMine());
  } finally {
    detach();
  }
  expect(editor().value).toContain("未存末字");
  await save();
  expect(writes()[0]).toMatchObject({ expectedVersion: "v2", text: expect.stringContaining("原文未存末字") });
});

test("Wiki 改名首页不能以用户刚输入的属性冒认，原路径换页后不显示旧稿", async () => {
  props.path = wikiFolder + "/新首页.md";
  const readKey = key("notes.read", { path: props.path });
  const base = { path: props.path, version: "v1", text: homeText("wiki-12345", "first", "原正文") };
  cache.set(readKey, success(base));
  call.mockResolvedValueOnce(base);
  const update = await renderDocument();
  const other = { ...base, version: "v2", text: homeText("wiki-54321", "second", "另一页") };
  fireEvent.change(editor(), { target: { value: other.text + "未保存的私人草稿" } });
  cache.set(readKey, success(other));
  update();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getByText(/已替换为另一篇/)).toBeTruthy();
  await act(async () => {
    expect(await session().flush()).toBe(false);
  });
  expect(writes()).toEqual([]);
  call.mockResolvedValueOnce(other);
  await expect(session().keepDraft()).rejects.toThrow(/知识页/);
  expect(call.mock.calls.filter(([name]) => name === "notes.draft.save")).toEqual([]);
  call.mockResolvedValueOnce(other);
  await act(async () => {
    expect(await session().discardEditsAndReload()).toBe(true);
  });
});

test("Wiki 同一路径换页后退出不能用旧稿覆盖新稿，恢复同一页后仍能保稿", async () => {
  props.path = wikiHome;
  const readKey = key("notes.read", { path: props.path });
  const base = { path: props.path, version: "v1", text: homeText("wiki-12345", "first", "原正文") };
  const other = { ...base, version: "v2", text: homeText("wiki-54321", "second", "另一页") };
  cache.set(readKey, success(base));
  call.mockResolvedValueOnce(base);
  await renderDocument();
  fireEvent.change(editor(), { target: { value: base.text + "人工稿" } });
  const saves = () => call.mock.calls.filter(([name]) => name === "notes.draft.save");
  call.mockResolvedValueOnce(other);
  await expect(session().flushForExit()).rejects.toThrow(/知识页/);
  expect(saves()).toEqual([]);
  expect(session().getSnapshot().hasUnsaved).toBe(true);
  call.mockResolvedValueOnce(base);
  await expect(session().flushForExit()).resolves.toBe("draft");
  expect(saves()).toHaveLength(1);
  expect(saves()[0]![1]).toMatchObject({ wikiBaseText: base.text, expectedDraftVersion: null });
  call.mockResolvedValueOnce(base);
});

test("Wiki 重新打开同路径的另一页时不提供旧稿恢复或删除", async () => {
  props.path = wikiHome;
  const base = { path: props.path, version: "v2", text: homeText("wiki-54321", "second", "另一页") };
  cache.set(key("notes.read", { path: props.path }), success(base));
  draft = {
    text: homeText("wiki-12345", "first", "人工稿"),
    baseVersion: "v1",
    savedAt: "2026-06-01T02:00:00Z",
    version: "d1",
  };
  call.mockResolvedValueOnce(base);
  await renderDocument();
  expect(session().getSnapshot().draft).toBeNull();
  expect(editor().value).toBe(base.text);
  expect(call.mock.calls.filter(([name]) => name === "notes.draft.discard")).toEqual([]);
});

test("Wiki 异版轮询读到与在编文本相同的内容时结束挂起核对", async () => {
  props.path = wikiEntity;
  const original = { path: props.path, text: "原文", version: "v1" };
  cache.set(key("notes.read", { path: props.path }), success(original));
  await renderDocument();
  vi.useFakeTimers();
  fireEvent.change(editor(), { target: { value: "同步的新稿" } });
  const delayed = Promise.withResolvers<typeof original>();
  call.mockReturnValueOnce(delayed.promise);
  session().notifyExternalChange();
  call.mockResolvedValueOnce({ ...original, text: "同步的新稿", version: "v2" });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2550);
  });
  expect(session().checkingWikiChange).toBe(false);
  expect(session().getSnapshot().state).toBe("conflict");
  await act(async () => delayed.resolve(original));
  expect(writes()).toEqual([]);
});

test("Wiki 默认自动保存等待核对，冲突期间不提交，显式解决后允许按新版本保存", async () => {
  autosave = true;
  props.path = wikiFolder + "/topics/改名.md";
  const readKey = key("notes.read", { path: props.path });
  cache.set(readKey, success({ path: props.path, version: "v1", text: "原文" }));
  const update = await renderDocument();
  vi.useFakeTimers();
  fireEvent.change(editor(), { target: { value: "原文与人工草稿" } });
  cache.set(readKey, pending);
  update();
  const published = { path: props.path, version: "v2", text: "新正文" };
  const read = Promise.withResolvers<typeof published>();
  call.mockReturnValueOnce(read.promise);
  cache.set(readKey, success(published));
  update();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
    expect(await session().flush()).toBe(false);
    read.resolve(published);
  });
  expect(session().getSnapshot()).toMatchObject({ state: "conflict", baseVersion: "v1" });
  fireEvent.change(editor(), { target: { value: "继续编辑草稿" } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
    expect(await session().flush()).toBe(false);
  });
  expect(writes()).toEqual([]);
  expect(editor().value).toBe("继续编辑草稿");
  call.mockResolvedValueOnce(published);
  await act(async () => fireEvent.click(screen.getByTestId("note-keep-mine")));
  call.mockResolvedValueOnce({ version: "v3" });
  await save();
  expect(writes()).toEqual([expect.objectContaining({ text: "继续编辑草稿", expectedVersion: "v2" })]);
  // 保存回执先到，授权查询仍为 v2，下一次自动保存须使用会话已确认的 v3。
  fireEvent.change(editor(), { target: { value: "保存回执后的新编辑" } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(writes()[1]).toEqual(expect.objectContaining({ text: "保存回执后的新编辑", expectedVersion: "v3" }));
});

test("Wiki 同版轮询可结束挂起的核对，迟到的外改响应不再制造冲突", async () => {
  autosave = true;
  props.path = wikiEntity;
  const original = { path: props.path, text: "原文", version: "v1" };
  cache.set(key("notes.read", { path: props.path }), success(original));
  await renderDocument();
  vi.useFakeTimers();
  fireEvent.change(editor(), { target: { value: "继续编辑" } });
  const delayed = Promise.withResolvers<typeof original>();
  call.mockReturnValueOnce(delayed.promise);
  session().notifyExternalChange();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2450);
  });
  expect(session().checkingWikiChange).toBe(true);
  expect(writes()).toEqual([]);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
    delayed.resolve({ ...original, text: "过时回执", version: "v0" });
  });
  expect(session().checkingWikiChange).toBe(false);
  expect(session().getSnapshot()).toMatchObject({ state: "dirty", baseVersion: "v1" });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(850);
  });
  expect(writes()).toEqual([expect.objectContaining({ text: "继续编辑", expectedVersion: "v1" })]);
});

test("Wiki 已见新版但复核失败仍保留冲突，旧请求未返回也不阻塞显式解决后的自动保存", async () => {
  autosave = true;
  props.path = wikiEntity;
  const readKey = key("notes.read", { path: props.path });
  const original = { path: props.path, version: "v1", text: "原文" };
  const published = { ...original, version: "v2", text: "新正文" };
  cache.set(readKey, success(original));
  const update = await renderDocument();
  vi.useFakeTimers();
  fireEvent.change(editor(), { target: { value: "未保存的原稿" } });
  const delayed = Promise.withResolvers<typeof original>();
  call.mockReturnValueOnce(delayed.promise);
  session().notifyExternalChange();
  call.mockRejectedValueOnce(new Error("复核未完成"));
  cache.set(readKey, success(published));
  update();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
    expect(await session().flush()).toBe(false);
  });
  expect(session().getSnapshot()).toMatchObject({ state: "conflict", baseVersion: "v1", text: "未保存的原稿" });
  expect(writes()).toEqual([]);
  call.mockResolvedValueOnce(published);
  await act(async () => session().keepMine());
  fireEvent.change(editor(), { target: { value: "解决后的新编辑" } });
  call.mockResolvedValueOnce({ version: "v3" });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
    delayed.resolve(original);
  });
  expect(writes()).toEqual([expect.objectContaining({ text: "解决后的新编辑", expectedVersion: "v2" })]);
  expect(session().getSnapshot()).toMatchObject({ state: "saved", baseVersion: "v3" });
});

test("Wiki 策略刷新重挂时保留原稿，精确回读失败时隐藏，重建后按原版本提示冲突", async () => {
  props.path = wikiEntity;
  props.detail = <p>旧版详情</p>;
  const readKey = key("notes.read", { path: props.path });
  const originalFile = { path: props.path, text: "原文", version: "v1" };
  cache.set(readKey, success(originalFile));
  const show = (revision: number) => (
    <>
      <DocumentSessionConnection />
      {revision > 0 && <NoteDocument key={revision} {...props} />}
    </>
  );
  const view = render(show(1));
  await screen.findByRole("textbox", { name: "正文" });
  const original = session();
  const held = renderHook((path: string) => hasDesktopWikiDraft(useEngine(), path), { initialProps: props.path });
  expect(held.result.current).toBe(false);
  fireEvent.change(editor(), { target: { value: "原文与人工草稿" } });
  expect(original.getSnapshot().hasUnsaved).toBe(true);
  held.rerender(props.path);
  expect(held.result.current).toBe(true);
  held.rerender(props.path.replace("entities", "topics"));
  expect(held.result.current).toBe(false);
  const current = engine;
  for (const change of [
    { vaultId: "another" },
    { connectionGeneration: 2 },
    { endpoint: { host: { kind: "browser" } } },
  ]) {
    engine = { ...current, ...change };
    held.rerender(props.path);
    expect(held.result.current).toBe(false);
  }
  engine = current;
  held.unmount();

  cache.set(readKey, pending);
  await act(async () => view.rerender(show(2)));
  expect(session()).toBe(original);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByText("旧版详情")).toBeNull();
  expect(await original.flush()).toBe(false);
  cache.set(readKey, { ...failure(originalFile), error: new Error("资料不存在或不可访问") });
  view.rerender(show(2));
  expect(screen.getByText("资料不存在或不可访问")).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByText("旧版详情")).toBeNull();
  expect(await original.flush()).toBe(false);
  expect(call.mock.calls.filter(([name]) => name === "notes.draft.save")).toEqual([]);

  const published = { ...originalFile, text: "重新发布的正文", version: "v2" };
  call.mockResolvedValueOnce(published);
  cache.set(readKey, success(published));
  view.rerender(show(2));
  await screen.findByTestId("note-save-conflict");
  expect(session()).toBe(original);
  expect(original.getSnapshot()).toMatchObject({ state: "conflict", baseVersion: "v1", hasUnsaved: true });
  expect(editor().value).toBe("原文与人工草稿");
  expect(writes()).toEqual([]);
  view.rerender(show(0));
  await waitFor(() => expect(session()).toBeUndefined());
});

test("Web 当前路径重查断线时只读，原页重试获准后仍能保存同版草稿", async () => {
  const endpoint = {
    vaultId,
    baseUrl: location.origin,
    host: { kind: "browser" as const, generation: "test", sessionId: "test", draftScopeId: props.path },
  };
  switchBrowserDraftScope(endpoint);
  engine = { ...engine, endpoint };
  await renderDocument();
  const original = session();
  fireEvent.change(editor(), { target: { value: "原文以及末字" } });
  expect(browserDraftEntries(endpoint)[0]?.value).toContain("原文以及末字");
  const read = Promise.withResolvers<unknown>();
  call.mockImplementationOnce(() => read.promise);
  act(() => original.revalidateBrowserAccess());
  const paused = editor().readOnly;
  await act(async () => {
    read.reject(new Error("offline"));
  });
  expect(paused).toBe(true);
  expect(editor().readOnly).toBe(true);
  await save();
  expect(writes()).toEqual([]);
  fireEvent.click(await screen.findByRole("button", { name: "重试" }));
  await waitFor(() => expect(editor().readOnly).toBe(false));
  expect(session()).toBe(original);
  expect(original.currentText()).toBe("原文以及末字");
  expect(retry).not.toHaveBeenCalled();
  expect(call.mock.calls.filter(([name]) => name === "notes.read")).toHaveLength(3);
  await save();
  expect(writes()).toEqual([expect.objectContaining({ text: "原文以及末字", expectedVersion: "v1" })]);
  expect(browserDraftEntries(endpoint)).toEqual([]);
});

test.each([
  ["元数据未到", vaultKey, pending],
  ["元数据失败仍有旧值", vaultKey, failure(metadata)],
  ["明确只读", vaultKey, success({ ...metadata, readOnly: true })],
  ["切库旧值", vaultKey, success({ ...metadata, id: "another" })],
  ["授权未到", grantsKey(1), pending],
  ["授权失败仍有旧值", grantsKey(1), failure(granted)],
  ["缺少正文写权限", grantsKey(1), success([])],
] as const)("%s 仍可读原文，拒绝修改，恢复后同一会话可保存", async (_, k, state) => {
  cache.set(k, state);
  const update = await renderDocument();
  const original = session();
  expect(editor().readOnly).toBe(true);
  expect(editor().value).toBe("原文");
  expect(screen.queryByTestId("note-save")).toBeNull();
  fireEvent.change(editor(), { target: { value: "拒绝修改" } });
  await save();
  expect(original.currentText()).toBe("原文");
  expect(writes()).toEqual([]);
  if (state.status === "error") {
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(retry).toHaveBeenCalledOnce();
  }
  cache.set(vaultKey, success(metadata));
  cache.set(grantsKey(1), success(granted));
  update();
  expect(session()).toBe(original);
  expect(editor().readOnly).toBe(false);
  fireEvent.change(editor(), { target: { value: "恢复后" } });
  await save();
  expect(writes()).toEqual([expect.objectContaining({ path: props.path, text: "恢复后", expectedVersion: "v1" })]);
});

test("改名前排空、快捷键及菜单保存都在写入点重查，权限恢复前保留原稿", async () => {
  const update = await renderDocument();
  fireEvent.change(editor(), { target: { value: "未提交" } });
  const ready = Promise.withResolvers<void>();
  const detach = session().attachDrainer(() => ready.promise);
  const move = documentSessions.flushPaths(vaultId, [props.path]);
  cache.set(grantsKey(1), success([]));
  await act(async () => {
    ready.resolve();
    expect(await move).toBe(false);
  });
  detach();
  update();
  await save();
  await act(async () => menu?.({ document: documentId, kind: "save" }));
  expect(writes()).toEqual([]);
  expect(session().getSnapshot()).toMatchObject({ text: "未提交", hasUnsaved: true, writeUnconfirmed: false });
  cache.set(grantsKey(1), success(granted));
  update();
  expect(editor().value).toBe("未提交");
  await save();
  expect(writes()).toEqual([expect.objectContaining({ text: "未提交", expectedVersion: "v1" })]);
});

test("缓存不可确认时暂停自动保存，重获权限后沿用旧版本，已送达写入仍接收原回执", async () => {
  autosave = true;
  const update = await renderDocument();
  const receipt = Promise.withResolvers<{ version: string }>();
  vi.useFakeTimers();
  fireEvent.change(editor(), { target: { value: "待保存" } });
  cache.delete(vaultKey);
  update();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(writes()).toEqual([]);
  expect(editor().value).toBe("待保存");
  call.mockReturnValueOnce(receipt.promise);
  cache.set(vaultKey, success(metadata));
  update();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(writes()).toEqual([expect.objectContaining({ text: "待保存", expectedVersion: "v1" })]);
  cache.set(grantsKey(1), success([]));
  update();
  await act(async () => {
    receipt.resolve({ version: "v2" });
    await receipt.promise;
  });
  expect(session().getSnapshot()).toMatchObject({ baseVersion: "v2", hasUnsaved: false });
  expect(writes()).toHaveLength(1);
});

test("同库新连接不能沿用旧代写权限，草稿等到授权确认后才可恢复", async () => {
  draft = { text: "昨日草稿", baseVersion: "v1", savedAt: "2026-06-01T02:00:00Z", version: "d1" };
  const show = () => (
    <>
      <DocumentSessionConnection />
      <NoteDocument {...props} />
    </>
  );
  const view = render(show());
  await screen.findByRole("textbox", { name: "正文" });
  expect(editor().readOnly).toBe(false);
  engine = { ...engine, connectionGeneration: 2 };
  await act(async () => view.rerender(show()));
  await screen.findByRole("textbox", { name: "正文" });
  expect(editor().readOnly).toBe(true);
  const restore = () => screen.getByTestId("note-draft-restore") as HTMLButtonElement;
  expect(restore().disabled).toBe(true);
  expect(editor().value).toBe("原文");
  expect(session().getSnapshot().draft?.text).toBe("昨日草稿");
  cache.set(grantsKey(2), success(granted));
  view.rerender(show());
  fireEvent.click(restore());
  expect(editor().value).toBe("昨日草稿");
  await save();
  expect(writes()).toEqual([expect.objectContaining({ text: "昨日草稿", expectedVersion: "v1" })]);
});

test("首次待定时可切到只读源码，保存状态通知中撤权不提交，恢复后再停放只保存一次", async () => {
  autosave = true;
  cache.delete(vaultKey);
  const update = await renderDocument();
  await act(async () => {
    fireEvent.change(screen.getByTestId("note-toolbar").querySelector("select")!, { target: { value: "source" } });
  });
  expect(editor().dataset.mode).toBe("source");
  expect(editor().readOnly).toBe(true);
  cache.set(vaultKey, success(metadata));
  update();
  fireEvent.change(editor(), { target: { value: "源码草稿" } });
  const original = session();
  const stop = original.subscribe(() => {
    if (original.getSnapshot().state === "saving") cache.set(vaultKey, success({ ...metadata, readOnly: true }));
  });
  await save();
  stop();
  expect(writes()).toEqual([]);
  expect(original.getSnapshot()).toMatchObject({ state: "dirty", text: "源码草稿", writeUnconfirmed: false });
  cache.set(vaultKey, success(metadata));
  update();
  const release = documentSessions.retainForPark(original);
  try {
    cleanup();
    await waitFor(() => expect(original.getSnapshot().hasUnsaved).toBe(false));
    expect(writes()).toEqual([expect.objectContaining({ text: "源码草稿", expectedVersion: "v1" })]);
  } finally {
    await release();
  }
});

test("撤权时同步收下富编辑桥内的末字，只保留撤权前原稿，关闭不写正文", async () => {
  bridge = { pending: null };
  const update = await renderDocument();
  bridge.pending = "原文末字";
  expect(session().currentText()).toBe("原文");
  cache.set(grantsKey(1), success([]));
  update();
  expect(editor().readOnly).toBe(true);
  expect(session().currentText()).toBe("原文末字");
  fireEvent.change(editor(), { target: { value: "只读后新输入" } });
  expect(session().currentText()).toBe("原文末字");
  cleanup();
  await waitFor(() => expect(documentSessions.get(vaultId, props.path)).toBeUndefined());
  expect(writes()).toEqual([]);
  expect(call.mock.calls.filter(([name]) => name === "notes.draft.save")).toEqual([
    ["notes.draft.save", expect.objectContaining({ text: "原文末字", baseVersion: "v1" }), expect.anything()],
  ]);
});

test.each(["mdx", "markdown", "txt", "json", "html"])(
  "%s 文本视图撤权时变只读，重试后按原版本恢复保存",
  async (ext) => {
    props.path += "." + ext;
    autosave = ext === "markdown";
    const show = () => <TextFileView path={props.path} language={ext === "json" ? "json" : "text"} />;
    const view = render(show());
    const editable = () => view.container.querySelector(".cm-content")?.getAttribute("contenteditable");
    await waitFor(() => expect(editable()).toBe("true"));
    const original = session();
    vi.useFakeTimers();
    act(() => original.setText("未保存正文", "plain"));
    cache.set(grantsKey(1), failure(granted));
    view.rerender(show());
    expect(editable()).toBe("false");
    expect(screen.getByText(/无法确认编辑权限/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(retry).toHaveBeenCalledOnce();
    cache.set(grantsKey(1), success([]));
    view.rerender(show());
    expect(screen.getByText(/没有保存笔记的权限/)).toBeTruthy();
    if (!autosave) expect((screen.getByTestId("note-save") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(screen.getByTestId("file-text-view"), { key: "s", ctrlKey: true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(writes()).toEqual([]);
    expect(session().currentText()).toBe("未保存正文");
    cache.set(grantsKey(1), success(granted));
    view.rerender(show());
    expect(session()).toBe(original);
    expect(editable()).toBe("true");
    await act(async () => {
      if (!autosave) fireEvent.click(screen.getByTestId("note-save"));
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(writes()).toEqual([expect.objectContaining({ text: "未保存正文", expectedVersion: "v1" })]);
  },
);

test("当前查询暂不可用时，关闭仍保留草稿，不冒充保存成功或确定撤权", async () => {
  autosave = true;
  const update = await renderDocument();
  fireEvent.change(editor(), { target: { value: "应保留" } });
  cache.delete(grantsKey(1));
  update();
  expect(screen.getByText(/正在确认编辑权限/)).toBeTruthy();
  cleanup();
  await waitFor(() => expect(documentSessions.get(vaultId, props.path)).toBeUndefined());
  expect(writes()).toEqual([]);
  expect(call.mock.calls.filter(([name]) => name === "notes.draft.save")).toEqual([
    ["notes.draft.save", expect.objectContaining({ text: "应保留", baseVersion: "v1" }), expect.anything()],
  ]);
});
