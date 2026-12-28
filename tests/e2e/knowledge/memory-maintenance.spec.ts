import { cpSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  OccurrenceDetailSchema,
  PlanDetailSchema,
  PlanMutationResultSchema,
  type PlanRef,
} from "../../../packages/contracts/src/index.js";
import type {
  KnowledgeCapabilityInput,
  KnowledgeCapabilityOutput,
} from "../../../packages/contracts/src/knowledge-capabilities.js";
import {
  extractionGroups,
  archiveModel,
  archiveScope,
  archiveSources,
  archiveView,
  day,
} from "../../../plugins/notes/test/fixtures/archive-schedule.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";

type Job = KnowledgeCapabilityOutput<"knowledge.jobs.read">;
const jobs = async (page: Page) =>
  (await call<KnowledgeCapabilityOutput<"knowledge.jobs.list">>(page, "knowledge.jobs.list", { stage: "consolidate" }))
    .jobs;

async function planFor(page: Page) {
  const { plan } = await call<KnowledgeCapabilityOutput<"knowledge.jobs.plan">>(page, "knowledge.jobs.plan", {
    stage: "consolidate",
  });
  if (!plan) throw new Error("缺少内置整理计划");
  const detail = PlanDetailSchema.parse(await call(page, "automations.plans.read", { planId: plan.planId }));
  expect(detail).toMatchObject({ revision: plan.revision, nextAt: plan.nextAt });
  return detail;
}

async function verifyJob(
  page: Page,
  plan: PlanRef,
  job: Job,
  trigger: "manual" | "scheduled",
  state: "completed" | "failed" | "no-change",
) {
  const occurrenceId = job.jobId;
  expect(job).toMatchObject({ occurrenceId, planId: plan.planId, planRevision: plan.revision, trigger });
  expect(await call(page, "knowledge.jobs.read", { jobId: occurrenceId, planId: plan.planId })).toEqual(job);
  const detail = OccurrenceDetailSchema.parse(await call(page, "automations.plans.readOccurrence", { occurrenceId }));
  expect(detail).toMatchObject({
    occurrence: { occurrenceId, timing: { trigger }, plan: { planId: plan.planId, revision: plan.revision }, state },
    effects: [
      { state: state === "failed" ? "failed" : "completed", domainRef: { kind: "knowledge-run", id: occurrenceId } },
    ],
  });
}

async function memoryTab(page: Page) {
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  const notes = page.getByTestId("notes-module");
  await notes.getByRole("tablist", { name: "知识库视图" }).getByRole("tab", { name: /^记忆/ }).click();
  return notes;
}

const receiptFor = (page: Page, plan: PlanRef, job: Job) =>
  page
    .getByTestId("rule-detail")
    .locator(`[data-testid="knowledge-receipt"][data-job-plan="${plan.planId}"][data-job-id="${job.jobId}"]`);

