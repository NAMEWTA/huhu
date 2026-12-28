// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CommitGraph, type LoadGitHistory } from "../src/components/CommitGraph.js";
import { CommitGraphTable } from "../src/components/CommitGraphTable.js";
import { graphRows } from "../src/components/commit-graph-model.js";
import { GitFileComparison } from "../src/components/GitFileComparison.js";
import type { GitHistoryRequest, GitHistoryResponse, HistoryCommit } from "@huhu/contracts/git-history";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(280);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  // TanStack's offset observer debounces the scroll-end notification,
  // including on mount. Deliver it while React and the scrollport are live.
  try {
    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });
  } finally {
    await act(() => root.unmount());
    vi.useRealTimers();
  }
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const base: HistoryCommit = {
  id: "a".repeat(40),
  parents: [],
  subject: "根提交",
  author: "甲",
  at: "2026-12-12T12:00:00Z",
};
const head = { ...base, id: "b".repeat(40), parents: [base.id], subject: "最新提交" };
const history = {
  kind: "history",
  head: head.id,
  branch: null,
  refs: [],
  commits: [head, base],
  next: null,
} satisfies GitHistoryResponse;
const detail = (commit: HistoryCommit) =>
  ({
    kind: "commit",
    commit: { ...commit, message: commit.subject + "\n\n正文第一行\n正文第二行\n" },
    parent: commit.parents[0] ?? null,
    changes: [
      { path: "one.md", oldPath: null, status: "A", additions: 1, deletions: 0 },
      { path: "two.md", oldPath: "old.md", status: "R", additions: 1, deletions: 1 },
    ],
    truncated: false,
    restricted: false,
  }) satisfies GitHistoryResponse;
type FileRequest = Extract<GitHistoryRequest, { kind: "file" }>;
const file = (request: FileRequest, text: string) =>
  ({
    kind: "file",
    id: request.id,
    parent: request.parent ?? null,
    path: request.path,
    oldPath: request.path === "two.md" ? "old.md" : null,
    before: { kind: "absent" },
    after: { kind: "text", text },
  }) satisfies GitHistoryResponse;
const show = (load: LoadGitHistory, scopeKey = "machine-1", writeClipboard?: (text: string) => Promise<void>) =>
  act(async () =>
    root.render(
      <CommitGraph
        root="/same"
        source="工作区"
        scopeKey={scopeKey}
        writeClipboard={writeClipboard}
        returnLabel="返回工作区"
        load={load}
        onClose={vi.fn()}
      />,
    ),
  );
