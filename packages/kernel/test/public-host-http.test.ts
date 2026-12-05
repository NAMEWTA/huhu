import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request as httpRequest, type IncomingMessage, type RequestOptions, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { WEB_MODULE_ROUTES } from "@huhu/contracts";
import { Vault } from "@huhu/vault";
import { expect, onTestFinished, test } from "vitest";
import { z } from "zod";
import { CapabilityRegistry, Dispatcher, EventBus, GatewayAudit, IdempotencyStore, defineCapability } from "../src/index.js";
import { McpSessions } from "../src/server/mcp-http.js";
import { McpSessionResources } from "../src/server/mcp-registries.js";
import { PublicHostConfigService } from "../src/server/public-host-config.js";
import { createPublicHostHttpHandler, createPublicMcpHttpHandler, type PublicHostHttpOptions } from "../src/server/public-host-http.js";
import type { PublicIngressMatch } from "../src/server/public-ingress.js";
import { TaskMcpCredentials } from "../src/server/task-mcp.js";
import { TokenTable } from "../src/server/tokens.js";
import { initializeMcp, mcpRequest, mcpRpc, openMcpSession } from "./fixtures/mcp-http.js";

const proxy = "https://workbench.example";
const index = '<!doctype html><script type="module" src="/assets/main.js"></script>';
const cookie = "huhu-session-fixture=old-session";
const json = /^application\/json\b/;
const plain = /^text\/plain\b/;

function httpStatus(url: string, options: RequestOptions): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    const request = httpRequest(url, { ...options, agent: false, signal: AbortSignal.timeout(3_000) }, (response) => {
      response.once("end", () => resolve(response.statusCode));
      response.once("error", reject);
      response.resume();
    });
    request.once("error", reject);
    request.end();
  });
}

