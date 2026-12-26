// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider, WorkbenchToaster } from "@huhu/ui";
import {
  browserSessionLifetime,
  queryKey,
  type EngineEndpoint,
  type useQueryClient,
  CapabilityError,
  checkExitParticipants,
  localExitRequest,
  type ExitRequest,
} from "@huhu/workbench";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RecordsSection } from "../src/ui/Records.js";
import { LedgerDeletionConnection, notifyLedgerConnection } from "../src/ui/runtime-entry.js";
import { activeDeletionNotice, useRecordDeletion } from "../src/ui/record-deletion.js";

type Queries = ReturnType<typeof useQueryClient>;
const { QueryClient, QueryObserver } = createRequire(
  new FileURL("../../../packages/workbench/package.json", import.meta.url),
)("@tanstack/react-query") as {
  QueryClient: new () => Queries;
  QueryObserver: new (
    client: Queries,
    options:
      | { queryKey: readonly unknown[]; enabled: false }
      | { queryKey: readonly unknown[]; queryFn: () => Promise<unknown>; staleTime: number },
  ) => { subscribe(fn: () => void): () => void };
};
const descriptions = vi.hoisted(() => [] as Array<Record<string, unknown>>);
vi.mock("@huhu/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/ui")>();
  return {
    ...actual,
    showWorkbenchFeedback: (...args: Parameters<typeof actual.showWorkbenchFeedback>) => {
      const element = args[2]?.description;
      if (element && typeof element === "object" && "props" in element)
        descriptions.push(element.props as Record<string, unknown>);
      return actual.showWorkbenchFeedback(...args);
    },
  };
});

