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

const navigate = (page: Page, name: string) => page.locator('[data-region="rail"]').getByRole("button", { name, exact: true }).click();

test("F07：丢失转换响应后重开工作台，三类转换只返回原目标", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  type Conversion = { result: { kind: "task" | "note" | "archive"; id: string }; status: string };
  let lostFor: string | undefined;
  let first: Conversion | undefined;
  try {
    await engineReady(page);
    await call(page, "archives.types.save", { name: "转换资料", fields: [] });
    await page.route("**/api/v1/call", async (route) => {
      const body = route.request().postDataJSON();
      if (body?.capability !== "inbox.convert" || body.input?.id !== lostFor) return route.continue();
      lostFor = undefined;
      const response = await route.fetch();
      const payload = await response.json();
      expect(payload).toMatchObject({ ok: true });
      first = payload.data;
      await route.abort();
    });
    for (const target of ["task", "note", "archive"] as const) {
      const title = `转换原件-${target}`;
      const body = "第一段中文。\n\n- 第二段";
      const capture = await call<{ id: string; version: string }>(page, "inbox.capture", { title, body });
      const fields = target === "task" ? { title, body } : { name: title, body, ...(target === "archive" ? { type: "转换资料" } : {}) };
      const input = { id: capture.id, expectedVersion: capture.version, target, fields };
      lostFor = capture.id;
      first = undefined;
      await expect(call(page, "inbox.convert", input)).rejects.toThrow();
      expect(first).toMatchObject({ status: "processed", result: { kind: target, id: expect.any(String) } });
      await page.reload();
      await engineReady(page);
      const replay = await call<Conversion>(page, "inbox.convert", input);
      expect(replay.result).toEqual(first!.result);
      const list = target === "task" ? "tasks.list" : target === "note" ? "notes.list" : "archives.list";
      const rows = await call<{ title?: string; name?: string }[]>(page, list, target === "task" ? { category: "all" } : {});
      expect(rows.filter((row) => (row.title ?? row.name) === title)).toHaveLength(1);
      await call(page, "inbox.dismiss", { id: capture.id });
      const restored = await call<Conversion>(page, "inbox.restore", { id: capture.id });
      expect(restored).toMatchObject({ status: "processed", result: replay.result });
    }
  } finally {
    await close();
  }
});

test("UX05：窄窗口可填写长中文、多个标签与 Agent 日期字段，保存后可重新打开", async () => {
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ homecli: true }));
  const title = "长中文任务标题用于核对窄窗口中名称和正文仍然获得可编辑的空间";
  const text = "第一段需要保留完整中文。第二段用于再次打开时验证。";
  const tags = ["准备阶段", "跨团队复核", "必须保留同一个任务"];
  try {
    await engineReady(page);
    const existing = (await call<{ id: string; root: string }[]>(page, "homecli.workspaces.local.list", {})).find((item) => item.root === vault);
    const space = existing ?? (await call<{ id: string }>(page, "homecli.workspaces.local.save", { name: "窄栏任务工作区", root: vault }));
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().postDataJSON()?.capability !== "homecli.runtime.catalog.detect") return route.continue();
      return route.fulfill({ json: { ok: true, data: [{ id: "codex", displayName: "Codex", headless: true, installed: true }] } });
    });
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setMinimumSize(400, 560);
      win.setContentSize(460, 640);
    });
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
    expect(await due.locator('[data-segment]:not([data-segment="literal"])').evaluateAll((parts) => parts.map((part) => part.getAttribute("data-segment")))).toEqual(["year", "month", "day"]);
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
        const [description, agent, noHorizontalScroll] = await Promise.all([bodyField.boundingBox(), execution.boundingBox(), grid.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)]);
        return {
          stacked: description !== null && agent !== null && agent.y >= description.y + description.height - 1 && Math.abs(agent.x - description.x) < 2,
          noHorizontalScroll,
        };
      })
      .toEqual({ stacked: true, noHorizontalScroll: true });
    await fillDate(dialog.getByTestId("task-available-at"), "2026-12-17T09:30");
    await expectDate(dialog.getByTestId("task-available-at"), "2026-12-17T09:30");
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
    await expect(detail.getByTestId("detail-title")).toHaveText(title);
    await pane.getByRole("button", { name: "返回接下来", exact: true }).click();
    await expect(pane).toHaveAttribute("data-detail", "closed");
    await expect(detail).toHaveCount(0);
    await expect(pane.getByRole("heading", { name: "接下来", exact: true })).toBeVisible();
    await pane.getByRole("button", { name: `打开任务 ${title}`, exact: true }).click();
    await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    const inline = detail.getByTestId("task-detail-editor");
    await expect(inline.getByLabel("任务名称")).toHaveValue(title);
    await expect(inline.getByTestId("task-body").locator(".ProseMirror")).toHaveText(text);
    await expectDate(inline.getByTestId("task-due"), "2026-12-18");
    await expectDate(inline.getByTestId("task-available-at"), "2026-12-17T09:30");
  } finally {
    await close();
  }
});

