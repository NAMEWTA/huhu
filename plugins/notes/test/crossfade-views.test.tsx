// @vitest-environment jsdom
import { MOTION_TOKENS, MotionProvider } from "@huhu/ui";
import { EngineProvider, onOpenTaskRequest, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { setTimeout as delay } from "node:timers/promises";
import { act, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { KnowledgeMemoryPanel } from "../src/ui/KnowledgeMemory.js";
import { KnowledgeSearch } from "../src/ui/KnowledgeSearch.js";
import { NoteInspector, type InspectorTab } from "../src/ui/NoteInspector.js";
import { isPolicyScopedNoteRead } from "../src/ui/NotesModuleExplorer.js";
import { HtmlView } from "../src/ui/viewers/HtmlPreview.js";

// The comments host, the source list and the text editor are other surfaces with their own tests.
vi.mock("../src/ui/comments/CommentsHost.js", () => ({ CommentsHost: () => <div data-testid="comments-host" /> }));
vi.mock("../src/ui/KnowledgeSources.js", () => ({ KnowledgeSources: () => <div data-testid="sources-host" /> }));
vi.mock("../src/ui/viewers/TextFileView.js", () => ({
  TextFileView: ({ toolbarLead }: { toolbarLead?: ReactNode }) => (
    <div data-testid="file-text-view">
      {toolbarLead}
      <textarea data-testid="source-editor" />
    </div>
  ),
}));
const session = { flush: vi.fn(async () => true) };
vi.mock("../src/ui/documents/useDocumentSession.js", () => ({
  useDocumentSession: () => ({ session, snap: { baseVersion: "v1", hasUnsaved: false, loaded: true } }),
}));

const ok = (data: unknown) => Response.json({ ok: true, data });
type Call = { capability: string; input: Record<string, unknown> };
let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let calls: Call[];
let handlers: Record<string, (input: Record<string, unknown>, init: RequestInit) => Response | Promise<Response>>;
let preference: "full" | "reduced" = "full";
/** Animations stay running until a test releases them, so the "both layers present" state can be observed. */
const running: (() => void)[] = [];
const animate = vi.fn(() => ({
  finished: new Promise<void>((resolve) => running.push(resolve)),
  cancel() {},
  finish() {},
}));
const release = () => act(async () => running.splice(0).forEach((resolve) => resolve()));
let serial = 0;
let socket: WebSocket;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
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
  Object.assign(HTMLElement.prototype, { animate });
  animate.mockClear();
  running.length = 0;
  session.flush.mockClear();
  preference = "full";
  calls = [];
  handlers = {
    "notes.backlinks": () => ok([{ path: "A.md", title: "甲" }]),
    "tasks.list": () => ok([]),
    "settings.get": () => ok({ editor: { autosave: true } }),
  };
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    if (url.endsWith("/api/v1/capabilities?view=names")) {
      calls.push({ capability: "capabilities.discovered", input: {} });
      return Promise.resolve(Response.json([{ name: "gateway.policy.update" }]));
    }
    const { capability, input } = JSON.parse(String(init.body)) as Call;
    calls.push({ capability, input });
    return Promise.resolve((handlers[capability] ?? (() => ok(null)))(input, init));
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
  vi.unstubAllGlobals();
});

