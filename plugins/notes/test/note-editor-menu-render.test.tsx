// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { act, startTransition, Suspense, use, useLayoutEffect, useState, type ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import type { CommentRouteDeps, CoreRouteDeps, HostRoutes, RichMarkdownEditorProps } from "@huhu/editor/rich";
import NoteEditorSurface, { type NoteEditorSurfaceProps } from "../src/ui/documents/NoteEditorSurface.js";

const probe = vi.hoisted(() => ({
  engine: { vaultId: "fixture", connectionGeneration: 1, endpoint: { host: { kind: "desktop" } } },
  epoch: 1,
  root: vi.fn<(routes: HostRoutes) => void>(),
  core: vi.fn<(deps: CoreRouteDeps) => HostRoutes>(() => ({})),
  editor: vi.fn<(props: RichMarkdownEditorProps) => void>(),
  comments: vi.fn<(routes: CommentRouteDeps) => void>(),
  equivalent: vi.fn(() => true),
  references: { pages: [], search: vi.fn() },
}));

// Render the production surface and comments bridge. Count calls at the two
// rich-editor boundaries without starting a provider or a real filesystem.
vi.mock("@huhu/editor/rich", () => ({
  OkRoot({ children, routes }: { children: ReactNode; routes: HostRoutes }) {
    probe.root(routes);
    return <>{children}</>;
  },
  RichMarkdownEditor(props: RichMarkdownEditorProps) {
    probe.editor(props);
    return <div data-testid="editor">{props.value}</div>;
  },
  markdownSemanticallyUnchanged: probe.equivalent,
  commentRoutes(deps: CommentRouteDeps) {
    probe.comments(deps);
    return {};
  },
  useCommentsReadOnlySync: vi.fn(),
  registerCommentSelectionSource: () => () => {},
  coreRoutes: probe.core,
  uploadRoutes: () => ({}),
  preloadSourceMode: vi.fn(),
}));
vi.mock("../src/ui/documents/useDocumentSession.js", () => ({
  documentProviderScope: (engine: typeof probe.engine) => `${engine.vaultId}:${engine.connectionGeneration}`,
  documentSessions: { get: () => ({ id: { epoch: probe.epoch } }) },
}));
vi.mock("../src/ui/useKnowledgeLocale.js", () => ({ useKnowledgeEditorLocale: () => "zh-Hans" }));
vi.mock("@huhu/workbench", () => ({
  host: () => undefined,
  useCapability: () => ({ data: { readOnly: false } }),
  useEngine: () => probe.engine,
  useEngineEvents: () => {},
  useReferenceCandidates: () => probe.references,
}));

afterEach(() => {
  cleanup();
  probe.epoch = 1;
  probe.engine = { ...probe.engine, connectionGeneration: 1 };
  vi.clearAllMocks();
});

function handlers() {
  const release = vi.fn();
  return {
    onChange: vi.fn(),
    retainSession: vi.fn(() => release),
    onRevealSource: vi.fn(),
    onOpen: vi.fn(),
    onRevealPath: vi.fn(),
  };
}
function inputs(): NoteEditorSurfaceProps {
  return {
    path: "draft.md",
    value: "原稿",
    persistedPropertySource: "原稿",
    mode: "rich",
    readOnly: false,
    notes: [{ path: "draft.md", title: "原稿" }],
    referenceEntries: [],
    onPort: vi.fn(),
    linkPreviewsEnabled: true,
    flush: vi.fn(async () => true),
    ...handlers(),
  };
}
function currentEditor() {
  return probe.editor.mock.calls.at(-1)![0];
}

