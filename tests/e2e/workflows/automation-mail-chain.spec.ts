import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { _electron as electron, expect, test as base } from "@playwright/test";
import { PlanDetailSchema, PlanListPageSchema, PlanMutationResultSchema, publicHostOrigin, TASK_AUTOMATION_ACTIONS, type AccessKeyCreateResult, type Occurrence, type PlanDraft, type PlanRef } from "../../../packages/contracts/src/index.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { loopbackSmtp } from "../../../plugins/mail/test/fixtures/smtp.js";
import { electronEnvironment, rmTree, root, stopVaultCore, testEnv, withPluginChoices } from "../helpers/launch.js";
import { startLocalHost } from "../helpers/public-workbench.js";
import { caller, type Call } from "../helpers/task-codex.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const password = "mail-chain-fixture";
const receiver = "receiver@example.invalid";
const refused = "refused@example.invalid";
type Draft = { draftId: string; revision: string };
type Account = { accountId: string; revision: string; examinedFolders: readonly string[] };
type Session = { page(): Promise<import("@playwright/test").Page>; call: Call; restart(after?: number): Promise<void> };
const test = base.extend<{
  smtp: Awaited<ReturnType<typeof loopbackSmtp>>;
  session: Session;
  account(name: string, folders?: string[]): Promise<Account>;
}>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright requires fixture dependency destructuring.
  smtp: async ({}, use) => {
    const smtp = await loopbackSmtp(password);
    try {
      await use(smtp);
    } finally {
      await smtp.close();
    }
  },
  // oxlint-disable-next-line no-empty-pattern -- Playwright requires fixture dependency destructuring.
  session: async ({}, use) => {
    const directory = mkdtempSync(path.join(tmpdir(), "huhu-mail-chain-"));
    const vault = path.join(directory, "vault");
    const env = electronEnvironment({ ...testEnv(), HUHU_VAULT: vault });
    let app: Awaited<ReturnType<typeof electron.launch>> | undefined;
    async function launch() {
      app = await electron.launch({ args: [root, "--no-sandbox", "--user-data-dir=" + path.join(directory, "desktop")], env });
      const page = await app.firstWindow();
      await engineReady(page);
      return caller(page);
    }
    async function close() {
      const running = app;
      app = undefined;
      try {
        await running?.close();
      } finally {
        await stopVaultCore(vault, env);
      }
    }
    try {
      withPluginChoices({ mail: false, automations: true })(vault);
      let active = await launch();
      await use({
        page: () => app!.firstWindow(),
        call: (capability, input) => active(capability, input),
        async restart(after = 0) {
          await close();
          if (after > Date.now()) await delay(after - Date.now());
          active = await launch();
        },
      });
    } finally {
      await close();
      rmTree(directory);
    }
  },
  account: async ({ session: { call }, smtp }, use) => {
    const servers: Awaited<ReturnType<typeof openImapFixture>>[] = [];
    try {
      await use(async (name, folders = ["INBOX"]) => {
        const imap = await openImapFixture({
          folders: [...folders, "Unselected"].map((path) => ({ path, flags: [] })),
          windows: Object.fromEntries(folders.map((folder) => [folder, { uidValidity: 42, messages: [] }])),
          acceptPassword: (value) => value === password,
        });
        servers.push(imap);
        const local = { host: "127.0.0.1", security: "none" };
        const { setupId } = await call<{ setupId: string }>("mail.accounts.testConnection", {
          settings: { provider: "custom_imap", email: name + "@example.invalid", label: name, auth: "password", imap: { ...local, port: imap.port }, smtpEnabled: true, smtp: { ...local, port: smtp.port } },
          password,
        });
        const { accountId } = await call<{ accountId: string }>("mail.accounts.save", { setupId, folders });
        const { accounts } = await call<{ accounts: { accountId: string; revision: string }[] }>("mail.accounts.list");
        const saved = accounts.find((row) => row.accountId === accountId);
        if (!saved) throw new Error("新账户未出现在 Mail 账户列表");
        return { ...saved, examinedFolders: imap.examinedFolders };
      });
    } finally {
      await Promise.all(servers.map((server) => server.close()));
    }
  },
});

