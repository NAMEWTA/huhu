// @vitest-environment jsdom
import { MotionProvider } from "@huhu/ui";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { NoteInspector, type InspectorTab } from "../src/ui/NoteInspector.js";

type Query = { data?: unknown; isSuccess?: boolean; isFetching?: boolean; isError?: boolean };
const { query, called, retry, requestOpenTask, project } = vi.hoisted(() => ({
  project: { vaultId: "fixture", connectionGeneration: 1, call: vi.fn(), onSessionObservation: vi.fn(() => vi.fn()) },
  query: new Map<string, Query>(),
  called: [] as { name: string; input: unknown }[],
  retry: vi.fn(),
  requestOpenTask: vi.fn(),
}));
vi.mock("@huhu/workbench", () => ({
  requestOpenTask,
  useEngine: () => project,
  useCapability: (name: string, input?: { path?: string }) => {
    called.push({ name, input });
    return {
      isSuccess: false,
      isError: false,
      isFetching: false,
      ...(query.get(name + ":" + input?.path) ?? query.get(name)),
      refetch: retry,
    };
  },
}));
vi.mock("../src/ui/comments/CommentsHost.js", () => ({ CommentsHost: () => null }));
vi.mock("../src/ui/KnowledgeSources.js", () => ({ KnowledgeSources: () => null }));

const ok = (data: unknown) => ({ data, isSuccess: true });
const first = "目录/草稿 #1.md";
const second = "目录/下一篇.md";
const entry = {
  id: "revision-first",
  at: "2026-12-25T01:02:03Z",
  source: "checkpoint",
  title: "已确认一版",
  path: first,
};
const old = { ...entry, id: "revision-previous", title: "以前的版本", path: "目录/改名前.md" };
const plugin = { id: "versioning", runtimeState: "active", desiredEnabled: true };
const historyQueries = () => called.filter(({ name }) => name === "history.timeline");
const onOpenHistory = vi.fn();
const selectTab = vi.fn();
const flush = vi.fn(async () => true);
const navigate = vi.fn();
const noop = () => undefined;

function view(path = first, open = true, tab: InspectorTab = "history" as InspectorTab, active = true) {
  return (
    <MotionProvider preference="reduced">
      <textarea aria-label="正文" defaultValue="尚未保存的用户草稿" />
      <NoteInspector
        id="inspector"
        path={path}
        open={open}
        {...{ active }}
        headings={[]}
        tab={tab}
        onTab={selectTab}
        notePaths={[first, second]}
        readOnly
        flush={flush}
        onClose={noop}
        onOpen={noop}
        onJump={noop}
        onOpenHistory={onOpenHistory}
        onNavigate={navigate}
      />
    </MotionProvider>
  );
}
beforeEach(() => {
  query.clear();
  project.onSessionObservation.mockClear();
  project.call.mockReset().mockResolvedValue({
    kind: "document-commits",
    state: "not-repository",
    head: null,
    entries: [],
    next: null,
    boundary: "complete",
  });
  called.length = 0;
  retry.mockClear();
  requestOpenTask.mockClear();
  onOpenHistory.mockClear();
  selectTab.mockClear();
  navigate.mockClear();
  flush.mockClear();
  query.set("plugins.list", ok([plugin]));
  query.set("settings.get", ok({ dateTime: { zone: "UTC" } }));
  query.set("notes.backlinks", ok([]));
  query.set("history.timeline:" + first, ok([entry, old]));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  for (const { value: unsubscribe } of project.onSessionObservation.mock.results)
    expect(unsubscribe).toHaveBeenCalledOnce();
});

