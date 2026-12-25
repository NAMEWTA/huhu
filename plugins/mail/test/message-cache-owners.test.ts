import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { EventBus, ModuleCredentials, type CapabilityDefinition, type HuhuApi } from "@huhu/kernel";
import { Vault } from "@huhu/vault";
import { assert, expect, test, vi } from "vitest";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import {
  accountPasswordPurpose,
  accountTargets,
  mailAccountDefinitionSchema,
} from "../src/engine/account-definition.js";
import { AccountRemovals } from "../src/engine/account-removals.js";
import { openMailAccounts } from "../src/engine/accounts.js";
import { MailDrafts } from "../src/engine/drafts.js";
import { messageCacheDescriptors, registerMessageCache } from "../src/engine/message-cache.js";
import { makeMailSearchText } from "../src/engine/search-text.js";
import { mailIntents } from "../src/engine/tool-intents.js";
import { openImapFixture } from "./fixtures/imap.js";

const serviceFiles = [
  "message-cache-record.ts",
  "message-cache-store.ts",
  "message-cache-descriptors.ts",
  "message-cache-readers.ts",
  "message-cache-mutations.ts",
];

test("邮件缓存根只保留同步队列和生命周期所有权，各独立领域不再共享一个超限文件", () => {
  const size = (file: string) =>
    readFileSync(new URL("../src/engine/" + file, import.meta.url), "utf8").split("\n").length - 1;
  expect(size("message-cache.ts")).toBeLessThanOrEqual(950);
  for (const owner of serviceFiles) expect(size(owner)).toBeLessThanOrEqual(500);
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("一个缓存所有者注册一次；同目录一个等待者取消不终止另一人，清理后读写使用新代", { timeout: 25_000 }, async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-mail-cache-owner-"));
  const paths = {
    vaultPath: path.join(root, "vault"),
    localRoot: path.join(root, "local"),
    keys: path.join(root, "keys"),
  };
  const lifetime = new AbortController();
  const waiter = new AbortController();
  const sourceGate = deferred();
  let holding = true;
  let sourceCalls = 0;
  const source =
    "From: Sender <sender@example.test>\r\nTo: owner@example.test\r\nSubject: Cache owner\r\n\r\nowner fixture\r\n";
  const tasks: Promise<unknown>[] = [];
  const dispose: (() => unknown | Promise<unknown>)[] = [];
  let drain: (() => Promise<void>) | undefined;
  const failures: unknown[] = [];
  try {
    for (const p of Object.values(paths)) mkdirSync(p);
    const fixture = await openImapFixture({
      message: { uid: 42, uidValidity: 12, subject: "Cache owner", seen: false, source },
      beforeSource: async () => {
        sourceCalls++;
        if (!holding) return;
        await sourceGate.promise;
      },
    });
    dispose.push(() => fixture.close());
    const vault = await Vault.open(paths.vaultPath, { create: true });
    dispose.push(() => vault.close());
    const owner = {
      vault,
      localRoot: paths.localRoot,
      protection: new TestProtection(paths.keys),
      localVaultInstanceId: "cache-owner-test",
    };
    const removals = new AccountRemovals(vault.files);
    const accounts = openMailAccounts(owner, undefined, removals, undefined, lifetime.signal);
    const writer = new MailDrafts(vault.files, accounts, lifetime.signal, removals);
    const delegates = new Map<string, CapabilityDefinition>();
    const events = new EventBus(() => vault.id);
    const subscriptions = vi.spyOn(events, "subscribe");
    dispose.push(() => subscriptions.mockRestore());
    const api = {
      vault: { files: vault.files, vaultId: vault.id, stateDir: vault.stateDir },
      events,
      defineCapability(entry: CapabilityDefinition) {
        expect(delegates.has(entry.name)).toBe(false);
        delegates.set(entry.name, entry);
      },
    } as unknown as HuhuApi;
    const cache = registerMessageCache(
      api,
      accounts,
      lifetime.signal,
      removals,
      writer,
      makeMailSearchText(),
      mailIntents(undefined),
    );
    drain = async () => {
      await cache.drain();
      await removals.drain();
      await accounts.drainOAuth();
    };
    // This is the actual registration order, not merely schema inventory. Each
    // capability must use the original public descriptor input/output object.
    expect([...delegates.keys()]).toEqual([
      "mail.cache.usage",
      "mail.cache.clear",
      "mail.sync.refresh",
      "mail.sync.status",
      "mail.notifications.target",
      "mail.messages.latest",
      "mail.messages.loadSource",
      "mail.messages.prepareReply",
      "mail.messages.prepareForward",
      "mail.messages.prepareNewTopic",
      "mail.messages.loadBody",
      "mail.conversations.loadBody",
      "mail.messages.loadRemoteImages",
      "mail.messages.downloadSource",
      "mail.messages.markUnread",
      "mail.messages.markRead",
    ]);
    expect(subscriptions).toHaveBeenCalledTimes(1);
    for (const descriptor of Object.values(messageCacheDescriptors)) {
      const binding = delegates.get(descriptor.name);
      assert(binding);
      expect(binding.input).toBe(descriptor.input);
      expect(binding.output).toBe(descriptor.output);
    }
    // Register a normal disposable account directly through the same portable
    // credentials owner used by the Engine, without any real account or mailbox.
    const credentials = new ModuleCredentials({
      ...owner,
      pluginId: "mail",
      definition: mailAccountDefinitionSchema,
      targets: ({ settings }) => accountTargets(settings),
    });
    const accountId = randomUUID();
    const definition = mailAccountDefinitionSchema.parse({
      format: 1,
      settings: {
        provider: "custom_imap",
        email: "owner@example.test",
        label: "Owner",
        auth: "password",
        imap: { host: "127.0.0.1", port: fixture.port, security: "none" },
        smtpEnabled: false,
        smtp: { host: "", port: 465, security: "tls" },
      },
      folders: [{ path: "INBOX", name: "INBOX", delimiter: "/", specialUse: null, flags: [] }],
    });
    await credentials.save({
      entityId: accountId,
      expectedRevision: null,
      definition,
      actions: [{ purpose: accountPasswordPurpose, action: "replace", value: "synthetic-test-password" }],
    });
    const mailbox = { accountId, folder: "INBOX" };
    const call = async (name: string, input: unknown = {}) => {
      const capability = delegates.get(name);
      assert(capability, name);
      return capability.output.parse(
        await capability.handler(
          {
            caller: "desktop",
            subject: "cache-owner",
            signal: lifetime.signal,
            requestId: randomUUID(),
          },
          capability.input.parse(input),
        ),
      );
    };

    const first = cache.refresh(mailbox, waiter.signal);
    tasks.push(first);
    const cancelled = new Error("synthetic waiter left");
    const firstResult = first.then(
      () => ({ resolved: true }),
      (error: unknown) => ({ resolved: false, error }),
    );
    await vi.waitFor(() => expect(sourceCalls).toBe(1), { timeout: 5_000 });
    const second = cache.refresh(mailbox, lifetime.signal);
    tasks.push(second);
    void second.catch(() => {}); // The awaited original still rejects; avoid a pre-await unhandled rejection.
    waiter.abort(cancelled);
    expect(await firstResult).toEqual({ resolved: false, error: cancelled });
    holding = false;
    sourceGate.resolve();
    const refreshed = await second;
    assert(refreshed.message);
    expect(sourceCalls).toBe(1);
    const key = { ...mailbox, localMessageId: refreshed.message.localMessageId };
    expect(await call("mail.messages.loadSource", key)).toMatchObject({
      state: "ready",
      message: { ...key },
      source: Buffer.from(source).toString("base64"),
    });
    expect(cache.versions(accountId, ["INBOX"])[0]?.[1]).toEqual(expect.any(String));
    const initialEpoch = cache.signal();
    expect(initialEpoch.aborted).toBe(false);
    expect(await call("mail.cache.clear", { confirm: true, requestId: randomUUID() })).toMatchObject({ files: 1 });
    expect(initialEpoch.aborted).toBe(true);
    expect(cache.signal()).not.toBe(initialEpoch);
    expect(cache.signal().aborted).toBe(false);
    expect(cache.versions(accountId, ["INBOX"])).toEqual([["INBOX", null]]);
    expect(await call("mail.messages.latest", mailbox)).toEqual({ message: null });
    expect(await call("mail.messages.loadSource", key)).toEqual({ state: "needs-refresh" });

    // Both read and mutation ports must consult the *current* epoch, rather
    // than retaining the registration-time signal (which is now aborted).
    const reloaded = await cache.refresh(mailbox, lifetime.signal);
    expect(reloaded.message?.localMessageId).toBe(key.localMessageId);
    expect(sourceCalls).toBe(2);
    const reloadedVersion = cache.versions(accountId, ["INBOX"])[0]?.[1];
    expect(reloadedVersion).toEqual(expect.any(String));
    expect(await call("mail.messages.loadBody", key)).toMatchObject({
      state: "ready",
      body: { text: expect.stringContaining("owner fixture") },
    });
    expect(await call("mail.messages.markRead", { ...key, requestId: randomUUID() })).toMatchObject({
      state: "synced",
      remoteSynced: true,
    });
    expect(await call("mail.messages.latest", mailbox)).toMatchObject({
      message: { localMessageId: key.localMessageId, readState: "synced" },
    });
    expect(fixture.storeRequests).toHaveLength(1);
    expect(cache.versions(accountId, ["INBOX"])[0]?.[1]).toEqual(expect.any(String));
    expect(cache.versions(accountId, ["INBOX"])[0]?.[1]).not.toBe(reloadedVersion);
    expect(subscriptions).toHaveBeenCalledTimes(1);
    expect(delegates.size).toBe(Object.keys(messageCacheDescriptors).length);
  } catch (error) {
    failures.push(error);
  }

  // Release the waiter and the owner's lifetime in the same turn. Teardown must
  // run even after an assertion fails and must not hide that original cause.
  holding = false;
  sourceGate.resolve();
  waiter.abort();
  lifetime.abort();
  try {
    await Promise.allSettled(tasks);
    await drain?.();
  } catch (error) {
    failures.push(error);
  }
  for (const close of dispose.reverse()) {
    try {
      await close();
    } catch (error) {
      failures.push(error);
    }
  }
  try {
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  } catch (error) {
    failures.push(error);
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, "mail cache owner test and resource cleanup failed");
});