test("M7b 桌面显示整理来源和运行结果并保留人工锁定核心项，W08 暂停时从两个入口立即整理", async () => {
  test.setTimeout(90_000);
  const statement = "星港客户端采用 Qt6。";
  const model = await archiveModel();
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    desktop = await openApp({}, (vault) => writeFileSync(path.join(vault, "决定.md"), statement));
    const { page } = desktop;
    await engineReady(page);
    await call(
      page,
      "knowledge.sources.configure",
      {
        registration: { kind: "vault", path: "决定.md" },
        expectedRevision: "r0",
        permissions: { recall: true, evidence: true, extract: true, model: true },
      },
      "m7b-source",
    );
    const raw = await call<KnowledgeCapabilityOutput<"knowledge.search">>(page, "knowledge.search", {
      view: "raw",
      query: "Qt6",
    });
    const saved = await call<KnowledgeCapabilityOutput<"memory.remember">>(
      page,
      "memory.remember",
      {
        statement,
        type: "decision",
        scope: {},
        sourceRefs: [raw.hits[0]!.ref],
        core: true,
        locked: true,
      } satisfies KnowledgeCapabilityInput<"memory.remember">,
      "m7b-locked",
    );
    await call(page, "knowledge.model.configure", {
      enabled: true,
      expectedRevision: null,
      endpoint: model.endpoint,
      model: "maintenance-fixture",
      maintenanceDailyTokens: 4000,
      maintenanceBatchSize: 6,
    });

    const plan = await planFor(page);
    expect(plan.intent).toBe("paused");
    const notes = await memoryTab(page);
    await notes.getByRole("button", { name: "立即整理", exact: true }).click();
    const historyTrigger = notes.getByRole("button", { name: "整理记录", exact: true });
    await expect(historyTrigger).toBeVisible();
    await historyTrigger.click();
    const history = page.getByRole("dialog", { name: "整理记录", exact: true });
    await expect(history.getByText("整理已完成", { exact: true })).toBeVisible({ timeout: 25_000 });
    const first = (await jobs(page))[0]!;
    await expect(history).toContainText("手动运行");
    await expect(history).not.toContainText(first.jobId);
    await expect(history).not.toContainText(/tokens|技术详情/);
    await expect(history.getByText("人工锁定或编辑的记忆已保留")).toBeVisible();
    expect(await call(page, "knowledge.read", { ref: saved.ref })).toMatchObject({
      content: statement,
      ref: saved.ref,
    });
    expect(await call(page, "knowledge.context.get", {})).toMatchObject({ items: [{ ref: saved.ref }] });
    await page.keyboard.press("Escape");
    await expect(history).toBeHidden();
    expect(first).toMatchObject({ state: "committed", maintenance: { usage: { calls: 1, chargedTokens: 40 } } });
    await verifyJob(page, plan, first, "manual", "completed");
    const published = archiveView(desktop.vault, {});
    expect(first.completedAt).toEqual(expect.any(String));
    expect(published.clock?.completed).toBe(first.completedAt);
    expect(first.lastSuccessfulAt).toBe(first.completedAt);
    expect(Object.keys(published.pages)).toEqual(
      expect.arrayContaining([expect.stringMatching(/\/_index\.md$/), expect.stringMatching(/\/MEMORY\.md$/)]),
    );
    await notes.getByRole("button", { name: "整理：计划已暂停", exact: true }).click();
    const inspector = page.getByTestId("rule-detail");
    await expect(inspector.getByRole("heading", { name: "知识整理", exact: true })).toBeVisible();
    await expect(inspector).toContainText("每 1 小时");
    const conditions = inspector.getByRole("button", { name: "固定条件", exact: true });
    await expect(conditions).toHaveAttribute("aria-expanded", "false");
    await conditions.press("Enter");
    await expect(inspector.getByText("来源模块", { exact: true })).toBeVisible();
    await conditions.press("Enter");
    await expect(inspector.getByText(/整理计划已暂停。自动检查需同时满足 24 小时和 5 条独立会话/)).toBeVisible();
    const firstReceipt = receiptFor(page, plan, first);
    await expect(firstReceipt.getByRole("status")).toHaveText("整理已提交");
    await expect(firstReceipt.getByText(/本次成功时间/).locator("time")).toHaveAttribute(
      "datetime",
      first.completedAt!,
    );
    await expect(firstReceipt).toContainText("操作记录 " + first.maintenance!.changes.length + " 条");
    await expect(firstReceipt).toContainText("模型调用 1 次");
    await inspector.getByRole("button", { name: "立即运行", exact: true }).click();
    const confirm = page.getByRole("dialog", { name: "立即运行", exact: true });
    await expect(confirm).not.toContainText(plan.planId);
    await expect(confirm).toContainText("本次手动整理不改变启用设置或下次检查时间。");
    await confirm.getByRole("button", { name: "确认立即运行" }).click();
    const repeat = async () => (await jobs(page)).find((job) => job.jobId !== first.jobId);
    await expect
      .poll(repeat, { timeout: 20_000 })
      .toMatchObject({ state: "no-op", maintenance: { usage: { calls: 0, chargedTokens: 0 } } });
    const second = (await repeat())!;
    await verifyJob(page, plan, second, "manual", "no-change");
    expect(second).toMatchObject({ completedAt: null, lastSuccessfulAt: first.completedAt });
    const receipt = receiptFor(page, plan, second);
    await expect(receipt.getByRole("status")).toHaveText(/^无变化/);
    await expect(receipt).toContainText("模型调用 0 次");
    await receipt.getByRole("button", { name: "重读整理回执" }).click();
    await expect(receipt.getByRole("status")).toHaveText(/^无变化/);
    expect(await planFor(page)).toMatchObject({ intent: "paused", revision: plan.revision, nextAt: plan.nextAt });
    expect(await jobs(page)).toHaveLength(2);
    expect(model.batches).toHaveLength(1);
    expect(model.extractions).toEqual([]);
    expect(archiveView(desktop.vault, {})).toEqual(published);
    expect(await call(page, "knowledge.read", { ref: saved.ref })).toMatchObject({
      content: statement,
      ref: saved.ref,
    });
  } finally {
    try {
      await desktop?.close();
    } finally {
      await model.close();
    }
  }
});

