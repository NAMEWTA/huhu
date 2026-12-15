import { randomUUID } from "node:crypto";
import type { PlanRef } from "../../../packages/contracts/src/index.js";
import { expect, test, type Page } from "@playwright/test";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const wide = { width: 1280, height: 900 };
const narrow = { width: 390, height: 850 };

async function openModule(page: Page, name: string) {
  await page.setViewportSize(wide);
  await page.getByRole("button", { name, exact: true }).first().click();
}

test("T3 Tasks、Inbox、Mail 的列表操作、空态与窄屏回焦", async () => {
  const subject = "用于窄屏定位和回复的邮件长标题".repeat(3);
  const imap = await openImapFixture({
    message: {
      uid: 1,
      uidValidity: 42,
      subject,
      source: ["From: Sender <sender@example.test>", "To: modules@example.test", `Subject: =?UTF-8?B?${Buffer.from(subject).toString("base64")}?=`, `Date: ${new Date().toUTCString()}`, "", "Isolated T3 test message.", ""].join("\r\n"),
    },
  });
  try {
    const { page, close } = await openApp({}, withPluginChoices({ inbox: true, mail: true, versioning: true }));
    try {
      await engineReady(page);
      const task = await call<{ id: string }>(page, "tasks.create", { title: "窄屏仍应正确打开和回焦的长任务标题".repeat(3) });
      const capture = { title: "窄屏选中后仍保留列表上下文的长标题".repeat(3), body: "隔离收集记录" };
      await call(page, "inbox.capture", capture);
      await call(page, "inbox.capture", { title: "下一条收集记录", body: "用于归档后定位" });

      await openModule(page, "任务");
      await page.setViewportSize(narrow);
      await expect(page.getByTestId("task-workspace")).toHaveAttribute("data-tier", "narrow");
      await expect(page.getByTestId("task-pane")).toHaveAttribute("data-layout", "stack");
      const row = page
        .getByTestId("task-row")
        .and(page.locator(`[data-task-id="${task.id}"]`))
        .filter({ visible: true });
      const title = row.getByTestId("task-open");
      await expect(title).toBeInViewport({ ratio: 1 });
      // 在 React 的捕获处理之前记录命中，分清点偏、被滑动行拦下和选中后详情没有挂载。
      const activation = await title.evaluateHandle((button) => {
        let click: MouseEvent | undefined;
        const record = (event: MouseEvent) => {
          click = event;
        };
        document.addEventListener("click", record, { capture: true, once: true });
        return () => {
          document.removeEventListener("click", record, true);
          return { hit: click?.target instanceof Node && button.contains(click.target), trusted: click?.isTrusted, prevented: click?.defaultPrevented };
        };
      });
      try {
        await title.click();
        expect(await activation.evaluate((read) => read())).toEqual({ hit: true, trusted: true, prevented: false });
      } finally {
        await activation.dispose();
      }
      const detail = page.getByTestId("task-detail");
      await expect(detail).toBeVisible();
      await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
      await page.getByTestId("task-pane-back").click();
      await expect(title).toBeFocused();
      await page.clock.install();
      const status = row.getByTestId("task-status");
      await status.click();
      await expect(status).toHaveAccessibleName(/^撤销完成 /u);
      expect((await call<{ status: string }>(page, "tasks.read", { id: task.id })).status).toBe("open");
      await page.clock.fastForward(5000);
      await expect.poll(async () => (await call<{ status: string }>(page, "tasks.read", { id: task.id })).status).toBe("completed");

      await openModule(page, "收件箱");
      await page.setViewportSize(narrow);
      const search = page.getByRole("textbox", { name: "搜索收集内容…" });
      await search.fill("不会命中的收件箱关键词");
      await expect(page.getByText("没有匹配的内容", { exact: true })).toBeVisible();
      await page.locator(".hu-empty-state").getByRole("button", { name: "清空搜索" }).click();
      const record = page.getByTestId("capture-item").filter({ hasText: capture.title, visible: true });
      await record.click();
      const inboxBack = page.getByTestId("inbox-pane-back");
      await inboxBack.click();
      await expect(record).toBeFocused();
      await record.click();
      await page.getByRole("button", { name: "归档记录" }).click();
      await expect(page.getByRole("button", { name: "放回收件箱" })).toBeVisible();
      await inboxBack.click();
      await expect(page.getByTestId("capture-item").filter({ hasText: "下一条收集记录", visible: true })).toBeFocused();

      await openModule(page, "邮件");
      const accountEmpty = page.getByTestId("mail-no-accounts");
      await expect(accountEmpty.getByText("还没有邮箱账户")).toBeVisible();
      await expect(accountEmpty.getByRole("button", { name: "添加第一个邮箱" })).toHaveCount(1);
      await openModule(page, "收件箱");
      const endpoint = { host: "127.0.0.1", port: imap.port, security: "none" };
      const { setupId } = await call<{ setupId: string }>(page, "mail.accounts.testConnection", {
        settings: { provider: "custom_imap", email: "modules@example.test", label: "模块接入邮箱", auth: "password", imap: endpoint, smtpEnabled: false, smtp: endpoint },
        password: "synthetic-loopback-password",
      });
      const { accountId } = await call<{ accountId: string }>(page, "mail.accounts.save", { setupId, folders: ["INBOX"] });
      const { accounts } = await call<{ accounts: { accountId: string; plan: PlanRef }[] }>(page, "mail.sync.settings", {});
      const sync = accounts.find((account) => account.accountId === accountId);
      expect(sync).toBeDefined();
      await call(page, "automations.plans.pause", { planId: sync!.plan.planId, expectedRevision: sync!.plan.revision, intentId: randomUUID() });
      await call(page, "mail.sync.refresh", { accountId, folder: "INBOX", requestId: randomUUID() });
      await page.reload();
      await engineReady(page);
      await openModule(page, "邮件");
      await page.getByRole("complementary", { name: "邮箱账号" }).getByRole("button", { name: "模块接入邮箱", exact: true }).click();
      await page.setViewportSize(narrow);
      const conversation = page.getByRole("complementary", { name: "联系人对话" }).getByRole("button").filter({ hasText: subject });
      await conversation.click();
      await page.getByRole("button", { name: subject, exact: true }).click();
      await page.getByRole("button", { name: "引用回复", exact: true }).click();
      const composer = page.getByRole("form", { name: "回复邮件", exact: true });
      await composer.getByText("发件人、收件人和主题", { exact: true }).click();
      const subjectField = composer.getByRole("textbox", { name: "主题", exact: true });
      await expect(subjectField).toHaveValue(new RegExp(subject));
      const draftSubject = `暂存回复 ${subject}`;
      await subjectField.fill(draftSubject);
      await composer.getByRole("button", { name: "关闭写信" }).click();
      const confirm = page.getByRole("dialog", { name: "丢弃草稿？" });
      await confirm.getByRole("button", { name: "继续编辑", exact: true }).click();
      await expect(subjectField).toHaveValue(draftSubject);
      await composer.getByRole("button", { name: "关闭写信" }).click();
      await confirm.getByRole("button", { name: "保存草稿并关闭" }).click();
      await expect(composer).toBeHidden();
      const { drafts } = await call<{ drafts: { subject: string }[] }>(page, "mail.drafts.list", {});
      expect(drafts.map(({ subject }) => subject)).toContain(draftSubject);
      await page.getByTestId("mail-pane-back").click();
      await expect(conversation).toBeFocused();
    } finally {
      await close();
    }
  } finally {
    await imap.close();
  }
});