let generation = 0;
let subject: string;
const metadataKey = (vaultId: string) => queryKey(vaultId, "vault.info", { view: "metadata" });
function connect(draftScopeId = subject) {
  const endpoint: EngineEndpoint = {
    vaultId: "vault-a",
    baseUrl: "http://localhost",
    host: { kind: "browser", sessionId: "web-" + generation, draftScopeId, generation: "1" },
  };
  const queries = new QueryClient();
  const connectionGeneration = ++generation;
  const catalog = queryKey(endpoint.vaultId, "capabilities.discovered", { connection: connectionGeneration });
  queries.setQueryData(
    catalog,
    ["ledger.records.list", preview, batch].map((name) => ({ name })),
  );
  queries.setQueryData(queryKey(endpoint.vaultId, "plugins.list"), [
    { id: "ledger", desiredEnabled: true, runtimeState: "active" },
  ]);
  queries.setQueryData(metadataKey(endpoint.vaultId), { id: endpoint.vaultId, readOnly: false });
  return {
    vaultId: endpoint.vaultId,
    connectionGeneration,
    endpoint,
    queries,
    catalog,
    capabilities: vi.fn(async (_signal: AbortSignal) => queries.getQueryData(catalog)),
    call: vi
      .fn()
      .mockImplementation(async (name: string, input?: unknown) =>
        queries.getQueryData(queryKey(endpoint.vaultId, name, input)),
      ),
    readOperation: vi.fn(),
    invalidateQueries: vi.spyOn(queries, "invalidateQueries"),
  };
}
let client: ReturnType<typeof connect>;
class Socket {
  static latest: Socket;
  static opened = 0;
  static failHandshake = false;
  onclose?: () => void;
  onmessage?: (message: { data: string }) => void;
  readyState = 1;
  peerClosures = 0;
  close = vi.fn(() => {
    this.readyState = 3;
  });
  peerClose() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.peerClosures++;
    this.onclose?.();
  }
  constructor() {
    Socket.latest = this;
    Socket.opened++;
    if (Socket.failHandshake) queueMicrotask(() => this.onclose?.());
  }
  sendEvent(type: string, payload: object) {
    this.onmessage?.({ data: JSON.stringify({ type, payload, vaultId: "vault-a", seq: 1 }) });
  }
}
const book = { id: "book-a", name: "账本", status: "active", revision: "r", defaultCurrency: "CNY" };
let accountsReady = true;
const accounts = {
  book,
  accounts: [{ id: "a1", name: "现金", status: "active", currency: "CNY" }],
  dictionary: [],
  zone: "UTC",
  businessDate: "2026-12-02",
};
const records = {
  book,
  total: 1,
  totals: [],
  rows: [
    {
      title: "午餐",
      businessDate: "2026-12-02",
      attachments: [],
      record: { id: "record-a", revision: "v1", type: "expense", accountId: "a1", currency: "CNY", amountMinor: "100" },
    },
  ],
};
vi.mock("@huhu/workbench", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@huhu/workbench")>()),
  useEngine: () => client,
  useCapability: (name: string) => ({
    data: name === "ledger.accounts.list" ? (accountsReady ? accounts : undefined) : records,
  }),
  useQueryClient: () => client.queries,
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
let root: ReturnType<typeof createRoot>;
let version: string;
const batch = "ledger.records.confirmBatch";
const preview = "ledger.records.previewBatch";
const business = () =>
  client.call.mock.calls.map(([name]) => name).filter((name: string) => name.startsWith("ledger."));
const button = (label: string) => [...document.querySelectorAll("button")].find((item) => item.textContent === label)!;
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const click = (label: string) =>
  act(async () => {
    button(label).click();
  });

let activeOwner: ReturnType<typeof useRecordDeletion>["owner"];
function Records() {
  const { owner, pending } = useRecordDeletion();
  activeOwner = owner;
  return pending ? (
    <span>已隐藏 {pending.recordId}</span>
  ) : (
    <button onClick={() => owner.start("book-a", "record-a", version)}>删除流水</button>
  );
}
const render = (ledger: boolean) =>
  act(async () => {
    root.render(
      <MotionProvider preference="reduced">
        <WorkbenchToaster />
        <LedgerDeletionConnection />
        {ledger ? <Records /> : <main>知识库</main>}
      </MotionProvider>,
    );
  });
async function leaveRecords() {
  await click("删除流水");
  expect(document.body.textContent).toContain("已隐藏 record-a");
  await render(false);
  await advance(1);
  expect(document.body.textContent).toContain("5 秒后删除");
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
      this.querySelector<HTMLElement>("[autofocus]")?.focus();
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  version = "v1";
  descriptions.length = 0;
  vi.stubGlobal("WebSocket", Socket);
  accountsReady = true;
  Socket.failHandshake = false;
  subject = "draft-" + generation;
  client = connect();
  client.invalidateQueries.mockReset();
  client.readOperation.mockReset();
  client.call
    .mockReset()
    .mockImplementation(async (name: string, input: { selection: { recordRevision: string }[] }) => {
      if (name === "plugins.list") return client.queries.getQueryData(queryKey(client.vaultId, name));
      if (name === "vault.info") return { id: client.vaultId, readOnly: false };
      if (name === "ledger.records.list") return { book: { id: "book-a", revision: "book-latest" } };
      if (input.selection[0]?.recordRevision !== version) throw new CapabilityError("VERSION_CONFLICT", "流水已变更");
      if (name === preview) return { previewId: "p1" };
      if (name === batch) return { count: 1 };
      throw new Error("意外调用");
    });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await render(true);
});
afterEach(async () => {
  await act(async () => {
    button("取消离开")?.click();
    await vi.advanceTimersByTimeAsync(10000);
  });
  await act(async () => {
    if (activeOwner.review()?.phase === "review") {
      client.readOperation.mockResolvedValue({ capability: batch, state: "completed" });
      activeOwner.recheck();
    }
    root.unmount();
    browserSessionLifetime(client.endpoint)?.abort();
  });
  vi.restoreAllMocks();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("立即切至知识库并返回仍隐藏原行，第 4 秒跨页撤销原版本，零调用", async () => {
  await leaveRecords();
  expect(await checkExitParticipants(localExitRequest("navigation"))).toBe(true);
  await render(true);
  expect(document.body.textContent).toContain("已隐藏 record-a");
  await render(false);
  await advance(3999);
  expect(document.body.textContent).toContain("1 秒后删除");
  await click("撤销");
  await advance(3000);
  await render(true);
  expect(button("删除流水")).toBeDefined();
  expect(business()).toEqual([]);
  expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true);
});

test("第 4999 毫秒仍可撤销，满 5 秒仅对原库原账本原版本提交一次", async () => {
  const same = queryKey(client.vaultId, "ledger.reports.query", { bookId: "book-a" });
  const other = queryKey(client.vaultId, "ledger.reports.query", { bookId: "book-b" });
  client.queries.setQueryData(same, {});
  client.queries.setQueryData(other, {});
  await leaveRecords();
  await advance(4998);
  expect(business()).toEqual([]);
  await advance(1);
  const input = {
    bookId: "book-a",
    expectedRevision: "book-latest",
    selection: [{ recordId: "record-a", recordRevision: "v1" }],
    action: { kind: "delete" },
  };
  expect(client.call).toHaveBeenNthCalledWith(2, preview, input, { signal: expect.any(AbortSignal) });
  const key = client.call.mock.calls[2]![2].intentKey;
  expect(key).toEqual(expect.any(String));
  expect(client.call).toHaveBeenNthCalledWith(
    3,
    batch,
    { ...input, previewId: "p1" },
    { write: true, intentKey: key, idempotencyKey: key, signal: expect.any(AbortSignal) },
  );
  await advance(5000);
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
  expect(client.invalidateQueries).toHaveBeenCalledOnce();
  expect(client.queries.getQueryState(same)?.isInvalidated).toBe(true);
  expect(client.queries.getQueryState(other)?.isInvalidated).toBe(false);
});

test("外部更新变更流水版本，拒绝删除并告知，不能用新版本重试", async () => {
  await leaveRecords();
  version = "v2";
  await advance(5100);
  expect(client.call.mock.calls.map(([name]) => name)).toEqual(["ledger.records.list", preview]);
  expect(document.body.textContent).toContain("已拒绝删除并保留最新版本");
  expect(version).toBe("v2");
});

test("原连接换库时不向新库提交", async () => {
  await leaveRecords();
  client.vaultId = "vault-b";
  await advance(5100);
  expect(business()).toEqual([]);
  expect(document.body.textContent).toContain("原资料库已切换");
});

function exit(reason: "window" | "vault", signal = new AbortController().signal) {
  const waitForUser = vi.fn();
  const request: ExitRequest = {
    reason,
    signal,
    waitForUser(decision) {
      waitForUser();
      return decision;
    },
  };
  const result = checkExitParticipants(request);
  expect(waitForUser).toHaveBeenCalledOnce();
  return result;
}

test.each(["window", "vault"] as const)("%s 明确选择撤销并离开，弹窗期间冻结倒计时", async (reason) => {
  await leaveRecords();
  let result!: Promise<boolean>;
  await act(async () => {
    result = exit(reason);
  });
  expect(document.querySelector("dialog[open]")?.textContent).toContain("立即删除并离开");
  expect(document.activeElement).toBe(button("取消离开"));
  await advance(9000);
  await click("撤销删除并离开");
  expect(await result).toBe(true);
  expect(business()).toEqual([]);
});

test("取消切库后继续剩余宽限，再关窗立即删，等待确认写入才放行", async () => {
  await leaveRecords();
  await advance(3999);
  let result!: Promise<boolean>;
  await act(async () => {
    result = exit("vault");
  });
  await advance(6100);
  await click("取消离开");
  expect(await result).toBe(false);
  await advance(999);
  expect(business()).toEqual([]);
  let finish!: () => void;
  const hold = new Promise<void>((resolve) => {
    finish = resolve;
  });
  client.call
    .mockResolvedValueOnce({ book: { revision: "r" } })
    .mockResolvedValueOnce({ previewId: "p" })
    .mockReturnValueOnce(hold);
  await act(async () => {
    result = exit("window");
  });
  await click("立即删除并离开");
  const settled = vi.fn();
  void result.then(settled);
  await advance(5000);
  expect(settled).not.toHaveBeenCalled();
  await act(async () => {
    finish();
    expect(await result).toBe(true);
  });
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
});

test("同库替换客户端时旧提示和退出等待立即结算，仅新连接可再次排队", async () => {
  await leaveRecords();
  let result!: Promise<boolean>;
  await act(async () => {
    result = exit("window");
  });
  const previous = client;
  const old = activeOwner;
  client = connect();
  await render(true);
  expect(document.querySelector("dialog[open]")).toBeNull();
  expect(await result).toBe(false);
  expect(old.target()).toBeUndefined();
  expect(old.start("book-a", "record-a", "v1")).toBe(false);
  await leaveRecords();
  expect([...document.querySelectorAll("button")].filter((item) => item.textContent === "撤销")).toHaveLength(1);
  await click("撤销");
  await advance(6000);
  expect(previous.call).not.toHaveBeenCalled();
  expect(business()).toEqual([]);
  expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true);
});

