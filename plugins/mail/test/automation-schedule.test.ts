import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  OccurrenceDetailSchema,
  PlanHistoryPageSchema,
  PlanListPageSchema,
  PlanMutationResultSchema,
  PlanPreviewSchema,
  type PlanDraft,
  type PlanRef,
} from "@huhu/contracts";
import { ModuleCredentials } from "@huhu/kernel";
import { afterEach, assert, beforeEach, expect, test, vi } from "vitest";
import type { PlanScheduler } from "../../automations/src/engine/plan-scheduler.js";
import {
  accountPasswordPurpose,
  accountTargets,
  mailAccountDefinitionSchema,
} from "../src/engine/account-definition.js";
import { MailOutbox, outboxView } from "../src/engine/outbox.js";
import { operationIdFor } from "../src/engine/outbox-storage.js";
import { boot, type RunningEngine } from "./fixtures/engine.js";
import { openImapFixture } from "./fixtures/imap.js";
import { loopbackSmtp } from "./fixtures/smtp.js";

const start = Date.parse("2030-05-06T12:00:00Z");
const clock = { now: start, runtime: undefined as PlanScheduler | undefined };
const password = "mail-plan-fixture";
const receiver = "receiver@example.invalid";
const refused = "refused@example.invalid";
const fixtures: (() => Promise<unknown> | void)[] = [];
const displayAt = (at: number) => new Date(at).toISOString();

vi.mock("../../automations/src/engine/index.js", async (original) => {
  const automations = await original<typeof import("../../automations/src/engine/index.js")>();
  return {
    ...automations,
    apply: ((ctx, api, options) => {
      const applied = automations.apply(ctx, api, {
        ...options,
        now: () => new Date(clock.now),
        zone: () => "UTC",
        schedule: false,
      });
      clock.runtime = applied.runtime;
      return applied;
    }) satisfies typeof automations.apply,
  };
});

beforeEach(() => {
  clock.now = start;
  clock.runtime = undefined;
});
afterEach(async () => {
  for (const dispose of fixtures.splice(0).reverse()) await dispose();
  vi.restoreAllMocks();
});

async function mount({ mail = true }: { mail?: boolean } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-mail-automation-"));
  fixtures.push(() => rmSync(root, { recursive: true, force: true }));
  const vaultPath = path.join(root, "vault");
  const desktopUserData = path.join(root, "user");
  mkdirSync(vaultPath);
  mkdirSync(desktopUserData);
  const smtp = await loopbackSmtp(password);
  fixtures.push(() => smtp.close());
  const open = async (create = false, readOnly = false) => {
    const engine = await boot({ vaultPath, desktopUserData, create, readOnly }, { mail, automations: true });
    fixtures.push(() => engine.shutdown());
    return engine;
  };
  return { open, engine: await open(true), smtp };
}

