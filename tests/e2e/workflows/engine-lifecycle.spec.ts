import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { _electron as electron, chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  OccurrenceDetailSchema,
  PlanHistoryPageSchema,
  PlanMutationResultSchema,
  TASK_AUTOMATION_ACTIONS,
} from "../../../packages/contracts/src/index.js";
import { Vault } from "../../../packages/vault/src/index.js";
import { rmTree, root, USER_DATA_ARG } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const cli = path.resolve(import.meta.dirname, "../../../apps/cli/src/bin.ts");
const entry = path.resolve(import.meta.dirname, "../../../apps/engine/src/main.ts");
const tsx = createRequire(cli).resolve("tsx/cli");

function residentFixture() {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-engine-lifecycle-"));
  const env = {
    ...process.env,
    HUHU_VAULT: vault,
    HUHU_ENGINE_ENTRY: entry,
    HUHU_WEB_ASSETS_DIR: path.resolve(root, "../web/dist"),
  };
  const command = async (action: string) => {
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [tsx, cli, "engine", action, "--vault", vault, "--json"],
      { env, timeout: 20_000 },
    );
    return JSON.parse(stdout) as { mode?: string; state: string; port?: number; pid?: number; vaultId?: string };
  };
  const launch = () => electron.launch({ args: [root, "--no-sandbox", USER_DATA_ARG], env });
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  async function start() {
    await (await Vault.open(vault, { create: true })).close();
    const resident = await command("start");
    expect(resident).toMatchObject({
      mode: "resident",
      state: "running",
      port: expect.any(Number),
      pid: expect.any(Number),
    });
    return resident;
  }
  async function openDesktop() {
    app = await launch();
    const page = await app.firstWindow();
    await engineReady(page);
    return page;
  }
  async function closeDesktop() {
    await app?.close();
    app = undefined;
  }
  async function dispose() {
    try {
      await closeDesktop();
    } finally {
      try {
        await command("stop");
      } finally {
        rmTree(vault);
      }
    }
  }
  return { start, openDesktop, closeDesktop, dispose, command };
}

test("TW7 桌面附着当前常驻 Engine，退出工作台后同一端点继续服务", async () => {
  test.skip(process.platform !== "linux");
  test.setTimeout(70_000);
  const fixture = residentFixture();
  try {
    const resident = await fixture.start();
    for (const _ of [0, 1]) {
      const page = await fixture.openDesktop();
      const endpoint = await page.evaluate(() => window.huhuHost.engine());
      expect(endpoint).toMatchObject({ vaultId: resident.vaultId, baseUrl: `http://127.0.0.1:${resident.port}` });
      await fixture.closeDesktop();
      expect(await fixture.command("status")).toEqual(resident);
    }
    expect(await fixture.command("stop")).toEqual({ state: "stopped" });
  } finally {
    await fixture.dispose();
  }
});

