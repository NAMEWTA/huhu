import { randomBytes } from "node:crypto";
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { CapabilityResultSchema } from "@huhu/contracts";
import { InitializeResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import {
  CapabilityRegistry,
  Dispatcher,
  EventBus,
  GatewayAudit,
  IdempotencyStore,
  McpRegistries,
  McpSessionResources,
  McpSessions,
  OperationReceipts,
  TaskMcpCredentials,
  TokenTable,
  MAX_CONCURRENT_PER_TOKEN,
  bearerFrom,
  createMcpHttpHandler,
  defineCapability,
  durableExternal,
  startEngineServer,
  type ExternalMcpTools,
  type McpPrincipalRegistry,
} from "../src/index.js";
import { closeHttp, listenHttp } from "../src/server/listen-http.js";
import {
  mcpRequest,
  mcpRpc,
  openMcpSession,
  openRecoverableMcpSession,
  recoveryInitialize,
  recoveryMeta,
} from "./fixtures/mcp-http.js";
import { McpRecoveryStore } from "../src/server/mcp-recovery.js";

const ToolReply = z.object({
  structuredContent: z.object({ opId: z.uuidv4(), data: z.unknown() }).optional(),
  content: z.array(z.object({ text: z.string() })),
});
const ResourceReply = z.object({ contents: z.array(z.object({ text: z.string() })) });

async function rpcResult<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  expect(response.status).toBe(200);
  return z.object({ result: schema }).parse(await response.json()).result;
}