async function call<T = unknown>(engine: RunningEngine, capability: string, input: object = {}): Promise<T> {
  const result = await engine.dispatcher.call(
    "desktop",
    { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
    undefined,
    "mail-test-desktop",
  );
  if (!result.ok) throw Object.assign(new Error(result.error.message), result.error);
  return result.data as T;
}

async function account(engine: RunningEngine, smtp: number, name = "sender", folders = ["INBOX"]) {
  const imap = await openImapFixture({
    folders: folders.map((folder) => ({ path: folder, flags: [] })),
    windows: Object.fromEntries(folders.map((folder) => [folder, { uidValidity: 42, messages: [] }])),
    acceptPassword: (value) => value === password,
  });
  fixtures.push(() => imap.close());
  const endpoint = { host: "127.0.0.1", security: "none" };
  const email = `${name}@example.invalid`;
  const { setupId } = await call<{ setupId: string }>(engine, "mail.accounts.testConnection", {
    settings: {
      provider: "custom_imap",
      email,
      label: name,
      auth: "password",
      imap: { ...endpoint, port: imap.port },
      smtpEnabled: true,
      smtp: { ...endpoint, port: smtp },
    },
    password,
  });
  const { accountId } = await call<{ accountId: string }>(engine, "mail.accounts.save", { setupId, folders });
  const { accounts } = await call<{ accounts: { accountId: string; revision: string }[] }>(
    engine,
    "mail.accounts.list",
  );
  const saved = accounts.find((row) => row.accountId === accountId);
  assert(saved);
  return { ...saved, imap };
}

const plan = (engine: RunningEngine, operation: string, input: object = {}) =>
  call(engine, `automations.plans.${operation}`, input);
const mutate = async (engine: RunningEngine, operation: string, input: object) =>
  PlanMutationResultSchema.parse(await plan(engine, operation, input));
const operation = ({ planId, revision }: PlanRef) => ({ planId, expectedRevision: revision, intentId: randomUUID() });
const list = async (engine: RunningEngine, actionId: string) =>
  PlanListPageSchema.parse(await plan(engine, "list", { actionId, limit: 100 })).plans;
const history = async (engine: RunningEngine, { planId }: PlanRef) =>
  PlanHistoryPageSchema.parse(await plan(engine, "history", { planId, limit: 100 })).occurrences;
const occurrence = async (engine: RunningEngine, occurrenceId: string) =>
  OccurrenceDetailSchema.parse(await plan(engine, "readOccurrence", { occurrenceId }));
const status = async (engine: RunningEngine, operationId: string) =>
  outboxView.parse(await call(engine, "mail.outbox.status", { operationId }));

async function tick(at: number) {
  clock.now = at;
  assert(clock.runtime);
  await clock.runtime.tick();
}

async function save(
  engine: RunningEngine,
  accountId: string,
  recipients = [receiver],
  draftId: string = randomUUID(),
  expectedRevision: string | null = null,
) {
  return call<{ draftId: string; revision: string }>(engine, "mail.drafts.save", {
    draftId,
    expectedRevision,
    draft: {
      accountId,
      to: recipients,
      cc: [],
      bcc: [],
      subject: "预约邮件",
      body: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "private automation body" }] }],
      },
    },
  });
}

function draftPlan(
  { draftId, revision }: { draftId: string; revision: string },
  at: number,
  sendWindowMinutes = 1,
): PlanDraft {
  return {
    actionId: "mail.draft.send",
    target: { kind: "mail-draft", id: draftId },
    trigger: { kind: "once", at: displayAt(at) },
    params: { draftId, confirmedRevision: revision, sendWindowMinutes },
    intent: "enabled",
  };
}

async function create(engine: RunningEngine, input: PlanDraft) {
  const mutation = await mutate(engine, "createUser", { ...input, intentId: randomUUID() });
  expect(mutation.outcome, JSON.stringify(mutation)).toBe("completed");
  assert(mutation.outcome === "completed");
  return mutation.plan;
}

