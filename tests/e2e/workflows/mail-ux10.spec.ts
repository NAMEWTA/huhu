import { chromium, expect, test } from "@playwright/test";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test("邮件自动识别服务商，自动验证本机邮箱并在手机返回选中的往来", async () => {
  test.setTimeout(120_000);
  const mailbox = await openImapFixture({
    message: {
      uid: 1,
      uidValidity: 42,
      subject: "早于今天的邮件",
      source: "From: Teammate <sender@example.test>\r\nTo: fixture@example.test\r\nSubject: Archive fixture\r\nDate: Sun, 01 Nov 2026 10:00:00 GMT\r\n\r\nA prior message.\r\n",
    },
  });
  try {
    const { page, close } = await openApp({}, withPluginChoices({ mail: true }));
    try {
      await engineReady(page);
      await page.setViewportSize({ width: 1440, height: 950 });
      expect(await call(page, "mail.sync.settings", {})).toMatchObject({ available: true, accounts: [] });
      await page.getByRole("button", { name: "邮件", exact: true }).first().click();
      await page.getByRole("button", { name: "添加第一个邮箱", exact: true }).click();
      const add = page.getByRole("dialog", { name: "添加邮箱", exact: true });
      const email = add.getByLabel("邮箱地址（必填）");
      await email.fill("fixture@gmail.com");
      await expect(add.getByLabel("邮箱提供商")).toHaveValue("gmail");
      await expect(add.getByLabel("认证方式")).toHaveValue("oauth2");
      await email.fill("fixture@qq.com");
      await expect(add.getByLabel("邮箱提供商")).toHaveValue("qq");
      await expect(add.getByLabel("IMAP 主机")).toBeHidden();
      await email.fill("fixture@example.test");
      await add.locator('input[name="password"]').fill("fixture-loopback-password");
      await add.getByLabel("IMAP 主机").fill("127.0.0.1");
      await add.getByLabel("IMAP 端口").fill(String(mailbox.port));
      await add.getByLabel("IMAP 安全模式").selectOption("none");
      await add.getByLabel("启用 SMTP 发送").uncheck();
      await add.getByRole("button", { name: "下一步", exact: true }).click();
      await expect(add.getByRole("button", { name: "保存邮箱" })).toBeVisible();
      await add.getByRole("button", { name: "保存邮箱" }).click();
      await expect(add).toBeHidden();

      const row = page.getByRole("complementary", { name: "邮箱账号" }).getByTestId("mail-account-row").filter({ hasText: "fixture@example.test" });
      await row.getByRole("button", { name: "刷新 fixture@example.test" }).press("Enter");
      const conversation = page.getByTestId("mail-conversation-row").first();
      await expect(conversation).toBeVisible();
      await expect(page.getByLabel("时间", { exact: true })).toHaveValue("all");

      const { link } = await createWebAccess(page, await startLocalHost(page), "邮件手机验收");
      const url = new URL(link);
      url.pathname = "/mail";
      const browser = await chromium.launch();
      try {
        const web = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "zh-CN" });
        await connectWebWorkbench(web, url.href);
        const accounts = web.getByRole("button", { name: "切换邮箱", exact: true });
        await accounts.tap();
        const drawer = web.getByRole("dialog", { name: "邮箱账号", exact: true });
        await expect(drawer).toBeVisible();
        await drawer.getByRole("button", { name: "fixture@example.test", exact: true }).tap();
        await expect(drawer).toBeHidden();
        const contact = web.getByTestId("mail-conversation-row").first();
        await contact.tap();
        await web.getByRole("region", { name: "往来邮件" }).getByRole("button", { name: "早于今天的邮件" }).tap();
        await expect(web.getByText("A prior message.", { exact: true })).toBeVisible();
        await web.getByTestId("mail-pane-back").tap();
        await expect(contact).toBeFocused();
      } finally {
        await browser.close();
      }
    } finally {
      await close();
    }
  } finally {
    await mailbox.close();
  }
});