test.each(["abort", "offline", "socket", "closing", "disabled", "permissions", "reset", "unmount"])(
  "离开流水页后 %s 立即撤下提示，恢复后不续发",
  async (kind) => {
    await leaveRecords();
    const old = client;
    const socket = Socket.latest;
    const opened = Socket.opened;
    const key = queryKey(client.vaultId, "plugins.list");
    await act(async () => {
      if (kind === "abort") browserSessionLifetime(client.endpoint)!.abort();
      if (kind === "offline") window.dispatchEvent(new Event("offline"));
      if (kind === "socket") socket.peerClose();
      if (kind === "closing") Socket.latest.sendEvent("engine.closing", {});
      if (kind === "disabled") {
        Socket.latest.sendEvent("plugin.stateChanged", { id: "ledger", state: "disabled" });
        client.queries.setQueryData(key, [{ id: "ledger", runtimeState: "inactive", desiredEnabled: false }]);
        client.queries.setQueryData(key, [{ id: "ledger", runtimeState: "active", desiredEnabled: true }]);
      }
      if (kind === "permissions") client.queries.setQueryData(client.catalog, [{ name: "ledger.records.list" }]);
      if (kind === "reset") await client.queries.resetQueries({ queryKey: key });
      if (kind === "unmount") client.queries.removeQueries({ queryKey: key });
    });
    expect(activeOwner.target()).toBeUndefined();
    expect(Socket.latest).toBe(socket);
    expect(socket.readyState).toBe(3);
    if (kind === "socket") {
      // Receiving the native close event means the transport is already
      // closed. The canceled owner must not close or reconnect it again.
      expect(socket.peerClosures).toBe(1);
      expect(socket.close).not.toHaveBeenCalled();
    } else {
      expect(socket.peerClosures).toBe(0);
      expect(socket.close).toHaveBeenCalledOnce();
    }
    expect(button("撤销")).toBeUndefined();
    expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true);
    await advance(1000);
    expect(Socket.opened).toBe(opened);
    expect(Socket.latest).toBe(socket);
    expect(old.call).not.toHaveBeenCalled();
    client = connect();
    await render(true);
    await advance(6000);
    expect(old.call).not.toHaveBeenCalled();
    expect(business()).toEqual([]);
    await leaveRecords();
    await click("撤销");
  },
);

test("切页后仅工作台常驻插件观察者离场才释放，缓存仍有旧值也不续发", async () => {
  const queries = client.queries;
  const key = queryKey(client.vaultId, "plugins.list");
  const observe = () => new QueryObserver(queries, { queryKey: key, enabled: false }).subscribe(() => {});
  const disconnect = observe();
  const leavePage = observe();
  await leaveRecords();
  await act(async () => {
    leavePage();
  });
  expect(activeOwner.target()?.version).toBe("v1");
  await act(async () => {
    disconnect();
  });
  expect(queries.getQueryData(key)).toBeDefined();
  expect(activeOwner.target()).toBeUndefined();
  expect(Socket.latest.close).toHaveBeenCalledOnce();
  await advance(6000);
  expect(business()).toEqual([]);
});

test("退出弹窗期间会话中止，既不挂起离开也不恢复旧定时器", async () => {
  await leaveRecords();
  let result!: Promise<boolean>;
  await act(async () => {
    result = exit("vault");
  });
  await act(async () => {
    browserSessionLifetime(client.endpoint)!.abort();
  });
  expect(document.querySelector("dialog[open]")).toBeNull();
  expect(await result).toBe(false);
  expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true);
  await advance(6000);
  expect(business()).toEqual([]);
});

test.each([1, 2])("第 %i 个读请求在途时失效，返回后不再进入下一步", async (count) => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  if (count === 2) client.call.mockResolvedValueOnce({ book: { revision: "r" } });
  client.call.mockImplementationOnce(async () => {
    await hold;
    return count === 1 ? { book: { revision: "r" } } : { previewId: "p" };
  });
  await leaveRecords();
  await advance(4999);
  await act(async () => {
    browserSessionLifetime(client.endpoint)!.abort();
    release();
  });
  expect(client.call).toHaveBeenCalledTimes(count);
  expect(activeOwner.target()).toBeUndefined();
});

function lostReply() {
  client.call
    .mockResolvedValueOnce({ book: { revision: "r" } })
    .mockResolvedValueOnce({ previewId: "p" })
    .mockRejectedValueOnce(new TypeError("offline"));
}