async function waitFor(assert: () => void) {
  await vi.waitFor(async () => {
    await act(() => delay(0));
    assert();
  });
}
const wrap = (node: ReactNode) => (
  <MotionProvider preference={preference}>
    <EngineProvider
      commitBoundary={flushSync}
      endpoint={{
        baseUrl: "http://crossfade.test",
        vaultId: "crossfade-" + ++serial,
        host: {
          kind: "browser" as const,
          sessionId: "test-session",
          draftScopeId: "test-draft-scope",
          generation: "test-generation",
        },
      }}
    >
      {node}
    </EngineProvider>
  </MotionProvider>
);
const click = (element: Element) => act(async () => (element as HTMLElement).click());
const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    setValue.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const tab = (name: string) =>
  [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find((item) => item.textContent?.trim() === name)!;
const panes = (scope: ParentNode = container) => [...scope.querySelectorAll<HTMLElement>(".hu-crossfade-pane")];
const layers = (scope?: ParentNode) => panes(scope).map((pane) => pane.dataset["layer"]);

function Inspector({
  onNavigate,
  visible = true,
  active = true,
  path = "Note.md",
  initial = "outline",
}: {
  onNavigate?: (module: string) => void;
  visible?: boolean;
  active?: boolean;
  path?: string;
  initial?: InspectorTab;
} = {}) {
  const [current, setCurrent] = useState<InspectorTab>(initial);
  return (
    <div>
      <textarea data-testid="editor" defaultValue="正文里的一些文字" />
      <NoteInspector
        id="inspector"
        path={path}
        open={visible}
        active={active}
        headings={[{ line: 1, level: 1, title: "标题" } as never]}
        tab={current}
        onTab={setCurrent}
        notePaths={[]}
        flush={async () => true}
        readOnly={false}
        onClose={() => undefined}
        onOpen={() => undefined}
        onJump={() => undefined}
        onOpenHistory={() => undefined}
        {...(onNavigate && { onNavigate })}
      />
    </div>
  );
}

test("关联任务先提交当前任务 ID，再打开任务模块", async () => {
  handlers["tasks.list"] = () =>
    ok([{ id: "task-related", title: "整理会议", status: "open", references: [{ kind: "file", path: "Note.md" }] }]);
  const openTask = vi.fn();
  const unregister = onOpenTaskRequest(openTask);
  try {
    const navigate = vi.fn((module: string) => {
      expect(module).toBe("tasks");
      expect(openTask).toHaveBeenCalledExactlyOnceWith("task-related", undefined);
    });
    await act(async () => root.render(wrap(<Inspector onNavigate={navigate} />)));
    await click(tab("关联"));
    await waitFor(() => expect(container.querySelector('[data-testid="related-task"]')).not.toBeNull());
    await click(container.querySelector<HTMLButtonElement>('[data-testid="related-task"]')!);
    expect(navigate).toHaveBeenCalledTimes(1);
  } finally {
    unregister();
  }
});

test("文档详情分区 03：200ms 淡入淡出，离场分区立刻惰性，结束后只剩当前分区；编辑器选区与焦点不动", async () => {
  await act(async () => root.render(wrap(<Inspector />)));
  const editor = container.querySelector<HTMLTextAreaElement>('[data-testid="editor"]')!;
  await act(async () => {
    editor.focus();
    editor.setSelectionRange(2, 5);
  });
  await click(tab("关联"));
  expect(layers(container.querySelector(".notes-inspector-switch")!).sort()).toEqual(["active", "leaving"]);
  const leaving = container.querySelector<HTMLElement>('.hu-crossfade-pane[data-layer="leaving"]')!;
  expect(leaving.hasAttribute("inert")).toBe(true);
  expect(leaving.getAttribute("aria-hidden")).toBe("true");
  expect(leaving.textContent).toContain("标题");
  expect(animate).toHaveBeenCalled();
  await release();
  await waitFor(() => expect(panes(container.querySelector(".notes-inspector-switch")!)).toHaveLength(1));
  expect(container.querySelector('[role="tabpanel"]')?.textContent).toContain("甲");
  expect(container.querySelector('[data-testid="editor"]')).toBe(editor);
  expect(document.activeElement).toBe(editor);
  expect([editor.selectionStart, editor.selectionEnd]).toEqual([2, 5]);
});

test("文档详情分区：快速连续切换只保留最后一次意图，没有残留分区", async () => {
  await act(async () => root.render(wrap(<Inspector />)));
  await click(tab("关联"));
  await click(tab("批注"));
  await click(tab("大纲"));
  expect(panes(container.querySelector(".notes-inspector-switch")!).length).toBeLessThanOrEqual(2);
  await release();
  await waitFor(() => expect(panes(container.querySelector(".notes-inspector-switch")!)).toHaveLength(1));
  expect(container.querySelector('[role="tabpanel"]')?.getAttribute("aria-label")).toBe("大纲");
});

test("文档详情分区：减少动效直接换成目标分区", async () => {
  preference = "reduced";
  await act(async () => root.render(wrap(<Inspector />)));
  await click(tab("关联"));
  expect(panes(container.querySelector(".notes-inspector-switch")!)).toHaveLength(1);
  expect(animate).not.toHaveBeenCalled();
});

const result = (title: string, corpus = "memory", requested = "auto") => ({
  route: { requested, reason: requested === "auto" ? "memory_match" : "explicit_view", used: [corpus] },
  freshness: { state: "current" },
  hits: [
    {
      ref: "huhu://knowledge/memory/memory-aaaa1?revision=rev-aaaa1",
      corpus,
      title,
      snippet: "",
      freshness: { state: "current" },
      time: { recordedAt: "2026-01-01T00:00:00Z" },
      rootEvidenceIds: [],
      relevance: { lanes: ["fts"] },
      sourceRefs: [],
      trust: { status: "active", epistemic: "verified" },
    },
  ],
  coverage: { state: "complete" },
  index: { partial: false, relaxed: false },
  budget: { budgetExceeded: false },
});
const sessions = {
  status: "exact",
  sessions: [
    {
      sourceId: "source-aaaa1",
      session: { machine: "dev", sessionId: "s1" },
      status: "exact",
      updatedAt: "2026-01-02T00:00:00Z",
      hits: [],
    },
  ],
};
const searches = () => calls.filter((call) => call.capability === "knowledge.search").map((call) => call.input);
const revokePolicy = () =>
  act(async () =>
    socket.onmessage?.(
      new MessageEvent("message", {
        data: JSON.stringify({ seq: 1, type: "knowledge.policyChanged", vaultId: "crossfade-" + serial, payload: {} }),
      }),
    ),
  );
const submit = () =>
  click(
    [...container.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent?.trim() === "检索")!,
  );

test("知识检索视图 03：文档结果与会话结果互相淡入淡出，减少动效时直接替换", async () => {
  const documents = Promise.withResolvers<Response>();
  const history = Promise.withResolvers<Response>();
  handlers["knowledge.search"] = () => documents.promise;
  handlers["knowledge.sessions.search"] = () => history.promise;
  await act(async () => root.render(wrap(<KnowledgeSearch open={() => undefined} />)));
  const results = () => container.querySelector<HTMLElement>(".notes-kn-results")!;
  const loading = () => results().querySelector('[data-layer="active"] p[role="status"]');
  const expectLoadingMessage = () => {
    expect(loading()?.textContent).toBe("正在检索授权范围内的候选…");
    expect(loading()?.children).toHaveLength(0);
  };
  await type(container.querySelector<HTMLInputElement>('input[aria-label="知识查询"]')!, "主题");
  await submit();
  await waitFor(expectLoadingMessage);
  await act(async () => documents.resolve(ok(result("深色主题"))));
  await waitFor(() => expect(container.textContent).toContain("深色主题"));
  expect(searches()).toEqual([{ query: "主题", view: "auto", freshness: "required" }]);
  expect(results().textContent).toContain("词法");
  expect(results().textContent).not.toMatch(/向量|余弦|使用词法检索/);
  expect(loading()).toBeNull();
  expect(layers(results())).toEqual(["active"]);

  await click(tab("会话"));
  await submit();
  await waitFor(expectLoadingMessage);
  await act(async () => history.resolve(ok(sessions)));
  await waitFor(() => expect(container.textContent).toContain("dev · s1"));
  expect(loading()).toBeNull();
  expect(animate).toHaveBeenCalled();
  expect(layers(results()).sort()).toEqual(["active", "leaving"]);
  await release();
  await waitFor(() => expect(layers(results())).toEqual(["active"]));
  expect(container.textContent).not.toContain("深色主题");
});

test("原文、Wiki 与记忆按已执行的视图渐变 200ms，晚到结果不会重新出现", async () => {
  const wiki = Promise.withResolvers<Response>();
  handlers["knowledge.search"] = (input) => {
    if (input.view === "wiki") return wiki.promise;
    return input.view === "raw" ? ok(result("原文结果", "raw", "raw")) : ok(result("记忆结果", "memory", "memory"));
  };
  await act(async () => root.render(wrap(<KnowledgeSearch open={() => undefined} />)));
  await type(container.querySelector<HTMLInputElement>('input[aria-label="知识查询"]')!, "主题");
  await click(tab("原文"));
  await submit();
  const results = () => container.querySelector<HTMLElement>(".notes-kn-results")!;
  const active = () => results().querySelector<HTMLElement>('[data-layer="active"]')!;
  const outgoing = () => results().querySelector<HTMLElement>('[data-layer="leaving"]');
  await waitFor(() => expect(active().textContent).toContain("原文结果"));
  expect(active().dataset.pane).toBe("raw");

  await click(tab("Wiki"));
  expect(active().dataset.pane).toBe("raw");
  expect(animate).not.toHaveBeenCalled();
  await submit();
  expect(active().dataset.pane).toBe("wiki");
  expect(outgoing()?.dataset.pane).toBe("raw");
  expect(outgoing()?.hasAttribute("inert")).toBe(true);
  expect(animate.mock.calls).toHaveLength(2);
  for (const [, timing] of vi.mocked(HTMLElement.prototype.animate).mock.calls)
    expect(timing).toMatchObject({ duration: MOTION_TOKENS.peer, easing: MOTION_TOKENS.easeOut });

  await click(tab("记忆"));
  await submit();
  expect(active().dataset.pane).toBe("memory");
  expect(outgoing()?.dataset.pane).toBe("wiki");
  await act(async () => wiki.resolve(ok(result("晚到的 Wiki", "wiki", "wiki"))));
  await waitFor(() => expect(active().textContent).toContain("记忆结果"));
  expect(results().textContent).not.toContain("晚到的 Wiki");
  await release();
  expect(layers(results())).toEqual(["active"]);

  await revokePolicy();
  expect(active().dataset.pane).toBe("idle");
  expect(outgoing()).toBeNull();
  expect(results().textContent).not.toContain("记忆结果");
});

test("知识检索：作用域在居中对话框里编辑，「应用」之前不触发也不改变查询；对话框里回车不会提交外层检索", async () => {
  handlers["knowledge.search"] = () => ok(result("深色主题"));
  await act(async () => root.render(wrap(<KnowledgeSearch open={() => undefined} />)));
  const trigger = [...container.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="dialog"]')].find((item) =>
    item.textContent?.includes("作用域"),
  )!;
  await click(trigger);
  const dialog = document.querySelector<HTMLDialogElement>("dialog[open]")!;
  expect(container.contains(dialog)).toBe(false);
  const project = dialog.querySelector<HTMLInputElement>("input")!;
  await type(project, "huhu");
  // Enter in the dialog submits the dialog's own form only.
  await act(async () => dialog.querySelector("form")!.requestSubmit());
  await release();
  expect(searches()).toEqual([]);
  expect(trigger.getAttribute("aria-pressed")).toBe("true");
  expect(document.querySelector("dialog[open]")).toBeNull();

  await type(container.querySelector<HTMLInputElement>('input[aria-label="知识查询"]')!, "主题");
  await submit();
  await waitFor(() => expect(searches().at(-1)).toMatchObject({ scope: { projectId: "huhu" } }));

  await click(trigger);
  await type(document.querySelector<HTMLInputElement>("dialog[open] input")!, "other");
  await act(async () =>
    document.querySelector("dialog[open]")!.dispatchEvent(new Event("cancel", { cancelable: true })),
  );
  await release();
  expect(document.querySelector("dialog[open]")).toBeNull();
  expect(trigger.getAttribute("aria-pressed")).toBe("true");
  await click(trigger);
  expect(document.querySelector<HTMLInputElement>("dialog[open] input")!.value).toBe("huhu");
});

