import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createServer, request as forward, type IncomingMessage } from "node:http";
import { createServer as createTlsServer, request as tlsRequest } from "node:https";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import type {
  AccessKeyCreateResult,
  HostAccessStatus,
  PublicHostStatus,
} from "../../../packages/contracts/src/public-host.js";
import { closeHttp, listenHttp } from "../../../packages/kernel/src/server/listen-http.js";
import { mcpRequest, mcpRpc, openRecoverableMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });
test.setTimeout(90_000);

async function sdkSession(url: string, token: string) {
  const resolve = createRequire(new URL("../../../packages/kernel/package.json", import.meta.url)).resolve;
  const { Client } = await import(pathToFileURL(resolve("@modelcontextprotocol/sdk/client/index.js")).href);
  const { StreamableHTTPClientTransport } = await import(
    pathToFileURL(resolve("@modelcontextprotocol/sdk/client/streamableHttp.js")).href
  );
  const client = new Client({ name: "huhu-routing", version: "1" });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: { headers: { authorization: "Bearer " + token } },
      }),
    );
    return client;
  } catch (error) {
    await client.close();
    throw error;
  }
}

test("同端口与双 registry", async ({ browser }) => {
  const desktop = await openApp({}, withPluginChoices({ mcp: true }));
  const clients: { close(): Promise<void> }[] = [];
  try {
    await engineReady(desktop.page);
    await call(desktop.page, "gateway.mcp.update", { enabled: true });
    await call(desktop.page, "gateway.update", { capability: "vault.info", exposed: true });
    const listener = await startLocalHost(desktop.page);
    const web = await createWebAccess(desktop.page, listener, "浏览器");
    const { origin } = web;
    const endpoint = origin + "/mcp";
    const { token } = await call<AccessKeyCreateResult>(desktop.page, "access.keys.create", {
      purpose: "tool",
      name: "双入口",
    });
    expect(await (await fetch(origin + "/healthz")).text()).toBe("ok");
    expect(await (await fetch(origin + "/readyz")).text()).toBe("ready");
    const page = await browser.newPage();
    try {
      await connectWebWorkbench(page, web.link);
      const snapshot = await (await page.request.get(origin + "/api/v1/bootstrap")).json();
      expect(snapshot.generation).toBe(listener.generation);
      expect(
        await page.evaluate(
          () =>
            new Promise<boolean>((done) => {
              const ws = new WebSocket(location.origin.replace(/^http/, "ws") + "/ws/events");
              ws.onopen = () => {
                ws.close();
                done(true);
              };
              ws.onerror = () => done(false);
            }),
        ),
      ).toBe(true);
      const ambiguous = await page.request.get(origin + "/api/v1/capabilities", {
        headers: { authorization: "Bearer " + token },
      });
      expect(ambiguous.status()).toBe(400);
      expect(await ambiguous.json()).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT", message: "ambiguous-credentials" },
      });
      const nextWeb = await call<AccessKeyCreateResult>(desktop.page, "access.keys.create", {
        purpose: "web",
        name: "切换会话",
      });
      const relogin = await page.request.post(origin + "/api/v1/session", {
        headers: { origin, authorization: "Bearer " + nextWeb.token },
      });
      expect(relogin.status()).toBe(204);
      const updated = await (await page.request.get(origin + "/api/v1/bootstrap")).json();
      expect(updated.vaultId).toBe(snapshot.vaultId);
      expect(updated.sessionId).not.toBe(snapshot.sessionId);

      await call(desktop.page, "access.keys.revoke", { id: nextWeb.id });
      expect((await page.request.get(origin + "/api/v1/bootstrap")).status()).toBe(401);
      const replacement = await call<AccessKeyCreateResult>(desktop.page, "access.keys.create", {
        purpose: "web",
        name: "恢复登录",
      });
      expect(
        (
          await page.request.post(origin + "/api/v1/session", {
            headers: { origin, authorization: "Bearer " + replacement.token },
          })
        ).status(),
      ).toBe(204);

      const { localMcpUrl } = await call<HostAccessStatus>(desktop.page, "host.status", {});
      if (!localMcpUrl || localMcpUrl === endpoint) throw new Error("缺少独立私有 MCP 入口");
      const local = await sdkSession(localMcpUrl, token);
      clients.push(local);
      const publicClient = await sdkSession(endpoint, token);
      clients.push(publicClient);
      for (const client of [local, publicClient]) {
        expect((await client.listTools()).tools).toContainEqual(expect.objectContaining({ name: "vault_info" }));
        expect(
          JSON.stringify((await client.callTool({ name: "vault_info", arguments: {} })).structuredContent),
        ).toContain(snapshot.vaultId);
      }
      await call(desktop.page, "gateway.update", { capability: "vault.info", exposed: false });
      expect((await publicClient.listTools()).tools).not.toContainEqual(
        expect.objectContaining({ name: "vault_info" }),
      );
      expect(await publicClient.callTool({ name: "vault_info", arguments: {} })).toMatchObject({ isError: true });
      await call(desktop.page, "gateway.update", { capability: "vault.info", exposed: true });
      const scan = await call<{ outcome: string; plan: { planId: string; revision: string } }>(
        desktop.page,
        "automations.plans.createUser",
        {
          actionId: "tasks.dispatch.scan",
          target: { kind: "vault", id: snapshot.vaultId },
          intent: "enabled",
          intentId: randomUUID(),
          trigger: { kind: "interval", unit: "minutes", every: 60 },
          params: { tags: "routing-fixture" },
        },
      );
      expect(scan.outcome).toBe("completed");
      await call(desktop.page, "gateway.update", { capability: "automations.plans.runNow", exposed: true });
      const runScan = async (client: typeof publicClient) => {
        const intentId = randomUUID();
        const reply = await client.callTool({
          name: "automations_plans_runNow",
          arguments: { planId: scan.plan.planId, expectedRevision: scan.plan.revision, intentId },
        });
        expect(reply.structuredContent).toMatchObject({ data: { outcome: "admitted" } });
        const { occurrenceId } = reply.structuredContent.data.occurrence;
        await expect
          .poll(() => call(desktop.page, "automations.plans.readOccurrence", { occurrenceId }), { timeout: 12_000 })
          .toMatchObject({ occurrence: { state: "no-change" } });
      };
      await runScan(publicClient);
      await call(desktop.page, "plugins.setEnabled", { id: "tasks", enabled: false });
      expect(await call(desktop.page, "automations.plans.read", { planId: scan.plan.planId })).toMatchObject({
        availability: { state: "blocked", reason: "plugin-disabled" },
      });
      await call(desktop.page, "plugins.setEnabled", { id: "tasks", enabled: true });
      await expect
        .poll(() => call(desktop.page, "automations.plans.read", { planId: scan.plan.planId }))
        .toMatchObject({ availability: { state: "ready" } });
      const prior = await openRecoverableMcpSession(endpoint, token);
      await stopLocalHost(desktop.page);
      expect((await local.listTools()).tools).toContainEqual(expect.objectContaining({ name: "vault_info" }));
      await runScan(local);
      const restarted = await startLocalHost(desktop.page);
      expect(restarted.generation).not.toBe(listener.generation);
      const nextEndpoint = restarted.addresses[0]!.url + "/mcp";
      const recovered = await openRecoverableMcpSession(nextEndpoint, token, prior.recovery);
      expect(recovered.handle === prior.handle).toBe(false);
      expect((await mcpRequest(nextEndpoint, token, mcpRpc("tools/list"), recovered.handle)).status).toBe(200);
      expect((await mcpRequest(nextEndpoint, token, undefined, recovered.handle, { method: "DELETE" })).status).toBe(
        200,
      );
    } finally {
      await page.close();
    }
  } finally {
    try {
      await Promise.allSettled(clients.map((client) => client.close()));
    } finally {
      await desktop.close();
    }
  }
});

