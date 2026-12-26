import { chromium, expect, test, type Page } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import {
  DOMAIN_AUTOMATION_ACTIONS,
  KnowledgePublication,
  KnowledgePublicationManifest,
  PlanMutationResultSchema,
  type KnowledgeCapabilityOutput,
  type Occurrence,
  type OwnedAutomationPlan,
  type PlanDraft,
} from "../../../packages/contracts/src/index.js";
import { openApp } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

type Plan = OwnedAutomationPlan["detail"];
const plans = (page: Page) => page.getByTestId("plan-directory");
const row = (page: Page, id: string) => plans(page).locator(`[data-plan-id="${id}"]`);
const toast = (page: Page, text: string) => page.locator("[data-sonner-toast]").filter({ hasText: text });
const persisted = (page: Page, planId: string) => call<Plan>(page, "automations.plans.read", { planId });

async function vaultTarget(page: Page) {
  return { kind: "vault", id: (await call<{ id: string }>(page, "vault.info", {})).id };
}
async function reminder(page: Page, text: string) {
  const draft: PlanDraft = {
    actionId: DOMAIN_AUTOMATION_ACTIONS.reminder,
    target: await vaultTarget(page),
    intent: "enabled",
    trigger: { kind: "cron", expression: "0 9 1 * *" },
    params: { text, mode: "notification" },
  };
  const result = PlanMutationResultSchema.parse(
    await call(page, "automations.plans.createUser", { ...draft, intentId: randomUUID() }),
  );
  if (result.outcome !== "completed") throw new Error("验收提醒创建未完成");
  return result.plan;
}

