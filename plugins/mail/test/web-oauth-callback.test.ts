import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  listenHttp,
  OperationReceipts,
  type CapabilityDefinition,
  type HuhuApi,
  type WebSessionPrincipal,
} from "@huhu/kernel";
import { expect, onTestFinished, test, vi } from "vitest";
import type { openMailAccounts } from "../src/engine/accounts.js";
import { createMailOAuth, createMailWebOAuthIssuers } from "../src/engine/oauth-provider.js";
import { MAIL_WEB_OAUTH_SERVICE, registerMailOAuth, type MailWebOAuthCallback } from "../src/engine/oauth-sessions.js";
import { startWebOAuthIssuer } from "./fixtures/web-oauth.js";

test("机密 Web 客户端要求 ID 和服务器端密钥，环境值不回到浏览器", () => {
  expect(createMailWebOAuthIssuers({ HUHU_MAIL_MICROSOFT_WEB_CLIENT_ID: "fixture-ms" })).toEqual({});
  expect(
    createMailWebOAuthIssuers({
      HUHU_MAIL_MICROSOFT_WEB_CLIENT_ID: "fixture-ms",
      HUHU_MAIL_MICROSOFT_WEB_CLIENT_SECRET: "fixture-secret",
    }).outlook,
  ).toMatchObject({
    clientId: "fixture-ms",
    clientSecret: "fixture-secret",
  });
});

test("桌面 OAuth 释放禁用端口时停用插件，不再重绑或打开浏览器", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-oauth-stop-"));
  const lifetime = new AbortController();
  const registry = new Map<string, CapabilityDefinition>();
  const openBrowser = vi.fn(async () => {});
  const api = {
    vault: { files: { assertWritable: () => {} } },
    defineCapability(definition: CapabilityDefinition) {
      registry.set(definition.name, definition);
    },
  } as unknown as HuhuApi;
  const accounts = { list: async () => [] } as unknown as ReturnType<typeof openMailAccounts>;
  const runtime = createMailOAuth({ google: { clientId: "test" } }, { hostLabel: "Fixture", openBrowser });
  const drain = registerMailOAuth(api, accounts, runtime, lifetime.signal, {
    ledger: new OperationReceipts(path.join(root, "intents")),
    vaultInstance: "instance",
  });
  const listen = vi.spyOn(Server.prototype, "listen");
  let draining: Promise<void> | undefined;
  const address = vi.spyOn(Server.prototype, "address").mockImplementationOnce(function (this: Server) {
    this.once("close", () => {
      lifetime.abort();
      draining = drain();
    });
    return { address: "127.0.0.1", family: "IPv4", port: 10080 };
  });
  try {
    const key = randomUUID();
    const begin = registry.get("mail.oauth.begin")!;
    const result = await begin.handler(
      {
        caller: "desktop",
        subject: "desktop",
        signal: new AbortController().signal,
        idempotencyKey: key,
        requestId: key,
      },
      begin.input.parse({ provider: "gmail", email: "tester@example.test", requestId: key }),
    );
    expect(draining).toBeDefined();
    await draining;
    expect(result).toMatchObject({ phase: "cancelled" });
    expect(listen).toHaveBeenCalledTimes(1);
    expect(address.mock.contexts[0]).toHaveProperty("listening", false);
    expect(openBrowser).not.toHaveBeenCalled();
  } finally {
    address.mockRestore();
    listen.mockRestore();
    await drain();
    rmSync(root, { recursive: true, force: true });
  }
});

test.each([true, false])("Web OAuth 精确 HTTPS 回调、PKCE 和单次 state，授权回执可用 %s", exerciseWebOAuth);