const roots = new Set<string>();
const servers = new Set<{ close(): Promise<void> }>();
afterEach(async () => {
  await Promise.all([...servers].map((server) => server.close()));
  servers.clear();
  for (const root of roots) rmSync(root, { recursive: true, force: true });
  roots.clear();
});

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-mcp-recovery-"));
  roots.add(root);
  const token = randomBytes(32).toString("base64url");
  const otherToken = randomBytes(32).toString("base64url");
  const counter = path.join(root, "effects");
  const ledger = path.join(root, "operations.ndjson");
  const audit = path.join(root, "audit.ndjson");
  const capability = "fixture.write";
  const vaultInstance = "fixture-vault";
  const authId = "fixture-gateway";
  const generation = "fixture-service";
  let exposed = true;
  const effects = () => readFileSync(counter, "utf8").trim().split("\n").length;
  async function boot(holdTool?: () => Promise<null>) {
    const registry = new CapabilityRegistry();
    const tokens = new TokenTable();
    tokens.addHash(TokenTable.hashHex(token), "http", authId);
    tokens.addHash(TokenTable.hashHex(otherToken), "http", "fixture-other-gateway");
    const bootstrapToken = tokens.issue("mcp");
    const registries = new McpRegistries();
    const mcpResources = new McpSessionResources({
      vaultInstance,
      mcpRecovery: { directory: root, generation: () => generation },
    });
    const service = new AbortController();
    let showExternal = true;
    const externalMcpTools: ExternalMcpTools = {
      list: async (principal, kind) =>
        kind === "tool" && !principal.taskTools
          ? [
              {
                kind: "tool",
                identity: "fixture-tool",
                definition: { name: "external_fixture", inputSchema: { type: "object" } },
              },
            ]
          : [],
      read: async () => ({ contents: [] }),
      get: async () => ({ messages: [] }),
      call: async () => ({ content: [] }),
      ownsName: (name) => name === "external_fixture",
      subscribe: () => () => undefined,
    };
    registry.register(
      defineCapability({
        name: capability,
        plugin: "kernel",
        scope: "write",
        exposable: true,
        defaultExposed: false,
        ...durableExternal,
        input: z.object({ value: z.string() }),
        output: z.object({ ok: z.literal(true) }),
        handler: () => {
          appendFileSync(counter, "effect\n", { flush: true });
          return { ok: true as const };
        },
      }),
    );
    registry.register(
      defineCapability({
        name: "fixture.session",
        plugin: "kernel",
        scope: "read",
        exposable: true,
        defaultExposed: false,
        input: z.object({}),
        output: z.strictObject({ subject: z.string(), generation: z.uuidv4(), current: z.boolean() }),
        handler: ({ caller, subject, session }) => ({
          subject: subject!,
          generation: session!.serviceGeneration,
          current: caller === "http" && registries.hasPrincipal(caller, subject!),
        }),
      }),
    );
    if (holdTool)
      registry.register(
        defineCapability({
          name: "fixture.wait",
          plugin: "kernel",
          scope: "read",
          exposable: true,
          defaultExposed: false,
          input: z.object({}),
          output: z.null(),
          handler: holdTool,
        }),
      );
    const dispatcher = new Dispatcher({
      registry,
      operations: { ledger: new OperationReceipts(ledger), vaultInstance },
      audit: new GatewayAudit(audit),
      idempotency: new IdempotencyStore(),
      isPluginEnabled: () => true,
      toolAccess: () => ({
        state: "ready",
        revision: exposed ? 1 : 2,
        choices: { [capability]: exposed, "fixture.session": true, "fixture.wait": holdTool !== undefined },
      }),
      grantedPermissions: () => [],
      pluginOrigin: () => "builtin",
    });
    const deps = {
      dispatcher,
      registry,
      events: new EventBus(() => vaultInstance),
      mcpHttp: { enabled: () => true },
      mcpSignal: () => service.signal,
      externalMcpTools: () => (showExternal ? externalMcpTools : undefined),
    };
    function bind(port: number, mcpRegistry: McpPrincipalRegistry, close: () => Promise<void>) {
      registries.add(mcpRegistry);
      const server = {
        close: async () => {
          registries.remove(mcpRegistry);
          await close();
          servers.delete(server);
        },
      };
      servers.add(server);
      return { mcpRegistry, url: (suffix = "/mcp") => `http://127.0.0.1:${port}${suffix}`, stop: server.close };
    }
    async function startPrivate() {
      const taskMcp = new TaskMcpCredentials();
      const server = await startEngineServer({ ...deps, tokens, taskMcp, mcpResources });
      return {
        ...bind(server.port, server.mcpRegistry, server.close),
        taskToken: () =>
          taskMcp.issue({
            tools: [{ sourceId: "builtin", upstreamIdentity: "fixture.session", sourceRevision: null }],
            current: () => true,
            live: () => true,
            submitted: () => true,
          }),
      };
    }
    async function startSecondary() {
      const sessions = new McpSessions(deps, mcpResources);
      const handler = createMcpHttpHandler({
        sessions,
        admit(req) {
          const credential = tokens.principal(bearerFrom(req.headers.authorization));
          return credential?.caller === "http"
            ? { ok: true, credential }
            : { ok: false, status: 401, reason: "需要 Tool Key" };
        },
      });
      const server = createServer(handler);
      const { port } = await listenHttp(server, "127.0.0.1", 0);
      return bind(port, sessions, async () => {
        sessions.close();
        await closeHttp(server);
      });
    }
    return {
      ...(await startPrivate()),
      bootstrapToken,
      revoke: () => tokens.removeHash(TokenTable.hashHex(token)),
      registries,
      startPrivate,
      startSecondary,
      stopExternalTools: () => {
        showExternal = false;
      },
      stopMcp: () => service.abort(),
    };
  }
  const call = (url: string, handle: string, key: string, value = "fixture") =>
    mcpRequest(
      url,
      token,
      mcpRpc("tools/call", { name: "fixture_write", arguments: { value }, _meta: { "huhu.dev/intent-key": key } }),
      handle,
    ).then((response) => rpcResult(response, ToolReply));
  const operation = async (url: string, handle: string, id: string) => {
    const response = await mcpRequest(url, token, mcpRpc("resources/read", { uri: `huhu://operations/${id}` }), handle);
    const reply = await rpcResult(response, ResourceReply);
    return CapabilityResultSchema.parse(JSON.parse(reply.contents[0]!.text));
  };
  return { boot, token, otherToken, call, operation, effects, ledger, audit, root, hide: () => (exposed = false) };
}

const ToolDirectory = z.object({ tools: z.array(z.object({ name: z.string() })) });
const SessionInfo = z.object({
  structuredContent: z.object({
    data: z.object({ subject: z.string(), generation: z.uuidv4(), current: z.boolean() }),
  }),
});
async function tools(url: string, token: string, session: string) {
  const response = await mcpRequest(url, token, mcpRpc("tools/list"), session);
  return (await rpcResult(response, ToolDirectory)).tools.map(({ name }) => name);
}
async function identity(url: string, token: string, session: string) {
  const response = await mcpRequest(url, token, mcpRpc("tools/call", { name: "fixture_session" }), session);
  return (await rpcResult(response, SessionInfo)).structuredContent.data;
}

