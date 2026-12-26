import { test, expect } from "@playwright/test";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import type { BookList } from "../../../plugins/ledger/src/shared/books.js";
import type { ReportsPreferences } from "../../../plugins/ledger/src/shared/reports.js";

test("A21 账本字段标签可定位控件，财务健康分类能保存、重开和恢复默认", async () => {
  const { page, close } = await openOwnedApp({}, withPluginChoices({ ledger: true }));
  try {
    await engineReady(page);
    await page.getByRole("button", { name: "账本", exact: true }).first().click();
    const panel = page.getByTestId("ledger-module").locator('.ledger-sections > [data-layer="active"]');
    await panel.getByRole("button", { name: "创建第一个账本" }).click();
    const create = page.getByRole("dialog", { name: "新建账本" });
    const name = create.getByLabel("账本名称", { exact: true });
    await name.fill("评分验收");
    await create.getByLabel("默认币种").selectOption("CNY");
    await create.getByLabel("首个资金账户").fill("日常账户");
    await create.locator("label").filter({ hasText: "账本名称" }).click();
    await expect(name).toBeFocused();
    await create.getByRole("button", { name: "创建账本", exact: true }).click();
    await expect(create).toBeHidden();
    await expect(panel.getByRole("navigation", { name: "预算与期次指引" }).getByRole("button")).toHaveCount(3);
    const { activeBookId, books } = await call<BookList>(page, "ledger.books.list", {});
    const book = books.find((row) => row.id === activeBookId)!;
    const { id } = await call<{ id: string }>(page, "ledger.dictionaries.save", {
      bookId: book.id,
      expectedRevision: book.revision,
      kind: "category",
      name: "版税",
      status: "active",
    });
    await page.getByTestId("ledger-nav-reports").click();
    await expect(panel.getByLabel("报表币种")).toHaveValue("CNY");
    const open = panel.getByRole("button", { name: "财务健康分类", exact: true });
    const dialog = page.getByRole("dialog", { name: "财务健康分类" });
    const passive = dialog.getByRole("group", { name: /被动收入分类/ }).getByRole("checkbox", { name: "版税" });
    await open.click();
    await passive.focus();
    await passive.press("Space");
    await expect(passive).toBeChecked();
    await dialog.getByRole("button", { name: "保存分类" }).click();
    await expect(dialog).toBeHidden();
    const read = () => call<ReportsPreferences>(page, "ledger.reports.preferences", { bookId: book.id });
    expect((await read()).healthCategories).toEqual({ passiveIncome: [id], insurance: [] });
    await page.getByTestId("ledger-nav-overview").click();
    await expect(panel.getByRole("navigation", { name: "预算与期次指引" })).toBeVisible();
    await page.getByTestId("ledger-nav-reports").click();
    await open.click();
    await expect(passive).toBeChecked();
    await dialog.getByRole("button", { name: "恢复默认分类" }).click();
    await expect(dialog).toBeHidden();
    expect((await read()).healthCategories).toBeNull();
  } finally {
    await close();
  }
});
