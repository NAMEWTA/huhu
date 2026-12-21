import { chromium, expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { ledgerBusinessDate, ledgerBusinessDayRange } from "../../../packages/contracts/src/ledger.js";
import type { RecordsPage } from "../../../plugins/ledger/src/shared/entries.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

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
  const balances = () => call<{ book: { revision: string }; accounts: { id: string }[]; businessDate: string; zone: string }>(page, "ledger.accounts.list", { bookId });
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
    expect(pageData.rows.find((item) => item.title === "项目入账")).toMatchObject({ businessDate, record: { occurredAt } });
  } finally {
    await close();
  }
});