test("配置冲突与反代来源", async () => {
  const { page, close } = await openApp();
  const reserved = createServer();
  const tls = (file: string) => readFileSync(new URL("../../../plugins/mail/test/fixtures/" + file, import.meta.url));
  let backend = "";
  const proxy = createTlsServer({ key: tls("loopback-key.pem"), cert: tls("loopback-cert.pem") }, (req, res) => {
    const upstream = forward(
      backend,
      {
        path: req.url ?? "/",
        method: req.method,
        headers: { ...req.headers, "x-forwarded-proto": "https" },
      },
      (reply) => {
        res.writeHead(reply.statusCode ?? 502, reply.headers);
        reply.pipe(res);
      },
    );
    upstream.on("error", () => res.writeHead(502).end());
    req.pipe(upstream);
  });
  function throughProxy(url: string, method = "GET", headers: Record<string, string> = {}) {
    return new Promise<IncomingMessage>((resolve, reject) => {
      const req = tlsRequest(
        url,
        { method, headers, ca: tls("loopback-cert.pem"), signal: AbortSignal.timeout(5000) },
        (response) => {
          response.resume();
          response.once("end", () => resolve(response));
          response.once("error", reject);
        },
      );
      req.once("error", reject);
      req.end();
    });
  }
  try {
    await engineReady(page);
    const occupied = await listenHttp(reserved, "127.0.0.1", 0);
    await page.getByRole("button", { name: "设置", exact: true }).first().click();
    await page.getByTestId("settings-nav-host-access").click();
    await page.getByRole("switch", { name: "允许浏览器访问" }).check();
    await page.getByLabel("端口", { exact: true }).fill(String(occupied.port));
    await page.getByRole("button", { name: "应用设置" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    expect(await call<HostAccessStatus>(page, "host.status", {})).toMatchObject({
      listener: { state: "error", reason: "port-in-use" },
    });
    const tlsAddress = await listenHttp(proxy, "127.0.0.1", 0);
    const origin = "https://127.0.0.1:" + tlsAddress.port;
    await page.getByLabel("端口", { exact: true }).fill("0");
    await page.getByText("高级选项", { exact: true }).click();
    await page.getByLabel("外部访问域名（HTTPS，可选）").fill(origin);
    await page.getByRole("button", { name: "应用设置" }).click();
    await expect
      .poll(async () => (await call<HostAccessStatus>(page, "host.status", {})).listener.state)
      .toBe("running");
    const { listener } = await call<{ listener: PublicHostStatus }>(page, "host.status", {});
    if (listener.state !== "running") throw new Error("Host 未恢复");
    backend = "http://127.0.0.1:" + listener.port;
    expect((await throughProxy(origin + "/readyz")).statusCode).toBe(200);
    expect((await fetch(backend + "/readyz", { headers: { "x-forwarded-proto": "https" } })).status).toBe(403);
    const web = await call<AccessKeyCreateResult>(page, "access.keys.create", { purpose: "web", name: "反代浏览器" });
    const login = await throughProxy(origin + "/api/v1/session", "POST", {
      origin,
      authorization: "Bearer " + web.token,
    });
    expect(login.statusCode).toBe(204);
    const session = login.headers["set-cookie"]?.[0];
    if (!session || !session.includes("Secure")) throw new Error("反代会话未设置安全 cookie");
    expect(
      (await throughProxy(origin + "/api/v1/bootstrap", "GET", { cookie: session.split(";", 1)[0]! })).statusCode,
    ).toBe(200);
    expect(
      (
        await throughProxy(origin + "/api/v1/session", "POST", {
          origin: backend,
          authorization: "Bearer " + web.token,
        })
      ).statusCode,
    ).toBe(403);
    expect((await throughProxy(origin + "/assets/missing-routing-fixture.js")).statusCode).toBe(404);
    const unknown = await throughProxy(origin + "/api/v1/unknown");
    expect(unknown.statusCode).toBe(404);
    expect(unknown.headers["content-type"]).toContain("application/json");
  } finally {
    try {
      await Promise.all([proxy, reserved].filter((server) => server.listening).map((server) => closeHttp(server)));
    } finally {
      await close();
    }
  }
});