test("W04 撤权发生在联合请求等待期间时丢弃晚到结果", async () => {
  const waiting = Promise.withResolvers<Response>();
  let signal: RequestInit["signal"];
  handlers["knowledge.search"] = (_, init) => {
    signal = init.signal;
    return waiting.promise;
  };
  await act(async () => root.render(wrap(<KnowledgeSearch initialQuery="项目.md" open={vi.fn()} />)));
  await waitFor(() => expect(searches()).toHaveLength(1));
  expect(signal?.aborted).toBe(false);
  await revokePolicy();
  expect(signal?.aborted).toBe(true);
  expect(container.querySelector(".notes-kn-results [data-pane=idle]")).not.toBeNull();
  await act(async () => waiting.resolve(ok(result("不可继续显示的结论"))));
  expect(container.textContent).not.toContain("不可继续显示的结论");
  expect(searches()).toEqual([{ query: "项目.md", view: "auto", freshness: "required" }]);
  expect(container.querySelector(".notes-kn-results [data-pane=idle]")).not.toBeNull();

  handlers["knowledge.search"] = () => ok(result("重新检索的结论"));
  await submit();
  await waitFor(() => expect(container.textContent).toContain("重新检索的结论"));
  expect(searches()).toEqual(Array(2).fill({ query: "项目.md", view: "auto", freshness: "required" }));
  expect(container.textContent).not.toContain("不可继续显示的结论");
});

