import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { NotificationStore } from "@huhu/kernel";
import { PlanMutationResultSchema, type PlanDetailSchema } from "@huhu/contracts";
import { assert, expect, test, test as engineTest, vi } from "vitest";
import { boot, type RunningEngine } from "./fixtures/engine.js";
import type { MailLocationTarget } from "../src/engine/conversations.js";
import type { PlanScheduler } from "../../automations/src/engine/plan-scheduler.js";
import type { z } from "zod";
import type { MailSyncOptions } from "../src/engine/sync-schedule.js";
import { onMailNotificationRequest, requestMailNotification } from "../src/ui/mail-notification-command.js";
import { openImapFixture, type FixtureImapMessage } from "./fixtures/imap.js";

const injection = vi.hoisted(() => ({
  options: undefined as MailSyncOptions | undefined,
  runtime: undefined as PlanScheduler | undefined,
  now: undefined as (() => number) | undefined,
}));
vi.mock("../../automations/src/engine/index.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../automations/src/engine/index.js")>();
  return {
    ...original,
    apply: ((ctx, api, options) => {
      const result = original.apply(ctx, api, {
        ...options,
        ...(injection.now && { schedule: false, now: () => new Date(injection.now!()) }),
      });
      injection.runtime = result.runtime;
      return result;
    }) satisfies typeof original.apply,
  };
});
vi.mock("../src/engine/registration.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("../src/engine/registration.js")>();
  return {
    ...original,
    apply: ((ctx, api, owner, transport, syncOptions, ...options) =>
      original.apply(
        ctx,
        api,
        owner,
        transport,
        injection.options ?? syncOptions,
        ...options,
      )) satisfies typeof original.apply,
  };
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function message(uid: number, seen = false): FixtureImapMessage {
  return {
    uid,
    uidValidity: 42,
    subject: `Fixture ${uid}`,
    seen,
    source: `From: Sender <sender@example.test>\r\nTo: fixture@example.test\r\nSubject: Fixture ${uid}\r\n\r\nBody start${uid}end\r\n`,
  };
}

engineTest(
  "IMAP bounds initial history, recovers at the next plan slot and retains exact notice targets",
  async () => {
    const root = mkdtempSync(path.join(tmpdir(), "huhu-mail-sync-"));
    const vaultPath = path.join(root, "vault");
    const desktopUserData = path.join(root, "app");
    mkdirSync(vaultPath);
    mkdirSync(desktopUserData);
    const box = { uidValidity: 42, messages: Array.from({ length: 205 }, (_, index) => message(index + 1)) };
    let fault: ((uid: number) => Promise<void>) | undefined;
    const mailboxOptions = {
      windows: { INBOX: box },
      reverseFetch: true,
      allowIdle: false,
      beforeSource: (uid: number) => fault?.(uid) ?? Promise.resolve(),
    };
    const imap = await openImapFixture(mailboxOptions);
    const notices = new NotificationStore(path.join(root, "standalone-workbench-notifications.ndjson"));
    const published: string[] = [];
    let loseNoticeAcknowledgement = false;
    let now = Date.UTC(2026, 10, 21);
    injection.now = () => now;
    const waitForImap = { timeout: 10_000 };
    injection.options = {
      notify({ id, ...notice }) {
        published.push(id);
        notices.create(notice, id);
        if (loseNoticeAcknowledgement) {
          loseNoticeAcknowledgement = false;
          throw new Error("fixture lost the notice acknowledgement");
        }
      },
      now: () => now,
    };
    async function nextDelay() {
      const next = (await schedule()).accounts[0]?.plan.nextAt;
      return next ? Date.parse(next) - now : undefined;
    }
    async function tick(delay: number) {
      assert(injection.runtime);
      expect(await nextDelay()).toBe(delay);
      now += delay;
      await injection.runtime.tick();
    }
    let engine: RunningEngine | undefined;
    function request(capability: string, input: unknown = {}, signal?: AbortSignal, intentKey?: string) {
      assert(engine);
      return engine.dispatcher.call(
        "desktop",
        {
          capability,
          input,
          requestId: randomUUID(),
          idempotencyKey: intentKey ?? randomUUID(),
          ...(intentKey && { intentKey }),
        },
        signal,
      );
    }
    async function call<T = unknown>(capability: string, input: unknown = {}) {
      const response = await request(capability, input);
      assert(response.ok, JSON.stringify(response));
      return response.data as T;
    }
    const schedule = () =>
      call<{ accounts: { accountId: string; minutes: number; plan: z.infer<typeof PlanDetailSchema> }[] }>(
        "mail.sync.settings",
      );
    async function changeSchedule(operation: "pause" | "resume" | "update", patch?: Record<string, number>) {
      const plan = (await schedule()).accounts[0]?.plan;
      assert(plan);
      const result = PlanMutationResultSchema.parse(
        await call(`automations.plans.${operation}`, {
          planId: plan.planId,
          expectedRevision: plan.revision,
          intentId: randomUUID(),
          ...(patch && { patch }),
        }),
      );
      assert(result.outcome === "completed", JSON.stringify(result));
      return result.plan;
    }

    try {
      engine = await boot({ vaultPath, desktopUserData, create: true });
      assert(injection.runtime, "the Automations fixture clock was not installed");
      expect((await schedule()).accounts).toEqual([]);
      const { setupId } = await call<{ setupId: string }>("mail.accounts.testConnection", {
        settings: {
          provider: "custom_imap",
          email: "fixture@example.test",
          label: "Fixture",
          auth: "password",
          imap: { host: "127.0.0.1", port: imap.port, security: "none" },
          smtpEnabled: false,
          smtp: { host: "", port: 465, security: "tls" },
        },
        password: `synthetic-${randomUUID()}`,
      });
      const { accountId } = await call<{ accountId: string }>("mail.accounts.save", { setupId, folders: ["INBOX"] });
      await expect.poll(schedule).toMatchObject({
        accounts: [{ accountId, minutes: 15, plan: { intent: "enabled", availability: { state: "ready" } } }],
      });
      const folder = { accountId, folder: "INBOX" };
      const bodyFetches = () => imap.fetchRequests.filter((line) => /BODY\.PEEK/i.test(line));
      const refresh = () =>
        call<{ message: { uid: number; localMessageId: string; readState: string } | null }>(
          "mail.sync.refresh",
          folder,
        );
      expect((await refresh()).message?.uid).toBe(205);
      expect(bodyFetches()).toHaveLength(200);
      expect(imap.fetchRequests.filter((line) => /^\S+ FETCH \d+:\d+ /i.test(line))).toHaveLength(8);
      expect(bodyFetches().some((line) => /UID FETCH 5 /.test(line))).toBe(false);
      expect(await call("mail.conversations.search", { text: "start6end" })).toMatchObject({
        cachedMessages: 200,
        total: 1,
      });
      expect(notices.list()).toHaveLength(0);

      box.messages[204]!.seen = true;
      expect((await refresh()).message?.readState).toBe("synced");
      expect(bodyFetches()).toHaveLength(200);
      expect(notices.list()).toHaveLength(0);
      expect(await nextDelay()).toBe(15 * 60_000);
      await changeSchedule("update", { "trigger.every": 1 });
      box.messages.push(
        message(232),
        message(206),
        ...Array.from({ length: 25 }, (_, index) => message(index + 207, true)),
      );
      let disconnected = false;
      fault = async (uid) => {
        if (uid === 207 && !disconnected) {
          disconnected = true;
          throw new Error("fixture dropped socket");
        }
      };
      await tick(60_000);
      expect(await nextDelay()).toBe(60_000);
      expect(disconnected).toBe(true);
      expect(await call("mail.sync.settings")).toMatchObject({
        accounts: [{ accountId, minutes: 1, phase: "retrying" }],
      });
      expect(await call("mail.messages.latest", folder)).toMatchObject({ message: { uid: 205 } });
      expect(notices.list()).toHaveLength(0);

      // Let the successful sync finish after its slot so the next regular slot must still be eligible.
      fault = async (uid) => {
        if (uid === 232) now += 1_000;
      };
      await tick(60_000);
      expect(await nextDelay()).toBe(59_000);
      await expect
        .poll(() => call("mail.sync.settings"), waitForImap)
        .toMatchObject({ accounts: [{ accountId, phase: "ready" }] });
      expect(await call("mail.messages.latest", folder)).toMatchObject({ message: { uid: 232 } });
      expect(notices.list()).toHaveLength(2);
      const targets = await Promise.all(
        notices.list().map(({ id }) => call<MailLocationTarget>("mail.notifications.target", { id })),
      );
      expect(targets.map((target) => target.source === "imap" && target.uid).sort()).toEqual([206, 232]);
      for (const target of targets) {
        expect(target).toMatchObject({ ...folder, source: "imap", uidValidity: "42" });
        expect(await call("mail.conversations.findMessage", { target, limit: 20 })).toMatchObject({ message: target });
      }
      await refresh();
      expect(published).toHaveLength(2);

      box.messages.push(message(233));
      loseNoticeAcknowledgement = true;
      const started = deferred();
      const release = deferred();
      fault = async () => {
        started.resolve();
        await release.promise;
      };
      const opens = () => imap.commands.filter((command) => command === "EXAMINE").length;
      const before = opens();
      const pending = [refresh(), refresh()];
      const caller = new AbortController();
      const cancelled = request("mail.sync.refresh", folder, caller.signal);
      await started.promise;
      caller.abort();
      expect((await cancelled).ok).toBe(false);
      release.resolve();
      await expect(Promise.all(pending)).resolves.toEqual([
        expect.objectContaining({ message: expect.objectContaining({ uid: 233 }) }),
        expect.objectContaining({ message: expect.objectContaining({ uid: 233 }) }),
      ]);
      expect(opens() - before).toBe(1);
      expect(published).toHaveLength(3);
      await refresh();
      expect(published).toHaveLength(4);
      expect(published.at(-1)).toBe(published.at(-2));
      expect(notices.list()).toHaveLength(3);

      fault = undefined;
      mailboxOptions.allowIdle = true;
      const beforeNextSlot = opens();
      await tick(59_000);
      await expect.poll(imap.idleCount, waitForImap).toBe(1);
      expect(opens()).toBeGreaterThan(beforeNextSlot);
      box.messages.push(message(234, true));
      imap.announceExists(box.messages.length);
      await expect.poll(imap.idleCount, waitForImap).toBe(0);
      await tick(60_000);
      await expect.poll(imap.idleCount, waitForImap).toBe(1);
      expect(await call("mail.messages.latest", folder)).toMatchObject({ message: { uid: 234 } });
      imap.disconnectIdle();
      await expect.poll(imap.idleCount, waitForImap).toBe(0);
      const paused = await changeSchedule("pause");
      const whilePaused = opens();
      now += 120_000;
      await injection.runtime.tick();
      expect(opens()).toBe(whilePaused);
      expect(await schedule()).toMatchObject({
        accounts: [{ minutes: 1, plan: { planId: paused.planId, intent: "paused" } }],
      });
      expect((await refresh()).message?.uid).toBe(234);
      // A first sync can encounter a deleted message below the watermark. When it
      // becomes visible it belongs in the list but must not trigger an arrival.
      const large = message(42);
      large.source += "x".repeat(2 * 1024 * 1024);
      const older = { ...large, uid: 41, subject: "Older", deleted: true };
      box.uidValidity = 44;
      box.messages = [older, large, { ...large, uid: 43, deleted: true }];
      const priorBodies = bodyFetches().length;
      const priorNotices = published.length;
      const first = (await refresh()).message!;
      const bytes = Buffer.byteLength(large.source);
      expect(first).toMatchObject({ uid: 42, pendingBytes: bytes });
      const key = { ...folder, localMessageId: first.localMessageId };
      const placeholder = { state: "download-required", bytes };
      for (const read of ["mail.messages.loadSource", "mail.messages.loadBody", "mail.conversations.loadBody"])
        expect(await call(read, key)).toEqual(placeholder);
      expect(await call("mail.conversations.list", { accountId })).toMatchObject({
        conversations: [{ participants: ["sender@example.test"], count: 1, latest: first }],
      });
      older.deleted = false;
      await refresh();
      expect(await call("mail.conversations.list", { accountId })).toMatchObject({ conversations: [{ count: 2 }] });
      expect(bodyFetches()).toHaveLength(priorBodies);
      fault = async () => {
        throw new Error("offline");
      };
      expect(await request("mail.messages.downloadSource", key)).toMatchObject({ ok: false });
      expect(await call("mail.messages.loadSource", key)).toEqual(placeholder);
      fault = undefined;
      expect(await call("mail.messages.downloadSource", key)).toEqual({ state: "ready" });
      expect(await call("mail.messages.downloadSource", key)).toEqual({ state: "ready" });
      const source = await call<{ source: string }>("mail.messages.loadSource", key);
      expect(Buffer.from(source.source, "base64").toString()).toBe(large.source);
      await refresh();
      expect(bodyFetches()).toHaveLength(priorBodies + 2);
      large.source += "!";
      expect((await refresh()).message).toMatchObject({ uid: 42, pendingBytes: bytes + 1 });
      expect(await call("mail.messages.loadBody", key)).toEqual({ ...placeholder, bytes: bytes + 1 });
      expect(published).toHaveLength(priorNotices);
      box.uidValidity = 45;
      expect(await call("mail.messages.downloadSource", key)).toEqual({ state: "needs-refresh" });
      // A cached UID outside the current sequence window cannot cover a hole inside it.
      box.messages = Array.from({ length: 200 }, (_, index) => message(index + 1));
      const restored = box.messages[149]!;
      restored.deleted = true;
      await refresh();
      const windowList = () =>
        call<{ conversations: { conversationId: string; count: number }[] }>("mail.conversations.list", { accountId });
      expect(await windowList()).toMatchObject({ conversations: [{ count: 199 }] });
      restored.deleted = false;
      restored.source = restored.source.padEnd(3 * 1024 * 1024, "x");
      box.messages.push(message(201));
      const beforeBackfill = bodyFetches().length;
      await refresh();
      const {
        conversations: [group],
      } = await windowList();
      assert(group);
      expect(group.count).toBe(200);
      const windowPage = (offset: number) =>
        call<{ messages: { uid: number; localMessageId: string; pendingBytes?: number }[] }>(
          "mail.conversations.messages",
          { accountId, conversationId: group.conversationId, offset, limit: 100 },
        );
      const latestWindow = [...(await windowPage(0)).messages, ...(await windowPage(100)).messages];
      expect(latestWindow.map(({ uid }) => uid).sort((a, b) => a - b)).toEqual(
        Array.from({ length: 200 }, (_, index) => index + 2),
      );
      const recovered = latestWindow.find(({ uid }) => uid === 150);
      assert(recovered);
      expect(recovered.pendingBytes).toBe(3 * 1024 * 1024);
      expect(bodyFetches()).toHaveLength(beforeBackfill + 1);
      expect(published).toHaveLength(priorNotices + 1);
      expect(await call("mail.notifications.target", { id: published.at(-1) })).toMatchObject({ ...folder, uid: 201 });
      const recoveredKey = { ...folder, localMessageId: recovered.localMessageId };
      expect(await call("mail.messages.downloadSource", recoveredKey)).toEqual({ state: "ready" });
      expect(
        Buffer.from(
          (await call<{ source: string }>("mail.messages.loadSource", recoveredKey)).source,
          "base64",
        ).toString(),
      ).toBe(restored.source);

      box.uidValidity = 46;
      const anonymous = {
        ...message(1),
        emptyEnvelope: true,
        source: "Subject: No public address\r\nBcc: blind@example.test\r\n\r\nOnly body " + "x".repeat(2 * 1024 * 1024),
      };
      box.messages = [anonymous];
      const anonymousMessage = (await refresh()).message!;
      const anonymousKey = { ...folder, localMessageId: anonymousMessage.localMessageId };
      const target = { ...anonymousKey, source: "imap", uid: 1, uidValidity: "46" };
      const verifyAnonymous = async () => {
        expect(await windowList()).toMatchObject({
          conversations: [
            {
              participants: ["fixture@example.test"],
              count: 1,
              latest: { localMessageId: anonymousKey.localMessageId },
            },
          ],
        });
        expect(await call("mail.conversations.findMessage", { target })).toMatchObject({ message: target });
      };
      await verifyAnonymous();
      expect(await call("mail.messages.downloadSource", anonymousKey)).toEqual({ state: "ready" });
      await verifyAnonymous();
      await refresh();
      await verifyAnonymous();
      const loaded = await call<{ body: { text: string } }>("mail.conversations.loadBody", anonymousKey);
      expect(loaded.body.text.startsWith("Only body ")).toBe(true);
      expect(published).toHaveLength(priorNotices + 1);
      await changeSchedule("resume");

      const resetting = deferred();
      const blocked = deferred();
      box.uidValidity = 43;
      box.messages = [message(42)];
      fault = async () => {
        resetting.resolve();
        await blocked.promise;
      };
      const duringShutdown = tick(60_000);
      await resetting.promise;
      expect(await call("mail.messages.latest", folder)).toEqual({ message: null });
      expect(await call("mail.notifications.target", { id: published[0] })).toBeNull();
      await engine.shutdown();
      engine = undefined;
      blocked.resolve();
      await duringShutdown;
      await expect.poll(imap.idleCount, waitForImap).toBe(0);
      fault = undefined;
      engine = await boot({ vaultPath, desktopUserData });
      expect(await schedule()).toMatchObject({
        accounts: [{ minutes: 1, plan: { planId: paused.planId, intent: "enabled" } }],
      });
      await engine.shutdown();
      engine = undefined;
      const beforeSwitch = opens();
      const otherVault = path.join(root, "other-vault");
      mkdirSync(otherVault);
      engine = await boot({ vaultPath: otherVault, desktopUserData, create: true });
      await injection.runtime?.tick();
      expect(await schedule()).toMatchObject({ available: true, accounts: [] });
      expect(await call("mail.notifications.target", { id: published[0] })).toBeNull();
      expect(opens()).toBe(beforeSwitch);
      expect(published).toHaveLength(priorNotices + 1);
    } finally {
      injection.options = undefined;
      injection.now = undefined;
      await engine?.shutdown();
      await imap.close();
      if (path.dirname(root) === tmpdir() && path.basename(root).startsWith("huhu-mail-sync-"))
        rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  },
  120_000,
);

test("notification routing accepts only Mail notices from the mounted Vault and Engine endpoint", async () => {
  const id = `ntf-mail-${"a".repeat(64)}`;
  const scope = { vaultId: "vault-fixture", endpoint: "engine-first" };
  const open = vi.fn();
  const show = vi.fn(() => true);
  expect(await requestMailNotification({ ...scope, id }, show, () => true)).toBe(true);
  const wrong = onMailNotificationRequest({ ...scope, endpoint: "engine-second" }, open);
  expect(open).not.toHaveBeenCalled();
  wrong();
  const current = onMailNotificationRequest(scope, open);
  try {
    expect(await requestMailNotification({ ...scope, id }, show, () => true)).toBe(true);
    expect(open).toHaveBeenCalledExactlyOnceWith(id);
    expect(await requestMailNotification({ ...scope, id: "ntf-unrelated" }, show, () => true)).toBe(false);
  } finally {
    current();
  }
});
