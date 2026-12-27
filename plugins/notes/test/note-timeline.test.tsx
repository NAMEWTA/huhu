// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, act, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { EngineClient } from "@huhu/workbench";
import { DocumentSession, type SessionEngine } from "../src/ui/documents/DocumentSession.js";
import { NoteSavedTimeline } from "../src/ui/NoteSavedTimeline.js";
import { NoteTimelineCompare } from "../src/ui/NoteTimelineCompare.js";
const read = vi.fn();
const client = Object.assign(
  new EngineClient({ baseUrl: "http://timeline.test", vaultId: "v1", host: { kind: "desktop", token: "fixture" } }),
  { call: read },
);
let denied = false;
vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
  useEngine: () => client,
  useCapability: (name: string, input?: { path: string }) => {
    if (name === "plugins.list")
      return { isSuccess: true, data: [{ id: "versioning", runtimeState: "active", desiredEnabled: true }] };
    if (name === "settings.get") return { isSuccess: true, data: { dateTime: { zone: "UTC" } } };
    if (name !== "history.timeline") throw Error(name);
    const entry = { id: selection.id, title: selection.label, source: "checkpoint", path, at: "2026-12-25T00:00:00Z" };
    return { isError: denied, isSuccess: !denied, data: input?.path === path ? [entry] : [] };
  },
  host: () => undefined,
}));
vi.mock("../src/ui/documents/NoteReviewDiff.js", () => ({
  NoteReviewDiff: ({
    before,
    after,
    comparison,
  }: {
    before: string;
    after: string;
    comparison: { labels: string[] };
  }) => <output aria-label="所选版本与当前快照">{JSON.stringify([before, after, ...comparison.labels])}</output>,
}));
const path = "日记/下午.md";
const selection = { kind: "saved" as const, id: "version-saved", label: "上午检查点" };
const close = vi.fn();
let session: DocumentSession;
let calls: string[];
function delayed<T>() {
  let resolve!: (result: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
function mount() {
  return render(
    <>
      <textarea aria-label="原编辑器" defaultValue="真实草稿" />
      <NoteTimelineCompare path={path} session={session} selection={selection} onClose={close} />
    </>,
  );
}
beforeEach(async () => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
  read.mockReset();
  denied = false;
  close.mockReset();
  calls = [];
  const engine: SessionEngine = {
    async call<T>(name: string, input: unknown) {
      calls.push(name);
      if (name === "notes.read") {
        expect(input).toEqual({ path });
        return { path, version: "v1", text: "磁盘正文" } as T;
      }
      if (name === "notes.draft.get") {
        expect(input).toEqual({ path, withVersion: true });
        return null as T;
      }
      throw Error("比较不得保存或写草稿");
    },
  };
  session = new DocumentSession({ id: { vaultId: "v1", path, epoch: 1 }, engine, autosave: () => false, pollMs: 0 });
  expect(await session.load()).toBe(true);
  expect(calls).toEqual(["notes.read", "notes.draft.get"]);
  // Only the real initial document load may read. The comparison itself must
  // neither call the session engine nor write/save/discard the current draft.
  calls.length = 0;
});
afterEach(() => {
  cleanup();
  session.releaseResources();
});
test("原位快照读取真实会话中已接受但未落盘的事务，后续输入须显式刷新；不调用任何写入", async () => {
  const drainer = vi.fn(() => {
    if (session.currentText() === "磁盘正文") session.setText("桥内刚接受的事务", "source");
  });
  session.attachDrainer(drainer);
  const history = delayed<{ text: string }>();
  read.mockReturnValue(history.promise);
  mount();
  await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
  expect(read.mock.calls[0]?.slice(0, 2)).toEqual([
    "history.read",
    { path, entryId: selection.id, currentDocument: true },
  ]);
  const editor = screen.getByRole("textbox", { name: "原编辑器" }) as HTMLTextAreaElement;
  editor.setSelectionRange(1, 3);
  act(() => session.setText("下一次已接受的事务", "source"));
  await act(async () => history.resolve({ text: "原记录" }));
  const diff = await screen.findByLabelText("所选版本与当前快照");
  expect(diff.textContent).toContain("桥内刚接受的事务");
  expect(diff.textContent).not.toContain("下一次已接受的事务");
  expect(diff.textContent).toContain("未保存");
  fireEvent.click(screen.getByRole("button", { name: "刷新文稿快照" }));
  await waitFor(() => expect(diff.textContent).toContain("下一次已接受的事务"));
  expect(read).toHaveBeenCalledTimes(1);
  expect(calls).toEqual([]);
  expect(screen.getByRole("textbox", { name: "原编辑器" })).toBe(editor);
  expect([editor.selectionStart, editor.selectionEnd]).toEqual([1, 3]);
});
test("原位选中的版本读取被卸载时取消，迟到的正文不替换后续文档", async () => {
  const history = delayed<unknown>();
  read.mockReturnValue(history.promise);
  const view = mount();
  await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
  const options: unknown = read.mock.calls[0]?.[2];
  if (!options || typeof options !== "object" || !("signal" in options) || !(options.signal instanceof AbortSignal))
    throw new Error("真实版本读取必须携带当前文档的取消信号");
  const { signal } = options;
  expect(signal.aborted).toBe(false);
  view.rerender(<p>下个文档</p>);
  expect(signal.aborted).toBe(true);
  await act(async () => history.resolve({ kind: "document-saved", id: selection.id, text: "旧正文" }));
  expect(screen.queryByText(/旧正文/)).toBeNull();
  expect(calls).toEqual([]);
});
const comparison = "所选版本与当前快照";
const timeline = (file = path) => <NoteSavedTimeline open path={file} getHistoryBuffer={() => session} />;
function project() {
  return {
    kind: "document-commits",
    state: "not-repository",
    head: null,
    entries: [],
    next: null,
    boundary: "complete",
  };
}
function commits(subject: string, oldPath: string | null = null, next: string | null = null) {
  const id = "a".repeat(40);
  return {
    ...project(),
    state: "ready",
    head: id,
    entries: [{ id, path, oldPath, subject, at: "2026-12-25T00:00:00Z" }],
    next,
  };
}
function beginSavedRead() {
  fireEvent.click(screen.getByRole("button", { name: /原位比较保存版本 上午检查点/ }));
}
function changePlugin(id: string, state: "active" | "disabled") {
  client.observeSession({
    id: "plugin-change",
    vaultId: client.vaultId,
    at: new Date(0).toISOString(),
    type: "plugin.stateChanged",
    payload: { id, state },
  });
}
test("版本插件停用立即取消原位读取，不等插件列表刷新，也不让迟到正文覆盖新输入", async () => {
  const history = delayed<{ text: string }>();
  read.mockResolvedValueOnce(project()).mockReturnValueOnce(history.promise);
  render(timeline());
  beginSavedRead();
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  expect(read.mock.calls[1]?.[0]).toBe("history.read");
  const signal: AbortSignal = read.mock.calls[1]?.[2].signal;
  act(() => {
    session.setText("等待期间的新输入", "source");
    changePlugin("tasks", "disabled");
  });
  expect(signal.aborted).toBe(false);
  act(() => {
    changePlugin("versioning", "disabled");
    expect(signal.aborted).toBe(true);
  });
  expect(screen.queryByTestId("note-timeline-comparison")).toBeNull();
  await act(async () => {
    changePlugin("versioning", "active");
    history.resolve({ text: "撤权前的旧正文" });
  });
  expect(screen.queryByLabelText(comparison)).toBeNull();
  expect(read).toHaveBeenCalledTimes(2);
  expect(session.currentText()).toBe("等待期间的新输入");
  expect(calls).toEqual([]);
});
test("B05 项目提交列表停用版本插件立即取消，恢复后迟到的摘要和改名路径不能回填", async () => {
  const pending = delayed<ReturnType<typeof commits>>();
  read.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(commits("重新授权后的提交"));
  render(timeline());
  await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
  const signal: AbortSignal = read.mock.calls[0]?.[2].signal;
  act(() => changePlugin("tasks", "disabled"));
  expect(signal.aborted).toBe(false);
  act(() => {
    changePlugin("versioning", "disabled");
    expect(signal.aborted).toBe(true);
  });
  await act(async () => {
    changePlugin("versioning", "active");
    pending.resolve(commits("迟到的摘要", "失效路径.md"));
  });
  const list = screen.getByTestId("note-project-timeline");
  expect(list.textContent).not.toMatch(/迟到的摘要|失效路径/);
  expect(read).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "重新读取项目提交" }));
  await screen.findByText("重新授权后的提交");
  expect(read).toHaveBeenCalledTimes(2);
  expect(calls).toEqual([]);
});
test("B05 项目提交列表撤去知识权限时清空已显示的路径、摘要与比较，重读从第一页开始", async () => {
  const history = delayed<unknown>();
  read
    .mockResolvedValueOnce(commits("首屏摘要", null, "older"))
    .mockResolvedValueOnce(commits("改名前摘要", "私有路径.md"))
    .mockReturnValueOnce(history.promise)
    .mockResolvedValueOnce(commits("可见摘要"));
  render(timeline());
  fireEvent.click(await screen.findByRole("button", { name: "较早提交" }));
  fireEvent.click(await screen.findByRole("button", { name: /原位比较项目提交 .*改名前摘要/ }));
  expect(screen.getByTestId("note-project-timeline").textContent).toContain("私有路径.md");
  await waitFor(() => expect(read).toHaveBeenCalledTimes(3));
  const documentSignal: AbortSignal = read.mock.calls[2]?.[2].signal;
  act(() => {
    session.setText("未保存的新输入", "source");
    client.observeSession({
      id: "timeline-access",
      vaultId: client.vaultId,
      at: new Date(0).toISOString(),
      type: "knowledge.policyChanged",
      payload: {},
    });
    expect(documentSignal.aborted).toBe(true);
  });
  expect(screen.queryByTestId("note-timeline-comparison")).toBeNull();
  expect(screen.getByTestId("note-project-timeline").textContent).not.toMatch(/私有路径|改名前摘要|较新提交/);
  expect(read).toHaveBeenCalledTimes(3);
  fireEvent.click(screen.getByRole("button", { name: "重新读取项目提交" }));
  await screen.findByText("可见摘要");
  expect(read.mock.calls[3]?.[1]).toEqual(read.mock.calls[0]?.[1]);
  await act(async () =>
    history.resolve({ kind: "document-file", id: "a".repeat(40), content: { kind: "text", text: "迟到旧正文" } }),
  );
  expect(read).toHaveBeenCalledTimes(4);
  expect(screen.queryByTestId("note-timeline-comparison")).toBeNull();
  expect(session.currentText()).toBe("未保存的新输入");
  expect(calls).toEqual([]);
});

