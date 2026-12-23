import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import {
  PlanDetailSchema,
  PlanListPageSchema,
  PlanMutationResultSchema,
  publicHostOrigin,
  TASK_AUTOMATION_ACTIONS,
  type AccessKeyCreateResult,
} from "../../../packages/contracts/src/index.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { startLocalHost } from "../helpers/public-workbench.js";
import {
  test,
  enable,
  history,
  operation,
  save,
  schedule,
  receiver,
  refused,
  type Draft,
} from "../helpers/mail-chain.js";
test.use({ trace: "off", video: "off", screenshot: "off" });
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
      fetch(origin + "/api/v1/call", {
        method: "POST",
        headers,
        body: JSON.stringify({ requestId, capability, input }),
        signal: AbortSignal.timeout(10_000),
      }),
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
  test("Mail 停用跨过指定草稿排期，公开双入口立即拒权，恢复改期只投递一次", async ({
    session,
    account,
    smtp,
  }, info) => {
    test.setTimeout(120_000);
    const { call } = session;
    const page = await session.page();
    for (const id of ["mail", "homecli", "mcp"])
      expect(await call("plugins.setEnabled", { id, enabled: true })).toMatchObject({ id, runtimeState: "active" });
    const { accountId } = await account("journey");
    const previous = await save(call, accountId, [refused]);
    const saved = await save(call, accountId, [receiver], previous);
    expect(saved.revision).not.toBe(previous.revision);
    const draft = { draftId: saved.draftId, revision: saved.revision };
    const task = await call<{ id: string }>("tasks.create", { title: "邮件停用时仍须提醒", type: "human" });
    const read = async (planId: string) => PlanDetailSchema.parse(await call("automations.plans.read", { planId }));
    const unique = async (actionId: string) => {
      const { plans, nextCursor } = PlanListPageSchema.parse(
        await call("automations.plans.list", { actionId, limit: 10 }),
      );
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
    expect(await read(scan.planId)).toMatchObject({
      managementKind: "builtin",
      policy: { fieldValues: { "trigger.every": { safeValue: 15, source: "default" } } },
    });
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
    const fixed = expect.arrayContaining([
      expect.objectContaining({ path: "params.draftId", safeValue: draft.draftId }),
      expect.objectContaining({ path: "params.confirmedRevision", safeValue: draft.revision }),
    ]);
    const initial = await read(planId);
    expect(initial).toMatchObject({
      actionId: "mail.draft.send",
      managementKind: "user",
      target,
      nextAt: at,
      state: "scheduled",
      policy: { fixedFields: fixed },
    });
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
    expect(await call("gateway.get")).toMatchObject({
      mcp: { enabled: true },
      toolAccess: { choices: { "mail.drafts.get": true } },
    });
    const blocked = {
      ...original,
      target,
      intent: "enabled",
      state: "blocked",
      availability: { state: "blocked", reason: "plugin-disabled" },
      nextAt: null,
      policy: { fixedFields: fixed },
    };
    expect(await read(planId)).toMatchObject(blocked);
    await page
      .getByRole("navigation", { name: "功能图标栏" })
      .getByRole("button", { name: "自动化", exact: true })
      .click();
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
    await expect
      .poll(reminders, { timeout: 30_000 })
      .toMatchObject([{ plan: reminder, timing: { trigger: "scheduled", scheduledFor: at }, state: "completed" }]);
    const [notice] = await reminders();
    const notifications = async () =>
      (
        await call<{ occurrence?: { planId: string; occurrenceId: string } }[]>("notifications.list", {
          module: "tasks",
        })
      ).filter((item) => item.occurrence?.planId === reminder.planId);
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
    await expect
      .poll(() => read(planId))
      .toMatchObject({
        ...original,
        target,
        state: "finished",
        availability: { state: "ready" },
        nextAt: null,
        policy: { fixedFields: fixed },
      });
    await expect(detail).toContainText("已结束");
    const resumed = {
      plans: await inventory(),
      history: await history(call, planId),
      outbox: await call("mail.outbox.list"),
      smtp: { ...smtp.counts },
    };
    expect(resumed).toEqual({ plans, history: [], outbox: { operations: [] }, smtp: baseline });
    expect(await read(scan.planId)).toMatchObject({
      ...changed,
      policy: { fieldValues: { "trigger.every": { safeValue: 30, source: "override" } } },
    });

    // Only an explicit new time may send the confirmed revision. Replaying that edit
    // must point back to the same revision, even inside the original send window.
    const nextAt = new Date(Date.now() + 6_000).toISOString();
    const edit = { ...operation(original), patch: { "trigger.at": nextAt } };
    const next = await write("update", edit);
    expect(next.planId).toBe(planId);
    expect(next.revision).not.toBe(original.revision);
    expect(await write("update", edit)).toEqual(next);
    expect(await read(planId)).toMatchObject({
      ...next,
      target,
      nextAt,
      state: "scheduled",
      policy: { fixedFields: fixed },
    });
    expect(smtp.counts.data).toBe(0);
    const sent = () => history(call, planId);
    await expect
      .poll(sent, { timeout: 25_000 })
      .toMatchObject([{ plan: next, state: "completed", timing: { trigger: "scheduled", scheduledFor: nextAt } }]);
    const [delivery] = await sent();
    const { occurrenceId, operationRef } = delivery!;
    const verify = async () => {
      const current = await inventory();
      expect(current).toEqual({ ...plans, send: next });
      expect(await read(scan.planId)).toMatchObject({
        ...changed,
        policy: { fieldValues: { "trigger.every": { safeValue: 30, source: "override" } } },
      });
      expect(await reminders()).toEqual([notice]);
      const notices = await notifications();
      expect(notices).toMatchObject([{ occurrence: { occurrenceId: notice!.occurrenceId } }]);
      const deliveries = await sent();
      expect(deliveries).toEqual([delivery]);
      expect(await call("automations.plans.readOccurrence", { occurrenceId })).toMatchObject({
        effects: [{ operationRef, state: "completed", domainRef: { kind: "mail-outbox", id: operationRef } }],
      });
      const { operations } = await call<{
        operations: { operationId: string; messageId: string; claimedAt: string }[];
      }>("mail.outbox.list");
      expect(operations).toMatchObject([{ ...draft, operationId: operationRef, state: "accepted" }]);
      expect(smtp.counts.data).toBe(1);
      expect(smtp.messages.map(({ sender, recipients }) => ({ sender, recipients }))).toEqual([
        { sender: "journey@example.invalid", recipients: [receiver] },
      ]);
      const { messageId, claimedAt } = operations[0]!;
      expect(Date.parse(claimedAt)).toBeGreaterThanOrEqual(Date.parse(nextAt));
      expect(smtp.messages[0]!.wire).toContain(`Message-ID: ${messageId}`);
      return {
        current,
        notifications: notices.length,
        occurrences: deliveries.length,
        outbox: operations.map(({ operationId }) => operationId),
        messageId,
        claimedAt,
        smtp: { ...smtp.counts },
      };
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
