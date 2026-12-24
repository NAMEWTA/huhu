import { fixtureEntry, writeWebFixture } from "../../../packages/kernel/test/fixtures/web-assets.js";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CapabilityResultSchema, PluginManifestSchema, type Caller, type CapabilityResult } from "@huhu/contracts";
import {
  CapabilityRegistry,
  Dispatcher,
  EventBus,
  GatewayAudit,
  GatewayTokens,
  IdempotencyStore,
  PluginManager,
  PublicHostConfigService,
  TokenTable,
  WebSessions,
  createHuhuContext,
  createPublicCapabilityHttpHandler,
  createPublicHostHttpHandler,
  createPublicWebSessionHttp,
  type WebSessionGeneration,
} from "@huhu/kernel";
import { OperationLog, SemanticRepository, SystemDeletion, Vault, VaultIndex, endpointRootBinding } from "@huhu/vault";
import { assert, expect, onTestFinished, test, vi } from "vitest";
import manifestJson from "../huhu-plugin.json" with { type: "json" };
import { MailDrafts } from "../src/engine/drafts.js";
import {
  MAIL_WEB_ATTACHMENTS_SERVICE,
  MAX_DRAFT_ATTACHMENT_BYTES,
  apply,
  mailCapabilityDescriptors,
  type MailOptions,
  type MailWebAttachmentUpload,
} from "../src/engine/index.js";

const manifest = PluginManifestSchema.parse({ ...manifestJson, defaultEnabled: true });
const begin = "mail.drafts.beginAttachmentUpload";
const cancel = "mail.drafts.cancelAttachmentUpload";

function data<T>(result: CapabilityResult<unknown>): T {
  assert(result.ok, JSON.stringify(result));
  return result.data as T;
}

function call(url: string, headers: Record<string, string>, capability: string, input: unknown = {}) {
  return fetch(`${url}/api/v1/call`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
  }).then(async (response) => CapabilityResultSchema.parse(await response.json()));
}

