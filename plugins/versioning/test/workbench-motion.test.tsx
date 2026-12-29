// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import type { HuhuEvent } from "@huhu/contracts";
import type { useQueryClient } from "@huhu/workbench";
import type { GitStatus } from "../src/ui/versioning-location.js";
import { installFakeAnimate, removeFakeAnimate } from "../../../packages/ui/test/fake-animate.js";
import { observedReviewLines } from "../../../packages/ui/test/review-line-spy.js";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { VersioningModule } from "../src/ui/VersioningModule.js";
import { GitAuthPanel } from "../src/ui/sync/GitAuthPanel.js";
import { SyncSettingsPage } from "../src/ui/sync/SyncSettingsPage.js";
import { ConflictView } from "../src/ui/conflicts/ConflictView.js";
import { deferred } from "./deferred.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const data = vi.hoisted(() => new Map<string, unknown>());
const failedReads = vi.hoisted(() => new Set<string>());
const fetchingReads = vi.hoisted(() => new Set<string>());
const call = vi.hoisted(() =>
  vi.fn(
    async (
      _capability: string,
      _input: unknown,
      _options?: { signal?: AbortSignal; write?: boolean },
    ): Promise<unknown> => ({ ok: true }),
  ),
);
const readOperation = vi.hoisted(() =>
  vi.fn<(_lookup: { capability: string; intentKey: string }, _signal?: AbortSignal) => Promise<unknown>>(),
);
const newEngine = vi.hoisted(() => (vaultId: string, connectionGeneration: number) => {
  const observers = new Set<(event?: HuhuEvent) => void>();
  return {
    vaultId,
    connectionGeneration,
    call,
    readOperation,
    endpoint: { host: { kind: "desktop", token: "fixture" }, vaultId, baseUrl: "http://fixture" },
    onSessionObservation: (observe: (event?: HuhuEvent) => void) => {
      observers.add(observe);
      return () => {
        observers.delete(observe);
      };
    },
    observeSession: (event?: HuhuEvent) => {
      for (const observe of Array.from(observers)) observe(event);
    },
  };
});
const reviewFixture = vi.hoisted(() => ({ client: null as ReturnType<typeof useQueryClient> | null }));
const queryKey = vi.hoisted(
  () =>
    (vault: string, name: string, input: unknown = {}) =>
      reviewFixture.client ? [vault, name, input] : [name],
);
const createPlanIntentId = vi.hoisted(() => vi.fn<() => string>());
const connection = vi.hoisted(() => ({ engine: newEngine("fixture", 1) }));
const invalidateQueries = vi.hoisted(() => vi.fn<() => Promise<void>>());
const refetchCurrent = vi.hoisted(() => vi.fn());
const openTransfers = vi.hoisted(() => vi.fn(() => ({ isCurrent: () => true, beforeEnter: vi.fn() })));
const refetchGitStatus = vi.hoisted(() => vi.fn<() => Promise<void>>());
const requestOpenPath = vi.hoisted(() => vi.fn());
const CapabilityError = vi.hoisted(
  () =>
    class extends Error {
      constructor(
        readonly code: string,
        message: string,
        readonly details?: Record<string, unknown>,
      ) {
        super(message);
      }
    },
);
vi.mock("@huhu/workbench", () => ({
  CapabilityError,
  browserSessionLifetime: () => undefined,
  verifySession: async () => "same",
  createPlanIntentId,
  host: () => ({}),
  queryKey,
  requestOpenPath,
  createPackageTransferEntry: openTransfers,
  useEngine: () => connection.engine,
  useEngineEvents: () => undefined,
  useQueryClient: () =>
    reviewFixture.client ?? {
      invalidateQueries,
      refetchQueries: async () => undefined,
      getQueryData: ([name]: [string]) => data.get(name),
    },
  useCapability: (name: string, input?: { path?: string; entryId?: string }) => {
    const fixtureName = name === "history.timeline" ? "history.timelinePage" : name;
    const live = reviewFixture.client?.getQueryState(queryKey(connection.engine.vaultId, name, input));
    if (live && (name === "git.status" || name === "vault.info" || name === "sync.status"))
      return {
        data: live.data,
        isSuccess: live.status === "success",
        isError: live.status === "error",
        isFetching: live.fetchStatus === "fetching",
        isPaused: live.fetchStatus === "paused",
        refetch: refetchGitStatus,
      };
    const raw = data.get(`${fixtureName}:${input?.entryId ?? input?.path}`) ?? data.get(fixtureName);
    const value =
      name === "history.timelinePage" && Array.isArray(raw)
        ? { entries: raw, next: null, snapshot: createHash("sha256").update(JSON.stringify(raw)).digest("hex") }
        : raw;
    return {
      data: value,
      isSuccess: value !== undefined && !failedReads.has(fixtureName),
      isError: failedReads.has(fixtureName),
      isFetching: fetchingReads.has(fixtureName) || fetchingReads.has(fixtureName + ":" + input?.entryId),
      refetch:
        name === "git.status"
          ? refetchGitStatus
          : async () => {
              if (name === "notes.read") refetchCurrent(input);
              return { data: value, isSuccess: value !== undefined && !failedReads.has(fixtureName) };
            },
    };
  },
}));

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let disposeReviewFixture: (() => void) | undefined;

beforeEach(() => {
  data.clear();
  failedReads.clear();
  fetchingReads.clear();
  observedReviewLines.mockReset();
  data.set("vault.info", { readOnly: false });
  data.set("sync.status", { name: "idle", detail: "", pausedReason: null });
  data.set("git.status", { isRepo: false, installed: true, branch: null, files: [] });
  connection.engine = newEngine("fixture", 1);
  createPlanIntentId.mockReset();
  createPlanIntentId.mockReturnValue("11111111-1111-4111-8111-111111111111");
  readOperation.mockReset();
  readOperation.mockRejectedValue(new Error("no receipt fixture"));
  call.mockReset();
  call.mockResolvedValue({ ok: true });
  invalidateQueries.mockReset();
  invalidateQueries.mockResolvedValue(undefined);
  refetchGitStatus.mockReset();
  refetchGitStatus.mockResolvedValue(undefined);
  requestOpenPath.mockClear();
  refetchCurrent.mockReset();
  openTransfers.mockClear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(() => root.unmount());
  disposeReviewFixture?.();
  disposeReviewFixture = undefined;
  reviewFixture.client = null;
  container.remove();
  vi.unstubAllGlobals();
});

const click = (id: string) =>
  act(() => {
    container.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!.click();
  });
const mount = (section = "") =>
  act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <VersioningModule section={section} onSection={() => {}} />
      </MotionProvider>,
    ),
  );
const unit = { path: "draft.md", kind: "blocks", blocks: 1 };
const button = (label: string, within: ParentNode = container) =>
  [...within.querySelectorAll("button")].find(
    (item) => item.textContent?.trim() === label || item.getAttribute("aria-label") === label,
  )!;
const clickButton = (element: HTMLButtonElement) => act(async () => element.click());
const dialog = () => container.querySelector<HTMLDialogElement>("dialog[open]")!;
const render = (node: ReactNode) =>
  act(async () => root.render(<MotionProvider preference="reduced">{node}</MotionProvider>));
const fill = (field: HTMLInputElement | HTMLTextAreaElement, value: string) =>
  act(() => {
    const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });

test("文件历史把含井号的确切路径交给 Notes 并在返回时保留所选修订", async () => {
  const path = "会议/记录 #1.md";
  const at = "2026-12-09T12:00:00Z";
  data.set("notes.list", [{ path, title: "记录 #1" }]);
  data.set("history.timelinePage", [
    { id: "latest", path, title: "最新", at, source: "checkpoint" },
    { id: "old", path, title: "旧版", at, source: "checkpoint" },
  ]);
  const onNavigate = vi.fn();
  const view = <VersioningModule section="" onSection={() => {}} onNavigate={onNavigate} />;
  await render(view);
  const row = () =>
    [...container.querySelectorAll<HTMLButtonElement>('[data-testid="history-entry"]')].find((entry) =>
      entry.textContent?.startsWith("旧版"),
    )!;
  expect(row().getAttribute("data-button-layout")).toBe("history");
  await clickButton(row());
  await click("history-edit-current");
  expect(requestOpenPath).toHaveBeenCalledExactlyOnceWith(path, true);
  expect(onNavigate).toHaveBeenCalledExactlyOnceWith("notes");
  expect(requestOpenPath.mock.invocationCallOrder[0]!).toBeLessThan(onNavigate.mock.invocationCallOrder[0]!);
  await render(null);
  await render(view);
  expect(row().getAttribute("aria-current")).toBe("true");
  expect(call).not.toHaveBeenCalled();
});

test("从 Notes 导航到当前文件的确切保存版本，旧路径记录仍保留当前文件选择", async () => {
  const path = "会议/记录 #1.md";
  const unrelated = "其它.md";
  const at = "2026-12-09T12:00:00Z";
  data.set("notes.list", [
    { path: unrelated, title: "其它" },
    { path, title: "记录 #1" },
  ]);
  data.set("history.timelinePage:" + unrelated, [
    { id: "unrelated", path: unrelated, title: "其它版本", at, source: "checkpoint" },
  ]);
  data.set("history.timelinePage:" + path, [
    { id: "latest", path, title: "最新", at, source: "checkpoint" },
    { id: "old", path: "会议/改名前.md", title: "旧版", at, source: "checkpoint" },
  ]);
  const onSection = vi.fn();
  const section = ["history", "revision", "old", path].join("/");
  await render(<VersioningModule section={section} onSection={onSection} active />);
  const rows = () => [...container.querySelectorAll<HTMLButtonElement>('[data-testid="history-entry"]')];
  const row = (title: string) => rows().find((item) => item.textContent?.startsWith(title))!;
  expect(row("旧版")?.getAttribute("aria-current")).toBe("true");
  expect(row("其它版本")).toBeUndefined();
  expect(onSection).toHaveBeenCalledExactlyOnceWith("");
  await render(<VersioningModule section="" onSection={onSection} active />);
  await clickButton(row("最新"));
  await clickButton(row("旧版"));
  expect(row("旧版")?.getAttribute("aria-current")).toBe("true");
  expect(row("其它版本")).toBeUndefined();
  await render(<VersioningModule section={"history/file/" + unrelated} onSection={onSection} active />);
  expect(row("其它版本")?.getAttribute("aria-current")).toBe("true");
  expect(row("旧版")).toBeUndefined();
  expect(onSection).toHaveBeenCalledTimes(2);
  expect(call).not.toHaveBeenCalled();
});

test("桌面取消恢复后把焦点还给所选历史修订", async () => {
  const path = "记录.md";
  data.set("notes.list", [{ path, title: "记录" }]);
  data.set("history.timelinePage", [
    { id: "old", path, title: "旧版", at: "2026-12-09T12:00:00Z", source: "checkpoint" },
  ]);
  data.set("history.read", { text: "旧版正文" });
  data.set("notes.read", { text: "当前正文", version: "v1" });
  await mount();
  await click("history-entry");
  await clickButton(button("恢复到此版本"));
  await clickButton(button("取消", dialog()));
  expect(document.activeElement).toBe(container.querySelector('[data-testid="history-entry"]'));
  expect(call).not.toHaveBeenCalled();
});

test("从无历史保存命名版本，首版没有前版，比较保留代码区位置，确认不覆盖外部修改", async () => {
  const path = "项目/会议 #1.md";
  const first = { id: "first", path, title: "初稿", at: "2026-12-10", source: "checkpoint" };
  const second = { ...first, id: "second", title: "复核版" };
  data.set("notes.list", [{ path }]);
  data.set("notes.read", { text: "初稿文字", version: "v1" });
  data.set("history.timelinePage", []);
  data.set("history.read:first", { text: "初稿文字" });
  data.set("history.read:second", { text: "复核文字" });
  await mount();
  const name = () => container.querySelector<HTMLInputElement>('[aria-label="版本名称"]')!;
  await fill(name(), "  ");
  expect(button("保存当前版本").disabled).toBe(true);
  call.mockImplementationOnce(async () => {
    data.set("history.timelinePage", [first]);
    return first;
  });
  await fill(name(), " 初稿 ");
  await clickButton(button("保存当前版本"));
  expect(call).toHaveBeenCalledExactlyOnceWith(
    "history.checkpoint",
    { path, title: "初稿", expectedVersion: "v1" },
    { write: true },
  );
  expect(name().value).toBe("");
  expect(button("与前一版").disabled).toBe(true);
  expect(button("恢复到此版本").disabled).toBe(true);

  data.set("notes.read", { text: "复核文字", version: "v2" });
  call.mockImplementationOnce(async () => {
    data.set("history.timelinePage", [second, first]);
    return second;
  });
  await fill(name(), "复核版");
  await clickButton(button("保存当前版本"));
  expect(container.querySelector('[data-testid="history-entry"][aria-current=true]')?.textContent).toContain("复核版");
  data.set("notes.read", { text: "后续文字", version: "v3" });
  await mount();
  const code = container.querySelector<HTMLElement>(".hu-review-body")!;
  code.scrollTop = 48;
  code.scrollLeft = 24;
  await clickButton(button("与前一版"));
  expect(button("与前一版").getAttribute("aria-selected")).toBe("true");
  expect(container.querySelector('[data-testid="version-diff-labels"]')?.textContent).toContain(
    "前一版本 · 初稿所选历史版本 · 复核版",
  );
  expect(container.querySelector(".hu-review-body")).toBe(code);
  expect([code.scrollTop, code.scrollLeft]).toEqual([48, 24]);
  await clickButton(button("与当前内容"));
  await clickButton(button("恢复到此版本"));
  expect(dialog().textContent).toContain(path);
  expect(dialog().textContent).toContain("复核版");
  data.set("notes.read", { text: "并发编辑", version: "v4" });
  await mount();
  expect(button("确认恢复", dialog()).disabled).toBe(true);
  refetchCurrent.mockClear();
  await clickButton(button("取消", dialog()));
  expect(refetchCurrent).toHaveBeenCalledExactlyOnceWith({ path });
  expect(call).toHaveBeenCalledTimes(2);
  await clickButton(button("恢复到此版本"));
  call.mockResolvedValueOnce({ restored: true });
  await clickButton(button("确认恢复", dialog()));
  expect(call).toHaveBeenLastCalledWith(
    "history.restore",
    { path, entryId: "second", expectedCurrentVersion: "v4" },
    { write: true },
  );
});