function SearchPanel({ active = true }: { active?: boolean }) {
  // NotesModule also resets its own projections inside the host's synchronous policy boundary.
  const { vaultId } = useEngine();
  const qc = useQueryClient();
  useEngineEvents(({ type }) => {
    if (type === "knowledge.policyChanged")
      void qc.resetQueries({
        predicate: ({ queryKey: [id, name] }) => id === vaultId && isPolicyScopedNoteRead(name),
      });
  });
  return (
    <KnowledgeMemoryPanel
      active={active}
      writable
      canReview={false}
      pendingCount={0}
      sourceAction={vi.fn()}
      selection={undefined}
      select={vi.fn()}
      remember={vi.fn()}
      open={vi.fn()}
    />
  );
}

const reconnect = () =>
  act(() => {
    window.dispatchEvent(new Event("online"));
  });

const corePane = () => container.querySelector<HTMLElement>('[data-pane="core"]')!;
const coreButton = (name: string) =>
  [...corePane().querySelectorAll("button")].find((button) => button.textContent?.trim() === name)!;
const coreReads = () => ({
  context: calls.filter(({ capability }) => capability === "knowledge.context.get").length,
  candidates: searches().filter(({ view, query }) => view === "memory" && query === "*").length,
});
async function openMore(page: "agent" | "core") {
  await click(container.querySelector('button[aria-label="更多记忆功能"]')!);
  await click(document.querySelector(`[role="menuitem"][data-menu-action="${page}"]`)!);
  expect(container.querySelector(`[data-pane="${page}"]`)?.getAttribute("data-layer")).toBe("active");
}
const openCore = () => openMore("core");