test.each(["accepted", "unknown", "lookup-error"])(
  "确认失联首次复核 %s，重按删除不换键，复核 completed 后才释放",
  async (state) => {
    await leaveRecords();
    lostReply();
    if (state === "lookup-error") client.readOperation.mockRejectedValueOnce(new Error("unavailable"));
    else client.readOperation.mockResolvedValueOnce({ state });
    client.readOperation.mockResolvedValueOnce({ capability: batch, state: "completed" });
    await advance(5100);
    const intentKey = client.call.mock.calls[2]![2].intentKey;
    expect(activeOwner.target()?.intentKey).toBe(intentKey);
    expect(document.body.textContent).toContain("删除结果尚未确认");
    expect(button("撤销")).toBeUndefined();
    await render(true);
    expect(activeOwner.start("book-a", "record-a", "v1")).toBe(false);
    expect(business()).toEqual(["ledger.records.list", preview, batch]);
    await click("重新核对删除结果");
    expect(client.readOperation.mock.calls.map(([lookup]) => lookup)).toEqual([
      { capability: batch, intentKey },
      { capability: batch, intentKey },
    ]);
    expect(activeOwner.target()).toBeUndefined();
    expect(business()).toEqual(["ledger.records.list", preview, batch]);
  },
);

test("重连先于权限加载，原意图在重新授权后可复核，重复复核不会并发查询", async () => {
  await leaveRecords();
  lostReply();
  client.readOperation.mockResolvedValueOnce({ state: "accepted" });
  await advance(5100);
  const key = activeOwner.target()!.intentKey;
  const previous = client;
  await act(async () => {
    browserSessionLifetime(previous.endpoint)!.abort();
  });
  client = connect();
  const permissions = client.queries.getQueryData(client.catalog);
  client.queries.removeQueries({ queryKey: client.catalog });
  await render(true);
  expect(activeOwner.target()?.intentKey).toBe(key);
  expect(activeOwner.start("book-a", "record-a", "v1")).toBe(false);
  let finish!: () => void;
  client.readOperation.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ state: "unknown" });
      }),
  );
  await act(async () => {
    client.queries.setQueryData(client.catalog, permissions);
    activeOwner.recheck();
    activeOwner.recheck();
  });
  expect(client.readOperation).toHaveBeenCalledOnce();
  await act(async () => {
    finish();
  });
  expect(activeOwner.target()?.intentKey).toBe(key);
  client.readOperation.mockResolvedValueOnce({
    capability: batch,
    state: "failed",
    result: { ok: false, error: { message: "原账本只读" } },
  });
  await act(async () => {
    activeOwner.recheck();
  });
  await advance(1);
  expect(document.body.textContent).toContain("原账本只读");
  expect(client.readOperation.mock.calls.map(([lookup]) => lookup.intentKey)).toEqual([key, key]);
  expect(business()).toEqual([]);
  expect(activeOwner.target()).toBeUndefined();
});

test("复核明确 failed 显示原始原因，不再占用待删位", async () => {
  await leaveRecords();
  lostReply();
  client.readOperation.mockResolvedValueOnce({
    capability: batch,
    state: "failed",
    result: { ok: false, error: { message: "原账本已归档" } },
  });
  await advance(5100);
  expect(activeOwner.target()).toBeUndefined();
  expect(document.body.textContent).toContain("原账本已归档");
});

test("原确认在途时连接替换，旧等待退出，新连接只能用原键复核", async () => {
  await leaveRecords();
  const old = client;
  let finish!: () => void;
  const hold = new Promise<void>((resolve) => {
    finish = resolve;
  });
  old.call
    .mockResolvedValueOnce({ book: { revision: "r" } })
    .mockResolvedValueOnce({ previewId: "p" })
    .mockReturnValueOnce(hold);
  let result!: Promise<boolean>;
  await act(async () => {
    result = exit("window");
  });
  await click("立即删除并离开");
  const intentKey = old.call.mock.calls[2]![2].intentKey;
  client = connect();
  client.readOperation
    .mockResolvedValueOnce({ state: "accepted" })
    .mockResolvedValueOnce({ capability: batch, state: "completed" });
  await render(true);
  expect(activeOwner.target()?.intentKey).toBe(intentKey);
  await advance(1);
  expect(button("重新核对删除结果")).toBeDefined();
  expect(await result).toBe(false);
  expect(activeOwner.start("book-a", "record-a", "v1")).toBe(false);
  await act(async () => {
    finish();
  });
  await click("重新核对删除结果");
  expect(client.readOperation.mock.calls[0]![0]).toEqual({ capability: batch, intentKey });
  expect(business()).toEqual([]);
  expect(old.call).toHaveBeenCalledTimes(3);
  expect(activeOwner.target()).toBeUndefined();
});

test("设置页完整统计查询回收不触发账本核权，独立元数据撤权仍立即取消", async () => {
  await leaveRecords();
  const full = queryKey(client.vaultId, "vault.info");
  const metadata = metadataKey(client.vaultId);
  client.call.mockClear();
  await act(async () => {
    client.queries.setQueryData(full, { id: client.vaultId, readOnly: false, counts: { files: 1, notes: 1 } });
    client.queries.removeQueries({ queryKey: full, exact: true });
  });
  expect(client.call).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain("5 秒后删除");
  await act(async () => {
    client.queries.setQueryData(full, { id: client.vaultId, readOnly: false, counts: { files: 1, notes: 1 } });
    client.queries.setQueryData(metadata, { id: client.vaultId, readOnly: true });
  });
  await advance(6000);
  expect(activeOwner.target()).toBeUndefined();
  expect(business()).toEqual([]);
});