const enable = (call: Call, enabled = true) => call("plugins.setEnabled", { id: "mail", enabled });
const history = async (call: Call, planId: string) => (await call<{ occurrences: Occurrence[] }>("automations.plans.history", { planId, limit: 10 })).occurrences;
const operation = (plan: PlanRef) => ({ planId: plan.planId, expectedRevision: plan.revision, intentId: randomUUID() });

async function save(call: Call, accountId: string, to = [receiver], previous?: Draft) {
  return call<Draft>("mail.drafts.save", {
    draftId: previous?.draftId ?? randomUUID(),
    expectedRevision: previous?.revision ?? null,
    draft: { accountId, to, cc: [], bcc: [], subject: "预约投递", body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "private fixture body" }] }] } },
  });
}

async function schedule(call: Call, draft: Draft, at = Date.now() + 3_000) {
  const input: PlanDraft = {
    actionId: "mail.draft.send",
    target: { kind: "mail-draft", id: draft.draftId },
    trigger: { kind: "once", at: new Date(at).toISOString() },
    intent: "enabled",
    params: { draftId: draft.draftId, confirmedRevision: draft.revision, sendWindowMinutes: 1 },
  };
  const preview = await call("automations.plans.preview", input);
  expect(preview).toMatchObject({ missed: { kind: "bounded-window", windowMinutes: 1 } });
  expect(JSON.stringify(preview)).not.toContain(receiver);
  const result = await call<{ outcome: string; plan: PlanRef }>("automations.plans.createUser", { ...input, intentId: randomUUID() });
  expect(result.outcome).toBe("completed");
  return result.plan.planId;
}

async function publicDraftAccess(origin: string, key: AccessKeyCreateResult, draft: Draft) {
  const capability = "mail.drafts.get";
  const input = { draftId: draft.draftId };
  const name = "mail_drafts_get";
  const headers = { authorization: "Bearer " + key.token, "content-type": "application/json" };
  const endpoint = origin + "/mcp";
  const handle = await openMcpSession(endpoint, key.token);
  return async (enabled: boolean) => {
    // Use the already-discovered name and session before refreshing either directory.
    const requestId = randomUUID();
    const rpc = mcpRpc("tools/call", { name, arguments: input });
    const [http, mcp] = await Promise.all([
      fetch(origin + "/api/v1/call", { method: "POST", headers, body: JSON.stringify({ requestId, capability, input }), signal: AbortSignal.timeout(10_000) }),
      mcpRequest(endpoint, key.token, rpc, handle),
    ]);
    expect(http.status).toBe(200);
    expect(mcp.status).toBe(200);
    const response = await http.json();
    const reply = (await mcp.json()) as { id: string; result: { content: { text: string }[]; isError?: boolean } };
    expect(reply.id).toBe(rpc.id);
    if (enabled) {
      const expected = { draft: { draftId: draft.draftId, revision: draft.revision } };
      expect(response).toMatchObject({ ok: true, data: expected });
      expect(reply.result).toMatchObject({ structuredContent: { data: expected } });
    } else {
      expect(response).toMatchObject({ ok: false, error: { code: "PLUGIN_DISABLED" } });
      expect(reply.result.isError).toBe(true);
      expect(JSON.parse(reply.result.content[0]!.text)).toMatchObject({ code: "PLUGIN_DISABLED" });
    }
    const directory = await fetch(origin + "/api/v1/capabilities", { headers, signal: AbortSignal.timeout(10_000) });
    expect(directory.status).toBe(200);
    const httpNames = ((await directory.json()) as { name: string }[]).map((entry) => entry.name);
    const tools = await mcpRequest(endpoint, key.token, mcpRpc("tools/list"), handle);
    expect(tools.status).toBe(200);
    const { result } = (await tools.json()) as { result: { tools: { name: string }[] } };
    const mcpNames = result.tools.map((tool) => tool.name);
    expect(httpNames).toEqual(enabled ? [capability] : []);
    expect(mcpNames).toEqual(enabled ? [name] : []);
    return { requestId, rpcId: rpc.id, httpNames, mcpNames, result: enabled ? "ok" : "PLUGIN_DISABLED" };
  };
}

