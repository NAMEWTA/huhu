import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { LINUX_SAMPLE, PLATFORM_COMMAND } from "../../../plugins/ssh/src/engine/monitor-sample.js";
import type { MonitorPanel, MonitorPanelRun } from "../../../plugins/ssh/src/shared/monitoring.js";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { OwnedAutomationPlan } from "@huhu/contracts";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

type Plan = OwnedAutomationPlan["detail"];
const operation = ({ planId, revision }: Plan) => ({ planId, expectedRevision: revision, intentId: randomUUID() });

test("同步与知识运行 · Git 同步设置和中心共用两个内置计划", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ versioning: true, automations: true }));
  const remote = mkdtempSync(path.join(tmpdir(), "huhu-sync-remote-"));
  try {
    await engineReady(page);
    const settings = () =>
      call<{ periodics: { pull: Plan; sync: Plan }; mode: string; pullIntervalSec: number; revision: string }>(
        page,
        "sync.get",
        {},
      );
    const before = await settings();
    expect(before.periodics.pull).toMatchObject({
      managementKind: "builtin",
      intent: "paused",
      availability: { reason: "target-unavailable" },
    });
    execFileSync("git", ["init", "--bare", "--initial-branch=main", remote]);
    await call(page, "git.init", {});
    await call(page, "sync.update", { remote, expectedRevision: before.revision, mode: "follow", pullIntervalSec: 37 });
    const configured = await settings();
    const detail = await call<Plan>(page, "automations.plans.read", { planId: before.periodics.pull.planId });
    expect(detail).toMatchObject({
      revision: configured.periodics.pull.revision,
      intent: "enabled",
      policy: { fieldValues: { "trigger.every": { safeValue: 37 } } },
    });
    await call(page, "automations.plans.pause", operation(detail));
    expect(await settings()).toMatchObject({
      mode: "off",
      pullIntervalSec: 37,
      periodics: { sync: { planId: before.periodics.sync.planId } },
    });
  } finally {
    await close();
    rmSync(remote, { recursive: true, force: true });
  }
});

test("同步与知识运行 · 索引阶段手动运行保留发生，Wiki 保持模型阻塞", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ notes: true, automations: true }));
  try {
    await engineReady(page);
    const plans = async (actionId: string) =>
      (await call<{ plans: Plan[] }>(page, "automations.plans.list", { actionId, limit: 100 })).plans;
    const phases = await plans("notes.knowledge.run");
    expect(phases.map(({ target }) => target.id).sort()).toEqual(["consolidate", "extract", "index"]);
    expect(await plans("notes.wiki.compile")).toMatchObject([
      { managementKind: "builtin", intent: "paused", availability: { reason: "credentials-unavailable" } },
    ]);
    const index = phases.find(({ target }) => target.id === "index")!;
    const run = await call<{ occurrence: { occurrenceId: string } }>(
      page,
      "automations.plans.runNow",
      operation(index),
    );
    await expect
      .poll(() => call(page, "automations.plans.readOccurrence", { occurrenceId: run.occurrence.occurrenceId }))
      .toMatchObject({
        effects: [{ domainRef: { kind: "knowledge-run", id: run.occurrence.occurrenceId } }],
      });
    expect(await call(page, "knowledge.jobs.read", { jobId: run.occurrence.occurrenceId })).toMatchObject({
      occurrenceId: run.occurrence.occurrenceId,
    });
  } finally {
    await close();
  }
});