test("Git 提交列出筛选外的暂存文件，取消保留草稿，分支或实际暂存内容变化需重新核对", async () => {
  const files = ["one.md", "two.md"].map((path) => ({ path, index: "A", worktree: " " }));
  const workbenchRepository = {
    id: "a".repeat(64),
    head: "1".repeat(40),
    symbolicRef: "refs/heads/main",
    index: "b".repeat(64),
  };
  const status = { isRepo: true, branch: "main", files, workbenchRepository };
  data.set("git.status", status);
  await mount("history");
  await click("versioning-nav-git");
  await clickButton(button("暂存区"));
  await fill(container.querySelector<HTMLInputElement>('[aria-label="搜索变更文件"]')!, "one");
  const message = container.querySelector<HTMLTextAreaElement>('[aria-label="提交说明"]')!;
  await fill(message, "说明");
  await clickButton(button("提交"));
  expect(dialog().textContent).toContain("two.md");
  await clickButton(button("取消", dialog()));
  expect(message.value).toBe("说明");
  await clickButton(button("提交"));
  data.set("git.status", { ...status, workbenchRepository: { ...workbenchRepository, index: "c".repeat(64) } });
  await mount();
  expect(button("确认提交", dialog()).disabled).toBe(true);
  await clickButton(button("取消", dialog()));
  expect(message.value).toBe("说明");
  await clickButton(button("提交"));
  data.set("git.status", {
    ...status,
    branch: "another",
    workbenchRepository: { ...workbenchRepository, symbolicRef: "refs/heads/another", index: "c".repeat(64) },
  });
  await mount();
  expect(button("确认提交", dialog()).disabled).toBe(true);
  await clickButton(button("取消", dialog()));
  expect(message.value).toBe("说明");
  data.set("git.status", { ...status, workbenchRepository: null });
  await mount();
  expect(button("提交").disabled).toBe(true);
  expect(container.textContent).toContain("暂存基线尚未核验");
  expect(call).not.toHaveBeenCalled();
});

const commitApprovedFixture = () => {
  const expected = { id: "a".repeat(64), head: "1".repeat(40), symbolicRef: "refs/heads/main", index: "2".repeat(64) };
  const status = {
    isRepo: true,
    branch: "main",
    workbenchRepository: expected,
    files: [
      { path: "one.md", from: "old.md", index: "R", worktree: "M" },
      { path: "two.md", index: "A", worktree: " " },
    ],
  };
  data.set("git.status", status);
  return { expected, status };
};
const approvedCommitResponse = {
  id: "3".repeat(40),
  short: "3".repeat(7),
  author: "Fixture",
  at: "2026-12-25T00:00:00Z",
  subject: "原说明",
};
const commitMessage = () => container.querySelector<HTMLTextAreaElement>('[aria-label="提交说明"]')!;
const commitNotice = () => container.querySelector('[data-testid="git-commit-receipt"]')?.textContent;
const commitLookup = { capability: "git.commit.approved", intentKey: "11111111-1111-4111-8111-111111111111" };
const completedCommitReceipt = () => ({
  operationId: "22222222-2222-4222-8222-222222222222",
  capability: commitLookup.capability,
  state: "completed",
  result: { ok: true, data: approvedCommitResponse, opId: "22222222-2222-4222-8222-222222222222" },
});
type QueryClient = ReturnType<typeof useQueryClient>;
// Resolve the actual dependency owned by Workbench, not a second test-only
// copy of TanStack. Real QueryObserver, QueryCache and Query promises exercise
// the exact lifecycle; only the synthetic Git result is deferred by the test.
const { QueryClient: RealQueryClient, QueryObserver } = createRequire(
  new FileURL("../../../packages/workbench/package.json", import.meta.url),
)("@tanstack/react-query") as {
  QueryClient: new (options: { defaultOptions: { queries: { retry: false; gcTime: number } } }) => QueryClient;
  QueryObserver: new (
    client: QueryClient,
    options: {
      queryKey: readonly unknown[];
      queryFn: () => Promise<GitStatus>;
      enabled: boolean;
      staleTime: number;
    },
  ) => { refetch(): Promise<unknown>; subscribe(listener: () => void): () => void; destroy(): void };
};

test.each(["saved", "conflict", "empty"])(
  "保存命名版本不排队等待项目 Git 状态，仍校准历史和当前版本 %s",
  async (result) => {
    const path = "会议/今天.md";
    const entry = { id: "saved", path, title: "会后", at: "2026-12-10", source: "checkpoint" };
    data.set("notes.list", [{ path }]);
    data.set("notes.read", { text: "讨论", version: "v1" });
    data.set("history.timelinePage", []);
    data.set("history.read:saved", { text: "讨论" });
    const client = new RealQueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    reviewFixture.client = client;
    const { status } = commitApprovedFixture();
    const key = queryKey(connection.engine.vaultId, "git.status");
    client.setQueryData(key, status);
    const related = [
      queryKey("fixture", "history.timelinePage", { path }),
      queryKey("fixture", "history.timelinePage", { path: "别页.md", anchor: "old" }),
      queryKey("fixture", "history.timeline", { path }),
      queryKey("fixture", "history.read", { path, entryId: "old" }),
      queryKey("fixture", "notes.read", { path }),
      queryKey("fixture", "notes.list", { filter: "all" }),
    ];
    const untouched = [key, queryKey("fixture", "tasks.list"), queryKey("other", "history.timelinePage", { path })];
    for (const read of [...related, ...untouched.slice(1)]) client.setQueryData(read, {});
    const delay = deferred<GitStatus>();
    const queryFn = vi.fn(() => delay.promise);
    const observer = new QueryObserver(client, { queryKey: key, queryFn, enabled: true, staleTime: Infinity });
    const unsubscribe = observer.subscribe(() => {});
    disposeReviewFixture = () => {
      unsubscribe();
      observer.destroy();
      client.clear();
    };
    await mount("history/file/" + path);
    const name = container.querySelector<HTMLInputElement>('[aria-label="版本名称"]')!;
    expect(name).toBeTruthy();
    await fill(name, entry.title);
    call.mockImplementationOnce(async () => {
      if (result === "conflict") throw new CapabilityError("VERSION_CONFLICT", "conflict");
      if (result === "empty") return null;
      data.set("history.timelinePage", [entry]);
      return entry;
    });
    try {
      await clickButton(button("保存当前版本"));
      expect(call).toHaveBeenCalledTimes(1);
      expect(queryFn).not.toHaveBeenCalled();
      for (const read of related) expect(client.getQueryState(read)?.isInvalidated).toBe(true);
      for (const read of untouched) expect(client.getQueryState(read)?.isInvalidated).toBe(false);
      expect(name.value).toBe(result === "saved" ? "" : entry.title);
      expect(container.querySelector('[data-testid="history-entry"][aria-current=true]') !== null).toBe(
        result === "saved",
      );
      if (result !== "saved") expect(button("保存当前版本").disabled).toBe(false);
      if (result === "conflict") {
        data.set("notes.read", { text: "修订讨论", version: "v2" });
        await mount("history/file/" + path);
        call.mockImplementationOnce(async () => {
          data.set("history.timelinePage", [entry]);
          return entry;
        });
        await clickButton(button("保存当前版本"));
        expect(call).toHaveBeenCalledTimes(2);
        expect(call).toHaveBeenLastCalledWith(
          "history.checkpoint",
          { path, title: entry.title, expectedVersion: "v2" },
          { write: true },
        );
        expect(name.value).toBe("");
        expect(queryFn).not.toHaveBeenCalled();
      }
    } finally {
      await act(async () => delay.resolve(status));
    }
  },
);

async function beginCommitRead(onPresentation = false) {
  const { expected, status } = commitApprovedFixture();
  const client = new RealQueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  reviewFixture.client = client;
  const key = queryKey(connection.engine.vaultId, "git.status");
  const vaultKey = queryKey(connection.engine.vaultId, "vault.info", { view: "metadata" });
  client.setQueryData(key, status);
  client.setQueryData(vaultKey, { readOnly: false });
  client.setQueryData(queryKey(connection.engine.vaultId, "sync.status"), { name: "idle" });
  const read = deferred<GitStatus>();
  const queryFn = vi.fn(() => read.promise);
  const observer = new QueryObserver(client, { queryKey: key, queryFn, enabled: onPresentation, staleTime: Infinity });
  const unsubscribe = onPresentation ? observer.subscribe(() => {}) : undefined;
  disposeReviewFixture = () => {
    unsubscribe?.();
    observer.destroy();
    client.clear();
  };
  await mount("git/staged");
  await fill(commitMessage(), "保留普通提交说明");
  const reading = onPresentation
    ? client.getQueryCache().find({ queryKey: key, exact: true })?.promise
    : observer.refetch();
  const query = client.getQueryCache().find<GitStatus>({ queryKey: key, exact: true });
  expect(query?.state.fetchStatus).toBe("fetching");
  expect(query?.promise).toBeDefined();
  const initialCount = query?.state.dataUpdateCount;
  await mount("git/staged");
  const submit = button("提交");
  await act(() => submit.focus());
  expect(document.activeElement).toBe(submit);
  const finish = async (next: GitStatus = status) => {
    await act(async () => {
      read.resolve(next);
      await reading;
    });
  };
  return { expected, status, client, key, vaultKey, query, initialCount, queryFn, read, reading, submit, finish };
}

const noCommit = () => {
  expect(dialog()).toBeNull();
  expect(createPlanIntentId).not.toHaveBeenCalled();
  expect(call).not.toHaveBeenCalled();
};

test("已核对暂存的普通刷新期间，提交按钮仍可聚焦但不能提交旧基线", async () => {
  const { expected, status, submit, queryFn, finish } = await beginCommitRead();
  // jsdom 不模拟真实 Tab 顺序；这里直接验证原生按钮的可聚焦性及表单约束。
  expect(submit.disabled).toBe(false);
  expect(submit.getAttribute("aria-disabled")).toBeNull();
  expect(submit.getAttribute("aria-busy")).toBe("true");
  expect(container.textContent).toContain("此时提交仅请求打开确认窗口，不会执行 Git");
  await clickButton(submit);
  noCommit();
  expect(queryFn).toHaveBeenCalledTimes(1);
  expect(refetchGitStatus).not.toHaveBeenCalled();

  // 读取返回另一个 index：第一次意图必须失效，不自动打开新基线。
  const refreshed = { ...expected, index: "9".repeat(64) };
  await finish({ ...status, workbenchRepository: refreshed });
  await mount("git/staged");
  expect(button("提交")).toBe(submit);
  expect(document.activeElement).toBe(submit);
  expect(submit.disabled).toBe(false);
  noCommit();
  await clickButton(submit);
  expect(dialog().querySelector('[data-testid="git-commit-pin"]')?.textContent).toContain(refreshed.index);
  expect(dialog().querySelector('[data-testid="git-commit-pin"]')?.textContent).not.toContain(expected.index);
  expect(dialog().querySelector('[data-testid="git-commit-message-review"]')?.textContent).toBe("保留普通提交说明");
  await clickButton(button("取消", dialog()));
  expect(commitMessage().value).toBe("保留普通提交说明");
  expect(call).not.toHaveBeenCalled();
});

test("一次明显的提交动作只等待同一真实读取，成功核对原暂存后打开一次原确认，不执行 Git", async () => {
  const { expected, key, client, query, initialCount, queryFn, submit, finish } = await beginCommitRead();
  expect(initialCount).toBe(1);
  const observed = query?.promise;
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口，不会执行 Git");
  expect(client.getQueryCache().find({ queryKey: key, exact: true })).toBe(query);
  expect(query?.promise).toBe(observed);
  await clickButton(submit);
  noCommit();
  expect(queryFn).toHaveBeenCalledTimes(1);
  expect(refetchGitStatus).not.toHaveBeenCalled();
  await finish();
  expect(query?.state.dataUpdateCount).toBe(2);
  expect(query?.state.fetchStatus).toBe("idle");
  expect(dialog().querySelector('[data-testid="git-commit-pin"]')?.textContent).toContain(expected.index);
  expect(dialog().querySelector('[data-testid="git-commit-message-review"]')?.textContent).toBe("保留普通提交说明");
  expect(dialog().textContent).toContain("old.md");
  expect(dialog().textContent).toContain("one.md");
  expect(dialog().textContent).toContain("two.md");
  expect(createPlanIntentId).toHaveBeenCalledTimes(1);
  expect(queryFn).toHaveBeenCalledTimes(1);
  expect(call).not.toHaveBeenCalled();
  await clickButton(button("取消", dialog()));
  expect(document.activeElement).toBe(submit);
  expect(commitMessage().value).toBe("保留普通提交说明");
  expect(call).not.toHaveBeenCalled();
});