test.each(["检索", "外层停放"])("A19 核心记忆切到%s后不随重连读取，恢复续页，撤权后须手动刷新", async (mode) => {
  function Panel() {
    const [active, setActive] = useState(true);
    return (
      <>
        <button id="toggle" onClick={() => setActive(!active)}>
          切换外层
        </button>
        <SearchPanel active={active} />
      </>
    );
  }
  handlers["knowledge.context.get"] = () => ok({ items: [], omittedCount: 0 });
  handlers["knowledge.search"] = ({ cursor }) =>
    ok({ ...result("列表"), hits: [], nextCursor: cursor ? null : "core-next" });
  await act(async () => root.render(wrap(<Panel />)));
  await openCore();
  await waitFor(() => expect(coreButton("下一页")).toBeTruthy());
  await click(coreButton("下一页"));
  await waitFor(() => expect(searches().at(-1)?.cursor).toBe("core-next"));
  const before = coreReads();
  const hide = () => click(mode === "检索" ? tab("检索") : container.querySelector("#toggle")!);
  const show = () => (mode === "检索" ? openCore() : click(container.querySelector("#toggle")!));
  await hide();
  await reconnect();
  await release();
  expect(coreReads()).toEqual(before);
  await show();
  const resumed = { context: before.context + 1, candidates: before.candidates + 1 };
  await waitFor(() => expect(coreReads()).toEqual(resumed));
  expect(searches().at(-1)).toMatchObject({ view: "memory", query: "*", cursor: "core-next" });
  await hide();
  await revokePolicy();
  await show();
  await reconnect();
  expect(coreReads()).toEqual(resumed);
  expect(corePane().textContent).not.toContain("可晋升的候选");
  await click(coreButton("刷新核心记忆"));
  await waitFor(() => expect(coreButton("下一页")).toBeTruthy());
  expect(coreReads()).toEqual({ context: resumed.context + 1, candidates: resumed.candidates + 1 });
  expect(searches().at(-1)).toEqual({ view: "memory", query: "*", limit: 20 });
});