test("笔记操作菜单打开、交接移动弹窗和退场不重复渲染正文，原有入口使用已提交的新回调", () => {
  const original = inputs();
  const last = handlers();
  // NotesModule and NoteDocument recreate these closures on each overlay change.
  function Document({ menu, events }: { menu: string; events: ReturnType<typeof handlers> }) {
    return (
      <>
        <output>{menu}</output>
        <NoteEditorSurface {...original} {...events} />
      </>
    );
  }
  const first = handlers();
  const page = render(<Document menu="关闭" events={first} />);
  const initial = currentEditor();
  const editor = page.getByTestId("editor");
  const calls = [probe.root.mock.calls.length, probe.editor.mock.calls.length];
  expect(calls).toEqual([1, 1]);
  for (const state of ["文件操作菜单", "移动文件", "退场完成"]) {
    page.rerender(<Document menu={state} events={state === "退场完成" ? last : handlers()} />);
    expect(page.getByText(state)).toBeTruthy();
    expect(page.getByTestId("editor")).toBe(editor);
  }
  expect([probe.root.mock.calls.length, probe.editor.mock.calls.length]).toEqual(calls);
  initial.onChange("新正文");
  initial.assetActions!.open("other.md");
  initial.assetActions!.reveal("draft.md");
  initial.onRevealSource!();
  initial.retainSession!()();
  expect(first.onChange).not.toHaveBeenCalled();
  expect(last.onChange).toHaveBeenCalledWith("新正文", probe.equivalent);
  expect(last.onOpen).toHaveBeenCalledWith("other.md");
  expect(last.onRevealPath).toHaveBeenCalledWith("draft.md");
  expect(last.onRevealSource).toHaveBeenCalledOnce();
  expect(last.retainSession).toHaveBeenCalledOnce();
});

test("页面清单晚到和撤权时刷新同一编辑器的路由，等待和正文输入期间复用清单", async () => {
  const original = inputs();
  const page = render(<NoteEditorSurface {...original} notes={[]} />);
  const mounted = page.getByTestId("editor");
  const routes = () => probe.root.mock.calls.at(-1)![0];
  const core = () => probe.core.mock.calls.at(-1)![0];
  const waiting = routes();
  page.rerender(<NoteEditorSurface {...original} notes={[]} value="链接到 [[目标]]" />);
  expect(routes()).toBe(waiting);
  expect(await core().listPages()).toEqual([]);
  const notes = [{ path: "目标.md", title: "目标" }];
  page.rerender(<NoteEditorSurface {...original} notes={notes} />);
  const loaded = routes();
  expect(loaded).not.toBe(waiting);
  expect(await core().listPages()).toMatchObject([{ docName: "目标", docExt: "md" }]);
  expect(await core().listDocuments()).toEqual([{ kind: "document", path: "目标.md", docName: "目标" }]);
  page.rerender(<NoteEditorSurface {...original} notes={notes} value="末字" mode="read" />);
  expect(routes()).toBe(loaded);
  page.rerender(<NoteEditorSurface {...original} notes={[]} />);
  expect(routes()).not.toBe(loaded);
  expect(await core().listPages()).toEqual([]);
  expect(await core().listDocuments()).toEqual([]);
  expect(page.getByTestId("editor")).toBe(mounted);
});

test("正文、读写权限、批注路径和会话变更仍到达编辑器，撤权结算可读取本次提交的回调", async () => {
  const original = inputs();
  function Document(props: NoteEditorSurfaceProps) {
    // Parent layout effects drain the previous writable port before passive port replacement.
    useLayoutEffect(() => {
      if (props.readOnly) currentEditor().onChange("输入末字");
    }, [props.readOnly]);
    return <NoteEditorSurface {...props} />;
  }
  const page = render(<Document {...original} />);
  const mounted = page.getByTestId("editor");
  const comments = probe.comments.mock.calls[0]![0];
  expect(comments.pathOf("target")).toBe("target.md");
  const changed = { ...original, value: "修改" };
  page.rerender(<Document {...changed} />);
  expect(page.getByTestId("editor")).toBe(mounted);
  expect(mounted.textContent).toBe("修改");
  const renamed = { ...changed, notes: [{ path: "target.mdx", title: "目标" }] };
  page.rerender(<Document {...renamed} />);
  expect(comments.pathOf("target")).toBe("target.mdx");
  expect(currentEditor().assetActions!.resolve("target.mdx", "wiki-link")).toBe("target.mdx");
  const revoked = { ...renamed, readOnly: true, ...handlers() };
  page.rerender(<Document {...revoked} />);
  expect(currentEditor().readOnly).toBe(true);
  expect(revoked.onChange).toHaveBeenCalledWith("输入末字", probe.equivalent);
  expect(original.onChange).not.toHaveBeenCalled();
  page.rerender(<Document {...renamed} />);
  expect(currentEditor().readOnly).toBe(false);
  const next = { ...renamed, ...handlers(), onPort: vi.fn(), flush: vi.fn(async () => true) };
  page.rerender(<Document {...next} />);
  const active = currentEditor();
  expect(active.onPort).toBe(next.onPort);
  active.retainSession!()();
  expect(next.retainSession).toHaveBeenCalledOnce();
  await comments.flush("draft");
  expect(next.flush).toHaveBeenCalledOnce();
  expect(original.flush).not.toHaveBeenCalled();
  page.rerender(<Document {...next} path="next.md" mode="source" notes={[]} />);
  expect(currentEditor()).toMatchObject({ docName: "next", mode: "source" });
  expect(probe.comments.mock.calls.at(-1)![0].pathOf("target")).toBe("target.md");
  expect(currentEditor().assetActions!.resolve("target.mdx", "wiki-link")).toBeNull();
});