test("Notes 只在当前文档历史分区打开时读取版本元数据，查看不提交编辑且显式转交选中版本", () => {
  const root = render(view(first, true, "outline"));
  const editor = screen.getByRole("textbox", { name: "正文" }) as HTMLTextAreaElement;
  editor.focus();
  editor.setSelectionRange(2, 6);
  expect(screen.getByRole("tab", { name: "历史" })).toBeTruthy();
  expect(historyQueries()).toEqual([]);
  expect(project.onSessionObservation).not.toHaveBeenCalled();
  root.rerender(view());
  expect(project.onSessionObservation).toHaveBeenCalledOnce();
  const timeline = screen.getByTestId("note-saved-timeline");
  expect(historyQueries().length).toBeGreaterThan(0);
  expect(historyQueries().every(({ input }) => JSON.stringify(input) === JSON.stringify({ path: first }))).toBe(true);
  expect(timeline.textContent).toContain("HUHU 保存版本");
  expect(timeline.textContent).toContain("项目 Git 提交与 HUHU 保存版本分开显示");
  expect(timeline.textContent).toContain("历史路径：目录/改名前.md");
  expect(project.call).toHaveBeenCalledWith(
    "git.history",
    { request: { kind: "document-commits", path: first, limit: 25 } },
    { signal: expect.any(AbortSignal) },
  );
  expect(screen.getByRole("textbox", { name: "正文" })).toBe(editor);
  expect(document.activeElement).toBe(editor);
  expect([editor.selectionStart, editor.selectionEnd, editor.value]).toEqual([2, 6, "尚未保存的用户草稿"]);
  fireEvent.click(within(timeline).getByRole("button", { name: /在全局查看保存版本 以前的版本/ }));
  expect(onOpenHistory).toHaveBeenCalledExactlyOnceWith(old.id);
  fireEvent.click(within(timeline).getByRole("button", { name: "刷新保存版本" }));
  expect(retry).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "版本历史" }));
  expect(selectTab).toHaveBeenCalledExactlyOnceWith("history");
  expect(onOpenHistory).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "在全局查看此文件或恢复" }));
  expect(onOpenHistory).toHaveBeenLastCalledWith();
  expect(flush).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
  expect(
    called.every(({ name }) => ["plugins.list", "settings.get", "notes.backlinks", "history.timeline"].includes(name)),
  ).toBe(true);
});

test("切换当前文件、关闭详情或停放 Notes 后不保留其他文件的版本元数据", () => {
  const root = render(view());
  expect(screen.getByTestId("note-saved-timeline").textContent).toContain(entry.title);
  query.set("history.timeline:" + second, { isFetching: true });
  called.length = 0;
  root.rerender(view(second));
  expect(historyQueries().length).toBeGreaterThan(0);
  expect(historyQueries().every(({ input }) => JSON.stringify(input) === JSON.stringify({ path: second }))).toBe(true);
  expect(screen.getByTestId("note-saved-timeline").textContent).toContain("正在读取此文件");
  expect(screen.queryByTestId("note-saved-version")).toBeNull();
  query.set("history.timeline:" + second, ok([]));
  root.rerender(view(second));
  expect(screen.getByTestId("note-saved-timeline").textContent).toContain("此文件暂无 HUHU 保存版本");
  called.length = 0;
  root.rerender(view(second, false));
  for (const { value: unsubscribe } of project.onSessionObservation.mock.results)
    expect(unsubscribe).toHaveBeenCalledOnce();
  expect(screen.queryByTestId("note-saved-timeline")).toBeNull();
  expect(historyQueries()).toEqual([]);
  root.rerender(view(second, true, "history" as InspectorTab, false));
  expect(screen.queryByTestId("note-saved-timeline")).toBeNull();
  expect(historyQueries()).toEqual([]);
  expect(flush).not.toHaveBeenCalled();
});

test("无法读取与确实无保存版本不混同；读错显示重试而不是过期列表", () => {
  const root = render(view());
  expect(screen.getByTestId("note-saved-timeline").textContent).toContain(entry.title);
  query.set("history.timeline:" + first, { data: [entry, old], isError: true });
  root.rerender(view());
  expect(screen.queryByTestId("note-saved-version")).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe("无法读取此文件的保存版本。");
  expect(screen.getByTestId("note-saved-timeline").textContent).not.toContain("暂无");
  fireEvent.click(screen.getByRole("button", { name: "重试读取" }));
  expect(retry).toHaveBeenCalledOnce();
  expect(onOpenHistory).not.toHaveBeenCalled();
  expect(flush).not.toHaveBeenCalled();
});

test.each([
  { result: ok([{ ...plugin, desiredEnabled: false }]), message: "版本历史插件已停用。" },
  { result: ok([]), message: "版本历史插件不可用。" },
  { result: { isFetching: true }, message: "正在读取版本历史状态…" },
  { result: { isError: true }, message: "无法确认版本历史是否可用。" },
])("版本历史状态 $message 时不列出或读取保存版本", ({ result, message }) => {
  query.set("plugins.list", result);
  render(view());
  expect(screen.getByTestId("note-saved-timeline").textContent).toContain(message);
  expect(screen.queryByTestId("note-saved-version")).toBeNull();
  expect(historyQueries()).toEqual([]);
  expect(flush).not.toHaveBeenCalled();
});
