import type { PlanDetailSchema, PluginStatus } from "@huhu/contracts";
import type { z } from "zod";
import { createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { calendarTrigger, fillDate } from "../helpers/date-fields.js";
import { randomUUID } from "node:crypto";
import { ledgerBusinessDayRange, type LedgerRecord } from "../../../packages/contracts/src/ledger.js";
import type { BookList } from "../../../plugins/ledger/src/shared/books.js";
import type { RecordsPage } from "../../../plugins/ledger/src/shared/entries.js";
import type { Loan, LoanHistory } from "../../../plugins/ledger/src/shared/loans.js";
import {
  _electron as electron,
  chromium,
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { openOwnedApp as openApp, root, rmTree, USER_DATA_ARG, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function enterLedger(page: Page) {
  await page.getByRole("button", { name: "账本", exact: true }).first().click();
  const ledger = page.getByTestId("ledger-module");
  await expect(ledger).toBeVisible();
  return ledger;
}

async function recordMenu(page: Page, ledger: Locator, title: string, action: string) {
  await ledger.getByRole("button", { name: `${title}的更多操作`, exact: true }).click();
  await page
    .getByRole("menu", { name: `${title}的更多操作`, exact: true })
    .getByRole("menuitem", { name: action, exact: true })
    .click();
}

function activeLedgerSection(page: Page) {
  return page.getByTestId("ledger-module").locator('.ledger-sections > [data-layer="active"]');
}

function recordEntryButton(page: Page) {
  return activeLedgerSection(page).locator(".hu-page-head").getByRole("button", { name: "记一笔", exact: true });
}

async function openBudgetsFromDrawer(page: Page) {
  const trigger = page.getByTestId("section-nav-button");
  await trigger.click();
  const drawer = page.getByTestId("section-nav-drawer");
  await drawer.getByTestId("ledger-nav-budgets").click();
  await expect(drawer).toHaveCount(0);
  await expect(trigger).toBeFocused();
}

async function createBook(page: Page, name: string, account: string, currency = "TWD") {
  const dialog = page.getByRole("dialog", { name: "新建账本" });
  await expect(dialog.getByLabel("账本名称")).toBeFocused();
  await dialog.getByLabel("账本名称").fill(name);
  await dialog.getByLabel("默认币种").selectOption(currency);
  await expect(dialog.getByLabel("业务时区")).toHaveCount(0);
  await dialog.getByLabel("首个资金账户").fill(account);
  await dialog.getByRole("button", { name: "创建账本", exact: true }).click();
  await expect(dialog).toBeHidden();
}

function launch(vault: string) {
  return electron.launch({ args: [root, "--no-sandbox", USER_DATA_ARG], env: { ...process.env, HUHU_VAULT: vault } });
}

/** These journeys deliberately exercise Taipei business-midnight, not runner-local time. */
async function setTaipeiFixtureZone(page: Page) {
  await call(page, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
  expect(await call(page, "settings.get", {})).toMatchObject({ dateTime: { zone: "Asia/Taipei" } });
}

async function inviteWorkbench(desktop: Page) {
  await engineReady(desktop);
  const { link } = await createWebAccess(desktop, await startLocalHost(desktop), "账本浏览器");
  return link;
}

test("账户优先 · 在一本账里管理现金、银行卡和微信，从微信账户记账并回读", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    await engineReady(page);
    await enterLedger(page);
    const ledger = activeLedgerSection(page);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    const create = page.getByRole("dialog", { name: "新建账本" });
    await expect(create.getByLabel("账本名称")).toHaveValue("个人账本");
    await create.getByLabel("首个资金账户").fill("随身现金");
    await create.getByLabel("账户类型", { exact: true }).selectOption("cash");
    await create.getByRole("button", { name: "创建账本", exact: true }).click();
    await expect(create).toBeHidden();
    const add = ledger.getByRole("button", { name: "新增账户", exact: true });
    const account = page.getByRole("dialog", { name: "新增资金账户" });
    for (const [name, type, balance] of [
      ["工资卡", "bank", "12000"],
      ["微信", "wallet", "88.50"],
    ] as const) {
      await add.press("Enter");
      await expect(account.getByLabel("自定义账户类型", { exact: true })).toHaveCount(0);
      await expect(account.getByLabel("银行", { exact: true })).toHaveCount(0);
      await account.getByLabel("账户名称").fill(name);
      await account.getByLabel("账户类型", { exact: true }).selectOption(type);
      const save = account.getByRole("button", { name: "保存账户" });
      if (type === "wallet") {
        await account.getByLabel("期初余额").fill("1.234");
        await save.click();
        await expect(account.getByLabel("账户名称")).toHaveValue(name);
        await expect(account.getByRole("alert")).toBeVisible();
      }
      await account.getByLabel("期初余额").fill(balance);
      await save.click();
      await expect(account).toBeHidden();
      await expect(ledger.getByRole("button", { name: new RegExp(name) })).toBeVisible();
    }
    const wallet = ledger.getByRole("button", { name: /微信.*电子钱包/ });
    await expect(wallet).toContainText("CNY 88.50");
    await expect(ledger.getByRole("button", { name: /当前账户合计/ })).toHaveAccessibleName(/12,088.50/);
    await wallet.press("Enter");
    await expect(ledger.getByRole("heading", { name: "流水", level: 1 })).toBeVisible();
    await recordEntryButton(page).click();
    const entry = page.getByRole("dialog", { name: "记一笔" });
    await expect(entry.getByLabel("资金账户").locator("option:checked")).toHaveText("微信 · CNY");
    await entry.getByLabel("交易类型").selectOption("transfer");
    await expect(entry.getByLabel("转入账户").locator("option").filter({ hasText: "微信 · CNY" })).toHaveCount(0);
    await entry.getByLabel("转入账户").selectOption({ label: "工资卡 · CNY" });
    await entry.getByLabel("转出账户").selectOption({ label: "工资卡 · CNY" });
    await expect(entry.getByLabel("转入账户")).toHaveValue("");
    await entry.getByLabel("转出账户").selectOption({ label: "微信 · CNY" });
    await entry.getByLabel("交易类型").selectOption("expense");
    await entry.getByLabel("事项").fill("午餐");
    await entry.getByLabel("金额", { exact: true }).fill("8.50");
    await entry.getByRole("button", { name: "保存流水" }).click();
    await expect(entry).toBeHidden();
    await page.getByTestId("ledger-nav-overview").click();
    await expect(wallet).toContainText("CNY 80.00");
    await expect(ledger.getByRole("button", { name: /午餐.*微信/ })).toContainText("-8.50");
    await ledger.getByRole("button", { name: /未分类.*1 笔/ }).press("Enter");
    await expect(page.getByRole("dialog")).toContainText("午餐");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await engineReady(page);
    await enterLedger(page);
    await expect(wallet).toContainText("CNY 80.00");
    const books = await call<BookList>(page, "ledger.books.list", {});
    expect(books.books).toHaveLength(1);
    expect(await call(page, "ledger.accounts.list", { bookId: books.activeBookId })).toMatchObject({
      accounts: expect.arrayContaining([
        expect.objectContaining({ name: "随身现金", type: "cash" }),
        expect.objectContaining({ name: "工资卡", type: "bank", balanceMinor: "1200000" }),
        expect.objectContaining({ name: "微信", type: "wallet", balanceMinor: "8000" }),
      ]),
    });
    await ledger.getByRole("button", { name: "管理账户" }).click();
    await ledger.getByRole("button", { name: "新增字典条目" }).click();
    const dictionary = page.getByRole("dialog", { name: "编辑分类与标签" });
    await dictionary.getByLabel("字典类别").selectOption("bank");
    await dictionary.getByLabel("字典名称").fill("示例银行");
    await dictionary.getByRole("button", { name: "保存字典条目" }).click();
    await expect(dictionary).toBeHidden();
    const editAccount = page.getByRole("dialog", { name: "编辑资金账户" });
    const editCard = ledger.getByRole("button", { name: "编辑账户 工资卡" });
    await editCard.click();
    await editAccount.getByLabel("银行", { exact: true }).selectOption({ label: "示例银行" });
    await editAccount.getByRole("button", { name: "保存账户" }).click();
    await expect(editAccount).toBeHidden();
    await editCard.click();
    await expect(editAccount.getByLabel("银行", { exact: true }).locator("option:checked")).toHaveText("示例银行");
    await page.keyboard.press("Escape");
    await expect(editAccount).toBeHidden();
    await page.getByTestId("ledger-nav-books").click();
    await ledger.getByRole("button", { name: "新建账本", exact: true }).click();
    await expect(create.getByLabel("账本名称")).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(ledger.getByLabel("当前账本")).toHaveValue(books.activeBookId!);
  } finally {
    await close();
  }
});

test("L1 桌面创建两本账，重开 Vault 后保留选择和删除预览", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-ledger-e2e-"));
  const vault = path.join(sandbox, "vault");
  mkdirSync(vault);
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  try {
    seedPluginPreferences(vault, { ledger: true });
    app = await launch(vault);
    let page = await app.firstWindow();
    await engineReady(page);
    let ledger = await enterLedger(page);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "日常记账", "银行");
    await ledger.getByLabel("当前账本").selectOption({ label: "＋ 新建账本" });
    await createBook(page, "差旅", "钱包");
    await ledger.getByLabel("当前账本").selectOption({ label: "日常记账" });
    await expect(ledger.getByLabel("当前账本").locator("option:checked")).toHaveText("日常记账");
    await app.close();

    app = await launch(vault);
    page = await app.firstWindow();
    await engineReady(page);
    ledger = await enterLedger(page);
    await expect(ledger.getByLabel("当前账本").locator("option:checked")).toHaveText("日常记账");
    await expect(ledger.getByLabel("当前账本").locator("option")).toHaveText([
      "选择账本",
      "日常记账",
      "差旅",
      "＋ 新建账本",
    ]);
    await page.getByRole("button", { name: "账本设置", exact: true }).click();
    await ledger.getByRole("article").filter({ hasText: "差旅" }).getByRole("button", { name: "预览删除" }).click();
    const remove = page.getByRole("dialog", { name: "删除账本" });
    await expect(remove).toContainText("1 个账户、0 笔流水");
    await expect(remove.getByRole("button", { name: "取消" })).toBeFocused();
    await expect(remove.getByRole("button", { name: "确认删除" })).toBeDisabled();
  } finally {
    await app?.close().catch(() => undefined);
    rmTree(sandbox);
  }
});

test("L1 独立 Web 工作台建账，桌面打开同一 Vault 的账本", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-ledger-web-e2e-"));
  const vault = path.join(sandbox, "vault");
  mkdirSync(vault);
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  let browser: Browser | undefined;
  try {
    seedPluginPreferences(vault, { ledger: true });
    app = await launch(vault);
    const desktop = await app.firstWindow();
    const link = await inviteWorkbench(desktop);
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(link);
    const ledger = await enterLedger(page);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "Web 账本", "资金账户");
    await expect(ledger.getByRole("combobox", { name: "当前账本" }).locator("option:checked")).toHaveText("Web 账本");
    await expect(
      (await enterLedger(desktop)).getByRole("combobox", { name: "当前账本" }).locator("option:checked"),
    ).toHaveText("Web 账本");
  } finally {
    await browser?.close().catch(() => undefined);
    await app?.close().catch(() => undefined);
    rmTree(sandbox);
  }
});

test("L3 独立 Web 导入四种账单、保留真实重复消费并导出筛选结果", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-ledger-import-e2e-"));
  const vault = path.join(sandbox, "vault");
  mkdirSync(vault);
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  let browser: Browser | undefined;
  try {
    seedPluginPreferences(vault, { ledger: true });
    app = await launch(vault);
    const link = await inviteWorkbench(await app.firstWindow());
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(link);
    const ledger = await enterLedger(page);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "导入账本", "银行", "CNY");
    await page.getByTestId("ledger-nav-accounts").click();
    for (const name of ["微信", "花呗"]) {
      await ledger.getByRole("button", { name: "新增账户" }).click();
      const account = page.getByRole("dialog", { name: "新增资金账户" });
      await account.getByLabel("账户名称").fill(name);
      await account.getByRole("button", { name: "保存账户" }).click();
      await expect(account).toBeHidden();
    }
    await page.getByTestId("ledger-nav-records").click();
    const selectBill = async (source: string, fileName: string) => {
      await ledger.getByRole("button", { name: "导入账单", exact: true }).click();
      const wizard = page.getByRole("dialog", { name: "导入账单" });
      await expect(wizard.locator(".hu-step-flow")).toHaveCSS("display", "grid");
      const steps = wizard.locator(".hu-step-flow-steps");
      await expect(steps).toHaveAttribute("data-compact", "true");
      await expect(steps).toHaveCSS("display", "grid");
      await expect(steps).toHaveCSS("grid-auto-flow", "column");
      await expect(steps.locator(":scope > li")).toHaveCount(4);
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"),
        wizard.getByRole("button", { name: "选择文件", exact: true }).press("Enter"),
      ]);
      await chooser.setFiles(path.resolve(import.meta.dirname, "../../fixtures/ledger", fileName));
      await expect(wizard.getByLabel("账单来源", { exact: true })).toHaveValue(source);
      await wizard.getByRole("button", { name: "预览账单", exact: true }).click();
      await expect(wizard.getByRole("heading", { name: "核对账单" })).toBeFocused();
      return wizard;
    };
    for (const [source, name, count] of [
      ["alipay", "alipay.csv", 2],
      ["jd", "jd-gbk.csv", 1],
      ["wechat", "wechat.xlsx", 2],
    ] as const) {
      const pane = await selectBill(source, name);
      await expect(pane.getByRole("status")).toContainText("可导入");
      await pane.getByRole("button", { name: "确认导入" }).click();
      await expect(pane.getByRole("status")).toHaveText(`已导入 ${count} 笔流水。`);
      await pane.getByRole("button", { name: "完成" }).click();
    }
    let pane = await selectBill("csv", "generic.csv");
    await pane.getByRole("button", { name: "取消导入" }).click();
    await expect(ledger.getByRole("status").filter({ hasText: /^5 笔$/ })).toBeVisible();
    pane = await selectBill("csv", "generic.csv");
    await pane.getByRole("button", { name: "处理第 5 行" }).click();
    await pane.getByLabel("跳过此行").check();
    await pane.getByRole("button", { name: "应用处理" }).click();
    await expect(pane.getByRole("status")).toContainText("1 跳过");
    await pane.getByRole("button", { name: "返回修改文件来源" }).click();
    await expect(pane.getByRole("button", { name: "选择文件", exact: true })).toBeFocused();
    await pane.getByRole("button", { name: "返回核对" }).click();
    await expect(pane.getByRole("status")).toContainText("1 跳过");
    const checked = pane.getByRole("checkbox", { name: "导入第 4 行" });
    const readyBefore = await checked.isChecked();
    await pane.getByRole("button", { name: "处理第 3 行" }).click();
    // 第 3 步返回第 2 步：已核对的行与勾选原样保留，没有重新读取账单。
    await expect(pane.getByRole("heading", { name: "处理账单行" })).toBeFocused();
    await pane.getByRole("button", { name: "返回核对" }).click();
    await expect(pane.getByRole("heading", { name: "核对账单" })).toBeFocused();
    expect(await checked.isChecked()).toBe(readyBefore);
    await pane.getByRole("button", { name: "处理第 3 行" }).click();
    await pane.getByLabel("资金账户", { exact: true }).selectOption({ label: "银行" });
    await pane.getByLabel("保存所选账户和分类映射").check();
    await pane.getByRole("button", { name: "应用处理" }).click();
    await expect(pane.getByRole("status")).toContainText("1 疑似重复");
    await expect(pane.getByRole("status")).toContainText("1 跳过");
    const failCancel = async (route: Route) => {
      if (route.request().method() === "POST" && route.request().postDataJSON()?.capability === "ledger.imports.cancel")
        await route.abort();
      else await route.continue();
    };
    await page.route("**/api/v1/call", failCancel);
    await pane.getByRole("button", { name: "取消导入" }).click();
    await expect(pane.getByRole("alert")).toBeVisible();
    await expect(pane.getByRole("status")).toContainText("1 跳过");
    await page.unroute("**/api/v1/call", failCancel);
    await pane.getByRole("checkbox", { name: "导入第 4 行" }).check();
    await pane.getByRole("button", { name: "确认导入" }).click();
    await expect(pane.getByRole("status")).toHaveText("已导入 2 笔流水。");
    await pane.getByRole("button", { name: "完成" }).click();
    await expect(page.locator("dialog:modal")).toHaveCount(0);
    await ledger.getByLabel("搜索流水").fill("文具");
    await expect(ledger.getByRole("status").filter({ hasText: /^2 笔$/ })).toBeVisible();
    await expect(ledger.getByRole("cell", { name: "文具", exact: true })).toHaveCount(2);
    const rowIds = await ledger
      .getByRole("table", { name: "流水明细", exact: true })
      .locator("tr[data-row-key]")
      .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-row-key")));
    expect(new Set(rowIds).size).toBe(2);
    const downloaded = page.waitForEvent("download");
    await ledger.getByRole("button", { name: "导出筛选 CSV" }).click();
    const csv = readFileSync((await (await downloaded).path())!, "utf8");
    expect(
      csv
        .trimEnd()
        .split("\n")
        .slice(1)
        .map((line) => line.split(",")[0]),
    ).toEqual(rowIds);
    expect(csv.match(/文具/g)).toHaveLength(2);
    expect(csv).not.toContain("测试京东退款");
  } finally {
    await browser?.close().catch(() => undefined);
    await app?.close().catch(() => undefined);
    rmTree(sandbox);
  }
});

