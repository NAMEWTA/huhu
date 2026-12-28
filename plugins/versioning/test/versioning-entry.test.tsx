// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { MotionProvider } from "@huhu/ui";
import { BrowserNavigation } from "@huhu/workbench/web-location";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { VersioningModule } from "../src/ui/VersioningModule.js";
import { deferred } from "./deferred.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const { connection, data, failed, pending, call, refetch, invalidate, revalidate } = vi.hoisted(() => {
  const call = vi.fn(
    async (_name: string, _input: unknown, _options?: { write?: boolean; signal?: AbortSignal }) => ({}),
  );
  return {
    connection: {
      engine: {
        vaultId: "first",
        connectionGeneration: 1,
        call,
        onSessionObservation: () => () => {},
        endpoint: { host: { kind: "desktop" } },
      },
    },
    data: new Map<string, unknown>(),
    failed: new Set<string>(),
    pending: new Set<string>(),
    call,
    refetch: vi.fn(async () => undefined),
    revalidate: vi.fn(async (_filters: { queryKey?: readonly unknown[]; exact?: boolean; type?: string }) => undefined),
    invalidate: vi.fn(
      async (_filters: { queryKey?: readonly unknown[]; exact?: boolean; refetchType?: string }) => undefined,
    ),
  };
});
vi.mock("@huhu/workbench", () => ({
  CapabilityError: class extends Error {},
  browserSessionLifetime: () => undefined,
  verifySession: async () => "same",
  createPlanIntentId: () => "11111111-1111-4111-8111-111111111111",
  host: () => ({}),
  queryKey: (_vault: string, name: string) => [name],
  requestOpenPath: vi.fn(),
  useEngine: () => connection.engine,
  useEngineEvents: () => undefined,
  useQueryClient: () => ({ invalidateQueries: invalidate, refetchQueries: revalidate, getQueryData: () => undefined }),
  useCapability: (name: string, input?: { path?: string; entryId?: string }) => {
    const fixtureName = name === "history.timeline" ? "history.timelinePage" : name;
    const key = connection.engine.vaultId + ":" + fixtureName;
    const raw = data.get(key + ":" + (input?.entryId ?? input?.path)) ?? data.get(key);
    const value =
      name === "history.timelinePage" && Array.isArray(raw)
        ? { entries: raw, next: null, snapshot: createHash("sha256").update(JSON.stringify(raw)).digest("hex") }
        : raw;
    return {
      data: value,
      isSuccess: value !== undefined && !failed.has(key),
      isError: failed.has(key),
      isPending: value === undefined && !failed.has(key),
      isFetching: pending.has(key),
      refetch,
    };
  },
}));

const oid = "a".repeat(40);
const commit = { id: oid, parents: [], author: "甲", at: "2026-12-25T02:00:00Z", subject: "初稿" };
const clean = { isRepo: true, installed: true, branch: "main", files: [] };
const absent = { isRepo: false, installed: true, branch: null, files: [] };
const set = (name: string, value: unknown, vault = connection.engine.vaultId) => data.set(vault + ":" + name, value);
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const onSection = vi.fn();
const view = (section = "", navigation?: { target: string | null }) => {
  const node = <VersioningModule section={section} onSection={onSection} active />;
  return navigation ? (
    <BrowserNavigation.Provider
      value={{
        start: () => () => undefined,
        currentTarget: (module) => (module === "versioning" ? (navigation.target ?? undefined) : undefined),
        listen: (module, restore) => {
          if (module === "versioning") restore(navigation.target);
          return () => undefined;
        },
        push: () => undefined,
      }}
    >
      {node}
    </BrowserNavigation.Provider>
  ) : (
    node
  );
};
const render = (node: ReactNode = view()) =>
  act(async () => root.render(<MotionProvider preference="reduced">{node}</MotionProvider>));
const el = (id: string) => container.querySelector<HTMLElement>('[data-testid="' + id + '"]');
const click = (target: HTMLElement) => act(async () => target.click());
const nav = (tab: string) => el("versioning-nav-" + tab)!;
const btn = (label: string, within: ParentNode = container) =>
  [...within.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent?.trim() === label || item.getAttribute("aria-label") === label,
  )!;