test("account plans are independently scheduled, preserved while Mail is disabled and retired with the matching account", async () => {
  const fixture = await mount({ mail: false });
  let { engine } = fixture;
  expect(await list(engine, "mail.sync.refresh")).toEqual([]);
  await call(engine, "plugins.setEnabled", { id: "mail", enabled: true });
  expect(await list(engine, "mail.sync.refresh")).toEqual([]);
  expect(engine.registry.get("mail.sync.setInterval")).toBeUndefined();

  const first = await account(engine, fixture.smtp.port, "first", ["INBOX", "Archive"]);
  const second = await account(engine, fixture.smtp.port, "second");
  const plans = () => list(engine, "mail.sync.refresh");
  await expect.poll(async () => (await plans()).length).toBe(2);
  const builtins = await plans();
  const a = builtins.find(({ target }) => target.id === first.accountId)!;
  const b = builtins.find(({ target }) => target.id === second.accountId)!;
  expect(a.planId).not.toBe(b.planId);

  expect(await mutate(engine, "update", { ...operation(a), patch: { "trigger.every": 0 } })).toMatchObject({
    outcome: "not-accepted",
  });
  expect(await mutate(engine, "update", { ...operation(a), patch: { "trigger.unit": "hours" } })).toMatchObject({
    outcome: "not-accepted",
  });
  const configured = await mutate(engine, "update", { ...operation(a), patch: { "trigger.every": 1 } });
  assert(configured.outcome === "completed");
  const paused = await mutate(engine, "pause", operation(configured.plan));
  assert(paused.outcome === "completed");
  const before = (imap: typeof first.imap) => imap.commands.filter((command) => command === "EXAMINE").length;
  const oldA = before(first.imap);
  const oldB = before(second.imap);
  const manual = await mutate(engine, "runNow", operation(paused.plan));
  assert(manual.outcome === "admitted");
  await tick(start);
  expect(before(first.imap)).toBe(oldA + 2);
  expect(before(second.imap)).toBe(oldB);
  expect(await occurrence(engine, manual.occurrence.occurrenceId)).toMatchObject({
    effects: [{ domainRef: a.target, safeSummary: expect.stringContaining("2 个目录") }],
  });

  await call(engine, "plugins.setEnabled", { id: "mail", enabled: false });
  expect(await plans()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        planId: a.planId,
        state: "blocked",
        availability: { state: "blocked", reason: "plugin-disabled", sourceReason: expect.any(String) },
      }),
      expect.objectContaining({ planId: b.planId, state: "blocked" }),
    ]),
  );
  await tick(start + 15 * 60_000);
  expect(before(second.imap)).toBe(oldB);
  await engine.shutdown();
  engine = await fixture.open();
  await call(engine, "plugins.setEnabled", { id: "mail", enabled: true });
  await expect
    .poll(() => call(engine, "mail.sync.settings"))
    .toMatchObject({
      available: true,
      accounts: expect.arrayContaining([
        expect.objectContaining({
          accountId: a.target.id,
          minutes: 1,
          plan: expect.objectContaining({ planId: a.planId, intent: "paused" }),
        }),
        expect.objectContaining({
          accountId: b.target.id,
          minutes: 15,
          plan: expect.objectContaining({ planId: b.planId, intent: "enabled" }),
        }),
      ]),
    });

  const key = { accountId: first.accountId, expectedRevision: first.revision };
  const { impactKey } = await call<{ impactKey: string }>(engine, "mail.accounts.previewRemoval", key);
  await call(engine, "mail.accounts.remove", { ...key, impactKey });
  await expect
    .poll(() => call(engine, "mail.sync.settings"))
    .toMatchObject({ accounts: [{ accountId: second.accountId, plan: { planId: b.planId } }] });
  await expect.poll(() => plan(engine, "read", { planId: a.planId })).toMatchObject({ state: "retired" });
}, 30_000);

