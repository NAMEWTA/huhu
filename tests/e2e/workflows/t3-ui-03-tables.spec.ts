import { expect, test, type Locator, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  DOMAIN_AUTOMATION_ACTIONS,
  OccurrenceDetailSchema,
  PlanMutationResultSchema,
  type RecentTaskRun,
} from "../../../packages/contracts/src/index.js";
import type { RecordsPage } from "../../../plugins/ledger/src/shared/entries.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const rpc = "**/api/v1/call";
const startedAt = "2026-12-04T02:55:00Z";

function taskRun(index: number, title: string, acceptedAt = startedAt): RecentTaskRun {
  const runId = `run-${index}`;
  return {
    title,
    dispatch: {
      taskId: `task-${index}`,
      dispatchId: `dispatch-${index}`,
      eventId: `event-${index}`,
      runId,
      acceptedAt,
      attempt: 1,
      state: "pending",
      reason: "waiting_resource",
      session: null,
      cancelRequested: false,
    },
    run: null,
  };
}

const denied = (message: string) => ({ ok: false, error: { code: "INTERNAL", message, retryable: false } });

async function sizePage(page: Page, width: number) {
  await page.setViewportSize({ width, height: 860 });
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
}

async function openRuns(page: Page) {
  const entry = page.getByTestId("rail-module-automations");
  if ((await entry.getAttribute("aria-current")) !== "page") await entry.click();
  const automation = page.getByTestId("automations-module");
  await automation
    .getByRole("navigation", { name: "自动化导航" })
    .getByRole("button", { name: "运行结果", exact: true })
    .click();
  return automation.getByRole("region", { name: "任务与终端执行", exact: true });
}

async function openRecords(page: Page) {
  await page.getByRole("button", { name: "账本", exact: true }).first().click();
  await page.getByTestId("ledger-nav-records").click();
  return page.getByTestId("ledger-module").locator('.ledger-sections > [data-layer="active"]');
}

async function assertNarrowTable(region: Locator, stateHeader: string, actionWidth: number) {
  const table = region.getByRole("table");
  const first = table.getByRole("columnheader").first();
  await expect(table).toHaveCSS("border-collapse", "separate");
  await expect(first).toHaveCSS("height", "40px");
  await expect(table.getByRole("columnheader", { name: stateHeader, exact: true })).toHaveAttribute("scope", "col");
  const edge = table.getByRole("columnheader", { name: "操作", exact: true });
  await expect(edge).toHaveAttribute("scope", "col");
  await expect(edge).toHaveCSS("width", `${actionWidth}px`);
  await expect(first).toHaveCSS("padding-inline-start", "8px");
  await expect(table.getByRole("cell").first()).toHaveCSS("padding-inline-start", "8px");
  await region.focus();
  await region.press("ArrowRight");
  await expect.poll(() => region.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await region.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
  });
  await expect
    .poll(() =>
      edge.evaluate((cell) => {
        const viewport = cell.closest(".hu-data-table-scroll")!.getBoundingClientRect();
        const bounds = cell.getBoundingClientRect();
        return (
          bounds.right <= viewport.right + 1 &&
          bounds.left >= viewport.left - 1 &&
          document.documentElement.scrollWidth <= innerWidth + 1
        );
      }),
    )
    .toBe(true);
  const finalCell = table.locator("tbody tr[data-last] td").first();
  await expect(finalCell).toHaveCSS("box-shadow", "none");
}