test("L2 收入、支出与转账得到 95/125，带凭证流水重开后可编辑", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-ledger-entries-e2e-"));
  const vault = path.join(sandbox, "vault");
  mkdirSync(vault);
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  try {
    seedPluginPreferences(vault, { ledger: true });
    app = await launch(vault);
    let page = await app.firstWindow();
    await engineReady(page);
    let ledger = await enterLedger(page);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "闭环账本", "银行");
    await page.getByTestId("ledger-nav-accounts").click();
    await ledger.getByRole("button", { name: "校准余额 银行" }).click();
    const calibration = page.getByRole("dialog", { name: "校准余额" });
    await calibration.getByLabel("日初校准余额").fill("100");
    await calibration.getByRole("button", { name: "预览校准" }).click();
    await expect(calibration).toContainText("TWD 100.00");
    await calibration.getByRole("button", { name: "确认校准" }).click();
    await expect(calibration).toBeHidden();

    await ledger.getByRole("button", { name: "新增账户" }).click();
    const account = page.getByRole("dialog", { name: "新增资金账户" });
    await account.getByLabel("账户名称").fill("钱包");
    await account.getByLabel("账户类型", { exact: true }).selectOption("wallet");
    await account.getByLabel("期初余额").fill("100");
    await account.getByRole("button", { name: "保存账户" }).click();
    await expect(account).toBeHidden();
    await page.getByTestId("ledger-nav-records").click();

    for (const [type, title, amount] of [
      ["income", "收入", "30"],
      ["expense", "支出", "10"],
      ["transfer", "转账", "25"],
    ] as const) {
      await recordEntryButton(page).click();
      const entry = page.getByRole("dialog", { name: "记一笔" });
      await entry.getByLabel("事项").fill(title);
      await entry.getByLabel("交易类型").selectOption(type);
      await entry.getByLabel(type === "transfer" ? "转出账户" : "资金账户").selectOption({ label: "银行 · TWD" });
      if (type === "transfer") await entry.getByLabel("转入账户").selectOption({ label: "钱包 · TWD" });
      const field = entry.getByLabel("金额", { exact: true });
      await expect(field).toHaveCSS("font-variant-numeric", "tabular-nums");
      await field.fill(amount);
      await entry.getByRole("button", { name: "保存流水" }).click();
      await expect(entry).toBeHidden();
    }
    const summary = ledger.getByRole("list", { name: "筛选汇总" });
    await expect(summary).toContainText("收入 TWD 30.00");
    await expect(summary).toContainText("支出 TWD 10.00");
    await recordMenu(page, ledger, "支出", "票据附件");
    const receipts = page.getByRole("dialog", { name: "流水凭证" });
    await receipts.getByLabel("选择凭证文件").setInputFiles({
      name: "receipt.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("账本验收凭证"),
    });
    await receipts.getByRole("button", { name: "上传凭证" }).click();
    await expect(receipts.getByRole("button", { name: "下载 receipt.txt" })).toBeVisible();
    await receipts.getByRole("button", { name: "完成" }).click();
    await page.getByTestId("ledger-nav-accounts").click();
    const balances = ledger.getByRole("table", { name: "资金账户" });
    await expect(
      balances.getByRole("row").filter({ has: page.getByRole("cell", { name: "银行", exact: true }) }),
    ).toContainText("TWD 95.00");
    await expect(
      balances.getByRole("row").filter({ has: page.getByRole("cell", { name: "钱包", exact: true }) }),
    ).toContainText("TWD 125.00");
    await app.close();

    app = await launch(vault);
    page = await app.firstWindow();
    await engineReady(page);
    ledger = await enterLedger(page);
    await page.getByTestId("ledger-nav-records").click();
    await ledger.getByRole("button", { name: "编辑 支出" }).click();
    const edit = page.getByRole("dialog", { name: "编辑流水" });
    await edit.getByLabel("事项").fill("重开后编辑");
    await edit.getByRole("button", { name: "保存流水" }).click();
    await expect(edit).toBeHidden();
    await recordMenu(page, ledger, "重开后编辑", "票据附件");
    await expect(
      page.getByRole("dialog", { name: "流水凭证" }).getByRole("button", { name: "下载 receipt.txt" }),
    ).toBeVisible();
  } finally {
    await app?.close().catch(() => undefined);
    rmTree(sandbox);
  }
});

test("L4 跨账户平账保持资金余额，撤销后恢复统计并可预览合并重复流水", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-ledger-reconcile-e2e-"));
  const vault = path.join(sandbox, "vault");
  mkdirSync(vault);
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  try {
    seedPluginPreferences(vault, { ledger: true });
    app = await launch(vault);
    const page = await app.firstWindow();
    await engineReady(page);
    const ledger = await enterLedger(page);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "对账账本", "银行", "CNY");
    await page.getByTestId("ledger-nav-accounts").click();
    await ledger.getByRole("button", { name: "新增账户" }).click();
    const account = page.getByRole("dialog", { name: "新增资金账户" });
    await account.getByLabel("账户名称").fill("钱包");
    await account.getByRole("button", { name: "保存账户" }).click();
    await expect(account).toBeHidden();
    const recordsTab = page.getByTestId("ledger-nav-records");
    await recordsTab.click();
    const add = async (title: string, type: "income" | "expense", amount: string, name: string) => {
      await recordEntryButton(page).click();
      const entry = page.getByRole("dialog", { name: "记一笔" });
      await entry.getByLabel("事项").fill(title);
      await entry.getByLabel("交易类型").selectOption(type);
      await entry.getByLabel("资金账户").selectOption({ label: name + " · CNY" });
      await entry.getByLabel("金额", { exact: true }).fill(amount);
      await entry.getByRole("button", { name: "保存流水" }).click();
      await expect(entry).toBeHidden();
    };
    await add("原支出", "expense", "100", "银行");
    await add("退款 60", "income", "60", "钱包");
    await add("退款 40", "income", "40", "钱包");
    const sums = ledger.getByRole("list", { name: "筛选汇总" });
    await expect(sums).toContainText("收入 CNY 100.00");
    await expect(sums).toContainText("支出 CNY 100.00");
    await recordMenu(page, ledger, "原支出", "平账");
    const offset = page.getByRole("dialog", { name: "流水平账" });
    await offset.getByRole("button", { name: "查找候选" }).click();
    await offset.getByRole("button", { name: "选择平账组" }).click();
    await offset.getByRole("button", { name: "预览确认" }).click();
    await expect(offset).toContainText("平账金额 CNY 100.00");
    await expect(offset.getByRole("button", { name: "取消" })).toBeFocused();
    await offset.getByRole("button", { name: "确认平账" }).click();
    await expect(offset).toBeHidden();
    await expect(sums).toHaveCount(0);
    await page.getByTestId("ledger-nav-accounts").click();
    const balances = ledger.getByRole("table", { name: "资金账户" });
    await expect(
      balances.getByRole("row").filter({ has: page.getByRole("cell", { name: "银行", exact: true }) }),
    ).toContainText("CNY -100.00");
    await expect(
      balances.getByRole("row").filter({ has: page.getByRole("cell", { name: "钱包", exact: true }) }),
    ).toContainText("CNY 100.00");
    await recordsTab.click();
    const includeOffset = ledger.getByRole("switch", { name: "包含已平账流水", exact: true });
    await expect(includeOffset).toBeChecked();
    await includeOffset.click();
    const table = ledger.getByRole("table", { name: "流水明细" });
    await expect(table.getByRole("columnheader", { name: "金额", exact: true })).toBeVisible();
    await expect(ledger.locator(".ledger-record-table").getByText("没有匹配的流水。", { exact: true })).toBeVisible();
    await includeOffset.click();
    await recordMenu(page, ledger, "原支出", "撤销平账");
    const undo = page.getByRole("dialog", { name: "撤销整组平账" });
    await expect(undo).toContainText("这 3 笔流水");
    await undo.getByRole("button", { name: "确认撤销" }).click();
    await expect(sums).toContainText("收入 CNY 100.00");

    await add("原重复记账", "expense", "7", "银行");
    await add("另一来源记账", "expense", "7", "银行");
    await ledger.getByRole("button", { name: "去重", exact: true }).click();
    const merge = page.getByRole("dialog", { name: "去重与合并" });
    await merge.getByRole("button", { name: "查找候选" }).click();
    await merge.getByRole("button", { name: "选择合并组" }).click();
    const label = await merge.getByRole("option", { name: /^原重复记账/ }).textContent();
    await merge.getByLabel("保留流水", { exact: true }).selectOption({ label: label! });
    await merge.getByRole("button", { name: "预览确认" }).click();
    await expect(merge).toContainText("合并迁移");
    await merge.getByRole("button", { name: "确认合并" }).click();
    await expect(merge).toBeHidden();
    await expect(ledger.getByRole("cell", { name: "原重复记账", exact: true })).toBeVisible();
    await expect(ledger.getByRole("cell", { name: "另一来源记账", exact: true })).toHaveCount(0);
  } finally {
    await app?.close().catch(() => undefined);
    rmTree(sandbox);
  }
});

test("L5 同一业务午夜在日历和报表可下钻，离线节假日与卡片可以调整", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    await engineReady(page);
    const ledger = await enterLedger(page);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "报表账本", "银行");
    const { activeBookId } = await call<{ activeBookId: string }>(page, "ledger.books.list", {});
    const accounts = await call<{
      book: { id: string; revision: string };
      zone: string;
      businessDate: string;
      accounts: { id: string }[];
    }>(page, "ledger.accounts.list", { bookId: activeBookId });
    const day = accounts.businessDate;
    await call(page, "ledger.records.create", {
      bookId: activeBookId,
      expectedRevision: accounts.book.revision,
      intentKey: randomUUID(),
      title: "账本午夜流水",
      record: {
        type: "income",
        currency: "TWD",
        amountMinor: "123",
        accountId: accounts.accounts[0]!.id,
        occurredAt: ledgerBusinessDayRange(day, accounts.zone).from,
        categoryId: null,
        tagIds: [],
        payee: null,
        memo: null,
        attachmentIds: [],
      },
    });
    await page.getByTestId("ledger-nav-calendar").click();
    await expect(ledger.getByText(/年节假日未配置/)).toBeVisible();
    const holidays = ledger.getByLabel("导入离线节假日 JSON");
    await expect(ledger.locator(".hu-file-trigger")).toHaveText("选择文件");
    await holidays.focus();
    await expect(holidays).toBeFocused();
    await holidays.setInputFiles({
      name: "holidays.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          year: day.slice(0, 4),
          source: "本地夹具",
          entries: [{ date: day, name: "本地节日", isWorkday: false }],
        }),
      ),
    });
    await expect(ledger.getByText("本地节日", { exact: true })).toBeVisible();
    await expect(holidays).toHaveValue("");
    await expect(ledger.locator(".hu-file-name")).toHaveText("未选择文件");
    await ledger.getByRole("button", { name: day, exact: true }).click();
    await ledger.getByRole("button", { name: "查看当日完整流水" }).click();
    await expect(page.getByRole("dialog")).toContainText("账本午夜流水");
    await page.getByRole("dialog").getByRole("button", { name: "关闭" }).click();
    await page.getByTestId("ledger-nav-reports").click();
    const reportPeriod = ledger.getByRole("group", { name: "报表期间", exact: true });
    await calendarTrigger(reportPeriod).click();
    const rangeCalendar = page.getByRole("dialog", { name: "选择报表期间" });
    await expect(rangeCalendar.getByRole("grid")).toHaveCount(2);
    await rangeCalendar.getByRole("button", { name: "本月" }).click();
    await expect(calendarTrigger(reportPeriod)).toBeFocused();
    await expect(ledger.getByRole("button", { name: /^(返回总览|查看收入明细|查看支出明细)$/ })).toHaveCount(0);
    await ledger.getByRole("button", { name: /期间收入.*查看流水/ }).click();
    await expect(page.getByRole("dialog")).toContainText("账本午夜流水");
    await page.getByRole("dialog").getByRole("button", { name: "关闭" }).click();

    await page.getByTestId("ledger-nav-overview").click();
    await ledger.getByRole("button", { name: "调整总览卡片" }).click();
    const preferences = page.getByRole("dialog", { name: "调整总览卡片" });
    await preferences.getByRole("checkbox", { name: "最近流水" }).uncheck();
    await preferences.getByRole("button", { name: "上移账户余额" }).click();
    // 键盘与按钮走同一条移动路径：上移后第一项的「上移」不可用，「下移」可把它放回去。
    const moveUp = preferences.getByRole("button", { name: "上移账户余额" });
    while (await moveUp.isEnabled()) await moveUp.click();
    await expect(moveUp).toBeDisabled();
    await preferences.getByRole("button", { name: "下移账户余额" }).click();
    await preferences.getByRole("button", { name: "保存卡片" }).click();
    await expect(ledger.getByRole("heading", { name: "最近流水" })).toHaveCount(0);
  } finally {
    await close();
  }
});