test("preview and stale, removed, unconfigured or expired drafts do not send; reconfirmation changes the frozen revision", async () => {
  const { engine, smtp } = await mount();
  const sender = await account(engine, smtp.port);
  const due = start + 10_000;
  const original = await save(engine, sender.accountId);
  const proposed = draftPlan(original, due);
  const preview = PlanPreviewSchema.parse(await plan(engine, "preview", proposed));
  expect(preview).toMatchObject({
    missed: { kind: "bounded-window", windowMinutes: 1, limit: 1 },
    safeSummary: expect.stringContaining("r***@e***"),
  });
  expect(JSON.stringify(preview)).not.toContain(receiver);
  expect(JSON.stringify(preview)).not.toContain("private automation body");
  expect(await call(engine, "mail.drafts.automationChoices", { draftId: original.draftId })).toMatchObject({
    drafts: [{ revision: original.revision, recipientCount: 1 }],
  });
  expect(
    await mutate(engine, "createUser", {
      ...proposed,
      params: { ...proposed.params, confirmedRevision: randomUUID() },
      intentId: randomUUID(),
    }),
  ).toMatchObject({ outcome: "not-accepted", error: { kind: "field-validation" } });
  expect(
    await mutate(engine, "createUser", {
      ...proposed,
      trigger: { kind: "interval", unit: "minutes", every: 5 },
      intentId: randomUUID(),
    }),
  ).toMatchObject({ outcome: "not-accepted" });
  expect(
    await mutate(engine, "createUser", {
      ...proposed,
      params: { ...proposed.params, sendWindowMinutes: 0 },
      intentId: randomUUID(),
    }),
  ).toMatchObject({ outcome: "not-accepted" });

  const originalPlan = await create(engine, proposed);
  const editable = await create(engine, draftPlan(original, due + 1_000));
  const expired = await create(engine, draftPlan(await save(engine, sender.accountId), due + 5_000));
  const deletedDraft = await save(engine, sender.accountId);
  const deleted = await create(engine, draftPlan(deletedDraft, due));
  await call(engine, "mail.drafts.discard", { draftId: deletedDraft.draftId, expectedRevision: deletedDraft.revision });
  const changed = await save(engine, sender.accountId, [refused], original.draftId, original.revision);
  expect(
    await mutate(engine, "update", { ...operation(editable), patch: { "params.confirmedRevision": changed.revision } }),
  ).toMatchObject({
    outcome: "not-accepted",
    error: { kind: "field-validation", fields: [{ path: "params.confirmedRevision", reason: "fixed" }] },
  });
  expect(await mutate(engine, "runNow", operation(editable))).toMatchObject({ outcome: "not-accepted" });
  await expect(
    call(engine, "mail.drafts.reconfirmSchedule", {
      ...operation(editable),
      draftId: deletedDraft.draftId,
      confirmedRevision: changed.revision,
    }),
  ).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
  const reconfirm = {
    ...operation(editable),
    draftId: original.draftId,
    confirmedRevision: changed.revision,
    scheduledFor: displayAt(due + 150_000),
  };
  const updated = PlanMutationResultSchema.parse(await call(engine, "mail.drafts.reconfirmSchedule", reconfirm));
  assert(updated.outcome === "completed", JSON.stringify(updated));
  expect(updated.plan.revision).not.toBe(editable.revision);
  expect(await call(engine, "mail.drafts.reconfirmSchedule", reconfirm)).toEqual(updated);
  expect(await call(engine, "mail.drafts.reconfirmSchedule", { ...reconfirm, intentId: randomUUID() })).toMatchObject({
    outcome: "not-accepted",
    error: { kind: "revision-conflict" },
  });

  await tick(due);
  expect(await history(engine, originalPlan)).toMatchObject([{ state: "skipped", reason: "draft-revision-changed" }]);
  expect(await history(engine, deleted)).toMatchObject([{ state: "skipped" }]);
  await tick(due + 100_000);
  expect(await history(engine, expired)).toMatchObject([{ state: "missed", reason: "outside-schedule-window" }]);
  expect(await history(engine, editable)).toEqual([]);
  expect(smtp.counts.data).toBe(0);

  assert(engine.moduleCredentialHost);
  const credentials = new ModuleCredentials({
    ...engine.moduleCredentialHost,
    vault: engine.vault,
    pluginId: "mail",
    definition: mailAccountDefinitionSchema,
    targets: ({ settings, oauth }) => accountTargets(settings, oauth),
  });
  const [entry] = await credentials.list();
  assert(entry);
  await credentials.save({
    entityId: sender.accountId,
    expectedRevision: entry.revision,
    definition: entry.definition,
    actions: [{ purpose: accountPasswordPurpose, action: "clear" }],
  });
  await tick(due + 150_000);
  expect(await history(engine, editable)).toMatchObject([
    {
      state: "skipped",
      operationRef: operationIdFor(original.draftId, changed.revision),
      reason: "credentials-unavailable",
    },
  ]);
  expect(smtp.counts.data).toBe(0);
}, 30_000);