test("T3 双表 390px 五种状态与固定操作列", async () => {
  test.setTimeout(120_000);
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  let releaseRuns!: () => void;
  let releaseLedger!: () => void;
  const runsGate = new Promise<void>((resolve) => {
    releaseRuns = resolve;
  });
  const ledgerGate = new Promise<void>((resolve) => {
    releaseLedger = resolve;
  });
  let runsState: "error" | "empty" | "normal" = "error";
  let ledgerState: "error" | "empty" | "normal" = "error";
  try {
    await engineReady(page);
    await sizePage(page, 1280);
    const book = await call<{ id: string; revision: string }>(page, "ledger.books.create", {
      name: "表格验收账本",
      defaultCurrency: "CNY",
      firstAccount: { name: "银行" },
    });
    const { accounts } = await call<{ accounts: { id: string }[] }>(page, "ledger.accounts.list", { bookId: book.id });
    await call(page, "ledger.records.create", {
      bookId: book.id,
      expectedRevision: book.revision,
      intentKey: randomUUID(),
      title: "核对收入",
      record: {
        type: "income",
        accountId: accounts[0]!.id,
        currency: "CNY",
        amountMinor: "4200",
        occurredAt: new Date().toISOString(),
        categoryId: null,
        tagIds: [],
        payee: null,
        memo: null,
        attachmentIds: [],
      },
    });
    const ledgerSample = await call<RecordsPage>(page, "ledger.records.list", {
      bookId: book.id,
      filters: {},
      page: 1,
      pageSize: 25,
    });
    await page.route(rpc, async (route) => {
      const { capability } = route.request().postDataJSON() as { capability: string };
      if (capability === "tasks.dispatch.recent") {
        await runsGate;
        return route.fulfill({
          json:
            runsState === "error"
              ? denied("运行来源暂不可用")
              : { ok: true, data: runsState === "empty" ? [] : [taskRun(0, "核对运行")] },
        });
      }
      if (capability === "ledger.records.list" && ledgerState !== "normal") {
        await ledgerGate;
        return route.fulfill({
          json:
            ledgerState === "error"
              ? denied("账本读取暂不可用")
              : { ok: true, data: { ...ledgerSample, rows: [], total: 0, totals: [] } },
        });
      }
      await route.continue();
    });

    const automation = await openRuns(page);
    await sizePage(page, 390);
    const runMessage = automation
      .locator(".hu-data-table-frame")
      .filter({ has: page.getByRole("table", { name: "运行记录", exact: true }) })
      .locator(".hu-data-table-message");
    await expect(runMessage).toHaveText("正在读取运行记录…");
    releaseRuns();
    await expect(runMessage).toContainText("运行来源暂不可用");
    runsState = "empty";
    await runMessage.getByRole("button", { name: "重试", exact: true }).click();
    await expect(runMessage).toContainText("尚无运行记录");
    await expect(runMessage.getByRole("button", { name: "新建计划", exact: true })).toBeEnabled();
    runsState = "normal";
    await sizePage(page, 1280);
    await page.reload();
    await engineReady(page);
    await openRuns(page);
    await sizePage(page, 390);
    await expect(automation.getByTestId("run-row")).toHaveCount(1);
    const runSearch = automation.getByRole("textbox", { name: "筛选运行记录" });
    await runSearch.fill("必定无匹配");
    await expect(runMessage).toContainText("没有匹配的运行记录");
    await runMessage.getByRole("button", { name: "清除筛选", exact: true }).click();
    await expect(runMessage).toHaveCount(0);
    await assertNarrowTable(automation.getByRole("region", { name: "滚动查看运行记录" }), "状态", 96);

    await sizePage(page, 1280);
    const ledger = await openRecords(page);
    await sizePage(page, 390);
    const ledgerMessage = ledger.locator(".hu-data-table-message");
    await expect(ledgerMessage).toHaveText("正在读取流水…");
    releaseLedger();
    await expect(ledgerMessage).toContainText("账本读取暂不可用");
    ledgerState = "empty";
    await ledgerMessage.getByRole("button", { name: "重试", exact: true }).click();
    await expect(ledgerMessage).toContainText("尚无账本流水");
    await expect(ledgerMessage.getByRole("button", { name: "记一笔", exact: true })).toBeEnabled();
    ledgerState = "normal";
    await sizePage(page, 1280);
    await page.reload();
    await engineReady(page);
    await openRecords(page);
    await sizePage(page, 390);
    await expect(ledger.getByRole("row").filter({ hasText: "核对收入" })).toBeVisible();
    await ledger.getByRole("button", { name: "筛选", exact: true }).click();
    const filter = page.getByRole("dialog", { name: "筛选流水", exact: true });
    await filter.getByLabel("搜索流水", { exact: true }).fill("必定无匹配");
    await filter.getByRole("button", { name: "完成", exact: true }).click();
    await expect(ledgerMessage).toContainText("没有匹配的流水");
    await ledgerMessage.getByRole("button", { name: "清除筛选", exact: true }).click();
    await expect(ledgerMessage).toHaveCount(0);
    await assertNarrowTable(ledger.getByRole("region", { name: "滚动查看流水明细" }), "金额", 114);
    await expect(ledger.getByRole("cell", { name: /42[.,]00/ })).toHaveCSS("text-align", "end");
  } finally {
    releaseRuns();
    releaseLedger();
    await close();
  }
});