test.describe("旅程 2", () => {
  test.use({ trace: "off", video: "off", screenshot: "off" });

  test("Mail 停用跨过指定草稿排期，公开双入口立即拒权，恢复改期只投递一次", async ({ session, account, smtp }, info) => {
    test.setTimeout(120_000);
    const { call } = session;
    const page = await session.page();
    for (const id of ["mail", "homecli", "mcp"]) expect(await call("plugins.setEnabled", { id, enabled: true })).toMatchObject({ id, runtimeState: "active" });
    const { accountId } = await account("journey");
    const previous = await save(call, accountId, [refused]);
    const saved = await save(call, accountId, [receiver], previous);
    expect(saved.revision).not.toBe(previous.revision);
    const draft = { draftId: saved.draftId, revision: saved.revision };
    const task = await call<{ id: string }>("tasks.create", { title: "邮件停用时仍须提醒", type: "human" });
    const read = async (planId: string) => PlanDetailSchema.parse(await call("automations.plans.read", { planId }));
    const unique = async (actionId: string) => {
      const { plans, nextCursor } = PlanListPageSchema.parse(await call("automations.plans.list", { actionId, limit: 10 }));
      expect(nextCursor).toBeNull();
      expect(plans, actionId).toHaveLength(1);
      const { planId, revision } = plans[0]!;
      return { planId, revision };
    };
    const write = async (method: "update" | "createUser", input: object) => {
      const result = PlanMutationResultSchema.parse(await call("automations.plans." + method, input));
      if (result.outcome !== "completed") throw new Error(JSON.stringify(result));
      const { planId, revision } = result.plan;
      return { planId, revision };
    };
    const scan = await unique(TASK_AUTOMATION_ACTIONS.scan);
    expect(await read(scan.planId)).toMatchObject({ managementKind: "builtin", policy: { fieldValues: { "trigger.every": { safeValue: 15, source: "default" } } } });
    const changed = await write("update", { ...operation(scan), patch: { "trigger.every": 30 } });
    expect(changed.planId).toBe(scan.planId);
    expect(changed.revision).not.toBe(scan.revision);
    await expect.poll(() => call("mail.sync.settings")).toMatchObject({ accounts: [{ accountId, minutes: 15 }] });
    const sync = await unique("mail.sync.refresh");
    await call("gateway.update", { capability: "mail.drafts.get", exposed: true });
    await call("gateway.mcp.update", { enabled: true });
    const listener = await startLocalHost(page);
    const origin = publicHostOrigin(listener);
    if (!origin) throw new Error("缺少测试公开 Host 地址");
    const key = await call<AccessKeyCreateResult>("access.keys.create", { name: "指定草稿读取", purpose: "tool" });
    const access = await publicDraftAccess(origin, key, draft);
    const due = Date.now() + 15_000;
    const at = new Date(due).toISOString();
    const reminder = await write("createUser", {
      actionId: TASK_AUTOMATION_ACTIONS.reminder,
      target: { kind: "task", id: task.id },
      trigger: { kind: "once", at },
      params: {},
      intent: "enabled",
      intentId: randomUUID(),
    });
    const planId = await schedule(call, draft, due);
    const target = { kind: "mail-draft", id: draft.draftId };
    const fixed = expect.arrayContaining([expect.objectContaining({ path: "params.draftId", safeValue: draft.draftId }), expect.objectContaining({ path: "params.confirmedRevision", safeValue: draft.revision })]);
    const initial = await read(planId);
    expect(initial).toMatchObject({ actionId: "mail.draft.send", managementKind: "user", target, nextAt: at, state: "scheduled", policy: { fixedFields: fixed } });
    const original = { planId, revision: initial.revision };
    const inventory = async () => ({
      scan: await unique(TASK_AUTOMATION_ACTIONS.scan),
      reminder: await unique(TASK_AUTOMATION_ACTIONS.reminder),
      sync: await unique("mail.sync.refresh"),
      send: await unique("mail.draft.send"),
    });
    const plans = { scan: changed, reminder, sync, send: original };
    expect(await inventory()).toEqual(plans);
    const allowed = await access(true);
    const baseline = { ...smtp.counts };
    expect(baseline.data).toBe(0);
    await enable(call, false);
    const denied = await access(false);
    expect(await call("gateway.get")).toMatchObject({ mcp: { enabled: true }, toolAccess: { choices: { "mail.drafts.get": true } } });
    const blocked = { ...original, target, intent: "enabled", state: "blocked", availability: { state: "blocked", reason: "plugin-disabled" }, nextAt: null, policy: { fixedFields: fixed } };
    expect(await read(planId)).toMatchObject(blocked);
    await page.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name: "自动化", exact: true }).click();
    const directory = page.getByTestId("plan-directory");
    const row = directory.locator(`[data-plan-id="${planId}"]`);
    await expect(row).toContainText("受阻");
    await row.getByTestId("rule-row").click();
    const detail = directory.getByTestId("rule-detail");
    await expect(detail).toContainText("定时发送草稿");
    await expect(detail).toContainText("来源插件未启用");
    expect(Date.now()).toBeLessThan(due);

    // A second source's completed occurrence proves the scheduler passed the same due time.
    const reminders = () => history(call, reminder.planId);
    await expect.poll(reminders, { timeout: 30_000 }).toMatchObject([{ plan: reminder, timing: { trigger: "scheduled", scheduledFor: at }, state: "completed" }]);
    const [notice] = await reminders();
    const notifications = async () => (await call<{ occurrence?: { planId: string; occurrenceId: string } }[]>("notifications.list", { module: "tasks" })).filter((item) => item.occurrence?.planId === reminder.planId);
    await expect.poll(notifications).toMatchObject([{ occurrence: { occurrenceId: notice!.occurrenceId } }]);
    expect(Date.now()).toBeGreaterThanOrEqual(due);
    const atDue = await read(planId);
    expect(atDue).toMatchObject(blocked);
    const deniedAtDue = await access(false);
    const blockedHistory = await history(call, planId);
    expect(blockedHistory).toEqual([]);
    expect(smtp.counts).toEqual(baseline);
    expect(smtp.messages).toHaveLength(0);
    await info.attach("mail-disabled.json", {
      contentType: "application/json",
      body: JSON.stringify({
        generation: listener.generation,
        keyId: key.id,
        taskId: task.id,
        accountId,
        draft,
        plans,
        at,
        allowed,
        denied,
        deniedAtDue,
        availability: atDue.availability,
        state: atDue.state,
        blockedHistory,
        notice,
        smtp: smtp.counts,
      }),
    });

    await enable(call);
    await enable(call);
    const restored = await access(true);
    await expect.poll(() => read(planId)).toMatchObject({ ...original, target, state: "finished", availability: { state: "ready" }, nextAt: null, policy: { fixedFields: fixed } });
    await expect(detail).toContainText("已结束");
    const resumed = { plans: await inventory(), history: await history(call, planId), outbox: await call("mail.outbox.list"), smtp: { ...smtp.counts } };
    expect(resumed).toEqual({ plans, history: [], outbox: { operations: [] }, smtp: baseline });
    expect(await read(scan.planId)).toMatchObject({ ...changed, policy: { fieldValues: { "trigger.every": { safeValue: 30, source: "override" } } } });

    // Only an explicit new time may send the confirmed revision. Replaying that edit
    // must point back to the same revision, even inside the original send window.
    const nextAt = new Date(Date.now() + 6_000).toISOString();
    const edit = { ...operation(original), patch: { "trigger.at": nextAt } };
    const next = await write("update", edit);
    expect(next.planId).toBe(planId);
    expect(next.revision).not.toBe(original.revision);
    expect(await write("update", edit)).toEqual(next);
    expect(await read(planId)).toMatchObject({ ...next, target, nextAt, state: "scheduled", policy: { fixedFields: fixed } });
    expect(smtp.counts.data).toBe(0);
    const sent = () => history(call, planId);
    await expect.poll(sent, { timeout: 25_000 }).toMatchObject([{ plan: next, state: "completed", timing: { trigger: "scheduled", scheduledFor: nextAt } }]);
    const [delivery] = await sent();
    const { occurrenceId, operationRef } = delivery!;
    const verify = async () => {
      const current = await inventory();
      expect(current).toEqual({ ...plans, send: next });
      expect(await read(scan.planId)).toMatchObject({ ...changed, policy: { fieldValues: { "trigger.every": { safeValue: 30, source: "override" } } } });
      expect(await reminders()).toEqual([notice]);
      const notices = await notifications();
      expect(notices).toMatchObject([{ occurrence: { occurrenceId: notice!.occurrenceId } }]);
      const deliveries = await sent();
      expect(deliveries).toEqual([delivery]);
      expect(await call("automations.plans.readOccurrence", { occurrenceId })).toMatchObject({ effects: [{ operationRef, state: "completed", domainRef: { kind: "mail-outbox", id: operationRef } }] });
      const { operations } = await call<{ operations: { operationId: string; messageId: string; claimedAt: string }[] }>("mail.outbox.list");
      expect(operations).toMatchObject([{ ...draft, operationId: operationRef, state: "accepted" }]);
      expect(smtp.counts.data).toBe(1);
      expect(smtp.messages.map(({ sender, recipients }) => ({ sender, recipients }))).toEqual([{ sender: "journey@example.invalid", recipients: [receiver] }]);
      const { messageId, claimedAt } = operations[0]!;
      expect(Date.parse(claimedAt)).toBeGreaterThanOrEqual(Date.parse(nextAt));
      expect(smtp.messages[0]!.wire).toContain(`Message-ID: ${messageId}`);
      return { current, notifications: notices.length, occurrences: deliveries.length, outbox: operations.map(({ operationId }) => operationId), messageId, claimedAt, smtp: { ...smtp.counts } };
    };
    const beforeRestart = await verify();
    await session.restart();
    const afterRestart = await verify();
    expect(afterRestart).toEqual(beforeRestart);
    await info.attach("mail-restored.json", {
      contentType: "application/json",
      body: JSON.stringify({ keyId: key.id, draft, restored, resumed, edit, delivery, beforeRestart, afterRestart }),
    });
  });
});

