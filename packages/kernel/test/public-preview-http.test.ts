import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { getRequestListener } from "@hono/node-server";
import { PluginManifestSchema } from "@huhu/contracts";
import { OperationLog, SemanticRepository, SystemDeletion, Vault, VaultIndex } from "@huhu/vault";
import { Hono } from "hono";
import { expect, onTestFinished, test } from "vitest";
import { z } from "zod";
import notesManifest from "../../../plugins/notes/huhu-plugin.json";
import * as notes from "../../../plugins/notes/src/engine/index.js";
import {
  CapabilityRegistry,
  createHuhuContext,
  createPublicHostHttpHandler,
  createPublicWebSessionHttp,
  Dispatcher,
  EventBus,
  GatewayAudit,
  GatewayTokens,
  IdempotencyStore,
  KnowledgeAccessGate,
  PluginManager,
  PublicHostConfigService,
  TokenTable,
  WebSessions,
  type PublicIngressMatch,
  type WebSessionGeneration,
} from "../src/index.js";
import { registerCapabilityHttp, type CapabilityHttpEnv } from "../src/server/capability-http.js";
import { PublicHtmlPreviews } from "../src/server/public-preview-http.js";

const documentPath = "Docs/保存预览.html";
const scriptPath = "Docs/assets/module.js";
const imagePath = "Docs/assets/pixel.png";
const privatePath = "Memories/private.png";
const unlistedPath = "Docs/assets/unlisted.png";
const document = '<!doctype html><script type="module" src="assets/module.js"></script><img src="assets/pixel.png" alt="">';
const module = 'document.body.dataset.loaded = "yes";';
const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgaPj/HwAEggJ/59habAAAAABJRU5ErkJggg==", "base64");