test("each listener owns its live MCP principals and both read the current tool catalog", async () => {
  const f = fixture();
  const primary = await f.boot();
  const secondary = await primary.startSecondary();
  for (const [name, value] of [
    ["origin", "https://other.example"],
    ["x-forwarded-for", "192.0.2.1"],
  ] as const) {
    expect(
      (await mcpRequest(primary.url(), f.token, recoveryInitialize(), undefined, { headers: { [name]: value } }))
        .status,
    ).toBe(403);
  }
  const [privateHandle, toolHandle] = await Promise.all([
    openMcpSession(primary.url(), f.token),
    openMcpSession(secondary.url(), f.token),
  ]);
  const privateSession = await identity(primary.url(), f.token, privateHandle);
  const toolSession = await identity(secondary.url(), f.token, toolHandle);
  expect(privateSession.current).toBe(true);
  expect(toolSession.current).toBe(true);
  expect(privateSession.generation).not.toBe(toolSession.generation);
  expect(primary.mcpRegistry.hasPrincipal("http", toolSession.subject)).toBe(false);
  expect(secondary.mcpRegistry.hasPrincipal("http", privateSession.subject)).toBe(false);
  expect((await mcpRequest(secondary.url(), f.token, mcpRpc("tools/list"), privateHandle)).status).toBe(404);
  expect((await mcpRequest(primary.url(), f.token, mcpRpc("tools/list"), toolHandle)).status).toBe(404);
  for (const names of [
    await tools(primary.url(), f.token, privateHandle),
    await tools(secondary.url(), f.token, toolHandle),
  ]) {
    expect(names).toEqual(expect.arrayContaining(["fixture_session", "fixture_write", "external_fixture"]));
  }
  f.hide();
  primary.stopExternalTools();
  expect(await tools(primary.url(), f.token, privateHandle)).toEqual(["fixture_session"]);
  expect(await tools(secondary.url(), f.token, toolHandle)).toEqual(["fixture_session"]);

  const taskToken = primary.taskToken();
  expect((await mcpRequest(secondary.url(), taskToken, recoveryInitialize())).status).toBe(401);
  expect(
    (await fetch(primary.url("/api/v1/capabilities"), { headers: { authorization: `Bearer ${taskToken}` } })).status,
  ).toBe(401);
  const taskHandle = await openMcpSession(primary.url(), taskToken);
  expect(await tools(primary.url(), taskToken, taskHandle)).toEqual(["fixture_session"]);
  const taskSession = await identity(primary.url(), taskToken, taskHandle);
  expect(taskSession.current).toBe(true);

  primary.registries.remove(secondary.mcpRegistry);
  expect(primary.registries.hasPrincipal("http", toolSession.subject)).toBe(false);
  expect(secondary.mcpRegistry.hasPrincipal("http", toolSession.subject)).toBe(true);
  await secondary.stop();
  expect(secondary.mcpRegistry.hasPrincipal("http", toolSession.subject)).toBe(false);
  expect(primary.registries.hasPrincipal("http", privateSession.subject)).toBe(true);
  expect(await identity(primary.url(), taskToken, taskHandle)).toEqual(taskSession);

  const rebound = await primary.startSecondary();
  const handle = await openMcpSession(rebound.url(), f.token);
  const replacement = await identity(rebound.url(), f.token, handle);
  expect(replacement.generation).not.toBe(toolSession.generation);
  expect(primary.registries.hasPrincipal("http", replacement.subject)).toBe(true);
  expect(primary.registries.hasPrincipal("http", toolSession.subject)).toBe(false);
  primary.stopMcp();
  for (const { subject } of [privateSession, taskSession, replacement])
    expect(primary.registries.hasPrincipal("http", subject)).toBe(false);
});

test("a recovery proof can't admit a second listener for the same logical session", async () => {
  const f = fixture();
  const primary = await f.boot();
  const secondary = await primary.startSecondary();
  const original = await openRecoverableMcpSession(primary.url(), f.token);
  expect((await mcpRequest(secondary.url(), f.token, recoveryInitialize(original.recovery))).status).toBe(403);
  expect((await mcpRequest(secondary.url(), f.otherToken, recoveryInitialize(original.recovery))).status).toBe(403);
  await primary.stop();
  const rebound = await primary.startPrivate();
  const endpoints = [secondary.url(), rebound.url()];
  const attempts = await Promise.all(
    endpoints.map((url) => mcpRequest(url, f.token, recoveryInitialize(original.recovery))),
  );
  expect(attempts.map((response) => response.status).sort()).toEqual([200, 403]);
  const winner = attempts.find((response) => response.ok)!;
  const winnerUrl = endpoints[attempts.indexOf(winner)]!;
  const replacement = z.string().parse((await rpcResult(winner, InitializeResultSchema))._meta?.[recoveryMeta]);
  expect(replacement).not.toBe(original.recovery);
  expect(
    (await mcpRequest(winnerUrl, f.token, undefined, winner.headers.get("mcp-session-id")!, { method: "DELETE" }))
      .status,
  ).toBe(200);
  for (const url of endpoints)
    expect((await mcpRequest(url, f.token, recoveryInitialize(replacement))).status).toBe(403);
});

