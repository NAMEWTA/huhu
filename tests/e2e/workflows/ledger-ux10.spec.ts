import { chromium, expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { ledgerBusinessDate, ledgerBusinessDayRange } from "../../../packages/contracts/src/ledger.js";
import type { RecordsPage } from "../../../plugins/ledger/src/shared/entries.js";
import { openOwnedApp as openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady, waitForVaultSwitch } from "../knowledge/session-slow-bridge.js";

async function seedLedger(page: Page) {
  await engineReady(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "账本", exact: true }).first().click();
  await page.getByRole("button", { name: "创建第一个账本", exact: true }).click();
  const create = page.getByRole("dialog", { name: "新建账本", exact: true });
  await create.getByLabel("账本名称").fill("交付验收账本");
  await create.getByLabel("默认币种").selectOption("TWD");
  await create.getByLabel("首个资金账户").fill("银行");
  await create.getByRole("button", { name: "创建账本", exact: true }).click();
  await expect(create).toBeHidden();

  const { activeBookId: bookId } = await call<{ activeBookId: string }>(page, "ledger.books.list", {});
  const balances = () =>
    call<{ book: { revision: string }; accounts: { id: string }[]; businessDate: string; zone: string }>(
      page,
      "ledger.accounts.list",
      { bookId },
    );
  const first = await balances();
  const occurredAt = ledgerBusinessDayRange(first.businessDate, first.zone).from;
  for (const [title, amountMinor, type] of [
    ["项目入账", "2500", "income"],
    ["零钞支出", "123", "expense"],
  ] as const) {
    const { book } = await balances();
    await call(page, "ledger.records.create", {
      bookId,
      expectedRevision: book.revision,
      intentKey: randomUUID(),
      title,
      record: {
        accountId: first.accounts[0]!.id,
        currency: "TWD",
        amountMinor,
        type,
        occurredAt,
        payee: null,
        memo: null,
        categoryId: null,
        tagIds: [],
        attachmentIds: [],
      },
    });
  }
  return { bookId, day: first.businessDate, occurredAt };
}
test("账本即时筛选、流水撤销和独立 Web 报表下钻", async () => {
  test.setTimeout(120_000);
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    const { bookId } = await seedLedger(page);

    await page.getByTestId("ledger-nav-records").click();
    const ledger = page.getByTestId("ledger-module");
    const records = ledger.getByRole("table", { name: "流水明细", exact: true });
    await expect(records.getByRole("cell", { name: "零钞支出", exact: true })).toBeVisible();
    const filters = ledger.getByRole("button", { name: /^更多筛选/ });
    await filters.click();
    const panel = page.getByRole("dialog", { name: "更多筛选" });
    await panel.getByLabel("最小金额").fill("10");
    await page.keyboard.press("Escape");
    await expect(filters).toBeFocused();
    await filters.press("Enter");
    await expect(panel.getByLabel("最小金额")).toHaveValue("10");
    await page.keyboard.press("Escape");
    await expect(records.getByRole("cell", { name: "零钞支出", exact: true })).toHaveCount(0);
    await expect(records.getByRole("cell", { name: "项目入账", exact: true })).toBeVisible();
    await ledger.getByLabel("搜索流水", { exact: true }).fill("项目");

    const more = ledger.getByRole("button", { name: "项目入账的更多操作", exact: true }).first();
    await more.press("Enter");
    const actions = page.getByRole("menu", { name: "项目入账的更多操作", exact: true });
    await actions.getByRole("menuitem", { name: "复制", exact: true }).click();
    const rows = () => call<RecordsPage>(page, "ledger.records.list", { bookId });
    await expect.poll(async () => (await rows()).total).toBe(3);
    await page.getByRole("button", { name: "撤销", exact: true }).click();
    await expect.poll(async () => (await rows()).total).toBe(2);

    await ledger.getByRole("button", { name: "清除筛选", exact: true }).click();
    const smallExpense = records.getByRole("cell", { name: "零钞支出", exact: true });
    const expenseActions = ledger.getByRole("button", { name: "零钞支出的更多操作", exact: true });
    const expenseMenu = page.getByRole("menu", { name: "零钞支出的更多操作", exact: true });
    await expenseActions.click();
    await expenseMenu.getByRole("menuitem", { name: "删除流水", exact: true }).click();
    await expect(smallExpense).toHaveCount(0);
    await page.getByRole("button", { name: "撤销", exact: true }).click();
    await expect(smallExpense).toBeVisible();
    await expenseActions.click();
    await expenseMenu.getByRole("menuitem", { name: "删除流水", exact: true }).click();
    await expect.poll(async () => (await rows()).total, { timeout: 12_000 }).toBe(1);

    const { link } = await createWebAccess(page, await startLocalHost(page), "账本报表验收");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
      await connectWebWorkbench(web, link);
      await web.getByRole("button", { name: "账本", exact: true }).first().click();
      await web.getByTestId("ledger-nav-reports").click();
      const chart = web.getByRole("button", { name: /^月度趋势数据/ });
      await expect(web.getByTestId("ledger-chart-monthly-trend")).toHaveCount(0);
      await expect(chart).toBeVisible();
      const income = web.getByRole("button", { name: /期间收入.*查看流水/ });
      await income.press("Enter");
      const drill = web.getByRole("dialog", { name: "收入明细", exact: true });
      await expect(drill.getByRole("row").filter({ hasText: "项目入账" })).toContainText("TWD +25.00");
      await drill.getByRole("button", { name: "关闭", exact: true }).press("Enter");
      await expect(drill).toBeHidden();
      await expect(income).toBeFocused();
      await expect(chart).toBeVisible();
    } finally {
      await browser.close();
    }
  } finally {
    await close();
  }
});