for (const host of ["桌面", "独立 Web"] as const) {
  test(`L5 ${host}图表随主题重绘，画布与键盘下钻得到同一组流水`, async () => {
    const { app, page: desktop, close } = await openApp({}, withPluginChoices({ ledger: true }));
    let browser: Browser | undefined;
    try {
      await engineReady(desktop);
      const desktopLedger = await enterLedger(desktop);
      await desktopLedger.getByRole("button", { name: "创建第一个账本" }).click();
      await createBook(desktop, "图表验收账本", "余额账户");
      const { activeBookId: bookId } = await call<{ activeBookId: string }>(desktop, "ledger.books.list", {});
      const accounts = () =>
        call<{ book: { revision: string }; zone: string; businessDate: string; accounts: { id: string }[] }>(
          desktop,
          "ledger.accounts.list",
          { bookId },
        );
      const {
        book,
        zone,
        businessDate: day,
        accounts: [account],
      } = await accounts();
      const { id: categoryId } = await call<{ id: string }>(desktop, "ledger.dictionaries.save", {
        bookId,
        expectedRevision: book.revision,
        kind: "category",
        name: "交通",
      });
      const start = day.slice(0, 7) + "-01";
      const outside = new Date(Date.parse(start) - 86_400_000).toISOString().slice(0, 10);
      for (const [title, type, date, amountMinor] of [
        ["午夜车资", "expense", day, "123"],
        ["返程车资", "expense", day, "456"],
        ["同名分类收入", "income", day, "10000"],
        ["上月车资", "expense", outside, "999"],
        ["零钱", "expense", day, "100"],
      ] as const) {
        await call(desktop, "ledger.records.create", {
          bookId,
          expectedRevision: (await accounts()).book.revision,
          intentKey: randomUUID(),
          title,
          record: {
            type,
            accountId: account!.id,
            currency: "TWD",
            amountMinor,
            occurredAt: ledgerBusinessDayRange(date, zone).from,
            categoryId: title === "零钱" ? null : categoryId,
            tagIds: [],
            payee: null,
            memo: null,
            attachmentIds: [],
          },
        });
      }
      const [budget] = await call<{ id: string }[]>(desktop, "ledger.budgets.saveBatch", {
        bookId,
        expectedRevision: (await accounts()).book.revision,
        budgets: [
          {
            definition: {
              type: "fixed",
              name: "交通预算",
              month: day.slice(0, 7),
              direction: "expense",
              currency: "TWD",
              limitMinor: "20000",
              categoryIds: [categoryId],
            },
          },
        ],
      });

      let page = desktop;
      let ledger = desktopLedger;
      if (host === "独立 Web") {
        const link = await inviteWorkbench(desktop);
        browser = await chromium.launch();
        page = await browser.newPage({ viewport: { width: 950, height: 760 } });
        await page.goto(link);
        ledger = await enterLedger(page);
      } else {
        // Seed through the bridge, then navigate back to the overview to refresh the visible queries.
        await page.getByTestId("ledger-nav-reports").click();
        await page.getByTestId("ledger-nav-overview").click();
      }

      const chart = (id: string) => page.getByTestId(`ledger-chart-${id}`).locator("canvas").first();
      const expectCanvas = async (id: string) => {
        await expect(chart(id)).toBeVisible();
        await expect
          .poll(() => chart(id).evaluate((canvas: HTMLCanvasElement) => canvas.width > 0 && canvas.height > 0))
          .toBe(true);
      };
      await expectCanvas("overview-trend");
      const spending = ledger.getByRole("button", { name: /交通.*2 笔/ });
      await expect(spending).toContainText("TWD 5.79");
      await spending.press("Enter");
      const overviewDrill = page.getByRole("dialog");
      await expect(overviewDrill).toContainText("返程车资");
      await expect(overviewDrill).not.toContainText("同名分类收入");
      await expect(overviewDrill).not.toContainText("上月车资");
      await page.keyboard.press("Escape");
      await expect(overviewDrill).toHaveCount(0);
      await page.getByTestId("ledger-nav-reports").click();
      const category = chart("category-expense");
      for (const id of ["category-expense", "health-overview", "health-period"]) await expectCanvas(id);
      for (const id of ["monthly-trend", "period-spending", "account-expense", "daily-flow"])
        await expect(chart(id)).toHaveCount(0);
      if (start !== day) for (const id of ["account-balances", "net-worth"]) await expectCanvas(id);
      await expect(ledger.getByRole("button", { name: /收入 TWD 100\.00.*支出 TWD 6\.79/ })).toBeVisible();
      const draw = () => category.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
      const image = await draw();
      const mode = await page.locator("html").getAttribute("data-mode");
      await page.getByTestId("theme-toggle").click();
      await expect(page.locator("html")).toHaveAttribute("data-mode", mode === "dark" ? "light" : "dark");
      await expect.poll(draw).not.toBe(image);

      const listed = await call<RecordsPage>(desktop, "ledger.records.list", {
        bookId,
        filters: { from: start, to: day, currency: "TWD", types: ["expense"], categoryId, offset: false },
      });
      const expected = listed.rows.map(({ title }) => title);
      expect([...expected].sort()).toEqual(["午夜车资", "返程车资"]);

      await category.scrollIntoViewIfNeeded();
      const box = (await category.boundingBox())!;
      const ringHeight = box.height - 24;
      const sector = { x: box.width / 2 + Math.min(box.width, ringHeight) * 0.29, y: ringHeight * 0.45 };
      await expect
        .poll(() =>
          category.evaluate((canvas: HTMLCanvasElement, point) => {
            const rect = canvas.getBoundingClientRect();
            const pixel = canvas
              .getContext("2d")!
              .getImageData(
                Math.floor((point.x * canvas.width) / rect.width),
                Math.floor((point.y * canvas.height) / rect.height),
                1,
                1,
              ).data;
            const color =
              "#" + Array.from(pixel.slice(0, 3), (channel) => channel.toString(16).padStart(2, "0")).join("");
            return (
              pixel[3] === 255 && color === getComputedStyle(canvas).getPropertyValue("--tag-1").trim().toLowerCase()
            );
          }, sector),
        )
        .toBe(true);
      await category.click({ position: sector });
      const drill = page.getByRole("dialog", { name: "交通", exact: true });
      const expectDrillRows = async () => {
        await expect(drill.getByRole("rowheader")).toHaveText(expected);
        const ids = await drill
          .locator("tbody tr[data-row-key]")
          .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-row-key")));
        expect(ids).toEqual(listed.rows.map(({ record }) => record.id));
      };
      await expectDrillRows();
      await drill.getByRole("button", { name: "关闭" }).click();

      await expect(page.locator("dialog:modal")).toHaveCount(0);
      const data = ledger.getByRole("button", { name: /^支出分类分布数据/ });
      await data.press("Enter");
      await expect(data).toHaveAttribute("aria-expanded", "true");
      const table = ledger.getByRole("table", { name: "支出分类分布", exact: true });
      await expect(table.getByRole("cell", { name: "TWD 5.79" })).toBeVisible();
      await table.getByRole("button", { name: "交通", exact: true }).focus();
      await page.keyboard.press("Enter");
      await expectDrillRows();
      await drill.getByRole("button", { name: "关闭" }).click();

      if (host === "桌面") {
        await app.evaluate(({ BrowserWindow }) => {
          const window = BrowserWindow.getAllWindows()[0]!;
          window.setContentSize(660, 780);
          window.webContents.setZoomFactor(1.5);
        });
      } else {
        // Browser zoom 1.5× in a 660×780 window, as on desktop: a 440×520 CSS viewport at device scale 1.5.
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Emulation.setDeviceMetricsOverride", {
          width: 440,
          height: 520,
          deviceScaleFactor: 1.5,
          mobile: false,
        });
      }
      await expectCanvas("category-expense");
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
        .toBe(true);
      await expect
        .poll(() => ledger.locator(".ledger-content").evaluate((element) => element.scrollWidth <= element.clientWidth))
        .toBe(true);

      await openBudgetsFromDrawer(page);
      const budgetRow = ledger.getByTestId(`ledger-budget-${budget!.id}`);
      await budgetRow.hover();
      await budgetRow.getByRole("button", { name: "查看 交通预算 明细" }).click();
      const detail = page.getByRole("dialog", { name: "预算明细 · 交通预算" });
      await expect(chart("budget-trend")).toHaveCount(0);
      await expect(chart("budget-distribution")).toHaveCount(0);
      await expect(detail.getByRole("button", { name: /^交通\s*TWD 5\.79/ })).toHaveCount(2);
      await expect(detail.getByRole("table", { name: "预算匹配流水" }).getByRole("rowheader")).toHaveText(expected);
    } finally {
      await browser?.close().catch(() => undefined);
      await close();
    }
  });
}

test("L7 账本启用和中心暂停操作同一个固定收支计划，预览未来期次无记账副作用", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    await engineReady(page);
    await setTaipeiFixtureZone(page);
    const ledger = await enterLedger(page);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "固定收支账本", "银行");
    const { activeBookId } = await call<{ activeBookId: string }>(page, "ledger.books.list", {});
    const { businessDate, zone } = await call<{ businessDate: string; zone: string }>(page, "ledger.accounts.list", {
      bookId: activeBookId,
    });
    expect(zone).toBe("Asia/Taipei");
    const next = new Date(Date.parse(businessDate) + 86_400_000).toISOString().slice(0, 10);
    await page.getByTestId("ledger-nav-recurring").click();
    await ledger.getByRole("button", { name: "新建固定收支" }).click();
    const dialog = page.getByRole("dialog", { name: "新建固定收支" });
    await dialog.getByLabel("固定收支名称").fill("工作室订阅");
    await dialog.getByLabel("金额", { exact: true }).fill("75");
    await fillDate(dialog.getByRole("group", { name: "起始业务日", exact: true }), next);
    await dialog.getByRole("button", { name: "创建暂停计划" }).click();
    const row = ledger.getByTestId("ledger-recurring-row");
    await expect(row).toContainText("已暂停");
    const read = () =>
      call<{ rows: { plan: { planId: string; revision: string; nextAt: string | null; intent: string } }[] }>(
        page,
        "ledger.recurring.list",
        { bookId: activeBookId },
      );
    const [pausedRow] = (await read()).rows;
    if (!pausedRow) throw new Error("缺少已暂停计划的实际回执");
    const { plan: paused } = pausedRow;
    await row.hover();
    await row.getByRole("button", { name: "启用计划" }).click();
    // The row already shows the start day (`next`) while paused; wait for the enabled plan's next occurrence.
    await expect(row).toContainText("已启用");
    await expect(row).toContainText("下次或待补 " + next);
    const enabled = (await read()).rows[0]!.plan;
    expect(enabled).toMatchObject({
      planId: paused.planId,
      intent: "enabled",
      nextAt: ledgerBusinessDayRange(next, "Asia/Taipei").from,
    });
    expect(enabled.revision).not.toBe(paused.revision);
    await row.hover();
    await row.getByRole("button", { name: "预览固定收支补期" }).click();
    const preview = page.getByRole("dialog", { name: "预览固定收支补期" });
    await expect(preview).toContainText("下一业务日 " + next);
    await preview.getByRole("button", { name: "关闭" }).click();
    await row.hover();
    await row.getByRole("button", { name: "在自动化中心管理计划" }).click();
    const planDetail = page.getByTestId("rule-detail");
    await expect(planDetail).toContainText("工作室订阅");
    await planDetail.getByRole("button", { name: "暂停", exact: true }).click();
    await page
      .getByRole("dialog", { name: "暂停", exact: true })
      .getByRole("button", { name: "确认暂停", exact: true })
      .click();
    await expect
      .poll(async () => (await read()).rows[0]?.plan)
      .toMatchObject({ planId: paused.planId, intent: "paused", nextAt: null });
    expect(await call(page, "ledger.records.list", { bookId: activeBookId })).toMatchObject({ total: 0 });
  } finally {
    await close();
  }
});

test("L6 预算进度和明细同源，复制冲突在独立 Web 中可核对", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-ledger-budget-e2e-"));
  const vault = path.join(sandbox, "vault");
  mkdirSync(vault);
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  let browser: Browser | undefined;
  try {
    seedPluginPreferences(vault, { ledger: true });
    app = await launch(vault);
    const desktop = await app.firstWindow();
    await engineReady(desktop);
    await setTaipeiFixtureZone(desktop);
    const ledger = await enterLedger(desktop);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(desktop, "预算账本", "银行");
    const { activeBookId: bookId } = await call<{ activeBookId: string }>(desktop, "ledger.books.list", {});
    const ref = { bookId };
    const accounts = () =>
      call<{ book: { revision: string }; accounts: { id: string }[]; zone: string }>(
        desktop,
        "ledger.accounts.list",
        ref,
      );
    expect((await accounts()).zone).toBe("Asia/Taipei");
    const version = async () => ({ ...ref, expectedRevision: (await accounts()).book.revision });
    const tags: string[] = [];
    for (const name of ["旅行", "度假"]) {
      const tag = await call<{ id: string }>(desktop, "ledger.dictionaries.save", {
        ...(await version()),
        kind: "tag",
        name,
      });
      tags.push(tag.id);
    }
    const [free] = await call<{ id: string }[]>(desktop, "ledger.budgets.saveBatch", {
      ...(await version()),
      budgets: [
        { definition: { name: "旅行", type: "free", tagIds: tags, currency: "TWD", limitMinor: "60000" } },
        {
          definition: {
            name: "日用",
            type: "fixed",
            month: "2026-01",
            direction: "expense",
            categoryIds: [],
            currency: "TWD",
            limitMinor: "80000",
          },
        },
      ],
    });
    const {
      accounts: [account],
    } = await accounts();
    await call(desktop, "ledger.records.create", {
      ...(await version()),
      intentKey: randomUUID(),
      title: "旅行车票",
      record: {
        type: "expense",
        accountId: account!.id,
        occurredAt: "2026-01-31T16:00:00.000Z",
        amountMinor: "4250",
        currency: "TWD",
        tagIds: tags,
        categoryId: null,
        payee: null,
        memo: null,
        attachmentIds: [],
      },
    });
    const copy = { source: "2026-01", targets: ["2026-02"] };
    expect(await call(desktop, "ledger.budgets.copy", { ...(await version()), ...copy })).toMatchObject({ created: 1 });
    expect(await call(desktop, "ledger.budgets.copy", { ...(await version()), ...copy })).toMatchObject({
      created: 0,
      skipped: [{ name: "日用" }],
    });

    const link = await inviteWorkbench(desktop);
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(link);
    await enterLedger(page);
    const query = { ...ref, year: "2026", month: "02" };
    const overview = await call<{ budgets: { id: string; actualMinor: string; count: number }[] }>(
      page,
      "ledger.budgets.list",
      query,
    );
    expect(overview.budgets.find(({ id }) => id === free!.id)).toMatchObject({ actualMinor: "4250", count: 1 });
    expect(overview.budgets).toHaveLength(2);
    expect(await call(page, "ledger.budgets.detail", { ...query, budgetId: free!.id })).toMatchObject({
      actualMinor: "4250",
      count: 1,
      rows: [{ title: "旅行车票", businessDate: "2026-02-01" }],
    });
  } finally {
    await browser?.close().catch(() => undefined);
    await app?.close().catch(() => undefined);
    rmTree(sandbox);
  }
});

test("L8 独立 Web 预览和确认所选贷款期次并打开原流水", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-ledger-loan-e2e-"));
  const vault = path.join(sandbox, "vault");
  mkdirSync(vault);
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  let browser: Browser | undefined;
  try {
    seedPluginPreferences(vault, { ledger: true });
    app = await launch(vault);
    const desktop = await app.firstWindow();
    await engineReady(desktop);
    const ledger = await enterLedger(desktop);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(desktop, "贷款账本", "银行");
    const { activeBookId: bookId } = await call<{ activeBookId: string }>(desktop, "ledger.books.list", {});
    const { book, accounts } = await call<{ book: { revision: string }; accounts: { id: string }[] }>(
      desktop,
      "ledger.accounts.list",
      { bookId },
    );
    const loan = await call<Loan>(desktop, "ledger.loans.create", {
      bookId,
      expectedRevision: book.revision,
      definition: {
        name: "设备贷款",
        method: "equal-principal",
        principalMinor: "20000",
        currency: "TWD",
        annualRatePercent: "12",
        months: 2,
        startOn: "2024-01-31",
        accountId: accounts[0]!.id,
      },
    });
    const url = await inviteWorkbench(desktop);
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(url);
    const webLedger = await enterLedger(page);
    await page.getByTestId("ledger-nav-recurring").click();
    await webLedger.getByRole("tab", { name: "贷款", exact: true }).click();
    const loanRow = webLedger
      .getByRole("table", { name: "贷款", exact: true })
      .getByRole("row")
      .filter({
        has: page.getByRole("cell", { name: loan.definition.name, exact: true }),
      });
    await loanRow.hover();
    await loanRow.getByRole("button", { name: "预览贷款历史补记" }).click();
    const preview = page.getByRole("dialog", { name: "预览贷款历史补记" });
    await expect(preview.getByRole("table", { name: "还款计划" })).toContainText("2024-02-29");
    await expect(preview.getByRole("button", { name: "确认所选期次" })).toBeDisabled();
    expect(await call(page, "ledger.records.list", { bookId })).toMatchObject({ total: 0 });
    await preview.getByRole("checkbox", { name: "补记第 1 期 2024-02-29" }).check();
    await preview.getByRole("button", { name: "确认所选期次" }).click();
    await expect(preview.getByRole("status").filter({ hasText: "已确认 1 个所选期次" })).toBeVisible();
    await expect(preview.getByRole("checkbox", { name: "补记第 2 期 2024-03-31" })).not.toBeChecked();
    const history = await call<LoanHistory>(page, "ledger.loans.previewHistory", { bookId, loanId: loan.id });
    expect(history.installments).toMatchObject([
      { number: 1, status: "generated", recordId: expect.any(String) },
      { number: 2, status: "due", recordId: null },
    ]);
    await preview.getByRole("button", { name: "查看第 1 期流水" }).click();
    const record = page.getByRole("dialog", { name: "查看流水" });
    await expect(record).toContainText("2024-02-29");
    await expect(record.getByRole("heading", { name: loan.definition.name, exact: true })).toBeVisible();
    expect(await call(desktop, "ledger.records.list", { bookId })).toMatchObject({
      total: 1,
      rows: [{ businessDate: "2024-02-29", record: { id: history.installments[0]!.recordId } }],
    });
  } finally {
    await browser?.close().catch(() => undefined);
    await app?.close().catch(() => undefined);
    rmTree(sandbox);
  }
});