async function browserSessions() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-web-mail-"));
  const assetRoot = path.join(root, "web");
  const vaultPath = path.join(root, "vault");
  mkdirSync(assetRoot);
  mkdirSync(vaultPath);
  writeWebFixture(assetRoot, fixtureEntry("Fixture"));
  const vault = await Vault.open(vaultPath, { create: true });
  const vaultInstance = JSON.stringify([vault.id, endpointRootBinding(vault.root)]);
  const tokens = new TokenTable();
  const gateway = new GatewayTokens(path.join(vault.stateDir, "gateways.json"), tokens);
  const createKey = () => gateway.create({ name: "Mail attachment fixture", purpose: "web" });
  const webKey = createKey();
  const sessions = new WebSessions({
    vaultId: vault.id,
    vaultInstance,
    authenticateKey: (bearer) => gateway.authenticateKey(bearer),
    policy: {
      ttlMs: 60_000,
      maxSessionsPerKey: 8,
      maxSessions: 16,
      failuresPerAddress: { attempts: 10, windowMs: 10_000 },
      failuresGlobal: { attempts: 10, windowMs: 10_000 },
    },
  });
  let activeGeneration: WebSessionGeneration | undefined;
  const registry = new CapabilityRegistry();
  registry.declareDescriptors(manifest.id, mailCapabilityDescriptors, manifest.contributes.capabilities);
  const events = new EventBus(() => vault.id);
  const {
    root: context,
    facade,
    getService,
  } = createHuhuContext({
    registry,
    events,
    vault: {
      vaultId: vault.id,
      files: vault.files,
      stateDir: vault.stateDir,
      repo: new SemanticRepository(vault.files, new OperationLog(vault.files, path.join(vault.stateDir, "operations"))),
      index: new VaultIndex(vault.root),
      deletion: new SystemDeletion(vault.files, async () => false),
    },
    call: invoke,
  });
  const plugins = new PluginManager(context, facade, events);
  const dispatcher = new Dispatcher({
    registry,
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: (id) => plugins.isEnabled(id),
    toolAccess: () => ({ state: "ready", revision: 0, choices: {} }),
    grantedPermissions: () => [],
    pluginOrigin: () => "builtin",
  });
  function invoke(caller: Caller, capability: string, input: unknown): Promise<CapabilityResult<unknown>> {
    return dispatcher.call(caller, { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() });
  }
  const options: MailOptions = {
    aiCatalogDeclared: true,
    webPrincipal: (caller, subject) => activeGeneration?.principal(caller, subject) ?? null,
  };
  plugins.register({
    manifest,
    apply: (ctx, api) => apply(ctx, api, undefined, undefined, undefined, undefined, options),
  });
  const webSessions = createPublicWebSessionHttp({
    vaultInstance,
    generation: (id) => (activeGeneration?.generation === id ? activeGeneration : undefined),
    dispatcher,
    hostVersion: "fixture-host",
    webVersion: "fixture-web",
  });
  const workbench = createPublicCapabilityHttpHandler({
    dispatcher,
    tokens,
    webSessions,
    uploadMailAttachment(...args) {
      const upload = getService<MailWebAttachmentUpload>(MAIL_WEB_ATTACHMENTS_SERVICE);
      assert(upload);
      return upload(...args);
    },
  });
  const handler = createPublicHostHttpHandler({
    assetRoot,
    hostStatus: () => host.status(),
    enginePhase: () => "ready",
    webSessions,
    handlers: { capabilities: workbench, mailAttachment: workbench },
  });
  const host: PublicHostConfigService = new PublicHostConfigService(vault, {
    assetRoot,
    handler,
    onBound(_server, id) {
      const generation = sessions.openGeneration(id);
      activeGeneration = generation;
      return () => {
        generation.close();
        if (activeGeneration === generation) activeGeneration = undefined;
      };
    },
  });
  onTestFinished(async () => {
    try {
      await host.close();
      sessions.close();
      await plugins.disposeAll();
    } finally {
      await vault.close();
      rmSync(root, { recursive: true, force: true });
    }
  });
  const config = { enabled: true, bind: "127.0.0.1", port: 0 } as const;
  const pluginState = await plugins.enable("mail");
  expect(pluginState, plugins.error("mail")).toBe("active");
  const ready = await host.start("required", config);
  assert(ready.state === "running");
  let currentOrigin = `http://127.0.0.1:${ready.port}`;
  return {
    vault,
    vaultPath,
    createKey,
    webKey,
    revokeKey: (id: string) => gateway.revoke(id),
    async rebind() {
      const previous = activeGeneration;
      expect((await host.configure({ ...config, enabled: false })).state).toBe("stopped");
      const next = await host.configure(config);
      assert(next.state === "running");
      expect(next.generation).not.toBe(previous?.generation);
      currentOrigin = `http://127.0.0.1:${next.port}`;
    },
    async join(key = webKey) {
      const origin = currentOrigin;
      const response = await fetch(`${origin}/api/v1/session`, {
        method: "POST",
        headers: { origin, authorization: `Bearer ${key.token}` },
      });
      expect(response.status).toBe(204);
      const cookie = response.headers.get("set-cookie")?.split(";")[0];
      assert(cookie);
      return {
        logout: () => fetch(`${origin}/api/v1/session`, { method: "DELETE", headers: { origin, cookie } }),
        call: (name: string, input?: unknown) => call(origin, { origin, cookie }, name, input),
        upload: (handle: string, body: BodyInit, extra: Record<string, string> = {}, signal?: AbortSignal) =>
          fetch(`${origin}/api/v1/mail/attachments/${handle}`, {
            method: "POST",
            headers: { origin, cookie, "content-type": "application/octet-stream", ...extra },
            body,
            ...(signal && { signal }),
          }),
        uploadStream: (handle: string, body: ReadableStream<Uint8Array>) => {
          const streaming: RequestInit & { duplex: "half" } = {
            method: "POST",
            headers: { origin, cookie, "content-type": "application/octet-stream" },
            body,
            duplex: "half",
          };
          return fetch(`${origin}/api/v1/mail/attachments/${handle}`, streaming);
        },
      };
    },
  };
}

