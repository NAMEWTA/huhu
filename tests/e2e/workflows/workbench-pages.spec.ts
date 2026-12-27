import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { calendarTrigger, dateSegment, expectDate, fillDate } from "../helpers/date-fields.js";
import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import path from "node:path";
import type { TaskDto } from "../../../packages/contracts/src/index.js";
import { NotificationStore } from "../../../packages/kernel/src/notifications.js";
import { VaultFiles } from "../../../packages/vault/src/index.js";
import { operationIdFor, OutboxStorage } from "../../../plugins/mail/src/engine/outbox-storage.js";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { seedAttentionQuestion } from "../../../plugins/tasks/test/attention-fixture.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const navigate = (page: Page, name: string) =>
  page.locator('[data-region="rail"]').getByRole("button", { name, exact: true }).click();

test("UX05：窄窗口可填写长中文、多个标签与 Agent 日期字段，保存后可重新打开", async () => {
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ homecli: true }));
  const title = "长中文任务标题用于核对窄窗口中名称和正文仍然获得可编辑的空间";
  const text = "第一段需要保留完整中文。第二段用于再次打开时验证。";
  const tags = ["准备阶段", "跨团队复核", "必须保留同一个任务"];
  try {
    await engineReady(page);
    const existing = (await call<{ id: string; root: string }[]>(page, "homecli.workspaces.local.list", {})).find(
      (item) => item.root === vault,
    );
    const space =
      existing ??
      (await call<{ id: string }>(page, "homecli.workspaces.local.save", { name: "窄栏任务工作区", root: vault }));
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON();
      if (request?.capability !== "tasks.dispatch.targets" || request.input?.spaceId !== space.id)
        return route.continue();
      return route.fulfill({
        json: { ok: true, data: [{ provider: "codex", mode: "new", available: true, reason: null }] },
      });
    });
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setMinimumSize(400, 560);
      win.setContentSize(460, 640);
    });
    await expect(page.getByTestId("workbench-nav-button")).toHaveAttribute("aria-haspopup", "dialog");
    await openModuleFromDrawer(page, "任务");
    await page.getByTestId("task-new").click();
    const dialog = page.getByTestId("task-editor");
    const type = dialog.getByTestId("task-type");
    await expect(type.locator("option:checked")).toHaveText("个人待办");
    await dialog.getByLabel("任务名称").fill(title);
    const body = dialog.getByTestId("task-body").locator(".ProseMirror");
    await body.fill(text);
    const label = dialog.getByRole("textbox", { name: "标签" });
    for (const tag of tags) {
      await label.fill(tag);
      await label.press("Enter");
    }
    const due = dialog.getByTestId("task-due");
    await expect(due.locator('[data-segment]:not([data-segment="literal"])')).toHaveCount(3);
    expect(
      await due
        .locator('[data-segment]:not([data-segment="literal"])')
        .evaluateAll((parts) => parts.map((part) => part.getAttribute("data-segment"))),
    ).toEqual(["year", "month", "day"]);
    await fillDate(due, "2026-12-17");
    await dateSegment(due, "day").press("ArrowUp");
    await expectDate(due, "2026-12-18");
    const chooseDate = calendarTrigger(due);
    await chooseDate.press("Enter");
    const calendar = dialog.getByRole("dialog", { name: "选择截止日期" });
    await expect(calendar.getByRole("grid")).toBeVisible();
    await expect(calendar.locator("th").last()).toBeInViewport({ ratio: 1 });
    const clear = calendar.getByRole("button", { name: "清除", exact: true });
    await expect(clear).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() =>
        clear.evaluate((button) => {
          const rect = button.getBoundingClientRect();
          return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
        }),
      )
      .toBe(true);
    await page.keyboard.press("Escape");
    await expect(calendar).toBeHidden();
    await expect(dialog).toBeVisible();
    await expect(chooseDate).toBeFocused();
    await chooseDate.press("Enter");
    await calendar.getByRole("button", { name: "今天", exact: true }).click();
    await expect(chooseDate).toBeFocused();
    await due.getByRole("button", { name: "清除截止日期" }).click();
    await expect(dateSegment(due, "year")).toHaveAttribute("data-placeholder", "true");
    await fillDate(due, "2026-12-18");
    await type.selectOption("agent");
    await dialog.getByRole("combobox", { name: "工作目录（Space）" }).selectOption(space.id);
    await dialog.getByRole("combobox", { name: "任务 CLI" }).selectOption("codex");
    const grid = dialog.locator(".hu-form-grid");
    const bodyField = grid.getByTestId("task-body").locator("..");
    const execution = grid.locator(".hu-form-primary").getByTestId("task-agent-fields");
    await expect(execution).toBeVisible();
    await expect(grid.locator(".hu-form-aside")).toHaveCount(0);
    await expect
      .poll(async () => {
        const [description, agent, noHorizontalScroll] = await Promise.all([
          bodyField.boundingBox(),
          execution.boundingBox(),
          grid.evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
        ]);
        return {
          stacked:
            description !== null &&
            agent !== null &&
            agent.y >= description.y + description.height - 1 &&
            Math.abs(agent.x - description.x) < 2,
          noHorizontalScroll,
        };
      })
      .toEqual({ stacked: true, noHorizontalScroll: true });
    const dispatch = dialog.getByTestId("task-available-at");
    await fillDate(dispatch, "2026-12-17T09:14");
    await calendarTrigger(dispatch).click();
    const time = dialog.getByRole("dialog", { name: "选择最早派遣时间" });
    const slider = time.getByRole("slider", { name: "时刻滑尺" });
    await expect(slider).toHaveAttribute("aria-valuetext", "09:14");
    await slider.press("ArrowRight");
    await time.getByRole("button", { name: /推后 15 分/ }).click();
    await expect(slider).toHaveAttribute("aria-valuetext", "09:30");
    await time.getByRole("button", { name: "完成" }).click();
    await expect(calendarTrigger(dispatch)).toBeFocused();
    await expectDate(dispatch, "2026-12-17T09:30");
    const save = dialog.getByTestId("task-save");
    await expect(save).toBeInViewport();
    await save.click();
    await expect(dialog).toBeHidden();
    const tasks = await call<{ id: string; title: string }[]>(page, "tasks.list", { category: "all" });
    const task = tasks.find((row) => row.title === title)!;
    await expect
      .poll(() => call(page, "tasks.read", { id: task.id }))
      .toMatchObject({
        title,
        body: text,
        tags,
        due: "2026-12-18",
        type: "agent",
        execution: { provider: "codex", spaceId: space.id },
      });
    const pane = page.getByTestId("task-pane");
    const detail = pane.getByTestId("task-detail");
    await expect(pane).toHaveAttribute("data-layout", "stack");
    await expect(detail.getByTestId("detail-title")).toHaveValue(title);
    await pane.getByRole("button", { name: "返回接下来", exact: true }).click();
    await expect(pane).toHaveAttribute("data-detail", "closed");
    await expect(detail).toHaveCount(0);
    await expect(pane.getByRole("heading", { name: "接下来", exact: true })).toBeVisible();
    await pane.getByRole("button", { name: `打开任务 ${title}`, exact: true }).click();
    await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    const inline = detail.getByTestId("task-detail-editor");
    await expect(inline.getByLabel("任务名称")).toHaveValue(title);
    await expect(inline.getByTestId("task-body").locator(".ProseMirror")).toHaveText(text);
    await expect(inline.getByTestId("task-tags").locator(".tasks-tag")).toHaveText(tags);
    await expect(inline.getByRole("combobox", { name: "工作目录（Space）" })).toHaveValue(space.id);
    await expect(inline.getByRole("combobox", { name: "任务 CLI", exact: true })).toHaveValue("codex");
    await expectDate(inline.getByTestId("task-due"), "2026-12-18");
    await expectDate(inline.getByTestId("task-available-at"), "2026-12-17T09:30");
  } finally {
    await close();
  }
});