test("AW4 AU16 从中心回到原账本改期且中心同步原计划且删除后插件重开不复活", async ({ browserName: _browserName }) => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    await engineReady(page);
    const ledger = await enterLedger(page);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "计划来源账本", "银行");
    const { activeBookId: bookId } = await call<{ activeBookId: string }>(page, "ledger.books.list", {});
    const { book, accounts, businessDate, zone } = await call<{
      book: { revision: string };
      accounts: { id: string }[];
      businessDate: string;
      zone: string;
    }>(page, "ledger.accounts.list", { bookId });
    const startOn = new Date(Date.parse(businessDate) + 86_400_000).toISOString().slice(0, 10);
    const { plan } = await call<{ plan: { planId: string; revision: string } }>(page, "ledger.recurring.create", {
      bookId,
      expectedRevision: book.revision,
      rule: {
        id: randomUUID(),
        title: "原账本计划",
        type: "expense",
        accountId: accounts[0]!.id,
        currency: "TWD",
        amountMinor: "7500",
        startOn,
        frequency: "monthly",
        memo: null,
      },
    });
    await ledger.getByLabel("当前账本").selectOption({ label: "＋ 新建账本" });
    await createBook(page, "另一个账本", "现金");
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    const center = page.getByTestId("plan-directory");
    if (!(await center.isVisible())) await page.getByRole("button", { name: "计划", exact: true }).click();
    await center.locator(`[data-plan-id="${plan.planId}"]`).getByTestId("rule-row").click();
    const inspector = center.getByTestId("rule-detail");
    await inspector.getByRole("button", { name: "打开来源账本" }).click();
    const row = ledger.getByTestId("ledger-recurring-row");
    await expect(row.getByRole("heading", { name: "原账本计划" })).toBeFocused();
    await expect(ledger.getByLabel("当前账本")).toHaveValue(bookId);
    await expect(row).toHaveAttribute("data-plan-id", plan.planId);
    await row.hover();
    await row.getByRole("button", { name: "启用计划" }).click();
    const read = () => call<z.infer<typeof PlanDetailSchema>>(page, "automations.plans.read", { planId: plan.planId });
    const fixedCalendar = (frequency: "weekly" | "daily", startOn: string) =>
      expect.arrayContaining([
        expect.objectContaining({ path: "trigger.frequency", safeValue: frequency }),
        expect.objectContaining({ path: "trigger.startOn", safeValue: startOn }),
      ]);
    await expect
      .poll(read)
      .toMatchObject({ planId: plan.planId, intent: "enabled", nextAt: ledgerBusinessDayRange(startOn, zone).from });
    expect((await read()).revision).not.toBe(plan.revision);
    await row.hover();
    await row.getByRole("button", { name: "在自动化中心管理计划" }).click();
    await expect(inspector.getByRole("heading", { name: "生成固定收支", exact: true })).toBeFocused();
    await expect(inspector).toContainText("原账本计划");
    const changedStart = new Date(Date.parse(startOn) + 86_400_000).toISOString().slice(0, 10);
    await expect(inspector.getByRole("button", { name: "改期" })).toHaveCount(0);
    await inspector.getByRole("button", { name: "打开来源账本" }).click();
    await row.hover();
    await row.getByRole("button", { name: "修改日历" }).click();
    const calendar = page.getByRole("dialog", { name: "修改固定收支日历" });
    await calendar.getByRole("combobox", { name: "重复周期" }).selectOption("weekly");
    await fillDate(calendar.getByRole("group", { name: "起始业务日", exact: true }), changedStart);
    await calendar.getByRole("button", { name: "保存日历" }).click();
    await expect(calendar).toBeHidden();
    await expect.poll(read).toMatchObject({
      planId: plan.planId,
      action: { triggers: ["calendar"] },
      policy: { fixedFields: fixedCalendar("weekly", changedStart) },
      nextAt: ledgerBusinessDayRange(changedStart, zone).from,
    });
    await row.hover();
    await row.getByRole("button", { name: "在自动化中心管理计划" }).click();
    await expect(inspector).toContainText(changedStart);
    await inspector.getByRole("button", { name: "打开来源账本" }).click();
    await expect(row).toContainText(`每周 · ${changedStart} 起`);
    await row.hover();
    await row.getByRole("button", { name: "修改日历" }).click();
    await calendar.getByRole("combobox", { name: "重复周期" }).selectOption("daily");
    await page.mouse.move(0, 0);
    await calendar.getByRole("button", { name: "保存日历" }).click();
    await expect(calendar).toBeHidden();
    await row.hover();
    await row.getByRole("button", { name: "在自动化中心管理计划" }).click();
    await expect(inspector).toContainText(changedStart);
    expect(await read()).toMatchObject({
      planId: plan.planId,
      action: { triggers: ["calendar"] },
      policy: { fixedFields: fixedCalendar("daily", changedStart) },
    });
    await inspector.getByRole("button", { name: "暂停", exact: true }).click();
    const pause = page.getByRole("dialog", { name: "暂停", exact: true });
    await pause.getByRole("button", { name: "确认暂停", exact: true }).click();
    await expect(pause).toBeHidden();
    await expect(inspector).toBeVisible();
    await expect.poll(read).toMatchObject({ planId: plan.planId, intent: "paused", nextAt: null });
    await inspector.getByRole("button", { name: "打开来源账本" }).click();
    await row.hover();
    await row.getByRole("button", { name: "删除计划" }).click();
    const remove = page.getByRole("dialog", { name: "删除固定收支计划" });
    await expect(remove.getByRole("button", { name: "取消" })).toBeFocused();
    await remove.getByRole("button", { name: "删除计划" }).click();
    await expect.poll(read).toMatchObject({ planId: plan.planId, state: "retired" });
    await call(page, "plugins.setEnabled", { id: "ledger", enabled: false });
    await call(page, "plugins.setEnabled", { id: "ledger", enabled: true });
    await expect.poll(read).toMatchObject({ planId: plan.planId, state: "retired", nextAt: null });
    expect(await call(page, "ledger.records.list", { bookId })).toMatchObject({ total: 0 });
  } finally {
    await close();
  }
});

test("L9 独立 Web 导出账本包并预览恢复到新账本", async () => {
  const { page: desktop, close } = await openApp({}, withPluginChoices({ ledger: true }));
  let browser: Browser | undefined;
  try {
    await engineReady(desktop);
    const original = await enterLedger(desktop);
    await original.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(desktop, "原账本", "银行");
    const { activeBookId: bookId } = await call<{ activeBookId: string }>(desktop, "ledger.books.list", {});
    const { book, businessDate, accounts } = await call<{
      book: { revision: string };
      businessDate: string;
      accounts: { id: string }[];
    }>(desktop, "ledger.accounts.list", { bookId });
    const originalRecord = await call<LedgerRecord>(desktop, "ledger.records.create", {
      bookId,
      expectedRevision: book.revision,
      intentKey: randomUUID(),
      title: "备份车票",
      record: {
        type: "expense",
        accountId: accounts[0]!.id,
        amountMinor: "2300",
        currency: "TWD",
        occurredAt: ledgerBusinessDayRange(businessDate, "Asia/Taipei").from,
        categoryId: null,
        tagIds: [],
        attachmentIds: [],
        payee: null,
        memo: null,
      },
    });
    const url = await inviteWorkbench(desktop);
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(url);
    await enterLedger(page);
    const ledger = activeLedgerSection(page);
    await page.getByTestId("ledger-nav-backups").click();
    await ledger.getByRole("button", { name: "准备当前快照" }).click();
    const exporting = page.getByRole("dialog", { name: "导出账本包" });
    await expect(exporting).toContainText("导出「原账本」 · TWD");
    const accountsModule = exporting.getByRole("checkbox", { name: "账户、期初余额与字典" });
    await expect(accountsModule).toBeChecked();
    await expect(accountsModule).toBeDisabled();
    const dependents = ["流水凭证", "固定收支、贷款与期次", "预算", "导入映射", "流水及关系"];
    for (const name of dependents) await exporting.getByRole("checkbox", { name, exact: true }).uncheck();
    await accountsModule.uncheck();
    await expect(exporting.getByRole("button", { name: "下载账本包" })).toBeDisabled();
    await exporting.getByRole("checkbox", { name: "流水及关系" }).check();
    await expect(accountsModule).toBeChecked();
    await expect(accountsModule).toBeDisabled();
    for (const name of dependents.slice(0, -1)) await exporting.getByRole("checkbox", { name, exact: true }).check();
    const downloadPromise = page.waitForEvent("download");
    await exporting.getByRole("button", { name: "下载账本包" }).click();
    const archive = await downloadPromise;
    await ledger.getByRole("button", { name: "预览恢复" }).click();
    const restore = page.getByRole("dialog", { name: "恢复账本包" });
    await restore.getByLabel("本地账本包").setInputFiles(await archive.path());
    await restore.getByRole("button", { name: "检查备份" }).click();
    await expect(restore.getByRole("heading", { name: "核对恢复范围" })).toBeFocused();
    await expect(restore).toContainText("当前账本「原账本」将保留");
    await expect(restore).toContainText("原账本「原账本」");
    await restore.getByRole("button", { name: "取消", exact: true }).click();
    await expect(restore).toBeHidden();
    expect(await call(page, "ledger.books.list", {})).toMatchObject({ activeBookId: bookId, books: [{ id: bookId }] });
    await ledger.getByRole("button", { name: "预览恢复" }).click();
    await restore.getByLabel("本地账本包").setInputFiles(await archive.path());
    await restore.getByRole("button", { name: "检查备份" }).click();
    await expect(restore.getByRole("heading", { name: "核对恢复范围" })).toBeFocused();
    expect(await call(page, "ledger.books.list", {})).toMatchObject({ books: [{ id: bookId }] });
    const restoredName = "恢复账本";
    await restore.getByLabel("恢复到新账本").fill(restoredName);
    await expect(restore).toContainText("确认后切换到新账本「恢复账本」");
    await restore.getByRole("button", { name: "确认恢复" }).click();
    await expect(ledger.getByLabel("当前账本").locator("option:checked")).toHaveText(restoredName);
    const published = await call<BookList>(page, "ledger.books.list", {});
    expect(published.books).toHaveLength(2);
    const restoredBook = published.books.find(({ name }) => name === restoredName);
    expect(restoredBook).toBeDefined();
    const restoredId = restoredBook!.id;
    expect(restoredId).not.toBe(bookId);
    expect(published.activeBookId).toBe(restoredId);
    await expect(ledger.getByLabel("当前账本")).toHaveValue(restoredId);
    const restoredRecords = await call<RecordsPage>(page, "ledger.records.list", { bookId: restoredId });
    expect(restoredRecords).toMatchObject({ total: 1, rows: [{ title: "备份车票", record: { amountMinor: "2300" } }] });
    expect(restoredRecords.rows[0]!.record.id).not.toBe(originalRecord.id);
    expect(await call(desktop, "ledger.records.list", { bookId })).toMatchObject({
      total: 1,
      rows: [{ title: "备份车票", record: { id: originalRecord.id, amountMinor: "2300" } }],
    });
  } finally {
    await browser?.close().catch(() => undefined);
    await close();
  }
});

test("L10 独立 Web 关联财务笔记并保存期间复盘，桌面可读取所写 Markdown", async () => {
  const { page: desktop, close } = await openApp({}, withPluginChoices({ ledger: true }));
  let browser: Browser | undefined;
  try {
    await engineReady(desktop);
    const ledger = await enterLedger(desktop);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(desktop, "旅行账本", "银行");
    const { activeBookId: bookId } = await call<{ activeBookId: string }>(desktop, "ledger.books.list", {});
    const note = await call<{ path: string; id: string }>(desktop, "notes.create", {
      name: "旅行凭据说明",
      body: "# 旅行凭据说明",
    });
    const url = await inviteWorkbench(desktop);
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(url);
    await enterLedger(page);
    const owner = { kind: "book" };
    const { book } = await call<{ book: { revision: string } }>(page, "ledger.accounts.list", { bookId });
    expect(await call(page, "notes.list", {})).toContainEqual(expect.objectContaining(note));
    const link = await call<{ id: string }>(page, "ledger.references.link", {
      bookId,
      expectedRevision: book.revision,
      owner,
      resource: { kind: "note", path: note.path },
    });
    expect(await call(page, "ledger.references.open", { bookId, owner, referenceId: link.id })).toMatchObject({
      status: "available",
      resource: { path: note.path, documentId: note.id },
    });
    const query = { bookId, from: "2026-02-01", to: "2026-02-28", currency: "TWD" };
    const draft = await call<{ revision: string; markdown: string }>(page, "ledger.references.previewReview", query);
    const review = await call<{ path: string }>(page, "ledger.references.saveReview", {
      ...query,
      expectedRevision: draft.revision,
      name: "旅行二月复盘",
    });
    expect(await call(desktop, "notes.read", { path: review.path })).toMatchObject({ text: draft.markdown });
    expect(draft.markdown).toContain("账本：旅行账本");
    expect(draft.markdown).toContain("2026-02-01 至 2026-02-28");
    expect(draft.markdown).toContain("排除平账组与历史排除流水");
  } finally {
    await browser?.close().catch(() => undefined);
    await close();
  }
});

test("L11 桌面切换 Vault 后使用各自的账本身份，回到原库仍可读取", async () => {
  const { page, vault, close } = await openApp({}, withPluginChoices({ ledger: true }));
  const second = mkdtempSync(path.join(tmpdir(), "huhu-ledger-second-vault-"));
  try {
    await engineReady(page);
    const ledger = await enterLedger(page);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "日常账本", "甲库银行");
    const original = await call<BookList>(page, "ledger.books.list", {});

    expect(await page.evaluate((target) => window.huhuHost.vault.open(target, { kind: "new" }), second)).toMatchObject({
      ok: true,
    });
    await page.reload();
    await engineReady(page);
    await call(page, "plugins.setEnabled", { id: "ledger", enabled: true });
    await enterLedger(page);
    expect(await call<BookList>(page, "ledger.books.list", {})).toMatchObject({ books: [], activeBookId: null });
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "日常账本", "乙库银行");
    const other = await call<BookList>(page, "ledger.books.list", {});
    expect(other.activeBookId).not.toBe(original.activeBookId);
    await expect(ledger.getByLabel("当前账本")).toHaveValue(other.activeBookId!);

    expect(await page.evaluate((target) => window.huhuHost.vault.open(target), vault)).toMatchObject({ ok: true });
    await page.reload();
    await engineReady(page);
    await enterLedger(page);
    expect(await call<BookList>(page, "ledger.books.list", {})).toEqual(original);
    await expect(ledger.getByLabel("当前账本")).toHaveValue(original.activeBookId!);
  } finally {
    try {
      await close();
    } finally {
      rmTree(second);
    }
  }
});