test("批注路由在重命名渲染挂起时保留原路径和保存回调，提交后一起切换", async () => {
  const original = { ...inputs(), notes: [{ path: "target.md", title: "目标" }] };
  const renamed = {
    ...original,
    value: "新稿",
    notes: [{ path: "target.mdx", title: "目标" }],
    flush: vi.fn(async () => false),
  };
  const gate = Promise.withResolvers<void>();
  function Pause() {
    use(gate.promise);
    return null;
  }
  function Document() {
    const [pending, setPending] = useState(false);
    return (
      <>
        <button onClick={() => startTransition(() => setPending(true))}>重命名</button>
        <Suspense fallback="等待">
          <NoteEditorSurface {...(pending ? renamed : original)} />
          {pending && <Pause />}
        </Suspense>
      </>
    );
  }
  const page = render(<Document />);
  const comments = probe.comments.mock.calls[0]![0];
  await act(async () => page.getByRole("button", { name: "重命名" }).click());
  // The bridge has rendered new props, but the visible editor still owns the routes.
  expect(currentEditor().value).toBe("新稿");
  expect(page.getByTestId("editor").textContent).toBe("原稿");
  expect(comments.pathOf("target")).toBe("target.md");
  await comments.flush("draft");
  expect(original.flush).toHaveBeenCalledOnce();
  expect(renamed.flush).not.toHaveBeenCalled();

  await act(async () => {
    gate.resolve();
    await gate.promise;
  });
  expect(page.getByTestId("editor").textContent).toBe("新稿");
  expect(comments.pathOf("target")).toBe("target.mdx");
  await expect(comments.flush("draft")).rejects.toThrow("文档还没有保存成功");
  expect(renamed.flush).toHaveBeenCalledOnce();
  expect(original.flush).toHaveBeenCalledOnce();
});

test.each(["换路径", "同路径重连", "同路径重开"])("%s后旧编辑器的结算和停放只交给原会话", (change) => {
  const original = inputs();
  const next = inputs();
  const page = render(<NoteEditorSurface {...original} />);
  const previous = currentEditor();
  if (change === "换路径") next.path = "other.md";
  if (change === "同路径重连") probe.engine = { ...probe.engine, connectionGeneration: 2 };
  if (change === "同路径重开") probe.epoch++;
  page.rerender(<NoteEditorSurface {...next} />);
  previous.onChange("退场末字");
  previous.retainSession!()();
  expect(original.onChange).toHaveBeenCalledWith("退场末字", probe.equivalent);
  expect(original.retainSession).toHaveBeenCalledOnce();
  expect(next.onChange).not.toHaveBeenCalled();
  expect(next.retainSession).not.toHaveBeenCalled();
  currentEditor().onChange("当前正文");
  currentEditor().retainSession!()();
  expect(next.onChange).toHaveBeenCalledWith("当前正文", probe.equivalent);
  expect(next.retainSession).toHaveBeenCalledOnce();
});

test("尚未提交的菜单渲染不会替换已显示编辑器的操作回调", () => {
  const original = inputs();
  const next = handlers();
  const pending = new Promise<never>(() => {});
  const pause = vi.fn();
  function Preview() {
    const [blocked, setBlocked] = useState(false);
    return (
      <>
        <button onClick={() => startTransition(() => setBlocked(true))}>打开菜单</button>
        <Suspense fallback="等待">
          <NoteEditorSurface {...original} {...(blocked ? next : {})} />
          {blocked && <Pause />}
        </Suspense>
      </>
    );
  }
  function Pause(): never {
    pause();
    throw pending;
  }
  const page = render(<Preview />);
  const committed = currentEditor();
  fireEvent.click(page.getByRole("button", { name: "打开菜单" }));
  expect(pause).toHaveBeenCalled();
  expect(page.queryByText("等待")).toBeNull();
  expect(page.getByTestId("editor").textContent).toBe("原稿");
  committed.assetActions!.open("draft.md");
  expect(original.onOpen).toHaveBeenCalledWith("draft.md");
  expect(next.onOpen).not.toHaveBeenCalled();
});