test("UX06 / TW8 AT-A14：任务身份、待处理问题与通知清除保留原任务和投递", async () => {
  test.setTimeout(60_000);
  const notice = "待处理验收通知";
  const { page, vault, close } = await openApp(
    {},
    withPluginChoices({ homecli: true, mail: true }, (dir) => {
      new NotificationStore(path.join(dir, ".huhu", "notifications.ndjson")).create({ title: notice, module: "tasks" });
    }),
  );
  let browser: Browser | undefined;
  try {
    await engineReady(page);
    const task = await call<TaskDto>(page, "tasks.create", { title: "验收源任务", body: "保留任务身份。" });
    const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
    const agentTask = await call<TaskDto>(page, "tasks.create", {
      title: "验收等待问题",
      type: "agent",
      body: "保留任务和问题绑定",
      execution: { provider: "codex", spaceId: space!.id },
    });
    const { id: vaultId } = await call<{ id: string }>(page, "vault.info", {});
    const {
      runId,
      requestId,
      text: questionText,
    } = await seedAttentionQuestion(new VaultFiles(path.join(vault, ".huhu")), vaultId, agentTask);
    const at = new Date().toISOString();
    const outbox = new OutboxStorage(new VaultFiles(vault));
    const mail = [];
    for (const state of ["unknown", "not-delivered"] as const) {
      const draftId = randomUUID();
      const revision = randomUUID();
      const operationId = operationIdFor(draftId, revision);
      const messageId = `<${randomUUID()}@huhu.local>`;
      const subject = state === "unknown" ? "待核实原投递" : "未送达原投递";
      await outbox.write(
        {
          format: 1,
          operationId,
          draftId,
          revision,
          messageId,
          claimedAt: at,
          from: "sender@example.test",
          auth: "password",
          smtp: { host: "localhost", port: 1, security: "none" },
          draft: {
            accountId: randomUUID(),
            to: ["reader@example.test"],
            cc: [],
            bcc: [],
            subject,
            body: { type: "doc" },
          },
          text: "验收投递",
          result:
            state === "unknown"
              ? null
              : {
                  stage: "data",
                  finishedAt: at,
                  recipients: [{ address: "reader@example.test", state: "not-delivered" }],
                },
        },
        null,
      );
      mail.push({ subject, messageId });
    }
    await page.reload();
    await engineReady(page);
    await expect
      .poll(() => call(page, "tasks.questions.list", { taskId: agentTask.id }))
      .toMatchObject([{ runId, requestId, text: questionText, status: "awaiting" }]);
    const access = await createWebAccess(page, await startLocalHost(page), "跨端工作台");
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1440, height: 930 } });
    await connectWebWorkbench(web, access.link);
    await expect(web.getByTestId("home-dashboard")).toBeVisible();
    const initialOutbox = await call(page, "mail.outbox.list", {});
    for (const host of [page, web]) {
      await navigate(host, "任务");
      await host.getByTestId("task-row").filter({ hasText: task.title }).first().getByTestId("task-open").click();
      await expect(host.getByTestId("detail-title")).toHaveValue(task.title);
      expect(await call(host, "tasks.attention", {})).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ taskId: task.id }),
          expect.objectContaining({ taskId: agentTask.id, runId }),
        ]),
      );
      for (const entry of mail)
        expect(JSON.stringify(await call(host, "mail.outbox.list", {}))).toContain(entry.subject);
    }
    await web.getByTestId("bell").click();
    const notifications = web.getByTestId("notification-panel");
    await expect(notifications.getByText(notice, { exact: true })).toBeVisible();
    await notifications.getByRole("button", { name: "全部标为已读", exact: true }).click();
    await expect(notifications.getByTestId("notice-item").filter({ hasText: notice })).toHaveAttribute(
      "data-read",
      "true",
    );
    await notifications.getByRole("button", { name: "清除已读", exact: true }).click();
    await expect(notifications.getByText(notice, { exact: true })).toHaveCount(0);
    await notifications.getByRole("button", { name: "关闭通知", exact: true }).click();
    expect(await call<TaskDto>(web, "tasks.read", { id: task.id })).toMatchObject({
      status: "open",
      origin: task.origin,
    });
    expect(await call(web, "tasks.questions.list", { taskId: agentTask.id })).toMatchObject([
      { runId, requestId, status: "awaiting" },
    ]);
    expect(await call(web, "mail.outbox.list", {})).toEqual(initialOutbox);
    await call(web, "tasks.setStatus", { id: task.id, expectedVersion: task.version, status: "completed" });
    const remaining = await call(web, "tasks.attention", {});
    expect(remaining).not.toContainEqual(expect.objectContaining({ taskId: task.id }));
    expect(remaining).toContainEqual(expect.objectContaining({ taskId: agentTask.id, runId }));
  } finally {
    try {
      await browser?.close();
    } finally {
      await close();
    }
  }
});