// ws-workbench emits the same resync frame for either filtered source event.
test.each(["knowledge.policyChanged", "notes plugin.stateChanged"])(
  "第 2 秒 %s 重同步，主动重验后仍在原第 5 秒提交一次",
  async (source) => {
    await leaveRecords();
    await advance(1999);
    await act(async () => {
      const clearVault = () => client.queries.removeQueries({ queryKey: metadataKey(client.vaultId), exact: true });
      if (source === "knowledge.policyChanged") clearVault();
      Socket.latest.sendEvent("resync", {});
      if (source !== "knowledge.policyChanged") clearVault();
    });
    expect(client.call.mock.calls.map(([name]) => name)).toEqual(
      expect.arrayContaining(["plugins.list", "vault.info"]),
    );
    expect(client.capabilities).toHaveBeenCalled();
    await advance(2999);
    expect(client.call.mock.calls.filter(([name]) => name.startsWith("ledger."))).toHaveLength(0);
    await advance(1);
    expect(client.call.mock.calls.filter(([name]) => name.startsWith("ledger.")).map(([name]) => name)).toEqual([
      "ledger.records.list",
      preview,
      batch,
    ]);
  },
);

test.each(["权限撤销", "账本停用", "只读", "无法确认", "超时"])("重同步时%s，给出取消说明且不写入", async (cause) => {
  await leaveRecords();
  await advance(1999);
  if (cause === "权限撤销") client.capabilities.mockResolvedValueOnce([]);
  if (cause === "账本停用") client.call.mockResolvedValueOnce([]);
  if (cause === "只读")
    client.call
      .mockResolvedValueOnce(client.queries.getQueryData(queryKey(client.vaultId, "plugins.list")))
      .mockResolvedValueOnce({ id: client.vaultId, readOnly: true });
  if (cause === "无法确认") client.capabilities.mockRejectedValueOnce(new Error("offline"));
  if (cause === "超时") client.capabilities.mockImplementationOnce(() => new Promise(() => {}));
  await act(async () => Socket.latest.sendEvent("resync", {}));
  await advance(5100);
  expect(activeOwner.target()).toBeUndefined();
  expect(client.call.mock.calls.some(([name]) => name.startsWith("ledger."))).toBe(false);
  expect(document.body.textContent).toContain("已取消删除");
});

test("预览在途收到重同步，未复核之前禁止确认，过期结果不能覆盖最新撤权", async () => {
  await leaveRecords();
  let done!: () => void;
  client.call.mockResolvedValueOnce({ book }).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        done = () => resolve({ previewId: "p" });
      }),
  );
  await advance(4999);
  let permit!: () => void;
  client.capabilities.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        permit = () => resolve(client.queries.getQueryData(client.catalog));
      }),
  );
  await act(async () => {
    Socket.latest.sendEvent("resync", {});
    done();
  });
  expect(client.call.mock.calls.some(([name]) => name === batch)).toBe(false);
  client.capabilities.mockResolvedValueOnce([]);
  await act(async () => {
    Socket.latest.sendEvent("resync", {});
    permit();
  });
  await advance(1);
  expect(client.call.mock.calls.some(([name]) => name === batch)).toBe(false);
  expect(document.body.textContent).toContain("已取消删除");
});

test("到点仍待复核，新一轮有效授权无需等待已废弃的请求，旧帧不能重启复核", async () => {
  await leaveRecords();
  const socket = Socket.latest;
  await advance(1999);
  client.capabilities.mockImplementationOnce(() => new Promise(() => {}));
  await act(async () => socket.sendEvent("resync", {}));
  const signal = client.capabilities.mock.calls[0]![0];
  await advance(3001);
  expect(client.call.mock.calls.some(([name]) => name.startsWith("ledger."))).toBe(false);
  await act(async () => socket.sendEvent("resync", {}));
  expect(signal.aborted).toBe(true);
  expect(client.call.mock.calls.filter(([name]) => name === batch)).toHaveLength(1);
  await act(async () => socket.sendEvent("resync", {}));
  expect(client.capabilities).toHaveBeenCalledTimes(2);
});

async function rejectExits() {
  for (const reason of ["window", "vault"] as const) {
    await act(async () => {
      expect(await checkExitParticipants({ ...localExitRequest("vault"), reason })).toBe(false);
    });
  }
}

async function loseConfirmation() {
  lostReply();
  client.readOperation.mockResolvedValue({ state: "accepted" });
  await act(async () => {
    expect(activeOwner.start("book-a", "record-a", "v1")).toBe(true);
  });
  await advance(5100);
  expect(client.readOperation).toHaveBeenCalledOnce();
  return activeOwner.target()!.intentKey;
}

async function showRecordsSection() {
  await act(async () => {
    root.render(
      <MotionProvider preference="reduced">
        <WorkbenchToaster />
        <LedgerDeletionConnection />
        <RecordsSection
          book={book as never}
          readOnly={false}
          quickEntry={false}
          consumeQuickEntry={() => undefined}
          linkedRecordId={undefined}
          openLinkedRecord={() => undefined}
          closeLinkedRecord={() => undefined}
          openResource={() => undefined}
        />
      </MotionProvider>,
    );
  });
}

test("账户和授权缓存未就绪时横幅可主动核权，和提示共用 checking，查回只用原键", async () => {
  const key = await loseConfirmation();
  accountsReady = false;
  const catalog = client.queries.getQueryData(client.catalog);
  await act(async () => client.queries.removeQueries({ queryKey: client.catalog }));
  await showRecordsSection();
  expect(document.body.textContent).toContain("正在读取资金账户");
  const controls = [...document.querySelectorAll("button")].filter((b) => b.textContent === "重新核对删除结果");
  expect(controls).toHaveLength(2);
  client.capabilities.mockResolvedValueOnce(catalog);
  let finish!: () => void;
  client.readOperation.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ capability: batch, state: "completed" });
      }),
  );
  await act(async () => {
    controls.find((b) => !b.closest("[data-sonner-toast]"))!.click();
    controls.find((b) => b.closest("[data-sonner-toast]"))!.click();
  });
  expect(
    [...document.querySelectorAll("button")].filter((b) => b.textContent === "正在核对…" && b.disabled),
  ).toHaveLength(2);
  expect(client.readOperation).toHaveBeenCalledTimes(2);
  await act(async () => finish());
  expect(client.readOperation).toHaveBeenLastCalledWith({ capability: batch, intentKey: key }, expect.any(AbortSignal));
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
  expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true);
});