test("UX09 Electron 创建校验、锚定行菜单、版本化撤销与原运行回执", async () => {
  test.setTimeout(100_000);
  const { app, page, close } = await openApp();
  try {
    await engineReady(page);
    const window = await app.browserWindow(page);
    await window.evaluate((native) => native.setContentSize(1280, 800));
    await enterMotionModule(page, "自动化");
    await plans(page).getByRole("button", { name: "新建计划", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "新建计划", exact: true });
    await editor.getByRole("combobox", { name: "动作", exact: true }).selectOption(DOMAIN_AUTOMATION_ACTIONS.reminder);
    await editor.getByRole("combobox", { name: "触发方式", exact: true }).selectOption({ label: "高级 Cron" });
    await editor.getByLabel("Cron 表达式").fill("0 9 * * *");
    const body = editor.getByLabel("提醒文本", { exact: true });
    await body.clear();
    await editor.getByRole("button", { name: "预览计划", exact: true }).click();
    await expect(body).toBeFocused();
    await expect(body).toHaveAttribute("aria-invalid", "true");
    await expect(editor.getByText("请填写提醒文本", { exact: true })).toBeVisible();
    const text = "UX09 运行核对";
    await body.fill(text);
    await editor.getByRole("combobox", { name: "保存后", exact: true }).selectOption("enabled");
    await editor.getByRole("button", { name: "预览计划", exact: true }).click();
    await expect(editor.getByRole("button", { name: "保存计划", exact: true })).toBeEnabled();
    const criteria = { actionId: DOMAIN_AUTOMATION_ACTIONS.reminder, managementKind: "user", limit: 20 };
    const created = () => call<{ plans: Plan[] }>(page, "automations.plans.list", criteria);
    expect((await created()).plans).toHaveLength(0);
    await editor.getByRole("button", { name: "保存计划", exact: true }).click();
    await expect(editor).toBeHidden();
    await expect(toast(page, "计划已创建")).toBeVisible();
    const [plan] = (await created()).plans;
    expect(plan?.intent).toBe("enabled");
    const pane = page.locator('dialog[data-testid="plan-pane"][open]');
    await expect(pane).toHaveCount(1);
    await page.getByRole("button", { name: "关闭详情" }).click();
    // The native modal still owns keyboard focus during its exit animation.
    await expect(pane).toHaveCount(0);
    const menuTrigger = row(page, plan!.planId).getByRole("button", { name: `更多操作 ${plan!.title}`, exact: true });
    await menuTrigger.focus();
    await expect(menuTrigger).toBeFocused();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("menu", { name: `更多操作 ${plan!.title}`, exact: true });
    await expect(menu).toBeVisible();
    await expect(page.getByRole("dialog", { name: "计划操作", exact: true })).toHaveCount(0);
    const triggerBox = (await menuTrigger.boundingBox())!;
    const menuBox = (await menu.boundingBox())!;
    expect(
      Math.min(
        Math.abs(menuBox.y - triggerBox.y - triggerBox.height),
        Math.abs(triggerBox.y - menuBox.y - menuBox.height),
      ),
    ).toBeLessThan(30);
    await menu.getByRole("menuitem", { name: "暂停", exact: true }).click();
    const pause = page.getByRole("dialog", { name: "暂停", exact: true });
    await expect(pause.getByRole("button", { name: "取消", exact: true })).toBeFocused();
    await pause.getByRole("button", { name: "确认暂停", exact: true }).click();
    const paused = await persisted(page, plan!.planId);
    expect(paused.intent).toBe("paused");
    expect(paused.revision).not.toBe(plan!.revision);
    await expect(pane).toHaveCount(0);
    await expect(menuTrigger).toBeFocused();
    await toast(page, "计划已暂停").getByRole("button", { name: "撤销", exact: true }).click();
    await expect.poll(() => persisted(page, plan!.planId)).toMatchObject({ planId: plan!.planId, intent: "enabled" });

    const inspector = page.getByTestId("rule-detail");
    await row(page, plan!.planId).getByTestId("rule-row").click();
    // Sonner pauses its dismissal timer while the pointer remains over Undo.
    await inspector.getByRole("heading", { level: 2 }).hover();
    await expect(toast(page, "已撤销，计划已启用")).toBeHidden({ timeout: 10_000 });
    await inspector.getByRole("button", { name: "立即运行", exact: true }).click();
    const confirmRun = page.getByRole("dialog", { name: "立即运行", exact: true });
    await confirmRun.getByRole("button", { name: "确认立即运行", exact: true }).click();
    await expect(confirmRun).toBeHidden();
    await expect(toast(page, "已受理运行请求")).toBeVisible();
    const { occurrences } = await call<{ occurrences: Occurrence[] }>(page, "automations.plans.history", {
      planId: plan!.planId,
      limit: 20,
    });
    expect(occurrences).toHaveLength(1);
    const [first] = occurrences;
    expect(first?.timing.trigger).toBe("manual");
    await inspector.getByRole("button", { name: "查看触发记录", exact: true }).click();
    const occurrenceRow = page.locator(`tr[data-occurrence-id="${first!.occurrenceId}"]`);
    await occurrenceRow.hover();
    const trigger = occurrenceRow.getByRole("button", { name: /^查看触发记录/ });
    await trigger.click();
    const detail = page.getByTestId("occurrence-detail");
    await expect(detail).toHaveAttribute("data-operation-ref", first!.operationRef);
    await expect(detail.locator("[data-effect-id]")).toContainText("已完成");
    await detail.getByRole("button", { name: "重新读取触发记录" }).click();
    await expect(detail).toHaveAttribute("data-occurrence-id", first!.occurrenceId);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.press("Enter");
    await expect(detail).toHaveAttribute("data-plan-id", plan!.planId);
    await expect(detail.getByRole("region", { name: "运行结果与操作回执" })).toContainText("已完成");
    await expect(detail).not.toContainText(first!.occurrenceId);
    await detail.getByRole("button", { name: "打开原计划" }).click();
    await expect(row(page, plan!.planId)).toHaveAttribute("data-selected", "true");
    await expect(inspector).not.toContainText(first!.occurrenceId);
    const latest = inspector.getByRole("button", { name: /^最近触发/ });
    await latest.click();
    await expect(detail).toHaveAttribute("data-occurrence-id", first!.occurrenceId);
    await page.getByRole("button", { name: "返回计划详情" }).click();
    await expect(latest).toBeFocused();
    expect(
      (await call<{ title: string }[]>(page, "notifications.list", {})).filter(({ title }) => title === text),
    ).toHaveLength(1);
  } finally {
    // A failed assertion can leave the isolated fixture's real form dirty.
    const editor = page.getByRole("dialog", { name: "新建计划", exact: true });
    if (!page.isClosed() && (await editor.isVisible())) {
      await page.keyboard.press("Escape");
      const discard = page.getByRole("button", { name: "放弃更改", exact: true });
      if (await discard.isVisible()) await discard.click({ timeout: 2500 });
    }
    await close();
  }
});