test("UX06：快速捕获的斜线菜单在模态框内，保存中文正文、自动标注来源并核实原转换", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  const title = "快速捕获，保留来源和正文";
  try {
    await engineReady(page);
    await navigate(page, "收件箱");
    await page.getByTestId("inbox-module").getByRole("button", { name: "展开完整编辑", exact: true }).click();
    const dialog = page.getByTestId("quick-capture-dialog");
    await dialog.getByRole("textbox", { name: "标题" }).fill(title);
    await expect(dialog.getByRole("combobox", { name: "来源" })).toHaveCount(0);
    const editor = dialog.getByLabel("内容", { exact: true });
    await editor.click();
    await page.keyboard.type("/");
    const heading = dialog.locator('[data-slash-command="heading2"]');
    await expect(heading).toBeVisible();
    await expect
      .poll(() =>
        heading.evaluate((item) => {
          const { x, y, width, height } = item.getBoundingClientRect();
          return item.contains(document.elementFromPoint(x + width / 2, y + height / 2));
        }),
      )
      .toBe(true);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(heading).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(editor).toBeFocused();
    await editor.fill("");
    await page.keyboard.type("/");
    await heading.click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: "zhongwen", selectionStart: 8, selectionEnd: 8 });
    await cdp.send("Input.insertText", { text: "中文标题" });
    await page.keyboard.press("Enter");
    await page.keyboard.insertText("保留原始正文及第二段。");
    await dialog.getByRole("button", { name: "收进收件箱" }).click();
    await expect(dialog).toBeHidden();
    const captures = () => call<{ id: string; title: string; body: string; source: string; result: { id: string } | null }[]>(page, "inbox.list", {});
    const [capture] = await captures();
    expect(capture).toMatchObject({ title, source: "quick" });
    expect(capture!.body).toContain("中文标题");
    expect(capture!.body).toContain("保留原始正文及第二段。");

    let cut = false;
    await page.route("**/api/v1/call", async (route) => {
      if (cut || route.request().postDataJSON()?.capability !== "inbox.convert") return route.continue();
      cut = true;
      expect(await (await route.fetch()).json()).toMatchObject({ ok: true });
      await route.abort();
    });
    await page.getByRole("button", { name: /^转为笔记/ }).click();
    const convert = page.getByTestId("convert-dialog");
    await convert.getByRole("button", { name: "创建笔记并完成处理" }).click();
    await convert.getByRole("button", { name: "核实原转换" }).click();
    await expect(convert).toBeHidden();
    expect(await captures()).toMatchObject([{ id: capture!.id, result: { id: expect.any(String) } }]);
    const notes = await call<{ title: string }[]>(page, "notes.list", {});
    expect(notes.filter((note) => note.title === title)).toHaveLength(1);
  } finally {
    await close();
  }
});

