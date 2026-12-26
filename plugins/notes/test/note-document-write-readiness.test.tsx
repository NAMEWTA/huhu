// @vitest-environment jsdom
import "./editor-range-geometry.js";
import { browserDraftEntries, switchBrowserDraftScope } from "@huhu/workbench";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useRef, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { NoteDocument, preloadEditorSurface, type NoteDocumentProps } from "../src/ui/NoteDocument.js";
import { TextFileView } from "../src/ui/viewers/TextFileView.js";
import { documentSessions, DocumentSessionConnection } from "../src/ui/documents/useDocumentSession.js";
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
  default: function Surface({ readOnly, value, onChange, mode, onPort }: NoteEditorSurfaceProps) {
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