test("AW7 AU18 桌面和获邀 Web 全部关闭后，常驻 Engine 到期只递送一次，重启后双端可查同一回执", async () => {
  test.skip(process.platform !== "linux");
  test.setTimeout(85_000);
  const fixture = residentFixture();
  const title = "离开工作台后提醒";
  let browser: Browser | undefined;
  const openWeb = async (desktop: Page) => {
    const access = await createWebAccess(desktop, await startLocalHost(desktop), "常驻计划");
    browser = await chromium.launch();
    const page = await browser.newPage();
    await connectWebWorkbench(page, access.link);
    return page;
  };
  try {
    const resident = await fixture.start();
    const desktop = await fixture.openDesktop();
    const endpoint = await desktop.evaluate(() => window.huhuHost.engine());
    expect(endpoint).toMatchObject({ vaultId: resident.vaultId, baseUrl: `http://127.0.0.1:${resident.port}` });
    const { id: taskId } = await call<{ id: string }>(desktop, "tasks.create", { title, type: "human" });
    const web = await openWeb(desktop);
    const intentId = randomUUID();
    const scheduledFor = new Date(Date.now() + 15_000).toISOString();
    const target = { kind: "task", id: taskId };
    const created = PlanMutationResultSchema.parse(
      await call(desktop, "automations.plans.createUser", {
        actionId: TASK_AUTOMATION_ACTIONS.reminder,
        target,
        trigger: { kind: "once", at: scheduledFor },
        params: {},
        intent: "enabled",
        intentId,
      }),
    );
    if (created.outcome !== "completed") throw new Error(JSON.stringify(created));
    const { planId, revision } = created.plan;
    const planInput = { planId };
    expect(await call(web, "automations.plans.read", planInput)).toMatchObject({
      planId,
      revision,
      target,
      nextAt: scheduledFor,
      lastOccurrence: null,
    });

    await browser!.close();
    browser = undefined;
    await fixture.closeDesktop();
    const clientsClosedAt = Date.now();
    expect(clientsClosedAt).toBeLessThan(Date.parse(scheduledFor));
    expect(await fixture.command("status")).toEqual(resident);

    // Observe the Engine directly while there are no renderer clients.
    const historyInput = { planId, limit: 10 };
    const readHistory = async () => {
      const result = await fetch(`${endpoint.baseUrl}/api/v1/call`, {
        method: "POST",
        headers: { authorization: `Bearer ${endpoint.host.token}`, "content-type": "application/json" },
        body: JSON.stringify({ requestId: randomUUID(), capability: "automations.plans.history", input: historyInput }),
      });
      const reply = await result.json();
      if (!reply.ok) throw new Error(`automations.plans.history: ${reply.error.code}`);
      return PlanHistoryPageSchema.parse(reply.data).occurrences;
    };
    await expect.poll(readHistory, { timeout: 30_000 }).toMatchObject([
      {
        plan: { planId, revision },
        state: "completed",
        phase: "acknowledged",
        timing: { trigger: "scheduled", scheduledFor },
      },
    ]);
    const [occurrence] = await readHistory();
    if (!occurrence?.actualAt) throw new Error("已确认的发生缺少实际执行时刻");
    const { occurrenceId, actualAt } = occurrence;
    expect(Date.parse(actualAt)).toBeGreaterThan(clientsClosedAt);
    expect(await fixture.command("status")).toEqual(resident);

    expect(await fixture.command("stop")).toMatchObject({ state: "stopped" });
    expect(await fixture.command("start")).toMatchObject({ vaultId: resident.vaultId, state: "running" });
    const reopened = await fixture.openDesktop();
    const invitedAgain = await openWeb(reopened);
    for (const page of [reopened, invitedAgain]) {
      await page
        .getByRole("navigation", { name: "功能图标栏" })
        .getByRole("button", { name: "自动化", exact: true })
        .click();
      await page.getByTestId("plan-directory").locator(`[data-plan-id="${planId}"]`).getByTestId("rule-row").click();
      const detail = page.getByTestId("rule-detail");
      await expect(detail.getByRole("heading", { name: created.plan.title, exact: true })).toBeVisible();
      await detail.getByRole("button", { name: "查看触发记录" }).click();
      expect(await call(page, "automations.plans.read", planInput)).toMatchObject({
        planId,
        revision,
        state: "finished",
        nextAt: null,
      });
      const row = page
        .getByRole("table", { name: "触发记录", exact: true })
        .locator(`tr[data-occurrence-id="${occurrenceId}"]`);
      await row.hover();
      await row.getByRole("button", { name: /^查看触发记录/ }).click();
      await expect(page.getByTestId("occurrence-detail")).toHaveAttribute(
        "data-operation-ref",
        occurrence.operationRef,
      );
      expect(
        PlanHistoryPageSchema.parse(await call(page, "automations.plans.history", historyInput)).occurrences,
      ).toEqual([occurrence]);
    }
    const notifications = await call<
      { id: string; title: string; occurrence?: { planId: string; occurrenceId: string } }[]
    >(reopened, "notifications.list", { module: "tasks" });
    const delivered = notifications.filter((notification) => notification.title === `任务提醒：${title}`);
    expect(delivered).toMatchObject([{ occurrence: { planId, occurrenceId } }]);
    const receipt = OccurrenceDetailSchema.parse(
      await call(reopened, "automations.plans.readOccurrence", { occurrenceId }),
    );
    expect(receipt.occurrence).toEqual(occurrence);
    expect(receipt.effects).toMatchObject([
      { occurrenceId, state: "completed", domainRef: { kind: "notification", id: delivered[0]!.id } },
    ]);
  } finally {
    try {
      await browser?.close();
    } finally {
      await fixture.dispose();
    }
  }
});