test("T3 DataTable 199／200／201 阈值、滚底与焦点", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true, automations: true, tasks: true }));
  try {
    await engineReady(page);
    await sizePage(page, 1280);
    const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
    const created = PlanMutationResultSchema.parse(
      await call(page, "automations.plans.createUser", {
        actionId: DOMAIN_AUTOMATION_ACTIONS.terminal,
        target: { kind: "space", id: space!.id },
        trigger: { kind: "cron", expression: "0 0 1 1 *" },
        intent: "enabled",
        intentId: randomUUID(),
        params: { shell: process.platform === "win32" ? "powershell" : "sh", command: "echo table-receipt" },
      }),
    );
    if (created.outcome !== "completed") throw new Error(JSON.stringify(created));
    const { planId, title } = created.plan;
    await page.getByTestId("rail-module-automations").click();
    const opener = page.getByTestId("plan-directory").locator(`[data-plan-id="${planId}"]`).getByTestId("rule-row");
    await opener.click();
    const pane = page.getByTestId("plan-pane");
    const inspector = pane.getByTestId("rule-detail");
    await inspector.getByRole("button", { name: "批准此命令" }).click();
    await expect(inspector.getByRole("region", { name: "本机终端批准" })).toContainText("本机已批准此命令");
    await inspector.getByRole("button", { name: "立即运行", exact: true }).click();
    await page.getByRole("dialog", { name: "立即运行" }).getByRole("button", { name: "确认立即运行" }).click();
    const history = () =>
      call<{ occurrences: { occurrenceId: string; phase: string }[] }>(page, "automations.plans.history", {
        planId,
        limit: 10,
      });
    await expect.poll(history, { timeout: 20_000 }).toMatchObject({ occurrences: [{ phase: "acknowledged" }] });
    const { occurrenceId } = (await history()).occurrences[0]!;
    const receipt = OccurrenceDetailSchema.parse(
      await call(page, "automations.plans.readOccurrence", { occurrenceId }),
    );
    expect(receipt.effects).toMatchObject([{ domainRef: { kind: "homecli-session" } }]);
    await pane.getByRole("button", { name: "关闭详情", exact: true }).click();
    await expect(pane).toBeHidden();
    await expect(opener).toBeFocused();

    // The execution table merges up to 200 recent task dispatches with terminal history.
    const acceptedAt = new Date(Date.parse(receipt.occurrence.actualAt!) + 1).toISOString();
    const rows = Array.from({ length: 200 }, (_, index) =>
      taskRun(index, index < 199 ? `甲乙 ${index + 1}` : "甲二百", acceptedAt),
    );
    await page.route(rpc, async (route) => {
      if (route.request().postDataJSON()?.capability === "tasks.dispatch.recent")
        return route.fulfill({ json: { ok: true, data: rows } });
      await route.continue();
    });
    const automation = await openRuns(page);
    const region = automation.getByRole("region", { name: "滚动查看运行记录" });
    const table = region.getByRole("table");
    const search = automation.getByRole("textbox", { name: "筛选运行记录" });
    const records = table.getByTestId("run-row");
    await search.fill("甲乙");
    await expect(records).toHaveCount(199);
    await expect(region).not.toHaveAttribute("data-virtual");
    await search.fill("甲");
    await expect(records).toHaveCount(200);
    await expect(region).not.toHaveAttribute("data-virtual");
    await search.fill("");
    await expect(region).toHaveAttribute("data-virtual", "true");
    await expect(table).toHaveAttribute("aria-rowcount", "202");
    await expect.poll(() => records.count()).toBeLessThan(201);

    await records.first().focus();
    await page.keyboard.press("End");
    const tail = records.filter({ hasText: title });
    await expect(tail).toBeFocused();
    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    for (const [density, height] of [
      ["default", 36],
      ["compact", 32],
      ["touch", 44],
    ] as const) {
      await page.locator("html").evaluate((element, next) => element.setAttribute("data-density", next), density);
      const expected = coarse ? 44 : height;
      await expect(tail).toHaveCSS("height", `${expected}px`);
      await expect(table).toHaveCSS("--table-row-height", `${expected}px`);
      if (expected === 44)
        await expect(tail.getByRole("button", { name: `查看 ${title}`, exact: true })).toHaveCSS("height", "44px");
    }
    const head = table.getByRole("columnheader").first();
    const before = (await head.boundingBox())!.width;
    await region.focus();
    await region.press("F2");
    const handle = head.getByTestId("col-resizer");
    await expect(handle).toBeFocused();
    await handle.press("ArrowRight");
    await expect.poll(async () => (await head.boundingBox())!.width).toBeGreaterThan(before);
    await handle.press("Escape");
    await expect(region).toBeFocused();
    const box = (await handle.boundingBox())!;
    const keyboardWidth = (await head.boundingBox())!.width;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 46, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => (await head.boundingBox())!.width).toBeGreaterThan(keyboardWidth + 25);
    const top = await region.evaluate((element) => element.getBoundingClientRect().top);
    expect((await head.boundingBox())!.y - top).toBeLessThanOrEqual(1);
    const view = tail.getByRole("button", { name: `查看 ${title}`, exact: true });
    await view.click();
    const dialog = page.getByRole("dialog", { name: title, exact: true });
    const detail = dialog.getByTestId("occurrence-detail");
    await expect(detail).toHaveAttribute("data-operation-ref", receipt.occurrence.operationRef);
    await expect(detail.locator(`[data-effect-id="${receipt.effects[0]!.effectId}"]`)).toContainText("本机固定终端：");
    await page.keyboard.press("Escape");
    await expect(view).toBeFocused();
  } finally {
    await close();
  }
});