async function fixture(options: Pick<PublicHostHttpOptions, "handlers"> = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-public-http-"));
  const vaultRoot = path.join(root, "vault");
  const assetRoot = path.join(root, "web");
  mkdirSync(vaultRoot);
  mkdirSync(path.join(assetRoot, "assets"), { recursive: true });
  writeFileSync(path.join(assetRoot, "index.html"), index);
  writeFileSync(path.join(assetRoot, "assets/main.js"), "export const loaded = true;");
  for (const lang of ["en", "zh"]) {
    mkdirSync(path.join(assetRoot, "api/local-emoji", lang), { recursive: true });
    for (const name of ["data", "messages"]) writeFileSync(path.join(assetRoot, "api/local-emoji", lang, `${name}.json`), JSON.stringify({ lang, name }));
  }

  const vault = await Vault.open(vaultRoot, { create: true });
  const registry = new CapabilityRegistry();
  registry.register(defineCapability({ name: "fixture.info", plugin: "fixture", scope: "read", input: z.object({}), output: z.string(), exposable: true, defaultExposed: true, handler: () => "from-public-host" }));
  const dispatcher = new Dispatcher({
    registry,
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: () => true,
    toolAccess: () => ({ state: "ready", revision: 0, choices: { "fixture.info": true } }),
    grantedPermissions: () => [],
    pluginOrigin: () => "external",
  });
  const tokens = new TokenTable();
  const tasks = new TaskMcpCredentials();
  const resources = new McpSessionResources({ vaultInstance: "fixture-vault" });
  const serviceLifetime = new AbortController();
  let mcpEnabled = false;
  let phase: ReturnType<PublicHostHttpOptions["enginePhase"]> = "starting";
  let activeMcp: { generation: string; handler: ReturnType<typeof createPublicMcpHttpHandler> } | undefined;
  const handler = createPublicHostHttpHandler({
    assetRoot,
    hostStatus: () => service.status(),
    enginePhase: () => phase,
    mcpHandler: (generation) => (activeMcp?.generation === generation ? activeMcp.handler : undefined),
    hasSessionCookie: (value) => value?.split(";").some((entry) => entry.trimStart().startsWith("huhu-session-fixture=")) ?? false,
    ...options,
  });
  const service = new PublicHostConfigService(vault, {
    assetRoot,
    handler,
    onBound(_server, generation) {
      const sessions = new McpSessions({ dispatcher, registry, events: new EventBus(() => vault.id), mcpHttp: { enabled: () => mcpEnabled }, mcpSignal: () => serviceLifetime.signal }, resources);
      activeMcp = { generation, handler: createPublicMcpHttpHandler(sessions, tokens) };
      return () => {
        activeMcp = undefined;
        sessions.close();
      };
    },
  });
  onTestFinished(async () => {
    try {
      tasks.close();
      await service.close();
      await vault.close();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  const config = { enabled: true, bind: "127.0.0.1", port: 0, publicOrigin: proxy };
  const status = await service.start("required", config);
  if (status.state !== "running") throw new Error("Public Host did not start");
  const base = `http://127.0.0.1:${status.port}`;
  const request = (pathname: string, init?: RequestInit) => fetch(base + pathname, { signal: AbortSignal.timeout(3_000), ...init });
  return {
    assetRoot,
    base,
    config,
    request,
    service,
    status,
    tokens,
    tasks,
    setPhase: (value: typeof phase) => {
      phase = value;
    },
    enableMcp: () => {
      mcpEnabled = true;
    },
  };
}

test("公开静态文件和共享模块表回壳，协议与未知路径保留各自错误类型", async () => {
  const { assetRoot, request } = await fixture();
  for (const pathname of ["/", ...WEB_MODULE_ROUTES.flatMap(({ segment }) => [`/${segment}`, `/${segment}/嵌套/内容?view=current`])]) {
    const response = await request(pathname);
    expect(response.status, pathname).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/html\b/);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe(index);
  }
  const asset = await request("/assets/main.js");
  expect(asset.headers.get("content-type")).toMatch(/javascript/);
  expect(await asset.text()).toBe("export const loaded = true;");
  const head = await request("/assets/main.js", { method: "HEAD" });
  expect(head.status).toBe(200);
  expect(await head.text()).toBe("");
  for (const lang of ["en", "zh"]) {
    for (const name of ["data", "messages"]) {
      const response = await request(`/api/local-emoji/${lang}/${name}.json`);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toMatch(json);
      expect(await response.json()).toEqual({ lang, name });
    }
  }
  rmSync(path.join(assetRoot, "api/local-emoji/en/data.json"));
  for (const pathname of [
    "/api/local-emoji/en/data.json",
    "/assets/missing.js",
    "/wasm/missing.wasm",
    "/mail/oauth/callback?code=example",
    "/mail/oauth/callback/extra",
    "/preview/nonce/note.html",
    "/preview/nonce",
    "/ws/events",
    "/attach",
    "/stop",
    "/status",
    "/unknown",
  ]) {
    const response = await request(pathname);
    expect(response.status, pathname).toBe(404);
    expect(response.headers.get("content-type")).toMatch(plain);
  }
  for (const pathname of ["/mcp", "/mcp/extra", "/api/v1/unknown", "/api/local-emoji/en/unknown.json", "/api/v1/bootstrap", "/api/v1/transfers/handle"]) {
    const response = await request(pathname);
    expect(response.status, pathname).toBe(404);
    expect(response.headers.get("content-type")).toMatch(json);
  }
});

test("按端点和方法分发，登录携旧 cookie 仍进入交换且混用凭据的业务请求被拒", async () => {
  const calls: string[] = [];
  const respond = (kind: string) => (req: IncomingMessage, res: ServerResponse, ingress: PublicIngressMatch) => {
    calls.push(`${kind} ${req.method} ${req.url}`);
    res.setHeader("x-fixture-origin", ingress.origin);
    res.writeHead(204).end();
  };
  const { base, request } = await fixture({
    handlers: { session: respond("session"), capabilities: respond("capability"), mailAttachment: respond("mail attachment"), transfer: respond("transfer"), mailOAuth: respond("oauth"), preview: respond("preview") },
  });
  const mixed = { cookie, authorization: "Bearer fixture-key" };
  for (const [method, pathname] of [
    ["POST", "/api/v1/call"],
    ["GET", "/api/v1/capabilities"],
    ["GET", "/api/v1/operations"],
  ] as const) {
    const response = await request(pathname, { method, headers: mixed });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "ambiguous-credentials" });
  }
  const endpoints = [
    ["POST", "/api/v1/session", "session"],
    ["DELETE", "/api/v1/session", "session"],
    ["GET", "/api/v1/bootstrap", "session"],
    ["POST", "/api/v1/call", "capability"],
    ["GET", "/api/v1/capabilities", "capability"],
    ["GET", "/api/v1/operations?intentId=example", "capability"],
    ["POST", "/api/v1/mail/attachments/handle", "mail attachment"],
    ["GET", "/api/v1/transfers/handle", "transfer"],
    ["PUT", "/api/v1/transfers/handle", "transfer"],
    ["GET", "/mail/oauth/callback?code=example", "oauth"],
    ["GET", "/preview/nonce/subdir/note.html", "preview"],
    ["HEAD", "/preview/nonce/subdir/note.html", "preview"],
  ] as const;
  for (const [method, pathname] of endpoints) {
    const headers = method === "POST" && pathname === "/api/v1/session" ? { ...mixed, origin: base } : { cookie, origin: base };
    const response = await request(pathname, { method, headers });
    expect(response.status, `${method} ${pathname}`).toBe(204);
    expect(response.headers.get("x-fixture-origin")).toBe(base);
  }
  for (const [method, pathname, allow] of [
    ["GET", "/api/v1/session", "POST, DELETE"],
    ["PUT", "/api/v1/mail/attachments/handle", "POST"],
    ["HEAD", "/api/v1/transfers/handle", "GET, PUT"],
    ["POST", "/mail/oauth/callback", "GET"],
    ["POST", "/preview/nonce/note.html", "GET, HEAD"],
  ] as const) {
    const response = await request(pathname, { method });
    expect(response.status, `${method} ${pathname}`).toBe(405);
    expect(response.headers.get("allow")).toBe(allow);
    expect(response.headers.get("content-type")).toMatch(pathname.startsWith("/api/") ? json : plain);
  }
  expect(calls).toEqual(endpoints.map(([method, pathname, kind]) => `${kind} ${method} ${pathname}`));
});