test("UX06 / TW8 AT-A14：转换身份、待处理跳转与通知清除保留原任务和投递", async () => {
  test.setTimeout(60_000);
  const notice = "待处理验收通知";
  const { page, vault, close } = await openApp(
    {},
    withPluginChoices({ homecli: true, inbox: true, mail: true }, (dir) => {
      new NotificationStore(path.join(dir, ".huhu", "notifications.ndjson")).create({ title: notice, module: "tasks" });
    }),
  );
  let browser: Browser | undefined;
  try {
    await engineReady(page);
    type Capture = { id: string; title: string; status: string; result: { kind: string; id: string } | null };
    const captureList = (host = page) => call<Capture[]>(host, "inbox.list", {});
    const capture = await call<Capture>(page, "inbox.capture", { title: "验收源任务", body: "由收件箱转换并保留原始身份。" });
    await navigate(page, "收件箱");
    await page.getByTestId("capture-item").filter({ hasText: capture.title }).click();
    await page.getByRole("button", { name: /^转为任务/ }).click();
    const convert = page.getByTestId("convert-dialog");
    await fillDate(convert.getByRole("group", { name: "截止日期", exact: true }), "2026-12-18");
    await convert.getByRole("button", { name: "创建任务并完成处理" }).click();
    await expect(convert).toBeHidden();
    const [processed] = await captureList();
    expect(processed).toMatchObject({ id: capture.id, status: "processed", result: { kind: "task", id: expect.any(String) } });
    const task = await call<TaskDto>(page, "tasks.read", { id: processed!.result!.id });
    expect(task).toMatchObject({ title: capture.title, origin: { kind: "inbox", captureId: capture.id }, status: "open", due: "2026-12-18" });
    await page.getByRole("button", { name: "打开原任务", exact: true }).click();
    await expect(page.getByTestId("detail-title")).toHaveText(task.title);
    const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
    const agentTask = await call<TaskDto>(page, "tasks.create", {
      title: "验收等待问题",
      type: "agent",
      body: "保留任务和问题绑定",
      execution: { provider: "codex", spaceId: space!.id },
    });
    const { id: vaultId } = await call<{ id: string }>(page, "vault.info", {});
    const { runId, requestId, text: questionText } = await seedAttentionQuestion(new VaultFiles(path.join(vault, ".huhu")), vaultId, agentTask);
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
          draft: { accountId: randomUUID(), to: ["reader@example.test"], cc: [], bcc: [], subject, body: { type: "doc" } },
          text: "验收投递",
          result: state === "unknown" ? null : { stage: "data", finishedAt: at, recipients: [{ address: "reader@example.test", state: "not-delivered" }] },
        },
        null,
      );
      mail.push({ subject, messageId });
    }
    await page.reload();
    await engineReady(page);
    await expect.poll(() => call(page, "tasks.questions.list", { taskId: agentTask.id })).toMatchObject([{ runId, requestId, text: questionText, status: "awaiting" }]);
    const openAttention = async (host: Page) => {
      await navigate(host, "收件箱");
      const pending = host.getByRole("tablist", { name: "收集状态" }).getByRole("tab", { name: "待处理", exact: true });
      if ((await pending.getAttribute("aria-selected")) !== "true") await pending.click();
      const details = host.locator(".inbox-attention");
      if ((await details.getAttribute("open")) === null) await details.locator("summary").click();
      return details;
    };
    const access = await createWebAccess(page, await startLocalHost(page), "跨端工作台");
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1440, height: 930 } });
    await connectWebWorkbench(web, access.link);
    await expect(web.getByTestId("home-dashboard")).toBeVisible();
    const initialOutbox = await call(page, "mail.outbox.list", {});
    for (const host of [page, web]) {
      let detail = await openAttention(host);
      await detail.getByRole("button", { name: /待处理任务.*验收源任务/ }).click();
      await expect(host.getByTestId("detail-title")).toHaveText(task.title);
      await expect(host.getByTestId("task-detail").locator("dd").getByText("收件箱", { exact: true })).toBeVisible();
      detail = await openAttention(host);
      await detail.getByRole("button", { name: /等待回答.*验收等待问题/ }).click();
      await expect(host.getByTestId("task-run-question").filter({ hasText: questionText })).toBeFocused();
      for (const entry of mail) {
        detail = await openAttention(host);
        await detail.getByRole("button", { name: new RegExp(entry.subject) }).click();
        const outbox = host.getByRole("dialog", { name: "发件箱", exact: true });
        const technical = outbox.locator("details").filter({ has: host.locator("summary", { hasText: "技术详情" }) });
        if (!(await technical.evaluate((node: HTMLDetailsElement) => node.open))) await technical.locator("summary").click();
        await expect(technical.getByText(entry.messageId, { exact: true })).toBeVisible();
        await host.keyboard.press("Escape");
        await expect(outbox).toBeHidden();
      }
      expect(await captureList(host)).toEqual([processed]);
    }
    await web.getByTestId("bell").click();
    const notifications = web.getByTestId("notification-panel");
    await expect(notifications.getByText(notice, { exact: true })).toBeVisible();
    await notifications.getByRole("button", { name: "全部标为已读", exact: true }).click();
    await expect(notifications.getByTestId("notice-item").filter({ hasText: notice })).toHaveAttribute("data-read", "true");
    await notifications.getByRole("button", { name: "清除已读", exact: true }).click();
    await expect(notifications.getByText(notice, { exact: true })).toHaveCount(0);
    await notifications.getByRole("button", { name: "关闭通知", exact: true }).click();
    await navigate(web, "收件箱");
    await web.getByRole("tablist", { name: "收集状态" }).getByRole("tab", { name: "已整理", exact: true }).click();
    await web.getByTestId("capture-item").filter({ hasText: capture.title }).click();
    const record = web
      .getByTestId("inbox-module")
      .getByRole("article")
      .filter({ has: web.getByRole("heading", { name: capture.title, exact: true }) });
    await record.getByRole("button", { name: "归档记录", exact: true }).click();
    await expect(record.getByText("已归档", { exact: true })).toBeVisible();
    await expect(record.getByRole("button", { name: "放回收件箱", exact: true })).toBeVisible();
    expect(await captureList(web)).toMatchObject([{ id: capture.id, status: "dismissed", result: processed!.result }]);
    expect(await call<TaskDto>(web, "tasks.read", { id: task.id })).toMatchObject({ status: "open", origin: task.origin });
    expect(await call(web, "tasks.questions.list", { taskId: agentTask.id })).toMatchObject([{ runId, requestId, status: "awaiting" }]);
    expect(await call(web, "mail.outbox.list", {})).toEqual(initialOutbox);
    const remaining = await openAttention(web);
    await expect(remaining.getByRole("button", { name: /待处理任务.*验收源任务/ })).toBeVisible();
    await expect(remaining.getByRole("button", { name: /等待回答.*验收等待问题/ })).toBeVisible();
    await expect(remaining.getByRole("button", { name: /未送达原投递/ })).toBeVisible();
    await call(web, "tasks.setStatus", { id: task.id, expectedVersion: task.version, status: "completed" });
    await expect(remaining.getByRole("button", { name: /待处理任务.*验收源任务/ })).toHaveCount(0);
    await expect(remaining.getByRole("button", { name: /等待回答.*验收等待问题/ })).toBeVisible();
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
        settings: { provider: "custom_imap", email: "reader@example.test", label: "验收邮箱", auth: "password", imap: address, smtpEnabled: false, smtp: address },
        password: "synthetic-loopback-password",
      });
      const { accountId } = await call<{ accountId: string }>(page, "mail.accounts.save", { setupId, folders: ["INBOX"] });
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
      await page.getByRole("complementary", { name: "投递记录列表" }).getByRole("button", { name: "部分送达的邮件 · 部分接受", exact: true }).click();
      const outbox = page.getByRole("dialog", { name: "发件箱", exact: true });
      await outbox.locator("summary", { hasText: "技术详情" }).click();
      await expect(outbox.getByText(messageId, { exact: true })).toBeVisible();
      const results = page.getByRole("list", { name: "收件人投递结果" });
      await expect(results.getByRole("listitem")).toHaveText(["accepted@example.test · 服务端已接受", "failed@example.test · 明确未投递"]);
    } finally {
      await close();
    }
  } finally {
    await imap.close();
  }
});