test("T3 Notes 阅读表对齐并保留编辑行为", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, "阅读表验收.md");
  const mixedPath = "/data/田野手记/离线采集资料/2026-12-04/要放进备份归档的非常长的文件名称.txt";
  try {
    writeFileSync(
      file,
      `# 观察记录\n\n沿堤北上记录。\n\n| 观察点 | 记录 | 确认 |\n| --- | --- | --- |\n| 东港北堤 | \`${mixedPath}\` | 已核对 |\n\n保持周边段落。\n`,
    );
    await engineReady(page);
    await sizePage(page, 1280);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    await treeItem(page, "阅读表验收").click();
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
    await expect(editor).toHaveAttribute("contenteditable", "true");
    const editCell = editor.getByRole("cell", { name: "东港北堤" });
    const editorPadding = await editCell.evaluate((cell) => getComputedStyle(cell).paddingInlineStart);
    await page.getByRole("tab", { name: "阅读", exact: true }).click();
    await expect(editor).toHaveAttribute("contenteditable", "false");
    const table = editor.getByRole("table");
    const first = table.getByRole("cell", { name: "东港北堤" });
    const last = table.getByRole("cell", { name: "已核对" });
    const entry = table.getByRole("cell").filter({ hasText: mixedPath });
    await expect(table).toHaveCSS("font-size", "14px");
    await expect(first).toHaveCSS("padding-inline-start", "0px");
    await expect(last).toHaveCSS("padding-inline-end", "0px");
    await expect(entry).toHaveCSS("padding-inline-start", "12px");
    await expect(entry).toHaveCSS("padding-block-start", "7.2px");
    await expect(table.getByRole("columnheader", { name: "记录" })).toHaveCSS("font-weight", "600");
    await expect(table.getByRole("columnheader", { name: "记录" })).toHaveCSS("padding-block-start", "8.8px");
    await sizePage(page, 390);
    await expect(entry.locator("code")).toHaveText(mixedPath);
    await expect(entry.locator("code")).toHaveCSS("overflow-wrap", "anywhere");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);

    await sizePage(page, 1280);
    await page.getByRole("tab", { name: "实时预览", exact: true }).click();
    await expect(editor).toHaveAttribute("contenteditable", "true");
    await expect(editCell).toHaveCSS("padding-inline-start", editorPadding);
    await editCell.click();
    await page.keyboard.press("End");
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send("Input.imeSetComposition", { text: "ce", selectionStart: 2, selectionEnd: 2 });
      await cdp.send("Input.insertText", { text: "复测" });
    } finally {
      await cdp.detach();
    }
    await expect(editor.getByRole("cell", { name: "东港北堤复测" })).toBeVisible();
    await page.keyboard.press("ControlOrMeta+s");
    await expect.poll(() => readFileSync(file, "utf8")).toContain("东港北堤复测");
    await expect(page.getByTestId("save-state")).toHaveText("已保存", { timeout: 10_000 });
    const tab = page.getByTestId("document-tabs").getByRole("tab", { name: "阅读表验收", exact: true });
    await tab.press("Delete");
    await expect(tab).toHaveCount(0);
    await treeItem(page, "阅读表验收").click();
    await expect(editor.getByRole("cell", { name: "东港北堤复测" })).toBeVisible();
    await expect(editor.getByRole("cell").filter({ hasText: mixedPath })).toBeVisible();
  } finally {
    await close();
  }
});