test("L9 桌面全 Vault 包恢复账本并按附件选项清理引用", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-ledger-vault-package-e2e-"));
  let restoredApp: Awaited<ReturnType<typeof launch>> | undefined;
  let originalClosed = false;
  try {
    await engineReady(page);
    const ledger = await enterLedger(page);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "完整备份账本", "银行");
    const { activeBookId: bookId } = await call<{ activeBookId: string }>(page, "ledger.books.list", {});
    const accounts = () =>
      call<{ book: { revision: string }; businessDate: string; accounts: { id: string }[] }>(
        page,
        "ledger.accounts.list",
        { bookId },
      );
    const initial = await accounts();
    const record = await call<{ id: string; revision: string }>(page, "ledger.records.create", {
      bookId,
      expectedRevision: initial.book.revision,
      intentKey: randomUUID(),
      title: "含凭证流水",
      record: {
        type: "expense",
        accountId: initial.accounts[0]!.id,
        amountMinor: "1000",
        currency: "TWD",
        occurredAt: ledgerBusinessDayRange(initial.businessDate, "Asia/Taipei").from,
        categoryId: null,
        tagIds: [],
        attachmentIds: [],
        payee: null,
        memo: null,
      },
    });
    await call(page, "ledger.attachments.upload", {
      bookId,
      expectedRevision: (await accounts()).book.revision,
      recordId: record.id,
      recordRevision: record.revision,
      fileName: "票据.txt",
      mediaType: "text/plain",
      base64: Buffer.from("original receipt").toString("base64"),
    });
    const dest = path.join(sandbox, "vault.zip");
    const targetDir = path.join(sandbox, "received");
    await call(page, "vault.exportPackage", { dest, includeAttachments: false });
    await call(page, "vault.importPackage", { zipPath: dest, targetDir });
    expect(await call(page, "ledger.records.list", { bookId })).toMatchObject({
      total: 1,
      rows: [{ attachments: [{ fileName: "票据.txt" }] }],
    });
    await close();
    originalClosed = true;
    restoredApp = await launch(targetDir);
    const restored = await restoredApp.firstWindow();
    await engineReady(restored);
    await expect(
      (await enterLedger(restored)).getByRole("combobox", { name: "当前账本" }).locator("option:checked"),
    ).toHaveText("完整备份账本");
    expect(await call(restored, "ledger.records.list", { bookId })).toMatchObject({
      total: 1,
      rows: [{ title: "含凭证流水", attachments: [], record: { id: record.id, attachmentIds: [] } }],
    });
  } finally {
    await restoredApp?.close().catch(() => undefined);
    if (!originalClosed) await close();
    rmTree(sandbox);
  }
});

test("L6 预算页依同一筛选分页、批量编辑并显示逐月复制冲突", async ({ browserName: _browserName }) => {
  const { page: desktop, close } = await openApp({}, withPluginChoices({ ledger: true }));
  let browser: Browser | undefined;
  try {
    await engineReady(desktop);
    const ledger = await enterLedger(desktop);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(desktop, "预算界面账本", "银行");
    const { activeBookId: bookId } = await call<{ activeBookId: string }>(desktop, "ledger.books.list", {});
    const accounts = () =>
      call<{ book: { revision: string }; accounts: { id: string }[] }>(desktop, "ledger.accounts.list", { bookId });
    const version = async () => ({ bookId, expectedRevision: (await accounts()).book.revision });
    const tags: string[] = [];
    for (const name of ["物料", "工作室"]) {
      const tag = await call<{ id: string }>(desktop, "ledger.dictionaries.save", {
        ...(await version()),
        kind: "tag",
        name,
      });
      tags.push(tag.id);
    }
    const [free, fixed, conflicting] = await call<{ id: string }[]>(desktop, "ledger.budgets.saveBatch", {
      ...(await version()),
      budgets: [
        {
          definition: {
            type: "free",
            name: "工作室物料",
            currency: "TWD",
            limitMinor: "15000",
            tagIds: tags,
            from: "2026-02-01",
            to: "2026-02-28",
          },
        },
        {
          definition: {
            type: "fixed",
            name: "日常支出",
            currency: "TWD",
            limitMinor: "20000",
            direction: "expense",
            month: "2026-02",
            categoryIds: [],
          },
        },
        {
          definition: {
            type: "fixed",
            name: "日常支出",
            currency: "TWD",
            limitMinor: "50000",
            direction: "expense",
            month: "2026-03",
            categoryIds: [],
          },
        },
        {
          definition: {
            type: "fixed",
            name: "外币目标",
            currency: "USD",
            limitMinor: "10000",
            direction: "income",
            month: "2026-02",
            categoryIds: [],
          },
        },
      ],
    });
    const accountId = (await accounts()).accounts[0]!.id;
    for (let day = 1; day <= 11; day++) {
      await call(desktop, "ledger.records.create", {
        ...(await version()),
        intentKey: randomUUID(),
        title: day === 1 ? "双标签纸笔" : `物料支出 ${day}`,
        record: {
          type: "expense",
          accountId,
          occurredAt: `2026-02-${String(day).padStart(2, "0")}T04:00:00.000Z`,
          amountMinor: "100",
          currency: "TWD",
          tagIds: day === 1 ? tags : tags.slice(0, 1),
          categoryId: null,
          payee: null,
          memo: null,
          attachmentIds: [],
        },
      });
    }
    await desktop.getByTestId("ledger-nav-budgets").click();
    await expect(ledger.getByRole("heading", { name: "预算列表" })).toBeVisible();

    const link = await inviteWorkbench(desktop);
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 420, height: 760 } });
    await page.goto(link);
    await page.getByTestId("workbench-nav-button").click();
    const workbench = page.getByTestId("workbench-drawer");
    await workbench.getByTestId("rail-module-ledger").click();
    await expect(workbench).toHaveCount(0);
    const webLedger = page.getByTestId("ledger-module");
    await expect(webLedger).toBeVisible();
    await openBudgetsFromDrawer(page);
    const year = webLedger.getByLabel("预算年份");
    await year.fill("2026");
    await year.press("Tab");
    const month = webLedger.getByLabel("预算月份");
    await month.selectOption("02");
    await webLedger.getByLabel("预算币种").selectOption("TWD");
    await expect(webLedger.getByRole("heading", { name: "月度汇总" })).toBeVisible();
    const freeRow = webLedger.getByTestId(`ledger-budget-${free!.id}`);
    const fixedRow = webLedger.getByTestId(`ledger-budget-${fixed!.id}`);
    await expect(freeRow).toContainText("TWD 11.00 / TWD 150.00");
    await expect(freeRow).toContainText("11 笔");
    await expect(webLedger.getByText("外币目标", { exact: true })).toHaveCount(0);
    await freeRow.hover();
    await freeRow.getByRole("button", { name: "查看 工作室物料 明细" }).click();
    const detail = page.getByRole("dialog", { name: "预算明细 · 工作室物料" });
    const table = detail.getByRole("table", { name: "预算匹配流水" });
    await expect(table.getByRole("row")).toHaveCount(11);
    await expect(detail).toContainText("TWD 11.00 / TWD 150.00");
    await detail.getByRole("button", { name: "下一页" }).click();
    await expect(table.getByRole("rowheader", { name: "双标签纸笔" })).toBeVisible();
    await expect(table.getByRole("row")).toHaveCount(2);
    await expect(detail.getByText("第 2 / 2 页 · 共 11 笔")).toBeVisible();
    await detail.getByRole("button", { name: "完成", exact: true }).click();

    await freeRow.getByRole("checkbox").check();
    await fixedRow.getByRole("checkbox").check();
    await webLedger.getByRole("button", { name: "批量编辑（2）" }).click();
    const edit = page.getByRole("dialog", { name: "批量编辑预算" });
    await edit.getByRole("group", { name: "工作室物料", exact: true }).getByLabel("预算额度").fill("175.50");
    await edit.getByRole("group", { name: "日常支出", exact: true }).getByLabel("预算额度").fill("250");
    await edit.getByRole("button", { name: "保存预算" }).click();
    await expect(freeRow).toContainText("TWD 11.00 / TWD 175.50");
    await expect(fixedRow).toContainText("TWD 11.00 / TWD 250.00");

    const copy = page.getByRole("dialog", { name: "跨月复制固定预算" });
    for (const [created, skipped] of [
      [3, 1],
      [0, 4],
    ]) {
      const openCopy = webLedger.getByRole("button", { name: "跨月复制" });
      await openCopy.click();
      const sourceYear = copy.getByRole("group", { name: "源月份", exact: true }).getByLabel("年份");
      const confirm = copy.getByRole("button", { name: "确认复制" });
      await sourceYear.fill("");
      await confirm.click();
      await expect(sourceYear).toBeFocused();
      await sourceYear.fill("2026");
      const firstMonth = copy.getByRole("group", { name: "目标月份", exact: true }).getByLabel("月份", { exact: true });
      await firstMonth.selectOption("04");
      await copy.getByRole("button", { name: "添加目标月" }).click();
      const secondMonth = copy
        .getByRole("group", { name: "目标月份 2", exact: true })
        .getByLabel("月份", { exact: true });
      await expect(secondMonth).toHaveValue("04");
      await confirm.click();
      await expect(copy.getByText("目标月份不能重复", { exact: true })).toBeVisible();
      await firstMonth.selectOption("03");
      expect(
        await copy.locator("form").evaluate((form) => Array.from(new FormData(form as HTMLFormElement).entries())),
      ).toEqual([
        ["source", "2026-02"],
        ["target", "2026-03"],
        ["target", "2026-04"],
      ]);
      await confirm.click();
      await expect(copy.getByRole("status")).toContainText(`已复制 ${created} 项 · 跳过 ${skipped} 项同名预算`);
      await expect(copy.getByRole("status")).toContainText("2026-03 · 日常支出（保留已有规则）");
      await copy.getByRole("button", { name: "完成", exact: true }).click();
      await expect(openCopy).toBeFocused();
    }
    await month.selectOption("03");
    await expect(webLedger.getByTestId(`ledger-budget-${conflicting!.id}`)).toContainText("TWD 0.00 / TWD 500.00");
    await month.selectOption("");
    await expect(webLedger.getByRole("heading", { name: "年度汇总" })).toBeVisible();
  } finally {
    await browser?.close().catch(() => undefined);
    await close();
  }
});

test("L10 财务笔记可关联、打开和修复，Notes 停用时仍可记账和预览复盘", async ({ browserName: _browserName }) => {
  const { page: desktop, close } = await openApp({}, withPluginChoices({ ledger: true }));
  let browser: Browser | undefined;
  try {
    await engineReady(desktop);
    const ledger = await enterLedger(desktop);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(desktop, "财务笔记账本", "银行");
    const { activeBookId: bookId } = await call<{ activeBookId: string }>(desktop, "ledger.books.list", {});
    const accounts = () =>
      call<{ businessDate: string; book: { revision: string }; accounts: { id: string }[] }>(
        desktop,
        "ledger.accounts.list",
        { bookId },
      );
    const version = async () => ({ bookId, expectedRevision: (await accounts()).book.revision });
    const {
      businessDate,
      accounts: [account],
    } = await accounts();
    const note = await call<{ path: string }>(desktop, "notes.create", {
      name: "财务采购说明",
      body: "# 财务采购说明",
    });
    const missing = await call<{ path: string }>(desktop, "notes.create", { name: "旧纸笔凭据", body: "# 旧纸笔凭据" });
    await call(desktop, "archives.types.save", { name: "采购档案", fields: [{ name: "负责人", type: "text" }] });
    const archive = await call<{ path: string }>(desktop, "archives.create", {
      type: "采购档案",
      name: "工作室报销档案",
      fields: { 负责人: "林川" },
    });
    const [budget] = await call<{ id: string }[]>(desktop, "ledger.budgets.saveBatch", {
      ...(await version()),
      budgets: [
        {
          definition: {
            name: "纸笔预算",
            type: "fixed",
            month: businessDate.slice(0, 7),
            currency: "TWD",
            limitMinor: "15000",
            direction: "expense",
            categoryIds: [],
          },
        },
      ],
    });
    const record = await call<LedgerRecord>(desktop, "ledger.records.create", {
      ...(await version()),
      title: "购置纸笔",
      intentKey: randomUUID(),
      record: {
        type: "expense",
        accountId: account!.id,
        occurredAt: `${businessDate}T03:00:00.000Z`,
        amountMinor: "2100",
        currency: "TWD",
        categoryId: null,
        tagIds: [],
        payee: null,
        memo: null,
        attachmentIds: [],
      },
    });
    const owner = { kind: "record", id: record.id };
    const broken = await call<{ id: string }>(desktop, "ledger.references.link", {
      ...(await version()),
      owner,
      resource: { kind: "note", path: missing.path },
    });
    await call(desktop, "notes.delete", { path: missing.path });

    const url = await inviteWorkbench(desktop);
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(url);
    const webLedger = await enterLedger(page);
    const openLedger = () => page.getByRole("button", { name: "账本", exact: true }).first().click();
    const openTab = (title: string) =>
      page
        .getByRole("tab")
        .and(page.getByTestId("document-tab"))
        .and(page.getByTitle(title, { exact: true }));
    await webLedger.getByRole("button", { name: "财务笔记", exact: true }).click();
    const bookNote = page.getByRole("dialog", { name: "账本财务笔记" });
    await bookNote.getByRole("button", { name: "关联已有资源" }).click();
    await bookNote.getByLabel("资源类型").selectOption("note");
    await bookNote.getByRole("searchbox", { name: "筛选资源" }).fill("采购说明");
    await bookNote.getByRole("radio", { name: /财务采购说明/ }).check();
    await bookNote.getByRole("button", { name: "确认关联" }).click();
    await expect(bookNote.getByText("资源已关联。")).toBeVisible();
    await bookNote.getByRole("button", { name: `打开 ${note.path}`, exact: true }).click();
    await expect(openTab(note.path)).toHaveAttribute("aria-selected", "true");

    await openLedger();
    await page.getByTestId("ledger-nav-budgets").click();
    const budgetRow = webLedger.getByTestId(`ledger-budget-${budget!.id}`);
    await budgetRow.hover();
    await budgetRow.getByRole("button", { name: "纸笔预算的财务笔记" }).click();
    const budgetNote = page.getByRole("dialog", { name: "预算财务笔记" });
    await expect(budgetNote).toBeVisible();
    await page.mouse.move(0, 0);
    await budgetNote.getByRole("button", { name: "关联已有资源" }).click();
    await budgetNote.getByLabel("资源类型").selectOption("archive");
    await budgetNote.getByRole("radio", { name: /工作室报销档案/ }).check();
    await budgetNote.getByRole("button", { name: "确认关联" }).click();
    await budgetNote.getByRole("button", { name: `打开 ${archive.path}`, exact: true }).click();
    await expect(openTab(archive.path + "index.md")).toHaveAttribute("aria-selected", "true");

    await openLedger();
    await page.getByTestId("ledger-nav-records").click();
    const recordNote = page.getByRole("dialog", { name: "流水财务笔记" });
    await recordMenu(page, webLedger, "购置纸笔", "财务笔记");
    const brokenRow = recordNote.getByTestId(`ledger-reference-${broken.id}`);
    await expect(brokenRow.getByText("资源已缺失")).toBeVisible();
    await brokenRow.getByRole("button", { name: `选择替换资源 ${missing.path}` }).click();
    await recordNote.getByRole("searchbox", { name: "筛选资源" }).fill("财务采购说明");
    await recordNote.getByRole("radio", { name: /财务采购说明/ }).check();
    await recordNote.getByRole("button", { name: "保存修复" }).click();
    await expect(brokenRow.getByRole("button", { name: `打开 ${note.path}`, exact: true })).toBeVisible();
    const disableNotes = await call<PluginStatus>(desktop, "plugins.setEnabled", { id: "notes", enabled: false });
    try {
      expect(disableNotes).toMatchObject({ id: "notes", desiredEnabled: false, runtimeState: "inactive" });
      await expect(recordNote.getByText(/Notes 已停用/)).toBeVisible();
    } catch (failure) {
      // The invited Web renderer and its current directory owner use the same
      // ordinary fixture. Read their real state once, only after failure.
      const stateOf = (candidate: PluginStatus | undefined) => {
        if (!candidate) return "missing";
        if (candidate.runtimeState === "failed") return "failed";
        if (candidate.runtimeState === "inactive") return candidate.desiredEnabled ? "inactive-on" : "inactive-off";
        return candidate.runtimeState === "active" && candidate.desiredEnabled ? "active-on" : "other";
      };
      const ui = await recordNote
        .evaluate(
          (dialog) => {
            const status = Array.from(
              dialog.querySelectorAll('[role="status"]'),
              (node) => node.textContent ?? "",
            ).join(" ");
            if (status.includes("Notes 已停用")) return "disabled";
            if (status.includes("Notes 当前不可用")) return "unavailable";
            if (status.includes("目录暂不可用")) return "directory";
            if (status.includes("正在读取财务笔记")) return "loading";
            return "no-status";
          },
          undefined,
          { timeout: 500 },
        )
        .catch(() => "unavailable-dialog");
      const [webPlugin, ownerRow] = await Promise.all([
        call<PluginStatus[]>(page, "plugins.list", {}, undefined, 1500)
          .then((rows) => stateOf(rows.find(({ id }) => id === "notes")))
          .catch(() => "unknown"),
        call<{ rows: { id: string; status: string }[] }>(
          page,
          "ledger.references.list",
          { bookId, owner },
          undefined,
          1500,
        )
          .then(({ rows }) => {
            const status = rows.find(({ id }) => id === broken.id)?.status;
            return status === "available" || status === "missing" || status === "notes-disabled" ? status : "unknown";
          })
          .catch(() => "unknown"),
      ]);
      throw new Error(
        "A22_LEDGER_NOTES_DISABLE_DIAGNOSTIC " + [stateOf(disableNotes), webPlugin, ownerRow, ui].join(" "),
        { cause: failure },
      );
    }
    await expect(recordNote.getByRole("button", { name: "关联已有资源" })).toBeDisabled();
    await brokenRow.getByRole("button", { name: `移除关联 ${note.path}`, exact: true }).click();
    await expect(brokenRow).toHaveCount(0);
    await recordNote.getByRole("button", { name: "完成", exact: true }).click();
    await webLedger.getByRole("button", { name: "记一笔", exact: true }).click();
    const entry = page.getByRole("dialog", { name: "记一笔" });
    await entry.getByLabel("事项").fill("补买文件夹");
    await entry.getByLabel("交易类型").selectOption("expense");
    await entry.getByLabel("资金账户").selectOption({ label: "银行 · TWD" });
    await entry.getByLabel("金额", { exact: true }).fill("3");
    await entry.getByRole("button", { name: "保存流水" }).click();
    await expect(entry).toBeHidden();
    await expect(webLedger.getByRole("cell", { name: "补买文件夹", exact: true })).toBeVisible();

    await page.getByTestId("ledger-nav-reports").click();
    const review = page.getByRole("dialog", { name: "期间复盘" });
    const markdown = review.getByLabel("Markdown 预览正文");
    const previewReview = async () => {
      await webLedger.getByRole("button", { name: "期间复盘" }).click();
      await fillDate(review.getByRole("group", { name: "复盘开始日期", exact: true }), businessDate);
      await fillDate(review.getByRole("group", { name: "复盘结束日期", exact: true }), businessDate);
      await review.getByLabel("复盘币种").selectOption("TWD");
      await review.getByLabel("纳入已平账流水").check();
      await review.getByRole("button", { name: "生成 Markdown 预览" }).click();
      await expect(markdown).toContainText("财务笔记账本");
      await expect(markdown).toContainText("币种：TWD");
      await expect(markdown).toContainText("包含平账组与历史排除流水");
    };
    await previewReview();
    await expect(review.getByRole("button", { name: "保存为笔记" })).toBeDisabled();
    await expect(review.getByLabel("复盘笔记名称")).toBeDisabled();
    const source = await markdown.textContent();
    expect(source).toBeTruthy();

    // Re-enabling Notes resets the invited workbench's authorization scope.
    // Regenerate the same review in the new scope and compare before asking it to save.
    expect(await call<PluginStatus>(desktop, "plugins.setEnabled", { id: "notes", enabled: true })).toMatchObject({
      id: "notes",
      desiredEnabled: true,
      runtimeState: "active",
    });
    await expect(review).toBeHidden();
    await page.getByTestId("ledger-nav-reports").click();
    await previewReview();
    expect(await markdown.textContent()).toBe(source);
    await review.getByLabel("复盘笔记名称").fill("纸笔期间复盘");
    await review.getByRole("button", { name: "保存为笔记" }).click();
    await review.getByRole("button", { name: "打开复盘笔记" }).click();
    await expect(openTab("纸笔期间复盘.md")).toHaveAttribute("aria-selected", "true");
    expect(await call(desktop, "notes.read", { path: "纸笔期间复盘.md" })).toMatchObject({ text: source });
    expect(await call(desktop, "notes.read", { path: note.path })).toMatchObject({ text: "# 财务采购说明" });
  } finally {
    await browser?.close().catch(() => undefined);
    await close();
  }
});