test("A19 移出核心的回执抵达检索页时保留草稿，不重发写入，返回才刷新", async () => {
  const item = {
    ref: "huhu://knowledge/memory/memory-aaaa1?revision=rev-aaaa1",
    id: "memory-aaaa1",
    revision: "rev-aaaa1",
    title: "旧常驻条目",
    contentKind: "memory",
    rootEvidenceIds: [],
  };
  const pending = Promise.withResolvers<Response>();
  handlers["knowledge.context.get"] = () => ok({ items: [item], omittedCount: 0 });
  handlers["knowledge.search"] = () => ok({ ...result("列表"), hits: [] });
  handlers["memory.core.remove"] = () => pending.promise;
  await act(async () => root.render(wrap(<SearchPanel />)));
  await openCore();
  await waitFor(() => expect(coreButton("移出核心")).toBeTruthy());
  const before = coreReads();
  await click(coreButton("移出核心"));
  await click(tab("检索"));
  const draft = () => container.querySelector<HTMLInputElement>('input[aria-label="知识查询"]')!;
  await type(draft(), "未提交的检索草稿");
  await release();
  handlers["knowledge.context.get"] = () => ok({ items: [], omittedCount: 0 });
  await act(async () => pending.resolve(ok({})));
  await waitFor(() => expect(corePane().textContent).toContain("已移出核心"));
  expect(coreReads()).toEqual(before);
  await openCore();
  await waitFor(() => expect(corePane().textContent).toContain("没有可用核心记忆"));
  expect(coreReads()).toEqual({ context: before.context + 1, candidates: before.candidates + 1 });
  expect(calls.filter(({ capability }) => capability === "memory.core.remove").map(({ input }) => input)).toEqual([
    { ref: item.ref, expectedRevision: item.revision },
  ]);
  await click(tab("检索"));
  expect(draft().value).toBe("未提交的检索草稿");
});

test("A19 智能体接入停放时暂停目录、诊断与试运行，恢复保留草稿，撤权后不重放", async () => {
  const pane = () => container.querySelector<HTMLElement>('[data-pane="agent"]')!;
  const input = () => pane().querySelector<HTMLInputElement>('input[type="search"]')!;
  const button = (title: string) =>
    [...pane().querySelectorAll("button")].find((node) => node.textContent?.trim() === title)!;
  const names = ["gateway.get", "capabilities.list", "capabilities.discovered"];
  const trial = ["knowledge.describe", "knowledge.context.get", "knowledge.search", "knowledge.read"];
  const reads = () =>
    calls
      .filter(({ capability, input }) => {
        if (capability === "knowledge.search") return input.query === "已试运行";
        if (capability === "knowledge.context.get") return input.maxTokens === 512;
        return names.includes(capability) || trial.includes(capability);
      })
      .map(({ capability }) => capability)
      .sort();
  handlers["gateway.get"] = () => ok({ mcp: { enabled: false }, toolAccess: { state: "ready" }, tokens: 0 });
  handlers["capabilities.list"] = () => ok([]);
  handlers["knowledge.describe"] = () => ok({ collections: [], index: {}, contractVersion: "测试诊断" });
  handlers["knowledge.context.get"] = () => ok({ items: [], omittedCount: 0, expiresAt: "2026-12-31T12:00:00Z" });
  handlers["knowledge.search"] = ({ query }) =>
    ok(query === "已试运行" ? result("试运行命中") : { ...result("列表"), hits: [] });
  handlers["knowledge.read"] = () => ok({ content: "准确修订正文", sourceRefs: [] });
  await act(async () => root.render(wrap(<SearchPanel />)));
  await openMore("agent");
  await click(button("诊断当前范围"));
  await click(button("试取有限上下文"));
  await type(input(), "已试运行");
  await click(button("试运行"));
  await waitFor(() => expect(button("试运行命中")).toBeTruthy());
  await click(button("试运行命中"));
  await waitFor(() => expect(pane().textContent).toContain("准确修订正文"));
  await type(input(), "尚未提交");
  const once = [...names, ...trial].sort();
  expect(reads()).toEqual(once);
  await click(tab("检索"));
  await reconnect();
  await release();
  expect(reads()).toEqual(once);
  await openMore("agent");
  await waitFor(() => expect(pane().textContent).toContain("准确修订正文"));
  const twice = [...once, ...once].sort();
  expect(reads()).toEqual(twice);
  expect(input().value).toBe("尚未提交");
  await click(tab("检索"));
  await revokePolicy();
  await release();
  expect(reads()).toEqual(twice);
  await openMore("agent");
  await waitFor(() => expect(reads()).toEqual([...twice, ...names].sort()));
  expect(pane().textContent).not.toMatch(/准确修订正文|试运行命中|测试诊断|已取得/);
  expect(input().value).toBe("尚未提交");
});

