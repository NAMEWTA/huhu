import { expect, test, type Page } from "@playwright/test";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { capture } from "../helpers/p7-capture.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.skip(process.env["HUHU_P7_CAPTURE"] !== "1", "P7 产品逐页取证");
test.setTimeout(120000);
test.use({ trace: "off", screenshot: "off", video: "off" });

async function enter(id: string, run: (page: Page) => Promise<void>) {
  const app = await openApp({}, withPluginChoices({ tasks: true, notes: true, ledger: true, mail: true }));
  try {
    const { page } = app;
    await engineReady(page);
    const win = await app.app.browserWindow(page);
    await win.evaluate((native) => native.setContentSize(1440, 900));
    await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([1440, 900]);
    await page.locator('[data-region="rail"] [data-module-id="' + id + '"]').click();
    await run(page);
  } finally {
    await app.close();
  }
}

async function panel(page: Page, id: string, label: string, title = label) {
  const button = page.getByRole("button", { name: label, exact: true });
  await button.click();
  const dialog = page.getByRole("dialog", { name: title, exact: true });
  await expect(dialog).toBeVisible();
  await capture(page, id);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(button).toBeVisible();
}

test("P7 账本创建、页签、取消与回读", async () => {
  await enter("ledger", async (page) => {
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await button("创建第一个账本").click();
    const create = page.getByRole("dialog", { name: "新建账本", exact: true });
    await create.getByLabel("账本名称").fill("山海工作室");
    await create.getByLabel("首个资金账户").fill("工作室账户");
    await capture(page, "ledger-new-book");
    await create.getByRole("button", { name: "创建账本", exact: true }).click();
    await expect(create).toBeHidden();
    await expect(page.getByRole("region", { name: "账本总览" })).toBeVisible();
    const read = () => call<{ activeBookId: string }>(page, "ledger.books.list", {});
    const saved = await read();
    expect(saved.activeBookId).toBeTruthy();
    await capture(page, "ledger");
    await panel(page, "ledger-create", "记一笔");
    await panel(page, "ledger-arrange", "调整总览卡片");
    await panel(page, "ledger-journal", "财务笔记", "账本财务笔记");
    for (const section of ["records", "accounts", "budgets", "recurring", "calendar", "reports", "books", "backups"]) {
      const target = page.getByTestId("ledger-nav-" + section);
      await target.click();
      await expect(target).toHaveAttribute("aria-current", /page|true/);
      if (section === "accounts") await expect(page.getByRole("table", { name: "资金账户" })).toContainText("工作室账户");
      await capture(page, "ledger-" + section);
      if (section === "records") await panel(page, "ledger-import", "导入账单");
      if (section === "accounts") {
        await panel(page, "ledger-account-new", "新增账户", "新增资金账户");
        await panel(page, "ledger-dictionary-new", "新增字典条目", "编辑分类与标签");
      }
      if (section === "budgets") await panel(page, "ledger-budget-new", "新增预算");
      if (section === "recurring") await panel(page, "ledger-recurring-new", "新建固定收支");
    }
    await page.getByTestId("ledger-nav-overview").click();
    await expect(button("调整总览卡片")).toBeVisible();
    expect(await read()).toEqual(saved);
  });
});