test("L11 总览三张卡片定位本月预算、固定收支和贷款补记并反映新流水", async ({ browserName: _browserName }) => {
  const { page: desktop, close } = await openApp({}, withPluginChoices({ ledger: true }));
  let browser: Browser | undefined;
  try {
    await engineReady(desktop);
    await setTaipeiFixtureZone(desktop);
    const ledger = await enterLedger(desktop);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(desktop, "总览活动账本", "银行");
    const byCard = (title: string) =>
      ledger.getByRole("article").filter({ has: desktop.getByRole("heading", { name: title, exact: true }) });
    await expect(byCard("当月预算")).toContainText("本月暂无预算。");
    await expect(byCard("固定收支下一期")).toContainText("暂无已排定的下一期。");
    await expect(byCard("贷款补记")).toContainText("暂无贷款。");
    const { activeBookId: bookId } = await call<{ activeBookId: string }>(desktop, "ledger.books.list", {});
    const accounts = () =>
      call<{ businessDate: string; zone: string; book: { revision: string }; accounts: { id: string }[] }>(
        desktop,
        "ledger.accounts.list",
        { bookId },
      );
    const version = async () => ({ bookId, expectedRevision: (await accounts()).book.revision });
    const {
      businessDate,
      zone,
      accounts: [account],
    } = await accounts();
    expect(zone).toBe("Asia/Taipei");
    const currentMonth = businessDate.slice(0, 7);
    await call(desktop, "ledger.budgets.saveBatch", {
      ...(await version()),
      budgets: [
        {
          definition: {
            type: "fixed",
            month: currentMonth,
            name: "当月材料",
            currency: "TWD",
            limitMinor: "35000",
            direction: "expense",
            categoryIds: [],
          },
        },
        {
          definition: {
            type: "fixed",
            month: currentMonth,
            name: "美元收入",
            currency: "USD",
            limitMinor: "22000",
            direction: "income",
            categoryIds: [],
          },
        },
      ],
    });
    await call(desktop, "ledger.loans.create", {
      ...(await version()),
      definition: {
        name: "工位设备贷款",
        method: "equal-principal",
        principalMinor: "20000",
        currency: "TWD",
        annualRatePercent: "12",
        months: 2,
        startOn: "2024-01-31",
        accountId: account!.id,
      },
    });
    const nextDay = new Date(Date.parse(businessDate) + 86_400_000).toISOString().slice(0, 10);
    await call(desktop, "ledger.recurring.create", {
      ...(await version()),
      rule: {
        id: randomUUID(),
        title: "工作室固定支出",
        type: "expense",
        accountId: account!.id,
        currency: "TWD",
        amountMinor: "7500",
        startOn: nextDay,
        frequency: "monthly",
        memo: null,
      },
    });
    await desktop.getByTestId("ledger-nav-recurring").click();
    const fixedRow = ledger.getByTestId("ledger-recurring-row").filter({ hasText: "工作室固定支出" });
    await fixedRow.hover();
    await fixedRow.getByRole("button", { name: "启用计划" }).click();
    await expect(fixedRow).toContainText(nextDay);
    await desktop.getByTestId("ledger-nav-overview").click();
    await expect(byCard("固定收支下一期").locator("time")).toHaveAttribute(
      "datetime",
      ledgerBusinessDayRange(nextDay, "Asia/Taipei").from,
    );

    const url = await inviteWorkbench(desktop);
    await expect(desktop.getByTestId("ledger-nav-overview")).toHaveAttribute("aria-current", "page");
    await expect(byCard("贷款补记")).toContainText("已补记 0 / 2 期");
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(url);
    const webLedger = await enterLedger(page);
    const card = (title: string) =>
      webLedger.getByRole("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
    const budgetCard = card("当月预算");
    await expect(budgetCard).toContainText("TWD 0.00 / TWD 350.00");
    await expect(budgetCard).toContainText("USD 0.00 / USD 220.00");
    await budgetCard.getByRole("button", { name: "查看本月预算" }).click();
    await expect(webLedger.getByLabel("预算年份")).toHaveValue(currentMonth.slice(0, 4));
    await expect(webLedger.getByLabel("预算月份")).toHaveValue(currentMonth.slice(5));
    await expect(webLedger.getByLabel("预算币种")).toHaveValue("");
    await expect(webLedger.getByText("当月材料", { exact: true })).toBeVisible();

    const overview = page.getByTestId("ledger-nav-overview");
    await overview.click();
    const recurringCard = card("固定收支下一期");
    await expect(recurringCard).toContainText("1 项启用 · 0 期需处理");
    await recurringCard.getByRole("button", { name: "查看固定收支" }).click();
    await expect(webLedger.getByRole("heading", { name: "固定收支", exact: true })).toBeFocused();
    await expect(webLedger.getByTestId("ledger-recurring-row").filter({ hasText: "工作室固定支出" })).toBeVisible();

    await overview.click();
    const loan = card("贷款补记");
    await expect(loan).toContainText("已补记 0 / 2 期");
    await loan.getByRole("button", { name: "查看贷款补记" }).click();
    await expect(webLedger.getByRole("heading", { name: "贷款", exact: true })).toBeFocused();
    const loanRow = webLedger
      .getByRole("table", { name: "贷款", exact: true })
      .getByRole("row")
      .filter({
        has: page.getByRole("cell", { name: "工位设备贷款", exact: true }),
      });
    await loanRow.hover();
    await loanRow.getByRole("button", { name: "预览贷款历史补记" }).click();
    const preview = page.getByRole("dialog", { name: "预览贷款历史补记" });
    await preview.getByRole("checkbox", { name: "补记第 1 期 2024-02-29" }).check();
    await preview.getByRole("button", { name: "确认所选期次" }).click();
    await expect(preview.getByText("已确认 1 个所选期次。")).toBeVisible();
    await preview.getByRole("button", { name: "取消", exact: true }).click();
    await overview.click();
    await expect(loan).toContainText("已补记 1 / 2 期");
    await expect(byCard("贷款补记")).toContainText("已补记 1 / 2 期");
    expect(await call(desktop, "ledger.records.list", { bookId })).toMatchObject({
      total: 1,
      rows: [{ businessDate: "2024-02-29", record: { type: "expense" } }],
    });
  } finally {
    await browser?.close().catch(() => undefined);
    await close();
  }
});

test("U05 账本九页共用页头，建立空账后按页面显示空态", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 800));
    await enterLedger(page);
    const ledger = activeLedgerSection(page);
    const sections = [
      ["overview", "总览"],
      ["records", "流水"],
      ["accounts", "账户"],
      ["budgets", "预算"],
      ["recurring", "固定收支与贷款"],
      ["calendar", "日历"],
      ["reports", "报表"],
      ["books", "账本设置"],
      ["backups", "导入与恢复"],
    ] as const;
    for (const [id, title] of sections) {
      const nav = page.getByTestId(`ledger-nav-${id}`);
      await expect(nav.locator("svg")).toBeVisible();
      await nav.click();
      await expect(nav).toHaveAttribute("aria-current", "page");
      await expect(ledger.getByRole("heading", { name: title, exact: true, level: 1 })).toBeVisible();
      const select = ledger.getByRole("combobox", { name: "当前账本" });
      await expect(select).toHaveCount(0);
      await expect(
        ledger.getByRole("button", { name: id === "backups" ? "新建账本" : "创建第一个账本", exact: true }),
      ).toBeEnabled();
      if (id === "backups") {
        await expect(ledger.getByRole("button", { name: "预览恢复", exact: true })).toBeEnabled();
      } else {
        await expect(ledger.getByText("还没有账本", { exact: true })).toBeVisible();
      }
    }
    await page.getByTestId("ledger-nav-overview").click();
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "结构检查账本", "首个账户");

    const panel = ledger.getByRole("region", { name: "账本总览", exact: true });
    const trend = panel
      .getByRole("article")
      .filter({ has: page.getByRole("heading", { name: "近六个月收支趋势", exact: true }) });
    await expect(trend).toContainText("近六个月暂无流水。");
    const summary = ledger.getByRole("group", { name: "TWD 本月汇总", exact: true });
    await expect(summary.getByRole("article")).toHaveCount(4);
    await expect(summary.getByRole("heading", { name: "当前账户合计", exact: true })).toBeVisible();
    await expect(summary.locator(".ledger-amount")).toHaveText(Array(4).fill("TWD 0.00"));
    const header = ledger.locator(".hu-page-head");
    await expect
      .poll(() =>
        header.evaluate((element) => {
          const box = element.getBoundingClientRect();
          const select = element.querySelector("select")!.getBoundingClientRect();
          const create = element.querySelector(".hu-page-actions button:first-child")!.getBoundingClientRect();
          const record = element.querySelector(".hu-page-actions button:last-child")!.getBoundingClientRect();
          const close = (a: number, b: number) => Math.abs(a - b) <= 1;
          return (
            select.left > box.left &&
            select.right < create.left &&
            close(select.top, create.top) &&
            record.left > create.right &&
            close(record.top, create.top)
          );
        }),
      )
      .toBe(true);

    await page.getByTestId("ledger-nav-records").click();
    await expect(
      ledger.getByRole("table", { name: "流水明细" }).getByRole("columnheader", { name: "事项", exact: true }),
    ).toBeVisible();
    await expect(ledger.getByText("尚无账本流水。", { exact: true })).toBeVisible();
    await expect(ledger.getByRole("group", { name: "流水期间", exact: true })).toBeVisible();
    await page.getByTestId("ledger-nav-accounts").click();
    await expect(
      ledger.getByRole("table", { name: "资金账户" }).getByRole("cell", { name: "首个账户", exact: true }),
    ).toBeVisible();
    await page.getByTestId("ledger-nav-budgets").click();
    await expect(ledger.getByRole("table", { name: "预算列表", exact: true })).toBeVisible();
    await expect(ledger.getByText("所选期间和币种没有预算。", { exact: true })).toBeVisible();
    await page.getByTestId("ledger-nav-recurring").click();
    await expect(ledger.getByRole("table", { name: "固定收支", exact: true })).toBeVisible();
    await expect(ledger.getByText("还没有固定收支。", { exact: true })).toBeVisible();
    await ledger.getByRole("tab", { name: "贷款", exact: true }).click();
    await expect(ledger.getByRole("table", { name: "贷款", exact: true })).toBeVisible();
    await expect(ledger.getByText("还没有贷款。", { exact: true })).toBeVisible();
    await page.getByTestId("ledger-nav-calendar").click();
    await expect(ledger.getByRole("table", { name: /业务日历/ }).getByRole("columnheader")).toHaveCount(7);
    await page.getByTestId("ledger-nav-reports").click();
    const reportsTrend = ledger
      .getByRole("article")
      .filter({ has: page.getByRole("heading", { name: "收支趋势", exact: true }) });
    await expect(reportsTrend).toContainText("所选期间没有流水。");
    await page.getByTestId("ledger-nav-books").click();
    const bookCard = ledger.getByRole("article").filter({ hasText: "结构检查账本" });
    await expect(bookCard).toContainText("TWD");
    await expect(bookCard).not.toContainText("业务时区");
    await page.getByTestId("ledger-nav-backups").click();
    await expect(
      ledger.getByRole("article").filter({ hasText: "备份与恢复" }).getByRole("button", { name: "准备当前快照" }),
    ).toBeEnabled();
  } finally {
    await close();
  }
});