type Browser = Awaited<ReturnType<Awaited<ReturnType<typeof browserSessions>>["join"]>>;

async function saveDraft(browser: Browser) {
  const draftId = randomUUID();
  const { revision } = data<{ revision: string }>(
    await browser.call("mail.drafts.save", {
      draftId,
      expectedRevision: null,
      draft: { accountId: null, subject: "Synthetic Web draft", to: [], cc: [], bcc: [], body: { type: "doc" } },
    }),
  );
  return { draftId, expectedRevision: revision, name: "fixture.bin", size: 1 };
}

test("连续注销的四个 Web 会话各释放两个未领取附件，下一会话仍可登记和上传", async () => {
  const host = await browserSessions();
  let input: Awaited<ReturnType<typeof saveDraft>> | undefined;
  for (let count = 0; count < 4; count++) {
    const browser = await host.join();
    input ??= await saveDraft(browser);
    const [first] = await reservePair(browser, input);
    expect(await browser.call(begin, input)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
    expect((await browser.logout()).status).toBe(204);
    expect((await browser.upload(first, "x")).status).toBe(401);
  }
  const next = await host.join();
  assert(input);
  const handle = await reserve(next, input);
  expect((await next.upload(handle, "x")).status).toBe(200);
});

type UploadInput = Awaited<ReturnType<typeof saveDraft>>;

async function reserve(browser: Browser, input: UploadInput) {
  return data<{ handle: string }>(await browser.call(begin, input)).handle;
}

function reservePair(browser: Browser, input: UploadInput) {
  return Promise.all([reserve(browser, input), reserve(browser, input)]);
}

test.each(["Web Key 撤销", "会话到期"])("%s 回收所属配额并保留其他活会话的句柄", async (cause) => {
  const host = await browserSessions();
  const survivingKey = host.createKey();
  const survivor = await host.join(survivingKey);
  const input = await saveDraft(survivor);
  const [survivingHandle] = await reservePair(survivor, input);
  const now = Date.now();
  const oldClock = cause === "会话到期" ? vi.spyOn(Date, "now").mockReturnValue(now - 30_000) : undefined;
  let ending: Browser[];
  try {
    ending = await Promise.all([host.join(), host.join(), host.join()]);
  } finally {
    oldClock?.mockRestore();
  }
  const endedHandles = (await Promise.all(ending.map((browser) => reservePair(browser, input)))).flat();
  const waiting = await host.join(survivingKey);
  expect(await waiting.call(begin, input)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });

  if (cause === "会话到期") {
    const advancedClock = vi.spyOn(Date, "now").mockReturnValue(now + 45_000);
    try {
      // WebSessions discards expired entries as part of a real login.
      await host.join(survivingKey);
    } finally {
      advancedClock.mockRestore();
    }
  } else {
    expect(host.revokeKey(host.webKey.id)).toBe(true);
  }

  expect((await ending[0]!.upload(endedHandles[0]!, "x")).status).toBe(401);
  expect((await waiting.upload(endedHandles[0]!, "x")).status).toBe(404);
  await reserve(waiting, input);
  expect(await survivor.call(begin, input)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  expect((await survivor.upload(survivingHandle!, "x")).status).toBe(200);
});

test("公开监听换代后旧附件句柄失效，新会话可立即登记", async () => {
  const host = await browserSessions();
  const browsers = await Promise.all([host.join(), host.join(), host.join(), host.join()]);
  const input = await saveDraft(browsers[0]!);
  const oldHandles = (await Promise.all(browsers.map((browser) => reservePair(browser, input)))).flat();
  await host.rebind();
  const next = await host.join();
  expect((await next.upload(oldHandles[0]!, "x")).status).toBe(404);
  expect((await next.upload(await reserve(next, input), "x")).status).toBe(200);
});

test.each(["receiving", "published"])("真实邮件草稿上传撤权按正文与提交阶段区分 %s", async (phase) => {
  const engine = await browserSessions();
  const owner = await engine.join();
  const observer = await engine.join(engine.createKey());
  const input = await saveDraft(owner);
  const handle = await reserve(owner, input);
  const paused = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  const original = MailDrafts.prototype.addUploadedAttachment;
  const spy = vi.spyOn(MailDrafts.prototype, "addUploadedAttachment").mockImplementationOnce(async function (
    this: MailDrafts,
    ...args
  ) {
    if (phase === "receiving") {
      const task = original.apply(this, args);
      paused.resolve();
      return task;
    }
    const result = await original.apply(this, args);
    paused.resolve();
    await resume.promise;
    return result;
  });
  const upload =
    phase === "receiving"
      ? owner.uploadStream(
          handle,
          new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(Uint8Array.of(1));
            },
            async pull(controller) {
              await resume.promise;
              controller.close();
            },
          }),
        )
      : owner.upload(handle, "x");
  try {
    await paused.promise;
    expect((await owner.logout()).status).toBe(204);
  } finally {
    resume.resolve();
    spy.mockRestore();
  }
  const response = await upload;
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({
    ok: false,
    error: {
      code: "PERMISSION_DENIED",
      retryable: false,
      details: { handle, outcome: phase === "receiving" ? "rejected" : "unknown" },
    },
  });
  const { draft } = data<{ draft: { revision: string; attachments?: unknown[] } }>(
    await observer.call("mail.drafts.get", { draftId: input.draftId }),
  );
  expect(draft.attachments ?? []).toHaveLength(phase === "receiving" ? 0 : 1);
  expect(draft.revision === input.expectedRevision).toBe(phase === "receiving");
});