const click = (element: HTMLElement) => act(async () => element.click());
const row = (id: string) => host.querySelector<HTMLButtonElement>(`[data-commit="${id}"] button`)!;
const tab = (name: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((button) => button.textContent?.trim() === name)!;

test("the public commit-graph-view resolves the two actual rendering components and no engine functions", async () => {
  const view = await vi.importActual<Record<string, unknown>>("@huhu/ui/commit-graph-view");
  expect(Object.keys(view).sort()).toEqual(["CommitGraph", "GitFileComparison"]);
  expect(view.CommitGraph).toBe(CommitGraph);
  expect(view.GitFileComparison).toBe(GitFileComparison);
});

test("B01 首行空白时取首个非空标题，保留正文缩进、分段和尾换行", async () => {
  const body = "  第一段\r\n第二行\r\n\r\n  第二段\r\n";
  await show(async (request) => {
    if (request.kind === "history") return history;
    if (request.kind === "file") return file(request, "文件");
    const result = detail(head);
    result.commit.message = "\r\n \t\r\n" + head.subject + "\r\n\r\n" + body;
    return result;
  });
  expect(host.querySelector(".hu-graph-details h2")?.textContent).toBe(head.subject);
  expect(host.querySelector(".hu-graph-message")?.textContent).toBe(body);
});

test("B01 详情展示多行消息，复制作者、原始时间和完整 OID 随选中提交更新", async () => {
  const copy = vi.fn(async (_value: string) => {});
  const load: LoadGitHistory = async (request) => {
    if (request.kind === "history") return history;
    if (request.kind === "commit") return detail(request.id === head.id ? head : base);
    return file(request, "文件");
  };
  await show(load, "machine-1", copy);
  const copyField = (label: string) => click(host.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!);
  expect(host.querySelector(".hu-graph-details")?.textContent).toContain("正文第一行\n正文第二行");
  await copyField("复制作者");
  await copyField("复制提交时间");
  await copyField("复制完整 OID");
  await click(row(base.id));
  await copyField("复制完整 OID");
  expect(copy.mock.calls).toEqual([[head.author], [head.at], [head.id], [base.id]]);
});

test("首文件自动读取，改名切换使用比较记录的旧路径，迟到的成功结果不能覆盖当前文件", async () => {
  let release!: (data: GitHistoryResponse) => void;
  let first!: AbortSignal;
  let firstRequest!: FileRequest;
  const load: LoadGitHistory = async (request, signal) => {
    if (request.kind === "history") return history;
    if (request.kind === "commit") return detail(head);
    if (request.path === "one.md") {
      first = signal;
      firstRequest = request;
      return new Promise<GitHistoryResponse>((resolve) => {
        release = resolve;
      });
    }
    expect(request).toEqual({ kind: "file", id: head.id, parent: base.id, path: "two.md" });
    return {
      ...file(request, "新版"),
      before: { kind: "text", text: "old.md" },
    };
  };
  await show(load);
  expect(first.aborted).toBe(false);
  await click(host.querySelector<HTMLButtonElement>('[aria-label="切换为路径列表"]')!);
  await click(host.querySelector<HTMLButtonElement>('[title="old.md → two.md"]')!);
  expect(first.aborted).toBe(true);
  await act(async () => release(file(firstRequest, "迟到的文件")));
  expect(host.textContent).not.toContain("迟到的文件");
  await click(tab("改名前"));
  expect(host.querySelector("pre")?.textContent).toBe("old.md");
  await click(tab("文件内容"));
  expect(host.querySelector("pre")?.textContent).toBe("新版");
  const back = [...host.querySelectorAll("button")].find((button) => button.textContent?.trim() === "返回文件")!;
  await click(back);
  expect(document.activeElement).toBe(host.querySelector('[title="old.md → two.md"]'));
  await act(() => {
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(document.activeElement).toBe(row(head.id));
});

test("切换双父提交的比较基线时使用同一父版本请求文件，迟到的第一父正文不覆盖第二父", async () => {
  const side = { ...base, id: "c".repeat(40), subject: "另一父提交" };
  const merge = { ...head, parents: [base.id, side.id], subject: "合并提交" };
  let oldSignal!: AbortSignal;
  let resolveOld!: (value: GitHistoryResponse) => void;
  let oldRequest!: FileRequest;
  const load: LoadGitHistory = async (request, signal) => {
    if (request.kind === "history") return { ...history, commits: [merge, side, base] };
    if (request.kind === "commit") {
      const parent = request.parent ?? base.id;
      return {
        ...detail(merge),
        parent,
        changes: [
          {
            path: parent === side.id ? "main.md" : "side.md",
            oldPath: null,
            status: "A",
            additions: parent === side.id ? 2 : 1,
            deletions: 0,
          },
        ],
      };
    }
    if (request.parent === base.id) {
      oldSignal = signal;
      oldRequest = request;
      return new Promise((resolve) => {
        resolveOld = resolve;
      });
    }
    expect(request).toEqual({ kind: "file", id: merge.id, parent: side.id, path: "main.md" });
    return file(request, "第二父比较正文");
  };
  await show(load);
  expect(oldSignal.aborted).toBe(false);
  const choice = host.querySelector<HTMLSelectElement>('[aria-label="比较父提交"]')!;
  expect(choice.value).toBe(base.id);
  await act(async () => {
    choice.value = side.id;
    choice.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(oldSignal.aborted).toBe(true);
  expect(host.textContent).toContain("main.md");
  expect(host.textContent).toContain("+2");
  expect(host.textContent).toContain("第二父比较正文");
  await act(async () => resolveOld(file(oldRequest, "迟到的第一父正文")));
  expect(host.textContent).not.toContain("迟到的第一父正文");
});

test("切换提交和同路径不同机器时取消旧读取，刷新不沿用上次结果", async () => {
  let reject!: (error: Error) => void;
  let pending!: AbortSignal;
  const slow: LoadGitHistory = async (request, signal) => {
    if (request.kind === "history") return history;
    if (request.kind === "commit" && request.id === head.id) {
      pending = signal;
      return new Promise<GitHistoryResponse>((_, fail) => {
        reject = fail;
      });
    }
    return request.kind === "commit" ? detail(base) : file(request, "本机内容");
  };
  await show(slow);
  await click(row(base.id));
  expect(pending.aborted).toBe(true);
  await act(async () => reject(new Error("旧提交失败")));
  expect(host.textContent).toContain("本机内容");
  expect(host.textContent).not.toContain("旧提交失败");
  let reads = 0;
  const remote: LoadGitHistory = async (request) => {
    if (request.kind === "history") return history;
    if (request.kind === "commit") return detail(head);
    if (++reads === 2) throw new Error("远端已断开");
    return file(request, "远端内容");
  };
  await show(remote, "machine-2");
  expect(host.textContent).not.toContain("本机内容");
  expect(row(head.id).getAttribute("aria-pressed")).toBe("true");
  expect(host.textContent).toContain("远端内容");
  await click(host.querySelector<HTMLButtonElement>('[aria-label="刷新提交"]')!);
  expect(host.textContent).not.toContain("远端内容");
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("远端已断开");
});

test("删除前正文与二进制、截断、受保护和不可用提示互不混用", async () => {
  await act(async () =>
    root.render(
      <GitFileComparison
        path="gone.md"
        labels={["父提交", "当前"]}
        before={{ kind: "text", text: "已删除" }}
        after={{ kind: "absent" }}
      />,
    ),
  );
  await click(tab("删除前"));
  expect(host.querySelector("pre")?.textContent).toBe("已删除");
  for (const [kind, hint] of [
    ["binary", "二进制"],
    ["truncated", "超过预览上限"],
    ["restricted", "受保护"],
    ["unavailable", "不可用"],
  ] as const) {
    await act(async () =>
      root.render(
        <GitFileComparison path="gone.md" labels={["父提交", "当前"]} before={{ kind }} after={{ kind: "absent" }} />,
      ),
    );
    expect(host.textContent).toContain(hint);
    expect(host.textContent).not.toContain("已删除");
    expect(host.querySelector("pre")).toBeNull();
  }
});

test("选择默认预览的第二个文件后，刷新不能跟着新 HEAD 跳走", async () => {
  const updated = { ...head, id: "c".repeat(40), parents: [head.id], subject: "后来提交" };
  let moved = false;
  const load: LoadGitHistory = async (request) => {
    if (request.kind === "history")
      return moved ? { ...history, head: updated.id, commits: [updated, head, base] } : history;
    if (request.kind === "commit") return detail(request.id === updated.id ? updated : head);
    return file(request, request.id + "/" + request.path);
  };
  await show(load);
  await click(host.querySelector<HTMLButtonElement>('[aria-label="切换为路径列表"]')!);
  await click(host.querySelector<HTMLButtonElement>('[title="old.md → two.md"]')!);
  moved = true;
  await click(host.querySelector<HTMLButtonElement>('[aria-label="刷新提交"]')!);
  expect(row(head.id).getAttribute("aria-pressed")).toBe("true");
  await click(tab("文件内容"));
  expect(host.querySelector("pre")?.textContent).toBe(head.id + "/two.md");
});

test("万条提交按视口挂载，保留离屏选中、焦点和跨窗口方向键的相邻节点", async () => {
  const id = (n: number) => n.toString(16).padStart(40, "0");
  const commits = Array.from({ length: 10_000 }, (_, i) => ({
    ...head,
    id: id(i),
    subject: "记录 " + i,
    parents: i === 9999 ? [] : [id(i + 1)],
  }));
  const rows = graphRows(commits, [], id(0));
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(280);
  const select = vi.fn();
  const render = (end: number, selected: string) =>
    act(async () => {
      root.render(
        <div className="hu-graph-list">
          <CommitGraphTable
            rows={rows.slice(0, end)}
            worktree={{ staged: 1, unstaged: 0, onOpen: vi.fn() }}
            refsByCommit={new Map()}
            matches={new Set([id(8050)])}
            selected={selected}
            select={select}
            columnWidth={undefined}
            onWidthChange={vi.fn()}
          />
        </div>,
      );
    });
  const mounted = () => host.querySelectorAll("tr[data-commit]").length;
  await render(100, id(0));
  expect(mounted()).toBeLessThan(24);
  expect(row(id(55))).toBeNull();
  const list = host.querySelector<HTMLElement>(".hu-graph-list")!;
  const scroll = (index: number) =>
    act(async () => {
      list.scrollTop = 56 * index;
      list.dispatchEvent(new Event("scroll"));
    });
  await scroll(96);
  await act(async () => row(id(99)).focus());
  await render(10_000, id(8050));
  expect(host.querySelector("table")?.getAttribute("aria-rowcount")).toBe("10002");
  expect(row(id(8050)).closest("tr")?.getAttribute("data-matched")).toBe("true");
  expect(row(id(8050)).getAttribute("aria-pressed")).toBe("true");
  expect(row(id(8050)).closest("tr")?.getAttribute("aria-rowindex")).toBe("8053");
  await scroll(8050);
  await act(async () => {
    await vi.runOnlyPendingTimersAsync();
  });
  expect(document.activeElement).toBe(row(id(99)));
  expect(row(id(8052))).not.toBeNull();
  expect(mounted()).toBeLessThan(24);
  for (const [key, index] of [
    ["ArrowDown", 100],
    ["ArrowDown", 101],
    ["ArrowUp", 100],
  ] as const) {
    await act(async () => {
      document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(row(id(index)));
  }
  expect(select).not.toHaveBeenCalled();
  await click(row(id(100)));
  expect(select).toHaveBeenCalledExactlyOnceWith(id(100));
});

test("跳到下一页父提交后返回图谱，焦点落在新加载的父节点", async () => {
  const commits = Array.from({ length: 101 }, (_, index) => ({
    ...head,
    id: index.toString(16).padStart(40, "0"),
    parents: [(index + 1).toString(16).padStart(40, "0")],
  }));
  const load: LoadGitHistory = async (request) => {
    if (request.kind === "history") {
      const offset = request.cursor ? 100 : 0;
      return {
        ...history,
        head: commits[0]!.id,
        commits: commits.slice(offset, offset + request.limit),
        next: offset + request.limit < commits.length ? "00000000-0000-4000-8000-000000000001" : null,
      };
    }
    if (request.kind === "commit") return detail(commits.find((entry) => entry.id === request.id)!);
    return file(request, "正文");
  };
  await show(load);
  await click(row(commits[99]!.id));
  const parent = commits[100]!.id;
  await click(host.querySelector<HTMLButtonElement>('[aria-label="跳转到父提交 ' + parent + '"]')!);
  const details = host.querySelector<HTMLElement>(".hu-graph-details")!;
  await act(async () => {
    details.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
  expect(row(parent)).not.toBeNull();
  expect(document.activeElement).toBe(row(parent));
});

test("追加下一页期间保留已确认图谱，切换引用取消旧页且迟到响应不能覆盖新图", async () => {
  const commits = Array.from({ length: 101 }, (_, index) => ({
    ...head,
    id: (index + 1).toString(16).padStart(40, "0"),
    parents: index === 100 ? [] : [(index + 2).toString(16).padStart(40, "0")],
    subject: "提交 " + (index + 1),
  }));
  let oldSignal!: AbortSignal;
  let finish!: (value: GitHistoryResponse) => void;
  const cursor = "00000000-0000-4000-8000-000000000001";
  const load: LoadGitHistory = async (request, signal) => {
    if (request.kind === "history") {
      if (request.ref === "@head") return { ...history, head: commits[0]!.id, commits: [commits[0]!], next: null };
      if (request.cursor) {
        expect(request.cursor).toBe(cursor);
        oldSignal = signal;
        return new Promise((resolve) => {
          finish = resolve;
        });
      }
      return { ...history, head: commits[0]!.id, commits: commits.slice(0, 100), next: cursor };
    }
    if (request.kind === "commit") return detail(commits.find(({ id }) => id === request.id)!);
    return file(request, "普通文件正文");
  };
  await show(load);
  const firstRow = row(commits[0]!.id);
  expect(firstRow).toBeTruthy();
  const more = [...host.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent === "加载更多")!;
  await click(more);
  expect(oldSignal.aborted).toBe(false);
  expect(row(commits[0]!.id)).toBe(firstRow);
  const ref = host.querySelector<HTMLSelectElement>("select")!;
  await act(async () => {
    ref.value = "@head";
    ref.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(oldSignal.aborted).toBe(true);
  await act(async () =>
    finish({
      ...history,
      head: commits[0]!.id,
      commits: [{ ...commits[100]!, subject: "迟到的旧页" }],
      next: null,
    }),
  );
  expect(host.textContent).not.toContain("迟到的旧页");
  expect(host.querySelectorAll("[data-commit]")).toHaveLength(1);
  expect(row(commits[0]!.id)).toBeTruthy();
});

test("重开和刷新图谱在异步载入后各定位一次，焦点留在发起按钮", async () => {
  const scroll = vi.fn();
  const load: LoadGitHistory = async (request) =>
    request.kind === "history" ? history : request.kind === "commit" ? detail(base) : file(request, "正文");
  const selection = {
    scope: JSON.stringify(["machine-1", "/same", "工作区", null, null]),
    ref: "*",
    limit: 100,
    query: "",
    commit: base.id,
    expanded: false,
  };
  const render = (query: string) =>
    act(async () =>
      root.render(
        <CommitGraph
          root="/same"
          source="工作区"
          scopeKey="machine-1"
          returnLabel="返回工作区"
          load={load}
          selection={{ ...selection, query }}
          onClose={vi.fn()}
        />,
      ),
    );
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scroll });
  try {
    await render("");
    expect(scroll.mock.contexts.filter((target) => target === row(base.id))).toHaveLength(1);
    expect(document.activeElement?.textContent).toContain("返回工作区");
    scroll.mockClear();
    await render("根");
    expect(scroll).not.toHaveBeenCalled();
    const refresh = host.querySelector<HTMLButtonElement>('[aria-label="刷新提交"]')!;
    refresh.focus();
    await click(refresh);
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll.mock.contexts[0]).toBe(row(base.id));
    expect(document.activeElement).toBe(refresh);
    scroll.mockClear();
    await render("");
    expect(scroll).not.toHaveBeenCalled();
  } finally {
    if (original) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", original);
    else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  }
});