test("A19 智能体开放能力后离开，保留原写入并在返回时回读一次", async () => {
  const pending = Promise.withResolvers<Response>();
  const control = () => container.querySelector<HTMLButtonElement>('[aria-label="开放 knowledge.search"]')!;
  const writes = () => calls.filter(({ capability }) => capability === "gateway.policy.update");
  const reads = () => calls.filter(({ capability }) => ["gateway.get", "capabilities.list"].includes(capability));
  let selected = false;
  handlers["gateway.get"] = () =>
    ok({ mcp: { enabled: false }, toolAccess: { state: "ready", revision: 3 }, canManageToolPolicy: true, tokens: 0 });
  handlers["capabilities.list"] = () =>
    ok([
      { name: "knowledge.search", risk: "normal", availability: "active", scope: "read", exposable: true, selected },
    ]);
  handlers["gateway.policy.preview"] = () => ok({ revision: 3, catalogRevision: "catalog-3" });
  handlers["gateway.policy.update"] = () => pending.promise;
  await act(async () => root.render(wrap(<SearchPanel />)));
  await openMore("agent");
  await waitFor(() => expect(control()?.disabled).toBe(false));
  await click(control());
  await waitFor(() => expect(writes()).toHaveLength(1));
  expect(writes()[0]?.input).toEqual({
    changes: [{ capability: "knowledge.search", exposed: true }],
    expectedRevision: 3,
    catalogRevision: "catalog-3",
  });
  await click(tab("检索"));
  await release();
  selected = true;
  await act(async () => pending.resolve(ok({})));
  expect(reads()).toHaveLength(2);
  await openMore("agent");
  await waitFor(() => expect(control()?.getAttribute("aria-checked")).toBe("true"));
  expect(reads()).toHaveLength(4);
  expect(writes()).toHaveLength(1);
});

test.each([
  ["联合", "显示"],
  ["会话", "显示"],
  ["联合", "隐藏"],
  ["会话", "隐藏"],
])("A19 %s检索隐藏时不重读，恢复只补读一次，%s时撤权后不重放", async (mode, state) => {
  const history = mode === "会话";
  const capability = history ? "knowledge.sessions.search" : "knowledge.search";
  const reads = () => calls.filter((call) => call.capability === capability && call.input.query === "项目.md");
  const title = history ? "dev · s1" : "检索结论";
  handlers["knowledge.search"] = ({ query }) =>
    ok(query === "项目.md" ? result(title) : { ...result("列表"), hits: [] });
  handlers["knowledge.sessions.search"] = () => ok(sessions);
  await act(async () => root.render(wrap(<SearchPanel />)));
  await click(tab("检索"));
  await type(container.querySelector<HTMLInputElement>('input[aria-label="知识查询"]')!, "项目.md");
  if (history) await click(tab("会话"));
  await click(container.querySelector('form[aria-label="知识检索"] button[type="submit"]')!);
  await waitFor(() => expect(container.textContent).toContain(title));
  expect(reads()).toHaveLength(1);

  await click(tab("记忆"));
  await reconnect();
  await release();
  expect(reads()).toHaveLength(1);
  const waiting = Promise.withResolvers<Response>();
  const parked = state === "隐藏";
  if (parked)
    handlers[capability] = ({ query }) => (query === "项目.md" ? waiting.promise : ok({ ...result("列表"), hits: [] }));
  await click(tab("检索"));
  await waitFor(() => expect(reads()).toHaveLength(2));
  if (parked) await click(tab("记忆"));
  else await waitFor(() => expect(container.textContent).toContain(title));

  await revokePolicy();
  expect(container.querySelector(".notes-kn-results [data-pane=idle]")).not.toBeNull();
  expect(container.textContent).not.toContain(title);
  if (parked) await act(async () => waiting.resolve(ok(history ? sessions : result(title))));
  else await click(tab("记忆"));
  await click(tab("检索"));
  await reconnect();
  expect(reads()).toHaveLength(2);
  expect(container.textContent).not.toContain(title);
});