test("UX09 公开 Web 小屏计划目录与结果筛选保持，详情返焦和单层滚动", async () => {
  test.setTimeout(90_000);
  const { page: desktop, close } = await openApp();
  try {
    await engineReady(desktop);
    await call(desktop, "settings.update", { patch: { appearance: { mode: "system" } } });
    const plan = await reminder(desktop, "UX09 小屏资料");
    const access = await createWebAccess(desktop, await startLocalHost(desktop), "自动化 UX09");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({
        viewport: { width: 390, height: 760 },
        isMobile: true,
        hasTouch: true,
        locale: "zh-CN",
      });
      await page.emulateMedia({ colorScheme: "light" });
      await connectWebWorkbench(page, access.link);
      await enterMotionModule(page, "自动化");
      const directory = plans(page);
      const search = directory.getByRole("textbox", { name: "搜索计划", exact: true });
      const filters = directory.getByRole("button", { name: "筛选计划", exact: true });
      await filters.tap();
      const popup = page.getByRole("dialog", { name: "筛选计划", exact: true });
      await expect(popup).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
      await page.emulateMedia({ colorScheme: "dark" });
      await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
      await expect(popup).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(filters).toBeFocused();
      await search.fill(plan.title);
      const target = row(page, plan.planId).getByTestId("rule-row");
      for (const width of [320, 390, 800, 1280]) {
        await page.setViewportSize({ width, height: 650 });
        await expect(target).toBeVisible();
        if (width <= 390) {
          await expect(directory.getByRole("table", { name: "计划列表" })).toHaveCount(0);
          await expect(row(page, plan.planId).getByRole("article")).toBeVisible();
          await expect(row(page, plan.planId).getByRole("button", { name: /^更多操作/ })).toBeVisible();
        } else if (width === 1280) {
          await expect(directory.getByRole("table", { name: "计划列表" })).toBeVisible();
          await expect(row(page, plan.planId).getByRole("article")).toHaveCount(0);
        }
        const geometry = await directory.evaluate((shell) => ({
          outerScroll: shell.scrollHeight - shell.clientHeight,
          pageScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }));
        expect(geometry.outerScroll).toBeLessThanOrEqual(1);
        expect(geometry.pageScroll).toBeLessThanOrEqual(1);
      }
      await page.setViewportSize({ width: 390, height: 760 });
      await target.focus();
      await target.press("Enter");
      const inspector = page.getByRole("dialog", { name: "计划详情", exact: true });
      await expect(inspector.getByRole("heading", { name: plan.title, exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(target).toBeFocused();

      async function withinCenter(label: string) {
        await page.getByRole("button", { name: /^自动化导航 ·/ }).tap();
        const drawer = page.getByRole("dialog", { name: "自动化导航", exact: true });
        await drawer.getByRole("button", { name: label, exact: true }).tap();
        await expect(drawer).toBeHidden();
      }
      await withinCenter("触发记录");
      const historySearch = page.getByRole("textbox", { name: "筛选本页触发记录", exact: true });
      await historySearch.fill("已完成");
      await expect(historySearch).toHaveValue("已完成");
      await withinCenter("计划");
      await expect(search).toHaveValue(plan.title);
      await withinCenter("触发记录");
      await expect(historySearch).toHaveValue("已完成");
    } finally {
      await browser.close();
    }
  } finally {
    await close();
  }
});

test("U11 全局取消和批量取消均不写入，筛选排序后按所选计划暂停与恢复", async () => {
  test.setTimeout(90_000);
  const { app, page, close } = await openApp();
  try {
    await engineReady(page);
    const win = await app.browserWindow(page);
    await win.evaluate((native) => native.setContentSize(1440, 900));
    const first = await reminder(page, "批量核对一");
    const second = await reminder(page, "批量核对二");
    const selected = [first, second];
    const gate = () => call<{ paused: boolean; revision: string }>(page, "automations.plans.automationState", {});
    const original = await gate();
    await enterMotionModule(page, "自动化");
    const directory = plans(page);
    const label = original.paused ? "恢复自动运行" : "暂停自动运行";
    await directory.getByRole("button", { name: label, exact: true }).click();
    const gateDialog = page.getByRole("dialog", { name: label, exact: true });
    const cancel = gateDialog.getByRole("button", { name: "取消", exact: true });
    await expect(cancel).toBeFocused();
    await cancel.press("Enter");
    await expect(gateDialog).toBeHidden();
    expect(await gate()).toEqual(original);

    const userPlans = async () =>
      (await call<{ plans: Plan[] }>(page, "automations.plans.list", { managementKind: "user", limit: 20 })).plans.map(
        ({ planId }) => planId,
      );
    const beforeCreate = await userPlans();
    await directory.getByRole("button", { name: "新建计划", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "新建计划", exact: true });
    await expect(editor.getByLabel("动作", { exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(editor).toBeHidden();
    expect(await userPlans()).toEqual(beforeCreate);

    await directory.getByRole("button", { name: "筛选计划" }).click();
    const filter = page.getByRole("dialog", { name: "筛选计划" });
    await filter.getByLabel("管理方式").selectOption("user");
    await filter.getByRole("button", { name: "应用筛选" }).click();
    await expect(filter).toBeHidden();
    const sort = directory.getByLabel("本页计划排序");
    await sort.selectOption("next");
    const scroll = directory.getByRole("region", { name: "滚动查看计划列表" });
    await scroll.focus();
    await scroll.press("F2");
    const handle = directory.getByTestId("col-resizer").first();
    await expect(handle).toBeFocused();
    const titleColumn = directory.locator('th[data-column="title"]');
    const width = await titleColumn.evaluate((node) => node.getBoundingClientRect().width);
    await handle.press("ArrowRight");
    await expect.poll(() => titleColumn.evaluate((node) => node.getBoundingClientRect().width)).toBeGreaterThan(width);
    await handle.press("Escape");
    await directory.getByRole("button", { name: "批量操作" }).click();
    await row(page, first.planId).getByRole("checkbox").check();
    await sort.selectOption("title");
    await expect(row(page, first.planId).getByRole("checkbox")).toBeChecked();
    await expect(row(page, second.planId).getByRole("checkbox")).not.toBeChecked();
    await row(page, second.planId).getByRole("checkbox").check();
    const pause = directory.getByRole("button", { name: "批量暂停", exact: true });
    await pause.click();
    const prompt = page.getByRole("dialog", { name: "批量暂停" });
    await expect(prompt.getByRole("listitem")).toHaveCount(selected.length);
    for (const item of selected) {
      await expect(prompt).toContainText(item.title);
      await expect(prompt).not.toContainText(item.planId);
    }
    await prompt.getByRole("button", { name: "取消", exact: true }).click();
    await expect(prompt).toBeHidden();
    for (const item of selected)
      expect(await persisted(page, item.planId)).toMatchObject({ intent: "enabled", revision: item.revision });
    for (const [action, intent, state] of [
      ["批量暂停", "paused", "已暂停"],
      ["批量恢复", "enabled", "已安排"],
    ] as const) {
      if (intent === "enabled") {
        for (const item of selected) await row(page, item.planId).getByRole("checkbox").check();
      }
      await directory.getByRole("button", { name: action, exact: true }).click();
      const dialog = page.getByRole("dialog", { name: action });
      await dialog.getByRole("button", { name: "确认" + action }).click();
      await expect(dialog.getByText(intent === "paused" ? "已暂停" : "已启用", { exact: true })).toHaveCount(2);
      await dialog.getByRole("button", { name: "完成", exact: true }).click();
      await expect(dialog).toBeHidden();
      for (const item of selected) {
        await expect(row(page, item.planId)).toContainText(state);
        expect((await persisted(page, item.planId)).intent).toBe(intent);
      }
    }
    await row(page, second.planId).getByTestId("rule-row").click();
    const inspector = page.getByTestId("rule-detail");
    await expect(inspector).toContainText("已安排");
    await expect(inspector).not.toContainText(second.planId);
    await inspector.getByRole("button", { name: "查看触发记录" }).click();
    // 运行结果页也保留一份记录。只允许当前计划的触发记录面板参与操作。
    const history = page.locator('[data-layer="active"] [data-testid="automation-occurrence-history"]:not([inert] *)');
    await expect(history).toHaveCount(1);
    await expect(history.getByRole("heading", { name: "触发记录", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "计划运行回执", exact: true })).toHaveCount(0);
    await expect(history).toContainText(second.title);
    await expect(history.getByText("尚未触发", { exact: true })).toBeVisible();
    await expect(history).toContainText("第 1 页 · 显示 0 条");
    await expect(history.locator("[data-occurrence-id]")).toHaveCount(0);
    const receipt = await call(page, "automations.plans.history", { planId: second.planId, limit: 30 });
    expect(receipt).toMatchObject({
      occurrences: [],
      planTitles: [{ planId: second.planId, title: second.title }],
    });
    await history.getByRole("button", { name: "返回计划详情" }).click();
    await expect(inspector).toContainText(second.title);
    await expect(row(page, second.planId)).toHaveAttribute("data-selected", "true");
    await expect(row(page, first.planId)).not.toHaveAttribute("data-selected", "true");
    await page.getByRole("button", { name: "关闭详情" }).click();
    await expect(sort).toHaveValue("title");
  } finally {
    await close();
  }
});

async function publishedMaintenance(vault: string, occurrenceId: string) {
  const hash = (text: string) => createHash("sha256").update(text).digest("hex");
  const publication = KnowledgePublication.parse(
    JSON.parse(await readFile(join(vault, ".huhu/knowledge/state/publication.json"), "utf8")),
  );
  const manifest = await readFile(join(vault, publication.manifest.path), "utf8");
  expect(hash(manifest)).toBe(publication.manifest.contentHash);
  const { files } = KnowledgePublicationManifest.parse(JSON.parse(manifest));
  const entry = files.find(
    ({ logicalPath }) =>
      logicalPath === ".huhu/knowledge/state/jobs/maintenance/results/" + hash(JSON.stringify(occurrenceId)) + ".json",
  );
  if (!entry) throw new Error("本次整理未出现在已发布的清单中");
  const text = await readFile(join(vault, entry.path), "utf8");
  expect(hash(text)).toBe(entry.contentHash);
  return JSON.parse(text) as unknown;
}

test("U11 知识库与自动化各手动整理一次，按发生核对空材料回执、发布文件与原排期", async () => {
  test.setTimeout(90_000);
  const { page, vault, close } = await openApp();
  let requests = 0;
  const provider = createServer((_request, response) => {
    requests++;
    response.writeHead(500).end();
  });
  try {
    provider.listen(0, "127.0.0.1");
    await once(provider, "listening");
    const address = provider.address();
    if (!address || typeof address === "string") throw new Error("未取得测试模型地址");
    await engineReady(page);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await page.getByTestId("notes-module").getByText("记忆", { exact: true }).first().click();
    await page.getByRole("button", { name: "模型设置" }).click();
    const settings = page.getByRole("dialog", { name: "知识模型设置" });
    await settings.getByLabel("服务端点").fill("http://127.0.0.1:" + address.port);
    await settings.getByLabel("生成模型").fill("fake-knowledge");
    await settings.getByRole("button", { name: "保存", exact: true }).click();
    await expect(settings).toBeHidden();
    const link = page.getByRole("button", { name: "整理：计划已暂停" });
    await expect(link).toBeVisible();
    const { plan } = await call<{ plan: Pick<Plan, "planId" | "revision"> }>(page, "knowledge.jobs.plan", {
      stage: "consolidate",
    });
    const { planId, revision } = plan;
    const before = await persisted(page, planId);
    const schedule = {
      planId,
      revision,
      intent: "paused",
      nextAt: before.nextAt,
      scheduleSummary: before.scheduleSummary,
    };
    expect(before).toMatchObject(schedule);
    const history = async () =>
      (await call<{ occurrences: Occurrence[] }>(page, "automations.plans.history", { planId, limit: 20 })).occurrences;
    expect(await history()).toHaveLength(0);
    const finished = async (count: number, previous?: string) => {
      await expect.poll(async () => (await history()).filter((row) => row.state === "no-change").length).toBe(count);
      const rows = await history();
      expect(rows).toHaveLength(count);
      const current = rows.find((item) => item.occurrenceId !== previous)!;
      expect(current).toMatchObject({
        plan: { planId, revision },
        timing: { trigger: "manual" },
        phase: "acknowledged",
      });
      const jobId = current.occurrenceId;
      const job = await call<KnowledgeCapabilityOutput<"knowledge.jobs.read">>(page, "knowledge.jobs.read", { jobId });
      expect(job).toMatchObject({
        jobId,
        occurrenceId: jobId,
        stage: "consolidate",
        state: "no-op",
        maintenance: { changes: [], usage: { calls: 0 }, reason: "no-material" },
      });
      expect(await publishedMaintenance(vault, jobId)).toEqual({
        state: job.state,
        maintenance: job.maintenance,
        updatedAt: job.updatedAt,
      });
      expect(await persisted(page, planId)).toMatchObject({ ...schedule, lastOccurrence: { occurrenceId: jobId } });
      return jobId;
    };
    await page.getByRole("button", { name: "立即整理", exact: true }).click();
    const first = await finished(1);
    await page.getByRole("button", { name: "整理记录", exact: true }).click();
    const wiki = page.getByRole("dialog", { name: "整理记录" });
    await expect(wiki).toContainText("整理完成，记忆无需改动");
    await expect(wiki).toContainText("手动运行");
    await expect(wiki).not.toContainText(first);
    await expect(wiki).not.toContainText(/tokens|技术详情/);
    await page.keyboard.press("Escape");
    await link.click();
    const inspector = page.getByTestId("rule-detail");
    const latest = inspector.getByTestId("knowledge-receipt");
    await expect(latest).toHaveAttribute("data-job-plan", planId);
    await expect(latest).toHaveAttribute("data-job-id", first);
    await expect(latest).toContainText("无变化 · 暂无材料");
    const run = inspector.getByRole("button", { name: "立即运行", exact: true });
    const confirm = page.getByRole("dialog", { name: "立即运行" });
    await run.click();
    await confirm.getByRole("button", { name: "取消" }).click();
    await expect(confirm).toBeHidden();
    expect(await history()).toHaveLength(1);
    await run.click();
    await confirm.getByRole("button", { name: "确认立即运行" }).click();
    const second = await finished(2, first);
    expect(second).not.toBe(first);
    await expect(latest).toHaveAttribute("data-job-id", second);
    await inspector.getByRole("button", { name: "查看触发记录" }).click();
    for (const id of [first, second]) {
      const record = page.locator('tr[data-occurrence-id="' + id + '"]');
      await record.hover();
      await record.getByRole("button", { name: /^查看触发记录/ }).click();
      const detail = page.getByTestId("occurrence-detail");
      await expect(detail).toHaveAttribute("data-plan-id", planId);
      const receipt = detail.getByTestId("knowledge-receipt");
      await expect(receipt).toHaveAttribute("data-job-id", id);
      await expect(receipt).toContainText("模型调用 0 次");
      await expect(receipt).toContainText("操作记录 0 条");
      await expect(receipt).toContainText("暂无材料");
      await expect(receipt.locator("time")).toHaveCount(0);
      if (id === first) await page.keyboard.press("Escape");
      else await detail.getByRole("button", { name: "打开原计划" }).click();
      await expect(detail).toBeHidden();
    }
    await expect(latest).toHaveAttribute("data-job-id", second);
    expect(requests).toBe(0);
  } finally {
    provider.closeAllConnections();
    provider.close();
    await close();
  }
});