async function startSingleDelete(page: Page) {
  const { bookId } = await seedLedger(page);
  await page.getByTestId("ledger-nav-records").click();
  const rows = () => call<RecordsPage>(page, "ledger.records.list", { bookId });
  const before = await rows();
  const original = before.rows.find((row) => row.title === "零钞支出")!;
  const menu = "零钞支出的更多操作";
  const trigger = page.getByRole("button", { name: menu, exact: true });
  await trigger.click();
  await page.getByRole("menu", { name: menu }).getByRole("menuitem", { name: "删除流水", exact: true }).click();
  await expect(trigger).toHaveCount(0);
  return { bookId, rows, before, original };
}

const pendingDialog = (page: Page) => page.getByRole("dialog", { name: "离开前处理待删除的流水" });

async function settleForCleanup(page: Page) {
  if (page.isClosed()) return;
  const undoLeave = pendingDialog(page).getByRole("button", { name: "撤销删除并离开" });
  if (await undoLeave.isVisible()) await undoLeave.click().catch(() => {});
  const undo = page.getByRole("button", { name: "撤销", exact: true });
  if (await undo.isVisible()) await undo.click().catch(() => {});
}

test("流水单删后立即切到知识库，第 4 秒撤销仍保留原版本", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true, notes: true }));
  try {
    let confirmations = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        request.url().endsWith("/api/v1/call") &&
        request.postDataJSON()?.capability === "ledger.records.confirmBatch"
      )
        confirmations++;
    });
    const { rows, before } = await startSingleDelete(page);
    // Start measuring after the row disappears so this crosses the original deadline.
    const afterDeadline = await page.evaluate(() => performance.now() + 5200);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await expect(page.getByTestId("notes-module")).toBeVisible();
    await expect(page.getByText("待删除 1 笔流水", { exact: true })).toBeVisible();
    expect(await rows()).toEqual(before);
    await expect(page.getByText("1 秒后删除", { exact: true })).toBeVisible({ timeout: 6000 });
    await page.getByRole("button", { name: "撤销", exact: true }).press("Enter");
    await page.getByRole("button", { name: "账本", exact: true }).first().click();
    await page.getByTestId("ledger-nav-records").click();
    await expect(page.getByRole("cell", { name: "零钞支出", exact: true })).toBeVisible();
    await page.waitForFunction((deadline) => performance.now() >= deadline, afterDeadline);
    expect(await rows()).toEqual(before);
    expect(confirmations).toBe(0);
  } finally {
    await settleForCleanup(page);
    await close();
  }
});

test("流水单删后切到首页，到期仅删除原流水", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    const { rows, before, original } = await startSingleDelete(page);
    await page.getByRole("button", { name: "huhu workbench 首页", exact: true }).click();
    await expect(page.getByTestId("home-dashboard")).toBeVisible();
    await expect(page.getByRole("button", { name: "撤销", exact: true })).toBeVisible();
    expect(await rows()).toEqual(before);
    await expect
      .poll(async () => (await rows()).rows, { timeout: 12000 })
      .toEqual(before.rows.filter((row) => row.record.id !== original.record.id));
  } finally {
    await settleForCleanup(page);
    await close();
  }
});

