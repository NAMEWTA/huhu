import { expect } from "@playwright/test";
import type { Occurrence, PlanRef } from "../../../packages/contracts/src/index.js";
import {
  test,
  enable,
  history,
  operation,
  save,
  schedule,
  receiver,
  refused,
  password,
} from "../helpers/mail-chain.js";
test("草稿变更与过窗均未发送", async ({ session, account, smtp }) => {
  test.setTimeout(150_000);
  const { call } = session;
  await enable(call);
  const { accountId } = await account("sender");
  const original = await save(call, accountId);
  const stale = await schedule(call, original, Date.now() + 5_000);
  await save(call, accountId, [refused], original);
  await expect
    .poll(() => history(call, stale), { timeout: 15_000 })
    .toMatchObject([{ state: "skipped", reason: "draft-revision-changed" }]);

  const valid = await save(call, accountId);
  const due = Date.now() + 8_000;
  const expired = await schedule(call, valid, due);
  await session.restart(due + 61_000);
  await expect
    .poll(() => history(call, expired), { timeout: 15_000 })
    .toMatchObject([{ state: "missed", reason: "outside-schedule-window" }]);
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
    await expect
      .poll(() => status(submitted.operationRef))
      .toMatchObject({ operationId: submitted.operationRef, draftId: first.draftId, state: "sending" });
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
  for (const privateValue of [receiver, refused, password, "private fixture body"])
    expect(projection).not.toContain(privateValue);
  smtp.configure("accept");
  const retry = await call<{ operationId: string }>("mail.outbox.retry", {
    parentOperationId: id,
    expectedRevision: first.revision,
    recipients: [refused],
  });
  await expect
    .poll(() => status(retry.operationId))
    .toMatchObject({ state: "accepted", retry: { originalOperationId: id } });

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
  expect(await status(delivered!.operationRef)).toMatchObject({
    operationId: delivered!.operationRef,
    draftId: third.draftId,
    state: "accepted",
  });
  expect(await history(call, uncertain)).toMatchObject([
    { occurrenceId: lost!.occurrenceId, operationRef: lost!.operationRef, state: "unknown" },
  ]);
  expect(await status(lost!.operationRef)).toMatchObject({
    draftId: second.draftId,
    state: "unknown",
    retryableRecipients: [],
  });
  await expect(
    call("mail.outbox.retry", {
      parentOperationId: lost!.operationRef,
      expectedRevision: second.revision,
      recipients: [receiver],
    }),
  ).rejects.toThrow(/INVALID_INPUT/);
  expect(smtp.messages.map(({ recipients }) => recipients)).toEqual([
    [receiver],
    [refused],
    [receiver],
    ["third@example.invalid"],
  ]);
});

test("两账户各自同步", async ({ session: { call }, account }) => {
  test.setTimeout(60_000);
  const plans = async () =>
    (
      await call<{ plans: (PlanRef & { target: { id: string } })[] }>("automations.plans.list", {
        actionId: "mail.sync.refresh",
        limit: 10,
      })
    ).plans;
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
  const updated = await call<{ plan: PlanRef }>("automations.plans.update", {
    ...operation(a),
    patch: { "trigger.every": 1 },
  });
  const paused = await call<{ plan: PlanRef }>("automations.plans.pause", operation(updated.plan));
  async function refreshEmptyFolders(plan: PlanRef, accountId: string, count: number) {
    const result = await call<{ outcome: string; occurrence: Occurrence }>("automations.plans.runNow", operation(plan));
    expect(result.outcome).toBe("admitted");
    const { occurrenceId, operationRef } = result.occurrence;
    await expect
      .poll(() => call("automations.plans.readOccurrence", { occurrenceId }), { timeout: 15_000 })
      .toMatchObject({
        occurrence: { occurrenceId, operationRef, plan: { planId: plan.planId }, state: "no-change" },
        effects: [
          {
            operationRef,
            state: "completed",
            domainRef: { kind: "mail-account", id: accountId },
            safeSummary: `已刷新 ${count} 个目录，0 个有更新，0 个失败`,
          },
        ],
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
  await expect
    .poll(plans)
    .toEqual(expect.arrayContaining([a, b].map(({ planId }) => expect.objectContaining({ planId, state: "blocked" }))));
  await enable(call);
  const settings = () => call("mail.sync.settings");
  await expect.poll(settings).toMatchObject({
    accounts: expect.arrayContaining([
      expect.objectContaining({
        accountId: first.accountId,
        minutes: 1,
        plan: expect.objectContaining({ planId: a.planId, intent: "paused" }),
      }),
      expect.objectContaining({
        accountId: second.accountId,
        minutes: 15,
        plan: expect.objectContaining({ planId: b.planId, intent: "enabled" }),
      }),
    ]),
  });
  const key = { accountId: first.accountId, expectedRevision: first.revision };
  const { impactKey } = await call<{ impactKey: string }>("mail.accounts.previewRemoval", key);
  await call("mail.accounts.remove", { ...key, impactKey });
  await expect
    .poll(settings)
    .toMatchObject({ accounts: [{ accountId: second.accountId, plan: { planId: b.planId } }] });
  await expect.poll(() => call("automations.plans.read", { planId: a.planId })).toMatchObject({ state: "retired" });
});

test("从邮件草稿往返同一计划，修改发送窗口后保留原草稿版本", async ({ session, account, smtp }) => {
  const { call } = session;
  await enable(call);
  const { accountId } = await account("scheduled");
  const original = await save(call, accountId);
  const planId = await schedule(call, original, Date.now() + 86400000);
  const page = await session.page();
  await page
    .getByRole("navigation", { name: "功能图标栏" })
    .getByRole("button", { name: "自动化", exact: true })
    .click();
  const directory = page.getByTestId("plan-directory");
  await directory.locator(`[data-plan-id="${planId}"]`).getByTestId("rule-row").click();
  const detail = directory.getByTestId("rule-detail");
  await detail.getByRole("button", { name: "打开来源邮件" }).click();
  const library = page.getByRole("dialog", { name: "草稿", exact: true });
  await expect(library.getByRole("heading", { name: "预约投递" })).toBeVisible();
  await library.getByText("定时发送", { exact: true }).click();
  await expect(library).toContainText("已保存草稿 · 发件账户");
  await expect(library).not.toContainText(original.revision);
  const existing = library.locator(`[data-plan-id="${planId}"]`);
  await existing.getByLabel("有效发送窗口（分钟）").fill("7");
  await existing.getByRole("button", { name: "保存调整" }).click();
  await expect
    .poll(() => call("automations.plans.read", { planId }))
    .toMatchObject({ policy: { fieldValues: { "params.sendWindowMinutes": { safeValue: 7 } } } });
  await existing.getByRole("button", { name: "在自动化中心管理计划" }).click();
  await expect(page).toHaveURL(new RegExp("automation-plan=" + planId));
  await expect(page.getByTestId("rule-detail").getByLabel("有效发送窗口（分钟）")).toHaveValue("7");
  expect(await call("mail.drafts.get", { draftId: original.draftId })).toMatchObject({
    draft: { revision: original.revision },
  });
  expect(smtp.messages).toHaveLength(0);
});

test("MailPlan：邮件设置和自动化中心管理同一账户的周期同步计划", async ({ session, account }) => {
  const { call } = session;
  await enable(call);
  const { accountId } = await account("centre");
  const settings = async () => {
    const result = await call<{
      accounts: { accountId: string; minutes: number; plan: PlanRef & { intent: string } }[];
    }>("mail.sync.settings");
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