async function prepareSessions(page: Page, ids: string[], endpoint: string, budget: boolean) {
  await engineReady(page);
  await call(page, "knowledge.model.configure", {
    enabled: true,
    expectedRevision: null,
    endpoint,
    model: "archive-fixture",
    maintenanceDailyTokens: budget ? 10_000 : 48_000,
    maintenanceBatchSize: 6,
  });
  for (const sourceIds of extractionGroups(ids)) {
    const run = await call<KnowledgeCapabilityOutput<"knowledge.jobs.run">>(
      page,
      "knowledge.jobs.run",
      { stage: "extract", sourceIds },
      crypto.randomUUID(),
    );
    if (run.state === "blocked") throw new Error(run.reason);
    await expect
      .poll(() => call(page, "knowledge.jobs.read", { jobId: run.runId }), { timeout: 30_000 })
      .toMatchObject({ state: "committed" });
  }
  const { hits } = await call<KnowledgeCapabilityOutput<"knowledge.search">>(page, "knowledge.search", {
    view: "memory",
    query: "*",
    scope: archiveScope,
    reviewOnly: true,
  });
  const candidate = hits.find((hit) => hit.trust.status === "candidate")!;
  await call(
    page,
    "memory.review",
    { ref: candidate.ref, expectedRevision: candidate.revision, action: "accept" },
    crypto.randomUUID(),
  );
  const plan = await planFor(page);
  expect(plan.intent).toBe("paused");
  expect(await jobs(page)).toEqual([]);
  return plan;
}

test("W08 自动归档达到双门槛后只发布一次，下一时槽等待且中心显示同一发生", async () => {
  test.setTimeout(120_000);
  using seed = mkdtempDisposableSync(path.join(tmpdir(), "huhu-archive-auto-"));
  const since = Date.now() - day;
  const ids = await archiveSources(seed.path, { count: 5, since });
  const model = await archiveModel();
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    desktop = await openApp({}, (root) => cpSync(seed.path, root, { recursive: true }));
    const { page, vault } = desktop;
    const plan = await prepareSessions(page, ids, model.endpoint, false);
    expect(archiveView(vault)).toMatchObject({ clock: { since: new Date(since).toISOString() }, consumed: [] });
    const change = async (action: "update" | "resume" | "pause", expectedRevision: string) => {
      const result = PlanMutationResultSchema.parse(
        await call(page, "automations.plans." + action, {
          planId: plan.planId,
          expectedRevision,
          intentId: crypto.randomUUID(),
          ...(action === "update" && { patch: { "trigger.every": 5 } }),
        }),
      );
      if (result.outcome !== "completed") throw new Error(JSON.stringify(result));
      return result.plan;
    };
    const interval = await change("update", plan.revision);
    const enabled = await change("resume", interval.revision);
    const committed = async () => (await jobs(page)).filter((job) => job.state === "committed");
    await expect.poll(committed, { timeout: 35_000 }).toHaveLength(1);
    const completed = (await committed())[0]!;
    await verifyJob(page, enabled, completed, "scheduled", "completed");
    const published = archiveView(vault);
    expect(completed.completedAt).toEqual(expect.any(String));
    expect(published.clock?.completed).toBe(completed.completedAt);
    expect(published.consumed).toHaveLength(5);
    expect(Object.keys(published.pages).some((file) => file.endsWith("/_index.md"))).toBe(true);
    // 整理原因先写入，调度器随后才确认该次发生。暂停后按原编号回读，避免读到下一时槽。
    let nextSlot: Job | undefined;
    await expect
      .poll(
        async () => {
          nextSlot = (await jobs(page))[0];
          return nextSlot;
        },
        { timeout: 25_000 },
      )
      .toMatchObject({ state: "no-op", maintenance: { reason: "waiting-time", usage: { calls: 0 } } });
    await change("pause", enabled.revision);
    const waiting = await call<Job>(page, "knowledge.jobs.read", { jobId: nextSlot!.jobId, planId: enabled.planId });
    expect(waiting).toMatchObject({ state: "no-op", maintenance: { reason: "waiting-time", usage: { calls: 0 } } });
    await verifyJob(page, enabled, waiting, "scheduled", "no-change");
    const notes = await memoryTab(page);
    await notes.getByRole("button", { name: "整理：计划已暂停" }).click();
    // 暂停请求生效前可能已有后续时槽。最近触发跟随计划，历史详情按刚核对的发生编号打开。
    const paused = await planFor(page);
    expect(paused.intent).toBe("paused");
    const latest = paused.lastOccurrence;
    if (!latest) throw new Error("暂停后的计划缺少最近触发");
    const inspector = page.getByTestId("rule-detail");
    const summary = inspector.getByTestId("knowledge-receipt");
    await expect(summary).toHaveAttribute("data-job-plan", plan.planId);
    await expect(summary).toHaveAttribute("data-job-id", latest.occurrenceId);
    await expect(summary.getByRole("status")).toHaveText("等待整理 · 未满 24 小时");
    await inspector.getByRole("button", { name: "查看触发记录", exact: true }).click();
    const record = page.locator(`tr[data-occurrence-id="${waiting.jobId}"]`);
    await record.hover();
    await record.getByRole("button", { name: /^查看触发记录/ }).click();
    const detail = page.getByTestId("occurrence-detail");
    await expect(detail).toHaveAttribute("data-occurrence-id", waiting.jobId);
    const receipt = detail.getByTestId("knowledge-receipt");
    await expect(receipt).toHaveAttribute("data-job-plan", plan.planId);
    await expect(receipt).toHaveAttribute("data-job-id", waiting.jobId);
    await expect(receipt.getByRole("status")).toHaveText("等待整理 · 未满 24 小时");
    await expect(receipt).toContainText("模型调用 0 次");
    expect(waiting).toMatchObject({ completedAt: null, lastSuccessfulAt: completed.completedAt });
    await expect(receipt.getByText(/本次成功时间/)).toHaveCount(0);
    expect(await committed()).toHaveLength(1);
    expect(model.batches).toHaveLength(1);
    expect(model.batches.flat().sort()).toEqual(model.extractions.flat().sort());
    expect(archiveView(vault)).toEqual(published);
  } finally {
    try {
      await desktop?.close();
    } finally {
      await model.close();
    }
  }
});

