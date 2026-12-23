import { once } from "node:events";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import {
  OccurrenceDetailSchema,
  PlanMutationResultSchema,
  type PlanRef,
} from "../../../packages/contracts/src/index.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("M07a 暂停的知识整理从知识库运行一次，在中心保留内置计划并删除用户计划", async () => {
  test.setTimeout(75_000);
  let requests = 0;
  const provider = createServer((_req, res) => {
    requests++;
    res.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: '{"candidates":[]}' } }],
        usage: { prompt_tokens: 6, completion_tokens: 4, total_tokens: 10 },
      }),
    );
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("测试模型端点无法启动");
  const desktop = await openApp();
  const { page } = desktop;
  const read = () =>
    call<{ plan: (PlanRef & { title: string; intent: string }) | null }>(page, "knowledge.jobs.plan", {
      stage: "consolidate",
    });
  try {
    await engineReady(page);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await page.getByTestId("notes-module").getByText("记忆", { exact: true }).first().click();
    await page.getByRole("button", { name: "模型设置" }).click();
    const settings = page.getByRole("dialog", { name: "知识模型设置" });
    await settings.getByLabel("服务端点").fill(`http://127.0.0.1:${address.port}`);
    await settings.getByLabel("生成模型").fill("fake-knowledge");
    await settings.getByRole("button", { name: "保存", exact: true }).click();
    await expect(settings).toBeHidden();
    await expect(page.getByRole("button", { name: "整理：计划已暂停" })).toBeVisible();
    const plan = (await read()).plan!;
    const created = PlanMutationResultSchema.parse(
      await call(page, "automations.plans.createUser", {
        actionId: "notes.knowledge.run",
        target: { kind: "knowledge-stage", id: "consolidate" },
        trigger: { kind: "interval", every: 3600, unit: "seconds" },
        intent: "paused",
        params: {},
        intentId: crypto.randomUUID(),
      }),
    );
    if (created.outcome !== "completed") throw new Error(JSON.stringify(created));
    const userPlan = created.plan;
    await page.getByRole("button", { name: "立即整理" }).click();
    await expect(page.getByRole("status").filter({ hasText: "已安排一次知识整理。" })).toHaveCount(1);
    const jobs = await call<{ jobs: { occurrenceId: string }[] }>(page, "knowledge.jobs.list", {
      stage: "consolidate",
    });
    expect(jobs.jobs).toHaveLength(1);
    const occurrenceId = jobs.jobs[0]!.occurrenceId;
    const { occurrence } = OccurrenceDetailSchema.parse(
      await call(page, "automations.plans.readOccurrence", { occurrenceId }),
    );
    expect(occurrence).toMatchObject({
      occurrenceId,
      timing: { trigger: "manual" },
      plan: { planId: plan.planId, revision: plan.revision },
    });
    expect(requests).toBe(0);
    await page.getByRole("button", { name: "整理：计划已暂停" }).click();
    const directory = page.getByTestId("plan-directory");
    await expect(directory).toBeVisible();
    const row = directory.locator(`tr[data-plan-id="${plan.planId}"]`);
    await expect(row).toHaveAttribute("data-selected", "true");
    await expect(
      directory.getByTestId("rule-detail").getByRole("heading", { name: plan.title, exact: true }),
    ).toBeVisible();
    await directory.getByRole("button", { name: "关闭详情" }).click();
    await expect(directory.getByTestId("rule-detail")).toBeHidden();
    const menu = `更多操作 ${plan.title}`;
    await row.getByRole("button", { name: menu, exact: true }).click();
    const builtinMenu = page.getByRole("menu", { name: menu, exact: true });
    await expect(builtinMenu.getByRole("menuitem", { name: "恢复", exact: true })).toBeVisible();
    await expect(builtinMenu.getByRole("menuitem", { name: "删除计划", exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(builtinMenu).toBeHidden();
    const userRow = directory.locator(`tr[data-plan-id="${userPlan.planId}"]`);
    await expect(userRow).toContainText("用户计划");
    await userRow.getByRole("button", { name: /^更多操作 / }).click();
    await page.getByRole("menu").getByRole("menuitem", { name: "删除计划", exact: true }).click();
    await page
      .getByRole("dialog", { name: "删除计划" })
      .getByRole("button", { name: "确认删除计划", exact: true })
      .click();
    await expect
      .poll(() => call(page, "automations.plans.read", { planId: userPlan.planId }))
      .toMatchObject({ planId: userPlan.planId, state: "retired", nextAt: null });
    expect((await read()).plan).toMatchObject({ planId: plan.planId, intent: "paused" });
  } finally {
    await desktop.close();
    await new Promise<void>((done) => {
      provider.close(() => done());
      provider.closeAllConnections();
    });
  }
});
