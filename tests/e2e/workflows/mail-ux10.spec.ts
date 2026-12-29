import { chromium, expect, test, type Route } from "@playwright/test";
import { loopbackSmtp } from "../../../plugins/mail/test/fixtures/smtp.js";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test("邮件自动识别服务商，自动验证本机邮箱并在手机返回选中的往来", async () => {
  test.setTimeout(120_000);
  const mailbox = await openImapFixture({
    windows: {
      "Container/Projects": { uidValidity: 43, messages: [] },
      INBOX: {
        uidValidity: 42,
        messages: [
          {
            uid: 1,
            uidValidity: 42,
            seen: true,
            subject: "另一个联系人",
            source:
              "From: Other <other@example.test>\r\nTo: fixture@example.test\r\nSubject: Other fixture\r\nDate: Sat, 31 Oct 2026 10:00:00 GMT\r\n\r\nAnother message.\r\n",
          },
          {
            uid: 2,
            uidValidity: 42,
            subject: "早于今天的邮件",
            source:
              "From: Teammate <sender@example.test>\r\nTo: fixture@example.test\r\nSubject: Archive fixture\r\nMessage-ID: <archive@example.test>\r\nDate: Sun, 01 Nov 2026 10:00:00 GMT\r\n\r\nA prior message.\r\n",
          },
        ],
      },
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
      await add.getByRole("checkbox", { name: "Container/Projects" }).check();
      await add.getByRole("button", { name: "保存邮箱" }).click();
      await expect(add).toBeHidden();

      const row = page
        .getByRole("complementary", { name: "邮箱账号" })
        .getByTestId("mail-account-row")
        .filter({ hasText: "fixture@example.test" });
      await row.getByRole("button", { name: "刷新 fixture@example.test" }).press("Enter");
      const conversation = page.getByTestId("mail-conversation-row").filter({ hasText: "sender@example.test" });
      await expect(conversation).toBeVisible();
      await expect(page.getByLabel("时间", { exact: true })).toHaveValue("all");
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await row.getByRole("button", { name: "fixture@example.test", exact: true }).click();
      const syncFolder = page.getByRole("button", { name: "同步目录", exact: true });
      const rowRefresh = row.getByRole("button", { name: "刷新 fixture@example.test" });
      await expect(syncFolder).toBeEnabled();
      const originalWidth = await syncFolder.evaluate((node) => node.getBoundingClientRect().width);
      const releaseSync = Promise.withResolvers<void>();
      let syncCalls = 0;
      let sent: Promise<void> | undefined;
      const holdSync = async (route: Route) => {
        if (route.request().postDataJSON()?.capability !== "mail.sync.refresh") return route.fallback();
        syncCalls++;
        sent = releaseSync.promise.then(() => route.continue());
        await sent;
      };
      await page.route("**/api/v1/call", holdSync);
      try {
        await syncFolder.press("Enter");
        await expect.poll(() => syncCalls).toBe(1);
        await expect(rowRefresh.locator(".hu-spin")).toHaveCount(1);
        await expect(syncFolder.locator(".hu-spin")).toHaveCount(1);
        await expect
          .poll(() =>
            syncFolder
              .locator(".hu-spin")
              .evaluate((icon) =>
                icon
                  .getAnimations()
                  .some(
                    (animation) =>
                      animation instanceof CSSAnimation &&
                      animation.animationName === "hu-spin" &&
                      animation.playState === "running",
                  ),
              ),
          )
          .toBe(true);
        expect.soft(await syncFolder.evaluate((node) => node.getBoundingClientRect().width)).toBe(originalWidth);
        const columns = page.locator(".hu-mail-account-columns");
        await page.setViewportSize({ width: 820, height: 950 });
        await expect(columns).toHaveAttribute("data-accounts-inline", "false");
        await expect(syncFolder).toBeVisible();
        await expect(syncFolder).toHaveAttribute("aria-busy", "true");
        await expect(syncFolder).toBeDisabled();
        await expect(syncFolder.locator(".hu-spin")).toHaveCount(0, { timeout: 12_000 });
        await expect(syncFolder).toBeVisible();
        await expect(page.getByRole("status").filter({ hasText: "正在同步目录" })).toBeVisible();
        await syncFolder.evaluate((button: HTMLButtonElement) => button.click());
        await page.setViewportSize({ width: 1440, height: 950 });
        await expect(columns).toHaveAttribute("data-accounts-inline", "true");
        await expect(rowRefresh).toHaveAttribute("aria-busy", "true");
        await expect(syncFolder).toHaveAttribute("aria-busy", "true");
        await expect(syncFolder).toBeDisabled();
        await expect(page.getByRole("status").filter({ hasText: "正在同步目录" })).toBeVisible();
        expect(await rowRefresh.locator(".hu-spin").count()).toBe(0);
        expect(syncCalls).toBe(1);
      } finally {
        releaseSync.resolve();
        await sent;
        await page.unroute("**/api/v1/call", holdSync);
      }
      await expect(syncFolder).toBeEnabled();
      await expect(rowRefresh).not.toHaveAttribute("aria-busy", "true");
      await expect(conversation).toBeVisible();

      const rail = page.locator('[data-shell-rail-item][data-module-id="mail"]');
      const dot = rail.locator(".shell-rail-dot");
      await expect(rail).toHaveAttribute("aria-description", "1 封未读");
      await expect(dot).toBeVisible();
      await expect(conversation).toContainText("1 封未读");
      const filter = page.getByRole("searchbox", { name: "按联系人筛选" });
      await filter.fill("OTHER");
      await expect(conversation).toHaveCount(0);
      await expect(page.getByTestId("mail-conversation-row")).toContainText("other@example.test");
      await filter.fill("");
      await conversation.click();
      const timeline = page.getByRole("region", { name: "往来邮件" });
      const subject = timeline.getByRole("button", { name: "早于今天的邮件", exact: true });
      await expect(timeline.getByText("未读", { exact: true })).toBeVisible();
      await subject.press("Enter");
      await expect(timeline.getByText("已读 · 服务器已确认")).toBeVisible();
      await expect(dot).toHaveCount(0);
      await expect(rail).not.toHaveAttribute("aria-description", /未读/);
      await expect(conversation).not.toContainText("未读");
      const more = timeline.getByRole("button", { name: "邮件操作 早于今天的邮件" });
      await more.press("ArrowDown");
      await expect(page.getByRole("menuitem", { name: "标为未读" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(more).toBeFocused();
      await more.click();
      await page.getByRole("menuitem", { name: "标为未读" }).click();
      await expect(timeline.getByRole("button", { name: "标为已读" })).toBeEnabled();
      await expect(rail).toHaveAttribute("aria-description", "1 封未读");
      await expect(dot).toBeVisible();
      await expect(conversation).toContainText("1 封未读");
      expect(mailbox.storeRequests.at(-1)).toContain("-FLAGS");
      await rail.hover();
      await expect(page.locator("[data-rail-tip]").filter({ hasText: "邮件 · 1 封未读" })).toBeVisible();

      await more.click();
      await page.getByRole("menuitem", { name: "回复", exact: true }).click();
      const reply = page.getByRole("form", { name: "回复邮件" });
      const body = reply.getByRole("textbox", { name: "正文" });
      await expect(body).toContainText("A prior message.");
      await body.fill("跨会话保留的回复");
      await page.getByTestId("mail-conversation-row").filter({ hasText: "other@example.test" }).click();
      await expect(timeline.getByRole("button", { name: "另一个联系人", exact: true })).toBeVisible();
      await expect(body).toContainText("跨会话保留的回复");
      await conversation.click();
      await more.click();
      await page.keyboard.press("Escape");
      await expect(more).toBeFocused();
      await expect(body).toContainText("跨会话保留的回复");
      await expect(reply.getByRole("button", { name: "发送邮件" })).toBeDisabled();
      await reply.getByRole("button", { name: "关闭写信" }).click();
      await page.getByRole("button", { name: "保存草稿并关闭" }).click();
      await expect(reply).toBeHidden();
      const folders = page.getByRole("navigation", { name: "邮箱文件夹" });
      await folders.getByRole("button", { name: /Projects/ }).click();
      await expect(folders.getByRole("button", { name: /Projects/ })).toHaveAttribute("aria-current", "true");
      await folders.getByRole("button", { name: "INBOX", exact: true }).click();
      await page.getByRole("button", { name: "草稿", exact: true }).click();
      await page.getByRole("button", { name: "继续编辑", exact: true }).click();
      await expect(body).toContainText("跨会话保留的回复");
      await expect(reply.getByLabel("收件人", { exact: true })).toHaveValue("sender@example.test");
      await reply.getByRole("button", { name: "关闭写信" }).click();

      const { link } = await createWebAccess(page, await startLocalHost(page), "邮件手机验收");
      const url = new URL(link);
      url.pathname = "/mail";
      const browser = await chromium.launch();
      try {
        const web = await browser.newPage({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
          locale: "zh-CN",
        });
        await connectWebWorkbench(web, url.href);
        const accounts = web.getByRole("button", { name: "切换邮箱", exact: true });
        await accounts.tap();
        const drawer = web.getByRole("dialog", { name: "邮箱账号", exact: true });
        await expect(drawer).toBeVisible();
        await drawer.getByRole("button", { name: "fixture@example.test", exact: true }).tap();
        await expect(drawer).toBeHidden();
        const list = web.getByRole("complementary", { name: "联系人对话" });
        const search = list.getByRole("button", { name: "搜索邮件", exact: true });
        await expect(search).toBeVisible();
        const bounds = await search.boundingBox();
        expect(bounds?.width).toBeGreaterThanOrEqual(44);
        expect(bounds?.height).toBeGreaterThanOrEqual(44);
        await search.tap();
        await expect(web.getByRole("dialog", { name: "搜索已缓存邮件" })).toBeVisible();
        await web.keyboard.press("Escape");
        await expect(search).toBeFocused();
        const contact = web.getByTestId("mail-conversation-row").filter({ hasText: "sender@example.test" });
        await contact.tap();
        const mobileSubject = web
          .getByRole("region", { name: "往来邮件" })
          .getByRole("button", { name: "早于今天的邮件", exact: true });
        await expect(web.getByRole("button", { name: "写信", exact: true })).toBeVisible();
        const mobileSearch = web.getByRole("button", { name: "搜索邮件", exact: true });
        await mobileSearch.tap();
        await expect(web.getByRole("dialog", { name: "搜索已缓存邮件" })).toBeVisible();
        await web.keyboard.press("Escape");
        await expect(mobileSearch).toBeFocused();
        await expect(mobileSubject).toBeVisible();
        const hit = await mobileSubject.boundingBox();
        expect(hit?.height).toBeGreaterThanOrEqual(44);
        expect(hit?.width).toBeGreaterThanOrEqual(44);
        await mobileSubject.tap();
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

test("邮件高级设置与失败发送保留输入", async () => {
  test.setTimeout(120_000);
  const password = "fixture-loopback-password";
  const imap = await openImapFixture({ windows: { INBOX: { uidValidity: 42, messages: [] } } });
  try {
    const smtp = await loopbackSmtp(password);
    try {
      smtp.configure("reject-rcpt");
      const { page, close } = await openApp({}, withPluginChoices({ mail: true }));
      try {
        await engineReady(page);
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.getByRole("button", { name: "邮件", exact: true }).first().click();
        await page.getByRole("button", { name: "添加第一个邮箱" }).click();
        const setup = page.getByRole("dialog", { name: "添加邮箱", exact: true });
        await setup.getByLabel("邮箱地址（必填）").fill("fixture@example.invalid");
        await setup.locator('input[name="password"]').fill(password);
        const advanced = setup.getByRole("button", { name: /收发服务器/ });
        await expect(advanced).toHaveAttribute("aria-expanded", "true");
        await setup.getByLabel("启用 SMTP 发送").check();
        for (const [name, port] of [
          ["IMAP", imap.port],
          ["SMTP", smtp.port],
        ] as const) {
          await setup.getByLabel(name + " 主机").fill("127.0.0.1");
          await setup.getByLabel(name + " 端口").fill(String(port));
          await setup.getByLabel(name + " 安全模式").selectOption("none");
        }
        await advanced.press("Enter");
        await expect(advanced).toHaveAttribute("aria-expanded", "false");
        await advanced.press("Space");
        await expect(setup.getByLabel("SMTP 端口")).toHaveValue(String(smtp.port));
        await setup.getByRole("button", { name: "下一步", exact: true }).click();
        await setup.getByRole("button", { name: "保存邮箱", exact: true }).click();
        await expect(setup).toBeHidden();
        await page.getByRole("button", { name: "写信", exact: true }).click();
        const form = page.getByRole("form", { name: "写信" });
        const recipient = "refused@example.test",
          subject = "离线投递核对",
          body = "失败后仍可找回的正文";
        const { accounts } = await call<{ accounts: { accountId: string }[] }>(page, "mail.accounts.list", {});
        await form.getByLabel("发件人").selectOption(accounts[0]!.accountId);
        const to = form.getByLabel("收件人", { exact: true });
        await to.fill(recipient);
        await form.getByLabel("主题", { exact: true }).fill(subject);
        await form.getByRole("textbox", { name: "正文" }).fill(body);
        const send = form.getByRole("button", { name: "发送邮件", exact: true });
        const confirm = page.getByRole("dialog", { name: "发送这封邮件？" }).getByRole("button", { name: "确认发送" });
        const release = Promise.withResolvers<void>();
        let reject = true;
        await page.route("**/api/v1/call", async (route) => {
          if (!reject || route.request().postDataJSON()?.capability !== "mail.outbox.submit") return route.fallback();
          reject = false;
          await release.promise;
          await route.fulfill({
            json: { ok: false, error: { code: "INTERNAL", message: "离线提交失败", retryable: true } },
          });
        });
        const idleWidth = await send.evaluate((button) => button.getBoundingClientRect().width);
        try {
          await send.click();
          await confirm.click();
          await expect.poll(() => reject).toBe(false);
          await expect(send).toHaveAttribute("aria-busy", "true");
          await expect(send).toBeDisabled();
          expect(await send.evaluate((button) => button.getBoundingClientRect().width)).toBe(idleWidth);
        } finally {
          release.resolve();
        }
        await expect(form).toContainText("离线提交失败");
        expect(await send.evaluate((button) => button.getBoundingClientRect().width)).toBe(idleWidth);
        await expect(to).toHaveValue(recipient);
        await expect(form.getByLabel("主题", { exact: true })).toHaveValue(subject);
        await expect(form.getByRole("textbox", { name: "正文" })).toContainText(body);
        await send.click();
        await confirm.click();
        const outbox = page.getByRole("article").filter({ has: page.getByRole("heading", { name: subject }) });
        await expect(outbox).toContainText("服务器未接受发件人或收件人");
        await expect(outbox).not.toContainText(password);
        await outbox.getByRole("checkbox", { name: recipient, exact: true }).check();
        await expect(outbox.getByRole("button", { name: "重试所选收件人" })).toBeEnabled();
        expect(smtp.counts).toMatchObject({ authenticated: 1, data: 0 });
        expect(smtp.messages).toHaveLength(0);
      } finally {
        await close();
      }
    } finally {
      await smtp.close();
    }
  } finally {
    await imap.close();
  }
});