test("直连与保留 Host 的反代分别检查来源，工具无 Origin 与浏览器写请求遵循各自规则", async () => {
  const respond = (_req: IncomingMessage, res: ServerResponse) => res.writeHead(204).end();
  const { base, request, service, config, status } = await fixture({ handlers: { session: respond, capabilities: respond } });
  const api = "/api/v1/call";
  const direct = { origin: base, cookie };
  const forwarded = { forwarded: "host=forwarded.example;proto=http", "x-forwarded-host": "different.example", "x-forwarded-proto": "http" };
  const viaProxy = { host: new URL(proxy).host, origin: proxy, ...forwarded };
  const tool = { authorization: "Bearer fixture-tool", cookie: "unrelated=1" };
  expect((await request(api, { method: "POST", headers: direct })).status).toBe(204);
  expect((await request(api, { method: "POST", headers: { cookie } })).status).toBe(403);
  expect((await request(api, { method: "POST", headers: { ...direct, ...forwarded } })).status).toBe(403);
  expect(await httpStatus(base + api, { method: "POST", headers: { ...direct, host: `localhost:${status.port}` } })).toBe(403);
  expect((await request(api, { method: "POST", headers: { ...direct, origin: proxy } })).status).toBe(403);
  expect(await httpStatus(base + api, { method: "POST", headers: { ...viaProxy, cookie } })).toBe(204);
  expect(await httpStatus(base + api, { method: "POST", headers: { ...viaProxy, origin: base, cookie } })).toBe(403);
  expect((await request(api, { method: "POST", headers: tool })).status).toBe(204);
  expect((await request(api, { method: "POST", headers: { ...tool, origin: proxy } })).status).toBe(403);
  expect(await httpStatus(`${base}/api/v1/bootstrap`, { headers: { host: viaProxy.host, ...forwarded, cookie } })).toBe(204);
  expect((await request("/api/v1/session", { method: "POST", headers: tool })).status).toBe(403);
  const preflight = await request(api, { method: "OPTIONS", headers: { origin: "https://other.example", "access-control-request-method": "POST" } });
  expect(preflight.status).toBe(403);
  expect(preflight.headers.has("access-control-allow-origin")).toBe(false);

  const httpsOnSameHost = `https://${new URL(base).host}`;
  const rebound = await service.configure({ ...config, port: status.port, publicOrigin: httpsOnSameHost });
  expect(rebound).toMatchObject({ state: "running", publicOrigin: httpsOnSameHost, port: status.port });
  expect(await httpStatus(base + api, { method: "POST", headers: direct })).toBe(403);
  expect(await httpStatus(base + api, { method: "POST", headers: { ...direct, origin: httpsOnSameHost, ...forwarded } })).toBe(204);
});