test("MCP 恢复证明持久化失败返回 HTTP 503 信封，下一次初始化仍可用", async () => {
  const f = fixture();
  const server = await f.boot();
  const issue = vi.spyOn(McpRecoveryStore.prototype, "issue").mockImplementationOnce(() => {
    throw new Error("private");
  });
  try {
    const response = await mcpRequest(server.url(), f.token, recoveryInitialize());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: { code: "INTERNAL", message: "MCP 会话恢复状态无法保存", retryable: true },
    });
    expect((await mcpRequest(server.url(), f.token, recoveryInitialize())).status).toBe(200);
  } finally {
    issue.mockRestore();
  }
});

test("per-credential session capacity is shared and stopping a generation releases its slots", async () => {
  const f = fixture();
  const primary = await f.boot();
  const secondary = await primary.startSecondary();
  const privateHandles: string[] = [];
  for (let count = 0; count < 8; count++) {
    privateHandles.push(await openMcpSession(primary.url(), f.token));
    await openMcpSession(secondary.url(), f.token);
  }
  for (const url of [primary.url(), secondary.url()]) {
    const limited = await mcpRequest(url, f.token, recoveryInitialize());
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("1");
    expect(await limited.json()).toMatchObject({ jsonrpc: "2.0", error: { code: -32000 } });
  }
  await openMcpSession(secondary.url(), f.otherToken);
  await secondary.stop();
  expect(await tools(primary.url(), f.token, privateHandles[0]!)).toContain("fixture_session");
  await openMcpSession(primary.url(), f.token);
});

test("in-flight requests from both listeners count against the same bearer credential", async () => {
  const f = fixture();
  let started = 0;
  let release!: (value: null) => void;
  const held = new Promise<null>((resolve) => {
    release = resolve;
  });
  const primary = await f.boot(() => {
    started++;
    return held;
  });
  const secondary = await primary.startSecondary();
  const heldEndpoints = [primary.url(), secondary.url(), primary.url(), secondary.url()];
  const handleList = await Promise.all(heldEndpoints.map((url) => openMcpSession(url, f.token)));
  const spare = await openMcpSession(secondary.url(), f.token);
  const other = await openMcpSession(secondary.url(), f.otherToken);
  const pending = heldEndpoints.flatMap((url, index) =>
    Array.from({ length: MAX_CONCURRENT_PER_TOKEN / heldEndpoints.length }, () =>
      mcpRequest(url, f.token, mcpRpc("tools/call", { name: "fixture_wait" }), handleList[index]!),
    ),
  );
  try {
    await expect.poll(() => started).toBe(MAX_CONCURRENT_PER_TOKEN);
    const limited = await mcpRequest(secondary.url(), f.token, mcpRpc("tools/list"), spare);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("1");
    expect(await tools(secondary.url(), f.otherToken, other)).toContain("fixture_session");
  } finally {
    release(null);
    expect((await Promise.all(pending)).every((response) => response.ok)).toBe(true);
  }
  expect(await tools(secondary.url(), f.token, spare)).toContain("fixture_session");
});

