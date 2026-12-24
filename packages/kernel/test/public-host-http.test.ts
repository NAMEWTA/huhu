import { fixtureEntry, writeWebFixture, writeWebManifest } from "./fixtures/web-assets.js";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { type IncomingMessage, type RequestOptions, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { WEB_MODULE_ROUTES, WebBootstrapSchema } from "@huhu/contracts";
import { directoryInstance, Vault } from "@huhu/vault";
import { expect, onTestFinished, test } from "vitest";
import { z } from "zod";
import {
  CapabilityRegistry,
  Dispatcher,
  EventBus,
  GatewayAudit,
  GatewayTokens,
  IdempotencyStore,
  WebSessions,
  createPublicCapabilityHttpHandler,
  createPublicWebSessionHttp,
  defineCapability,
  type WebSessionGeneration,
  type WebSessionPolicy,
} from "../src/index.js";
import { McpSessions } from "../src/server/mcp-http.js";
import type { MailAttachmentUpload } from "../src/server/mail-attachment-http.js";
import { McpSessionResources } from "../src/server/mcp-registries.js";
import { PublicHostConfigService } from "../src/server/public-host-config.js";
import {
  createPublicHostHttpHandler,
  createPublicMcpHttpHandler,
  type PublicHostHttpOptions,
} from "../src/server/public-host-http.js";
import type { PublicIngressMatch } from "../src/server/public-ingress.js";
import { TaskMcpCredentials } from "../src/server/task-mcp.js";
import { TokenTable } from "../src/server/tokens.js";
import { httpResponse } from "./fixtures/http-response.js";
import { initializeMcp, mcpRequest, mcpRpc, openMcpSession } from "./fixtures/mcp-http.js";

const proxy = "https://workbench.example";
const index = fixtureEntry();
const sessionPath = "/api/v1/session";
const bootstrapPath = "/api/v1/bootstrap";
const json = /^application\/json\b/;
const plain = /^text\/plain\b/;

async function httpStatus(url: string, options: RequestOptions) {
  return (await httpResponse(url, options)).status;
}

async function fixture(
  options: Pick<PublicHostHttpOptions, "handlers"> & {
    policy?: Partial<WebSessionPolicy>;
    uploadMailAttachment?: MailAttachmentUpload;
  } = {},
) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-public-http-"));
  const vaultRoot = path.join(root, "vault");
  const assetRoot = path.join(root, "web");
  mkdirSync(vaultRoot);
  mkdirSync(path.join(assetRoot, "assets"), { recursive: true });
  writeWebFixture(assetRoot, index);
  for (const lang of ["en", "zh"]) {
    mkdirSync(path.join(assetRoot, "api/local-emoji", lang), { recursive: true });
    for (const name of ["data", "messages"])
      writeFileSync(path.join(assetRoot, "api/local-emoji", lang, `${name}.json`), JSON.stringify({ lang, name }));
  }

  writeWebManifest(assetRoot, [
    "web.html",
    "appearance-init.js",
    "assets/main.js",
    ...["en", "zh"].flatMap((lang) => ["data", "messages"].map((name) => `api/local-emoji/${lang}/${name}.json`)),
  ]);
  const vault = await Vault.open(vaultRoot, { create: true });
  const rootIdentity = directoryInstance(vault.root);
  const vaultInstance = rootIdentity ? JSON.stringify([vault.id, ...rootIdentity]) : vault.id;
  const hostVersion = "fixture-host-1";
  const webVersion = "fixture-web-2";
  const registry = new CapabilityRegistry();
  registry.register(
    defineCapability({
      name: "fixture.info",
      plugin: "fixture",
      scope: "read",
      input: z.object({}),
      output: z.string(),
      exposable: true,
      defaultExposed: true,
      handler: () => "from-public-host",
    }),
  );
  registry.register(
    defineCapability({
      name: "fixture.identity",
      plugin: "fixture",
      scope: "read",
      input: z.object({}),
      output: z.unknown(),
      exposable: false,
      defaultExposed: false,
      handler: ({ caller, subject }) => ({ caller, subject }),
    }),
  );
  registry.register(
    defineCapability({
      name: "fixture.desktop",
      plugin: "fixture",
      scope: "read",
      input: z.object({}),
      output: z.string(),
      exposable: false,
      defaultExposed: false,
      desktopOnly: true,
      handler: () => "desktop-only",
    }),
  );
  registry.register(
    defineCapability({
      name: "fixture.inactive",
      plugin: "inactive",
      scope: "read",
      input: z.object({}),
      output: z.string(),
      exposable: false,
      defaultExposed: false,
      handler: () => "inactive",
    }),
  );
  let started!: () => void;
  const startedCall = new Promise<void>((resolve) => {
    started = resolve;
  });
  let aborted!: () => void;
  const abortedCall = new Promise<void>((resolve) => {
    aborted = resolve;
  });
  registry.register(
    defineCapability({
      name: "fixture.wait",
      plugin: "fixture",
      scope: "read",
      input: z.object({}),
      output: z.null(),
      exposable: false,
      defaultExposed: false,
      handler: ({ signal }) =>
        new Promise<null>((resolve) => {
          started();
          signal.addEventListener(
            "abort",
            () => {
              aborted();
              resolve(null);
            },
            { once: true },
          );
        }),
    }),
  );
  const dispatcher = new Dispatcher({
    registry,
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: (plugin) => plugin !== "inactive",
    toolAccess: () => ({ state: "ready", revision: 0, choices: { "fixture.info": true } }),
    grantedPermissions: () => [],
    pluginOrigin: () => "external",
  });
  const tokens = new TokenTable();
  const keys = new GatewayTokens(path.join(vault.stateDir, "gateways.json"), tokens);
  const sessions = new WebSessions({
    vaultId: vault.id,
    vaultInstance,
    policy: {
      ttlMs: 10_000,
      maxSessionsPerKey: 6,
      maxSessions: 12,
      failuresPerAddress: { attempts: 8, windowMs: 5_000 },
      failuresGlobal: { attempts: 12, windowMs: 2_000 },
      ...options.policy,
    },
    authenticateKey: (bearer) => keys.authenticateKey(bearer),
  });
  let activeWeb: WebSessionGeneration | undefined;
  const webSessions = createPublicWebSessionHttp({
    vaultInstance,
    dispatcher,
    hostVersion,
    webVersion,
    generation: (id) => (activeWeb?.generation === id ? activeWeb : undefined),
  });
  const capabilities = createPublicCapabilityHttpHandler({
    dispatcher,
    tokens,
    webSessions,
    ...(options.uploadMailAttachment && { uploadMailAttachment: options.uploadMailAttachment }),
  });
  const tasks = new TaskMcpCredentials();
  const resources = new McpSessionResources({ vaultInstance });
  const serviceLifetime = new AbortController();
  let mcpEnabled = false;
  let phase: ReturnType<PublicHostHttpOptions["enginePhase"]> = "starting";
  let activeMcp: { generation: string; handler: ReturnType<typeof createPublicMcpHttpHandler> } | undefined;
  const handler = createPublicHostHttpHandler({
    assetRoot,
    hostStatus: () => service.status(),
    enginePhase: () => phase,
    mcpHandler: (generation) => (activeMcp?.generation === generation ? activeMcp.handler : undefined),
    webSessions,
    handlers: {
      capabilities,
      ...(options.uploadMailAttachment && { mailAttachment: capabilities }),
      ...options.handlers,
    },
  });
  const service = new PublicHostConfigService(vault, {
    assetRoot,
    handler,
    onBound(_server, generation) {
      const web = sessions.openGeneration(generation);
      activeWeb = web;
      const mcp = new McpSessions(
        {
          dispatcher,
          registry,
          events: new EventBus(() => vault.id),
          mcpHttp: { enabled: () => mcpEnabled },
          mcpSignal: () => serviceLifetime.signal,
        },
        resources,
      );
      activeMcp = { generation, handler: createPublicMcpHttpHandler(mcp, tokens) };
      return () => {
        activeWeb = undefined;
        activeMcp = undefined;
        web.close();
        mcp.close();
      };
    },
  });
  onTestFinished(async () => {
    try {
      tasks.close();
      await service.close();
      sessions.close();
      await vault.close();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  const config = { enabled: true, bind: "127.0.0.1", port: 0, publicOrigin: proxy };
  const status = await service.start("required", config);
  if (status.state !== "running") throw new Error("Public Host did not start");
  const base = `http://127.0.0.1:${status.port}`;
  const request = (pathname: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    // Rebind tests need a new TCP connection after the old listener closes its sockets.
    headers.set("connection", "close");
    return fetch(base + pathname, { signal: AbortSignal.timeout(3_000), ...init, headers });
  };
  return {
    assetRoot,
    base,
    config,
    request,
    service,
    status,
    tokens,
    tasks,
    keys,
    vaultId: vault.id,
    vaultInstance,
    hostVersion,
    webVersion,
    startedCall,
    abortedCall,
    cookieName: `huhu-s-${createHash("sha256").update(vaultInstance).digest("hex").slice(0, 12)}`,
    setPhase: (value: typeof phase) => {
      phase = value;
    },
    enableMcp: () => {
      mcpEnabled = true;
    },
  };
}

test.each(["receiving", "committing", "published"])("公开 Host 邮件附件撤权保留阶段和原句柄 %s", async (phase) => {
  let revoke: (() => void) | undefined;
  const calls: string[] = [];
  const handle = randomUUID();
  const { base, keys, request } = await fixture({
    async uploadMailAttachment(caller, id, body, length, signal, beginCommit) {
      calls.push(caller);
      expect(id).toBe(handle);
      if (phase === "receiving" && revoke) {
        revoke();
        signal.throwIfAborted();
      }
      const bytes = Buffer.from(await new Response(body).arrayBuffer());
      signal.throwIfAborted();
      expect(length).toBe(bytes.length);
      beginCommit();
      revoke?.();
      if (phase === "committing") signal.throwIfAborted();
      return { size: bytes.length, digest: createHash("sha256").update(bytes).digest("hex") };
    },
  });
  const key = keys.create({ name: "Mail", purpose: "web" });
  const tool = keys.create({ name: "Tool", purpose: "tool" });
  const login = await request(sessionPath, {
    method: "POST",
    headers: { origin: base, authorization: `Bearer ${key.token}` },
  });
  const cookie = issuedCookie(login.headers.get("set-cookie"));
  const bootstrap = WebBootstrapSchema.parse(await (await request(bootstrapPath, { headers: { cookie } })).json());
  const upload = (headers: Record<string, string>, body: NonNullable<RequestInit["body"]>) =>
    request(`/api/v1/mail/attachments/${handle}`, {
      method: "POST",
      headers: { origin: base, "content-type": "application/octet-stream", ...headers },
      body,
    });
  const bytes = new Uint8Array(9 * 1024 * 1024).fill(52);
  const response = await upload({ cookie }, bytes);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    ok: true,
    data: { size: bytes.length, digest: createHash("sha256").update(bytes).digest("hex") },
  });
  expect((await upload({ authorization: `Bearer ${tool.token}` }, "x")).status).toBe(403);
  expect((await upload({ cookie, authorization: `Bearer ${tool.token}` }, "x")).status).toBe(400);
  revoke = () => {
    keys.revoke(key.id);
  };
  const after = await upload({ cookie }, "x");
  expect(after.status).toBe(401);
  expect(await after.json()).toMatchObject({
    ok: false,
    error: { retryable: false, details: { outcome: phase === "receiving" ? "rejected" : "unknown", handle } },
  });
  const before = await upload({ cookie }, "x");
  expect(before.status).toBe(401);
  expect(await before.json()).toMatchObject({ ok: false, error: { details: { outcome: "rejected" } } });
  expect(calls).toEqual([`web:${bootstrap.sessionId}`, `web:${bootstrap.sessionId}`]);
});

test("公开静态文件和共享模块表回壳，协议与未知路径保留各自错误类型", async () => {
  const { assetRoot, request } = await fixture();
  for (const pathname of [
    "/",
    ...WEB_MODULE_ROUTES.flatMap(({ segment }) => [`/${segment}`, `/${segment}/嵌套/内容?view=current`]),
  ]) {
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
  for (const pathname of [
    "/mcp",
    "/mcp/extra",
    "/api/v1/unknown",
    "/api/local-emoji/en/unknown.json",
    "/api/v1/transfers/handle",
  ]) {
    const response = await request(pathname);
    expect(response.status, pathname).toBe(404);
    expect(response.headers.get("content-type")).toMatch(json);
  }
  const bootstrap = await request(bootstrapPath);
  expect(bootstrap.status).toBe(401);
  expect(bootstrap.headers.get("content-type")).toMatch(json);
});

test("按端点和方法分发，带过期 Cookie 的混用凭据业务请求也被拒", async () => {
  const calls: string[] = [];
  const respond = (kind: string) => (req: IncomingMessage, res: ServerResponse, ingress: PublicIngressMatch) => {
    calls.push(`${kind} ${req.method} ${req.url}`);
    res.setHeader("x-fixture-origin", ingress.origin);
    res.writeHead(204).end();
  };
  const { base, request, cookieName } = await fixture({
    handlers: {
      capabilities: respond("capability"),
      mailAttachment: respond("mail attachment"),
      transfer: respond("transfer"),
      mailOAuth: respond("oauth"),
      preview: respond("preview"),
    },
  });
  const cookie = `${cookieName}=old-session`;
  const mixed = { cookie, authorization: "Bearer fixture-key" };
  for (const [method, pathname] of [
    ["POST", "/api/v1/call"],
    ["GET", "/api/v1/capabilities"],
    ["GET", "/api/v1/operations"],
  ] as const) {
    const response = await request(pathname, { method, headers: mixed });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT", message: "ambiguous-credentials" },
    });
  }
  const endpoints = [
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
    const response = await request(pathname, { method, headers: { cookie, origin: base } });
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
  const { base, request, service, config, status, cookieName } = await fixture({ handlers: { capabilities: respond } });
  const cookie = `${cookieName}=old-session`;
  const api = "/api/v1/call";
  const direct = { origin: base, cookie };
  const forwarded = {
    forwarded: "host=forwarded.example;proto=http",
    "x-forwarded-host": "different.example",
    "x-forwarded-proto": "http",
  };
  const viaProxy = { host: new URL(proxy).host, origin: proxy, ...forwarded };
  const tool = { authorization: "Bearer fixture-tool", cookie: "unrelated=1" };
  expect((await request(api, { method: "POST", headers: direct })).status).toBe(204);
  expect((await request(api, { method: "POST", headers: { cookie } })).status).toBe(403);
  expect((await request(api, { method: "POST", headers: { ...direct, ...forwarded } })).status).toBe(403);
  expect(
    await httpStatus(base + api, { method: "POST", headers: { ...direct, host: `localhost:${status.port}` } }),
  ).toBe(403);
  expect((await request(api, { method: "POST", headers: { ...direct, origin: proxy } })).status).toBe(403);
  expect(await httpStatus(base + api, { method: "POST", headers: { ...viaProxy, cookie } })).toBe(204);
  expect(await httpStatus(base + api, { method: "POST", headers: { ...viaProxy, origin: base, cookie } })).toBe(403);
  expect((await request(api, { method: "POST", headers: tool })).status).toBe(204);
  expect((await request(api, { method: "POST", headers: { ...tool, origin: proxy } })).status).toBe(403);
  expect(await httpStatus(`${base}${bootstrapPath}`, { headers: { host: viaProxy.host, ...forwarded, cookie } })).toBe(
    401,
  );
  expect((await request("/api/v1/session", { method: "POST", headers: tool })).status).toBe(403);
  const preflight = await request(api, {
    method: "OPTIONS",
    headers: { origin: "https://other.example", "access-control-request-method": "POST" },
  });
  expect(preflight.status).toBe(403);
  expect(preflight.headers.has("access-control-allow-origin")).toBe(false);

  const httpsOnSameHost = `https://${new URL(base).host}`;
  const rebound = await service.configure({ ...config, port: status.port, publicOrigin: httpsOnSameHost });
  expect(rebound).toMatchObject({ state: "running", publicOrigin: httpsOnSameHost, port: status.port });
  expect(await httpStatus(base + api, { method: "POST", headers: direct })).toBe(403);
  expect(
    await httpStatus(base + api, { method: "POST", headers: { ...direct, origin: httpsOnSameHost, ...forwarded } }),
  ).toBe(204);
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
  const { base, request, tokens, tasks, enableMcp, cookieName } = await fixture();
  const endpoint = `${base}/mcp`;
  const tool = tokens.issue("http");
  const desktop = tokens.issue("desktop");
  const task = tasks.issue({ tools: [], current: () => true, live: () => true, submitted: () => false });
  const disabled = await mcpRequest(endpoint, tool, initializeMcp);
  expect(disabled.status).toBe(404);
  expect(disabled.headers.get("content-type")).toMatch(json);
  enableMcp();
  for (const credential of [null, desktop, task]) {
    const rejected = await mcpRequest(endpoint, credential, initializeMcp, undefined, {
      headers: { cookie: `${cookieName}=old-session` },
    });
    expect(rejected.status).toBe(401);
    expect(await rejected.json()).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED", message: "未授权" } });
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

function issuedCookie(header: string | null | undefined): string {
  if (!header) throw new Error("Expected a Set-Cookie response");
  return header.split(";", 1)[0]!;
}

test("公开 HTTP 用真实 Web Key 登录，bootstrap 发现当前 Web 能力并保留草稿归属", async () => {
  const {
    request,
    base,
    keys,
    cookieName,
    vaultId,
    vaultInstance,
    hostVersion,
    webVersion,
    status,
    config,
    service,
    enableMcp,
  } = await fixture();
  const key = keys.create({ name: "Web A", purpose: "web" });
  const other = keys.create({ name: "Web B", purpose: "web" });
  const tool = keys.create({ name: "Tool", purpose: "tool" });
  const login = (bearer: string, cookie?: string) =>
    request(sessionPath, {
      method: "POST",
      headers: { origin: base, authorization: `Bearer ${bearer}`, ...(cookie && { cookie }) },
    });
  const bootstrap = async (cookie: string) => {
    const response = await request(bootstrapPath, { headers: { cookie } });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const raw = await response.text();
    expect(raw).not.toContain(key.id);
    expect(raw).not.toContain(key.token);
    return WebBootstrapSchema.parse(JSON.parse(raw));
  };
  expect(
    (await request(sessionPath, { method: "POST", headers: { authorization: `Bearer ${key.token}` } })).status,
  ).toBe(403);
  expect((await login(tool.token)).status).toBe(401);
  expect((await request(bootstrapPath, { headers: { authorization: `Bearer ${key.token}` } })).status).toBe(401);

  const first = await login(key.token, `${cookieName}=stale`);
  expect(first.status).toBe(204);
  expect(first.headers.get("cache-control")).toBe("no-store");
  const setCookie = first.headers.get("set-cookie");
  expect(setCookie).toContain("Path=/; HttpOnly; SameSite=Strict");
  expect(setCookie).not.toContain("Secure");
  expect(setCookie).not.toContain("Domain");
  expect(setCookie).not.toContain(key.token);
  expect(setCookie).toMatch(new RegExp(`^${cookieName}=[A-Za-z0-9_-]{43}; Max-Age=\\d+`));

  const firstCookie = issuedCookie(setCookie);
  const firstBootstrap = await bootstrap(firstCookie);
  expect(firstBootstrap).toEqual({
    vaultId,
    vaultInstance,
    sessionId: expect.any(String),
    generation: status.generation,
    hostVersion,
    webVersion,
    capabilities: [{ name: "fixture.identity" }, { name: "fixture.info" }, { name: "fixture.wait" }],
    draftScopeId: createHash("sha256")
      .update(JSON.stringify(["huhu-draft", vaultInstance, key.id]))
      .digest("base64url"),
  });
  const call = (capability: string) =>
    request("/api/v1/call", {
      method: "POST",
      headers: { origin: base, cookie: firstCookie, "content-type": "application/json" },
      body: JSON.stringify({ capability, input: {}, requestId: "fixture-session-identity" }),
    });
  const identity = await call("fixture.identity");
  expect(await identity.json()).toMatchObject({
    ok: true,
    data: { caller: `web:${firstBootstrap.sessionId}`, subject: key.id },
  });
  expect(await (await call("fixture.desktop")).json()).toMatchObject({
    ok: false,
    error: { code: "PERMISSION_DENIED" },
  });
  expect((await request("/api/v1/capabilities", { headers: { authorization: `Bearer ${key.token}` } })).status).toBe(
    401,
  );
  enableMcp();
  const shortToken = firstCookie.slice(firstCookie.indexOf("=") + 1);
  for (const bearer of [key.token, shortToken])
    expect((await mcpRequest(`${base}/mcp`, bearer, initializeMcp)).status).toBe(401);

  const refused = await login(tool.token, firstCookie);
  expect(refused.status).toBe(401);
  expect(refused.headers.get("set-cookie")).toBeNull();
  expect((await bootstrap(firstCookie)).sessionId).toBe(firstBootstrap.sessionId);

  const renewed = issuedCookie((await login(key.token, firstCookie)).headers.get("set-cookie"));
  const renewedBootstrap = await bootstrap(renewed);
  expect(renewedBootstrap.sessionId).not.toBe(firstBootstrap.sessionId);
  expect(renewedBootstrap.draftScopeId).toBe(firstBootstrap.draftScopeId);
  expect((await request(bootstrapPath, { headers: { cookie: firstCookie } })).status).toBe(401);

  const rebound = await service.configure({ ...config, port: status.port, publicOrigin: "https://rebound.example" });
  if (rebound.state !== "running") throw new Error("Public Host did not rebind");
  expect(rebound.generation).not.toBe(renewedBootstrap.generation);
  expect((await request(bootstrapPath, { headers: { cookie: renewed } })).status).toBe(401);
  const reboundCookie = issuedCookie((await login(key.token, renewed)).headers.get("set-cookie"));
  expect(await bootstrap(reboundCookie)).toMatchObject({
    generation: rebound.generation,
    draftScopeId: firstBootstrap.draftScopeId,
  });

  keys.revoke(key.id);
  expect((await login(key.token, reboundCookie)).status).toBe(401);
  const switched = issuedCookie((await login(other.token, reboundCookie)).headers.get("set-cookie"));
  expect((await bootstrap(switched)).draftScopeId).not.toBe(firstBootstrap.draftScopeId);
  const logout = await request(sessionPath, { method: "DELETE", headers: { origin: base, cookie: switched } });
  expect(logout.status).toBe(204);
  expect(logout.headers.get("set-cookie")).toContain(`${cookieName}=; Max-Age=0; Path=/`);
  expect((await request(bootstrapPath, { headers: { cookie: switched } })).status).toBe(401);
  const staleLogout = await request(sessionPath, { method: "DELETE", headers: { origin: base, cookie: switched } });
  expect(staleLogout.status).toBe(401);
  expect(staleLogout.headers.get("set-cookie")).toContain("Max-Age=0");
});

test("HTTPS 反代按匹配的公开来源设置和清除 Secure Cookie，业务以同一名称拒绝混用", async () => {
  const { base, keys, cookieName, vaultInstance } = await fixture();
  const web = keys.create({ name: "Web", purpose: "web" });
  const tool = keys.create({ name: "Tool", purpose: "tool" });
  const proxyHeaders = { host: new URL(proxy).host, origin: proxy, "x-forwarded-proto": "http" };
  const exchange = await httpResponse(base + sessionPath, {
    method: "POST",
    headers: { ...proxyHeaders, authorization: `Bearer ${web.token}` },
  });
  expect(exchange.status).toBe(204);
  const issued = exchange.headers["set-cookie"]?.[0];
  const cookie = issuedCookie(issued);
  expect(cookie).toMatch(new RegExp(`^__Host-${cookieName}=[A-Za-z0-9_-]{43}$`));
  expect(issued).toContain("Path=/; HttpOnly; Secure; SameSite=Strict");
  expect(issued).not.toContain("Domain");
  const bootstrap = await httpResponse(base + bootstrapPath, { headers: { ...proxyHeaders, cookie } });
  expect(bootstrap.status).toBe(200);
  expect(WebBootstrapSchema.parse(JSON.parse(bootstrap.body)).vaultInstance).toBe(vaultInstance);

  for (const candidate of [cookie, `__Host-${cookieName}=bad[session]`]) {
    const mixed = await httpResponse(base + "/api/v1/capabilities", {
      headers: { ...proxyHeaders, cookie: candidate, authorization: `Bearer ${tool.token}` },
    });
    expect(mixed.status).toBe(400);
    expect(JSON.parse(mixed.body)).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT", message: "ambiguous-credentials" },
    });
  }
  const otherCookieName = await httpResponse(base + "/api/v1/capabilities", {
    headers: { ...proxyHeaders, cookie: `${cookieName}=unrelated-on-https`, authorization: `Bearer ${tool.token}` },
  });
  expect(otherCookieName.status).toBe(200);

  const crossOrigin = await httpResponse(base + sessionPath, {
    method: "DELETE",
    headers: { ...proxyHeaders, origin: base, cookie },
  });
  expect(crossOrigin.status).toBe(403);
  expect(crossOrigin.headers["set-cookie"]).toBeUndefined();
  const logout = await httpResponse(base + sessionPath, { method: "DELETE", headers: { ...proxyHeaders, cookie } });
  expect(logout.status).toBe(204);
  expect(logout.headers["set-cookie"]?.[0]).toContain(`__Host-${cookieName}=; Max-Age=0; Path=/`);
  expect(logout.headers["set-cookie"]?.[0]).toContain("HttpOnly; Secure; SameSite=Strict");
  expect(await httpStatus(base + bootstrapPath, { headers: { ...proxyHeaders, cookie } })).toBe(401);
});

test("会话到期后可用原 Key 重登，撤销 Key 会取消同一 Cookie 的在途业务请求", async () => {
  const { base, request, keys, startedCall, abortedCall } = await fixture({ policy: { ttlMs: 1_000 } });
  const web = keys.create({ name: "Web", purpose: "web" });
  const login = (cookie?: string) =>
    request(sessionPath, {
      method: "POST",
      headers: { origin: base, authorization: `Bearer ${web.token}`, ...(cookie && { cookie }) },
    });
  const oldCookie = issuedCookie((await login()).headers.get("set-cookie"));
  expect((await request(bootstrapPath, { headers: { cookie: oldCookie } })).status).toBe(200);
  await expect
    .poll(
      async () => {
        const res = await request(bootstrapPath, { headers: { cookie: oldCookie } });
        await res.text();
        return res.status;
      },
      { timeout: 3_000 },
    )
    .toBe(401);
  const currentCookie = issuedCookie((await login(oldCookie)).headers.get("set-cookie"));
  const pending = request("/api/v1/call", {
    method: "POST",
    headers: { origin: base, cookie: currentCookie, "content-type": "application/json" },
    body: JSON.stringify({ capability: "fixture.wait", input: {}, requestId: "fixture-revocation" }),
  });
  await startedCall;
  expect(keys.revoke(web.id)).toBe(true);
  await abortedCall;
  expect((await pending).status).toBe(401);
  expect((await request(bootstrapPath, { headers: { cookie: currentCookie } })).status).toBe(401);
});

test("反代下按 socket 统计失败，Retry-After 不受转发地址影响", async () => {
  const { base, keys } = await fixture({
    policy: {
      failuresPerAddress: { attempts: 2, windowMs: 5_000 },
      failuresGlobal: { attempts: 10, windowMs: 5_000 },
    },
  });
  const web = keys.create({ name: "Web", purpose: "web" });
  const login = (bearer: string, forwarded: string) =>
    httpResponse(base + sessionPath, {
      method: "POST",
      headers: {
        host: new URL(proxy).host,
        origin: proxy,
        authorization: `Bearer ${bearer}`,
        "x-forwarded-for": forwarded,
      },
    });
  expect((await login("missing", "192.0.2.1")).status).toBe(401);
  expect((await login("missing", "192.0.2.2")).status).toBe(401);
  const denied = await login(web.token, "192.0.2.3");
  expect(denied.status).toBe(429);
  expect(denied.headers["retry-after"]).toBe("5");
  expect(denied.headers["set-cookie"]).toBeUndefined();
});