test("P7 邮件本地收取、往来、草稿和取消", async () => {
  const subject = "周五的校对安排";
  const imap = await openImapFixture({
    message: {
      uid: 1,
      uidValidity: 42,
      subject,
      source: `From: =?UTF-8?B?${Buffer.from("林可").toString("base64")}?= <sender@example.test>\r\nTo: reader@example.test\r\nSubject: ${subject}\r\nDate: ${new Date().toUTCString()}\r\n\r\n请核对北入口无障碍路线。\r\n`,
    },
  });
  try {
    await enter("mail", async (page) => {
      await panel(page, "mail-account", "添加第一个邮箱", "添加邮箱");
      const endpoint = { host: "127.0.0.1", port: imap.port, security: "none" } as const;
      const { setupId } = await call<{ setupId: string }>(page, "mail.accounts.testConnection", {
        settings: { provider: "custom_imap", email: "reader@example.test", label: "工作邮箱", auth: "password", imap: endpoint, smtpEnabled: false, smtp: endpoint },
        password: "local-fixture",
      });
      const { accountId } = await call<{ accountId: string }>(page, "mail.accounts.save", { setupId, folders: ["INBOX"] });
      await call(page, "mail.sync.refresh", { accountId, folder: "INBOX" });
      await page.reload();
      await engineReady(page);
      await page.locator('[data-region="rail"] [data-module-id="mail"]').click();
      const row = page.getByTestId("mail-conversation-row").filter({ hasText: /林可|sender@example.test/ });
      await expect(row).toBeVisible();
      await capture(page, "mail");
      await row.click();
      const item = page.getByRole("region", { name: "往来邮件" }).getByRole("button", { name: subject, exact: true });
      await expect(item).toBeVisible();
      await capture(page, "mail-contact");
      await item.click();
      await expect(page.getByText("请核对北入口无障碍路线。", { exact: true })).toBeVisible();
      await capture(page, "mail-read");
      await panel(page, "mail-search", "搜索邮件", "搜索已缓存邮件");
      await panel(page, "mail-settings", "邮件设置");
      await panel(page, "mail-drafts", "草稿");
      await panel(page, "mail-outbox", "发件箱");
      await page.getByRole("button", { name: "写信", exact: true }).click();
      const compose = page.getByRole("form", { name: "写信" });
      const title = compose.getByRole("textbox", { name: "主题", exact: true });
      await title.fill(subject);
      await capture(page, "mail-compose");
      await title.press("Escape");
      const cancel = page.getByRole("dialog", { name: "丢弃草稿？" });
      await expect(cancel.getByRole("button", { name: "继续编辑" })).toBeFocused();
      await capture(page, "mail-discard");
      await cancel.getByRole("button", { name: "丢弃草稿", exact: true }).click();
      await expect(compose).toBeHidden();
    });
  } finally {
    await imap.close();
  }
});

test("P7 插件中心目录、筛选和取消恢复默认", async () => {
  await enter("plugins", async (page) => {
    const rows = page.getByTestId("plugin-row");
    const tasks = rows.and(page.locator('[data-plugin="tasks"]'));
    await expect(tasks).toBeVisible();
    await capture(page, "plugins");
    await tasks.click();
    await expect(page.getByTestId("plugin-detail")).toContainText("任务");
    await capture(page, "plugins-detail");
    const search = page.getByRole("searchbox", { name: "搜索插件" });
    await search.fill("账本");
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("账本");
    await capture(page, "plugins-filter");
    await search.fill("无此插件 P7");
    await expect(rows).toHaveCount(0);
    await capture(page, "plugins-empty");
    await search.fill("");
    await tasks.click();
    await page.getByTestId("plugin-restore").click();
    const confirm = page.getByRole("dialog", { name: "恢复插件默认？" });
    await expect(confirm).toBeVisible();
    await capture(page, "plugins-restore");
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    await expect(page.getByTestId("plugin-restore")).toBeEnabled();
    await page.getByTestId("plugin-discover-open").click();
    await expect(page.getByTestId("plugin-example").first()).toBeVisible();
    await capture(page, "plugins-discover");
    await page.getByRole("button", { name: "返回插件中心" }).click();
    for (const section of ["runtime", "permissions", "installed"]) {
      const tab = page.getByTestId("plugins-nav-" + section);
      await tab.click();
      await expect(tab).toHaveAttribute("aria-current", "page");
      if (section !== "installed") await capture(page, "plugins-" + section);
    }
  });
});

test("P7 本机网关目录、端口与取消导入", async () => {
  await enter("gateway", async (page) => {
    const configure = page.getByTestId("gateway-mcp-config");
    await expect(configure).toBeVisible();
    await capture(page, "gateway");
    await configure.click();
    const dialog = page.getByTestId("gateway-mcp-dialog");
    await expect(dialog).toBeVisible();
    await capture(page, "gateway-config");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    for (const name of ["Resources", "Templates", "Prompts", "Tools"]) {
      await page.getByRole("tab", { name, exact: true }).click();
      await expect(page.getByTestId("mcp-" + name.toLowerCase())).toBeVisible();
      if (name !== "Tools") await capture(page, "gateway-" + name.toLowerCase());
    }
    await page.getByRole("button", { name: "管理外部来源" }).click();
    await expect(page.getByRole("heading", { name: "外部 MCP 服务", exact: true })).toBeVisible();
    await panel(page, "gateway-source", "添加服务", "添加 MCP 服务");
    await panel(page, "gateway-import", "导入 JSON", "导入 MCP 配置");
    for (const section of ["cli", "server", "desktop", "mcp"]) {
      const tab = page.getByTestId("gateway-nav-" + section);
      await tab.click();
      await expect(tab).toHaveAttribute("aria-current", "page");
      if (section !== "mcp") await capture(page, "gateway-" + section);
    }
    await expect(configure).toBeVisible();
  });
});