test("U05 记账后总览、流水、日历和报表对应业务日，筛选无结果保留卡片与表头", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setContentSize(1280, 800);
      win.webContents.setZoomFactor(1.25);
    });
    await enterLedger(page);
    const ledger = activeLedgerSection(page);
    await ledger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(page, "筛选检查账本", "银行");
    const { activeBookId: bookId } = await call<{ activeBookId: string }>(page, "ledger.books.list", {});
    const { businessDate } = await call<{ businessDate: string }>(page, "ledger.accounts.list", { bookId });

    await page.getByTestId("ledger-nav-accounts").click();
    await ledger.getByRole("button", { name: "新增账户" }).click();
    const account = page.getByRole("dialog", { name: "新增资金账户" });
    await account.getByLabel("账户名称").fill("美元账户");
    await account.getByLabel("账户币种").selectOption("USD");
    await account.getByRole("button", { name: "保存账户", exact: true }).click();
    await expect(
      ledger.getByRole("table", { name: "资金账户" }).getByRole("cell", { name: "美元账户", exact: true }),
    ).toBeVisible();

    await page.getByTestId("ledger-nav-overview").click();
    await ledger.getByRole("button", { name: "记一笔" }).click();
    const entry = page.getByRole("dialog", { name: "记一笔" });
    const saveRecord = entry.getByRole("button", { name: "保存流水", exact: true });
    await expect(saveRecord).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() =>
        entry.locator(".hu-modal-body").evaluate((body) => {
          const main = body.querySelector(".hu-form-primary")!.getBoundingClientRect();
          const aside = body.querySelector(".hu-form-aside")!.getBoundingClientRect();
          return {
            twoColumns: aside.left >= main.right && Math.abs(aside.top - main.top) < 2,
            scroll: Math.max(0, body.scrollHeight - body.clientHeight),
          };
        }),
      )
      .toEqual({ twoColumns: true, scroll: 0 });
    await entry.getByLabel("事项").fill("当日材料");
    await entry.getByLabel("资金账户").selectOption({ label: "银行 · TWD" });
    await entry.getByLabel("金额", { exact: true }).fill("12.34");
    await saveRecord.click();
    await expect(entry).toBeHidden();
    await expect(ledger.getByRole("group", { name: "TWD 本月汇总" })).toContainText("TWD 12.34");
    await page.getByTestId("ledger-nav-records").click();
    const table = ledger.getByRole("table", { name: "流水明细" });
    await expect(table.getByRole("row").filter({ hasText: "当日材料" })).toContainText("TWD -12.34");
    await table.getByRole("checkbox", { name: "选择全部行" }).check();
    await expect(ledger.getByRole("button", { name: "批量编辑 1 笔", exact: true })).toBeEnabled();
    await ledger.getByRole("button", { name: "取消选择", exact: true }).click();
    await expect(table.getByRole("checkbox", { name: "选择全部行" })).not.toBeChecked();

    // 将实际内容栏收进 760px 以内，覆盖窄栏的筛选对话框。
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1160, 800));
    await expect
      .poll(() => ledger.locator(".ledger-content").evaluate((node) => node.clientWidth))
      .toBeLessThanOrEqual(760);
    await ledger.getByRole("button", { name: /^筛选(?:\s*\d+)?$/ }).click();
    const filterDialog = page.getByRole("dialog", { name: "筛选流水", exact: true });
    const range = filterDialog.getByRole("group", { name: "流水期间", exact: true });
    await calendarTrigger(range).click();
    const calendar = page.getByRole("dialog", { name: "选择流水期间" });
    await calendar.getByRole("button", { name: "本月", exact: true }).click();
    await expect(calendarTrigger(range)).toBeFocused();
    await filterDialog.getByLabel("搜索流水", { exact: true }).fill("无此事项");
    await filterDialog.getByRole("button", { name: "完成", exact: true }).click();
    await expect(filterDialog).toBeHidden();
    const empty = ledger.locator(".hu-data-table-message").filter({ hasText: "没有匹配的流水。" });
    await expect(empty.getByText("没有匹配的流水。", { exact: true })).toBeVisible();
    await expect(table.getByRole("columnheader").filter({ hasText: /^金额$/ })).toBeVisible();
    await empty.getByRole("button", { name: "清除筛选", exact: true }).click();
    await expect(table.getByRole("cell", { name: "当日材料", exact: true })).toBeVisible();

    await page.getByTestId("ledger-nav-overview").click();
    await expect(ledger.getByRole("group", { name: "TWD 本月汇总" })).toContainText("TWD 12.34");
    await expect(ledger.getByRole("group", { name: businessDate.slice(0, 7) + " 收支", exact: true })).toContainText(
      "TWD 12.34",
    );
    await expect(ledger.getByTestId("ledger-chart-overview-trend")).toHaveCount(0);
    await page.getByTestId("ledger-nav-calendar").click();
    await ledger.getByRole("button", { name: businessDate, exact: true }).click();
    await ledger.getByRole("button", { name: "查看当日完整流水" }).click();
    const detail = page.getByRole("dialog", { name: `${businessDate} 流水`, exact: true });
    await expect(detail.getByRole("rowheader", { name: "当日材料", exact: true })).toBeVisible();
    await detail.getByRole("button", { name: "关闭", exact: true }).click();

    await page.getByTestId("ledger-nav-reports").click();
    await expect(ledger.getByRole("group", { name: "TWD 期间汇总" })).toContainText("TWD 12.34");
    await expect(ledger.getByTestId("ledger-chart-daily-flow")).toHaveCount(0);
    const daily = ledger.getByRole("button", { name: /收入 TWD 0\.00.*支出 TWD 12\.34/ });
    await expect(ledger.getByRole("button", { name: "查看转账明细" })).toHaveCount(0);
    await expect(ledger.getByRole("heading", { name: /收入(分类|账户)分布/ })).toHaveCount(0);
    await daily.press("Enter");
    await expect(detail.getByRole("rowheader", { name: "当日材料", exact: true })).toBeVisible();
    await detail.getByRole("button", { name: "关闭", exact: true }).click();
    await expect(daily).toBeFocused();
    await ledger.getByLabel("报表币种", { exact: true }).selectOption("USD");
    await expect(ledger.getByRole("group", { name: "USD 期间汇总" }).locator(".ledger-amount")).toHaveText(
      Array(3).fill("USD 0.00"),
    );
    await expect(
      ledger.getByRole("article").filter({ has: page.getByRole("heading", { name: "收支趋势", exact: true }) }),
    ).toContainText("所选期间没有流水。");
    await expect(ledger.getByTestId("ledger-chart-daily-flow")).toHaveCount(0);
  } finally {
    await close();
  }
});

test("U05 桌面与 Web 组合类型和账户多选，CSV 沿用当前筛选", async () => {
  const { page: desktop, close } = await openApp({}, withPluginChoices({ ledger: true }));
  let browser: Browser | undefined;
  try {
    await engineReady(desktop);
    // 筛选响应的是渲染器的可用宽度，原生窗口尺寸会受到 Linux 显示环境限制。
    await desktop.setViewportSize({ width: 1400, height: 900 });
    await expect.poll(() => desktop.evaluate(() => window.innerWidth)).toBe(1400);
    await enterLedger(desktop);
    const desktopLedger = activeLedgerSection(desktop);
    await desktopLedger.getByRole("button", { name: "创建第一个账本" }).click();
    await createBook(desktop, "多选筛选账本", "银行");
    const { activeBookId: bookId } = await call<{ activeBookId: string }>(desktop, "ledger.books.list", {});
    const read = () =>
      call<{ book: { revision: string }; zone: string; businessDate: string; accounts: { id: string }[] }>(
        desktop,
        "ledger.accounts.list",
        { bookId },
      );
    const first = (await read()).accounts[0]!.id;
    const createAccount = async (name: string, type: "wallet" | "cash") => {
      const { book, businessDate } = await read();
      return (
        await call<{ id: string }>(desktop, "ledger.accounts.create", {
          bookId,
          expectedRevision: book.revision,
          account: { name, type, currency: "TWD", labels: { accountTypeId: null, bankId: null } },
          openingMinor: "0",
          effectiveBusinessDate: businessDate,
        })
      ).id;
    };
    const wallet = await createAccount("钱包", "wallet");
    const cash = await createAccount("现金", "cash");
    const { businessDate, zone } = await read();
    const common = {
      occurredAt: ledgerBusinessDayRange(businessDate, zone).from,
      payee: null,
      memo: null,
      categoryId: null,
      tagIds: [],
      attachmentIds: [],
    };
    const add = async (title: string, record: Partial<LedgerRecord>) => {
      await call(desktop, "ledger.records.create", {
        bookId,
        expectedRevision: (await read()).book.revision,
        intentKey: randomUUID(),
        title,
        record: { ...common, ...record },
      });
    };
    await add("钱包收入", { type: "income", accountId: wallet, currency: "TWD", amountMinor: "1200" });
    await add("现金收入", { type: "income", accountId: cash, currency: "TWD", amountMinor: "3000" });
    await add("银行支出", { type: "expense", accountId: first, currency: "TWD", amountMinor: "400" });
    await add("账户间转账", {
      type: "transfer",
      fromAccountId: first,
      fromCurrency: "TWD",
      fromAmountMinor: "500",
      toAccountId: wallet,
      toCurrency: "TWD",
      toAmountMinor: "500",
    });

    async function pick(page: Page, ledger: Locator, label: string, choices: string[]) {
      const trigger = ledger.getByRole("button", { name: `按${label}筛选`, exact: true });
      await expect(trigger).toBeVisible();
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: `按${label}筛选`, exact: true });
      await expect(dialog.getByRole("checkbox").first()).toBeFocused();
      for (const choice of choices) await dialog.getByRole("checkbox", { name: choice, exact: true }).check();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    }

    const recordsWidth = (ledger: Locator) =>
      ledger
        .getByRole("region", { name: "流水", exact: true })
        .evaluate((element) => element.getBoundingClientRect().width);

    async function filter(page: Page, ledger: Locator) {
      await page.getByTestId("ledger-nav-records").click();
      await expect(ledger.getByRole("heading", { name: "流水", exact: true, level: 1 })).toBeVisible();
      await expect.poll(() => recordsWidth(ledger)).toBeGreaterThan(760);
      await pick(page, ledger, "类型", ["收入", "转账"]);
      await pick(page, ledger, "账户", ["银行", "钱包"]);
      const table = ledger.getByRole("table", { name: "流水明细", exact: true });
      await expect(table.getByRole("cell", { name: "钱包收入", exact: true })).toBeVisible();
      await expect(table.getByRole("cell", { name: "账户间转账", exact: true })).toHaveCount(1);
      await expect(table.getByRole("cell", { name: "现金收入", exact: true })).toHaveCount(0);
      await expect(table.getByRole("cell", { name: "银行支出", exact: true })).toHaveCount(0);
      await expect(ledger.getByRole("list", { name: "筛选汇总", exact: true })).toContainText("收入 TWD 12.00");
      return table;
    }

    await test.step("桌面流水应用类型和账户组合筛选", () => filter(desktop, desktopLedger));
    const link = await inviteWorkbench(desktop);
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
    await web.goto(link);
    await enterLedger(web);
    const webLedger = activeLedgerSection(web);
    const table = await test.step("独立 Web 应用同一组合筛选", () => filter(web, webLedger));
    const csv = await test.step("独立 Web 下载当前筛选的 CSV", async () => {
      const [download, exported] = await Promise.all([
        web.waitForEvent("download", { timeout: 10_000 }),
        web.waitForResponse(
          (response) =>
            response.request().method() === "POST" &&
            response.url().endsWith("/api/v1/call") &&
            response.request().postDataJSON()?.capability === "ledger.exports.csv",
          { timeout: 10_000 },
        ),
        webLedger.getByRole("button", { name: "导出筛选 CSV", exact: true }).click(),
      ]);
      expect(await exported.json()).toMatchObject({ ok: true });
      return readFileSync(await download.path(), "utf8");
    });
    expect(csv).toContain("钱包收入");
    expect(csv.match(/账户间转账/gu)).toHaveLength(1);
    expect(csv).not.toContain("现金收入");
    expect(csv).not.toContain("银行支出");

    await webLedger.getByRole("button", { name: "移除账户 钱包", exact: true }).click();
    await expect(webLedger.getByRole("button", { name: "按账户筛选", exact: true })).toBeFocused();
    await expect(table.getByRole("cell", { name: "账户间转账", exact: true })).toBeVisible();
    await expect(webLedger.getByRole("list", { name: "筛选汇总", exact: true })).toContainText("收入 TWD 0.00");
    await expect(table.getByRole("cell", { name: "钱包收入", exact: true })).toHaveCount(0);
    await webLedger.getByRole("button", { name: "清除筛选", exact: true }).click();
    await expect(table.getByRole("cell", { name: "现金收入", exact: true })).toBeVisible();
    await expect(table.getByRole("cell", { name: "银行支出", exact: true })).toBeVisible();

    await test.step("独立 Web 窄窗即时筛选并保留已选条件", async () => {
      await web.setViewportSize({ width: 580, height: 900 });
      await expect(web.getByTestId("section-nav-button")).toHaveAccessibleName("打开账本导航");
      await expect(web.getByRole("complementary", { name: "模块侧栏", exact: true })).toBeHidden();
      await expect.poll(() => recordsWidth(webLedger)).toBeLessThanOrEqual(760);
      const openFilters = webLedger.getByRole("button", { name: "筛选", exact: true });
      await expect(openFilters).toBeVisible();
      const selected = table.getByRole("checkbox", { name: "选择第 1 行", exact: true });
      await selected.check();
      await openFilters.click();
      const filters = web.getByRole("dialog", { name: "筛选流水", exact: true });
      await pick(web, filters, "类型", ["转账"]);
      await pick(web, filters, "账户", ["钱包"]);
      await filters.getByLabel("搜索流水").fill("无匹配事项");
      await filters.getByRole("button", { name: "清除筛选", exact: true }).click();
      await expect(filters.getByLabel("搜索流水")).toHaveValue("");
      await web.keyboard.press("Escape");
      await expect(filters).toBeHidden();
      await expect(selected).not.toBeChecked();
      await expect(table.getByRole("cell", { name: "银行支出", exact: true })).toBeVisible();
      await openFilters.click();
      await pick(web, filters, "类型", ["转账"]);
      await filters.getByRole("button", { name: "完成", exact: true }).click();
      await expect(table.getByRole("cell", { name: "账户间转账", exact: true })).toBeVisible();
      await expect(table.getByRole("cell", { name: "银行支出", exact: true })).toHaveCount(0);
      await expect(selected).not.toBeChecked();
    });
  } finally {
    await browser?.close().catch(() => undefined);
    await close();
  }
});

test("P02 两本账切区跨月与导入来源", async () => {
  const { page: desktop, close } = await openApp({}, withPluginChoices({ ledger: true }));
  let browser: Browser | undefined;
  try {
    await engineReady(desktop);
    const setZone = (zone: string) => call(desktop, "settings.update", { patch: { dateTime: { zone } } });
    await setZone("UTC");
    const books = new Map<string, string>();
    for (const name of ["个人账本", "家庭日常"]) {
      const book = await call<{ id: string; revision: string }>(desktop, "ledger.books.create", {
        name,
        defaultCurrency: "CNY",
        firstAccount: { name: "银行" },
      });
      const { accounts } = await call<{ accounts: { id: string }[] }>(desktop, "ledger.accounts.list", {
        bookId: book.id,
      });
      await call(desktop, "ledger.records.create", {
        bookId: book.id,
        expectedRevision: book.revision,
        intentKey: randomUUID(),
        title: `${name}订阅续费`,
        record: {
          type: "expense",
          accountId: accounts[0]!.id,
          currency: "CNY",
          amountMinor: "7800",
          occurredAt: "2026-11-30T16:30:00Z",
          categoryId: null,
          tagIds: [],
          payee: null,
          memo: null,
          attachmentIds: [],
        },
      });
      books.set(book.id, name);
    }

    const link = await inviteWorkbench(desktop);
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(link);
    const ledger = await enterLedger(page);
    await page.getByTestId("ledger-nav-records").click();
    const renewal = ledger.getByRole("row").filter({ hasText: "订阅续费" });
    await expect(renewal).toContainText("2026-11-30");

    await setZone("Asia/Taipei");
    await expect(renewal).toContainText("2026-12-01");
    for (const [bookId, name] of books) {
      await ledger.getByRole("combobox", { name: "当前账本" }).selectOption(bookId);
      await expect(renewal).toContainText(`${name}订阅续费`);
      await expect(renewal).toContainText("2026-12-01");
      const december = await call<RecordsPage>(desktop, "ledger.records.list", {
        bookId,
        filters: { from: "2026-12-01", to: "2026-12-31" },
      });
      expect(december.rows).toMatchObject([
        { businessDate: "2026-12-01", record: { occurredAt: "2026-11-30T16:30:00.000Z", amountMinor: "7800" } },
      ]);
      expect(
        await call(desktop, "ledger.records.list", { bookId, filters: { from: "2026-11-01", to: "2026-11-30" } }),
      ).toMatchObject({ total: 0 });
    }

    await ledger.getByRole("button", { name: "导入账单", exact: true }).click();
    const wizard = page.getByRole("dialog", { name: "导入账单", exact: true });
    await expect(wizard).toContainText("目标账本「家庭日常」");
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      wizard.getByRole("button", { name: "选择文件", exact: true }).click(),
    ]);
    await chooser.setFiles(path.resolve(import.meta.dirname, "../../fixtures/ledger/generic.csv"));
    const sourceZone = wizard.getByLabel("导入数据来源时区");
    await expect(sourceZone).toHaveValue("Asia/Taipei");
    await sourceZone.selectOption("America/New_York");
    expect(await call(desktop, "settings.get", {})).toMatchObject({ dateTime: { zone: "Asia/Taipei" } });
    await wizard.getByRole("button", { name: "跟随全局" }).click();
    await expect(sourceZone).toHaveValue("Asia/Taipei");
    await wizard.getByRole("button", { name: "取消导入" }).click();
    await setZone("UTC");
    await expect(renewal).toContainText("2026-11-30");
  } finally {
    await browser?.close();
    await close();
  }
});