async function fixture(sessionTtl = 30 * 60_000) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-saved-html-preview-"));
  onTestFinished(() => rmSync(root, { force: true, recursive: true }));
  const vaultRoot = path.join(root, "vault");
  mkdirSync(vaultRoot);
  const vault = await Vault.open(vaultRoot, { create: true });
  const assetRoot = path.join(root, "web");
  mkdirSync(assetRoot);
  writeFileSync(path.join(assetRoot, "index.html"), "<!doctype html><title>Workbench</title>");
  const save = (relative: string, data: string | Buffer) => {
    const absolute = path.join(vault.root, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, data);
  };
  save(documentPath, document);
  save(scriptPath, module);
  for (const image of [imagePath, unlistedPath, privatePath]) save(image, pixel);

  const registry = new CapabilityRegistry();
  const manifest = PluginManifestSchema.parse(notesManifest);
  registry.declareDescriptors("notes", notes.notesCapabilityDescriptors, manifest.contributes.capabilities);
  const events = new EventBus(() => vault.id);
  const index = new VaultIndex(vault.root);
  const repo = new SemanticRepository(vault.files, new OperationLog(vault.files, path.join(vault.stateDir, "operations")));
  const deletion = new SystemDeletion(vault.files, async () => false);
  const integration = createHuhuContext({
    registry,
    events,
    vault: { vaultId: vault.id, files: vault.files, stateDir: vault.stateDir, index, repo, deletion },
    call: async () => null,
  });
  const plugins = new PluginManager(integration.root, integration.facade, events);
  let managedRoots = ["Memories"];
  const knowledge = new KnowledgeAccessGate(
    vault.root,
    () => ({ active: true, available: true, roots: managedRoots, paths: [], grants: [] }),
    () => [],
  );
  const dispatcher = new Dispatcher({
    registry,
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: (id) => plugins.isEnabled(id),
    grantedPermissions: (id) => plugins.permissionsOf(id),
    pluginOrigin: (id) => plugins.originOf(id),
    toolAccess: () => ({ state: "ready", revision: 0, choices: { "notes.preview.grant": true } }),
    knowledgeAccess: knowledge,
  });
  const keys = new GatewayTokens(path.join(vault.stateDir, "gateways.json"), new TokenTable());
  const key = keys.create({ name: "Preview", purpose: "web" });
  const sessions = new WebSessions({
    vaultId: vault.id,
    vaultInstance: vault.id,
    policy: { ttlMs: sessionTtl, maxSessions: 6, maxSessionsPerKey: 4, failuresPerAddress: { attempts: 8, windowMs: 5_000 }, failuresGlobal: { attempts: 12, windowMs: 2_000 } },
    authenticateKey: (bearer) => keys.authenticateKey(bearer),
  });
  let current: WebSessionGeneration | undefined;
  let advanceBy = 0;
  const previews = new PublicHtmlPreviews({
    root: vault.root,
    session: (caller, subject) => current?.principal(caller, subject) ?? null,
    allowPath: (principal, relative) => plugins.isEnabled("notes") && knowledge.guard(principal).allowPath(relative),
    now: () => Date.now() + advanceBy,
  });
  plugins.register({
    manifest,
    apply: (ctx, api) => {
      notes.apply(ctx, api, { preview: previews });
    },
  });
  const webSessions = createPublicWebSessionHttp({
    vaultInstance: vault.id,
    dispatcher,
    hostVersion: "fixture-host-1",
    webVersion: "fixture-web-1",
    generation: (id) => (current?.generation === id ? current : undefined),
  });
  const capabilityApp = new Hono<CapabilityHttpEnv>();
  const matches = new WeakMap<IncomingMessage, PublicIngressMatch>();
  registerCapabilityHttp(capabilityApp, dispatcher, (c) => {
    const req = c.env.incoming;
    const ingress = matches.get(req);
    const principal = ingress && webSessions.authenticate(req.headers.cookie, ingress);
    return principal || c.json({ error: "未授权" }, 401);
  });
  const capabilities = getRequestListener(capabilityApp.fetch);
  const handler = createPublicHostHttpHandler({
    assetRoot,
    hostStatus: () => service.status(),
    enginePhase: () => "ready",
    webSessions,
    handlers: {
      preview: previews.handle,
      capabilities(req, res, ingress) {
        matches.set(req, ingress);
        void capabilities(req, res);
      },
    },
  });
  const service = new PublicHostConfigService(vault, {
    assetRoot,
    handler,
    onBound(_server, generation) {
      const bound = sessions.openGeneration(generation);
      current = bound;
      return () => {
        current = undefined;
        bound.close();
      };
    },
  });
  onTestFinished(async () => {
    await service.close();
    sessions.close();
    previews.close();
    await plugins.disable("notes");
    await vault.close();
  });
  expect(await plugins.enable("notes"), plugins.error("notes")).toBe("active");
  const status = await service.start("required", { enabled: true, bind: "127.0.0.1", port: 0 });
  if (status.state !== "running") throw new Error("Public Host did not start");
  const origin = `http://127.0.0.1:${status.port}`;
  const request = (url: string, init?: RequestInit) => fetch(new URL(url, origin), { signal: AbortSignal.timeout(3_000), ...init });
  const login = await request("/api/v1/session", { method: "POST", headers: { origin, authorization: `Bearer ${key.token}` } });
  expect(login.status).toBe(204);
  const cookie = login.headers.get("set-cookie")!.split(";", 1)[0]!;
  const call = (capability: string, input: unknown, authenticated = true) =>
    request("/api/v1/call", {
      method: "POST",
      headers: { origin, "content-type": "application/json", ...(authenticated && { cookie }) },
      body: JSON.stringify({ requestId: randomUUID(), capability, input }),
    });
  const saved = z.object({ ok: z.literal(true), data: z.object({ path: z.literal(documentPath), text: z.literal(document), version: z.string() }) }).parse(await (await call("notes.read", { path: documentPath })).json());
  const input = { path: documentPath, expectedVersion: saved.data.version, resources: [scriptPath, imagePath] };
  const grant = async () => {
    const result = await (await call("notes.preview.grant", input)).json();
    return z.object({ ok: z.literal(true), data: z.object({ url: z.string().regex(/^\/preview\/[0-9a-f]{32}\//), expiresAt: z.iso.datetime() }) }).parse(result).data;
  };
  return {
    origin,
    request,
    call,
    dispatcher,
    grant,
    input,
    save,
    confineTo: (roots: string[]) => {
      managedRoots = roots;
    },
    advance: (ms: number) => {
      advanceBy = ms;
    },
    revoke: () => keys.revoke(key.id),
    logout: () => request("/api/v1/session", { method: "DELETE", headers: { origin, cookie } }),
  };
}

test("真实 Notes 会话按保存版本签发预览，直开 HTML 及相对 JS 和图片沿公开路由读取", async () => {
  const { origin, request, call, dispatcher, grant, input } = await fixture();
  expect((await call("notes.preview.grant", input, false)).status).toBe(401);
  expect(dispatcher.discover("http").some(({ name }) => name === "notes.preview.grant")).toBe(false);
  await expect(dispatcher.call("desktop", { requestId: randomUUID(), capability: "notes.preview.grant", input })).resolves.toMatchObject({
    ok: false,
    error: { code: "PERMISSION_DENIED" },
  });
  expect(await (await call("notes.preview.grant", { ...input, subject: "supplied-by-client" })).json()).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  expect(await (await call("notes.preview.grant", { ...input, expectedVersion: "stale" })).json()).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(await (await call("notes.preview.grant", { ...input, resources: [privatePath] })).json()).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  const { url } = await grant();
  const relative = (suffix: string) => new URL(suffix, origin + url);
  const html = await request(url);
  expect(html.status).toBe(200);
  expect(await html.text()).toBe(document);
  expect(html.headers.get("content-type")).toMatch(/^text\/html/);
  expect(html.headers.get("cache-control")).toBe("no-store");
  expect(html.headers.get("referrer-policy")).toBe("no-referrer");
  expect(html.headers.get("x-content-type-options")).toBe("nosniff");
  expect(html.headers.has("set-cookie")).toBe(false);
  const csp = html.headers.get("content-security-policy")!;
  expect(csp).toContain("sandbox allow-scripts;");
  expect(csp).toContain("script-src 'self' 'unsafe-inline'");
  expect(csp).toContain("connect-src 'none'");
  expect(csp).toContain("frame-ancestors 'self'");

  const opaque = { headers: { origin: "null" } };
  expect((await request(url, opaque)).headers.has("access-control-allow-origin")).toBe(false);
  const script = await request(relative("assets/module.js").href, opaque);
  expect(script.status).toBe(200);
  expect(script.headers.get("content-type")).toMatch(/^text\/javascript/);
  expect(script.headers.get("access-control-allow-origin")).toBe("null");
  expect(script.headers.has("access-control-allow-credentials")).toBe(false);
  expect(await script.text()).toBe(module);
  const image = await request(relative("assets/pixel.png").href);
  expect(image.status).toBe(200);
  expect(image.headers.get("content-type")).toBe("image/png");
  expect(Buffer.from(await image.arrayBuffer())).toEqual(pixel);
  const head = await request(relative("assets/pixel.png").href, { ...opaque, method: "HEAD" });
  expect(head.status).toBe(200);
  expect(head.headers.get("content-length")).toBe(String(pixel.length));
  expect(await head.text()).toBe("");

  expect((await request(relative("assets/unlisted.png").href, opaque)).status).toBe(404);
  expect((await request(relative("../Memories/private.png").href, opaque)).status).toBe(404);
  expect((await request("/api/v1/bootstrap", opaque)).status).toBe(403);
  expect((await request(url, { ...opaque, method: "POST" })).status).toBe(403);
  expect((await request(url, { headers: { origin }, method: "POST" })).status).toBe(405);
  expect((await request(url, { headers: { origin: "https://outside.example" } })).status).toBe(403);
});

test("公开预览逐请求复查知识范围和固定资源版本，HTML 保存后整个预览失效", async () => {
  const { origin, request, grant, save, confineTo } = await fixture();
  const { url } = await grant();
  const relative = (suffix: string) => new URL(suffix, origin + url).href;
  confineTo(["Memories", imagePath]);
  expect((await request(relative("assets/pixel.png"))).status).toBe(404);
  expect((await request(relative("assets/module.js"))).status).toBe(200);
  confineTo(["Memories", documentPath]);
  expect((await request(relative("assets/module.js"))).status).toBe(404);
  confineTo(["Memories"]);
  save(scriptPath, 'document.body.dataset.loaded = "changed";');
  expect((await request(relative("assets/module.js"))).status).toBe(404);
  expect((await request(url)).status).toBe(200);
  save(documentPath, document + "<p>A new version</p>");
  expect((await request(url)).status).toBe(404);
  expect((await request(relative("assets/pixel.png"))).status).toBe(404);
});

test("预览租期最长十分钟，原 Web Key 撤销后已有 nonce 同样失效", async () => {
  const { request, grant, advance, revoke } = await fixture();
  const start = Date.now();
  const preview = await grant();
  expect(Date.parse(preview.expiresAt) - start).toBeGreaterThanOrEqual(10 * 60_000);
  advance(10 * 60_000);
  expect((await request(preview.url)).status).toBe(404);
  advance(0);
  const fresh = await grant();
  expect((await request(fresh.url)).status).toBe(200);
  expect(revoke()).toBe(true);
  expect((await request(fresh.url)).status).toBe(404);
});

test("短会话限制预览租期，主动退出即时收回该会话的预览", async () => {
  const started = Date.now();
  const { request, grant, logout } = await fixture(60_000);
  const preview = await grant();
  expect(Date.parse(preview.expiresAt) - started).toBeLessThan(61_000);
  expect((await request(preview.url)).status).toBe(200);
  expect((await logout()).status).toBe(204);
  expect((await request(preview.url)).status).toBe(404);
});
