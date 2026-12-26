import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, test, vi } from "vitest";
import {
  browserSessionLifetime,
  CapabilityError,
  EngineClient,
  EventStream,
  createPlanIntentId,
  createRequestId,
  invalidateForEvent,
  invalidateVaultQueries,
  queryKey,
  randomUuidV4,
} from "../src/index.js";

const endpoint = { baseUrl: "http://127.0.0.1:1", host: { kind: "desktop" as const, token: "t" }, vaultId: "vault-a" };
const browserEndpoint = {
  baseUrl: "http://192.168.1.2:8080",
  vaultId: endpoint.vaultId,
  host: { kind: "browser" as const, sessionId: "session", draftScopeId: "scope", generation: "generation" },
};

describe("工作台 ID", () => {
  test("原生 randomUUID 可用时生成业务 UUID 和普通请求 ID", () => {
    const nativeId = "350df30a-8ffb-4016-a6b1-070a67e5ac71";
    const webCrypto = { randomUUID: vi.fn(() => nativeId), getRandomValues: vi.fn() };
    vi.stubGlobal("crypto", webCrypto);
    try {
      expect(randomUuidV4()).toBe(nativeId);
      expect(createPlanIntentId()).toBe(nativeId);
      expect(createRequestId()).toBe(nativeId);
      expect(webCrypto.randomUUID.mock.contexts).toEqual([webCrypto, webCrypto, webCrypto]);
      expect(webCrypto.getRandomValues).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test.each([
    [0x00, "00000000-0000-4000-8000-000000000000"],
    [0x12, "12121212-1212-4212-9212-121212121212"],
    [0xa5, "a5a5a5a5-a5a5-45a5-a5a5-a5a5a5a5a5a5"],
    [0xff, "ffffffff-ffff-4fff-bfff-ffffffffffff"],
  ])("普通 HTTP 生成 UUID v4 时只覆盖版本与变体位（输入字节 %i）", (byte, expected) => {
    vi.stubGlobal("crypto", { getRandomValues: (bytes: Uint8Array) => bytes.fill(byte) });
    try {
      expect(randomUuidV4()).toBe(expected);
      expect(createPlanIntentId()).toBe(expected);
      expect(createRequestId()).toBe(byte.toString(16).padStart(2, "0").repeat(16));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("EngineClient", () => {
  test("布局意图只采用当前授权、当前代次的显式发现标记", async () => {
    const update = [{ name: "home.dashboard.update" }];
    const reply = (flag: string, allowed = true) =>
      Response.json(allowed ? update : [], { headers: { "x-huhu-dashboard-intent": flag } });
    let finish!: (response: Response) => void;
    const request = vi.fn(async () => reply("1"));
    const client = new EngineClient(endpoint, request);
    const signal = new AbortController().signal;
    const read = () => client.capabilities(signal);
    await read();
    expect(client.dashboardIntentSupported()).toBe(true);
    request.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const pending = read();
    request.mockResolvedValueOnce(reply("0"));
    await read();
    finish(reply("1"));
    await pending;
    expect(client.dashboardIntentSupported()).toBe(false);
    for (const response of [reply("1", false), reply("?"), Response.json(update)]) {
      request.mockResolvedValueOnce(response);
      await read();
      expect(client.dashboardIntentSupported()).toBeUndefined();
    }
    await read();
    client.resetDiscovery();
    expect(client.dashboardIntentSupported()).toBeUndefined();
  });
  test.each([
    [endpoint, "Bearer t"],
    [browserEndpoint, null],
  ] as const)("按当前入口发现能力，使用对应凭据", async (entry, authorization) => {
    const request = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      Response.json([{ name: "notes.list" }]),
    );
    const client = new EngineClient(entry, request);
    const signal = new AbortController().signal;
    expect(await client.capabilities(signal)).toEqual([{ name: "notes.list" }]);
    const [url, init] = request.mock.calls[0]!;
    expect(url).toBe(`${entry.baseUrl}/api/v1/capabilities?view=names`);
    expect(new Headers(init?.headers).get("authorization")).toBe(authorization);
    expect(init?.signal?.aborted).toBe(false);
    request.mockResolvedValueOnce(Response.json([{ id: "not-a-capability-name" }]));
    await expect(client.capabilities(signal)).rejects.toThrow("无效的能力目录");
  });

  test("重登后用当前 cookie 查询原意图或操作 ID，失效后冻结查询", async () => {
    const endpoint = { ...browserEndpoint };
    const request = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      Response.json({ ok: true, data: { state: "completed" } }),
    );
    const client = new EngineClient(endpoint, request);
    await expect(client.readOperation({ capability: "tasks.create", intentKey: "previous-write" })).resolves.toEqual({
      state: "completed",
    });
    const [url, init] = request.mock.calls[0]!;
    expect(String(url)).toBe(endpoint.baseUrl + "/api/v1/operations?capability=tasks.create&intentKey=previous-write");
    expect(new Headers(init?.headers).has("authorization")).toBe(false);
    const lookup = { operationId: "1ecd751c-38f9-44d7-afee-cbd1e2978c62" };
    request.mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect(client.readOperation(lookup)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(String(request.mock.calls[1]![0])).toBe(
      endpoint.baseUrl + "/api/v1/operations?operationId=" + lookup.operationId,
    );
    await expect(client.readOperation(lookup)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(request).toHaveBeenCalledTimes(2);
  });

  test("浏览器能力发现返回 401 时冻结该会话，之后的业务写入不会发出", async () => {
    const entry = { ...browserEndpoint };
    const lifetime = browserSessionLifetime(entry)!;
    const request = vi.fn(async () => new Response(null, { status: 401 }));
    const client = new EngineClient(entry, request);
    await expect(client.capabilities(new AbortController().signal)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(lifetime.signal.aborted).toBe(true);
    await expect(client.call("tasks.create", {}, { write: true })).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(request).toHaveBeenCalledTimes(1);
  });

  test("成功返回 data；写入带幂等键；业务错误抛 CapabilityError", async () => {
    const calls: { body: Record<string, unknown> }[] = [];
    const f = vi.fn(async (_u: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      calls.push({ body });
      return new Response(
        JSON.stringify(
          body["capability"] === "bad"
            ? { ok: false, error: { code: "NOT_FOUND", message: "没了", retryable: false } }
            : { ok: true, data: { n: 1 } },
        ),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const c = new EngineClient(endpoint, f);
    expect(await c.call("x.read")).toEqual({ n: 1 });
    expect(calls[0]?.body["idempotencyKey"]).toBeUndefined();
    await c.call("x.write", {}, { write: true });
    expect(calls[1]?.body["idempotencyKey"]).toBeTypeOf("string");
    await c.call("x.write", {}, { write: true, intentKey: "stable-plan-intent" });
    expect(calls[2]?.body["intentKey"]).toBe("stable-plan-intent");
    await expect(c.call("bad")).rejects.toMatchObject({ name: "CapabilityError", code: "NOT_FOUND" });
    expect(CapabilityError).toBeDefined();
  });
  test("429 错误保留重试间隔、错误码和原始详情，目录和回执也能解码", async () => {
    const error = {
      code: "INTERNAL",
      message: "过载",
      retryable: true,
      details: { retryAfterMs: 1300, outcome: "rejected" },
    };
    const c = new EngineClient(endpoint, async () =>
      Response.json({ ok: false, error }, { status: 429, headers: { "Retry-After": "2" } }),
    );
    for (const run of [
      () => c.call("x", {}, { write: true }),
      () => c.capabilities(new AbortController().signal),
      () => c.readOperation({ capability: "x", intentKey: "original" }),
    ]) {
      await expect(run()).rejects.toMatchObject({ ...error, retryAfterMs: 1300 });
    }
  });
  test.each([400, 413, 429, 502])("HTTP %i 非 JSON 也有明确错误与写入状态", async (status) => {
    const c = new EngineClient(
      endpoint,
      async () => new Response("not-json", { status, headers: status === 429 ? { "Retry-After": "3" } : {} }),
    );
    await expect(c.call("write", {}, { write: true })).rejects.toMatchObject({
      code: expect.any(String),
      message: expect.any(String),
      retryable: status === 429,
      details: { outcome: status === 502 ? "unknown" : "rejected" },
      ...(status === 429 && { retryAfterMs: 3000 }),
    });
  });
  test("一次性上传回包损坏后保留原句柄，不能自动重发", async () => {
    const request = vi.fn(async () => new Response("gateway", { status: 502 }));
    const client = new EngineClient({ ...browserEndpoint }, request);
    await expect(
      client.uploadBrowserTransfer("original", new File(["ZIP"], "payload.zip"), new AbortController().signal),
    ).rejects.toMatchObject({
      code: "INTERNAL",
      retryable: false,
      details: { outcome: "unknown", handle: "original" },
    });
    expect(request).toHaveBeenCalledOnce();
  });
  test.each(["rejected", "unknown", "invalid"])("401 立即冻结会话但不丢失写入证据 %s", async (outcome) => {
    const endpoint = { ...browserEndpoint };
    const lifetime = browserSessionLifetime(endpoint)!;
    const request = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const response = new Response("", { status: 401 });
      vi.spyOn(response, "json").mockImplementation(async () => {
        expect(lifetime.signal.aborted).toBe(true);
        expect(init?.signal?.aborted).toBe(false);
        if (outcome === "invalid") throw new SyntaxError();
        return {
          ok: false,
          error: { code: "PERMISSION_DENIED", message: "撤权", retryable: false, details: { outcome } },
        };
      });
      return response;
    });
    const client = new EngineClient(endpoint, request);
    await expect(client.call("save", {}, { write: true })).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
      details: { outcome: outcome === "invalid" ? "unknown" : outcome },
    });
    await expect(client.call("save", {}, { write: true })).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(request).toHaveBeenCalledOnce();
  });
  test("401 → UNAUTHENTICATED", async () => {
    const c = new EngineClient(endpoint, (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch);
    await expect(c.call("x")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  test("响应体截断时只有写入报告结果未知", async () => {
    const c = new EngineClient(endpoint, async () => new Response('{"ok":'));
    const error = { code: "INTERNAL", message: "引擎返回了无法解析的响应（HTTP 200）" };
    await expect(c.call("x.write", {}, { write: true })).rejects.toMatchObject({
      ...error,
      details: { outcome: "unknown" },
    });
    await expect(c.call("x.read")).rejects.toMatchObject({ ...error, details: undefined });
  });

  test.each([{ correlationId: "failed-write" }, { correlationId: "pending-write", outcome: "unknown" }])(
    "已解码的写失败保留 Engine details %j",
    async (details) => {
      const c = new EngineClient(endpoint, async () =>
        Response.json({ ok: false, error: { code: "INTERNAL", message: "写入失败", details } }),
      );
      await expect(c.call("x.write", {}, { write: true })).rejects.toMatchObject({
        code: "INTERNAL",
        message: "写入失败",
        details,
      });
    },
  );

  test("普通 HTTP 生成请求 ID，重试同一次写入可带回原键", async () => {
    const source = crypto;
    const calls: { requestId: string; idempotencyKey?: string }[] = [];
    vi.stubGlobal("crypto", { getRandomValues: source.getRandomValues.bind(source) });
    try {
      const c = new EngineClient(endpoint, async (_url, init) => {
        calls.push(JSON.parse(String(init?.body)) as (typeof calls)[number]);
        return Response.json({ ok: true, data: {} });
      });
      const idempotencyKey = createRequestId();
      expect(idempotencyKey).toMatch(/^[0-9a-f]{32}$/);
      await c.call("x.write", {}, { write: true, idempotencyKey });
      await c.call("x.write", {}, { write: true, idempotencyKey });
      expect(calls.map((call) => call.idempotencyKey)).toEqual([idempotencyKey, idempotencyKey]);
      expect(calls.every((call) => /^[0-9a-f]{32}$/.test(call.requestId))).toBe(true);
      expect(calls[0]?.requestId).not.toBe(calls[1]?.requestId);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

class FakeWS {
  static instances: FakeWS[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(
    public url: string,
    public protocols?: string[],
  ) {
    FakeWS.instances.push(this);
  }
  close() {
    this.onclose?.();
  }
}

describe("EventStream", () => {
  test("A17 手动重连沿用原水印，重复点按、定时器和卸载不会再建事件流", () => {
    vi.useFakeTimers();
    FakeWS.instances = [];
    const stream = new EventStream(browserEndpoint, {
      WebSocketImpl: FakeWS as never,
      onEvent: () => {},
      onResync: () => {},
      backoffMs: () => 1_000,
    });
    try {
      stream.start();
      const first = FakeWS.instances[0]!;
      stream.retryNow();
      expect(FakeWS.instances).toHaveLength(1);
      first.onmessage?.({ data: JSON.stringify({ type: "hello", epoch: "e1", seq: 7 }) });
      first.close();
      stream.retryNow();
      stream.retryNow();
      vi.advanceTimersByTime(1000);
      expect(FakeWS.instances).toHaveLength(2);
      const resumed = FakeWS.instances[1]!;
      expect(new URL(resumed.url).searchParams.get("lastSeq")).toBe("7");
      expect(new URL(resumed.url).searchParams.get("epoch")).toBe("e1");
      resumed.close();
      stream.close();
      stream.retryNow();
      vi.advanceTimersByTime(1000);
      expect(FakeWS.instances).toHaveLength(2);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      stream.close();
      vi.useRealTimers();
    }
  });

  test.each([
    ["a", 8, "history-gap", true],
    ["a", 3, "history-gap", false],
    ["a", 8, undefined, false],
    ["b", 8, "history-gap", false],
    ["a", 4.5, "history-gap", false],
  ] as const)("历史缺口必须同代向前 %s %s %s", (epoch, seq, reason, valid) => {
    FakeWS.instances = [];
    const onResync = vi.fn();
    const stream = new EventStream(endpoint, { WebSocketImpl: FakeWS as never, onEvent: () => {}, onResync });
    stream.start();
    try {
      const ws = FakeWS.instances[0]!;
      ws.onmessage?.({ data: JSON.stringify({ type: "hello", epoch: "a", seq: 3 }) });
      ws.onmessage?.({ data: JSON.stringify({ type: "resync", epoch, seq, reason }) });
      expect(onResync.mock.calls).toEqual([valid ? [{ epoch, seq }] : []]);
    } finally {
      stream.close();
    }
  });
  test("重连通知中同步关闭事件流，不再安排重连定时器", () => {
    vi.useFakeTimers();
    FakeWS.instances = [];
    const stream = new EventStream(endpoint, {
      WebSocketImpl: FakeWS as never,
      onEvent: () => {},
      onResync: () => {},
      onState(state) {
        if (state === "reconnecting") stream.close();
      },
    });
    try {
      stream.start();
      FakeWS.instances[0]!.onclose?.();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      stream.close();
      vi.useRealTimers();
    }
  });

  test("浏览器事件流使用同源 cookie 建连", () => {
    FakeWS.instances = [];
    const stream = new EventStream(browserEndpoint, {
      onEvent: () => {},
      onResync: () => {},
      WebSocketImpl: FakeWS as never,
    });
    stream.start();
    try {
      expect(FakeWS.instances[0]?.url).toBe("ws://192.168.1.2:8080/ws/events");
      expect(FakeWS.instances[0]?.protocols).toBeUndefined();
    } finally {
      stream.close();
    }
  });

  test("丢弃其他 Vault 的事件；重连带 lastSeq/epoch；resync 触发回调", async () => {
    FakeWS.instances = [];
    const events: unknown[] = [];
    let resyncs = 0;
    const s = new EventStream(endpoint, {
      onEvent: (e) => events.push(e),
      onResync: () => resyncs++,
      WebSocketImpl: FakeWS as never,
      backoffMs: () => 1,
    });
    s.start();
    const ws = FakeWS.instances[0] as FakeWS;
    expect(ws.protocols).toEqual(["bearer.t"]);
    ws.onopen?.();
    ws.onmessage?.({ data: JSON.stringify({ type: "hello", seq: 0, epoch: "e1" }) });
    ws.onmessage?.({ data: JSON.stringify({ type: "entity.changed", seq: 1, vaultId: "vault-a", payload: {} }) });
    ws.onmessage?.({ data: JSON.stringify({ type: "entity.changed", seq: 2, vaultId: "vault-OTHER", payload: {} }) });
    expect(events).toHaveLength(1);
    ws.onclose?.();
    await new Promise((r) => setTimeout(r, 20));
    const ws2 = FakeWS.instances[1] as FakeWS;
    expect(ws2.url).toContain("lastSeq=2");
    expect(ws2.url).toContain("epoch=e1");
    ws2.onmessage?.({ data: JSON.stringify({ type: "resync", seq: 9, epoch: "e2" }) });
    expect(resyncs).toBe(1);
    s.close();
    const n = FakeWS.instances.length;
    await new Promise((r) => setTimeout(r, 20));
    expect(FakeWS.instances.length).toBe(n); // 关闭后不再重连
  });
});

const fileChanged = {
  type: "vault.fileChanged",
  payload: { path: ".huhu/tasks/items/task.md", change: "modified" },
} as const;

function watchVersion<T>(qc: QueryClient, key: ReturnType<typeof queryKey>, read: () => T, cached = true) {
  const requests: { version: T; signal: AbortSignal; finish(): void; fail(): void }[] = [];
  if (cached) qc.setQueryData(key, read());
  const observer = new QueryObserver(qc, {
    queryKey: key,
    staleTime: Infinity,
    queryFn: ({ signal }) => {
      const version = read();
      return new Promise<T>((resolve, reject) => {
        requests.push({
          version,
          signal,
          finish: () => resolve(version),
          fail: () => reject(new Error("Engine read failed")),
        });
      });
    },
  });
  const stop = observer.subscribe(() => {});
  return { requests, observer, stop };
}

describe("查询失效", () => {
  test("账本总览随统一计划刷新，财务笔记随 Notes 状态刷新，只影响当前 Vault", async () => {
    const qc = new QueryClient();
    try {
      const overview = (vaultId: string) => queryKey(vaultId, "ledger.overview.activity", { bookId: "book" });
      const references = (vaultId: string) =>
        queryKey(vaultId, "ledger.references.list", { bookId: "book", owner: { kind: "book" } });
      for (const vaultId of ["vault-a", "vault-b"]) {
        qc.setQueryData(overview(vaultId), {});
        qc.setQueryData(references(vaultId), {});
      }
      await invalidateForEvent(qc, "vault-a", {
        type: "entity.changed",
        payload: { kind: "automation-plan", id: "plan", op: "updated", sourcePlugin: "ledger" },
      });
      expect(qc.getQueryState(overview("vault-a"))?.isInvalidated).toBe(true);
      expect(qc.getQueryState(references("vault-a"))?.isInvalidated).toBe(false);
      await invalidateForEvent(qc, "vault-a", {
        type: "plugin.stateChanged",
        payload: { id: "notes", state: "disabled" },
      });
      expect(qc.getQueryState(references("vault-a"))?.isInvalidated).toBe(true);
      expect(qc.getQueryState(overview("vault-b"))?.isInvalidated).toBe(false);
      expect(qc.getQueryState(references("vault-b"))?.isInvalidated).toBe(false);
    } finally {
      qc.clear();
    }
  });

  test("原生会话身份确认后，正在读取的历史列表随后重查并恢复资格", async () => {
    const qc = new QueryClient();
    let childConfirmed = false;
    const historyKey = queryKey("vault-a", "homecli.history.local.list", {
      spaceId: "space",
      query: "parent",
      offset: 0,
    });
    const history = watchVersion(qc, historyKey, () => Number(childConfirmed));
    const sessionsKey = queryKey("vault-a", "homecli.sessions.list", { spaceId: "space" });
    const otherVault = queryKey("vault-b", "homecli.history.local.list", { spaceId: "space" });
    const transcript = queryKey("vault-a", "homecli.history.local.read", { historyId: "parent" });
    for (const key of [sessionsKey, otherVault, transcript]) qc.setQueryData(key, {});
    try {
      const oldRead = history.observer.refetch();
      expect(history.requests.map(({ version }) => version)).toEqual([0]);
      childConfirmed = true;
      const refreshed = invalidateForEvent(qc, "vault-a", {
        type: "entity.changed",
        payload: { kind: "homecli-session", id: "child", op: "updated" },
      });
      expect(history.requests[0]?.signal.aborted).toBe(false);
      history.requests[0]?.finish();
      await oldRead;
      await expect.poll(() => history.requests.map(({ version }) => version)).toEqual([0, 1]);
      history.requests[1]?.finish();
      await refreshed;
      expect(history.observer.getCurrentResult().data).toBe(1);
      expect(qc.getQueryState(sessionsKey)?.isInvalidated).toBe(true);
      expect(qc.getQueryState(otherVault)?.isInvalidated).toBe(false);
      expect(qc.getQueryState(transcript)?.isInvalidated).toBe(false);
    } finally {
      history.stop();
      qc.clear();
    }
  });

  test.each([
    {
      source: "工具权限",
      event: { type: "entity.changed", payload: { kind: "tool-access", id: "policy", op: "updated" } } as const,
      capabilities: ["gateway.get", "capabilities.list"],
    },
    {
      source: "插件状态",
      event: { type: "plugin.stateChanged", payload: { id: "tasks", state: "disabled" } } as const,
      capabilities: ["plugins.list", "capabilities.list", "capabilities.discovered"],
    },
  ])("$source变化立即重查权限，首页和健康汇总继续合并", async ({ event, capabilities }) => {
    const qc = new QueryClient();
    let version = 0;
    const permissions = capabilities.map((capability) =>
      watchVersion(qc, queryKey("vault-a", capability), () => version),
    );
    const summaries = ["home.summary", "health.run"].map((capability) =>
      watchVersion(qc, queryKey("vault-a", capability), () => version),
    );
    const watched = [...permissions, ...summaries];
    try {
      version = 1;
      const reads = watched.map(({ observer }) => observer.refetch());
      version = 2;
      const refresh = invalidateForEvent(qc, "vault-a", event);
      for (const { requests } of permissions) {
        expect(requests.map(({ version }) => version)).toEqual([1, 2]);
        expect(requests[0]?.signal.aborted).toBe(true);
      }
      for (const { requests } of summaries) {
        expect(requests).toHaveLength(1);
        expect(requests[0]?.signal.aborted).toBe(false);
      }
      for (const { requests } of watched) requests[0]?.finish();
      for (const { requests, observer } of permissions) {
        expect(observer.getCurrentResult().data).toBe(0);
        requests[1]?.finish();
      }
      for (const { requests } of summaries) {
        await expect.poll(() => requests.map(({ version }) => version)).toEqual([1, 2]);
        requests[1]?.finish();
      }
      await Promise.all([...reads, refresh]);
      for (const { requests, observer } of watched) {
        expect(requests).toHaveLength(2);
        expect(observer.getCurrentResult().data).toBe(2);
      }
    } finally {
      for (const { stop } of watched) stop();
      qc.clear();
    }
  });

  test.each(["首轮", "后继轮"] as const)("%s请求在途时中止作用域只结束等待", async (phase) => {
    const qc = new QueryClient();
    const scope = new AbortController();
    let version = 0;
    const { requests, observer, stop } = watchVersion(qc, queryKey("vault-a", "tasks.list"), () => version);
    try {
      version = 1;
      const first = invalidateForEvent(qc, "vault-a", fileChanged, scope.signal);
      version = 2;
      const next = invalidateForEvent(qc, "vault-a", fileChanged, scope.signal);
      if (phase === "后继轮") {
        requests[0]?.finish();
        await expect.poll(() => requests).toHaveLength(2);
        version = 3;
      }
      const queued = invalidateForEvent(qc, "vault-a", fileChanged, scope.signal);
      const finished = vi.fn();
      const waited = Promise.all([first, next, queued]).then(finished);
      scope.abort();
      await expect.poll(() => finished.mock.calls.length).toBe(1);
      const running = requests.at(-1);
      expect(running?.signal.aborted).toBe(false);
      expect(observer.getCurrentResult().fetchStatus).toBe("fetching");
      running?.finish();
      await waited;
      await expect.poll(() => observer.getCurrentResult().data).toBe(phase === "首轮" ? 1 : 2);
      expect(requests).toHaveLength(phase === "首轮" ? 1 : 2);
    } finally {
      scope.abort();
      stop();
      qc.clear();
    }
  });

  test("中止一个作用域仍保留另一个作用域请求的补刷", async () => {
    const qc = new QueryClient();
    const stopped = new AbortController();
    const live = new AbortController();
    let version = 0;
    const { requests, observer, stop } = watchVersion(qc, queryKey("vault-a", "tasks.list"), () => version);
    try {
      version = 1;
      const active = invalidateForEvent(qc, "vault-a", fileChanged, stopped.signal);
      version = 2;
      const cancelled = invalidateForEvent(qc, "vault-a", fileChanged, stopped.signal);
      version = 3;
      const kept = invalidateForEvent(qc, "vault-a", fileChanged, live.signal);
      stopped.abort();
      expect(requests[0]?.signal.aborted).toBe(false);
      requests[0]?.finish();
      await expect.poll(() => requests.map(({ version }) => version)).toEqual([1, 3]);
      requests[1]?.finish();
      await Promise.all([active, cancelled, kept]);
      expect(observer.getCurrentResult().data).toBe(3);
    } finally {
      stopped.abort();
      live.abort();
      stop();
      qc.clear();
    }
  });

  test("1,000 个文件事件只触发在途查询和一次后继刷新，返回最后一个版本", async () => {
    const qc = new QueryClient();
    const key = queryKey("vault-a", "tasks.list");
    let version = 0;
    const { requests, observer, stop } = watchVersion(qc, key, () => version);
    try {
      const refreshes = Array.from({ length: 1_000 }, (_, i) => {
        version++;
        return invalidateForEvent(qc, "vault-a", {
          type: "vault.fileChanged",
          payload: { path: `.huhu/tasks/items/${i}.md`, change: "modified" },
        });
      });
      expect(requests).toHaveLength(1);
      expect(requests[0]?.version).toBe(1);
      expect(requests[0]?.signal.aborted).toBe(false);
      requests[0]?.finish();
      await expect.poll(() => requests.map((request) => request.version)).toEqual([1, 1_000]);
      requests[1]?.finish();
      await Promise.all(refreshes);
      expect(observer.getCurrentResult().data).toBe(1_000);
      expect(requests).toHaveLength(2);
    } finally {
      stop();
      qc.clear();
    }
  });

  test.each([
    ["tasks.list", fileChanged],
    [
      "ssh.workspace.runs.list",
      { type: "entity.changed", payload: { kind: "ssh-workspace-run", id: "run-1", op: "updated" } },
    ],
  ] as const)("冷加载期间的变更会触发 %s 后继刷新", async (capability, event) => {
    const qc = new QueryClient();
    let version = 1;
    const { requests, observer, stop } = watchVersion(qc, queryKey("vault-a", capability), () => version, false);
    try {
      expect(observer.getCurrentResult().data).toBeUndefined();
      expect(requests).toHaveLength(1);
      version = 2;
      const refresh = invalidateForEvent(qc, "vault-a", event);
      expect(requests).toHaveLength(1);
      requests[0]?.finish();
      await expect.poll(() => requests.map((request) => request.version)).toEqual([1, 2]);
      requests[1]?.finish();
      await refresh;
      expect(observer.getCurrentResult().data).toBe(2);
    } finally {
      stop();
      qc.clear();
    }
  });

  test("观察者停用时保留失效标记，启用后读取最新版本", async () => {
    const qc = new QueryClient();
    const key = queryKey("vault-a", "tasks.list");
    let version = 0;
    const { requests, observer, stop } = watchVersion(qc, key, () => version);
    try {
      version = 1;
      const active = invalidateForEvent(qc, "vault-a", fileChanged);
      observer.setOptions({ ...observer.options, enabled: false });
      version = 2;
      const queued = invalidateForEvent(qc, "vault-a", fileChanged);
      requests[0]?.finish();
      await Promise.all([active, queued]);
      expect(requests).toHaveLength(1);
      expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
      observer.setOptions({ ...observer.options, enabled: true });
      await expect.poll(() => requests.map((request) => request.version)).toEqual([1, 2]);
      requests[1]?.finish();
      await expect.poll(() => observer.getCurrentResult().data).toBe(2);
    } finally {
      stop();
      qc.clear();
    }
  });

  test("已移除查询的补刷不影响同键的新缓存", async () => {
    const qc = new QueryClient();
    const key = queryKey("vault-a", "tasks.list");
    const previous = watchVersion(qc, key, () => 1);
    try {
      const active = invalidateForEvent(qc, "vault-a", fileChanged);
      const queued = invalidateForEvent(qc, "vault-a", fileChanged);
      qc.removeQueries({ queryKey: key, exact: true });
      const replacement = watchVersion(qc, key, () => 2);
      try {
        await Promise.all([active, queued]);
        expect(previous.requests).toHaveLength(1);
        expect(previous.requests[0]?.signal.aborted).toBe(true);
        expect(replacement.requests).toHaveLength(0);
        expect(qc.getQueryState(key)?.isInvalidated).toBe(false);
        expect(replacement.observer.getCurrentResult().data).toBe(2);
      } finally {
        replacement.stop();
      }
    } finally {
      previous.stop();
      qc.clear();
    }
  });

  test.each(["请求失败", "主动取消"] as const)("%s后补刷，补刷在途时的新事件仍可刷新到最后版本", async (outcome) => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const key = queryKey("vault-a", "tasks.list");
    let version = 0;
    const { requests, observer, stop } = watchVersion(qc, key, () => version);
    try {
      version = 1;
      const first = invalidateForEvent(qc, "vault-a", fileChanged);
      version = 2;
      const second = invalidateForEvent(qc, "vault-a", fileChanged);
      if (outcome === "请求失败") requests[0]?.fail();
      else {
        await qc.cancelQueries({ queryKey: key, exact: true });
        expect(requests[0]?.signal.aborted).toBe(true);
      }
      await expect.poll(() => requests.map((request) => request.version)).toEqual([1, 2]);
      version = 3;
      const third = invalidateForEvent(qc, "vault-a", fileChanged);
      expect(requests).toHaveLength(2);
      requests[1]?.finish();
      await expect.poll(() => requests.map((request) => request.version)).toEqual([1, 2, 3]);
      requests[2]?.finish();
      await Promise.all([first, second, third]);
      expect(observer.getCurrentResult().data).toBe(3);
      expect(requests).toHaveLength(3);
    } finally {
      stop();
      qc.clear();
    }
  });

  test("一个在途查询无法阻塞其他查询键或 Vault", async () => {
    const qc = new QueryClient();
    let version = 0;
    const first = watchVersion(qc, queryKey("vault-a", "tasks.list", { group: "a" }), () => version);
    const second = watchVersion(qc, queryKey("vault-a", "tasks.list", { group: "b" }), () => version);
    const otherVault = watchVersion(qc, queryKey("vault-b", "tasks.list", { group: "a" }), () => version);
    try {
      version = 1;
      const active = invalidateForEvent(qc, "vault-a", fileChanged);
      version = 2;
      const queued = invalidateForEvent(qc, "vault-a", fileChanged);
      expect(otherVault.requests).toHaveLength(0);
      const unrelated = invalidateForEvent(qc, "vault-b", fileChanged);
      expect(first.requests).toHaveLength(1);
      expect(second.requests).toHaveLength(1);
      expect(otherVault.requests).toHaveLength(1);
      first.requests[0]?.finish();
      otherVault.requests[0]?.finish();
      await unrelated;
      await expect.poll(() => first.requests.map((request) => request.version)).toEqual([1, 2]);
      expect(otherVault.observer.getCurrentResult().data).toBe(2);
      expect(second.requests).toHaveLength(1);
      first.requests[1]?.finish();
      second.requests[0]?.finish();
      await expect.poll(() => second.requests.map((request) => request.version)).toEqual([1, 2]);
      second.requests[1]?.finish();
      await Promise.all([active, queued]);
      expect(second.observer.getCurrentResult().data).toBe(2);
    } finally {
      first.stop();
      second.stop();
      otherVault.stop();
      qc.clear();
    }
  });

  test.each(["退出", "卸载"] as const)("%s 后撤销请求且清理补刷", async (reason) => {
    const qc = new QueryClient();
    const key = queryKey("vault-a", "tasks.list");
    const scope = new AbortController();
    const { requests, stop } = watchVersion(qc, key, () => 0);
    try {
      const active = invalidateForEvent(qc, "vault-a", fileChanged, scope.signal);
      const queued = invalidateForEvent(qc, "vault-a", fileChanged, scope.signal);
      if (reason === "退出") {
        scope.abort();
        await queued;
        await qc.cancelQueries({ queryKey: key });
      } else {
        stop();
      }
      await Promise.all([active, queued]);
      expect(requests).toHaveLength(1);
      expect(requests[0]?.signal.aborted).toBe(true);
    } finally {
      scope.abort();
      stop();
      qc.clear();
    }
  });

  test("保险箱锁定立即清除敏感查询，已排队的补刷不会恢复缓存", async () => {
    const qc = new QueryClient();
    const key = queryKey("vault-a", "safe.entries.list");
    const otherVaultKey = queryKey("vault-b", "safe.entries.list");
    const scope = new AbortController();
    const { requests, stop } = watchVersion(qc, key, () => 1);
    qc.setQueryData(otherVaultKey, 2);
    try {
      const active = invalidateVaultQueries(qc, "vault-a", scope.signal);
      const queued = invalidateVaultQueries(qc, "vault-a", scope.signal);
      const locked = invalidateForEvent(qc, "vault-a", { type: "safe.locked", payload: {} }, scope.signal);
      expect(qc.getQueryData(key)).toBeUndefined();
      expect(qc.getQueryData(otherVaultKey)).toBe(2);
      await Promise.all([active, queued, locked]);
      expect(qc.getQueryData(key)).toBeUndefined();
      expect(requests).toHaveLength(1);
      expect(requests[0]?.signal.aborted).toBe(true);
    } finally {
      scope.abort();
      stop();
      qc.clear();
    }
  });

  test("entity.changed(task) 刷新同 Vault 的任务、计划及扫描预览", async () => {
    const qc = new QueryClient();
    qc.setQueryData(queryKey("vault-a", "tasks.list"), []);
    const graph = queryKey("vault-a", "tasks.dependencies.graph");
    const receipt = queryKey("vault-a", "tasks.dispatch.read", { taskId: "task-1", dispatchId: "dispatch-1" });
    qc.setQueryData(graph, { graphVersion: "old", edges: [] });
    qc.setQueryData(receipt, { dispatchId: "dispatch-1" });
    qc.setQueryData(queryKey("vault-a", "automations.plans.list"), []);
    qc.setQueryData(queryKey("vault-a", "automations.plans.preview"), []);
    qc.setQueryData(queryKey("vault-b", "automations.plans.preview"), []);
    qc.setQueryData(queryKey("vault-a", "notes.list"), []);
    qc.setQueryData(queryKey("vault-b", "tasks.list"), []);
    await invalidateForEvent(qc, "vault-a", {
      type: "entity.changed",
      payload: { kind: "task", id: "task-1", op: "updated" },
    });
    expect(qc.getQueryState(queryKey("vault-a", "tasks.list"))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(graph)?.isInvalidated).toBe(true);
    expect(qc.getQueryState(receipt)?.isInvalidated).toBe(true);
    expect(qc.getQueryState(queryKey("vault-a", "automations.plans.list"))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(queryKey("vault-a", "automations.plans.preview"))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(queryKey("vault-b", "automations.plans.preview"))?.isInvalidated).toBe(false);
    expect(qc.getQueryState(queryKey("vault-a", "notes.list"))?.isInvalidated).toBe(false);
    expect(qc.getQueryState(queryKey("vault-b", "tasks.list"))?.isInvalidated).toBe(false);
  });

  test("分类变更刷新同 Vault 的分类树、任务列表和任务详情", async () => {
    const qc = new QueryClient();
    const affected = [
      queryKey("vault-a", "tasks.folders.list"),
      queryKey("vault-a", "tasks.list"),
      queryKey("vault-a", "tasks.read", { id: "task-1" }),
    ];
    const other = [queryKey("vault-b", "tasks.folders.list"), queryKey("vault-a", "notes.list")];
    for (const key of [...affected, ...other]) qc.setQueryData(key, []);
    await invalidateForEvent(qc, "vault-a", {
      type: "entity.changed",
      payload: { kind: "task-folder", id: "folder-1", op: "updated" },
    });
    for (const key of affected) expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
    for (const key of other) expect(qc.getQueryState(key)?.isInvalidated).toBe(false);
  });

  test("Agent 目录变动刷新当前 Vault 的计划可用性与提供者，运行历史保持缓存", async () => {
    const qc = new QueryClient();
    const affected = [
      "homecli.runtime.settings.get",
      "homecli.runtime.catalog.detect",
      "automations.plans.list",
      "automations.plans.read",
      "automations.plans.actions",
    ];
    const unrelated = ["automations.plans.history", "homecli.sessions.list"];
    for (const vault of ["vault-a", "vault-b"]) {
      for (const name of [...affected, ...unrelated]) qc.setQueryData(queryKey(vault, name), {});
    }
    await invalidateForEvent(qc, "vault-a", {
      type: "entity.changed",
      payload: { kind: "homecli-catalog", id: "providers", op: "updated" },
    });
    for (const name of affected) {
      expect(qc.getQueryState(queryKey("vault-a", name))?.isInvalidated).toBe(true);
      expect(qc.getQueryState(queryKey("vault-b", name))?.isInvalidated).toBe(false);
    }
    for (const name of unrelated) expect(qc.getQueryState(queryKey("vault-a", name))?.isInvalidated).toBe(false);
    qc.clear();
  });

  test("效果写入只重读原计划、原发生及来源列表，另一计划的详情保留", async () => {
    const qc = new QueryClient();
    const keys = [
      queryKey("v", "automations.plans.readOccurrence", { occurrenceId: "a" }),
      queryKey("v", "automations.plans.readOccurrence", { occurrenceId: "b" }),
      queryKey("v", "automations.plans.read", { planId: "first" }),
      queryKey("v", "automations.plans.history", { planId: "second" }),
      queryKey("v", "automations.plans.list", { sourcePlugin: "tasks" }),
      queryKey("v", "automations.plans.list", { sourcePlugin: "mail" }),
      queryKey("v", "automations.plans.summary"),
    ];
    for (const key of keys) qc.setQueryData(key, {});
    const payload = {
      kind: "automation-occurrence",
      id: "a",
      planId: "first",
      sourcePlugin: "tasks",
      op: "updated" as const,
    };
    await invalidateForEvent(qc, "v", { type: "entity.changed", payload });
    expect(keys.map((key) => qc.getQueryState(key)?.isInvalidated)).toEqual([
      true,
      false,
      true,
      false,
      true,
      false,
      true,
    ]);
    qc.clear();
  });

  test("周期发生只刷新中心和对应来源，停用 Automations 刷新各来源", async () => {
    const qc = new QueryClient();
    const names = ["automations.plans.list", "ssh.monitor.panels.run", "sync.get", "mail.sync.settings"];
    const keys = names.map((name) => queryKey("vault-a", name));
    for (const key of keys) qc.setQueryData(key, {});
    await invalidateForEvent(qc, "vault-a", {
      type: "entity.changed",
      payload: { kind: "automation-occurrence", id: "plan", sourcePlugin: "ssh", op: "updated" },
    });
    expect(keys.map((key) => qc.getQueryState(key)?.isInvalidated)).toEqual([true, true, false, false]);
    await invalidateForEvent(qc, "vault-a", {
      type: "plugin.stateChanged",
      payload: { id: "automations", state: "disabled" },
    });
    expect(keys.map((key) => qc.getQueryState(key)?.isInvalidated)).toEqual([true, true, true, true]);
    qc.clear();
  });

  test.each([
    ["automation-plan", "automations.plans.summary"],
    ["task-run", "tasks.automation.receipt"],
  ])("%s 同时刷新同一 Vault 的源查询与计划目录", async (kind, sourceCapability) => {
    const clients = [new QueryClient(), new QueryClient()];
    const capabilities = [sourceCapability, "automations.plans.list", "automations.plans.read"];
    const key = (vault: string, capability: string) =>
      queryKey(vault, capability, capability === "automations.plans.read" ? { planId: "plan" } : {});
    for (const client of clients) {
      for (const vault of ["vault-a", "vault-b"]) {
        for (const capability of capabilities) client.setQueryData(key(vault, capability), {});
      }
      const other = queryKey("vault-a", "automations.plans.read", { planId: "other" });
      client.setQueryData(other, {});
      await invalidateForEvent(client, "vault-a", {
        type: "entity.changed",
        payload: { kind, id: "plan", op: "updated" },
      });
      expect(client.getQueryState(other)?.isInvalidated).toBe(kind === "task-run");
      for (const capability of capabilities) {
        expect(client.getQueryState(key("vault-a", capability))?.isInvalidated).toBe(true);
        expect(client.getQueryState(key("vault-b", capability))?.isInvalidated).toBe(false);
      }
    }
  });
  test("Mail 事件只更新受影响同库读取，停放查询标记失效而复活后才读取", async () => {
    const qc = new QueryClient();
    const global = queryKey("vault-a", "mail.accounts.list", { includeMailboxSummary: true });
    const active = queryKey("vault-a", "mail.conversations.list", { accountId: "a" });
    const parked = queryKey("vault-a", "mail.conversations.messages", { accountId: "a", conversationId: "c" });
    const otherAccount = queryKey("vault-a", "mail.conversations.list", { accountId: "b" });
    const otherVault = queryKey("vault-b", "mail.conversations.list", { accountId: "a" });
    const delivery = queryKey("vault-a", "mail.outbox.list");
    for (const key of [global, active, parked, otherAccount, otherVault, delivery]) qc.setQueryData(key, "old");
    const readActive = vi.fn(async () => "new");
    const readParked = vi.fn(async () => "new");
    const activeWatch = new QueryObserver(qc, { queryKey: active, staleTime: Infinity, queryFn: readActive });
    const parkedOptions = { queryKey: parked, staleTime: Infinity, enabled: false, queryFn: readParked };
    const parkedWatch = new QueryObserver(qc, parkedOptions);
    const stopActive = activeWatch.subscribe(() => {});
    const stopParked = parkedWatch.subscribe(() => {});
    try {
      await invalidateForEvent(qc, "vault-a", {
        type: "entity.changed",
        payload: { kind: "mail-message", id: "a", op: "updated" },
      });
      expect(readActive).toHaveBeenCalledTimes(1);
      expect(qc.getQueryData(active)).toBe("new");
      expect(readParked).not.toHaveBeenCalled();
      expect(qc.getQueryState(parked)?.isInvalidated).toBe(true);
      expect(qc.getQueryState(global)?.isInvalidated).toBe(true);
      for (const key of [otherAccount, otherVault, delivery]) expect(qc.getQueryState(key)?.isInvalidated).toBe(false);
      parkedWatch.setOptions({ ...parkedOptions, enabled: true });
      await vi.waitFor(() => expect(qc.getQueryData(parked)).toBe("new"));
      expect(readParked).toHaveBeenCalledTimes(1);
      const schedule = queryKey("vault-a", "mail.sync.settings");
      const otherSchedule = queryKey("vault-b", "mail.sync.settings");
      qc.setQueryData(schedule, {});
      qc.setQueryData(otherSchedule, {});
      await invalidateForEvent(qc, "vault-a", {
        type: "entity.changed",
        payload: { kind: "mail-sync", id: "schedule", op: "updated" },
      });
      expect(qc.getQueryState(schedule)?.isInvalidated).toBe(true);
      expect(qc.getQueryState(otherSchedule)?.isInvalidated).toBe(false);
      expect(readActive).toHaveBeenCalledTimes(1);
      expect(readParked).toHaveBeenCalledTimes(1);
    } finally {
      stopActive();
      stopParked();
      qc.clear();
    }
  });

  test("Mail缓存清理立即丢弃停放的已缓存读取，未激活时不重新请求", async () => {
    const qc = new QueryClient();
    const mailbox = queryKey("vault-a", "mail.conversations.messages", { accountId: "a", conversationId: "c" });
    const other = queryKey("vault-b", "mail.conversations.messages", { accountId: "a", conversationId: "c" });
    const draft = queryKey("vault-a", "mail.drafts.list");
    qc.setQueryData(mailbox, { synthetic: "old mail" });
    qc.setQueryData(other, { synthetic: "other Vault" });
    qc.setQueryData(draft, { synthetic: "draft" });
    const read = vi.fn(async () => ({ synthetic: "fresh mail" }));
    const options = { queryKey: mailbox, enabled: false, staleTime: Infinity, queryFn: read };
    const observer = new QueryObserver(qc, options);
    const stop = observer.subscribe(() => {});
    try {
      const event = invalidateForEvent(qc, "vault-a", {
        type: "entity.changed",
        payload: { kind: "mail-cache", id: "all", op: "updated" },
      });
      expect(qc.getQueryData(mailbox)).toBeUndefined();
      await event;
      expect(read).not.toHaveBeenCalled();
      expect(qc.getQueryData(other)).toEqual({ synthetic: "other Vault" });
      expect(qc.getQueryData(draft)).toEqual({ synthetic: "draft" });
      observer.setOptions({ ...options, enabled: true });
      await vi.waitFor(() => expect(qc.getQueryData(mailbox)).toEqual({ synthetic: "fresh mail" }));
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      stop();
      qc.clear();
    }
  });

  test("entity.changed(mail-ai-settings) 让同 Vault 的邮件 AI 设置读取失效，邮件列表不动", async () => {
    const qc = new QueryClient();
    qc.setQueryData(queryKey("vault-a", "mail.ai.getSettings"), {});
    qc.setQueryData(queryKey("vault-a", "mail.accounts.list"), {});
    qc.setQueryData(queryKey("vault-b", "mail.ai.getSettings"), {});
    await invalidateForEvent(qc, "vault-a", {
      type: "entity.changed",
      payload: { kind: "mail-ai-settings", id: "settings", op: "updated" },
    });
    expect(qc.getQueryState(queryKey("vault-a", "mail.ai.getSettings"))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(queryKey("vault-a", "mail.accounts.list"))?.isInvalidated).toBe(false);
    expect(qc.getQueryState(queryKey("vault-b", "mail.ai.getSettings"))?.isInvalidated).toBe(false);
  });
  test("vault.dirChanged（空目录创建 / 删除）让同 Vault 的 vault.list 失效，其它库与任务查询不动", async () => {
    const qc = new QueryClient();
    qc.setQueryData(queryKey("vault-a", "vault.list", { dir: "" }), {});
    qc.setQueryData(queryKey("vault-a", "tasks.list"), []);
    qc.setQueryData(queryKey("vault-b", "vault.list", { dir: "" }), {});
    await invalidateForEvent(qc, "vault-a", { type: "vault.dirChanged", payload: { path: "新目录" } });
    expect(qc.getQueryState(queryKey("vault-a", "vault.list", { dir: "" }))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(queryKey("vault-a", "tasks.list"))?.isInvalidated).toBe(false);
    expect(qc.getQueryState(queryKey("vault-b", "vault.list", { dir: "" }))?.isInvalidated).toBe(false);
  });
  test("首页与健康汇总查询随实体变化失效", async () => {
    const qc = new QueryClient();
    qc.setQueryData(queryKey("vault-a", "home.summary"), {});
    qc.setQueryData(queryKey("vault-a", "health.run"), {});
    await invalidateForEvent(qc, "vault-a", {
      type: "entity.changed",
      payload: { kind: "task", id: "task-1", op: "created" },
    });
    expect(qc.getQueryState(queryKey("vault-a", "home.summary"))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(queryKey("vault-a", "health.run"))?.isInvalidated).toBe(true);
  });
  test("通知与笔记事件不会连带刷新无关的首页数据", async () => {
    const qc = new QueryClient();
    const keys = ["home.summary", "home.notes.recent", "home.habits.get", "home.focus.get", "home.dashboard.get"].map(
      (name) => queryKey("v", name),
    );
    for (const key of keys) qc.setQueryData(key, {});
    const stale = () => keys.map((key) => qc.getQueryState(key)?.isInvalidated);
    await invalidateForEvent(qc, "v", {
      type: "notification.created",
      payload: { id: "n", title: "notice", module: "notes" },
    });
    expect(stale()).toEqual([false, false, false, false, false]);
    await invalidateForEvent(qc, "v", {
      type: "entity.changed",
      payload: { kind: "home-habits", id: "home", op: "updated" },
    });
    expect(stale()).toEqual([false, false, true, false, false]);
    qc.setQueryData(keys[2]!, {});
    await invalidateForEvent(qc, "v", { type: "entity.changed", payload: { kind: "note", id: "new", op: "created" } });
    expect(stale()).toEqual([true, true, false, false, false]);
    qc.clear();
  });
});

describe("插件启停", () => {
  test("plugin.stateChanged 让首页汇总与健康检查失效（停用插件的卡片要隐藏）", async () => {
    const qc = new QueryClient();
    qc.setQueryData(queryKey("v", "home.summary"), {});
    qc.setQueryData(queryKey("v", "health.run"), {});
    qc.setQueryData(queryKey("v", "plugins.list"), []);
    await invalidateForEvent(qc, "v", { type: "plugin.stateChanged", payload: { id: "tasks", state: "disabled" } });
    for (const k of ["home.summary", "health.run", "plugins.list"])
      expect(qc.getQueryState(queryKey("v", k))?.isInvalidated).toBe(true);
  });

  test("任务插件启停刷新同一 Vault 的运行、跟进和计划来源", async () => {
    const qc = new QueryClient();
    const capabilities = ["tasks.dispatch.recent", "tasks.automation.receipt", "automations.plans.list"];
    for (const vault of ["local", "other"]) {
      for (const capability of capabilities) qc.setQueryData(queryKey(vault, capability), {});
    }
    await invalidateForEvent(qc, "local", { type: "plugin.stateChanged", payload: { id: "tasks", state: "disabled" } });
    for (const capability of capabilities) {
      expect(qc.getQueryState(queryKey("local", capability))?.isInvalidated).toBe(true);
      expect(qc.getQueryState(queryKey("other", capability))?.isInvalidated).toBe(false);
    }
    qc.clear();
  });
});

describe("同步状态事件", () => {
  test("sync.statusChanged 让 sync.* 与 conflicts.* 失效（后台自动暂停/出现冲突时界面实时更新）", async () => {
    const qc = new QueryClient();
    qc.setQueryData(queryKey("v", "sync.status"), {});
    qc.setQueryData(queryKey("v", "conflicts.list"), {});
    qc.setQueryData(queryKey("v", "tasks.list"), []);
    await invalidateForEvent(qc, "v", {
      type: "sync.statusChanged",
      payload: { status: "conflict", ahead: 0, behind: 0, conflicts: 1 },
    });
    expect(qc.getQueryState(queryKey("v", "sync.status"))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(queryKey("v", "conflicts.list"))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(queryKey("v", "tasks.list"))?.isInvalidated).toBe(false);
  });
});

describe("通知与自动化事件失效", () => {
  test("通知只刷新通知列表，计划变更刷新自动化摘要", async () => {
    const qc = new QueryClient();
    qc.setQueryData(queryKey("v", "notifications.list"), []);
    qc.setQueryData(queryKey("v", "automations.plans.summary"), []);
    await invalidateForEvent(qc, "v", { type: "notification.created", payload: { id: "n", title: "t", module: "m" } });
    expect(qc.getQueryState(queryKey("v", "notifications.list"))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(queryKey("v", "automations.plans.summary"))?.isInvalidated).toBe(false);
    await invalidateForEvent(qc, "v", {
      type: "entity.changed",
      payload: { kind: "automation-activation", id: "retired", op: "updated" },
    });
    expect(qc.getQueryState(queryKey("v", "automations.plans.summary"))?.isInvalidated).toBe(false);
    await invalidateForEvent(qc, "v", {
      type: "entity.changed",
      payload: { kind: "automation-plan", id: "p", planId: "p", sourcePlugin: "tasks", op: "updated" },
    });
    expect(qc.getQueryState(queryKey("v", "automations.plans.summary"))?.isInvalidated).toBe(true);
  });
});

test("F23 正文保存按修订更新原位元信息，不请求完整路径树", async () => {
  const qc = new QueryClient();
  const key = queryKey("v", "vault.indexSnapshot");
  const entry = { path: "dir/A.md", type: "file" as const, size: 10, mtimeMs: 10 };
  const original = { revision: 1, entries: [{ path: "dir", type: "dir", size: 0, mtimeMs: 0 }, entry] };
  qc.setQueryData(key, original);
  const other = queryKey("other", "vault.indexSnapshot");
  qc.setQueryData(other, original);
  let server = original;
  const watch = watchVersion(qc, key, () => server);
  const body = queryKey("v", "notes.read", { path: entry.path });
  const unrelated = queryKey("v", "notes.read", { path: "another.md" });
  const tags = queryKey("v", "notes.list", { filter: { tag: "note" } });
  const archiveDetail = queryKey("v", "archives.read", { path: ".huhu/notes/archives/Contacts/A/" });
  const archiveList = queryKey("v", "archives.list", { type: ".huhu/notes/archives/Contacts/" });
  for (const k of [body, unrelated, tags, archiveDetail, archiveList]) qc.setQueryData(k, {});
  const commit = (before: number, revision: number, size: number, tagsChanged = false) =>
    invalidateForEvent(qc, "v", {
      type: "vault.fileChanged",
      payload: {
        path: entry.path,
        change: "modified",
        noteIndex: { before, revision, entry: { ...entry, size }, tagsChanged },
      },
    });
  try {
    await commit(1, 2, 25);
    await commit(1, 2, 25);
    expect(watch.requests).toHaveLength(0);
    expect(qc.getQueryData(key)).toEqual({ revision: 2, entries: [original.entries[0], { ...entry, size: 25 }] });
    expect(qc.getQueryData(other)).toEqual(original);
    expect(qc.getQueryState(body)?.isInvalidated).toBe(true);
    expect(qc.getQueryState(unrelated)?.isInvalidated).toBe(false);
    expect(qc.getQueryState(tags)?.isInvalidated).toBe(false);
    expect(qc.getQueryState(archiveDetail)?.isInvalidated).toBe(true);
    expect(qc.getQueryState(archiveList)?.isInvalidated).toBe(false);

    await commit(2, 3, 30, true);
    expect(qc.getQueryState(tags)?.isInvalidated).toBe(true);
    server = { ...original, revision: 5 };
    const missed = commit(4, 5, 99);
    await expect.poll(() => watch.requests.length).toBe(1);
    watch.requests[0]!.finish();
    await missed;
    expect(qc.getQueryData(key)).toMatchObject({ revision: 5 });
  } finally {
    watch.stop();
    qc.clear();
  }
});

test("F23 5,000 条路径比较旧保存事件组合与增量缓存的查询次数和数据量", async () => {
  const qc = new QueryClient();
  const vault = "fixture";
  const entries = Array.from({ length: 5000 }, (_, i) => ({
    path: `notes/${String(i).padStart(4, "0")}.md`,
    type: "file" as const,
    size: 10,
    mtimeMs: 1,
  }));
  const before = { revision: 1, entries };
  const entry = { ...entries[200]!, size: 20, mtimeMs: 2 };
  const changed = { type: "vault.fileChanged", payload: { path: entry.path, change: "modified" } } as const;
  const after = { revision: 2, entries: entries.with(200, entry) };
  const legacy = watchVersion(qc, queryKey(vault, "vault.indexEntries"), () => after.entries);
  try {
    const first = invalidateForEvent(qc, vault, changed);
    const second = invalidateForEvent(qc, vault, {
      type: "entity.changed",
      payload: { kind: "note", id: "fixture", op: "updated" },
    });
    expect(legacy.requests).toHaveLength(1);
    legacy.requests[0]!.finish();
    await expect.poll(() => legacy.requests.length).toBe(2);
    legacy.requests[1]!.finish();
    await Promise.all([first, second]);
  } finally {
    legacy.stop();
    qc.clear();
  }

  const next = watchVersion(qc, queryKey(vault, "vault.indexSnapshot"), () => before);
  const delta = { before: 1, revision: 2, entry, tagsChanged: false };
  try {
    await invalidateForEvent(qc, vault, { ...changed, payload: { ...changed.payload, noteIndex: delta } });
    expect(next.requests).toHaveLength(0);
    expect(qc.getQueryData(queryKey(vault, "vault.indexSnapshot"))).toEqual(after);
    const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;
    console.info(
      `F23 5,000 项合成缓存：旧路径树 ${legacy.requests.length} 次 / ${legacy.requests.length * bytes(after.entries)} B，新快照 ${next.requests.length} 次，增量 ${bytes(delta)} B`,
    );
  } finally {
    next.stop();
    qc.clear();
  }
});

test("时区切换取消当前 Vault 的旧查询，刷新打开的账本与设置", async () => {
  const qc = new QueryClient();
  let zone = "UTC";
  const reportKey = queryKey("vault-a", "ledger.reports.query", { bookId: "personal" });
  const settingsKey = queryKey("vault-a", "settings.get");
  const closedBook = queryKey("vault-a", "ledger.accounts.list", { bookId: "family" });
  const otherVault = queryKey("vault-b", "ledger.accounts.list", { bookId: "family" });
  const report = watchVersion(qc, reportKey, () => zone);
  const settings = watchVersion(qc, settingsKey, () => zone);
  qc.setQueryData(closedBook, zone);
  qc.setQueryData(otherVault, zone);
  try {
    const oldReport = report.observer.refetch();
    const oldSettings = settings.observer.refetch();
    zone = "Asia/Taipei";
    const refresh = invalidateForEvent(qc, "vault-a", {
      type: "entity.changed",
      payload: { kind: "settings", id: "date-time-zone", op: "updated" },
    });
    expect(report.requests[0]?.signal.aborted).toBe(true);
    expect(settings.requests[0]?.signal.aborted).toBe(true);
    await expect.poll(() => [report.requests.length, settings.requests.length]).toEqual([2, 2]);
    report.requests[1]?.finish();
    settings.requests[1]?.finish();
    await refresh;
    report.requests[0]?.finish();
    settings.requests[0]?.finish();
    await Promise.all([oldReport, oldSettings]);
    expect(qc.getQueryData(reportKey)).toBe("Asia/Taipei");
    expect(qc.getQueryData(settingsKey)).toBe("Asia/Taipei");
    expect(qc.getQueryState(closedBook)?.isInvalidated).toBe(true);
    expect(qc.getQueryState(otherVault)?.isInvalidated).toBe(false);
  } finally {
    report.stop();
    settings.stop();
    qc.clear();
  }
});

test("账本外部写入只重读相应账本和目录，插件停用时所有账本重新核实", async () => {
  const qc = new QueryClient();
  try {
    const index = queryKey("vault-a", "ledger.books.list");
    const records = (bookId: string, vault = "vault-a") => queryKey(vault, "ledger.records.list", { bookId });
    const report = queryKey("vault-a", "ledger.reports.query", { bookId: "a" });
    const otherVault = records("a", "vault-b");
    for (const key of [index, records("a"), report, records("b"), otherVault]) qc.setQueryData(key, {});
    await invalidateForEvent(qc, "vault-a", {
      type: "entity.changed",
      payload: { kind: "ledger", id: "a", op: "updated" },
    });
    for (const key of [index, records("a"), report]) expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
    expect(qc.getQueryState(records("b"))?.isInvalidated).toBe(false);
    await invalidateForEvent(qc, "vault-a", {
      type: "plugin.stateChanged",
      payload: { id: "ledger", state: "disabled" },
    });
    expect(qc.getQueryState(records("b"))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(otherVault)?.isInvalidated).toBe(false);
  } finally {
    qc.clear();
  }
});