test("草稿变更与过窗均未发送", async ({ session, account, smtp }) => {
  test.setTimeout(150_000);
  const { call } = session;
  await enable(call);
  const { accountId } = await account("sender");
  const original = await save(call, accountId);
  const stale = await schedule(call, original, Date.now() + 5_000);
  await save(call, accountId, [refused], original);
  await expect.poll(() => history(call, stale), { timeout: 15_000 }).toMatchObject([{ state: "skipped", reason: "draft-revision-changed" }]);

  const valid = await save(call, accountId);
  const due = Date.now() + 8_000;
  const expired = await schedule(call, valid, due);
  await session.restart(due + 61_000);
  await expect.poll(() => history(call, expired), { timeout: 15_000 }).toMatchObject([{ state: "missed", reason: "outside-schedule-window" }]);
  expect(smtp.counts.data).toBe(0);
});

test("异步受理、部分成功与未知只核对原投递", async ({ session, account, smtp }) => {
  test.setTimeout(90_000);
  const { call } = session;
  await enable(call);
  const { accountId } = await account("sender");
  const first = await save(call, accountId, [receiver, refused]);
  const release = Promise.withResolvers<void>();
  smtp.configure("partial", () => release.promise);
  const status = (operationId: string) => call("mail.outbox.status", { operationId });
  const detail = (occurrenceId: string) => call("automations.plans.readOccurrence", { occurrenceId });
  let submitted: Occurrence;
  try {
    const partial = await schedule(call, first);
    await expect.poll(() => history(call, partial), { timeout: 15_000 }).toMatchObject([{ state: "running" }]);
    const [running] = await history(call, partial);
    if (!running) throw new Error("未找到已受理投递的原始发生记录");
    submitted = running;
    await expect.poll(() => status(submitted.operationRef)).toMatchObject({ operationId: submitted.operationRef, draftId: first.draftId, state: "sending" });
  } finally {
    release.resolve();
  }
  const id = submitted.operationRef;
  await expect
    .poll(() => detail(submitted.occurrenceId), { timeout: 15_000 })
    .toMatchObject({
      occurrence: { state: "completed", operationRef: id },
      effects: [{ state: "partial", domainRef: { kind: "mail-outbox", id } }],
    });
  expect(await status(id)).toMatchObject({ state: "partially-accepted", retryableRecipients: [refused] });
  const projection = JSON.stringify(await detail(submitted.occurrenceId));
  for (const privateValue of [receiver, refused, password, "private fixture body"]) expect(projection).not.toContain(privateValue);
  smtp.configure("accept");
  const retry = await call<{ operationId: string }>("mail.outbox.retry", { parentOperationId: id, expectedRevision: first.revision, recipients: [refused] });
  await expect.poll(() => status(retry.operationId)).toMatchObject({ state: "accepted", retry: { originalOperationId: id } });

  smtp.configure("lose-reply");
  const second = await save(call, accountId);
  const uncertain = await schedule(call, second);
  await expect.poll(() => history(call, uncertain), { timeout: 20_000 }).toMatchObject([{ state: "unknown" }]);
  const [lost] = await history(call, uncertain);
  await session.restart();
  // A new scheduled delivery proves the reopened Engine has resumed processing.
  smtp.configure("accept");
  const third = await save(call, accountId, ["third@example.invalid"]);
  const successful = await schedule(call, third);
  await expect.poll(() => history(call, successful), { timeout: 20_000 }).toMatchObject([{ state: "completed" }]);
  const [delivered] = await history(call, successful);
  expect(await status(delivered!.operationRef)).toMatchObject({ operationId: delivered!.operationRef, draftId: third.draftId, state: "accepted" });
  expect(await history(call, uncertain)).toMatchObject([{ occurrenceId: lost!.occurrenceId, operationRef: lost!.operationRef, state: "unknown" }]);
  expect(await status(lost!.operationRef)).toMatchObject({ draftId: second.draftId, state: "unknown", retryableRecipients: [] });
  await expect(call("mail.outbox.retry", { parentOperationId: lost!.operationRef, expectedRevision: second.revision, recipients: [receiver] })).rejects.toThrow(/INVALID_INPUT/);
  expect(smtp.messages.map(({ recipients }) => recipients)).toEqual([[receiver], [refused], [receiver], ["third@example.invalid"]]);
});