test("outbox adoption, lost acknowledgement, restart and selective retry preserve the original operation", async () => {
  const fixture = await mount();
  let { engine } = fixture;
  const { smtp } = fixture;
  const sender = await account(engine, smtp.port);
  const first = await save(engine, sender.accountId, [receiver, refused]);
  const second = await save(engine, sender.accountId);
  const due = start + 10_000;
  const partial = await create(engine, draftPlan(first, due));
  const uncertain = await create(engine, draftPlan(second, due + 20_000));
  const originalId = operationIdFor(first.draftId, first.revision);
  const uncertainId = operationIdFor(second.draftId, second.revision);
  const reply = Promise.withResolvers<void>();
  smtp.configure("partial", () => reply.promise);
  await tick(due);
  await expect.poll(() => status(engine, originalId)).toMatchObject({ state: "sending", operationId: originalId });
  const [submitted] = await history(engine, partial);
  assert(submitted);
  expect(await occurrence(engine, submitted.occurrenceId)).toMatchObject({
    occurrence: { operationRef: originalId, state: "running" },
    effects: [{ operationRef: originalId, state: "accepted" }],
  });
  reply.resolve();
  await expect
    .poll(() => status(engine, originalId))
    .toMatchObject({ state: "partially-accepted", retryableRecipients: [refused] });
  await tick(due + 5_000);
  const detail = await occurrence(engine, submitted.occurrenceId);
  expect(detail).toMatchObject({
    occurrence: { state: "completed", operationRef: originalId },
    effects: [{ operationRef: originalId, state: "partial", domainRef: { kind: "mail-outbox", id: originalId } }],
  });
  expect(JSON.stringify(detail)).not.toContain(refused);
  expect(JSON.stringify(detail)).not.toContain(receiver);

  await expect(
    call(engine, "mail.outbox.retry", {
      parentOperationId: originalId,
      expectedRevision: first.revision,
      recipients: [receiver],
    }),
  ).rejects.toMatchObject({ details: { reason: "retry-recipient-ineligible" } });
  smtp.configure("accept");
  const retry = await call<{ operationId: string }>(engine, "mail.outbox.retry", {
    parentOperationId: originalId,
    expectedRevision: first.revision,
    recipients: [refused],
  });
  await expect
    .poll(() => status(engine, retry.operationId))
    .toMatchObject({ state: "accepted", retry: { originalOperationId: originalId } });
  expect(smtp.messages.map(({ recipients }) => recipients)).toEqual([[receiver], [refused]]);

  smtp.configure("lose-reply");
  const submit = MailOutbox.prototype.submit;
  const lost = vi.spyOn(MailOutbox.prototype, "submit").mockImplementationOnce(async function (
    this: MailOutbox,
    ...args
  ) {
    await submit.apply(this, args);
    throw new Error("fixture lost submission acknowledgement");
  });
  const inspect = vi.spyOn(MailOutbox.prototype, "inspectScheduled").mockImplementation(() => {
    throw new Error("fixture lookup temporarily unavailable");
  });
  await tick(due + 20_000);
  await expect.poll(() => status(engine, uncertainId)).toMatchObject({ state: "unknown", retryableRecipients: [] });
  const [persisted] = await history(engine, uncertain);
  assert(persisted);
  expect(persisted).toMatchObject({ operationRef: uncertainId, state: "unknown" });
  await tick(due + 25_000);
  expect(await history(engine, uncertain)).toMatchObject([
    { operationRef: uncertainId, state: "unknown", reason: "outbox-status-unavailable" },
  ]);
  inspect.mockRestore();
  await engine.shutdown();
  engine = await fixture.open();
  await tick(due + 30_000);
  expect(await occurrence(engine, persisted.occurrenceId)).toMatchObject({
    occurrence: { operationRef: uncertainId, state: "unknown" },
    effects: [{ operationRef: uncertainId, state: "unknown" }],
  });
  expect(smtp.counts.data).toBe(3);
  expect(lost).toHaveBeenCalledTimes(1);
  await expect(
    call(engine, "mail.outbox.retry", {
      parentOperationId: uncertainId,
      expectedRevision: second.revision,
      recipients: [receiver],
    }),
  ).rejects.toMatchObject({ details: { reason: "retry-recipient-ineligible" } });

  await engine.shutdown();
  engine = await fixture.open(false, true);
  expect(
    await mutate(engine, "createUser", { ...draftPlan(second, due + 90_000), intentId: randomUUID() }),
  ).toMatchObject({ outcome: "not-accepted", error: { kind: "read-only" } });
  await tick(due + 90_000);
  expect(smtp.counts.data).toBe(3);
}, 30_000);