test("Web 流上传超过 JSON 上限，句柄限定会话、Vault、用途、时限和已登记字节数", async () => {
  const engine = await browserSessions();
  const crossVault = await (await browserSessions()).join();
  const [owner, stranger] = await Promise.all([engine.join(), engine.join()]);
  const input = await saveDraft(owner);
  const { draftId, expectedRevision: revision } = input;
  const bytes = new Uint8Array(9 * 1024 * 1024).fill(0x77);
  const digest = createHash("sha256").update(bytes).digest("hex");
  input.size = bytes.byteLength;
  const beginUpload = async (overrides: Partial<typeof input> = {}) =>
    data<{ handle: string }>(await owner.call(begin, { ...input, ...overrides })).handle;
  expect(await owner.call(begin, { ...input, path: "/etc/hostname" })).toMatchObject({
    ok: false,
    error: { code: "INVALID_INPUT" },
  });
  expect(await owner.call(begin, { ...input, size: MAX_DRAFT_ATTACHMENT_BYTES + 1 })).toMatchObject({
    ok: false,
    error: { code: "INVALID_INPUT" },
  });
  expect(await owner.call(begin, { ...input, name: "../fixture.bin" })).toMatchObject({ ok: false });
  expect(await owner.call(cancel, { handle: await beginUpload() })).toMatchObject({
    ok: true,
    data: { cancelled: true },
  });
  const wrongSize = await beginUpload({ size: 2 });
  expect((await owner.upload(wrongSize, "three")).status).toBe(400);
  expect((await owner.upload(wrongSize, "ok")).status).toBe(404);

  const streaming = await beginUpload({ size: 2 });
  const reading = Promise.withResolvers<void>();
  const realUpload = MailDrafts.prototype.addUploadedAttachment;
  const spy = vi.spyOn(MailDrafts.prototype, "addUploadedAttachment").mockImplementationOnce(function (
    this: MailDrafts,
    ...args
  ) {
    reading.resolve();
    return realUpload.apply(this, args);
  });
  const stop = Promise.withResolvers<void>();
  const inFlight = owner
    .uploadStream(
      streaming,
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(Uint8Array.of(1));
        },
        async pull(controller) {
          await stop.promise;
          controller.close();
        },
      }),
    )
    .then(
      (response) => response.status,
      () => "interrupted",
    );
  try {
    await reading.promise;
    expect(await owner.call(cancel, { handle: streaming })).toMatchObject({ ok: true, data: { cancelled: true } });
  } finally {
    stop.resolve();
    spy.mockRestore();
  }
  expect(await inFlight).not.toBe(200);
  expect((await owner.upload(streaming, "ok")).status).toBe(404);

  const temporary = Buffer.from("interrupted before draft commit");
  const temporaryDigest = createHash("sha256").update(temporary).digest("hex");
  const temporaryPath = `.huhu/mail/attachments/${temporaryDigest}`;
  const published = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const originalWrite = engine.vault.files.write.bind(engine.vault.files);
  const write = vi.spyOn(engine.vault.files, "write").mockImplementation(async (...args) => {
    const result = await originalWrite(...args);
    if (args[0] === temporaryPath) {
      published.resolve();
      await release.promise;
    }
    return result;
  });
  const ending = await engine.join();
  const beforeCommit = await reserve(ending, { ...input, size: temporary.length });
  const interruptedCommit = ending.upload(beforeCommit, temporary);
  try {
    await published.promise;
    expect((await ending.logout()).status).toBe(204);
  } finally {
    release.resolve();
    write.mockRestore();
  }
  const interrupted = await interruptedCommit;
  expect(interrupted.status).toBe(401);
  expect(await interrupted.json()).toMatchObject({
    ok: false,
    error: { retryable: false, details: { handle: beforeCommit, outcome: "unknown" } },
  });
  expect(engine.vault.files.read(temporaryPath)).toBeNull();

  const timeout = globalThis.setTimeout;
  const expire = Promise.withResolvers<void>();
  const timer = vi.spyOn(globalThis, "setTimeout").mockImplementation(((
    fn: () => void,
    delay?: number,
    ...args: unknown[]
  ) => {
    if (delay !== 90_000) return timeout(fn, delay, ...args);
    return timeout(() => {
      fn();
      expire.resolve();
    }, 10);
  }) as typeof setTimeout);
  let expired: string;
  try {
    expired = await beginUpload({ size: 1 });
  } finally {
    timer.mockRestore();
  }
  await expire.promise;
  expect((await owner.upload(expired, "x")).status).toBe(404);
  const handle = await beginUpload();
  expect(await stranger.call(cancel, { handle })).toMatchObject({ ok: true, data: { cancelled: false } });
  expect((await stranger.upload(handle, "x")).status).toBe(404);
  expect((await crossVault.upload(handle, "x")).status).toBe(404);
  expect((await owner.upload(handle, "x", { origin: "http://untrusted.example" })).status).toBe(403);
  expect((await owner.upload(handle, "x", { "x-forwarded-for": "127.0.0.1" })).status).toBe(403);
  expect((await owner.upload(handle, "x", { cookie: "" })).status).toBe(401);
  expect((await owner.upload(handle, "x", { "content-type": "application/json" })).status).toBe(415);
  expect(await owner.call("mail.drafts.get", { draftId })).toMatchObject({ ok: true, data: { draft: { revision } } });
  const result = await owner.upload(handle, bytes);
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({
    ok: true,
    data: { status: "attached", draft: { attachments: [{ digest, size: bytes.byteLength, state: "ready" }] } },
  });
  expect((await owner.upload(handle, "x")).status).toBe(404);
  const managed = ".huhu/mail/attachments";
  expect(readdirSync(path.join(engine.vaultPath, managed))).toEqual([digest]);
  expect(
    createHash("sha256")
      .update(engine.vault.files.read(`${managed}/${digest}`)!.bytes)
      .digest("hex"),
  ).toBe(digest);
  const reopened = await engine.join();
  const restored = await reopened.call("mail.drafts.get", { draftId });
  expect(restored).toMatchObject({
    ok: true,
    data: { draft: { attachments: [{ digest, name: "fixture.bin", size: bytes.byteLength }] } },
  });
  const current = data<{ draft: { revision: string } }>(restored).draft;
  expect(
    await reopened.call("mail.drafts.removeAttachment", { draftId, expectedRevision: current.revision, digest }),
  ).toMatchObject({ ok: true, data: { draftId } });
  expect(readdirSync(path.join(engine.vaultPath, managed))).toEqual([]);
}, 25_000);