test("两账户各自同步", async ({ session: { call }, account }) => {
  test.setTimeout(60_000);
  const plans = async () => (await call<{ plans: (PlanRef & { target: { id: string } })[] }>("automations.plans.list", { actionId: "mail.sync.refresh", limit: 10 })).plans;
  expect(await plans()).toEqual([]);
  await enable(call);
  expect(await plans()).toEqual([]);
  const first = await account("first", ["INBOX", "Archive"]);
  const second = await account("second");
  await expect.poll(plans).toHaveLength(2);
  const entries = await plans();
  const a = entries.find(({ target }) => target.id === first.accountId)!;
  const b = entries.find(({ target }) => target.id === second.accountId)!;
  expect(a.planId).not.toBe(b.planId);
  const updated = await call<{ plan: PlanRef }>("automations.plans.update", { ...operation(a), patch: { "trigger.every": 1 } });
  const paused = await call<{ plan: PlanRef }>("automations.plans.pause", operation(updated.plan));
  async function refreshEmptyFolders(plan: PlanRef, accountId: string, count: number) {
    const result = await call<{ outcome: string; occurrence: Occurrence }>("automations.plans.runNow", operation(plan));
    expect(result.outcome).toBe("admitted");
    const { occurrenceId, operationRef } = result.occurrence;
    await expect
      .poll(() => call("automations.plans.readOccurrence", { occurrenceId }), { timeout: 15_000 })
      .toMatchObject({
        occurrence: { occurrenceId, operationRef, plan: { planId: plan.planId }, state: "no-change" },
        effects: [{ operationRef, state: "completed", domainRef: { kind: "mail-account", id: accountId }, safeSummary: `已刷新 ${count} 个目录，0 个有更新，0 个失败` }],
      });
  }
  const firstStart = first.examinedFolders.length;
  const secondStart = second.examinedFolders.length;
  await refreshEmptyFolders(paused.plan, first.accountId, 2);
  expect(first.examinedFolders.slice(firstStart).sort()).toEqual(["Archive", "INBOX"]);
  expect(second.examinedFolders.slice(secondStart)).toEqual([]);
  await refreshEmptyFolders(b, second.accountId, 1);
  expect(first.examinedFolders.slice(firstStart).sort()).toEqual(["Archive", "INBOX"]);
  expect(second.examinedFolders.slice(secondStart)).toEqual(["INBOX"]);
  await enable(call, false);
  await expect.poll(plans).toEqual(expect.arrayContaining([a, b].map(({ planId }) => expect.objectContaining({ planId, state: "blocked" }))));
  await enable(call);
  const settings = () => call("mail.sync.settings");
  await expect.poll(settings).toMatchObject({
    accounts: expect.arrayContaining([
      expect.objectContaining({ accountId: first.accountId, minutes: 1, plan: expect.objectContaining({ planId: a.planId, intent: "paused" }) }),
      expect.objectContaining({ accountId: second.accountId, minutes: 15, plan: expect.objectContaining({ planId: b.planId, intent: "enabled" }) }),
    ]),
  });
  const key = { accountId: first.accountId, expectedRevision: first.revision };
  const { impactKey } = await call<{ impactKey: string }>("mail.accounts.previewRemoval", key);
  await call("mail.accounts.remove", { ...key, impactKey });
  await expect.poll(settings).toMatchObject({ accounts: [{ accountId: second.accountId, plan: { planId: b.planId } }] });
  await expect.poll(() => call("automations.plans.read", { planId: a.planId })).toMatchObject({ state: "retired" });
});

