import { fixtureEntry, writeWebFixture } from "../../../packages/kernel/test/fixtures/web-assets.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  EVENT_PAYLOADS,
  AccessKeyCreateResultSchema,
  WorkbenchAccessKeySchema,
  CapabilityResultSchema,
  WebBootstrapSchema,
} from "@huhu/contracts";
import {
  CapabilityRegistry,
  Dispatcher,
  EventBus,
  GatewayAudit,
  GatewayTokens,
  IdempotencyStore,
  KnowledgeAccessGate,
  McpRegistries,
  McpSessionResources,
  TokenTable,
} from "@huhu/kernel";
import { MAIL_WEB_OAUTH_SERVICE, type MailWebOAuthCallback } from "@huhu/plugin-mail/engine";
import { directoryInstance, Vault } from "@huhu/vault";
import { assert, expect, test } from "vitest";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { httpResponse } from "../../../packages/kernel/test/fixtures/http-response.js";
import { createEnginePublicHost } from "../src/public-host.js";

test("公开监听把当前 Vault、工作台、Key 管理和 MCP 接到同一端口，重配时结束该代会话", async () => {
  using files = mkdtempDisposableSync(path.join(tmpdir(), "huhu-engine-public-"));
  const root = path.join(files.path, "vault");
  mkdirSync(root);
  const vault = await Vault.open(root, { create: true });
  const vaultInstance = JSON.stringify([vault.id, ...directoryInstance(vault.root)!]);
  const assets = path.join(files.path, "web");
  mkdirSync(assets);
  writeWebFixture(assets, fixtureEntry("Huhu"));
  const registry = new CapabilityRegistry();
  const events = new EventBus(() => vault.id);
  const updates: string[] = [];
  events.subscribe((event) => {
    if (event.type !== "entity.changed") return;
    const change = EVENT_PAYLOADS["entity.changed"].parse(event.payload);
    if (change.kind === "gateway" && change.op === "updated") updates.push(change.id);
  });
  const tokens = new TokenTable();
  const keys = new GatewayTokens(path.join(vault.stateDir, "gateways.json"), tokens);
  const knowledgeAccess = new KnowledgeAccessGate(
    vault.root,
    () => ({ active: false, available: true, roots: [], paths: [], grants: [] }),
    () => [],
  );
  const dispatcher = new Dispatcher({
    registry,
    knowledgeAccess,
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: () => true,
    toolAccess: () => ({ state: "ready", revision: 0, choices: {} }),
    grantedPermissions: () => [],
    pluginOrigin: () => "builtin",
  });
  const proxy = new URL("https://workbench.example.test");
  let mailEnabled = true;
  const callbackOrigins: string[] = [];
  const callback: MailWebOAuthCallback = (_req, res, origin) => {
    callbackOrigins.push(origin);
    res.writeHead(204).end();
  };
  const services = new Map<string, unknown>([[MAIL_WEB_OAUTH_SERVICE, callback]]);
  const owner = createEnginePublicHost({
    vault,
    vaultInstance,
    assetRoot: assets,
    hostVersion: "test-engine",
    webVersion: "test-web",
    engineMode: "resident",
    localMcpStatus: () => ({
      enabled: true,
      url: "http://127.0.0.1:3761/mcp",
      activePort: 3761,
      configuredPort: null,
      restartRequired: false,
    }),
    dispatcher,
    registry,
    events,
    tokens,
    keys,
    knowledgeAccess,
    registries: new McpRegistries(),
    resources: new McpSessionResources({ vaultInstance }),
    enginePhase: () => "ready",
    mcpHttp: { enabled: () => true },
    pluginEnabled: (id) => id !== "mail" || mailEnabled,
    getService: <T>(name: string) => services.get(name) as T | undefined,
  });
  try {
    const config = { enabled: true, bind: "127.0.0.1", port: 0, publicOrigin: proxy.origin };
    const current = await owner.host.configure(config);
    assert(current.state === "running");
    const base = `http://127.0.0.1:${current.port}`;
    const web = owner.keys.create({ name: "工作台", purpose: "web" });
    const tool = owner.keys.create({ name: "工具", purpose: "tool" });
    expect(await (await fetch(base + "/readyz")).text()).toBe("ready");
    const login = await fetch(base + "/api/v1/session", {
      method: "POST",
      headers: { origin: base, authorization: "Bearer " + web.token },
    });
    expect(login.status).toBe(204);
    const cookie = login.headers.get("set-cookie")!.split(";", 1)[0]!;
    const bootstrap = WebBootstrapSchema.parse(
      await (await fetch(base + "/api/v1/bootstrap", { headers: { cookie } })).json(),
    );
    expect(bootstrap).toMatchObject({
      vaultId: vault.id,
      vaultInstance,
      generation: current.generation,
      hostVersion: "test-engine",
      webVersion: "test-web",
    });
    expect(bootstrap.capabilities.map((c) => c.name)).toContain("host.status");
    expect(bootstrap.capabilities.map((c) => c.name)).not.toContain("host.configure");
    expect(updates).toContain("host");
    expect(updates).toContain(web.id);
    updates.length = 0;
    const principal = owner.principal(`web:${bootstrap.sessionId}`, web.id);
    assert(principal);
    expect(owner.callbackOrigin(principal)).toBeUndefined();
    expect(owner.principal(principal.caller, tool.id)).toBeNull();
    async function call(capability: string, input: unknown, headers: Record<string, string>) {
      const response = await fetch(base + "/api/v1/call", {
        method: "POST",
        headers: { ...headers, origin: base, "content-type": "application/json" },
        body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
      });
      return CapabilityResultSchema.parse(await response.json());
    }
    const creation = await call("access.keys.create", { name: "第二台", purpose: "web" }, { cookie });
    assert(creation.ok);
    const created = AccessKeyCreateResultSchema.parse(creation.data);
    expect(created.purpose).toBe("web");
    expect(readFileSync(path.join(vault.stateDir, "gateways.json"), "utf8")).not.toContain(created.token);
    const listing = await call("access.keys.list", {}, { cookie });
    assert(listing.ok);
    expect(WorkbenchAccessKeySchema.array().parse(listing.data)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: created.id, purpose: "web", sessions: 0 }),
        expect.objectContaining({ id: web.id, sessions: 1 }),
      ]),
    );
    expect(await call("host.status", {}, { cookie })).toMatchObject({
      ok: true,
      data: { listener: { state: "running" }, engineMode: "resident", mcpEnabled: true, localMcpUrl: null },
    });
    expect(JSON.stringify(listing)).not.toContain(created.token);
    const proxyHeaders = { host: proxy.host, origin: proxy.origin };
    const proxyLogin = await httpResponse(base + "/api/v1/session", {
      method: "POST",
      headers: { ...proxyHeaders, authorization: "Bearer " + created.token },
    });
    expect(proxyLogin.status).toBe(204);
    const proxyCookie = proxyLogin.headers["set-cookie"]?.[0]?.split(";", 1)[0];
    assert(proxyCookie);
    const proxyBootstrap = await httpResponse(base + "/api/v1/bootstrap", {
      headers: { ...proxyHeaders, cookie: proxyCookie },
    });
    const proxySession = WebBootstrapSchema.parse(JSON.parse(proxyBootstrap.body));
    const proxyPrincipal = owner.principal(`web:${proxySession.sessionId}`, created.id);
    assert(proxyPrincipal);
    expect(owner.callbackOrigin(proxyPrincipal)).toBe(proxy.origin);
    const callbackUrl = base + "/mail/oauth/callback";
    const refused = await fetch(callbackUrl);
    expect(refused.status).toBe(403);
    expect(refused.headers.get("cache-control")).toBe("no-store");
    expect((await httpResponse(callbackUrl, { headers: { host: proxy.host } })).status).toBe(204);
    mailEnabled = false;
    expect((await httpResponse(callbackUrl, { headers: { host: proxy.host } })).status).toBe(404);
    expect(callbackOrigins).toEqual([proxy.origin]);
    const bearer = { authorization: "Bearer " + tool.token };
    for (const [name, input] of [
      ["access.keys.list", {}],
      ["access.keys.create", { name: "第三台", purpose: "web" }],
      ["access.keys.revoke", { id: web.id }],
    ] as const)
      expect(await call(name, input, bearer)).toMatchObject({ ok: false });
    const mcpUrl = base + "/mcp";
    const handle = await openMcpSession(mcpUrl, tool.token);
    const tools = await mcpRequest(mcpUrl, tool.token, mcpRpc("tools/list"), handle);
    expect(tools.status).toBe(200);
    expect(JSON.stringify(await tools.json())).not.toContain("access_keys_create");
    await owner.host.configure({ ...config, enabled: false });
    expect(principal.signal.aborted).toBe(true);
    expect(owner.callbackOrigin(proxyPrincipal)).toBeUndefined();
    expect(updates).toContain(web.id);
    expect(owner.principal(principal.caller, web.id)).toBeNull();
    const next = await owner.host.configure(config);
    assert(next.state === "running");
    expect(next.generation).not.toBe(current.generation);
    expect((await fetch(`http://127.0.0.1:${next.port}/api/v1/bootstrap`, { headers: { cookie } })).status).toBe(401);
  } finally {
    await owner.close();
    await vault.close();
  }
});