test("原键查回明确无权时停发，离线操作不发请求，恢复后重新核权", async () => {
  const key = await loseConfirmation();
  client.readOperation.mockRejectedValueOnce(new CapabilityError("PERMISSION_DENIED", "原键读取未获授权"));
  await click("重新核对删除结果");
  await advance(30000);
  await rejectExits();
  expect(document.body.textContent).toContain("原键读取未获授权");
  await act(async () => {
    window.dispatchEvent(new Event("offline"));
  });
  await click("重新核对删除结果");
  expect(document.body.textContent).toContain("账本连接已断开");
  expect(client.readOperation).toHaveBeenCalledTimes(2);
  expect(client.capabilities).toHaveBeenCalledTimes(2);
  client.readOperation.mockResolvedValueOnce({ capability: batch, state: "completed" });
  await act(async () => {
    window.dispatchEvent(new Event("online"));
  });
  expect(client.capabilities).toHaveBeenCalledTimes(3);
  expect(client.readOperation).toHaveBeenLastCalledWith({ capability: batch, intentKey: key }, expect.any(AbortSignal));
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
  expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true);
});

test.each(["只读", "缺确认权限", "回执拒绝"])(
  "稳定连接下独立核权遇到%s，三项授权重新读全后才核对原键",
  async (cause) => {
    const key = await loseConfirmation();
    const { queries, vaultId, catalog } = client;
    const plugins = queryKey(vaultId, "plugins.list");
    const info = metadataKey(vaultId);
    const keys = [plugins, info, catalog];
    const values = keys.map((k) => queries.getQueryData(k));
    let release!: () => void;
    const beforeDenial = new Promise<void>((resolve) => {
      release = resolve;
    });
    const reads = values.map((data, i) =>
      vi.fn(async () => {
        if (i === 2) await beforeDenial;
        return data;
      }),
    );
    const stops = keys.map((k, i) =>
      new QueryObserver(queries, { queryKey: k, queryFn: reads[i]!, staleTime: Infinity }).subscribe(() => {}),
    );
    const refetch = (k: readonly unknown[]) => queries.refetchQueries({ queryKey: k, exact: true });
    try {
      // This result arrives after the denial, but its request predates it.
      const late = refetch(catalog);
      if (cause === "只读")
        client.call.mockResolvedValueOnce(values[0]).mockResolvedValueOnce({ id: vaultId, readOnly: true });
      if (cause === "缺确认权限")
        client.capabilities.mockResolvedValueOnce([{ name: "ledger.records.list" }, { name: preview }]);
      if (cause === "回执拒绝")
        client.readOperation.mockRejectedValueOnce(new CapabilityError("PERMISSION_DENIED", "当前主体暂时不能查回"));
      await click("重新核对删除结果");
      const deniedCount = cause === "回执拒绝" ? 2 : 1;
      const checkStopped = async () => {
        await click("重新核对删除结果");
        await rejectExits();
        await advance(30000);
        expect(client.capabilities).toHaveBeenCalledTimes(2);
        expect(client.readOperation).toHaveBeenCalledTimes(deniedCount);
        expect(activeOwner.blocksDelete("book-a", "record-a")).toBe(true);
        expect(keys.map((k) => queries.getQueryState(k)?.status)).toEqual(["success", "success", "success"]);
      };
      await checkStopped();
      await act(async () => {
        release();
        await late;
        await refetch(plugins);
        await refetch(info);
      });
      await checkStopped();
      await act(async () => {
        queries.setQueryData(catalog, values[2]);
      });
      await checkStopped();
      await act(async () => {
        await refetch(catalog);
      });
      expect(reads.map((read) => read.mock.calls.length)).toEqual([1, 1, 2]);
      expect(client.capabilities).toHaveBeenCalledTimes(3);
      expect(client.readOperation).toHaveBeenCalledTimes(deniedCount + 1);
      await click("重新核对删除结果");
      await rejectExits();
      expect(client.readOperation).toHaveBeenCalledTimes(deniedCount + 4);
      client.readOperation.mockResolvedValueOnce({ capability: batch, state: "completed" });
      await click("重新核对删除结果");
      expect(client.readOperation.mock.calls.map(([lookup]) => lookup)).toEqual(
        Array(deniedCount + 5).fill({ capability: batch, intentKey: key }),
      );
      expect(activeOwner.target()).toBeUndefined();
      for (const reason of ["vault", "window"] as const)
        expect(await checkExitParticipants({ ...localExitRequest("vault"), reason })).toBe(true);
      expect(business()).toEqual(["ledger.records.list", preview, batch]);
    } finally {
      release();
      for (const stop of stops) stop();
    }
  },
);

test("重试到期时暂缺库信息，补回同值只用完原有次数", async () => {
  const key = await loseConfirmation();
  const info = metadataKey(client.vaultId);
  const original = client.queries.getQueryData(info);
  await act(async () => client.queries.removeQueries({ queryKey: info }));
  await advance(3000);
  expect(client.readOperation).toHaveBeenCalledOnce();
  await act(async () => {
    client.queries.setQueryData(info, original);
  });
  expect(client.readOperation).toHaveBeenCalledTimes(2);
  await advance(1999);
  expect(client.readOperation).toHaveBeenCalledTimes(2);
  await advance(1);
  expect(client.readOperation).toHaveBeenCalledTimes(3);
  await advance(30000);
  expect(client.readOperation.mock.calls.map(([lookup]) => lookup)).toEqual(
    Array(4).fill({ capability: batch, intentKey: key }),
  );
  client.readOperation.mockResolvedValueOnce({ state: "completed", capability: batch });
  await click("重新核对删除结果");
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
});