test("T3 历史差异、保险箱锁定与复制反馈", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ safe: true, versioning: true }));
  try {
    await engineReady(page);
    const note = await call<{ path: string }>(page, "notes.create", { name: "保留所选历史" });
    const { version } = await call<{ version: string }>(page, "notes.read", { path: note.path });
    const first = await call<{ version: string }>(page, "notes.save", { path: note.path, text: "第一版\n", expectedVersion: version });
    await call(page, "history.checkpoint", { path: note.path, title: "第一版检查点" });
    const latest = "第一版\n第二版新增内容\n";
    await call(page, "notes.save", { path: note.path, text: latest, expectedVersion: first.version });
    const beforeCancel = await call<{ text: string }>(page, "notes.read", { path: note.path });
    await openModule(page, "版本历史");
    const entry = page.getByTestId("history-entry").filter({ hasText: "第一版检查点" });
    await entry.click();
    await expect(page.getByTestId("history-stats")).toContainText("+1");
    await page.getByRole("tab", { name: "与前一版" }).click();
    await expect(page.getByTestId("version-diff-labels")).toContainText("前一版本");
    await expect(page.getByTestId("history-stats")).toContainText("+0");
    await page.getByRole("button", { name: "恢复到此版本" }).click();
    await page.getByRole("dialog", { name: "恢复到此版本" }).getByRole("button", { name: "取消" }).click();
    await expect(entry).toBeFocused();
    await expect(entry).toHaveAttribute("aria-current", "true");
    expect((await call<{ text: string }>(page, "notes.read", { path: note.path })).text).toBe(beforeCancel.text);

    await openModule(page, "保险箱");
    const master = "isolated modules safe fixture";
    await page.getByLabel("主密码", { exact: true }).fill(master);
    await page.getByLabel("确认主密码").fill(master);
    await page.getByLabel("我已了解").check();
    await page.getByRole("button", { name: "创建保险箱" }).click();
    await expect(page.getByTestId("safe-new")).toBeEnabled();
    const session = await call<{ instanceId: string; generation: number }>(page, "safe.status", {});
    const password = "synthetic-T3-selected-value";
    await call(page, "safe.entries.create", {
      session: { instanceId: session.instanceId, generation: session.generation },
      expectedRevision: 0,
      name: "模块验收条目",
      accounts: [
        { account: "未选账号", password: "synthetic-T3-other-value" },
        { account: "所选账号", password },
      ],
    });
    await page.getByRole("button", { name: "手动锁定" }).click();
    await page.getByLabel("主密码", { exact: true }).fill(master);
    await page.getByRole("button", { name: "解锁保险箱" }).click();
    await page.getByTestId("safe-item").filter({ hasText: "模块验收条目" }).click();
    await page.getByTestId("safe-account-row").filter({ hasText: "所选账号" }).click();
    const copy = page.getByRole("button", { name: "复制密码", exact: true });
    const previous = await app.evaluate(({ clipboard }) => clipboard.readText());
    try {
      // The first native write rejects, the second uses the real isolated clipboard payload.
      await app.evaluate(({ clipboard }) => {
        const writeText = clipboard.writeText;
        clipboard.writeText = () => {
          clipboard.writeText = writeText;
          throw new Error("Fixture clipboard refusal");
        };
      });
      await copy.click();
      await expect(page.getByRole("status").filter({ hasText: "剪贴板访问被拒绝。可选择「显示密码」后手动复制。" })).toBeVisible();
      await copy.click();
      await expect(page.getByText("已复制密码。", { exact: true })).toBeVisible();
      expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(password);
      await page.getByRole("button", { name: "显示密码" }).click();
      await expect(page.getByTestId("secret-value")).toHaveText(password);
      await page.getByRole("button", { name: "手动锁定" }).click();
      await expect(page.getByTestId("safe-locked")).toBeVisible();
      await expect(page.getByText(password, { exact: true })).toHaveCount(0);
    } finally {
      await app.evaluate(
        ({ clipboard }, { password, previous }) => {
          if (clipboard.readText() !== password) return;
          if (previous) clipboard.writeText(previous);
          else clipboard.clear();
        },
        { password, previous },
      );
    }
  } finally {
    await close();
  }
});

