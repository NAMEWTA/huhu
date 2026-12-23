import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import type { OwnedAutomationPlan } from "@huhu/contracts";
import type { Book } from "../src/shared/books.js";
import type { AccountsView, RecordsPage } from "../src/shared/entries.js";
import type { RecurringList, RecurringRow } from "../src/shared/recurring.js";
import { ledgerEngine } from "./fixture.js";

type Plan = OwnedAutomationPlan["detail"];
function planActions(engine: Awaited<ReturnType<typeof ledgerEngine>>, planId: string) {
  const read = () => engine.call<Plan>("automations.plans.read", { planId });
  const intent = async (operation: "resume" | "pause") => {
    const { revision } = await read();
    const result = await engine.call<{ outcome: string; plan: Plan }>(`automations.plans.${operation}`, {
      planId,
      expectedRevision: revision,
      intentId: randomUUID(),
    });
    expect(result.outcome).toBe("completed");
    return result.plan;
  };
  return { read, intent };
}

test("L7 catch-up preserves original business dates, skips disabled windows, and retries the original failed domain period", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-ledger-recurring-"));
  let now = Date.parse("2026-01-30T12:00:00Z");
  const clock = { now: () => now };
  let engine = await ledgerEngine(root, false, clock);
  try {
    const book = await engine.call<Book>("ledger.books.create", {
      name: "固定账本",
      defaultCurrency: "CNY",
      firstAccount: { name: "账户" },
    });
    const key = { bookId: book.id };
    const accounts = () => engine.call<AccountsView>("ledger.accounts.list", key);
    const revision = async () => ({ ...key, expectedRevision: (await accounts()).book.revision });
    const accountId = (await accounts()).accounts[0]!.id;
    const rule = {
      id: randomUUID(),
      title: "月末订阅",
      type: "expense",
      accountId,
      currency: "CNY",
      amountMinor: "123",
      startOn: "2026-01-31",
      frequency: "monthly",
      memo: null,
    };
    const create = { ...(await revision()), rule };
    const row = await engine.call<RecurringRow>("ledger.recurring.create", create);
    expect(row.plan).toMatchObject({ intent: "paused", managementKind: "user", target: { kind: "ledger-recurring" } });
    expect(await engine.call("ledger.recurring.create", create)).toEqual(row);
    const planId = row.rule.planId;
    const intent = (operation: "pause" | "resume") => planActions(engine, planId).intent(operation);
    const read = () => planActions(engine, planId).read();
    const periods = async () => (await engine.call<RecurringList>("ledger.recurring.list", key)).rows[0]!.periods;
    const records = () => engine.call<RecordsPage>("ledger.records.list", key);
    const overview = () => engine.call("ledger.overview.activity", key);
    expect(await overview()).toMatchObject({ recurring: { rules: 1, enabled: 0, nextAt: null } });
    const edit = {
      ...key,
      ruleId: rule.id,
      expectedPlanRevision: row.plan!.revision,
      intentId: randomUUID(),
      startOn: "2026-02-02",
      frequency: "weekly",
    };
    const denied = await engine.call("automations.plans.update", {
      planId,
      expectedRevision: row.plan!.revision,
      intentId: randomUUID(),
      patch: { "trigger.startOn": edit.startOn },
    });
    expect(denied).toMatchObject({ outcome: "not-accepted" });
    const changed = await engine.call<RecurringRow>("ledger.recurring.editCalendar", edit);
    expect(changed.rule).toMatchObject({ planId, frequency: "weekly", startOn: edit.startOn });
    expect(await engine.call("ledger.recurring.editCalendar", edit)).toEqual(changed);
    await expect(
      engine.call("ledger.recurring.editCalendar", { ...edit, intentId: randomUUID() }),
    ).rejects.toBeDefined();
    await engine.call("ledger.recurring.editCalendar", {
      ...edit,
      intentId: randomUUID(),
      expectedPlanRevision: changed.plan!.revision,
      startOn: rule.startOn,
      frequency: rule.frequency,
    });
    await intent("resume");
    expect((await read())?.nextAt).toBe("2026-01-30T16:00:00.000Z");
    expect(await overview()).toMatchObject({ recurring: { enabled: 1, nextAt: "2026-01-30T16:00:00.000Z" } });
    await engine.close();

    now = Date.parse("2026-03-01T01:00:00Z");
    engine = await ledgerEngine(root, false, clock);
    const overdue = {
      ...key,
      ruleId: rule.id,
      expectedPlanRevision: (await read()).revision,
      intentId: randomUUID(),
      frequency: "daily",
      startOn: "2026-03-02",
    };
    await expect(engine.call("ledger.recurring.editCalendar", overdue)).rejects.toBeDefined();
    expect((await read()).revision).toBe(overdue.expectedPlanRevision);
    await engine.runtime!.tick();
    await engine.runtime!.tick();
    await expect.poll(periods).toMatchObject([
      { date: "2026-02-28", state: "generated", attempts: 1 },
      { date: "2026-01-31", state: "generated", attempts: 1 },
    ]);
    expect((await records()).rows.map(({ businessDate }) => businessDate)).toEqual(["2026-02-28", "2026-01-31"]);
    const generated = await periods();
    for (const period of generated) {
      expect(
        await engine.call("automations.plans.readOccurrence", { occurrenceId: period.occurrenceId }),
      ).toMatchObject({
        effects: [{ domainRef: { kind: "ledger-record", id: period.recordId } }],
      });
    }
    await engine.runtime!.tick();
    expect(await periods()).toHaveLength(2);
    const daily = await engine.call<RecurringRow>("ledger.recurring.editCalendar", overdue);
    expect(daily).toMatchObject({
      rule: { frequency: "daily", startOn: "2026-03-02" },
      periods: generated,
      plan: { planId, nextAt: "2026-03-01T16:00:00.000Z" },
    });
    await engine.call("ledger.recurring.editCalendar", {
      ...overdue,
      intentId: randomUUID(),
      expectedPlanRevision: daily.plan!.revision,
      startOn: rule.startOn,
      frequency: rule.frequency,
    });
    await intent("pause");
    now = Date.parse("2026-04-15T00:00:00Z");
    await engine.runtime!.tick();
    expect(await periods()).toHaveLength(2);
    await intent("resume");
    expect((await read())?.nextAt).toBe("2026-04-29T16:00:00.000Z");

    await engine.call("ledger.accounts.setStatus", { ...(await revision()), accountId, status: "archived" });
    now = Date.parse("2026-05-01T00:00:00Z");
    await engine.runtime!.tick();
    await expect.poll(periods).toMatchObject([
      { date: "2026-04-30", state: "failed", recordId: null, attempts: 1 },
      { date: "2026-02-28", state: "generated" },
      { date: "2026-01-31", state: "generated" },
    ]);
    const failed = (await periods())[0]!;
    expect(await overview()).toMatchObject({ recurring: { failedPeriods: 1 } });
    await engine.call("ledger.accounts.setStatus", { ...(await revision()), accountId, status: "active" });
    const retry = { ...(await revision()), ruleId: rule.id, periodId: failed.periodId };
    const recovered = await engine.call("ledger.recurring.retry", retry);
    expect(recovered).toMatchObject({
      periodId: failed.periodId,
      occurrenceId: failed.occurrenceId,
      date: "2026-04-30",
      state: "generated",
      attempts: 2,
    });
    expect(await engine.call("ledger.recurring.retry", retry)).toEqual(recovered);

    const last = (await records()).rows[0]!;
    const remove = {
      ...(await revision()),
      selection: [{ recordId: last.record.id, recordRevision: last.record.revision }],
      action: { kind: "delete" },
    };
    const preview = await engine.call<{ previewId: string }>("ledger.records.previewBatch", remove);
    await engine.call("ledger.records.confirmBatch", { ...remove, previewId: preview.previewId });
    await engine.runtime!.tick();
    expect(await periods()).toHaveLength(3);
    expect((await records()).rows.map(({ businessDate }) => businessDate)).toEqual(["2026-02-28", "2026-01-31"]);

    await engine.plugins.disable("ledger");
    now = Date.parse("2026-06-01T00:00:00Z");
    await engine.runtime!.tick();
    expect((await read())?.availability).toMatchObject({ state: "blocked", reason: "plugin-disabled" });
    await engine.plugins.enable("ledger");
    expect(await periods()).toHaveLength(3);
  } finally {
    await engine.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("固定收支切区后只重建未来期次，已入账发生保留原时间与身份", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-ledger-calendar-zone-"));
  let now = Date.parse("2026-11-30T12:00:00Z");
  let zone = "UTC";
  const engine = await ledgerEngine(root, false, { now: () => now }, { zone: () => zone });
  try {
    const book = await engine.call<Book>("ledger.books.create", {
      name: "切区固定收支",
      defaultCurrency: "CNY",
      firstAccount: { name: "账户" },
    });
    const ref = { bookId: book.id };
    const { accounts } = await engine.call<AccountsView>("ledger.accounts.list", ref);
    const rule = {
      id: randomUUID(),
      title: "每日支出",
      type: "expense",
      accountId: accounts[0]!.id,
      currency: "CNY",
      amountMinor: "123",
      startOn: "2026-12-01",
      frequency: "daily",
      memo: null,
    };
    const { plan } = await engine.call<RecurringRow>("ledger.recurring.create", {
      ...ref,
      expectedRevision: book.revision,
      rule,
    });
    const runtime = engine.runtime!;
    const { read, intent } = planActions(engine, plan!.planId);
    const enabled = await intent("resume");
    const periods = async () => (await engine.call<RecurringList>("ledger.recurring.list", ref)).rows[0]!.periods;
    now = Date.parse("2026-12-01T00:00:00Z");
    await runtime.tick();
    await expect.poll(periods).toHaveLength(1);
    await expect.poll(async () => (await read()).lastOccurrence?.state).toBe("completed");
    const [accepted] = await periods();
    await runtime.tick();
    now = Date.parse("2026-12-01T16:30:00Z");
    zone = "Asia/Taipei";
    await runtime.tick();
    expect(await read()).toMatchObject({ revision: enabled.revision, nextAt: "2026-12-02T16:00:00.000Z" });
    now = Date.parse("2026-12-02T00:00:01Z");
    await runtime.tick();
    expect(await periods()).toEqual([accepted]);
    now = Date.parse("2026-12-02T16:00:00Z");
    await runtime.tick();
    await expect
      .poll(periods)
      .toMatchObject([{ date: "2026-12-03", state: "generated", scheduledAt: "2026-12-02T16:00:00.000Z" }, accepted]);
  } finally {
    await engine.close();
    rmSync(root, { recursive: true, force: true });
  }
});