test("UX07：邮件设置按需打开，三栏到窄窗继续阅读、回复草稿与逐收件人结果", async () => {
  const subject = "邮件工作区验收";
  const imap = await openImapFixture({
    message: {
      uid: 1,
      uidValidity: 42,
      subject,
      source: `From: Sender <sender@example.test>\r\nTo: reader@example.test\r\nSubject: ${subject}\r\nDate: ${new Date().toUTCString()}\r\n\r\nmail fixture original\r\n`,
    },
  });
  try {
    const { page, vault, close } = await openApp({}, withPluginChoices({ mail: true, versioning: true }));
    try {
      await engineReady(page);
      await page.setViewportSize({ width: 480, height: 850 });
      await openModuleFromDrawer(page, "邮件");
      const empty = page.getByTestId("mail-no-accounts");
      await expect(empty.getByRole("heading", { name: "还没有邮箱账户", exact: true })).toBeVisible();
      const add = empty.getByRole("button", { name: "添加第一个邮箱", exact: true });
      await add.click();
      const accountDialog = page.getByRole("dialog", { name: "添加邮箱", exact: true });
      await expect(accountDialog).toBeVisible();
      await expect(accountDialog.getByRole("button", { name: "下一步", exact: true })).toBeInViewport({ ratio: 1 });
      await page.keyboard.press("Escape");
      await expect(add).toBeFocused();
      const settings = page.getByRole("button", { name: "邮件设置", exact: true });
      await expect(page.getByText("邮件同步设置", { exact: true })).toHaveCount(0);
      await settings.click();
      const settingsDialog = page.getByRole("dialog", { name: "邮件设置", exact: true });
      await expect(settingsDialog.getByText("邮件同步设置", { exact: true })).toBeVisible();
      await expect(settingsDialog.getByText("邮件缓存", { exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(settings).toBeFocused();

      const address = { host: "127.0.0.1", port: imap.port, security: "none" } as const;
      const { setupId } = await call<{ setupId: string }>(page, "mail.accounts.testConnection", {
        settings: {
          provider: "custom_imap",
          email: "reader@example.test",
          label: "验收邮箱",
          auth: "password",
          imap: address,
          smtpEnabled: false,
          smtp: address,
        },
        password: "synthetic-loopback-password",
      });
      const { accountId } = await call<{ accountId: string }>(page, "mail.accounts.save", {
        setupId,
        folders: ["INBOX"],
      });
      await call(page, "mail.sync.refresh", { accountId, folder: "INBOX" });
      await page.reload();
      await engineReady(page);
      await page.setViewportSize({ width: 1500, height: 900 });
      await navigate(page, "邮件");
      await expect(empty).toHaveCount(0);
      const account = page.getByRole("button", { name: "验收邮箱", exact: true });
      await account.click();
      const panes = page.getByRole("separator", { name: "调整联系人栏宽度" });
      await expect(panes).toBeVisible();
      await panes.focus();
      await panes.press("ArrowRight");
      const contacts = page.getByRole("complementary", { name: "联系人对话" });
      await contacts.getByRole("button", { name: /sender@example\.test/ }).click();
      await page.getByRole("region", { name: "往来邮件" }).getByRole("button", { name: subject, exact: true }).click();
      await expect(page.getByText("mail fixture original", { exact: true })).toBeVisible();

      await page.setViewportSize({ width: 480, height: 850 });
      await expect(panes).toBeHidden();
      const conversation = contacts.getByRole("button", { name: /sender@example\.test/ });
      await page.getByRole("button", { name: "返回邮件列表" }).click();
      await expect(conversation).toBeFocused();
      await page.getByRole("button", { name: "切换邮箱" }).click();
      await expect(account).toBeFocused();
      await account.click();
      await contacts.getByRole("button", { name: /sender@example\.test/ }).click();
      await page.getByRole("region", { name: "往来邮件" }).getByRole("button", { name: subject, exact: true }).click();
      await page.getByRole("button", { name: "引用回复", exact: true }).click();
      const composer = page.getByRole("form", { name: "回复邮件", exact: true });
      await composer.getByRole("textbox", { name: "正文", exact: true }).fill("保留到原回复草稿");
      await composer.getByRole("button", { name: "保存草稿", exact: true }).click();
      await expect(composer.getByRole("button", { name: "保存草稿", exact: true })).toBeDisabled();
      await composer.getByRole("button", { name: "关闭写信" }).click();
      await expect(page.getByRole("button", { name: "引用回复", exact: true })).toBeFocused();
      const drafts = page.getByRole("button", { name: "草稿", exact: true });
      await drafts.click();
      await expect(page.getByRole("complementary", { name: "草稿列表" })).toContainText(subject);
      await page.getByRole("button", { name: "继续编辑" }).click();
      await expect(composer.getByRole("textbox", { name: "正文", exact: true })).toContainText("保留到原回复草稿");
      await composer.getByRole("button", { name: "关闭写信" }).click();
      await expect(drafts).toBeFocused();

      const draftId = randomUUID();
      const revision = randomUUID();
      const operationId = operationIdFor(draftId, revision);
      const messageId = `<${randomUUID()}@huhu.local>`;
      const claimedAt = new Date().toISOString();
      const recipients = ["accepted@example.test", "failed@example.test"];
      await new OutboxStorage(new VaultFiles(vault)).write(
        {
          format: 1,
          operationId,
          draftId,
          revision,
          messageId,
          claimedAt,
          from: "reader@example.test",
          auth: "password",
          smtp: address,
          draft: { accountId, to: recipients, cc: [], bcc: [], subject: "部分送达的邮件", body: { type: "doc" } },
          text: "测试投递",
          result: {
            stage: "data",
            finishedAt: claimedAt,
            smtpCode: 250,
            recipients: [
              { address: recipients[0]!, state: "accepted" },
              { address: recipients[1]!, state: "not-delivered" },
            ],
          },
        },
        null,
      );
      await page.reload();
      await engineReady(page);
      await openModuleFromDrawer(page, "邮件");
      await page.getByRole("button", { name: "发件箱", exact: true }).click();
      await page
        .getByRole("complementary", { name: "投递记录列表" })
        .getByRole("button", { name: "部分送达的邮件 · 部分接受", exact: true })
        .click();
      const outbox = page.getByRole("dialog", { name: "发件箱", exact: true });
      await expect(outbox).not.toContainText(messageId);
      const results = page.getByRole("list", { name: "收件人投递结果" });
      await expect(results.getByRole("listitem")).toHaveText([
        "accepted@example.test · 服务端已接受",
        "failed@example.test · 明确未投递",
      ]);
    } finally {
      await close();
    }
  } finally {
    await imap.close();
  }
});