test.each(["completed", "failed"])("缺失能力名的 %s 不能放行退出或解除原键保护", async (state) => {
  const key = await loseConfirmation();
  client.readOperation.mockResolvedValue({ state });
  await rejectExits();
  await click("重新核对删除结果");
  expect(activeOwner.target()?.intentKey).toBe(key);
  expect(activeOwner.blocksDelete("book-a", "record-a")).toBe(true);
  expect(document.body.textContent).not.toContain("已核实，流水已删除");
  client.readOperation.mockResolvedValueOnce({ capability: batch, state: "completed" });
  await click("重新核对删除结果");
  expect(activeOwner.target()).toBeUndefined();
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
});

test("未命中、无效输出、能力错配和超时都不能解除原键保护", async () => {
  const key = await loseConfirmation();
  client.readOperation
    .mockRejectedValueOnce(new CapabilityError("NOT_FOUND", "未找到操作"))
    .mockResolvedValueOnce({ state: "invalid-output" })
    .mockResolvedValueOnce({ state: "completed", capability: "ledger.records.create" })
    .mockImplementationOnce(() => new Promise(() => {}));
  for (let i = 0; i < 4; i++) {
    await click("重新核对删除结果");
    expect(activeOwner.target()?.intentKey).toBe(key);
    expect(activeOwner.blocksDelete("book-a", "record-a")).toBe(true);
  }
  const request = client.readOperation.mock.calls.at(-1)![1] as AbortSignal;
  await advance(5000);
  expect(request.aborted).toBe(true);
  expect(button("重新核对删除结果").disabled).toBe(false);
  client.readOperation.mockResolvedValue({ capability: batch, state: "completed" });
  await click("重新核对删除结果");
  expect(activeOwner.target()).toBeUndefined();
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
});

test.each(["预览变更", "确认删除"])("未决断连后不重挂流水页，恢复前后均拦截切库、关窗及批量%s", async (step) => {
  await showRecordsSection();
  await act(async () => document.querySelector<HTMLInputElement>('input[aria-label="选择第 1 行"]')!.click());
  await click("批量删除 1 笔");
  if (step === "确认删除") await click("预览变更");
  expect(button(step)).toBeDefined();
  client.call.mockClear();
  const key = await loseConfirmation();
  const socket = Socket.latest;
  await act(async () => {
    socket.onclose!();
    notifyLedgerConnection(client.endpoint, "reconnecting");
  });
  expect(socket.close).toHaveBeenCalledOnce();
  expect(activeOwner.blocksDelete("book-a", "record-b")).toBe(true);
  await rejectExits();
  await click(step);
  expect(document.body.textContent).toContain("请先核对待删流水的删除结果");
  expect(activeOwner.start("book-a", "record-a", "v1")).toBe(false);
  await act(async () => {
    client.queries.setQueryData(queryKey(client.vaultId, "plugins.list"), [
      { id: "ledger", desiredEnabled: true, runtimeState: "active" },
    ]);
    client.queries.setQueryData(metadataKey(client.vaultId), { id: client.vaultId, readOnly: false });
    notifyLedgerConnection(client.endpoint, "connected");
  });
  await advance(1);
  await rejectExits();
  expect(button("重新核对删除结果")).toBeDefined();
  await click(step);
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
  await click("取消");
  client.readOperation.mockResolvedValue({ capability: batch, state: "completed" });
  await click("重新核对删除结果");
  expect(client.readOperation.mock.calls.map(([lookup]) => lookup.intentKey)).toEqual([key, key, key, key, key]);
  expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true);
});

test.each(["自动", "手动"])("写后仅靠 HTTP %s查回，临时流迟到 close、帧与失败握手均不阻塞", async (mode) => {
  const plugins = queryKey(client.vaultId, "plugins.list");
  const refresh = vi.fn(async () => client.queries.getQueryData(plugins));
  const unsubscribe = new QueryObserver(client.queries, {
    queryKey: plugins,
    queryFn: refresh,
    staleTime: Infinity,
  }).subscribe(() => {});
  notifyLedgerConnection(client.endpoint, "connected");
  lostReply();
  client.readOperation.mockResolvedValue({ state: "accepted" });
  await click("删除流水");
  const first = Socket.latest;
  first.sendEvent("hello", {});
  await advance(5100);
  const key = activeOwner.target()!.intentKey;
  expect(client.readOperation).toHaveBeenCalledOnce();
  expect(first.close).toHaveBeenCalledOnce();
  const count = Socket.opened;
  Socket.failHandshake = true;
  await act(async () => {
    first.onclose!();
    first.sendEvent("resync", {});
    first.sendEvent("engine.closing", {});
  });
  expect(button("重新核对删除结果").disabled).toBe(false);
  client.readOperation.mockResolvedValue({ capability: batch, state: "completed" });
  if (mode === "自动") await advance(901);
  else await click("重新核对删除结果");
  await advance(30000);
  expect(refresh).not.toHaveBeenCalled();
  expect(Socket.opened).toBe(count);
  expect(client.readOperation.mock.calls.map(([lookup]) => lookup)).toEqual(
    Array(2).fill({ capability: batch, intentKey: key }),
  );
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
  expect(activeOwner.target()).toBeUndefined();
  for (const reason of ["vault", "window"] as const)
    expect(await checkExitParticipants({ ...localExitRequest("vault"), reason })).toBe(true);
  unsubscribe();
});