test("T3 插件中心、网关及健康中心的入口和状态", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ safe: true, mcp: true }));
  try {
    await engineReady(page);
    await expect(page.getByRole("heading", { name: "欢迎使用 huhu" })).toBeVisible();
    await openModule(page, "插件中心");
    const center = page.getByTestId("plugin-center");
    const source = center.getByRole("tablist", { name: "插件来源" });
    const builtin = source.getByRole("tab", { name: /^内置 [1-9]/ });
    const external = source.getByRole("tab", { name: /^外部 \d+$/ });
    await center.getByRole("textbox", { name: "搜索插件" }).fill("找不到此插件");
    await center.getByRole("tab", { name: "已选启用" }).click();
    await external.click();
    await expect(external).toHaveAttribute("aria-selected", "true");
    await expect(center.getByRole("textbox", { name: "搜索插件" })).toHaveValue("");
    await expect(center.getByRole("tab", { name: "全部" })).toHaveAttribute("aria-selected", "true");
    await builtin.click();
    await expect(builtin).toHaveAttribute("aria-selected", "true");
    const availablePlugins = center.getByRole("tabpanel", { name: "全部", exact: true });
    await availablePlugins.locator('[data-testid="plugin-row"][data-plugin="safe"]').click();
    const safeSwitch = center.getByTestId("plugin-detail").getByRole("switch", { name: "在此资料库启用" });
    await expect(safeSwitch).toBeChecked();
    await safeSwitch.click();
    await expect(safeSwitch).not.toBeChecked();
    await safeSwitch.click();
    await expect(safeSwitch).toBeChecked();
    await center.getByTestId("plugin-settings").click();
    await expect(page.getByTestId("settings-module")).toBeVisible();

    await openModule(page, "能力网关");
    const copy = page.getByRole("button", { name: "复制客户端配置" });
    await expect(copy).toBeDisabled();
    await page.getByRole("switch", { name: "启用 MCP 服务" }).click();
    await page.getByRole("dialog", { name: "启动 MCP 服务？" }).getByRole("button", { name: "启动服务", exact: true }).click();
    await expect(copy).toBeEnabled();
    await app.evaluate(({ clipboard }) => {
      const writeText = clipboard.writeText;
      clipboard.writeText = () => {
        clipboard.writeText = writeText;
        throw new Error("Fixture clipboard refusal");
      };
    });
    await copy.click();
    await expect(page.getByText("复制失败：剪贴板不可用", { exact: true })).toBeVisible();
    const feedback = page.getByTestId("gateway-mcp-copy").locator("[data-status]");
    await expect(feedback).toHaveAttribute("data-status", "error");
    await expect(feedback.locator(".hu-copy-done")).toHaveCSS("opacity", "0");
    const manual = page.getByRole("dialog", { name: "手动复制" });
    await expect(manual).toBeVisible();
    await manual.press("Escape");
    await expect(manual).toBeHidden();

    await openModule(page, "健康中心");
    await expect(page.getByTestId("health-overall")).toHaveText("尚未检查");
    await page.getByTestId("health-run").press("Enter");
    await expect(page.getByText("检查已完成。")).toBeVisible();
    await page.getByRole("button", { name: "事件日志", exact: true }).click();
    await page.setViewportSize(narrow);
    const filter = page.getByRole("textbox", { name: "搜索事件内容或来源…" });
    await filter.fill("不会命中的事件关键词");
    await expect(page.getByText("没有匹配的事件", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "清除筛选" }).click();
    await expect(filter).toBeFocused();
    const event = page.getByTestId("event-row").first().getByRole("button", { name: "查看详情", exact: true });
    await event.press("Enter");
    const detail = page.getByRole("dialog", { name: "事件详情" });
    await expect(detail).toBeVisible();
    await detail.getByRole("button", { name: "完成" }).press("Enter");
    await expect(detail).toBeHidden();
    await expect(event).toBeFocused();
  } finally {
    await close();
  }
});