test("UX10 新建账本在正常及减动模式从入场中反向取消，退出后还焦", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    await engineReady(page);
    const trigger = page.getByRole("button", { name: "创建第一个账本" });
    for (const motion of ["standard", "reduced"] as const) {
      await call(page, "settings.update", { patch: { appearance: { motion } } });
      await page.reload();
      await engineReady(page);
      await enterLedger(page);
      await expect(page.locator("html")).toHaveAttribute("data-motion", motion === "standard" ? "full" : "reduced");
      // Hold the real entry shortly after it starts at a low playback rate so keyboard delivery
      // can interrupt it even on slower test hosts. The exit runs at normal speed.
      await page.evaluate(() => {
        const root = document.documentElement;
        delete root.dataset["ledgerDialogExit"];
        const observer = new MutationObserver(() => {
          const dialog = document.querySelector<HTMLDialogElement>('[data-testid="ledger-module"] dialog[open]');
          if (!dialog) return;
          const body = dialog
            .getAnimations()
            .find((animation) => animation.effect instanceof KeyframeEffect && !animation.effect.pseudoElement);
          if (!body || !(body.effect instanceof KeyframeEffect)) return;
          if (dialog.hasAttribute("data-closing")) {
            const frames = body.effect.getKeyframes();
            root.dataset["ledgerDialogExit"] = JSON.stringify({
              duration: body.effect.getTiming().duration,
              opacity: Number(frames[0]?.opacity),
              scale: frames.some((frame) => frame.transform !== undefined),
              inert: dialog.inert,
              name: dialog.querySelector<HTMLInputElement>('[name="name"]')?.value,
            });
            observer.disconnect();
          } else if (!dialog.dataset["interrupted"]) {
            dialog.dataset["interrupted"] = "true";
            body.playbackRate = 0.001;
            body.currentTime = Number(body.effect.getTiming().duration) / 8;
          }
        });
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["open", "data-closing"],
        });
      });
      await trigger.click();
      const form = page.getByRole("dialog", { name: "新建账本" });
      await form.getByLabel("账本名称").fill("退出时保留的输入");
      await page.keyboard.press("Escape");
      await expect(form).toHaveCount(0);
      await expect(trigger).toBeFocused();
      const raw = await page.locator("html").getAttribute("data-ledger-dialog-exit");
      expect(raw).toBeTruthy();
      const observed = JSON.parse(raw!);
      expect(observed).toMatchObject({
        duration: motion === "standard" ? 140 : 80,
        scale: motion === "standard",
        inert: true,
        name: "退出时保留的输入",
      });
      expect(observed.opacity).toBeGreaterThan(0);
      expect(observed.opacity).toBeLessThan(1);
    }
  } finally {
    await close();
  }
});

test("U07 快捷记账校验与取消，摘要、流水、账户和报表按同一笔核对", async () => {
  const { page, app, close } = await openApp({}, withPluginChoices({ tasks: true, ledger: true, notes: false }));
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 800));
    const book = await call<{ id: string }>(page, "ledger.books.create", {
      name: "日常核对",
      defaultCurrency: "CNY",
      firstAccount: { name: "现金" },
    });
    const trigger = page.getByTestId("global-create");
    await trigger.press("End");
    await page.getByRole("group", { name: "快捷新建" }).getByRole("button", { name: "记一笔" }).press("Enter");
    const form = page.getByTestId("ledger-record-form");
    await expect(form).toContainText("日常核对 · CNY");
    await expect(form.getByLabel("交易类型")).toHaveValue("expense");
    await expect(form.getByLabel("资金账户").locator("option:checked")).toHaveText("现金 · CNY");
    const amount = form.getByLabel("金额", { exact: true });
    await expect(amount).toHaveAccessibleDescription("CNY");
    await form.getByLabel("事项").fill("取消这一笔");
    await amount.fill("1.234");
    await form.getByRole("button", { name: "保存流水" }).click();
    await expect(amount).toBeFocused();
    await expect(amount).toHaveAttribute("aria-invalid", "true");
    await expect(amount).toHaveValue("1.234");
    await expect(form.getByLabel("事项")).toHaveValue("取消这一笔");
    await form.getByRole("button", { name: "取消", exact: true }).click();
    await expect(trigger).toBeFocused();
    const list = () => call<RecordsPage>(page, "ledger.records.list", { bookId: book.id });
    expect((await list()).total).toBe(0);

    await enterLedger(page);
    await page.getByTestId("ledger-nav-overview").click();
    const ledger = activeLedgerSection(page);
    await recordEntryButton(page).click();
    await form.getByLabel("事项").fill("当日茶点");
    await amount.fill("12.30");
    await form.getByRole("button", { name: "保存流水" }).click();
    await expect(form).toBeHidden();
    expect(await list()).toMatchObject({
      total: 1,
      rows: [{ title: "当日茶点", record: { type: "expense", currency: "CNY", amountMinor: "1230" } }],
    });
    const summary = ledger.getByRole("group", { name: "CNY 本月汇总" });
    await expect(summary.locator(".ledger-amount")).toHaveText(["CNY -12.30", "CNY 0.00", "CNY 12.30", "CNY -12.30"]);
    const expense = summary.getByRole("button", { name: "本月支出 CNY 12.30，查看流水", exact: true });
    await expect(expense).toBeVisible();
    expect(
      await expense.evaluate((button) => {
        const card = button.closest("article")!;
        return (
          button instanceof HTMLButtonElement &&
          button.offsetWidth === card.clientWidth &&
          button.offsetHeight === card.clientHeight
        );
      }),
    ).toBe(true);
    await expense.press("Enter");
    const table = ledger.getByRole("table", { name: "流水明细" });
    const row = table.getByRole("row").filter({ hasText: "当日茶点" });
    await expect(row).toContainText("CNY -12.30");
    await row.getByRole("button", { name: "当日茶点", exact: true }).click();
    const detail = page.getByRole("dialog", { name: "查看流水" });
    await expect(detail).toContainText("日常核对");
    await expect(detail).toContainText("现金");
    await expect(detail).toContainText("CNY -12.30");
    await detail.getByRole("button", { name: "返回流水" }).click();
    await page.getByTestId("ledger-nav-overview").click();
    await summary.getByRole("button", { name: /当前账户合计.*查看账户/ }).click();
    const accounts = ledger.getByRole("table", { name: "资金账户" });
    await expect(accounts.getByRole("row").filter({ hasText: "现金" })).toContainText("CNY -12.30");
    await accounts.getByRole("button", { name: "现金", exact: true }).click();
    await expect(row).toContainText("CNY -12.30");
    await page.getByTestId("ledger-nav-accounts").click();
    await expect(accounts).toBeVisible();
    await page.getByTestId("ledger-nav-reports").click();
    const report = ledger.getByRole("group", { name: "CNY 期间汇总" });
    await expect(report.locator(".ledger-amount")).toHaveText(["CNY 0.00", "CNY 12.30", "CNY -12.30"]);
    await report.getByRole("button", { name: /期间支出.*查看流水/ }).press("Enter");
    await expect(
      page.getByRole("dialog", { name: "支出明细" }).getByRole("row").filter({ hasText: "当日茶点" }),
    ).toContainText("CNY -12.30");
  } finally {
    await close();
  }
});

test("U07 Web 跨月快切后核对排序、窄栏图表与表格，换账本重置期间", async () => {
  const { page: desktop, close } = await openApp({}, withPluginChoices({ ledger: true }));
  let browser: Browser | undefined;
  try {
    await engineReady(desktop);
    const book = await call<{ id: string }>(desktop, "ledger.books.create", {
      name: "月末核对",
      defaultCurrency: "CNY",
      firstAccount: { name: "现金" },
    });
    const accounts = () =>
      call<{ book: { revision: string }; zone: string; businessDate: string; accounts: { id: string }[] }>(
        desktop,
        "ledger.accounts.list",
        { bookId: book.id },
      );
    const { businessDate } = await accounts();
    const first = Date.parse(businessDate.slice(0, 7) + "-01T00:00:00Z");
    const previous = new Date(first - 86_400_000).toISOString().slice(0, 7);
    for (const [days, title, amountMinor] of [
      [35, "前月餐费", "500"],
      [2, "上月文具", "120"],
      [1, "上月茶点", "503"],
      [0, "本月车票", "800"],
    ] as const) {
      const view = await accounts();
      const date = days === 0 ? businessDate : new Date(first - days * 86_400_000).toISOString().slice(0, 10);
      await call(desktop, "ledger.records.create", {
        bookId: book.id,
        expectedRevision: view.book.revision,
        intentKey: randomUUID(),
        title,
        record: {
          type: "expense",
          accountId: view.accounts[0]!.id,
          currency: "CNY",
          amountMinor,
          occurredAt: ledgerBusinessDayRange(date, view.zone).from,
          categoryId: null,
          tagIds: [],
          payee: null,
          memo: null,
          attachmentIds: [],
        },
      });
    }
    const link = await inviteWorkbench(desktop);
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    await page.goto(link);
    await enterLedger(page);
    const ledger = activeLedgerSection(page);
    const month = ledger.getByRole("group", { name: "切换月份" });
    await expect(ledger.getByRole("group", { name: "CNY 本月汇总" })).toContainText("CNY 8.00");
    for (const name of ["上个月", "下个月", "上个月"]) await month.getByRole("button", { name, exact: true }).click();
    const summary = ledger.getByRole("group", { name: "CNY " + previous + " 汇总" });
    // The opening balance takes effect today. Earlier expenses affect the previous period only.
    await expect(summary.locator(".ledger-amount")).toHaveText(["CNY -8.00", "CNY 0.00", "CNY 6.23", "CNY -6.23"]);
    const chart = ledger.getByTestId("ledger-chart-overview-trend");
    const canvas = chart.locator("canvas").first();
    await expect(canvas).toBeVisible();
    const wide = await canvas.evaluate((node) => node.getBoundingClientRect().width);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(() => summary.evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").length))
      .toBe(2);
    await expect
      .poll(() =>
        chart.evaluate((node, initial) => {
          const width = node.querySelector("canvas")?.getBoundingClientRect().width ?? 0;
          return width > 0 && width < initial && Math.abs(width - node.clientWidth) <= 1
            ? "ok"
            : [width, initial, node.clientWidth];
        }, wide),
      )
      .toBe("ok");
    await ledger.getByRole("button", { name: /^月度趋势数据/ }).press("Enter");
    const trend = ledger.getByRole("table", { name: "月度趋势数据" });
    await expect(trend.getByRole("row").filter({ hasText: previous })).toContainText("CNY 6.23");
    await page.setViewportSize({ width: 1440, height: 900 });
    await summary.getByRole("button", { name: /支出.*查看流水/ }).click();
    const rows = ledger.getByRole("table", { name: "流水明细" }).locator("tbody tr");
    await expect(rows).toHaveCount(2);
    await expect(rows).toContainText(["上月茶点", "上月文具"]);
    await page.getByTestId("ledger-nav-overview").click();
    await expect(summary).toContainText("CNY 6.23");
    await ledger.getByLabel("当前账本").selectOption({ label: "＋ 新建账本" });
    await createBook(page, "另一账本", "钱包", "TWD");
    await expect(ledger.getByLabel("当前账本").locator("option:checked")).toHaveText("另一账本");
    await expect(ledger.getByRole("group", { name: "TWD 本月汇总" }).locator(".ledger-amount")).toHaveText(
      Array(4).fill("TWD 0.00"),
    );
    await expect(ledger.getByText("上月茶点")).toHaveCount(0);
  } finally {
    await browser?.close().catch(() => undefined);
    await close();
  }
});

test("U07 跨币转账拒绝截断，分别按日元和科威特第纳尔核对两端", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    await engineReady(page);
    const book = await call<{ id: string; revision: string }>(page, "ledger.books.create", {
      name: "外币账本",
      defaultCurrency: "JPY",
      firstAccount: { name: "日元" },
    });
    const ref = { bookId: book.id };
    const { businessDate } = await call<{ businessDate: string }>(page, "ledger.accounts.list", ref);
    await call(page, "ledger.accounts.create", {
      ...ref,
      expectedRevision: book.revision,
      account: { name: "第纳尔", type: "wallet", currency: "KWD", labels: { accountTypeId: null, bankId: null } },
      openingMinor: "0",
      effectiveBusinessDate: businessDate,
    });
    await enterLedger(page);
    await page.getByTestId("ledger-nav-accounts").click();
    await recordEntryButton(page).click();
    const form = page.getByTestId("ledger-record-form");
    await form.getByLabel("事项").fill("双币划转");
    await form.getByLabel("交易类型").selectOption("transfer");
    await form.getByLabel("转出账户").selectOption({ label: "日元 · JPY" });
    await form.getByLabel("转入账户").selectOption({ label: "第纳尔 · KWD" });
    const outgoing = form.getByLabel("金额", { exact: true });
    const incoming = form.getByLabel("转入实际金额");
    await expect(outgoing).toHaveAccessibleDescription("JPY");
    await expect(incoming).toHaveAccessibleDescription("KWD");
    await outgoing.fill("1234");
    await incoming.fill("2.3456");
    await form.getByRole("button", { name: "保存流水" }).click();
    await expect(incoming).toBeFocused();
    await expect(incoming).toHaveValue("2.3456");
    await expect(outgoing).toHaveValue("1234");
    expect((await call<RecordsPage>(page, "ledger.records.list", ref)).total).toBe(0);
    await incoming.fill("2.345");
    await form.getByRole("button", { name: "保存流水" }).click();
    await expect(form).toBeHidden();
    const ledger = activeLedgerSection(page);
    const accounts = ledger.getByRole("table", { name: "资金账户" });
    await expect(accounts.getByRole("row").filter({ hasText: "日元" })).toContainText("JPY -1,234");
    await expect(accounts.getByRole("row").filter({ hasText: "第纳尔" })).toContainText("KWD 2.345");
    await accounts.getByRole("button", { name: "第纳尔", exact: true }).click();
    const row = ledger.getByRole("table", { name: "流水明细" }).getByRole("row").filter({ hasText: "双币划转" });
    await expect(row).toContainText("JPY -1,234 → KWD +2.345");
    await row.getByRole("button", { name: "编辑 双币划转" }).click();
    await expect(outgoing).toHaveValue("1234");
    await expect(incoming).toHaveValue("2.345");
    await form.getByRole("button", { name: "取消", exact: true }).click();
    await page.getByTestId("ledger-nav-reports").click();
    await expect(ledger.getByRole("button", { name: /转账 1 笔/ })).toBeVisible();
    await expect(ledger.getByTestId("ledger-chart-daily-flow")).toHaveCount(0);
    await ledger.getByRole("button", { name: "查看转账明细" }).press("Enter");
    await expect(page.getByRole("dialog", { name: "转账明细" })).toContainText("双币划转");
    await page.keyboard.press("Escape");
    expect(await call(page, "ledger.records.list", ref)).toMatchObject({
      total: 1,
      rows: [{ record: { type: "transfer", fromAmountMinor: "1234", toAmountMinor: "2345" } }],
    });
  } finally {
    await close();
  }
});