test("流水页卸载后临时断连，延迟授权也会自动重建原键复核", async () => {
  const key = await loseConfirmation();
  await render(false);
  const catalog = client.queries.getQueryData(client.catalog);
  await act(async () => {
    Socket.latest.onclose!();
    client.queries.removeQueries({ queryKey: client.catalog });
  });
  await rejectExits();
  expect(button("重新核对删除结果").disabled).toBe(false);
  await act(async () => {
    client.queries.setQueryData(client.catalog, catalog);
  });
  await advance(1);
  expect(activeOwner.target()?.intentKey).toBe(key);
  await rejectExits();
  client.readOperation.mockResolvedValue({ capability: batch, state: "completed" });
  await click("重新核对删除结果");
  expect(client.readOperation).toHaveBeenLastCalledWith({ capability: batch, intentKey: key }, expect.any(AbortSignal));
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
});

test("同库 Web Key A → B → A，B 独立操作，A 以新会话在流水页外恢复原键", async () => {
  const key = await loseConfirmation();
  await act(async () => browserSessionLifetime(client.endpoint)!.abort());
  client = connect("other");
  await render(true);
  expect(activeOwner.target()).toBeUndefined();
  expect(activeOwner.blocksDelete("book-a", "record-a")).toBe(false);
  expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true);
  await act(async () => {
    expect(activeOwner.start("book-a", "record-a", "v1")).toBe(true);
  });
  const secondKey = activeOwner.target()!.intentKey;
  expect(secondKey).not.toBe(key);
  client.call
    .mockResolvedValueOnce({ book })
    .mockResolvedValueOnce({ previewId: "p" })
    .mockResolvedValueOnce({ count: 1 });
  await advance(5000);
  expect(client.call).toHaveBeenLastCalledWith(batch, expect.anything(), {
    write: true,
    intentKey: secondKey,
    idempotencyKey: secondKey,
    signal: expect.any(AbortSignal),
  });
  expect(activeOwner.target()).toBeUndefined();
  expect(client.readOperation).not.toHaveBeenCalled();
  await act(async () => browserSessionLifetime(client.endpoint)!.abort());
  client = connect();
  client.readOperation.mockResolvedValue({ state: "accepted" });
  await render(false);
  await advance(1);
  expect(button("重新核对删除结果")).toBeDefined();
  await rejectExits();
  client.readOperation.mockResolvedValueOnce({ capability: batch, state: "completed" });
  await click("重新核对删除结果");
  expect(client.readOperation.mock.calls).toEqual(
    Array(4).fill([{ capability: batch, intentKey: key }, expect.any(AbortSignal)]),
  );
  expect(business()).toEqual([]);
  expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true);
});

test.each([-10000, 10000])("壁钟跳变 %i ms 不影响 4 秒撤销及 4999/5000 ms 边界", async (delta) => {
  const wall = Date.now();
  await leaveRecords();
  const now = vi.spyOn(Date, "now").mockReturnValue(wall + delta);
  await advance(3999);
  expect(document.body.textContent).toContain("1 秒后删除");
  await click("撤销");
  now.mockReturnValue(wall);
  await render(true);
  await leaveRecords();
  now.mockReturnValue(wall + delta);
  await advance(4998);
  expect(business()).toEqual([]);
  await advance(1);
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
  now.mockRestore();
});

test.each([-10000, 10000])("退出确认前后壁钟跳变 %i ms，取消后只续剩余一秒", async (delta) => {
  await leaveRecords();
  await advance(3999);
  const wall = Date.now();
  const now = vi.spyOn(Date, "now").mockReturnValue(wall + delta);
  let result!: Promise<boolean>;
  await act(async () => {
    result = exit("vault");
  });
  await advance(9000);
  now.mockReturnValue(wall);
  await click("取消离开");
  expect(await result).toBe(false);
  now.mockReturnValue(wall + delta);
  await advance(999);
  expect(business()).toEqual([]);
  await advance(1);
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
  now.mockRestore();
});

test("Toast 只保留 noticeId，撤销、失效和到期均立即移除活动记录", async () => {
  for (const finish of ["undo", "elapsed", "disconnect"]) {
    await render(true);
    await leaveRecords();
    const props = descriptions.at(-1)!;
    expect(Object.keys(props)).toEqual(["noticeId"]);
    const id = String(props["noticeId"]);
    expect(activeDeletionNotice(id)).toBeDefined();
    if (finish === "undo") await click("撤销");
    if (finish === "elapsed") await advance(5000);
    if (finish === "disconnect")
      await act(async () => {
        browserSessionLifetime(client.endpoint)!.abort();
      });
    expect(activeDeletionNotice(id)).toBeUndefined();
  }
});

test("宿主中止结算恢复计时，第二次结算遇并发冲突拒绝离开", async () => {
  await leaveRecords();
  const controller = new AbortController();
  let result!: Promise<boolean>;
  await act(async () => {
    result = exit("window", controller.signal);
  });
  await act(async () => {
    controller.abort();
    expect(await result).toBe(false);
  });
  await advance(1000);
  expect(document.body.textContent).toContain("4 秒后删除");
  version = "v2";
  await act(async () => {
    result = exit("vault");
  });
  await click("立即删除并离开");
  expect(await result).toBe(false);
  expect(client.call).toHaveBeenCalledTimes(2);
});

test("确认失联按同一意图查回执，不重发写入", async () => {
  await leaveRecords();
  client.call
    .mockResolvedValueOnce({ book: { revision: "r" } })
    .mockResolvedValueOnce({ previewId: "p" })
    .mockRejectedValueOnce(new TypeError("offline"));
  client.readOperation.mockResolvedValueOnce({ capability: batch, state: "completed" });
  await advance(7000);
  expect(client.readOperation).toHaveBeenCalledWith(
    { capability: batch, intentKey: client.call.mock.calls[2]![2].intentKey },
    expect.any(AbortSignal),
  );
  expect(business()).toEqual(["ledger.records.list", preview, batch]);
});