test("从邮件草稿往返同一计划，修改发送窗口后保留原草稿版本", async ({ session, account, smtp }) => {
  const { call } = session;
  await enable(call);
  const { accountId } = await account("scheduled");
  const original = await save(call, accountId);
  const planId = await schedule(call, original, Date.now() + 86400000);
  const page = await session.page();
  await page.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name: "自动化", exact: true }).click();
  const directory = page.getByTestId("plan-directory");
  await directory.locator(`[data-plan-id="${planId}"]`).getByTestId("rule-row").click();
  const detail = directory.getByTestId("rule-detail");
  await detail.getByRole("button", { name: "打开来源邮件" }).click();
  const library = page.getByRole("dialog", { name: "草稿", exact: true });
  await expect(library.getByRole("heading", { name: "预约投递" })).toBeVisible();
  await library.getByText("定时发送", { exact: true }).click();
  await expect(library).toContainText(original.revision);
  const existing = library.locator(`[data-plan-id="${planId}"]`);
  await existing.getByLabel("有效发送窗口（分钟）").fill("7");
  await existing.getByRole("button", { name: "保存调整" }).click();
  await expect.poll(() => call("automations.plans.read", { planId })).toMatchObject({ policy: { fieldValues: { "params.sendWindowMinutes": { safeValue: 7 } } } });
  await existing.getByRole("button", { name: "在自动化中心管理计划" }).click();
  await expect(page).toHaveURL(new RegExp("automation-plan=" + planId));
  await expect(page.getByTestId("rule-detail").getByLabel("有效发送窗口（分钟）")).toHaveValue("7");
  expect(smtp.messages).toHaveLength(0);
});