test("HTML 查看器模式 03：预览与源码互相淡入淡出，模式按钮的焦点交给新视图里的同一按钮", async () => {
  await act(async () => root.render(wrap(<HtmlView path="page.html" />)));
  const overlay = () => container.querySelector<HTMLElement>(".notes-viewer-switch .notes-viewer-switch")!;
  expect(layers(overlay())).toEqual(["active"]);
  const preview = tab("预览");
  await act(async () => preview.focus());
  await click(tab("源码"));
  await waitFor(() => expect(container.querySelector('[data-testid="source-editor"]')).not.toBeNull());
  expect(animate).toHaveBeenCalled();
  expect(layers(overlay()).sort()).toEqual(["active", "leaving"]);
  await release();
  await waitFor(() => expect(layers(overlay())).toEqual(["active"]));
  const active = document.activeElement as HTMLElement;
  expect(active.getAttribute("role")).toBe("tab");
  expect(active.textContent?.trim()).toBe("源码");
  expect(active.getAttribute("aria-selected")).toBe("true");
  expect(active.closest("[inert]")).toBeNull();
  expect(container.querySelector('[data-testid="html-preview"]')).toBeNull();
  // Back to the preview: unsaved edits are flushed first, and the same button is focused again.
  await click(tab("预览"));
  await release();
  await waitFor(() => expect(container.querySelector('[data-testid="html-preview"]')).not.toBeNull());
  expect(session.flush).toHaveBeenCalled();
  await waitFor(() => expect(layers(overlay())).toEqual(["active"]));
  expect((document.activeElement as HTMLElement).textContent?.trim()).toBe("预览");
});

test("HTML 查看器：减少动效直接切换", async () => {
  preference = "reduced";
  await act(async () => root.render(wrap(<HtmlView path="page.html" />)));
  await click(tab("源码"));
  await waitFor(() => expect(container.querySelector('[data-testid="source-editor"]')).not.toBeNull());
  expect(animate).not.toHaveBeenCalled();
  expect(container.querySelectorAll(".hu-crossfade-pane")).toHaveLength(1);
});

test("隐藏或停放的关联栏不读取反链与任务，返回同一文件才恢复失效的读取", async () => {
  preference = "reduced";
  const relevant = () => calls.filter((x) => x.capability === "notes.backlinks" || x.capability === "tasks.list");
  function Harness() {
    const [v, set] = useState({ open: false, active: true, path: "原文.md" });
    const qc = useQueryClient();
    return (
      <>
        <button id="parked" onClick={() => set({ open: true, active: false, path: "停放.md" })}>
          停放
        </button>
        <button id="show" onClick={() => set((c) => ({ ...c, open: true, active: true }))}>
          恢复
        </button>
        <button id="hide" onClick={() => set((c) => ({ ...c, open: false }))}>
          关闭
        </button>
        <button id="other" onClick={() => set((c) => ({ ...c, path: "第二篇.md" }))}>
          换文档
        </button>
        <button
          id="invalidate"
          onClick={() => {
            void qc.invalidateQueries({
              predicate: (q) => ["notes.backlinks", "tasks.list"].includes(String(q.queryKey[1])),
            });
          }}
        >
          资料更新
        </button>
        <Inspector visible={v.open} active={v.active} path={v.path} initial="links" />
      </>
    );
  }
  await act(async () => root.render(wrap(<Harness />)));
  await act(() => delay(0));
  expect(relevant()).toEqual([]);
  await click(container.querySelector("#parked")!);
  await click(container.querySelector("#invalidate")!);
  expect(relevant()).toEqual([]);
  await click(container.querySelector("#show")!);
  await waitFor(() => expect(relevant()).toHaveLength(2));
  expect(relevant()).toEqual(
    expect.arrayContaining([
      { capability: "notes.backlinks", input: { path: "停放.md" } },
      { capability: "tasks.list", input: { category: "all" } },
    ]),
  );
  await click(container.querySelector("#hide")!);
  await click(container.querySelector("#other")!);
  await click(container.querySelector("#invalidate")!);
  await act(() => delay(0));
  expect(relevant()).toHaveLength(2);
  await click(container.querySelector("#show")!);
  await waitFor(() => expect(relevant()).toHaveLength(4));
  expect(relevant().slice(2)).toEqual(
    expect.arrayContaining([
      { capability: "notes.backlinks", input: { path: "第二篇.md" } },
      { capability: "tasks.list", input: { category: "all" } },
    ]),
  );
  await click(tab("大纲"));
  await click(container.querySelector("#invalidate")!);
  await act(() => delay(0));
  expect(relevant()).toHaveLength(4);
});