test("HTTP MCP recovers a logical owner after the listener and Dispatcher restart", async () => {
  const f = fixture();
  const first = await f.boot();
  const original = await openRecoverableMcpSession(first.url(), f.token);
  const [a, b] = await Promise.all([
    f.call(first.url(), original.handle, "same-key"),
    f.call(first.url(), original.handle, "same-key"),
  ]);
  expect(a.structuredContent).toEqual(b.structuredContent);
  const operationId = a.structuredContent!.opId;
  expect(operationId).toEqual(expect.any(String));
  expect(f.effects()).toBe(1);
  await first.stop();

  const second = await f.boot();
  const endpoint = second.url();
  expect((await mcpRequest(second.url(), f.token, mcpRpc("tools/list"), original.handle)).status).toBe(404);
  const stranger = await openMcpSession(second.url(), f.token);
  expect(await f.operation(second.url(), stranger, operationId)).toMatchObject({
    ok: false,
    error: { code: "NOT_FOUND" },
  });
  const recovered = await openRecoverableMcpSession(endpoint, f.token, original.recovery);
  expect(recovered.recovery).not.toBe(original.recovery);
  expect(recovered.handle).not.toBe(original.handle);
  expect(await f.operation(endpoint, recovered.handle, operationId)).toMatchObject({
    ok: true,
    data: { state: "completed", operationId },
  });
  expect((await f.call(endpoint, recovered.handle, "same-key")).structuredContent).toEqual(a.structuredContent);
  expect(
    JSON.parse((await f.call(endpoint, recovered.handle, "same-key", "different")).content[0]!.text),
  ).toMatchObject({ code: "IDEMPOTENCY_MISMATCH" });
  expect(JSON.parse((await f.call(endpoint, recovered.handle, "missing-key")).content[0]!.text)).toMatchObject({
    details: { outcome: "unknown" },
  });
  f.hide();
  expect(await f.operation(endpoint, recovered.handle, operationId)).toMatchObject({
    ok: false,
    error: { code: "CAPABILITY_NOT_EXPOSED" },
  });
  expect(JSON.parse((await f.call(endpoint, recovered.handle, "same-key")).content[0]!.text)).toMatchObject({
    code: "CAPABILITY_NOT_EXPOSED",
  });
  expect(f.effects()).toBe(1);
  expect((await mcpRequest(second.url(), f.token, recoveryInitialize(original.recovery))).status).toBe(403);
  for (const file of [path.join(f.root, "mcp-recovery.json"), f.ledger, f.audit]) {
    const contents = readFileSync(file, "utf8");
    for (const value of [recovered.recovery, original.recovery, recovered.handle, original.handle, f.token])
      expect(contents.includes(value)).toBe(false);
  }
});

test("HTTP MCP recovery is bound to the parent credential and rotates once", async () => {
  const f = fixture();
  const first = await f.boot();
  const original = await openRecoverableMcpSession(first.url(), f.token);
  expect((await mcpRequest(first.url(), f.token, recoveryInitialize(original.recovery))).status).toBe(403);
  await first.stop();
  const second = await f.boot();
  expect((await mcpRequest(second.url(), f.otherToken, recoveryInitialize(original.recovery))).status).toBe(403);
  expect((await mcpRequest(second.url(), second.bootstrapToken, recoveryInitialize())).status).toBe(403);
  expect((await mcpRequest(second.url(), second.bootstrapToken, recoveryInitialize(original.recovery))).status).toBe(
    403,
  );
  const attempts = await Promise.all([
    mcpRequest(second.url(), f.token, recoveryInitialize(original.recovery)),
    mcpRequest(second.url(), f.token, recoveryInitialize(original.recovery)),
  ]);
  expect(attempts.map((response) => response.status).sort()).toEqual([200, 403]);
  const winner = attempts.find((response) => response.ok)!;
  const handle = winner.headers.get("mcp-session-id")!;
  const replacement = z.string().parse((await rpcResult(winner, InitializeResultSchema))._meta?.[recoveryMeta]);
  expect((await mcpRequest(second.url(), f.token, undefined, handle, { method: "DELETE" })).status).toBe(200);
  expect((await mcpRequest(second.url(), f.token, recoveryInitialize(replacement))).status).toBe(403);
  const revoked = await openRecoverableMcpSession(second.url(), f.token);
  second.revoke();
  expect((await mcpRequest(second.url(), f.token, recoveryInitialize(revoked.recovery))).status).toBe(401);
});

test("HTTP MCP recovery expires and accepted-only receipts remain unknown", async () => {
  const f = fixture();
  const first = await f.boot();
  const original = await openRecoverableMcpSession(first.url(), f.token);
  const expired = await openRecoverableMcpSession(first.url(), f.token);
  const response = await f.call(first.url(), original.handle, "interrupted-key");
  const operationId = response.structuredContent!.opId;
  await first.stop();
  const accepted = readFileSync(f.ledger, "utf8")
    .split("\n")
    .find((line) => line.includes('"phase":"accepted"'))!;
  writeFileSync(f.ledger, accepted + "\n");
  const second = await f.boot();
  const recovered = await openRecoverableMcpSession(second.url(), f.token, original.recovery);
  expect(await f.operation(second.url(), recovered.handle, operationId)).toMatchObject({
    ok: true,
    data: { state: "unknown", operationId },
  });
  const replay = await f.call(second.url(), recovered.handle, "interrupted-key");
  expect(JSON.parse(replay.content[0]!.text)).toMatchObject({ details: { outcome: "unknown", operationId } });
  expect(f.effects()).toBe(1);
  expect(readFileSync(f.ledger, "utf8").trim()).toBe(accepted);
  const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 24 * 60 * 60_000);
  try {
    expect((await mcpRequest(second.url(), f.token, recoveryInitialize(expired.recovery))).status).toBe(403);
  } finally {
    now.mockRestore();
  }
});