test("固定收支与 SSH 唤醒 · 账本条目拥有独立日历计划", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true, automations: true }));
  try {
    await engineReady(page);
    const book = await call<{ id: string; revision: string }>(page, "ledger.books.create", {
      name: "日历联验",
      defaultCurrency: "CNY",
      firstAccount: { name: "账户" },
    });
    const { accounts } = await call<{ accounts: { id: string }[] }>(page, "ledger.accounts.list", { bookId: book.id });
    const rule = {
      id: randomUUID(),
      title: "月末租金",
      type: "expense",
      accountId: accounts[0]!.id,
      currency: "CNY",
      amountMinor: "1200",
      startOn: "2030-01-31",
      frequency: "monthly",
      memo: null,
    };
    const { plan } = await call<{ plan: Plan }>(page, "ledger.recurring.create", {
      bookId: book.id,
      expectedRevision: book.revision,
      rule,
    });
    expect(plan).toMatchObject({
      managementKind: "user",
      actionId: "ledger.recurring.generate",
      intent: "paused",
      target: { id: JSON.stringify([book.id, rule.id]) },
    });
    const edit = {
      bookId: book.id,
      ruleId: rule.id,
      expectedPlanRevision: plan.revision,
      frequency: "weekly",
      startOn: "2030-02-04",
      intentId: randomUUID(),
    };
    const changed = await call<{ plan: Plan }>(page, "ledger.recurring.editCalendar", edit);
    expect(changed.plan.planId).toBe(plan.planId);
    const enabled = await call<{ plan: Plan }>(page, "automations.plans.resume", operation(changed.plan));
    expect(await call(page, "ledger.recurring.list", { bookId: book.id })).toMatchObject({
      rows: [{ plan: { planId: plan.planId, revision: enabled.plan.revision, intent: "enabled" }, periods: [] }],
    });
    await call(page, "automations.plans.pause", operation(enabled.plan));
    expect(await call(page, "ledger.overview.activity", { bookId: book.id })).toMatchObject({
      recurring: { enabled: 0, nextAt: null },
    });
  } finally {
    await close();
  }
});

test("固定收支与 SSH 唤醒 · 同一面板复用连接并记录统一采样发生", async () => {
  const server = await startFakeSsh({
    onExec(command) {
      if (command === PLATFORM_COMMAND) return { stdout: "Linux" };
      if (command === LINUX_SAMPLE)
        return { stdout: "cpu 25 100\nmemory 8192 4096\nuptime 3600\nnet 80 50\ndisk 40960 20480\n" };
    },
  });
  const { page, close } = await openApp({}, withPluginChoices({ ssh: true, automations: true }));
  try {
    await engineReady(page);
    const { hostId } = await call<{ hostId: string }>(page, "ssh.hosts.configure", {
      name: "采样目标",
      host: "127.0.0.1",
      port: server.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: "pw" }],
    });
    const panel = await call<MonitorPanel>(page, "ssh.monitor.panels.save", {
      name: "面板采样",
      note: "",
      hostIds: [hostId],
      interval: 2,
      retention: 15,
    });
    const ref = { id: panel.id, expectedRevision: panel.revision };
    const read = () => call<MonitorPanelRun>(page, "ssh.monitor.panels.run", { id: panel.id });
    await call(page, "ssh.monitor.panels.change", { ...ref, action: "start" });
    await expect.poll(async () => (await read()).hosts[0]?.state).toBe("trust");
    const { attemptId, promptId, hop } = (await read()).hosts[0]!.prompt!;
    await call(page, "ssh.hostKey.decide", { attemptId, promptId, hop, accept: true, remember: true });
    await expect.poll(async () => (await read()).hosts[0]?.state, { timeout: 15_000 }).toBe("running");
    const plan = (await read()).plan!;
    const history = () =>
      call<{ occurrences: { occurrenceId: string; state: string }[] }>(page, "automations.plans.history", {
        planId: plan.planId,
        limit: 100,
      });
    await expect.poll(async () => (await history()).occurrences.some(({ state }) => state === "completed")).toBe(true);
    const completed = (await history()).occurrences.find(({ state }) => state === "completed")!;
    expect(
      await call(page, "automations.plans.readOccurrence", { occurrenceId: completed.occurrenceId }),
    ).toMatchObject({ effects: [{ domainRef: { kind: "ssh-monitor-panel", id: panel.id } }] });
    await call(page, "automations.plans.pause", {
      planId: plan.planId,
      expectedRevision: plan.revision,
      intentId: randomUUID(),
    });
    await expect.poll(async () => (await read()).state).toBe("paused");
    expect(server.conns).toHaveLength(1);
  } finally {
    await close();
    await server.close();
  }
});