test("跨页待删期间流水被外部更新，拒绝删除并保留新版本", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    const { bookId, rows, before, original } = await startSingleDelete(page);
    await page.getByRole("button", { name: "huhu workbench 首页", exact: true }).click();
    const { id, revision, bookId: _book, ...record } = original.record;
    await call(page, "ledger.records.update", {
      bookId,
      expectedRevision: before.book.revision,
      recordId: id,
      recordRevision: revision,
      title: "已更新的支出",
      record: { ...record, memo: "外部修订" },
    });
    const changed = await rows();
    expect(changed.rows.find((row) => row.record.id === id)?.record.revision).not.toBe(revision);
    await expect(page.getByText(/已拒绝删除并保留最新版本/)).toBeVisible({ timeout: 12000 });
    expect(await rows()).toEqual(changed);
    await page.getByRole("button", { name: "账本", exact: true }).first().click();
    await page.getByTestId("ledger-nav-records").click();
    await expect(page.getByRole("cell", { name: "已更新的支出", exact: true })).toBeVisible();
  } finally {
    await settleForCleanup(page);
    await close();
  }
});

test("切库前取消离开后继续倒计时，再撤销删除并切库，返回原库版本不变", async () => {
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ ledger: true }));
  const next = await mkdtemp(path.join(tmpdir(), "huhu-ledger-switch-"));
  try {
    await app.evaluate(({ dialog }, target) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] });
    }, next);
    const { before, rows } = await startSingleDelete(page);
    const dialog = pendingDialog(page);
    const switchVault = async () => {
      await page.getByRole("button", { name: "切换资料库", exact: true }).click();
      await page.getByTestId("vault-open-other").click();
      await expect(dialog).toBeVisible();
    };
    await switchVault();
    await expect(dialog.getByRole("button", { name: "取消离开" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "撤销", exact: true })).toBeVisible();
    expect(await rows()).toEqual(before);
    await switchVault();
    await dialog.getByRole("button", { name: "撤销删除并离开" }).click();
    await waitForVaultSwitch(page, next);
    await expect(page.getByText("待删除 1 笔流水", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "切换资料库", exact: true }).click();
    await page
      .getByTestId("vault-recent-item")
      .filter({ hasText: path.basename(vault) })
      .click();
    await waitForVaultSwitch(page, vault);
    await expect.poll(rows).toEqual(before);
  } finally {
    await settleForCleanup(page);
    await close();
    await rm(next, { recursive: true, force: true });
  }
});

test("关窗时立即删除并离开，关闭后仅原流水已删除", async () => {
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    const { bookId, before, original } = await startSingleDelete(page);
    await page.getByRole("button", { name: "huhu workbench 首页", exact: true }).click();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
    const dialog = pendingDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "撤销删除并离开" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "取消离开" })).toBeFocused();
    await Promise.all([page.waitForEvent("close"), dialog.getByRole("button", { name: "立即删除并离开" }).click()]);
    const saved = JSON.parse(
      await readFile(path.join(vault, ".huhu", "ledger", "books", bookId, "state.json"), "utf8"),
    );
    expect(saved.records).toEqual(
      before.rows.filter((row) => row.record.id !== original.record.id).map((row) => row.record),
    );
  } finally {
    await settleForCleanup(page);
    await close();
  }
});

test("报表按业务日展开，切换资料库时区后同一笔流水按新时区显示", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    const { bookId, day, occurredAt } = await seedLedger(page);
    await page.getByTestId("ledger-nav-reports").click();
    const reports = page.getByTestId("ledger-module");
    for (const [label, caption] of [
      ["每日收支数据", "有流水的业务日期"],
      ["收入账户分布数据", "收入账户分布"],
      ["支出账户分布数据", "支出账户分布"],
      ["月度趋势数据", "月度趋势数据"],
      ["分类趋势数据", "分类趋势数据"],
      ["账户余额曲线数据", "账户余额曲线数据"],
      ["资产净值曲线数据", "资产净值曲线数据"],
    ] as const) {
      const toggle = reports.getByRole("button", { name: new RegExp("^" + label) });
      const table = reports.getByRole("table", { name: caption, exact: true });
      await toggle.press("Enter");
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(table).toBeVisible();
      if (label === "每日收支数据") {
        const row = table.getByRole("row").filter({ hasText: day });
        await expect(row).toContainText("25.00");
        await expect(row).toContainText("1.23");
      }
      await toggle.press("Space");
      await expect(table).toBeHidden();
    }
    const zone = "Pacific/Honolulu";
    const businessDate = ledgerBusinessDate(occurredAt, zone);
    await call(page, "settings.update", { patch: { dateTime: { zone } } });
    await page.reload();
    await engineReady(page);
    await page.getByRole("button", { name: "账本", exact: true }).first().click();
    await page.getByTestId("ledger-nav-records").click();
    const row = reports.getByRole("row").filter({ hasText: "项目入账" });
    await expect(row.getByRole("cell", { name: businessDate, exact: true })).toBeVisible();
    const pageData = await call<RecordsPage>(page, "ledger.records.list", { bookId });
    expect(pageData.rows.find((item) => item.title === "项目入账")).toMatchObject({
      businessDate,
      record: { occurredAt },
    });
  } finally {
    await close();
  }
});