test("等待核对期间读到不同暂存版本，即使随后恢复原字节也不续接旧意图", async () => {
  const { expected, status, client, key, submit, finish } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  await act(() => {
    client.setQueryData(key, { ...status, workbenchRepository: { ...expected, index: "9".repeat(64) } });
  });
  await finish(status);
  noCommit();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("等待核对期间明确失去写权限，再获得权限也不能自动打开旧确认", async () => {
  const { client, vaultKey, submit, finish } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  await act(() => {
    client.setQueryData(vaultKey, { readOnly: true });
    client.setQueryData(vaultKey, { readOnly: false });
  });
  await finish();
  noCommit();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("等待核对期间编辑说明，原读取仍能完成却不能代替新用户意图", async () => {
  const { submit, finish } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  await fill(commitMessage(), "新说明");
  await finish();
  noCommit();
  expect(commitMessage().value).toBe("新说明");
});

test("客户端普通查询暂停时不能续接或提交缓存中的旧暂存，即使随后同一读取成功", async () => {
  const { submit, query, finish } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  await act(() => {
    query?.setState({ fetchStatus: "paused" });
  });
  await mount("git/staged");
  expect(button("提交").disabled).toBe(true);
  noCommit();
  await finish();
  noCommit();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("真实挂载活跃的变更列表只重读一次，读取期间出现的失效能立即取消核对", async () => {
  const { submit, client, key, query, queryFn, finish } = await beginCommitRead(true);
  expect(queryFn).toHaveBeenCalledOnce();
  expect(query?.state.isInvalidated).toBe(false);
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  await act(async () => {
    await client.invalidateQueries({ queryKey: key, exact: true, refetchType: "none" });
  });
  expect(query?.state.isInvalidated).toBe(true);
  expect(container.textContent).not.toContain("已请求打开确认窗口");
  await finish();
  noCommit();
  expect(queryFn).toHaveBeenCalledOnce();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("提交动作遇到已失效的在途查询，再次失效也不能借后来成功打开旧确认", async () => {
  const { submit, client, key, query, queryFn, finish } = await beginCommitRead();
  const invalidate = () =>
    act(async () => {
      await client.invalidateQueries({ queryKey: key, exact: true, refetchType: "none" });
    });
  await invalidate();
  expect(query?.state.isInvalidated).toBe(true);
  await clickButton(submit);
  expect(container.textContent).toContain("请重新核对");
  await invalidate();
  await finish();
  noCommit();
  expect(queryFn).toHaveBeenCalledOnce();
  expect(commitMessage().value).toBe("保留普通提交说明");
  await mount("git/staged");
  await clickButton(submit);
  expect(dialog().textContent).toContain("保留普通提交说明");
  expect(createPlanIntentId).toHaveBeenCalledOnce();
  expect(call).not.toHaveBeenCalled();
});

test("读取过程中触发另一轮失效，不把先前读取的成功当成新一轮核对", async () => {
  const { submit, client, key, finish, queryFn } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  await act(async () => {
    await client.invalidateQueries({ queryKey: key, exact: true, refetchType: "none" });
  });
  await finish();
  noCommit();
  expect(queryFn).toHaveBeenCalledTimes(1);
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("在途核对明确取消后不自动打开确认或要求第二次取消", async () => {
  const { submit, finish } = await beginCommitRead();
  await clickButton(submit);
  await clickButton(button("取消核对"));
  expect(container.textContent).not.toContain("已请求打开确认窗口");
  await finish();
  noCommit();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("离开暂存页面又返回，原读取回执不能打开已退出的确认意图", async () => {
  const { submit, finish } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  await clickButton(button("工作区"));
  await clickButton(button("暂存区"));
  await finish();
  noCommit();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("引擎会话连续性重置后，迟到的同一读取不能续接旧确认", async () => {
  const { submit, finish } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  await act(() => connection.engine.observeSession());
  await finish();
  noCommit();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("查询被取消后即使保留原缓存，也不能把恢复的缓存当成本次真实核对", async () => {
  const { submit, client, key, finish } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  await act(async () => client.cancelQueries({ queryKey: key, exact: true }));
  await finish();
  noCommit();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("读取失败不恢复旧核对，原说明保持可再次核对", async () => {
  const { submit, read, reading, client, key, status, queryFn } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  await act(async () => {
    read.reject(new Error("普通查询失败"));
    await reading;
  });
  noCommit();
  // A later independent, successful real read can restore the page, not the old intent.
  queryFn.mockResolvedValueOnce(status);
  await act(async () => {
    await client.fetchQuery({ queryKey: key, queryFn, staleTime: 0 });
  });
  await mount("git/staged");
  noCommit();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("原核对窗口请求到期，不延长正在执行的普通读取、不自动打开确认", async () => {
  const { submit, finish, queryFn } = await beginCommitRead();
  vi.useFakeTimers();
  try {
    await clickButton(submit);
    expect(container.textContent).toContain("已请求打开确认窗口");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_001);
    });
    await finish();
    noCommit();
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(commitMessage().value).toBe("保留普通提交说明");
  } finally {
    vi.useRealTimers();
  }
});

test("Git 查询被淘汰同键重新读取，也不承继已经退出的查询对象", async () => {
  const { submit, client, key, status, query, finish } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  await act(async () => {
    client.removeQueries({ queryKey: key, exact: true });
    await client.fetchQuery({ queryKey: key, queryFn: async () => status });
  });
  expect(client.getQueryCache().find({ queryKey: key, exact: true })).not.toBe(query);
  await finish();
  await mount("git/staged");
  noCommit();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("同步临时只读后恢复，不自动续接原暂存核对", async () => {
  const { submit, client, finish } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  const key = queryKey(connection.engine.vaultId, "sync.status");
  await act(() => {
    client.setQueryData(key, { name: "read-only" });
    client.setQueryData(key, { name: "idle" });
  });
  await finish();
  noCommit();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("同步状态同一帧失败后恢复，不续接原暂存核对", async () => {
  const { submit, client, finish } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  const key = queryKey(connection.engine.vaultId, "sync.status");
  await act(() => {
    client
      .getQueryCache()
      .find({ queryKey: key, exact: true })
      ?.setState({
        status: "error",
        error: new Error("无法读取同步状态"),
      });
    client.setQueryData(key, { name: "idle" });
  });
  await finish();
  noCommit();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("卸下版本页面后旧读取完成，重开只恢复草稿不打开旧确认", async () => {
  const { submit, finish } = await beginCommitRead();
  await clickButton(submit);
  expect(container.textContent).toContain("已请求打开确认窗口");
  await render(null);
  await finish();
  await mount("git/staged");
  noCommit();
  expect(commitMessage().value).toBe("保留普通提交说明");
});

test("刷新中的可聚焦提交只属于已核验暂存、可写且无冲突的当前页面", async () => {
  const { status } = commitApprovedFixture();
  await mount("git/staged");
  await fill(commitMessage(), "原说明");
  fetchingReads.add("git.status");
  data.set("git.status", { ...status, workbenchRepository: null });
  await mount("git/staged");
  expect(button("提交").disabled).toBe(true);
  expect(button("提交").getAttribute("aria-disabled")).toBeNull();

  data.set("git.status", status);
  data.set("vault.info", { readOnly: true });
  await mount("git/staged");
  expect(button("提交").disabled).toBe(true);
  expect(button("提交").getAttribute("aria-disabled")).toBeNull();

  data.set("vault.info", { readOnly: false });
  data.set("git.status", { ...status, files: [{ path: "one.md", index: "U", worktree: "U" }] });
  await mount("git/staged");
  expect(button("提交").disabled).toBe(true);
  expect(button("提交").getAttribute("aria-disabled")).toBeNull();
  expect(dialog()).toBeNull();
  expect(createPlanIntentId).not.toHaveBeenCalled();
  expect(call).not.toHaveBeenCalled();
});

test("已核对的提交收到版本冲突时，仍在退场动画中的原窗口不再拥有取消动作", async () => {
  const animations = installFakeAnimate();
  try {
    commitApprovedFixture();
    const message = "保留原批准说明";
    call.mockRejectedValueOnce(new CapabilityError("VERSION_CONFLICT", "暂存内容已发生变化"));
    await mount("git/staged");
    await fill(commitMessage(), message);
    await clickButton(button("提交"));
    const owner = dialog();
    expect(owner.hasAttribute("inert")).toBe(false);
    await clickButton(button("确认提交", owner));
    expect(commitNotice()).toContain("分支、HEAD 或暂存内容已变化");
    expect(owner.open).toBe(true);
    expect(owner.hasAttribute("data-closing")).toBe(true);
    expect(owner.hasAttribute("inert")).toBe(true);
    expect(owner.querySelector('[role="alert"]')?.textContent ?? "").not.toContain("请取消并重新核对");
    expect(commitMessage().value).toBe(message);
    expect(call).toHaveBeenCalledTimes(1);
    const exit = animations.filter((entry) => entry.target === owner && entry.state === "running");
    expect(exit.length).toBeGreaterThan(0);
    await act(async () => {
      for (const entry of exit) entry.finish();
      await Promise.all(exit.map((entry) => entry.finished));
    });
    expect(owner.open).toBe(false);
    expect(dialog()).toBeNull();
    expect(commitNotice()).toContain("原提交未创建");
    expect(commitMessage().value).toBe(message);
    expect(call).toHaveBeenCalledTimes(1);
  } finally {
    await render(null);
    removeFakeAnimate();
  }
});

test("首次提交只接受明确的空 HEAD 与已核对的分支和暂存内容，确认后按原意图提交一次", async () => {
  const { expected: original } = commitApprovedFixture();
  const expected = { ...original, head: null };
  const status = {
    isRepo: true,
    branch: "main",
    files: [{ path: "历史笔记.md", index: "A", worktree: " " }],
    workbenchRepository: expected,
  };
  data.set("git.status", status);
  await mount("git/staged");
  await fill(commitMessage(), "第一次提交");
  for (const invalid of [
    { head: undefined },
    { head: "" },
    { symbolicRef: null },
    { symbolicRef: "refs/heads/other" },
    { index: null },
  ]) {
    data.set("git.status", { ...status, workbenchRepository: { ...expected, ...invalid } });
    await mount("git/staged");
    expect(button("提交").disabled).toBe(true);
  }
  data.set("git.status", status);
  await mount("git/staged");
  expect(button("提交").disabled).toBe(false);
  await clickButton(button("提交"));
  expect(dialog().querySelector('[data-testid="git-commit-pin"]')?.textContent).toContain("尚无提交");
  expect(dialog().textContent).toContain("历史笔记.md");
  expect(call).not.toHaveBeenCalled();
  call.mockResolvedValueOnce({ ...approvedCommitResponse, subject: "第一次提交" });
  refetchGitStatus.mockImplementationOnce(async () => {
    data.set("git.status", {
      ...status,
      files: [],
      workbenchRepository: { ...expected, head: approvedCommitResponse.id },
    });
  });
  await clickButton(button("确认提交", dialog()));
  expect(call).toHaveBeenCalledExactlyOnceWith(
    commitLookup.capability,
    { message: "第一次提交", paths: ["历史笔记.md"], expected },
    { write: true, intentKey: commitLookup.intentKey },
  );
  expect(readOperation).not.toHaveBeenCalled();
  expect(commitNotice()).toContain("已创建提交");
  expect(commitMessage().value).toBe("");
});

test("整组提交展示并传递已核对的原生路径、HEAD/index、原意图，成功只刷新一次真实结果", async () => {
  const { expected, status } = commitApprovedFixture();
  await mount("git/staged");
  await fill(container.querySelector<HTMLInputElement>('[aria-label="搜索变更文件"]')!, "one");
  const literalMessage = "原说明\n\n第二段正文  ";
  expect(commitMessage()).toBeInstanceOf(HTMLTextAreaElement);
  await act(() => commitMessage().focus());
  expect(document.activeElement).toBe(commitMessage());
  await act(() => {
    commitMessage().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
  expect(dialog()).toBeNull();
  expect(call).not.toHaveBeenCalled();
  await fill(commitMessage(), literalMessage);
  await clickButton(button("提交"));
  expect(dialog().querySelector('[data-testid="git-commit-message-review"]')?.textContent).toBe(literalMessage);
  await clickButton(button("取消", dialog()));
  expect(commitMessage().value).toBe(literalMessage);
  await clickButton(button("提交"));
  const pin = dialog().querySelector('[data-testid="git-commit-pin"]');
  expect(pin?.textContent).toContain(expected.id);
  expect(pin?.textContent).toContain(expected.head);
  expect(pin?.textContent).toContain(expected.index);
  expect(pin?.textContent).toContain(expected.symbolicRef);
  expect(pin?.textContent).toContain(commitLookup.intentKey);
  expect([...dialog().querySelectorAll('[data-testid="git-commit-paths"] li')].map((row) => row.textContent)).toEqual([
    "old.md",
    "one.md",
    "two.md",
  ]);
  call.mockResolvedValueOnce(approvedCommitResponse);
  refetchGitStatus.mockImplementationOnce(async () => {
    data.set("git.status", {
      ...status,
      files: [],
      workbenchRepository: { ...expected, head: approvedCommitResponse.id },
    });
  });
  await clickButton(button("确认提交", dialog()));
  expect(call).toHaveBeenCalledExactlyOnceWith(
    commitLookup.capability,
    {
      message: literalMessage,
      paths: ["old.md", "one.md", "two.md"],
      expected,
    },
    { write: true, intentKey: commitLookup.intentKey },
  );
  expect(refetchGitStatus).toHaveBeenCalledOnce();
  expect(readOperation).not.toHaveBeenCalled();
  expect(commitNotice()).toContain("已创建提交");
  expect(commitMessage().value).toBe("");
});

test("提交结果未知只读原意图，当前状态又变化时保留说明且不降级重发", async () => {
  const { expected, status } = commitApprovedFixture();
  call.mockRejectedValueOnce(new Error("连接中断"));
  readOperation.mockResolvedValueOnce({ ...completedCommitReceipt(), state: "accepted", result: undefined });
  await mount("git/staged");
  await fill(commitMessage(), "原说明");
  await clickButton(button("提交"));
  await clickButton(button("确认提交", dialog()));
  expect(commitNotice()).toContain("已受理");
  expect(commitMessage().value).toBe("原说明");
  expect(button("提交").disabled).toBe(true);
  expect(button("全部取消暂存").disabled).toBe(true);
  expect(refetchGitStatus).not.toHaveBeenCalled();
  readOperation.mockResolvedValueOnce(completedCommitReceipt());
  refetchGitStatus.mockImplementationOnce(async () => {
    data.set("git.status", {
      ...status,
      workbenchRepository: { ...expected, head: approvedCommitResponse.id, index: "4".repeat(64) },
    });
  });
  await click("git-commit-recheck");
  expect(readOperation.mock.calls.map(([lookup]) => lookup)).toEqual([commitLookup, commitLookup]);
  expect(commitNotice()).toContain("当前 Git 状态已变化");
  expect(commitMessage().value).toBe("原说明");
  expect(refetchGitStatus).toHaveBeenCalledOnce();
  expect(call).toHaveBeenCalledTimes(1);
  createPlanIntentId.mockReturnValueOnce("44444444-4444-4444-8444-444444444444");
  call.mockRejectedValueOnce(new CapabilityError("INVALID_INPUT", "不支持签名或钩子"));
  await clickButton(button("提交"));
  await clickButton(button("确认提交", dialog()));
  expect(call).toHaveBeenCalledTimes(2);
  expect(call).toHaveBeenLastCalledWith(commitLookup.capability, expect.anything(), {
    write: true,
    intentKey: "44444444-4444-4444-8444-444444444444",
  });
  expect(commitNotice()).toContain("未通过原生提交条件");
  expect(commitMessage().value).toBe("原说明");
  expect(call.mock.calls.every(([name]) => name === commitLookup.capability)).toBe(true);
});

test("提交原回执刷新失败只重读；同Engine离开再入仍保留说明，换Engine不继承", async () => {
  const { expected, status } = commitApprovedFixture();
  call.mockResolvedValueOnce(approvedCommitResponse);
  refetchGitStatus.mockRejectedValueOnce(new Error("刷新失败"));
  await mount("git/staged");
  await fill(commitMessage(), "原说明");
  await clickButton(button("提交"));
  await clickButton(button("确认提交", dialog()));
  expect(commitNotice()).toContain("已创建提交");
  expect(commitNotice()).toContain("刷新状态失败");
  expect(commitMessage().value).toBe("原说明");
  await render(null);
  await mount("git/staged");
  expect(commitMessage().value).toBe("原说明");
  expect(button("提交").disabled).toBe(true);
  refetchGitStatus.mockImplementationOnce(async () => {
    data.set("git.status", {
      ...status,
      files: [],
      workbenchRepository: { ...expected, head: approvedCommitResponse.id },
    });
  });
  await click("git-commit-refresh");
  expect(commitMessage().value).toBe("");
  expect(call).toHaveBeenCalledTimes(1);
  expect(refetchGitStatus).toHaveBeenCalledTimes(2);
  commitApprovedFixture();
  await mount("git/staged");
  await fill(commitMessage(), "另一个未提交说明");
  connection.engine = newEngine("different", 2);
  await mount("git/staged");
  expect(commitMessage().value).toBe("");
  expect(commitNotice()).toBeUndefined();
});

test("原提交确认遇实时只读或未解决冲突不发送批准", async () => {
  const { status } = commitApprovedFixture();
  await mount("git/staged");
  await fill(commitMessage(), "保留说明");
  await clickButton(button("提交"));
  data.set("vault.info", { readOnly: true });
  await mount("git/staged");
  expect(button("确认提交", dialog()).disabled).toBe(true);
  await clickButton(button("取消", dialog()));
  data.set("vault.info", { readOnly: false });
  data.set("git.status", { ...status, files: [{ path: "one.md", index: "U", worktree: "U" }] });
  await mount("git/staged");
  expect(button("提交").disabled).toBe(true);
  expect(button("全部取消暂存").disabled).toBe(true);
  expect(commitMessage().value).toBe("保留说明");
  await clickButton(button("工作区"));
  expect(button("全部暂存").disabled).toBe(true);
  expect(call).not.toHaveBeenCalled();
});

test.each(["DD", "AU", "UD", "UA", "DU", "AA", "UU"] as const)(
  "Git %s 未合并状态仍可浏览但禁止所有普通索引写入",
  async (code) => {
    const { status } = commitApprovedFixture();
    data.set("git.status", { ...status, files: [{ path: "conflict.md", index: code[0], worktree: code[1] }] });
    await mount("git/staged");
    await fill(commitMessage(), "保留冲突前说明");
    expect(container.querySelector('[data-testid="git-staged"]')?.textContent).toContain("conflict.md");
    expect(button("提交").disabled).toBe(true);
    expect(button("全部取消暂存").disabled).toBe(true);
    expect(button("取消暂存").disabled).toBe(true);
    await clickButton(button("全部取消暂存"));
    await clickButton(button("工作区"));
    expect(container.querySelector('[data-testid="git-change"]')?.textContent).toContain("conflict.md");
    expect(button("全部暂存").disabled).toBe(true);
    expect(button("暂存").disabled).toBe(true);
    await clickButton(button("全部暂存"));
    expect(call).not.toHaveBeenCalled();
  },
);

test.each([
  ["M ", true, false],
  ["A ", true, false],
  ["D ", true, false],
  ["R ", true, false],
  ["C ", true, false],
  ["T ", true, false],
  ["MM", true, true],
  [" M", false, true],
  ["??", false, true],
  ["clean", false, false],
] as const)("普通Git %s 的暂存区/工作区能力不被冲突门误伤", async (code, hasStaged, hasWorktree) => {
  const { status } = commitApprovedFixture();
  data.set("git.status", {
    ...status,
    files:
      code === "clean"
        ? []
        : [
            {
              path: "ordinary.md",
              index: code[0],
              worktree: code[1],
              ...(code === "R " || code === "C " ? { from: "before.md" } : {}),
            },
          ],
  });
  await mount("git/staged");
  await fill(commitMessage(), "普通说明");
  expect(button("提交").disabled).toBe(!hasStaged);
  expect(button("全部取消暂存").disabled).toBe(!hasStaged);
  await clickButton(button("工作区"));
  expect(button("全部暂存").disabled).toBe(!hasWorktree);
  expect(call).not.toHaveBeenCalled();
});

test("Git 图谱切提交中止旧路径的请求，迟到的旧内容不能替换选中提交", async () => {
  const older = { id: "a".repeat(40), parents: [], at: "2026-12-10T00:00:00Z", author: "fixture", subject: "根提交" };
  const newer = { ...older, id: "b".repeat(40), parents: [older.id], subject: "最新提交" };
  const commits = [newer, older];
  let finish!: (data: unknown) => void;
  const delayed = new Promise((resolve) => (finish = resolve));
  const version = (id: string, text: string) => ({
    kind: "file",
    id,
    parent: id === newer.id ? older.id : null,
    path: "draft.md",
    oldPath: null,
    before: { kind: "absent" },
    after: { kind: "text", text },
  });
  data.set("git.status", { isRepo: true, branch: "main", files: [] });
  call.mockImplementation(async (_, input) => {
    const { request } = input as { request: { kind: string; id: string } };
    if (request.kind === "history")
      return { kind: "history", commits, refs: [], branch: "main", head: newer.id, next: null };
    if (request.kind === "commit") {
      const changes = [{ path: "draft.md", oldPath: null, status: "A", additions: 1, deletions: 0 }];
      const commit = commits.find(({ id }) => id === request.id)!;
      return {
        kind: "commit",
        commit: { ...commit, message: commit.subject },
        parent: request.id === newer.id ? older.id : null,
        changes,
        truncated: false,
        restricted: false,
      };
    }
    return request.id === newer.id ? delayed : version(older.id, "根文件正文");
  });
  await mount("history");
  await click("versioning-nav-git");
  await clickButton(button("提交历史"));
  const graph = container.querySelector('[data-testid="commit-graph"]')!;
  expect(call).toHaveBeenLastCalledWith(
    "git.history",
    { request: { kind: "file", id: newer.id, path: "draft.md", parent: older.id } },
    { signal: expect.any(AbortSignal) },
  );
  const signal = call.mock.calls.at(-1)?.[2]?.signal;
  expect(signal?.aborted).toBe(false);
  await clickButton(button("根提交", graph));
  expect(signal?.aborted).toBe(true);
  expect(call).toHaveBeenLastCalledWith(
    "git.history",
    { request: { kind: "file", id: older.id, path: "draft.md" } },
    { signal: expect.any(AbortSignal) },
  );
  const selected = call.mock.calls.at(-1)?.[2]?.signal;
  expect(selected?.aborted).toBe(false);
  expect(graph.textContent).toContain("根文件正文");
  await act(async () => finish(version(newer.id, "迟到内容")));
  expect(selected?.aborted).toBe(false);
  expect(graph.textContent).toContain("根文件正文");
  expect(graph.textContent).not.toContain("迟到内容");
  expect(call.mock.calls.every(([name]) => name === "git.history")).toBe(true);
});

test("只推送仅在明确确认后调用固定预览，取消不推送，原按范围推送入口保留", async () => {
  data.set("sync.get", { remote: "fixture", branch: "main", revision: "rev" });
  const approval = {
    id: "11111111-1111-4111-8111-111111111111",
    revision: "rev",
    repositoryId: "repo",
    remote: "fixture",
    branch: "main",
    localBranch: "main",
    authRevision: null,
    head: "a".repeat(40),
    upstream: "b".repeat(40),
  };
  call.mockImplementation(async (capability) =>
    capability === "sync.pushHead.preview"
      ? { approval, commits: [approval.head], paths: ["Notes/a.md"] }
      : { head: approval.head, remoteHead: approval.head, pushed: true, committed: false, pulled: false },
  );
  await mount("sync");
  await click("sync-push-head");
  expect(call.mock.calls.map(([name]) => name)).toEqual(["sync.pushHead.preview"]);
  expect(container.querySelector('[data-testid="push-head-preview"]')?.textContent).toContain("Notes/a.md");
  expect(container.querySelector('[data-testid="push-head-preview"]')?.textContent).toContain("未提交");
  await click("push-head-cancel");
  expect(call.mock.calls.map(([name]) => name)).toEqual(["sync.pushHead.preview"]);
  await click("sync-push-head");
  await click("push-head-confirm");
  expect(call).toHaveBeenLastCalledWith("sync.pushHead", { approval }, { write: true });
  expect(container.querySelector('[data-testid="sync-message"]')?.textContent).toContain("远端已回读");
  expect(container.querySelector('[data-testid="sync-push"]')?.textContent).toContain("按范围提交并推送");
});

test("只读资料库仍能浏览 Git 和同步图谱，不开放快照、索引、同步或冲突写入", async () => {
  data.set("vault.info", { readOnly: true });
  data.set("notes.list", [{ path: "a.md" }]);
  data.set("notes.read", { text: "当前", version: "v1" });
  data.set("git.status", { isRepo: true, branch: "main", files: [{ path: "a.md", index: " ", worktree: "M" }] });
  data.set("sync.get", { remote: "fixture", branch: "main" });
  data.set("sync.status", { name: "conflict", detail: "draft.md" });
  data.set("conflicts.list", { conflict: { id: "session", files: [unit] } });
  data.set("conflicts.read", {
    path: unit.path,
    kind: "blocks",
    segments: [{ kind: "conflict", index: 0, base: "基线", ours: "本地", theirs: "远端" }],
  });
  call.mockResolvedValue({ kind: "history", commits: [], refs: [], branch: "main", head: null, next: null });
  await mount("history");
  expect(button("保存当前版本").disabled).toBe(true);
  await click("versioning-nav-git");
  expect(button("全部暂存").disabled).toBe(true);
  const history = button("提交历史");
  await clickButton(history);
  expect(container.querySelector('[data-testid="commit-graph"]')?.textContent).toContain("当前范围没有提交");
  await clickButton(button("返回 Git 变更"));
  expect(document.activeElement).toBe(history);
  await click("versioning-nav-sync");
  await click("sync-push");
  await click("sync-push-head");
  await click("sync-preview");
  const graph = button("打开图谱");
  await clickButton(graph);
  await clickButton(button("返回同步对比"));
  expect(document.activeElement).toBe(graph);
  await click("sync-resolve");
  await click("block-pick-ours");
  await click("conflict-apply");
  await click("conflict-cancel");
  expect(call).toHaveBeenCalledTimes(2);
  expect(call).toHaveBeenNthCalledWith(
    1,
    "git.history",
    { request: { kind: "history", limit: 100, ref: "*" } },
    { signal: expect.any(AbortSignal) },
  );
  expect(call).toHaveBeenNthCalledWith(
    2,
    "git.history",
    { request: { kind: "history", limit: 100, ref: "*" } },
    { signal: expect.any(AbortSignal) },
  );
});

test("Git 全部暂存作用于搜索前的工作区，取消暂存覆盖重命名两侧", async () => {
  const approved = { id: "a".repeat(64), head: "1".repeat(40), symbolicRef: "refs/heads/main", index: "2".repeat(64) };
  const status = (files: unknown[]) =>
    data.set("git.status", { isRepo: true, branch: "main", files, workbenchRepository: approved });
  status([
    { path: "alpha.md", index: " ", worktree: "M" },
    { path: "beta.md", index: "?", worktree: "?" },
  ]);
  await mount("history");
  await click("versioning-nav-git");
  const change = (path: string) =>
    container.querySelector<HTMLButtonElement>(`[data-testid="git-change"] button[title="${path}"]`)!;
  expect(change("alpha.md").getAttribute("aria-pressed")).toBe("true");
  expect(change("beta.md").getAttribute("data-button-layout")).toBe("item");
  await clickButton(change("beta.md"));
  expect(change("alpha.md").getAttribute("aria-pressed")).toBe("false");
  expect(change("beta.md").getAttribute("aria-pressed")).toBe("true");
  expect(call).not.toHaveBeenCalled();
  await fill(container.querySelector<HTMLInputElement>('[aria-label="搜索变更文件"]')!, "alpha");
  expect(container.querySelectorAll('[data-testid="git-change"]')).toHaveLength(1);
  expect(change("alpha.md").getAttribute("aria-pressed")).toBe("true");
  let finish!: (result: unknown) => void;
  call.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  await clickButton(button("全部暂存"));
  expect(button("全部暂存").getAttribute("aria-busy")).toBe("true");
  expect(button("暂存").getAttribute("aria-busy")).toBeNull();
  expect(call).toHaveBeenCalledExactlyOnceWith("git.stage", { paths: ["alpha.md", "beta.md"] }, { write: true });
  refetchGitStatus.mockImplementationOnce(async () => {
    status([
      { path: "alpha.md", from: "old.md", index: "R", worktree: " " },
      { path: "beta.md", index: "A", worktree: " " },
    ]);
  });
  await act(async () => finish({ ok: true }));
  expect(refetchGitStatus).toHaveBeenCalledOnce();
  expect(container.querySelectorAll('[data-testid="git-change"]')).toHaveLength(0);
  await clickButton(button("暂存区"));
  call.mockResolvedValueOnce({ ok: true, index: "3".repeat(64) });
  await clickButton(button("全部取消暂存"));
  expect(call).toHaveBeenLastCalledWith(
    "git.unstage.approved",
    { paths: ["alpha.md", "beta.md", "old.md"], expected: approved },
    { write: true, intentKey: expect.any(String) },
  );
});

const stagedFixture = (index = "2".repeat(64)) => {
  const expected = { id: "a".repeat(64), head: "1".repeat(40), symbolicRef: "refs/heads/main", index };
  data.set("git.status", {
    isRepo: true,
    branch: "main",
    workbenchRepository: expected,
    files: [{ path: "alpha.md", index: "M", worktree: "M" }],
  });
  return expected;
};
const originalIntent = "11111111-1111-4111-8111-111111111111";
const operationId = "22222222-2222-4222-8222-222222222222";
const originalLookup = { capability: "git.unstage.approved", intentKey: originalIntent };
const receipt = (state: string, result?: unknown) => ({
  capability: originalLookup.capability,
  operationId,
  state,
  ...(result !== undefined ? { result } : {}),
});
const receiptNotice = () => container.querySelector('[data-testid="git-unstage-receipt"]')?.textContent;
const completeReceipt = () =>
  receipt("completed", { ok: true, opId: operationId, data: { ok: true, index: "3".repeat(64) } });

test("取消暂存回执未知仅回查原意图，已受理时不因暂存基线变化发起第二笔写入", async () => {
  const expected = stagedFixture();
  call.mockRejectedValueOnce(new Error("连接中断"));
  readOperation.mockResolvedValueOnce(receipt("accepted"));
  await mount("git/staged");
  await clickButton(button("全部取消暂存"));
  expect(call).toHaveBeenCalledExactlyOnceWith(
    "git.unstage.approved",
    { paths: ["alpha.md"], expected },
    { write: true, intentKey: originalIntent },
  );
  expect(readOperation).toHaveBeenCalledExactlyOnceWith(originalLookup, expect.any(AbortSignal));
  expect(receiptNotice()).toContain("已受理");
  expect(refetchGitStatus).not.toHaveBeenCalled();
  stagedFixture("4".repeat(64));
  await mount("git/staged");
  expect(button("全部取消暂存").disabled).toBe(true);
  await clickButton(button("全部取消暂存"));
  await clickButton(button("工作区"));
  expect(button("全部暂存").disabled).toBe(true);
  await clickButton(button("全部暂存"));
  expect(call).toHaveBeenCalledTimes(1);
  readOperation.mockResolvedValueOnce(completeReceipt());
  await click("git-unstage-recheck");
  expect(readOperation).toHaveBeenLastCalledWith(originalLookup, expect.any(AbortSignal));
  expect(receiptNotice()).toContain("已取消暂存 1 个文件");
  expect(refetchGitStatus).toHaveBeenCalledOnce();
  expect(call).toHaveBeenCalledTimes(1);
});

test("确定成功后的 Git 状态刷新失败不变成写失败，仅可重新读取状态", async () => {
  stagedFixture();
  call.mockResolvedValueOnce({ ok: true, index: "3".repeat(64) });
  refetchGitStatus.mockRejectedValueOnce(new Error("状态暂不可读"));
  await mount("git/staged");
  await clickButton(button("全部取消暂存"));
  expect(receiptNotice()).toContain("已取消暂存 1 个文件");
  expect(receiptNotice()).toContain("刷新状态失败");
  expect(button("全部取消暂存").disabled).toBe(true);
  expect(readOperation).not.toHaveBeenCalled();
  await click("git-unstage-refresh");
  expect(refetchGitStatus).toHaveBeenCalledTimes(2);
  expect(receiptNotice()).not.toContain("刷新状态失败");
  expect(button("全部取消暂存").disabled).toBe(false);
  expect(call).toHaveBeenCalledTimes(1);
});

test("离开后旧回查即使迟到成功也不会结算，新页面只读原意图", async () => {
  stagedFixture();
  call.mockRejectedValueOnce(new Error("连接中断"));
  let finish!: (value: unknown) => void;
  readOperation.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  await mount("git/staged");
  await clickButton(button("全部取消暂存"));
  expect(readOperation).toHaveBeenCalledOnce();
  const signal = readOperation.mock.calls[0]?.[1];
  expect(signal?.aborted).toBe(false);
  await click("versioning-nav-history");
  expect(signal?.aborted).toBe(true);
  await act(async () => finish(completeReceipt()));
  expect(receiptNotice()).toBeUndefined();
  await render(null);
  expect(refetchGitStatus).not.toHaveBeenCalled();
  await mount("git/staged");
  expect(button("全部取消暂存").disabled).toBe(true);
  expect(receiptNotice()).toContain("回执");
  readOperation.mockRejectedValueOnce(new CapabilityError("NOT_FOUND", "没有可读回执"));
  await click("git-unstage-recheck");
  expect(receiptNotice()).not.toContain("未受理");
  expect(button("全部取消暂存").disabled).toBe(true);
  readOperation.mockResolvedValueOnce(
    receipt("failed", {
      ok: false,
      error: { code: "INVALID_INPUT", message: "未受理", details: { outcome: "not-accepted" } },
    }),
  );
  await click("git-unstage-recheck");
  expect(readOperation.mock.calls.map(([lookup]) => lookup)).toEqual([originalLookup, originalLookup, originalLookup]);
  expect(receiptNotice()).toContain("未受理");
  expect(refetchGitStatus).toHaveBeenCalledOnce();
  expect(button("全部取消暂存").disabled).toBe(false);
  expect(call).toHaveBeenCalledTimes(1);
});

test("切换 Engine 后，旧回执既不能显示也不会在新资料库发起查询", async () => {
  stagedFixture();
  call.mockRejectedValueOnce(new Error("连接中断"));
  let finish!: (value: unknown) => void;
  readOperation.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  await mount("git/staged");
  await clickButton(button("全部取消暂存"));
  const signal = readOperation.mock.calls[0]?.[1];
  connection.engine = newEngine("other", 2);
  await mount("git/staged");
  expect(signal?.aborted).toBe(true);
  await act(async () => finish(completeReceipt()));
  expect(receiptNotice()).toBeUndefined();
  expect(refetchGitStatus).not.toHaveBeenCalled();
  expect(readOperation).toHaveBeenCalledOnce();
  expect(call).toHaveBeenCalledTimes(1);
});

function stagedReadback(remaining: boolean) {
  const expected = stagedFixture("3".repeat(64));
  data.set("git.status", {
    isRepo: true,
    branch: "main",
    workbenchRepository: expected,
    files: remaining
      ? [{ path: "alpha.md", index: "M", worktree: "M" }]
      : [{ path: "alpha.md", index: " ", worktree: "M" }],
  });
}
const mountFullStaged = () =>
  act(async () =>
    root.render(
      <MotionProvider preference="full">
        <VersioningModule section="git/staged" onSection={() => {}} />
      </MotionProvider>,
    ),
  );
const exitingStagedRows = () => [
  ...container.querySelectorAll<HTMLElement>('ul[aria-label="暂存区文件"] li[data-collapsing]'),
];
test.each(["direct", "recovered"] as const)("取消暂存 %s 只在原回执与真实刷新一致后退出暂存行", async (mode) => {
  const animations = installFakeAnimate();
  const exits = () =>
    animations.filter(
      ({ target, frames }) =>
        target.matches('ul[aria-label="暂存区文件"] li') && frames.some((frame) => frame.scale === "1 0"),
    );
  try {
    stagedFixture();
    if (mode === "direct") call.mockResolvedValueOnce({ ok: true, index: "3".repeat(64) });
    else {
      call.mockRejectedValueOnce(new Error("连接中断"));
      readOperation.mockResolvedValueOnce(receipt("accepted"));
    }
    refetchGitStatus.mockRejectedValueOnce(new Error("状态暂不可读"));
    await mountFullStaged();
    await clickButton(button("全部取消暂存"));
    expect(exits()).toHaveLength(0);
    expect(exitingStagedRows()).toHaveLength(0);
    if (mode === "recovered") {
      expect(receiptNotice()).toContain("已受理");
      stagedReadback(false);
      await mountFullStaged();
      expect(exits()).toHaveLength(0);
      readOperation.mockResolvedValueOnce(completeReceipt());
      await click("git-unstage-recheck");
      expect(readOperation).toHaveBeenCalledTimes(2);
    }
    expect(receiptNotice()).toContain("刷新状态失败");
    expect(exits()).toHaveLength(0);
    const refresh = deferred<void>();
    refetchGitStatus.mockImplementationOnce(async () => {
      stagedReadback(false);
      await refresh.promise;
    });
    await click("git-unstage-refresh");
    await mountFullStaged();
    expect(exits()).toHaveLength(0);
    expect(exitingStagedRows()).toHaveLength(0);
    await act(async () => refresh.resolve());
    expect(exitingStagedRows()).toHaveLength(1);
    expect(exitingStagedRows()[0]?.textContent).toContain("alpha.md");
    expect(exits()).toHaveLength(1);
    expect(exits()[0]?.target).toBe(exitingStagedRows()[0]);
    expect(call).toHaveBeenCalledTimes(1);
    await act(async () => exits()[0]!.finish());
    expect(exitingStagedRows()).toHaveLength(0);
    expect(container.querySelectorAll('[data-testid="git-staged"]')).toHaveLength(0);
  } finally {
    await render(null);
    removeFakeAnimate();
  }
});

test("刷新仍有原暂存行或离开后迟到回执，均不产生旧行幽灵", async () => {
  const animations = installFakeAnimate();
  const exits = () =>
    animations.filter(
      ({ target, frames }) =>
        target.matches('ul[aria-label="暂存区文件"] li') && frames.some((frame) => frame.scale === "1 0"),
    );
  try {
    stagedFixture();
    call.mockResolvedValueOnce({ ok: true, index: "3".repeat(64) });
    refetchGitStatus.mockImplementationOnce(async () => stagedReadback(true));
    await mountFullStaged();
    await clickButton(button("全部取消暂存"));
    expect(container.querySelectorAll('[data-testid="git-staged"]')).toHaveLength(1);
    expect(exits()).toHaveLength(0);
    const finish = deferred<unknown>();
    call.mockReturnValueOnce(finish.promise);
    await clickButton(button("全部取消暂存"));
    await click("versioning-nav-history");
    stagedReadback(false);
    await act(async () => finish.resolve({ ok: true, index: "3".repeat(64) }));
    expect(exits()).toHaveLength(0);
    await click("versioning-nav-git");
    expect(container.querySelectorAll('[data-testid="git-staged"]')).toHaveLength(0);
    expect(exitingStagedRows()).toHaveLength(0);
    expect(exits()).toHaveLength(0);
    expect(call).toHaveBeenCalledTimes(2);
  } finally {
    await render(null);
    removeFakeAnimate();
  }
});

function syncReview(mode: "sync" | "push" | "pull" = "pull") {
  return {
    comparison: { revision: "r1", branch: "main", local: null, remote: null, base: null },
    push: [],
    pull: [],
    skipped: [],
    ahead: 0,
    behind: 0,
    confirmation: {
      mode,
      id: "approval",
      remote: "fixture",
      localBranch: "topic",
      branch: "main",
      willCommitWorktree: mode !== "pull",
      integration: "none",
      outgoing: { commits: [], paths: [] },
    },
  };
}

test.each(["sync", "pull"] as const)("B04 %s 分叉明确预告合并提交，仅发送时列出已有历史", async (mode) => {
  data.set("sync.get", { remote: "fixture", branch: "main", revision: "r1" });
  await mount("sync");
  const review = syncReview(mode);
  call.mockResolvedValueOnce({
    ...review,
    ahead: 1,
    behind: 1,
    confirmation: {
      ...review.confirmation,
      willCommitWorktree: false,
      integration: "merge",
      outgoing: mode === "sync" ? { commits: ["1".repeat(40)], paths: ["Notes/历史.md"] } : { commits: [], paths: [] },
    },
  });
  await click(mode === "sync" ? "sync-run" : "sync-pull");
  const prompt = container.querySelector('[data-testid="sync-confirmation"]')!;
  expect(prompt.textContent).toContain("合并提交");
  expect(prompt.textContent).not.toContain("不在本地提交");
  if (mode === "pull") expect(prompt.textContent).not.toContain("Notes/历史.md");
  else {
    expect(prompt.textContent).toContain("Notes/历史.md");
    expect(prompt.textContent).toContain("1".repeat(12));
    expect(container.querySelector('[data-testid="sync-preview-result"]')?.textContent).not.toContain("待推送 · 0");
  }
  await click("sync-cancel");
});

test.each(["refetch", "denied"] as const)("同步预览后的状态回读在 %s 时区分短暂核对与权限失效", async (reason) => {
  data.set("sync.get", { remote: "fixture", branch: "main", revision: "r1" });
  await mount("sync");
  const pending = deferred<void>();
  invalidateQueries.mockReturnValueOnce(pending.promise);
  call.mockResolvedValueOnce(syncReview("sync"));
  await click("sync-run");
  fetchingReads.add("sync.status");
  await mount("sync");
  if (reason === "denied") {
    failedReads.add("sync.status");
    await mount("sync");
    failedReads.clear();
  }
  fetchingReads.clear();
  await mount("sync");
  await act(async () => pending.resolve());
  const confirm = container.querySelector<HTMLButtonElement>('[data-testid="sync-confirm"]');
  expect(call).toHaveBeenCalledExactlyOnceWith("sync.preview", { mode: "sync" }, { write: true });
  if (reason === "denied") expect(confirm).toBeNull();
  else expect(confirm?.disabled).toBe(false);
});

test("同步与按范围推送取消或离开后不沿用上次确认", async () => {
  data.set("sync.get", { remote: "fixture", branch: "main", revision: "r1" });
  await mount("sync");
  call.mockResolvedValueOnce(syncReview("sync"));
  await click("sync-run");
  expect(call).toHaveBeenCalledExactlyOnceWith("sync.preview", { mode: "sync" }, { write: true });
  expect(container.querySelector('[data-testid="sync-confirmation"]')?.textContent).toContain("提交到本地");
  await click("sync-cancel");
  expect(container.querySelector('[data-testid="sync-confirm"]')).toBeNull();
  call.mockResolvedValueOnce(syncReview("push"));
  await click("sync-push");
  expect(call).toHaveBeenLastCalledWith("sync.preview", { mode: "push" }, { write: true });
  await render(null);
  await mount("sync");
  expect(container.querySelector('[data-testid="sync-confirm"]')).toBeNull();
  expect(call).toHaveBeenCalledTimes(2);
});

test("同步状态未确认或旧缓存回读失败时禁止发送，恢复后只执行新点击", async () => {
  data.set("sync.get", { remote: "fixture", branch: "main", revision: "r1" });
  const action = (id: string) => container.querySelector<HTMLButtonElement>('[data-testid="sync-' + id + '"]')!;
  const idle = data.get("sync.status");
  data.delete("sync.status");
  await mount("sync");
  for (const stage of ["pending", "fetching", "error"]) {
    if (stage !== "pending") data.set("sync.status", idle);
    if (stage === "fetching") fetchingReads.add("sync.status");
    if (stage === "error") {
      fetchingReads.clear();
      failedReads.add("sync.status");
    }
    await mount("sync");
    for (const id of ["run", "push", "push-head", "pull"]) {
      expect(action(id).disabled, stage + " " + id).toBe(true);
      await clickButton(action(id));
    }
    expect(call).not.toHaveBeenCalled();
  }
  const alert = container.querySelector('[role="alert"]')!;
  expect(alert.textContent).toContain("同步状态");
  await clickButton(button("重试读取", alert));
  failedReads.clear();
  await mount("sync");
  expect(call).not.toHaveBeenCalled();
  expect(action("pull").disabled).toBe(false);
  call.mockResolvedValueOnce(syncReview());
  await clickButton(action("pull"));
  expect(call).toHaveBeenCalledExactlyOnceWith("sync.preview", { mode: "pull" }, { write: true });
  call.mockResolvedValueOnce({ pulled: true, pushed: false, committed: false });
  await click("sync-confirm");
  expect(call).toHaveBeenLastCalledWith("sync.run", { mode: "pull", confirmationId: "approval" }, { write: true });
});

test("同步设置读状态失败时保留分支草稿且不沿用旧的写权限", async () => {
  data.set("sync.get", {
    remote: "fixture",
    branch: "main",
    exclude: [],
    mode: "off",
    pullIntervalSec: 300,
    pushIntervalSec: 600,
    revision: "r1",
  });
  const redraw = () => render(<SyncSettingsPage />);
  await redraw();
  const branch = container.querySelector<HTMLInputElement>('[data-testid="sync-branch"]')!;
  await fill(branch, "draft");
  const save = () => container.querySelector<HTMLButtonElement>('[data-testid="sync-save"]')!;
  expect(save().disabled).toBe(false);
  failedReads.add("sync.status");
  await redraw();
  expect(save().disabled).toBe(true);
  await clickButton(save());
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("同步状态");
  failedReads.clear();
  await redraw();
  expect(container.querySelector('[data-testid="sync-branch"]')).toBe(branch);
  expect(branch.value).toBe("draft");
  expect(save().disabled).toBe(false);
  expect(call).not.toHaveBeenCalled();
});

test("读取认证修订期间同步权限失效，即使恢复也不自动提交旧认证", async () => {
  const config = {
    remote: "",
    branch: "main",
    exclude: [],
    mode: "off",
    pullIntervalSec: 300,
    pushIntervalSec: 600,
    revision: "r1",
  };
  const remote = "https://git.example/team/project.git";
  const revision = deferred<{ revision: null; state: string }>();
  data.set("sync.get", config);
  call.mockImplementation(async (name) => {
    if (name === "sync.update") {
      const saved = { ...config, remote, revision: "r2" };
      data.set("sync.get", saved);
      return saved;
    }
    if (name === "sync.auth.get") return revision.promise;
    return { state: "configured" };
  });
  await render(<SyncSettingsPage />);
  await fill(container.querySelector<HTMLInputElement>('[data-testid="sync-remote"]')!, remote);
  const fields = container.querySelector('[data-testid="sync-auth-with-remote"]')!;
  expect(fields.textContent).toContain("保存在当前资料库中");
  expect(container.textContent).toContain("普通 Git 同步可携带邮箱、模型、DeepSeek 工具和 SSH 凭据");
  expect(container.textContent).toContain("不含 MCP 来源凭据、Git 远端认证或本机执行许可");
  await fill(fields.querySelector<HTMLInputElement>('input:not([type="password"])')!, "fixture");
  await fill(fields.querySelector<HTMLInputElement>('input[type="password"]')!, "synthetic");
  await click("sync-save");
  expect(call.mock.calls.map(([name]) => name)).toEqual(["sync.update", "sync.auth.get"]);
  failedReads.add("sync.status");
  await render(<SyncSettingsPage />);
  failedReads.clear();
  await render(<SyncSettingsPage />);
  await act(async () => revision.resolve({ revision: null, state: "unconfigured" }));
  expect(call.mock.calls.map(([name]) => name)).toEqual(["sync.update", "sync.auth.get"]);
  expect(container.querySelector('[data-testid="sync-message"]')?.textContent).toContain("请重新保存该远端的认证");
});

test("一次保存远端及认证，认证失败后只重试原远端的认证", async () => {
  const config = {
    remote: "",
    branch: "main",
    exclude: [],
    mode: "off",
    pullIntervalSec: 300,
    pushIntervalSec: 600,
    revision: "previous",
  };
  const remote = "https://git.example/team/project.git";
  const savedConfig = { ...config, remote, revision: "saved" };
  data.set("sync.get", config);
  call.mockImplementation(async (capability) => {
    if (capability === "sync.update") {
      data.set("sync.get", savedConfig);
      return savedConfig;
    }
    if (capability === "sync.auth.get") return { revision: null, state: "unconfigured" };
    if (call.mock.calls.filter(([name]) => name === "sync.auth.configure").length === 1)
      throw new Error("test failure");
    return { revision: "auth-saved", state: "configured" };
  });
  await render(<SyncSettingsPage />);
  await fill(container.querySelector<HTMLInputElement>('[data-testid="sync-remote"]')!, remote);
  const credentials = container.querySelector('[data-testid="sync-auth-with-remote"]')!;
  await fill(credentials.querySelector<HTMLInputElement>('input:not([type="password"])')!, "fixture");
  await fill(credentials.querySelector<HTMLInputElement>('input[type="password"]')!, "test-token");
  await click("sync-save");
  expect(container.querySelector('[data-testid="sync-message"]')?.textContent).toBe(
    "远端地址已保存。请重新保存该远端的认证。",
  );
  await click("sync-save");
  expect(call.mock.calls.map(([name]) => name)).toEqual([
    "sync.update",
    "sync.auth.get",
    "sync.auth.configure",
    "sync.auth.get",
    "sync.auth.configure",
  ]);
  expect(call).toHaveBeenLastCalledWith(
    "sync.auth.configure",
    { remote, expectedRevision: null, credential: { action: "replace", username: "fixture", token: "test-token" } },
    { write: true },
  );
  expect(container.querySelector('[data-testid="sync-message"]')?.textContent).toBe("已保存，认证已保存");
});

test("版本历史与 Git、同步切换即时落位，历史草稿和冲突手工编辑保持同一节点", async () => {
  data.set("sync.get", { remote: "fixture" });
  data.set("sync.status", { name: "conflict", detail: "draft.md" });
  data.set("conflicts.list", { conflict: { id: "conflict", files: [unit] } });
  data.set("conflicts.read", {
    path: "draft.md",
    kind: "blocks",
    segments: [{ kind: "conflict", index: 0, base: "基线", ours: "本地", theirs: "远端" }],
  });
  await mount();
  const historyDraft = container.querySelector<HTMLInputElement>('[aria-label="版本名称"]')!;
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(historyDraft, "待保存检查点");
    historyDraft.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click("versioning-nav-sync");
  await click("sync-resolve");
  await click("block-pick-custom");
  const conflictDraft = container.querySelector<HTMLTextAreaElement>('[data-testid="block-custom-text"]')!;
  expect(document.activeElement).toBe(conflictDraft);
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(conflictDraft, "手工合并");
    conflictDraft.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click("versioning-nav-git");
  expect(container.querySelector('[data-pane="git"][data-layer="active"]')).not.toBeNull();
  expect(conflictDraft.closest("[data-pane]")?.hasAttribute("hidden")).toBe(true);
  expect(container.querySelector("[data-transition]")).toBeNull();
  await click("versioning-nav-history");
  expect(container.querySelector('[aria-label="版本名称"]')).toBe(historyDraft);
  expect(historyDraft.value).toBe("待保存检查点");
  await click("versioning-nav-sync");
  await click("sync-resolve");
  expect(container.querySelector('[data-testid="block-custom-text"]')).toBe(conflictDraft);
  expect(conflictDraft.value).toBe("手工合并");
  expect(container.querySelector('[data-testid="conflict-progress"]')?.textContent).toBe("已选 1 / 1");
  expect(call).not.toHaveBeenCalled();
});

test("同步对比按方向显示领先数和待同步文件，为受保护文件展示状态", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const protectedPath = ".agents/skills/local/SKILL.md";
  data.set("sync.get", { remote: "fixture", branch: "main" });
  data.set(`sync.preview.file:${protectedPath}`, {
    kind: "file",
    before: { kind: "restricted" },
    after: { kind: "restricted" },
  });
  call.mockResolvedValueOnce({
    comparison: { revision: "fixture", branch: "main", local: null, remote: null, base: null },
    push: [protectedPath],
    pull: ["incoming.md"],
    skipped: [],
    ahead: 2,
    behind: 1,
  });
  await mount();
  await click("versioning-nav-sync");
  await click("sync-preview");

  const preview = container.querySelector('[data-testid="sync-preview-result"]')!;
  expect(preview.textContent).toContain("本地领先 2 · 远端领先 1");
  expect(button("待推送 · 1", preview).getAttribute("aria-selected")).toBe("true");
  expect(button("待拉取 · 1", preview).getAttribute("aria-selected")).toBe("false");
  const comparison = preview.querySelector(`[aria-label="差异 ${protectedPath}"]`)!;
  expect([...comparison.querySelectorAll('[role="status"]')].map((status) => status.textContent)).toEqual([
    "本地 HEAD · 受保护文件，无法预览内容",
    "待同步文件 · 受保护文件，无法预览内容",
  ]);
  expect(preview.querySelector('[role="alert"]')).toBeNull();
});

test("远端离线且未配置认证时显示服务状态，打开设置不会启动同步", async () => {
  data.set("sync.get", { remote: "https://fixture.invalid/project.git", branch: "main" });
  data.set("sync.status", { name: "offline", detail: "" });
  data.set("sync.auth.get", { state: "unconfigured", revision: null });
  const onNavigate = vi.fn();
  await render(<VersioningModule section="" onSection={() => {}} onNavigate={onNavigate} />);
  await click("versioning-nav-sync");
  const page = container.querySelector('[data-testid="sync-page"]')!;
  expect(page.textContent).toContain("尚未配置认证");
  expect(page.textContent).toContain("持有同步历史的人也能使用其中仍有效的凭据");
  expect(page.textContent).toContain("无法连接远端");
  expect(page.textContent).toContain("origin/main");
  await clickButton(button("同步设置", page));
  expect(onNavigate).toHaveBeenCalledExactlyOnceWith("settings", "versioning");
  expect(call).not.toHaveBeenCalled();
});

test("未配置同步时聚焦设置入口，配置后只有当前操作显示加载", async () => {
  data.set("sync.get", { remote: "" });
  await mount();
  await click("versioning-nav-sync");
  expect(document.activeElement?.getAttribute("data-testid")).toBe("sync-open-settings");
  expect(container.querySelector('[data-testid="sync-run"]')).toBeNull();
  expect(call).not.toHaveBeenCalled();

  data.set("sync.get", { remote: "fixture" });
  await mount();
  let finish!: (result: unknown) => void;
  call.mockResolvedValueOnce(syncReview());
  await click("sync-pull");
  expect(call).toHaveBeenCalledExactlyOnceWith("sync.preview", { mode: "pull" }, { write: true });
  call.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  await click("sync-confirm");
  const action = (id: string) => container.querySelector<HTMLButtonElement>(`[data-testid="sync-${id}"]`)!;
  expect(action("pull").getAttribute("aria-busy")).toBe("true");
  expect(action("push").getAttribute("aria-busy")).toBeNull();
  expect(action("push").disabled).toBe(true);
  expect(call).toHaveBeenLastCalledWith("sync.run", { mode: "pull", confirmationId: "approval" }, { write: true });
  await act(async () => finish({ pulled: true, pushed: false, committed: false }));
  expect(action("pull").getAttribute("aria-busy")).toBeNull();
});

test("离开版本管理后恢复同步子页、原预览与非首个文件，另一 Vault 不使用该预览", async () => {
  data.set("sync.get", { remote: "fixture", branch: "main", revision: "config" });
  const path = "selected.md";
  data.set(`sync.preview.file:${path}`, {
    kind: "file",
    before: { kind: "absent" },
    after: { kind: "text", text: "远端选中版本" },
  });
  call.mockResolvedValueOnce({
    comparison: { revision: "config", branch: "main", local: null, remote: null, base: null },
    push: ["draft.md"],
    pull: ["first.md", path],
    skipped: [],
    ahead: 1,
    behind: 2,
  });
  await mount();
  await click("versioning-nav-sync");
  await click("sync-preview");
  const preview = () => container.querySelector('[data-testid="sync-preview-result"]')!;
  await clickButton(button("待拉取 · 2", preview()));
  await clickButton(button("切换为路径列表", preview()));
  await clickButton(preview().querySelector<HTMLButtonElement>(`button[title="${path}"]`)!);
  expect(preview().querySelector(`[aria-label="差异 ${path}"]`)?.textContent).toContain("远端选中版本");

  await render(null);
  await mount();
  expect(container.querySelector('[data-testid="versioning-nav-sync"]')?.getAttribute("aria-pressed")).toBe("true");
  expect(button("待拉取 · 2", preview()).getAttribute("aria-selected")).toBe("true");
  expect(preview().querySelector(`[aria-label="差异 ${path}"]`)?.textContent).toContain("远端选中版本");
  expect(call).toHaveBeenCalledTimes(1);

  connection.engine = { ...connection.engine, vaultId: "another-vault", connectionGeneration: 2 };
  await mount();
  expect(container.querySelector('[data-testid="versioning-nav-history"]')?.getAttribute("aria-pressed")).toBe("true");
  await click("versioning-nav-sync");
  expect(preview()).toBeNull();
});

test("重开仍在预览中的同步页时共用原请求，旧配置的响应无法替换新配置的预览", async () => {
  const configure = (revision: string) => data.set("sync.get", { remote: "fixture", branch: "main", revision });
  const response = (revision: string, draft: string) => ({
    comparison: { revision, branch: "main", local: null, remote: null, base: null },
    push: [draft],
    pull: [],
    skipped: [],
    ahead: 1,
    behind: 0,
  });
  let finishOld!: (result: unknown) => void;
  call.mockReturnValueOnce(new Promise<unknown>((resolve) => (finishOld = resolve)));
  const preview = () => container.querySelector('[data-testid="sync-preview-result"]');
  const previewButton = () => container.querySelector<HTMLButtonElement>('[data-testid="sync-preview"]')!;
  configure("before");
  await mount();
  await click("versioning-nav-sync");
  await click("sync-preview");
  await render(null);
  await mount();
  expect(previewButton().disabled).toBe(true);
  await click("sync-preview");
  expect(call).toHaveBeenCalledTimes(1);

  configure("after");
  await mount();
  expect(previewButton().disabled).toBe(false);
  expect(preview()).toBeNull();
  call.mockResolvedValueOnce(response("after", "new.md"));
  await click("sync-preview");
  expect(preview()?.querySelector('[role="status"]')).not.toBeNull();
  await clickButton(button("切换为路径列表", preview()!));
  expect(preview()?.querySelector('button[title="new.md"][aria-pressed="true"]')).not.toBeNull();
  await act(async () => finishOld(response("before", "old.md")));
  expect(preview()?.querySelector('button[title="new.md"][aria-pressed="true"]')).not.toBeNull();
  expect(preview()?.querySelector('button[title="old.md"]')).toBeNull();
  expect(call).toHaveBeenCalledTimes(2);
});

test("冲突选择删除文件时应用前先确认，取消保留选择且不提交", async () => {
  data.set("sync.get", { remote: "fixture" });
  data.set("sync.status", { name: "conflict", detail: "draft.md" });
  data.set("conflicts.list", { conflict: { id: "conflict", files: [{ ...unit, kind: "whole", blocks: 0 }] } });
  data.set("conflicts.read", {
    path: "draft.md",
    kind: "whole",
    ours: { exists: true, preview: "本地" },
    theirs: { exists: false },
  });
  await mount();
  await click("versioning-nav-sync");
  await click("sync-resolve");
  await click("whole-pick-theirs");
  await click("conflict-apply");
  const dialog = container.querySelector<HTMLDialogElement>("dialog[open]")!;
  expect(dialog.textContent).toContain("draft.md");
  await act(() => {
    dialog.dispatchEvent(new Event("cancel", { bubbles: true, cancelable: true }));
  });
  expect(container.querySelector("dialog[open]")).toBeNull();
  expect(container.querySelector('[data-testid="whole-pick-theirs"]')?.getAttribute("aria-checked")).toBe("true");
  expect(call).not.toHaveBeenCalled();
});

test("当前冲突文件批选仅尚未决定的文字块，保留自定义和其它文件，应用前不写", async () => {
  const path = "draft.md";
  data.set("conflicts.list", {
    conflict: {
      id: "batch-session",
      files: [
        { path, kind: "blocks", blocks: 3 },
        { path: "photo.bin", kind: "whole", blocks: 0 },
      ],
    },
  });
  data.set("conflicts.read:draft.md", {
    path,
    kind: "blocks",
    segments: [0, 1, 2].map((index) => ({
      kind: "conflict",
      index,
      base: "基线\n",
      ours: "本地 " + index + "\n",
      theirs: "远端 " + index + "\n",
    })),
  });
  data.set("conflicts.read:photo.bin", {
    path: "photo.bin",
    kind: "whole",
    reason: "二进制",
    ours: { exists: true, binary: true, size: 20 },
    theirs: { exists: true, binary: true, size: 30 },
  });
  await render(<ConflictView onBack={() => {}} />);
  const block = (index: number) => container.querySelectorAll<HTMLElement>('[data-testid="conflict-block"]')[index]!;
  const pick = (index: number, choice: string) =>
    block(index).querySelector<HTMLButtonElement>(`[data-testid="block-pick-${choice}"]`)!;
  await clickButton(pick(0, "custom"));
  await fill(block(0).querySelector("textarea")!, "手工确定\n");
  await click("conflict-batch-theirs");
  expect(pick(0, "custom").getAttribute("aria-checked")).toBe("true");
  expect(block(0).querySelector("textarea")?.value).toBe("手工确定\n");
  expect(pick(1, "theirs").getAttribute("aria-checked")).toBe("true");
  expect(pick(2, "theirs").getAttribute("aria-checked")).toBe("true");
  expect(container.querySelector<HTMLButtonElement>('[data-testid="conflict-batch-ours"]')?.disabled).toBe(true);
  expect(container.querySelector('[data-testid="conflict-progress"]')?.textContent).toContain("3");
  expect(call).not.toHaveBeenCalled();
  await clickButton(button("photo.bin"));
  expect(container.querySelector('[data-testid="conflict-batch-theirs"]')).toBeNull();
  expect(container.querySelector('[data-testid="whole-pick-ours"]')?.getAttribute("aria-checked")).toBe("false");
  await click("whole-pick-ours");
  await clickButton(button(path));
  expect(block(0).querySelector("textarea")?.value).toBe("手工确定\n");
  expect(pick(1, "theirs").getAttribute("aria-checked")).toBe("true");
  expect(call).not.toHaveBeenCalled();
  call.mockResolvedValueOnce({ commit: "fixture-commit", pushed: false });
  await click("conflict-apply");
  expect(call).toHaveBeenCalledExactlyOnceWith(
    "conflicts.resolve",
    {
      sessionId: "batch-session",
      resolutions: [
        { path, blocks: [{ custom: "手工确定\n" }, "theirs", "theirs"] },
        { path: "photo.bin", whole: "ours" },
      ],
    },
    { write: true },
  );
});

test("冲突块细读按展开单次计算，块内行号和词差清楚，不增加导出动作或改变选择", async () => {
  data.set("conflicts.list", {
    conflict: { id: "review-session", files: [{ path: "draft.md", kind: "blocks", blocks: 2 }] },
  });
  data.set("conflicts.read", {
    path: "draft.md",
    kind: "blocks",
    segments: [
      { kind: "conflict", index: 0, base: "color\n", ours: "color red\n", theirs: "color blue\n" },
      { kind: "conflict", index: 1, base: "shape\n", ours: "shape round\n", theirs: "shape square\n" },
    ],
  });
  await render(<ConflictView onBack={() => {}} />);
  const panels = () => container.querySelectorAll<HTMLElement>('[data-testid="conflict-word-diff"]');
  expect(panels()).toHaveLength(2);
  expect(container.querySelector(".hu-review-diff")).toBeNull();
  expect(observedReviewLines).not.toHaveBeenCalled();
  await clickButton(panels()[0]!.querySelector("button")!);
  const first = panels()[0]!;
  expect(first.textContent).toContain("块内行号");
  expect(first.querySelector('[aria-label="旧版本第 1 行"]')).not.toBeNull();
  expect(first.querySelector('[aria-label="新版本第 1 行"]')).not.toBeNull();
  expect(first.querySelector(".hu-review-word-removed")?.textContent).toBe("red");
  expect(first.querySelector(".hu-review-word-added")?.textContent).toBe("blue");
  expect(observedReviewLines).toHaveBeenCalledTimes(1);
  expect(first.textContent).not.toMatch(/复制补丁|导出补丁|下载旧版本|下载新版本/);
  expect(container.querySelector('[data-testid="block-pick-ours"]')?.getAttribute("aria-checked")).toBe("false");
  await clickButton(panels()[1]!.querySelector("button")!);
  expect(first.querySelector(".hu-review-diff")).toBeNull();
  expect(panels()[1]!.querySelector(".hu-review-word-added")?.textContent).toBe("square");
  expect(observedReviewLines).toHaveBeenCalledTimes(2);
  expect(call).not.toHaveBeenCalled();
});

test("冲突批选择认当前资料库、会话、文件和普通可写状态，切换清除旧草稿", async () => {
  const list = (id: string) =>
    data.set("conflicts.list", { conflict: { id, files: [{ path: "draft.md", kind: "blocks", blocks: 1 }] } });
  const read = (path: string) =>
    data.set("conflicts.read", {
      path,
      kind: "blocks",
      segments: [{ kind: "conflict", index: 0, base: "基线", ours: "本地", theirs: "远端" }],
    });
  const rerender = () => render(<ConflictView onBack={() => {}} />);
  const batch = () => container.querySelector<HTMLButtonElement>('[data-testid="conflict-batch-ours"]');
  list("session-a");
  read("draft.md");
  await rerender();
  expect(batch()?.disabled).toBe(false);
  await click("conflict-batch-ours");
  expect(batch()?.disabled).toBe(true);
  list("session-b");
  await rerender();
  expect(batch()?.disabled).toBe(false);
  expect(container.querySelector('[data-testid="block-pick-ours"]')?.getAttribute("aria-checked")).toBe("false");
  await click("conflict-batch-ours");
  connection.engine = newEngine("other-vault", 2);
  await rerender();
  expect(batch()?.disabled).toBe(false);
  data.set("vault.info", { readOnly: true });
  await rerender();
  expect(batch()?.disabled).not.toBe(false);
  data.set("vault.info", { readOnly: false });
  read("other.md");
  await rerender();
  expect(batch()?.disabled).not.toBe(false);
  read("draft.md");
  failedReads.add("conflicts.read");
  await rerender();
  expect(batch()?.disabled).not.toBe(false);
  expect(call).not.toHaveBeenCalled();
});

test("冲突细读超出共享预算时保留原逐块选择，不新提供原文下载动作", async () => {
  data.set("conflicts.list", { conflict: { id: "large", files: [unit] } });
  data.set("conflicts.read", {
    path: "draft.md",
    kind: "blocks",
    segments: [{ kind: "conflict", index: 0, base: "", ours: "甲".repeat(400_001), theirs: "乙".repeat(400_001) }],
  });
  await render(<ConflictView onBack={() => {}} />);
  const panel = container.querySelector<HTMLElement>('[data-testid="conflict-word-diff"]')!;
  await clickButton(panel.querySelector("button")!);
  expect(panel.querySelector('[role="alert"]')).not.toBeNull();
  expect(panel.textContent).not.toMatch(/复制补丁|导出补丁|下载旧版本|下载新版本/);
  expect(container.querySelector<HTMLButtonElement>('[data-testid="block-pick-ours"]')?.disabled).toBe(false);
  expect(call).not.toHaveBeenCalled();
});

test("共享原预算以内的440,000 UTF-16 code units正常只读细读，无新增导出或写入", async () => {
  const ours = "甲".repeat(220_000),
    theirs = "乙".repeat(220_000);
  expect(ours.length + theirs.length).toBe(440_000);
  data.set("conflicts.list", { conflict: { id: "within-budget", files: [unit] } });
  data.set("conflicts.read", {
    path: "draft.md",
    kind: "blocks",
    segments: [{ kind: "conflict", index: 0, base: "", ours, theirs }],
  });
  await render(<ConflictView onBack={() => {}} />);
  const panel = container.querySelector<HTMLElement>('[data-testid="conflict-word-diff"]')!;
  await clickButton(panel.querySelector("button")!);
  expect(panel.querySelector('[role="alert"]')).toBeNull();
  expect(panel.querySelector("[data-review-row]")).not.toBeNull();
  expect(panel.textContent).toContain("甲".repeat(20));
  expect(panel.textContent).toContain("乙".repeat(20));
  expect(panel.textContent).not.toMatch(/复制补丁|导出补丁|下载旧版本|下载新版本/);
  expect(container.querySelector<HTMLButtonElement>('[data-testid="block-pick-ours"]')?.disabled).toBe(false);
  expect(call).not.toHaveBeenCalled();
});

test.each(["查询刷新", "远端切换", "写入冲突"])(
  "Git 清除认证因%s失效，只有重新确认才可提交最新修订",
  async (change) => {
    let remote = "https://git.example/first";
    data.set("sync.auth.get", { state: "configured", revision: "rev-1" });
    const rerender = () => render(<GitAuthPanel remote={remote} readOnly={false} />);
    await rerender();
    await clickButton(button("清除认证"));
    const confirm = () => button("清除认证", dialog());
    expect(dialog().textContent).toContain(`将删除当前资料库中为 ${remote} 保存的 Git 凭据`);
    expect(dialog().textContent).toContain("已有备份仍保留这些凭据");
    if (change === "写入冲突") {
      call.mockRejectedValueOnce(new CapabilityError("VERSION_CONFLICT", "凭据已更新"));
      await clickButton(confirm());
      expect(call).toHaveBeenCalledExactlyOnceWith(
        "sync.auth.configure",
        { remote, expectedRevision: "rev-1", credential: { action: "clear" } },
        { write: true },
      );
    }
    if (change === "远端切换") remote = "https://git.example/second";
    else data.set("sync.auth.get", { state: "configured", revision: "rev-2" });
    await rerender();
    expect(dialog().textContent).toContain("重新确认");
    expect(confirm().disabled).toBe(true);
    await clickButton(confirm());
    expect(call).toHaveBeenCalledTimes(change === "写入冲突" ? 1 : 0);
    await clickButton(button("取消", dialog()));
    await clickButton(button("清除认证"));
    await clickButton(confirm());
    expect(call).toHaveBeenLastCalledWith(
      "sync.auth.configure",
      { remote, expectedRevision: change === "远端切换" ? "rev-1" : "rev-2", credential: { action: "clear" } },
      { write: true },
    );
  },
);

test.each(["VERSION_CONFLICT", "INTERNAL"])("会话 A 的晚到 %s 不影响会话 B 的删除确认", async (code) => {
  const useSession = (id: string) =>
    data.set("conflicts.list", { conflict: { id, files: [{ ...unit, kind: "whole", blocks: 0 }] } });
  useSession("A");
  data.set("conflicts.read", {
    path: "draft.md",
    kind: "whole",
    ours: { exists: true, preview: "本地" },
    theirs: { exists: false },
  });
  let reject!: (reason: unknown) => void;
  call.mockReturnValueOnce(new Promise<unknown>((_resolve, fail) => (reject = fail)));
  const rerender = () => render(<ConflictView onBack={() => {}} />);
  await rerender();
  await click("whole-pick-theirs");
  await click("conflict-apply");
  await clickButton(button("删除并同步", dialog()));
  useSession("B");
  await rerender();
  await act(async () => reject(new CapabilityError(code, "A 的旧错误")));
  expect(container.querySelector('[data-testid="conflict-message"]')).toBeNull();
  await click("whole-pick-theirs");
  await click("conflict-apply");
  expect(button("删除并同步", dialog()).disabled).toBe(false);
  await clickButton(button("删除并同步", dialog()));
  expect(call.mock.calls.map(([, input]) => input)).toEqual([
    { sessionId: "A", resolutions: [{ path: "draft.md", whole: "delete" }] },
    { sessionId: "B", resolutions: [{ path: "draft.md", whole: "delete" }] },
  ]);
});

test.each(["resolve", "cancel"] as const)(
  "会话 A 的 %s 写入成功后，迟到的刷新回执保留 B 的文件与决策",
  async (action) => {
    const files = [{ path: "whole.txt", kind: "whole", blocks: 0 }, unit];
    data.set("conflicts.list", { conflict: { id: "A", files: [unit] } });
    data.set("conflicts.read:draft.md", {
      kind: "blocks",
      segments: [{ kind: "conflict", index: 0, base: "基线", ours: "本地", theirs: "远端" }],
    });
    data.set("conflicts.read:whole.txt", {
      kind: "whole",
      ours: { exists: true, preview: "本地" },
      theirs: { exists: true, preview: "远端" },
    });
    let finishRefresh!: () => void;
    invalidateQueries.mockReturnValueOnce(new Promise<void>((resolve) => (finishRefresh = resolve)));
    const rerender = () => render(<ConflictView onBack={() => {}} />);
    await rerender();
    if (action === "resolve") await click("block-pick-ours");
    await click(action === "resolve" ? "conflict-apply" : "conflict-cancel");
    expect(call.mock.calls[0]?.[0]).toBe(`conflicts.${action}`);
    expect(invalidateQueries).toHaveBeenCalledOnce();

    data.set("conflicts.list", { conflict: { id: "B", files } });
    await rerender();
    await click("whole-pick-theirs");
    await clickButton(button("draft.md"));
    await click("block-pick-both");
    expect(button("draft.md").getAttribute("aria-current")).toBe("true");
    await act(() => finishRefresh());
    expect(button("draft.md").getAttribute("aria-current")).toBe("true");
    expect(container.querySelector('[data-testid="block-pick-both"]')?.getAttribute("aria-checked")).toBe("true");
    expect(container.querySelector('[data-testid="conflict-progress"]')?.textContent).toBe("已选 2 / 2");
    await clickButton(button("whole.txt"));
    expect(container.querySelector('[data-testid="whole-pick-theirs"]')?.getAttribute("aria-checked")).toBe("true");
  },
);

test("文件历史同一真实正文只计算一次排序行，忽略空白与头部计数共用，读取失败不恢复旧缓存", async () => {
  const path = "比较.md";
  const old = "alpha\nbeta\n";
  const live = "  alpha  \nnew\n";
  data.set("notes.list", [{ path, title: "比较" }]);
  data.set("history.timelinePage", [
    { id: "old", path, title: "可比较版本", at: "2026-12-10T12:00:00Z", source: "checkpoint" },
  ]);
  data.set("history.read", { text: old });
  data.set("notes.read", { text: live, version: "v1" });
  const computed = () => observedReviewLines.mock.calls.filter(([before, after]) => before === old && after === live);
  const counts = (added: number, removed: number) => {
    const summary = container.querySelector('[data-testid="history-stats"]')!;
    expect(summary.querySelector(".added")?.textContent).toBe("+" + added);
    expect(summary.querySelector(".removed")?.textContent).toBe("−" + removed);
    expect(container.querySelector(".hu-review-count-add")?.textContent).toBe("+" + added);
    expect(container.querySelector(".hu-review-count-remove")?.textContent).toBe("−" + removed);
  };
  await mount();
  await click("history-entry");
  counts(2, 2);
  expect(computed()).toHaveLength(1);
  const ignore = [...container.querySelectorAll<HTMLLabelElement>(".hu-review-check")]
    .find((node) => node.textContent?.includes("忽略行首尾空白"))!
    .querySelector<HTMLInputElement>("input")!;
  await act(() => ignore.click());
  counts(1, 1);
  expect(computed()).toHaveLength(2);
  expect(computed().map(([, , options]) => options)).toEqual([
    { ignoreWhitespace: false, maxEditLength: 12000 },
    { ignoreWhitespace: true, maxEditLength: 12000 },
  ]);
  expect(button("恢复到此版本").disabled).toBe(false);

  await act(() => ignore.click());
  counts(2, 2);
  // Returning to the exact model should not re-run its shortest-path diff.
  expect(computed()).toHaveLength(2);

  const newer = "  alpha  \nnew\nextra\n";
  data.set("notes.read", { text: newer, version: "v2" });
  await mount();
  counts(3, 2);
  expect(observedReviewLines.mock.calls.filter(([before, after]) => before === old && after === newer)).toHaveLength(1);
  expect(container.querySelector(".hu-review-body")?.textContent).toContain("extra");

  // The mock deliberately retains last-known-good data on errors. Each read
  // failure must hide both results and reject an already open confirmation.
  await clickButton(button("恢复到此版本"));
  for (const source of ["history.read", "notes.read", "history.timelinePage", "notes.list"]) {
    const computedBefore = observedReviewLines.mock.calls.length;
    failedReads.add(source);
    await mount();
    expect(container.querySelector('[data-testid="history-stats"]')).toBeNull();
    expect(container.querySelector(".hu-review-body")).toBeNull();
    expect(container.textContent).toContain("无法读取版本差异");
    expect(observedReviewLines.mock.calls.length).toBe(computedBefore);
    expect(button("恢复到此版本").disabled).toBe(true);
    expect(button("确认恢复", dialog()).disabled).toBe(true);
    await clickButton(button("确认恢复", dialog()));
    expect(call).not.toHaveBeenCalled();
    failedReads.delete(source);
    await mount();
    expect(button("确认恢复", dialog()).disabled).toBe(false);
  }
  await clickButton(button("取消", dialog()));
  expect(call).not.toHaveBeenCalled();
});

test("超原有双版本字数门槛时不计算也不提供恢复批准，即使切忽略空白", async () => {
  const path = "长文.md";
  data.set("notes.list", [{ path, title: "长文" }]);
  data.set("history.timelinePage", [
    { id: "old", path, title: "旧版", at: "2026-12-10T12:00:00Z", source: "checkpoint" },
  ]);
  data.set("history.read", { text: "旧".repeat(400_001) });
  data.set("notes.read", { text: "新".repeat(400_001), version: "v1" });
  await mount();
  await click("history-entry");
  expect(container.textContent).toContain("双版本合计超过 800,000 字符");
  expect(container.querySelector('[data-testid="history-stats"]')).toBeNull();
  expect(button("恢复到此版本").disabled).toBe(true);
  const ignore = [...container.querySelectorAll<HTMLLabelElement>(".hu-review-check")]
    .find((node) => node.textContent?.includes("忽略行首尾空白"))!
    .querySelector<HTMLInputElement>("input")!;
  await act(() => ignore.click());
  expect(container.textContent).toContain("双版本合计超过 800,000 字符");
  expect(button("恢复到此版本").disabled).toBe(true);
  expect(observedReviewLines).not.toHaveBeenCalled();
  expect(call).not.toHaveBeenCalled();
});

test("正文差异计算超出精确预算后，空白视图的成功不得授予恢复权限", async () => {
  const path = "预算.md";
  const before = "  alpha  \nbeta\n";
  const after = "alpha\nnew\n";
  data.set("notes.list", [{ path, title: "预算" }]);
  data.set("history.timelinePage", [
    { id: "old", path, title: "旧版", at: "2026-12-10T12:00:00Z", source: "checkpoint" },
  ]);
  data.set("history.read", { text: before });
  data.set("notes.read", { text: after, version: "v1" });
  // jsdiff's actual maxEditLength contract returns undefined. Force that one
  // outcome without making the integration test execute an enormous long task.
  observedReviewLines.mockReturnValue(undefined);
  await mount();
  await click("history-entry");
  expect(container.textContent).toContain("差异超过计算预算");
  expect(button("恢复到此版本").disabled).toBe(true);
  observedReviewLines.mockReset();
  const ignore = container.querySelector<HTMLInputElement>(".hu-review-check input")!;
  await act(() => ignore.click());
  expect(container.querySelector(".hu-review-body")?.textContent).toContain("new");
  expect(container.querySelector('[data-testid="history-stats"] .added')?.textContent).toBe("+1");
  expect(button("恢复到此版本").disabled).toBe(true);
  await clickButton(button("恢复到此版本"));
  expect(call).not.toHaveBeenCalled();
  await act(() => ignore.click());
  expect(container.textContent).toContain("差异超过计算预算");
  expect(button("恢复到此版本").disabled).toBe(true);
});

test.each(["只读资料库", "未确认权限", "权限读取失败"] as const)(
  "%s 仍可阅读和忽略空白，但不会提供恢复审批入口",
  async (permission) => {
    const path = "可读.md";
    if (permission === "只读资料库") data.set("vault.info", { readOnly: true });
    else if (permission === "未确认权限") data.delete("vault.info");
    else failedReads.add("vault.info");
    data.set("notes.list", [{ path, title: "可读" }]);
    data.set("history.timelinePage", [
      { id: "old", path, title: "旧版", at: "2026-12-10T12:00:00Z", source: "checkpoint" },
    ]);
    data.set("history.read", { text: "  old  \n" });
    data.set("notes.read", { text: "new\n", version: "v1" });
    await mount();
    await click("history-entry");
    expect(container.querySelector(".hu-review-body")?.textContent).toContain("old");
    const ignore = container.querySelector<HTMLInputElement>(".hu-review-check input")!;
    await act(() => ignore.click());
    expect(container.querySelector(".hu-review-body")?.textContent).toContain("new");
    expect(button("恢复到此版本").disabled).toBe(true);
    await clickButton(button("恢复到此版本"));
    expect(dialog()).toBeNull();
    expect(call).not.toHaveBeenCalled();
  },
);

const discardFixture = () => {
  const repository = {
    id: "a".repeat(64),
    head: "1".repeat(40),
    symbolicRef: "refs/heads/main",
    index: "2".repeat(64),
  };
  const status = {
    isRepo: true,
    branch: "main",
    workbenchRepository: repository,
    files: [
      { path: "one.md", index: "M", worktree: "M" },
      { path: "two.md", index: " ", worktree: "M" },
      { path: "new.md", index: "?", worktree: "?" },
    ],
  };
  const approval = {
    path: "one.md",
    repository,
    parentIdentity: "b".repeat(64),
    indexBlob: "3".repeat(40),
    indexMode: "100644",
    before: { sha256: "c".repeat(64), bytes: 25, identity: "d".repeat(64) },
    restoredSha256: "e".repeat(64),
    restoredBytes: 12,
  };
  data.set("git.status", status);
  return { status, approval };
};
const discardNotice = () => container.querySelector('[data-testid="git-discard-receipt"]')?.textContent;
const discardLookup = { capability: "git.discard.approved", intentKey: "11111111-1111-4111-8111-111111111111" };

test("Git 弃用只从工作区当前文件打开独立确认，取消不写且成功按明确原意图回读", async () => {
  const { status, approval } = discardFixture();
  await mount("git/worktree/one.md");
  call.mockResolvedValueOnce(approval);
  await click("git-discard-preview");
  expect(dialog().textContent).toContain("one.md");
  expect(dialog().textContent).not.toContain("two.md");
  expect(dialog().textContent).toContain("暂存区");
  expect(
    button("确认放弃未暂存更改", dialog()).dataset.variant ?? button("确认放弃未暂存更改", dialog()).className,
  ).toContain("danger");
  await clickButton(button("取消", dialog()));
  expect(call).toHaveBeenCalledExactlyOnceWith(
    "git.discard.preview",
    { path: "one.md", expected: approval.repository },
    { signal: expect.anything() },
  );
  expect(readOperation).not.toHaveBeenCalled();
  call.mockResolvedValueOnce(approval);
  call.mockResolvedValueOnce({
    ok: true,
    path: approval.path,
    index: approval.repository.index,
    restoredSha256: approval.restoredSha256,
  });
  refetchGitStatus.mockImplementationOnce(async () => {
    data.set("git.status", {
      ...status,
      files: status.files.map((f) => (f.path === approval.path ? { ...f, worktree: " " } : f)),
    });
  });
  await click("git-discard-preview");
  await clickButton(button("确认放弃未暂存更改", dialog()));
  expect(call).toHaveBeenLastCalledWith(discardLookup.capability, approval, {
    write: true,
    intentKey: discardLookup.intentKey,
  });
  expect(call.mock.calls.filter(([name]) => name === discardLookup.capability)).toHaveLength(1);
  expect(refetchGitStatus).toHaveBeenCalledOnce();
  expect(discardNotice()).toContain("已放弃未暂存更改");
  expect(readOperation).not.toHaveBeenCalled();
});

test("Git 弃用未跟踪禁用，已核对index漂移则确认禁用；无写入", async () => {
  const { status, approval } = discardFixture();
  await mount("git/worktree/new.md");
  expect(container.querySelector<HTMLButtonElement>('[data-testid="git-discard-preview"]')?.disabled).toBe(true);
  expect(container.textContent).toContain("未跟踪文件不会由弃用操作删除");
  await mount("git/worktree/one.md");
  call.mockResolvedValueOnce(approval);
  await click("git-discard-preview");
  data.set("git.status", { ...status, workbenchRepository: { ...approval.repository, index: "f".repeat(64) } });
  await mount();
  expect(button("确认放弃未暂存更改", dialog()).disabled).toBe(true);
  await clickButton(button("取消", dialog()));
  expect(call.mock.calls.filter(([name]) => name === discardLookup.capability)).toHaveLength(0);
});

test("Git 弃用结果未知只回查原意图，原回执成功不覆盖后来工作区变化", async () => {
  const { status, approval } = discardFixture();
  call.mockResolvedValueOnce(approval).mockRejectedValueOnce(new Error("连接中断"));
  readOperation.mockResolvedValueOnce({
    capability: discardLookup.capability,
    operationId: "22222222-2222-4222-8222-222222222222",
    state: "accepted",
  });
  await mount("git/worktree/one.md");
  await click("git-discard-preview");
  await clickButton(button("确认放弃未暂存更改", dialog()));
  expect(discardNotice()).toContain("已受理");
  expect(container.querySelector<HTMLButtonElement>('[data-testid="git-discard-preview"]')?.disabled).toBe(true);
  expect(refetchGitStatus).not.toHaveBeenCalled();
  readOperation.mockResolvedValueOnce({
    capability: discardLookup.capability,
    operationId: "22222222-2222-4222-8222-222222222222",
    state: "completed",
    result: {
      ok: true,
      data: {
        ok: true,
        path: approval.path,
        index: approval.repository.index,
        restoredSha256: approval.restoredSha256,
      },
    },
  });
  refetchGitStatus.mockImplementationOnce(async () => {
    data.set("git.status", status);
  });
  await click("git-discard-recheck");
  expect(readOperation.mock.calls.map(([lookup]) => lookup)).toEqual([discardLookup, discardLookup]);
  expect(call.mock.calls.filter(([name]) => name === discardLookup.capability)).toHaveLength(1);
  expect(discardNotice()).toContain("当前工作文件或 Git 状态已变化");
});

test("A22 版本页使用共享页头，数据包直达存储分区且不自行触发读写", async () => {
  const onNavigate = vi.fn();
  await render(<VersioningModule section="history" onSection={() => {}} onNavigate={onNavigate} />);
  const header = container.querySelector("[data-testid=versioning-module] .hu-page > .hu-page-head");
  expect(header?.querySelector("h1")?.textContent).toContain("备份");
  expect(header?.querySelectorAll('nav[aria-label="版本功能"] [aria-pressed]')).toHaveLength(3);
  await clickButton(button("数据包导入与导出", header!));
  expect(openTransfers).toHaveBeenCalledOnce();
  expect(onNavigate).toHaveBeenCalledExactlyOnceWith("settings", "data", openTransfers.mock.results[0]?.value);
  expect(call).not.toHaveBeenCalled();
});

test.each(["notes.list", "history.timelinePage", "history.read:older"])(
  "A22 %s 回读期间不接受旧确认，仍可取消并返回比较",
  async (source) => {
    const path = "回读.md";
    data.set("notes.list", [{ path, title: "回读" }]);
    data.set(
      "history.timelinePage",
      ["selected", "older"].map((id, i) => ({
        id,
        path,
        title: id,
        at: "2026-12-10T12:00:0" + (2 - i) + "Z",
        source: "checkpoint",
      })),
    );
    data.set("history.read:selected", { text: "选中正文" });
    data.set("history.read:older", { text: "前一正文" });
    data.set("notes.read", { text: "最新正文", version: "v1" });
    await mount("history");
    await click("history-entry");
    await clickButton(button("与前一版"));
    await clickButton(button("恢复到此版本"));
    expect(button("确认恢复", dialog()).disabled).toBe(false);
    fetchingReads.add(source);
    await mount("history");
    expect(button("确认恢复", dialog()).disabled).toBe(true);
    await clickButton(button("确认恢复", dialog()));
    await clickButton(button("取消", dialog()));
    expect(button("恢复到此版本").disabled).toBe(true);
    fetchingReads.clear();
    await mount("history");
    expect(button("恢复到此版本").disabled).toBe(false);
    expect(call).not.toHaveBeenCalled();
  },
);

test("A22 与前一版的小差异不能替当前超预算正文授予恢复批准", async () => {
  const path = "恢复权限.md";
  data.set("notes.list", [{ path, title: "恢复权限" }]);
  data.set(
    "history.timelinePage",
    ["selected", "older"].map((id, i) => ({
      id,
      path,
      title: id,
      at: "2026-12-10T12:00:0" + (2 - i) + "Z",
      source: "checkpoint",
    })),
  );
  data.set("history.read:selected", { text: "短正文" });
  data.set("history.read:older", { text: "旧短正文" });
  data.set("notes.read", { text: "长".repeat(800001), version: "v1" });
  await mount();
  await click("history-entry");
  expect(button("恢复到此版本").disabled).toBe(true);
  await clickButton(button("与前一版"));
  expect(container.querySelector('[data-testid="history-stats"]')).toBeTruthy();
  expect(button("恢复到此版本").disabled).toBe(true);
  expect(call).not.toHaveBeenCalled();
});