async function exerciseWebOAuth(receipts: boolean) {
  const origin = "https://workbench.example.test";
  const root = mkdtempSync(path.join(tmpdir(), "huhu-web-oauth-"));
  const provider = await startWebOAuthIssuer();
  const lifetime = new AbortController();
  const registry = new Map<string, CapabilityDefinition>();
  let handler: MailWebOAuthCallback | undefined;
  const api = {
    vault: { files: { assertWritable: () => {} } },
    events: { publish: vi.fn() },
    defineCapability(definition: CapabilityDefinition) {
      registry.set(definition.name, definition);
    },
    provide(name: string, connector: MailWebOAuthCallback) {
      expect(name).toBe(MAIL_WEB_OAUTH_SERVICE);
      handler = connector;
    },
  } as unknown as HuhuApi;
  const store = vi.fn(async (target: { accountId: string }) => ({
    accountId: target.accountId,
    definition: { settings: { smtpEnabled: true }, oauth: { route: "imap" } },
  }));
  const accounts = { list: async () => [], saveOAuth: store } as unknown as ReturnType<typeof openMailAccounts>;
  const actor = (label: string, signal: AbortSignal): WebSessionPrincipal => ({
    caller: `web:${label}`,
    subject: "same-key",
    sessionId: label,
    generation: "generation",
    origin: label === "http" ? "http://127.0.0.1" : origin,
    createdAt: Date.now(),
    expiresAt: Date.now() + 60_000,
    signal,
    vaultId: "vault",
    vaultInstance: "instance",
  });
  const first = new AbortController();
  const viewers = [
    actor("first", first.signal),
    actor("second", new AbortController().signal),
    actor("http", new AbortController().signal),
  ];
  const drain = registerMailOAuth(
    api,
    accounts,
    undefined,
    lifetime.signal,
    receipts ? { ledger: new OperationReceipts(path.join(root, "intents")), vaultInstance: "instance" } : undefined,
    (caller, subject) => viewers.find((viewer) => viewer.caller === caller && viewer.subject === subject) ?? null,
    {
      callbackOrigin: (viewer) => (viewer.sessionId === "http" ? undefined : origin),
      issuers: { gmail: provider.issuer },
    },
  );
  const server = createServer((request, response) =>
    handler!(request, response, (request.headers["x-fixture-origin"] as string) || origin),
  );
  onTestFinished(async () => {
    lifetime.abort();
    await drain();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await provider.close();
    rmSync(root, { recursive: true, force: true });
  });
  const address = await listenHttp(server, "127.0.0.1", 0);
  const callback = (url: URL, admittedOrigin?: string) =>
    fetch(
      `http://127.0.0.1:${address.port}${url.pathname}${url.search}`,
      admittedOrigin ? { headers: { "x-fixture-origin": admittedOrigin } } : undefined,
    );
  const call = async <T>(name: string, input: unknown = {}, viewer = viewers[0]!): Promise<T> => {
    const registered = registry.get("mail.oauth." + name)!;
    const key = randomUUID();
    return (await registered.handler(
      { caller: viewer.caller, subject: viewer.subject, signal: viewer.signal, idempotencyKey: key, requestId: key },
      registered.input.parse(input),
    )) as T;
  };
  if (!receipts) {
    expect.soft(await call("availability")).toMatchObject({ gmail: false, outlook: false });
    await expect(call("begin", { provider: "gmail", email: "no-receipt@example.test" })).rejects.toMatchObject({
      code: "INVALID_INPUT",
      details: { reason: "not-configured" },
    });
    return;
  }
  expect(await call("availability", {}, viewers[2])).toMatchObject({ gmail: false });
  await expect(call("begin", { provider: "gmail", email: "http@example.test" }, viewers[2])).rejects.toMatchObject({
    code: "INVALID_INPUT",
  });
  expect(await call("availability")).toMatchObject({ gmail: true, callbackUrl: origin + "/mail/oauth/callback" });
  const begin = (email: string) =>
    call<{ authorizationUrl: string; sessionId: string }>("begin", { provider: "gmail", email });
  const session = await begin("example@example.test");
  const target = provider.callback(session.authorizationUrl);
  expect(target.origin + target.pathname).toBe(origin + "/mail/oauth/callback");
  expect(session.authorizationUrl).not.toContain("fixture-web-client-secret");
  await expect(call("status", { sessionId: session.sessionId }, viewers[1])).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  const incorrect = new URL(target);
  incorrect.searchParams.set("state", "wrong");
  expect((await callback(incorrect)).status).toBe(400);
  expect((await callback(target, "https://elsewhere.example.test")).status).toBe(400);
  expect((await callback(target)).status).toBe(200);
  expect((await callback(target)).status).toBe(400);
  await expect.poll(() => call("status", { sessionId: session.sessionId })).toMatchObject({ phase: "configured" });
  expect(store).toHaveBeenCalledOnce();
  expect(provider.exchanges).toEqual([
    { redirect: origin + "/mail/oauth/callback", verifier: expect.stringMatching(/^[\w-]{43}$/) },
  ]);

  const revoked = await begin("revoked@example.test");
  const late = provider.callback(revoked.authorizationUrl);
  first.abort();
  expect((await callback(late)).status).toBe(400);
  expect(provider.exchanges).toHaveLength(1);
}