test("健康探针只给存活状态，就绪随 Engine 启动和关闭阶段改变", async () => {
  const { request, setPhase } = await fixture();
  const health = await request("/healthz");
  expect(health.status).toBe(200);
  expect(health.headers.get("content-type")).toMatch(plain);
  expect(await health.text()).toBe("ok");
  for (const [phase, status] of [
    ["starting", 503],
    ["ready", 200],
    ["closing", 503],
  ] as const) {
    setPhase(phase);
    const response = await request("/readyz");
    expect(response.status).toBe(status);
    expect(await response.text()).toBe(phase);
  }
});

test("真实 /mcp 处理器保留 Tool 认证、JSON-RPC 方法错误和会话调用", async () => {
  const { base, request, tokens, tasks, enableMcp } = await fixture();
  const endpoint = `${base}/mcp`;
  const tool = tokens.issue("http");
  const desktop = tokens.issue("desktop");
  const task = tasks.issue({ tools: [], current: () => true, live: () => true, submitted: () => false });
  const disabled = await mcpRequest(endpoint, tool, initializeMcp);
  expect(disabled.status).toBe(404);
  expect(disabled.headers.get("content-type")).toMatch(json);
  enableMcp();
  for (const credential of [null, desktop, task]) {
    const rejected = await mcpRequest(endpoint, credential, initializeMcp, undefined, { headers: { cookie } });
    expect(rejected.status).toBe(401);
    expect(await rejected.json()).toEqual({ error: "未授权" });
  }
  const originRejected = await mcpRequest(endpoint, tool, initializeMcp, undefined, { headers: { origin: proxy } });
  expect(originRejected.status).toBe(403);
  const wrongMethod = await request("/mcp", { method: "PUT", headers: { authorization: `Bearer ${tool}` } });
  expect(wrongMethod.status).toBe(405);
  expect(await wrongMethod.json()).toMatchObject({ jsonrpc: "2.0", error: { code: -32000 } });
  const handle = await openMcpSession(endpoint, tool);
  const list = await mcpRequest(endpoint, tool, mcpRpc("tools/list"), handle);
  expect(list.status).toBe(200);
  expect(await list.json()).toMatchObject({ result: { tools: [expect.objectContaining({ name: "fixture_info" })] } });
  const call = await mcpRequest(endpoint, tool, mcpRpc("tools/call", { name: "fixture_info", arguments: {} }), handle);
  expect(call.status).toBe(200);
  expect(await call.json()).toMatchObject({ result: { structuredContent: { data: "from-public-host" } } });
});
