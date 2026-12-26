// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, act, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DocumentSession, type SessionEngine } from "../src/ui/documents/DocumentSession.js";
import { NoteTimelineCompare } from "../src/ui/NoteTimelineCompare.js";
const { read, client } = vi.hoisted(() => {
  const read = vi.fn();
  return { read, client: { vaultId: "v1", connectionGeneration: 7, call: read } };
});
vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
  useEngine: () => client,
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