test("MailPlan：邮件设置和自动化中心管理同一账户的周期同步计划", async ({ session, account }) => {
  const { call } = session;
  await enable(call);
  const { accountId } = await account("centre");
  const settings = async () => {
    const result = await call<{ accounts: { accountId: string; minutes: number; plan: PlanRef & { intent: string } }[] }>("mail.sync.settings");
    return result.accounts.find((row) => row.accountId === accountId);
  };
  await expect.poll(settings).toMatchObject({ accountId, minutes: 15, plan: { intent: "enabled" } });
  const { planId, revision } = (await settings())!.plan;
  const page = await session.page();
  await page.getByRole("button", { name: "自动化", exact: true }).first().click();
  const row = page.getByTestId("plan-directory").locator(`[data-plan-id="${planId}"]`);
  await expect(row).toContainText("每 15 分钟");
  await row.getByTestId("rule-row").click();
  const detail = page.getByTestId("rule-detail");
  await detail.getByLabel("刷新间隔（分钟）").fill("10");
  await detail.getByRole("button", { name: "保存调整" }).click();
  await expect(row).toContainText("每 10 分钟");
  await expect.poll(settings).toMatchObject({ minutes: 10, plan: { planId, intent: "enabled" } });
  expect((await settings())!.plan.revision).not.toBe(revision);
  await detail.getByRole("button", { name: "暂停", exact: true }).click();
  await page.getByRole("dialog", { name: "暂停", exact: true }).getByRole("button", { name: "确认暂停" }).click();
  await expect(detail).toContainText("已暂停");
  await expect.poll(settings).toMatchObject({ minutes: 10, plan: { planId, intent: "paused" } });
});