test("保存版本列表拒绝后即使同一条目重新可见，也必须显式再次选择才读取正文", async () => {
  read
    .mockResolvedValueOnce(project())
    .mockResolvedValueOnce({ text: "撤权前的正文" })
    .mockResolvedValue({ text: "重选后正文" });
  const view = render(timeline());
  beginSavedRead();
  expect((await screen.findByLabelText(comparison)).textContent).toContain("撤权前的正文");
  denied = true;
  view.rerender(timeline());
  expect(screen.getByRole("alert").textContent).toContain("无法读取");
  expect(screen.queryByLabelText(comparison)).toBeNull();
  denied = false;
  view.rerender(timeline());
  expect(screen.queryByTestId("note-timeline-comparison")).toBeNull();
  expect(read).toHaveBeenCalledTimes(2);
  beginSavedRead();
  expect((await screen.findByLabelText(comparison)).textContent).toContain("重选后正文");
  expect(calls).toEqual([]);
});
test("切换文件使在途项目版本失效，迟到的旧文件不得出现在新文件的时间线", async () => {
  const history = delayed<unknown>();
  const id = "a".repeat(40);
  read
    .mockResolvedValueOnce(commits("旧目录提交"))
    .mockReturnValueOnce(history.promise)
    .mockResolvedValueOnce(project());
  const view = render(timeline());
  fireEvent.click(await screen.findByRole("button", { name: /原位比较项目提交/ }));
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  expect(read.mock.calls[1]?.[1]).toMatchObject({ request: { kind: "document-file", path, id } });
  const signal: AbortSignal = read.mock.calls[1]?.[2].signal;
  view.rerender(timeline("另一篇.md"));
  expect(signal.aborted).toBe(true);
  expect(read.mock.calls[2]?.[1]).toMatchObject({ request: { kind: "document-commits", path: "另一篇.md" } });
  await act(async () => history.resolve({ kind: "document-file", id, content: { kind: "text", text: "旧文档内容" } }));
  expect(screen.queryByText(/旧目录提交|旧文档内容/)).toBeNull();
  expect(screen.queryByTestId("note-timeline-comparison")).toBeNull();
  expect(calls).toEqual([]);
});
test("接入当前会话或正在输入法组合的资格失效时不显示旧快照，不试图保存", async () => {
  let composing = false;
  let start: (() => void) | undefined;
  let end: (() => void) | undefined;
  session.attachDrainer(() => undefined, {
    isComposing: () => composing,
    onCompositionStarted(fn) {
      start = fn;
      return () => {};
    },
    onCompositionSettled(fn) {
      end = fn;
      return () => {};
    },
  });
  session.setText("已有编辑", "source");
  expect(session.getComparisonSnapshot()?.text).toBe("已有编辑");
  act(() => {
    composing = true;
    start?.();
    session.setText("候选并非已接受事务", "source");
  });
  expect(session.getComparisonSnapshot()).toBeNull();
  expect(await session.captureComparison()).toBeNull();
  act(() => {
    composing = false;
    end?.();
  });
  expect(await session.captureComparison()).not.toBeNull();
  session.disconnect();
  expect(session.getComparisonSnapshot()).toBeNull();
  expect(calls).toEqual([]);
});