test("W08 第二批预算不足时保留页面，中心回执显示可重试时间", async () => {
  test.setTimeout(120_000);
  using seed = mkdtempDisposableSync(path.join(tmpdir(), "huhu-archive-retry-"));
  const ids = await archiveSources(seed.path, { count: 7, padded: true });
  const model = await archiveModel(true, true);
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    desktop = await openApp({}, (root) => cpSync(seed.path, root, { recursive: true }));
    const { page, vault } = desktop;
    const plan = await prepareSessions(page, ids, model.endpoint, true);
    const initial = archiveView(vault);
    const notes = await memoryTab(page);
    await notes.getByRole("button", { name: "立即整理", exact: true }).click();
    await expect
      .poll(async () => (await jobs(page))[0], { timeout: 30_000 })
      .toMatchObject({
        state: "blocked",
        maintenance: { reason: "daily-budget", retryAt: expect.any(String), usage: { calls: 1 } },
      });
    const blocked = (await jobs(page))[0]!;
    await verifyJob(page, plan, blocked, "manual", "failed");
    expect(blocked).toMatchObject({ batchId: expect.any(String), completedAt: null, lastSuccessfulAt: null });
    await notes.getByRole("button", { name: "整理记录", exact: true }).click();
    const history = page.getByRole("dialog", { name: "整理记录" });
    await expect(history).toContainText("今日整理预算已用完");
    await expect(history).toContainText("手动运行");
    await expect(history.getByText(/下次重试/).locator("time")).toHaveAttribute(
      "datetime",
      blocked.maintenance!.retryAt!,
    );
    await expect(history).not.toContainText(blocked.jobId);
    await page.keyboard.press("Escape");
    await expect(history).toBeHidden();
    await notes.getByRole("button", { name: "整理：计划已暂停" }).click();
    const receipt = receiptFor(page, plan, blocked);
    await expect(receipt.getByRole("status")).toHaveText("整理受阻 · 今日整理预算已用完");
    await expect(receipt.getByText(/可重试时间/).locator("time")).toHaveAttribute(
      "datetime",
      blocked.maintenance!.retryAt!,
    );
    await expect(receipt.getByText(/本次成功时间/)).toHaveCount(0);
    const pending = archiveView(vault);
    expect(pending.staged).toHaveLength(1);
    expect(pending).toEqual({ ...initial, staged: pending.staged });
    expect(model.batches.map((batch) => batch.length)).toEqual([6]);
  } finally {
    try {
      await desktop?.close();
    } finally {
      await model.close();
    }
  }
});