const currentTab = (tab: string) => nav(tab).getAttribute("aria-pressed") === "true";
function setupVault(id: string) {
  set("vault.info", { readOnly: true }, id);
  set("vault.location", { root: "/fixture/" + id }, id);
  set("notes.list", [{ path: "记录.md", title: "记录" }], id);
  set("notes.read:记录.md", { text: "当前正文", version: "v1" }, id);
  set(
    "history.timelinePage:记录.md",
    [{ id: "saved", path: "记录.md", title: "已保存", at: commit.at, source: "checkpoint" }],
    id,
  );
}
beforeEach(() => {
  data.clear();
  failed.clear();
  pending.clear();
  call.mockReset();
  refetch.mockClear();
  invalidate.mockClear();
  revalidate.mockClear();
  onSection.mockClear();
  connection.engine = {
    vaultId: "first",
    connectionGeneration: 1,
    call,
    onSessionObservation: () => () => {},
    endpoint: { host: { kind: "desktop" } },
  };
  setupVault("first");
  call.mockImplementation(async (name, input) => {
    if (name !== "git.history") return {};
    const { request } = input as { request: { kind: string } };
    if (request.kind === "history")
      return { kind: "history", head: oid, branch: "refs/heads/main", commits: [commit], refs: [], next: null };
    return {
      kind: "commit",
      commit: { ...commit, message: commit.subject },
      parent: null,
      changes: [],
      restricted: false,
      truncated: false,
    };
  });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

test("无明确目标的真实仓库首开图谱，第一行是已有只读状态的工作区统计而非伪提交", async () => {
  set("git.status", {
    ...clean,
    files: [
      { path: "unstaged.md", index: " ", worktree: "M" },
      { path: "staged.md", index: "A", worktree: " " },
      { path: "both.md", index: "M", worktree: "M" },
      { path: "untracked.md", index: "?", worktree: "?" },
    ],
  });
  await render();
  expect(currentTab("git")).toBe(true);
  const graph = el("commit-graph")!;
  const worktree = el("commit-graph-worktree-row")!;
  expect(graph.contains(worktree)).toBe(true);
  expect(graph.querySelector("tbody tr")).toBe(worktree);
  expect(worktree.hasAttribute("data-commit")).toBe(false);
  expect(worktree.textContent).toContain("未暂存 3");
  expect(worktree.textContent).toContain("暂存 2");
  expect(graph.querySelector('[data-commit="' + oid + '"]')).not.toBeNull();
  expect(el("file-history")).toBeNull();
  await click(worktree.querySelector("button")!);
  expect(el("commit-graph")).toBeNull();
  expect(btn("工作区").getAttribute("aria-pressed")).toBe("true");
  expect(document.activeElement).toBe(btn("工作区"));
  expect(call.mock.calls.every(([name, , options]) => name === "git.history" && options?.write !== true)).toBe(true);
});

test("只有已暂存内容的首开工作区行沿既有暂存页打开；刷新中不把未确认数当作零", async () => {
  set("git.status", clean);
  await render();
  expect(el("commit-graph-worktree-row")?.textContent).toContain("暂存 0");
  set("git.status", { ...clean, files: [{ path: "staged.md", index: "A", worktree: " " }] });
  pending.add("first:git.status");
  await render();
  expect(el("commit-graph-worktree-row")?.textContent).toContain("正在读取");
  expect(el("commit-graph-worktree-row")?.textContent).not.toContain("暂存 0");
  pending.clear();
  await render();
  expect(el("commit-graph-worktree-row")?.textContent).toContain("暂存 1");
  await click(el("commit-graph-worktree-row")!.querySelector("button")!);
  expect(btn("暂存区").getAttribute("aria-pressed")).toBe("true");
  expect(document.activeElement).toBe(btn("暂存区"));
  expect(call.mock.calls.every(([name, , options]) => name === "git.history" && options?.write !== true)).toBe(true);
});

test("无仓库不自动初始化；Git缺失或读取出错分别提供真实的下一步", async () => {
  set("git.status", absent);
  await render();
  expect(currentTab("history")).toBe(true);
  expect(el("file-history")).not.toBeNull();
  expect(container.textContent).toContain("尚未初始化 Git");
  await click(btn("前往 Git"));
  expect(el("git-not-repo")).not.toBeNull();
  expect(call).not.toHaveBeenCalled();

  connection.engine = { ...connection.engine, vaultId: "missing", connectionGeneration: 2 };
  setupVault("missing");
  set("git.status", { ...absent, installed: false });
  await render();
  expect(currentTab("history")).toBe(true);
  expect(container.textContent).toContain("尚未安装 Git");
  await click(btn("前往 Git"));
  expect(el("git-missing")).not.toBeNull();

  connection.engine = { ...connection.engine, vaultId: "error", connectionGeneration: 3 };
  setupVault("error");
  failed.add("error:git.status");
  await render();
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("无法读取 Git 状态");
  await click(btn("重试读取"));
  expect(refetch).toHaveBeenCalledOnce();
  await click(btn("查看文件历史"));
  expect(el("file-history")).not.toBeNull();
  expect(call).not.toHaveBeenCalled();
});

test("B05 显式文件、直接 Git 页与网页目标均优先于首开 Git 默认值，重开保持同库位置", async () => {
  set("git.status", clean);
  await render(view("history/revision/saved/记录.md"));
  expect(currentTab("history")).toBe(true);
  expect(el("history-entry")?.getAttribute("aria-current")).toBe("true");
  expect(call).not.toHaveBeenCalled();
  expect(onSection).toHaveBeenCalledExactlyOnceWith("");
  await render(view(""));
  await render(null);
  await render();
  expect(currentTab("history")).toBe(true);
  expect(el("history-entry")?.getAttribute("aria-current")).toBe("true");

  await render(view("git/staged"));
  expect(currentTab("git")).toBe(true);
  expect(btn("暂存区").getAttribute("aria-pressed")).toBe("true");
  expect(el("commit-graph")).toBeNull();
  await render(view(""));
  await render(null);
  connection.engine = { ...connection.engine, vaultId: "web", connectionGeneration: 2 };
  setupVault("web");
  set("git.status", clean);
  await render(view("", { target: "history/file/记录.md" }));
  expect(currentTab("history")).toBe(true);
  expect(el("file-history")).not.toBeNull();
  expect(el("commit-graph")).toBeNull();

  await render(null);
  connection.engine = { ...connection.engine, vaultId: "webgit", connectionGeneration: 3 };
  setupVault("webgit");
  set("git.status", clean);
  await render(view("", { target: "git/commits/" + oid }));
  expect(currentTab("git")).toBe(true);
  expect(el("commit-graph")?.querySelector('[data-commit="' + oid + '"][data-selected="true"]')).not.toBeNull();
});

test.each(["history", "git"])("Git 状态迟到时不覆盖用户明确选择的 %s", async (tab) => {
  pending.add("first:git.status");
  await render();
  expect(el("file-history")).toBeNull();
  expect(el("commit-graph")).toBeNull();
  await click(nav(tab));
  const delayed = deferred<typeof clean>();
  const arrive = delayed.promise.then((value) => {
    pending.delete("first:git.status");
    set("git.status", value);
  });
  await act(async () => {
    delayed.resolve(clean);
    await arrive;
  });
  await render();
  expect(currentTab(tab)).toBe(true);
  expect(el("commit-graph")).toBeNull();
  expect(call).not.toHaveBeenCalled();
});

test("切换资料库后旧库 Git 状态晚到不会替换新库的真实首开位置", async () => {
  const old = deferred<typeof clean>();
  pending.add("first:git.status");
  await render();
  connection.engine = { ...connection.engine, vaultId: "second", connectionGeneration: 2 };
  setupVault("second");
  set("git.status", absent);
  await render();
  expect(currentTab("history")).toBe(true);
  await act(async () => {
    old.resolve(clean);
    set("git.status", await old.promise, "first");
    pending.delete("first:git.status");
    await render();
  });
  expect(currentTab("history")).toBe(true);
  expect(el("commit-graph")).toBeNull();
  expect(call).not.toHaveBeenCalled();
});

test("返回已保留的实际变更列表时只重新核对一次当前库的Git状态，不轮询图谱或隐藏页", async () => {
  set("git.status", clean);
  await render();
  expect(el("commit-graph")).not.toBeNull();
  const exactStatusCalls = () =>
    revalidate.mock.calls.filter(
      ([filters]) =>
        JSON.stringify(filters.queryKey) === JSON.stringify(["git.status"]) &&
        filters.exact &&
        filters.type === "active",
    ).length;
  expect(exactStatusCalls()).toBe(0);
  await click(btn("返回 Git 变更"));
  expect(exactStatusCalls()).toBe(1);
  await render();
  expect(exactStatusCalls()).toBe(1);
  await render(<VersioningModule section="" onSection={onSection} active={false} />);
  expect(exactStatusCalls()).toBe(1);
  await render();
  expect(exactStatusCalls()).toBe(2);
  expect(invalidate.mock.calls.some(([filters]) => filters.queryKey?.[0] === "git.status")).toBe(false);
  expect(call.mock.calls.every(([name, , options]) => name === "git.history" && options?.write !== true)).toBe(true);
});
