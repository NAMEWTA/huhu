import { checkDisclosure } from "./disclosure-target.js";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Locator, type Page, type Request } from "@playwright/test";
import {
  DOMAIN_AUTOMATION_ACTIONS,
  type OwnedAutomationPlan,
  type TaskDto,
} from "../../../packages/contracts/src/index.js";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openPosixTestPty } from "../../../plugins/ssh/test/shell-relay-fixture.js";
import { call } from "../knowledge/session-slow-bridge.js";
import { sshSidebar } from "../ssh/workbench.js";
import { expectHomecliCoreConnected } from "./homecli-tools.js";
import { interruptVersioning } from "./ux-module-interruptions.js";

export interface Walk {
  page: Page;
  surface: Locator;
  owner: Page;
  vault: string;
  width: number;
  harnessCommit: string;
  press(control: Locator): Promise<void>;
  capture(step: string, result: object): Promise<void>;
}

const button = (scope: Page | Locator, name: string) => scope.getByRole("button", { name, exact: true });
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const toast = (page: Page, message: string) => page.locator("[data-sonner-toast]").filter({ hasText: message });
const git = (vault: string, ...args: string[]) =>
  execFileSync("git", ["-C", vault, "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" }).trim();

// Only these two tracked files participate in the Git exercise, including after other modules write data.
const files = ["agenda.md", "follow-up.md"];
const providerFile = process.platform === "win32" ? "ux12-provider.cmd" : "ux12-provider";
export function prepareKeyflowVault(vault: string) {
  // Seed before the first detection in either workbench. Only the fixture answers terminal input.
  const directory = path.join(vault, ".huhu", "homecli");
  mkdirSync(directory, { recursive: true });
  const command = path.join(directory, providerFile);
  writeFileSync(
    command,
    process.platform === "win32"
      ? `@echo off
if "%~1"=="--version" (echo ux12-provider 1.0&exit /b 0)
if "%~1"=="resume" exit /b 0
if "%~1"=="app-server" exit /b 0
if "%~1"=="--help" exit /b 0
echo UX12_READY
"${process.execPath}" -e "require('node:readline').createInterface({input:process.stdin}).on('line',s=>console.log('ACK:'+s))"
`.replaceAll("\n", "\r\n")
      : `#!/bin/sh
case "$1" in
  --version) echo "ux12-provider 1.0"; exit 0 ;;
  resume|app-server|--help) exit 0 ;;
esac
echo UX12_READY
while IFS= read -r line; do printf 'ACK:%s\\n' "$line"; done
`,
    { mode: 0o700 },
  );
  const agents = {
    codex: { command, args: [] },
    claude: { enabled: false },
    pi: { enabled: false },
    agy: { enabled: false },
  };
  writeFileSync(
    path.join(directory, "agents.json"),
    JSON.stringify({ schema: 1, revision: 0, defaultAgent: "codex", agents }),
  );

  git(vault, "init", "-q", "--initial-branch=main", "--template=");
  git(vault, "config", "user.name", "UX12 fixture");
  git(vault, "config", "user.email", "ux12@example.invalid");
  writeFileSync(path.join(vault, ".gitignore"), "/*\n!/agenda.md\n!/follow-up.md\n");
  for (const file of files) writeFileSync(path.join(vault, file), "# 初稿\n");
  git(vault, "add", "--", ...files);
  git(vault, "commit", "-qm", "会议初稿");
  writeFileSync(path.join(vault, "agenda.md"), "# 议程\n\n第二版正文\n");
  git(vault, "commit", "-qm", "修订议程", "--", "agenda.md");
  for (const file of files) writeFileSync(path.join(vault, file), "# 工作副本\n\n待提交正文 " + file + "\n");
}

async function notes({ page, surface, owner, width, press, capture }: Walk) {
  if (width < 820) {
    const list = dialog(page, "笔记列表");
    await expect(list).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
  }
  await press(button(surface.locator(width < 820 ? ".notes-document-area" : ".notes-note-list"), "新建笔记"));
  const editor = surface.getByTestId("markdown-editor").locator(".ProseMirror");
  const note = "会议纪要.md";
  const form = page.getByTestId("new-note-dialog");
  await form.getByLabel("文件名").fill("会议纪要");
  await press(form.getByTestId("new-note-submit"));
  await expect(surface.getByTestId("note-toolbar")).toContainText(note);
  await expect(editor).toBeFocused();
  const text = "会议决议 " + width;
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText(text);
  await expect(editor).toContainText(text);
  const read = () => call<{ text: string }>(owner, "notes.read", { path: note });
  await expect.poll(async () => (await read()).text).toContain(text);
  await capture("新建笔记后直接输入并读回正文", { note, text: (await read()).text });
}

async function tasks({ page, surface, owner, width, press, capture }: Walk) {
  const title = "整理议程 " + width;
  const next = "分发纪要";
  const draft = surface.getByTestId("task-quick-title");
  for (const name of [next, title]) {
    await draft.fill(name);
    await draft.press("Enter");
    await expect(draft).toHaveValue("");
    await expect(button(surface, "打开任务 " + name)).toBeVisible();
  }
  await press(button(surface, "打开任务 " + title));
  const detail = surface.getByTestId("task-detail");
  await expect(detail.getByTestId("detail-title")).toHaveValue(title);
  const id = await detail.getAttribute("data-detail-task-id");
  const read = () => call<TaskDto>(owner, "tasks.read", { id });
  await expect(detail.getByTestId("task-creation-source")).toBeVisible();
  await press(button(detail, "添加后续"));
  const picker = page.getByTestId("detail-dependency-add");
  const combo = picker.getByRole("combobox", { name: "选择任务" });
  await combo.fill("纪要");
  await expect(picker.getByRole("option")).toHaveText([new RegExp(next)]);
  await combo.press("Enter");
  await press(button(picker, "添加"));
  await expect(picker).toBeHidden();
  await expect(detail.getByTestId("task-dependencies")).toContainText(next);
  const { dependentIds } = await read();
  expect(dependentIds).toHaveLength(1);
  expect(await call(owner, "tasks.read", { id: dependentIds[0] })).toMatchObject({
    title: next,
    prerequisiteIds: [id],
  });
  const comment = "议程已确认";
  await press(detail.getByTestId("comment-input").locator(".ProseMirror"));
  await page.keyboard.insertText(comment);
  const submit = detail.getByTestId("comment-submit-close");
  await expect(submit).toBeEnabled();
  await press(submit);
  const preview = toast(page, "5 秒内可撤销");
  await expect(preview).toContainText(title);
  const state = detail.getByTestId("detail-state");
  await expect(state).toHaveText("待提交");
  await capture("任务评论已提交，完成操作处于撤销期", {
    id,
    state: await state.innerText(),
    notice: await preview.innerText(),
  });
  await press(button(preview, "撤销"));
  await expect(toast(page, "已撤销完成")).toBeVisible();
  await expect(state).toHaveText("可做");
  await expect(detail.getByTestId("task-comment").and(page.locator('[data-source="human"]'))).toHaveText([
    new RegExp(comment),
  ]);
  const task = await read();
  expect(task.status).toBe("open");
  const comments = task.comments.filter((entry) => entry.source === "human");
  expect(comments).toMatchObject([{ body: comment }]);
  await capture("搜索并添加后续任务，发表评论并完成，再撤销完成", { id, dependentIds, status: task.status, comments });
}

async function ledger({ page, surface, owner, press, capture }: Walk) {
  await press(button(surface, "创建第一个账本"));
  const create = dialog(page, "新建账本");
  await create.getByLabel("账本名称").fill("周会费用");
  await create.getByLabel("默认币种").selectOption("CNY");
  await create.getByLabel("首个资金账户").fill("银行");
  await press(button(create, "创建账本"));
  await expect(create).toBeHidden();
  const records = page.getByTestId("ledger-nav-records");
  const sections = page.getByTestId("section-nav-button");
  await expect(records.or(sections).filter({ visible: true }).first()).toBeVisible();
  if (!(await records.isVisible())) await press(sections);
  await press(records);
  await press(button(surface, "导入账单"));
  const wizard = dialog(page, "导入账单");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button(wizard, "选择文件").press("Enter")]);
  await chooser.setFiles({
    name: "周会.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "日期,事项,金额,类型,账户,备注,交易单号\n2026-06-01 09:30:00,纸张,12.50,支出,银行,印刷,ux12-1\n2026-06-01 11:30:00,茶点,28.00,支出,银行,餐饮,ux12-2\n",
    ),
  });
  await expect(wizard.getByLabel("账单来源", { exact: true })).toHaveValue("csv");
  await press(button(wizard, "预览账单"));
  await expect(wizard.getByRole("status")).toContainText("2 可导入");
  await press(button(wizard, "确认导入"));
  await expect(wizard.getByRole("status")).toHaveText("已导入 2 笔流水。");
  await press(button(wizard, "完成"));
  await expect(wizard).toBeHidden();
  const { activeBookId: bookId } = await call<{ activeBookId: string }>(owner, "ledger.books.list", {});
  const table = surface.getByRole("table", { name: "流水明细" });
  const paper = table.getByRole("cell", { name: "纸张", exact: true });
  const tea = table.getByRole("cell", { name: "茶点", exact: true });
  await expect(paper).toBeVisible();
  await expect(tea).toBeVisible();
  const filters = dialog(page, "筛选流水");
  const search = surface.getByLabel("搜索流水", { exact: true });
  if (!(await search.isVisible())) await press(button(surface, "筛选"));
  await page.getByLabel("搜索流水", { exact: true }).fill("印刷");
  if (await filters.isVisible()) {
    await press(button(filters, "完成"));
    await expect(filters).toBeHidden();
  }
  await expect(tea).toHaveCount(0);
  await expect(paper).toBeVisible();
  await capture("CSV 导入两笔后按备注即时筛选", { bookId, matched: await paper.innerText() });
  await press(button(surface, "清除筛选"));
  await expect(tea).toBeVisible();
  await press(button(surface, "纸张的更多操作"));
  await press(page.getByRole("menuitem", { name: "删除流水", exact: true }));
  await expect(paper).toHaveCount(0);
  const count = async () => (await call<{ total: number }>(owner, "ledger.records.list", { bookId })).total;
  await expect.poll(count, { timeout: 12_000 }).toBe(1);
  await expect(tea).toBeVisible();
  await capture("单笔删除到期后读回剩余流水", { bookId, count: await count(), remaining: await tea.innerText() });
}

async function mail({ page, surface, press, capture, width }: Walk) {
  const address = "fixture@example.test";
  const mailbox = await openImapFixture({
    message: {
      uid: 1,
      uidValidity: 42,
      subject: "早于今天的邮件",
      source:
        "From: Teammate <sender@example.test>\r\nTo: fixture@example.test\r\nSubject: Archive fixture\r\nDate: Sun, 01 Nov 2026 10:00:00 GMT\r\n\r\nA prior message.\r\n",
    },
  });
  try {
    await press(button(surface, "添加第一个邮箱"));
    const add = dialog(page, "添加邮箱");
    const email = add.getByLabel("邮箱地址（必填）");
    const provider = add.getByLabel("邮箱提供商");
    await email.fill("fixture@gmail.com");
    await expect(provider).toHaveValue("gmail");
    await expect(add.getByLabel("认证方式")).toHaveValue("oauth2");
    await email.fill("fixture@qq.com");
    await expect(provider).toHaveValue("qq");
    if (width < 820) {
      const server = add.getByRole("button", { name: /收发服务器/ });
      const guide = button(add, "配置指南");
      await checkDisclosure(server);
      await press(guide);
      const guidePanel = dialog(page, "配置指南");
      await expect(guidePanel).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(guidePanel).toBeHidden();
      await expect(guide).toBeFocused();
    }
    await capture("域名切换后自动更新提供商", { provider: await provider.inputValue() });
    await email.fill(address);
    await add.locator('input[name="password"]').fill("fixture-loopback-password");
    await add.getByLabel("IMAP 主机").fill("127.0.0.1");
    await add.getByLabel("IMAP 端口").fill(String(mailbox.port));
    await add.getByLabel("IMAP 安全模式").selectOption("none");
    await add.getByLabel("启用 SMTP 发送").uncheck();
    await press(button(add, "下一步"));
    await press(add.getByRole("button", { name: "保存邮箱" }));
    await expect(add).toBeHidden();
    if (width < 820) {
      await press(button(surface, "邮件设置"));
      const settings = dialog(page, "邮件设置");
      await checkDisclosure(settings.getByRole("button", { name: /邮件同步设置/ }));
      await page.keyboard.press("Escape");
      await expect(settings).toBeHidden();
    }
    const period = surface.getByLabel("时间", { exact: true });
    await expect(period).toHaveValue("all");
    if (width <= 820) await press(button(surface, "切换邮箱"));
    const accounts = page.getByRole("complementary", { name: "邮箱账号" });
    await press(button(accounts, address));
    await expect(dialog(page, "邮箱账号")).toBeHidden();
    await press(button(surface, "同步目录"));
    const conversation = surface.getByTestId("mail-conversation-row").first();
    await expect(conversation).toBeVisible({ timeout: 15_000 });
    const range = await period.inputValue();
    expect(range).toBe("all");
    await press(conversation);
    await press(
      surface.getByRole("region", { name: "往来邮件" }).getByRole("button", { name: "早于今天的邮件", exact: true }),
    );
    const message = surface.getByText("A prior message.", { exact: true });
    await expect(message).toBeVisible();
    await capture("保存本机 IMAP 邮箱，默认全部时间同步并阅读旧邮件", { range, message: await message.innerText() });
    if (width < 820) {
      await press(surface.getByTestId("mail-pane-back"));
      await expect(conversation).toBeFocused();
    }
  } finally {
    await mailbox.close();
  }
}

async function safe({ page, surface, owner, press, capture }: Walk) {
  const master = "ux12 synthetic master";
  const password = surface.getByLabel("主密码", { exact: true });
  await password.fill(master);
  await surface.getByLabel("确认主密码").fill(master);
  await surface.getByLabel("我已了解").check();
  await press(button(surface, "创建保险箱"));
  await press(surface.getByTestId("safe-new"));
  const editor = page.getByTestId("safe-item-dialog");
  const title = "周会站点";
  await editor.getByLabel("名称（必填）").fill(title);
  await editor.getByLabel("账号（必填）").fill("fixture");
  await editor.getByLabel("密码", { exact: true }).fill("ux12 synthetic entry");
  await press(editor.getByTestId("safe-save"));
  await expect(editor).toBeHidden();
  await expect(surface.getByText("已保存到保险箱", { exact: true })).toBeVisible();
  const returnToEntries = async () => {
    for (const [pane, label] of [
      ["safe-account-pane", "返回账号"],
      ["safe-pane", "返回条目"],
    ] as const) {
      const container = surface.getByTestId(pane);
      if (
        (await container.count()) &&
        (await container.getAttribute("data-layout")) === "stack" &&
        (await container.getAttribute("data-detail")) === "open"
      )
        await press(button(container, label));
    }
  };
  await expect(surface.getByTestId("safe-account-row")).toContainText("fixture");
  await returnToEntries();
  const lock = button(surface, "手动锁定");
  const unlock = button(surface, "解锁保险箱");
  await press(lock);
  await expect(password).toBeFocused();
  await password.fill(master);
  await press(unlock);
  const search = surface.getByPlaceholder("搜索名称、账号、标签或备注…");
  await expect(search).toBeVisible();
  await returnToEntries();
  await search.fill(title);
  await press(surface.getByTestId("safe-item").filter({ hasText: title }));
  await press(surface.getByTestId("safe-account-row"));
  await press(button(surface, "编辑账号"));
  await editor.getByLabel("手机号").fill("23456");
  await press(editor.getByTestId("safe-save"));
  await expect(editor).toBeHidden();
  const detail = surface.getByTestId("safe-account-detail");
  await expect(detail).toContainText("23456");
  await expect(detail.getByTestId("secret-value")).toHaveText("••••••••");
  if (page === owner) {
    // Only the desktop host promises timed clipboard clearing.
    await press(button(detail, "复制密码"));
    const timer = detail.getByTestId("safe-clipboard-countdown");
    await expect(timer).toContainText(/剪贴板将在 \d+ 秒后自动清除/);
    const first = await timer.innerText();
    await expect(timer).not.toHaveText(first);
    await capture("桌面复制测试密码后显示清除倒计时", { first, next: await timer.innerText() });
  }
  await returnToEntries();
  await expect(search).toBeVisible();
  await expect(search).toHaveValue(title);
  await expect(surface.getByTestId("safe-item")).toHaveCount(1);
  await capture("解锁并编辑账号，保存后保留原搜索", {
    query: await search.inputValue(),
    entries: await surface.getByTestId("safe-item").count(),
  });

  await press(lock);
  await expect(password).toBeFocused();
  await expect(password).toHaveValue("");
  // A05 keeps the value on failure. Retry without filling it again and observe the real cooldown.
  const incorrect = "incorrect fixture value";
  await password.fill(incorrect);
  for (let i = 0; i < 5; i++) {
    await press(unlock);
    await expect(password).toHaveAccessibleDescription("主密码不正确", { timeout: 15_000 });
    await expect(password).toBeEditable();
    await expect(password).toBeFocused();
    await expect(password).toHaveValue(incorrect);
  }
  const cooldown = surface.getByTestId("safe-unlock-cooldown");
  await expect(cooldown).toContainText(/\d+ 秒/);
  const seconds = async () => Number((await cooldown.innerText()).match(/\d+/)?.[0]);
  const first = await seconds();
  expect(first).toBeGreaterThan(1);
  await password.fill(master);
  await expect(unlock).toBeDisabled();
  await expect.poll(seconds).toBeLessThan(first);
  await capture("锁定后冷却计时递减且禁止提前提交", {
    first,
    next: await seconds(),
    disabled: await unlock.isDisabled(),
  });
}

export async function prepareHomecli(owner: Page, vault: string) {
  const command = path.join(vault, ".huhu", "homecli", providerFile);
  expect(await call(owner, "homecli.runtime.settings.get", {})).toMatchObject({
    settings: { defaultAgent: "codex", agents: { codex: { command } } },
  });
  const detected = await call<{ id: string; path?: string }[]>(owner, "homecli.runtime.catalog.refresh", {});
  expect(detected.find((entry) => entry.id === "codex")?.path).toBe(command);
  await call(owner, "homecli.runtime.prepare", {});
  await expectHomecliCoreConnected(owner);
}

async function homecli({ page, surface, press, capture }: Walk) {
  await expectHomecliCoreConnected(page);
  const trigger = button(surface, "新建会话");
  await expect(trigger).toBeEnabled({ timeout: 20_000 });
  await press(trigger);
  const launcher = dialog(page, "新建会话");
  const provider = launcher.getByRole("group", { name: "程序" }).getByRole("radio").first();
  await expect(provider).toHaveAccessibleName("Codex");
  await expect(provider).toBeChecked();
  await capture("新建会话的默认程序置顶并选中", { provider: await provider.inputValue(), fixture: "ux12-provider" });
  await press(launcher.getByTestId("launch-submenu-start"));
  const pane = surface.getByTestId("workspace-pane");
  const terminal = pane.getByTestId("terminal-view");
  await expect(terminal).toHaveAttribute("data-state", "open", { timeout: 20_000 });
  const session = await pane.getAttribute("data-session-id");
  expect(session).toBeTruthy();
  const rows = terminal.locator(".xterm-rows");
  await expect(rows).toContainText("UX12_READY");
  const toggle = button(surface, "工作区工具");
  await press(toggle);
  const tools = surface.getByRole("tablist", { name: "工作区工具" });
  const filesTab = tools.getByRole("tab", { name: "文件", exact: true });
  const changesTab = tools.getByRole("tab", { name: "变更", exact: true });
  await expect(filesTab).toHaveAttribute("aria-selected", "true");
  const panel = surface.getByRole("complementary", { name: "工作区文件", exact: true });
  await expect(panel).toBeVisible();
  await expect(tools).toHaveAttribute("data-indicator-ready", "");
  const indicator = tools.locator(".hu-segmented-indicator");
  const position = () =>
    indicator.evaluate((node) => {
      const bar = node.getBoundingClientRect();
      const selected = node.parentElement!.querySelector('[aria-selected="true"]')!.getBoundingClientRect();
      return {
        x: bar.left,
        width: bar.width,
        aligned: Math.abs(bar.left - selected.left) < 1 && Math.abs(bar.width - selected.width) < 1,
      };
    });
  await expect.poll(position).toMatchObject({ aligned: true });
  const start = await position();
  await press(changesTab);
  await expect(changesTab).toHaveAttribute("aria-selected", "true");
  await expect(surface.getByRole("complementary", { name: "工作区变更" })).toBeVisible();
  await expect.poll(position).toMatchObject({ aligned: true });
  const end = await position();
  expect(end.x).toBeGreaterThan(start.x);
  await capture("从文件切换至变更，分段指示条对齐选中项", { start, end });
  await press(filesTab);
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(pane).toHaveAttribute("data-session-id", session!);
  const input = terminal.locator(".xterm-helper-textarea");
  await input.focus();
  await input.pressSequentially("check");
  await input.press("Enter");
  await expect(rows).toContainText("ACK:check");
  await capture("切换文件工具后同一会话继续响应", {
    session,
    response: await rows.locator("div").filter({ hasText: "ACK:check" }).first().innerText(),
  });
}

async function ssh({ page, surface, owner, vault, press, capture }: Walk) {
  if (process.platform === "win32") {
    const bash = process.env.HUHU_TEST_BASH;
    if (!bash || !path.isAbsolute(bash) || !existsSync(bash))
      throw new Error("Windows SSH 走查需要通过 HUHU_TEST_BASH 指定 Git Bash 绝对路径");
  }
  const closed: Promise<void>[] = [];
  const server = await startFakeSsh({
    password: "fixture",
    onInteractiveShell(channel) {
      closed.push(openPosixTestPty(channel, vault));
    },
  });
  try {
    const { hostId } = await call<{ hostId: string }>(owner, "ssh.hosts.configure", {
      name: "走查回环",
      host: "127.0.0.1",
      port: server.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: "fixture" }],
    });
    await press((await sshSidebar(page)).getByRole("button", { name: /走查回环/ }).first());
    await press(button(surface, "连接"));
    const review = page.getByTestId("hostkey-dialog");
    await expect(review).toContainText(server.fingerprint);
    await press(button(review, "信任并连接"));
    const terminals = surface.getByTestId("terminal-view");
    await expect(terminals).toHaveAttribute("data-state", "open");
    const panel = button(surface, "切换文件面板");
    if ((await panel.getAttribute("aria-expanded")) === "false") {
      await press(panel);
      const drawer = dialog(page, "SSH 面板");
      await expect(drawer).toHaveAttribute("data-side", "right");
      await capture("从右侧打开 SSH 面板", { side: await drawer.getAttribute("data-side") });
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(panel).toBeFocused();
    } else await expect(surface.getByRole("complementary", { name: "SSH 面板" })).toBeVisible();
    await press(button(surface, "会话操作"));
    await press(page.getByRole("menuitem", { name: "向下分栏", exact: true }));
    await expect(terminals).toHaveCount(2);
    await expect(terminals.nth(1)).toHaveAttribute("data-state", "open");
    const running = async () =>
      (await call<{ id: string; state: string }[]>(owner, "ssh.shells.list", { hostId }))
        .filter((shell) => shell.state === "running")
        .map((shell) => shell.id)
        .sort();
    const ids = await running();
    expect(ids).toHaveLength(2);
    const ending = page.getByTestId("ssh-end-session");
    const keep = button(ending, "继续使用");
    await press(
      surface
        .locator(".ssh-terminal-heading")
        .first()
        .getByRole("button", { name: /^关闭 .+/ }),
    );
    await expect(keep).toBeFocused();
    await expect(ending).toContainText("关闭正在运行的终端？");
    await capture("关闭分栏前确认，默认聚焦继续使用", { ids, warning: await ending.innerText() });
    await press(keep);
    await expect(ending).toBeHidden();
    expect(await running()).toEqual(ids);
    await press(button(surface, "断开连接"));
    await expect(ending).toContainText("断开 SSH 连接？");
    await press(keep);
    await expect(ending).toBeHidden();
    expect(await running()).toEqual(ids);
    const input = terminals.first().locator(".xterm-helper-textarea");
    await input.focus();
    await expect(input).toBeFocused();
    // Keep the result in the viewport even when only one row fits above the mobile controls.
    // The contiguous marker never appears in the command echoed by the PTY.
    await page.keyboard.insertText("printf UX12_&&printf SSH");
    await page.keyboard.press("Enter");
    await expect(terminals.first().locator(".xterm-rows")).toContainText("UX12_SSH");
    await capture("取消断开后两分栏仍运行，原终端可执行输入", { ids: await running() });
    await press(button(surface, "断开连接"));
    await press(button(ending, "断开并结束终端"));
    await expect.poll(running).toEqual([]);
  } finally {
    await server.close();
    await Promise.all(closed);
  }
}

async function automations({ page, surface, owner, width, press, capture }: Walk) {
  const directory = surface.getByTestId("plan-directory");
  await press(button(directory, "新建计划"));
  const editor = dialog(page, "新建计划");
  await editor.getByRole("combobox", { name: "动作", exact: true }).selectOption(DOMAIN_AUTOMATION_ACTIONS.reminder);
  await editor.getByRole("combobox", { name: "触发方式", exact: true }).selectOption({ label: "高级 Cron" });
  await editor.getByLabel("Cron 表达式").fill("0 9 * * *");
  const text = "走查提醒 " + width;
  await editor.getByLabel("提醒文本", { exact: true }).fill(text);
  await editor.getByRole("combobox", { name: "保存后", exact: true }).selectOption("enabled");
  await press(button(editor, "预览计划"));
  const save = button(editor, "保存计划");
  await expect(save).toBeEnabled();
  type Plan = OwnedAutomationPlan["detail"];
  const list = () =>
    call<{ plans: Pick<Plan, "planId">[] }>(owner, "automations.plans.list", {
      actionId: DOMAIN_AUTOMATION_ACTIONS.reminder,
      managementKind: "user",
      limit: 20,
    });
  expect((await list()).plans).toHaveLength(0);
  await press(save);
  await expect(editor).toBeHidden();
  await expect(toast(page, "计划已创建")).toBeVisible();
  const { plans } = await list();
  expect(plans).toHaveLength(1);
  const { planId } = plans[0]!;
  const plan = await call<Plan>(owner, "automations.plans.read", { planId });
  expect(plan).toMatchObject({ intent: "enabled", state: "scheduled" });
  expect(plan.policy.fieldValues["params.text"]?.safeValue).toBe(text);
  const pane = page.getByTestId("plan-pane");
  await expect(pane.getByTestId("rule-detail")).toContainText(plan.title);
  await capture("从模板预览后创建计划，核对通知及启用状态", {
    planId,
    title: plan.title,
    intent: plan.intent,
    state: plan.state,
    text,
    revision: plan.revision,
  });
  await press(button(pane, "关闭详情"));
  await expect(pane).toBeHidden();
}

async function saveCheckpoint({ page, owner, surface, press }: Walk) {
  const control = button(surface, "保存当前版本");
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  const calls = new Map<Request, { name: string; sent: number; received?: number; failed?: number }>();
  const observe = (request: Request) => {
    if (request.method() !== "POST" || new URL(request.url()).pathname !== "/api/v1/call") return;
    const name = request.postDataJSON()?.capability;
    if (["history.checkpoint", "history.timelinePage", "notes.read", "notes.list", "history.read"].includes(name))
      calls.set(request, { name, sent: elapsed() });
  };
  const finished = (request: Request) => {
    const timing = calls.get(request);
    if (timing) timing.received = elapsed();
  };
  const failed = (request: Request) => {
    const timing = calls.get(request);
    if (timing) timing.failed = elapsed();
  };
  page.on("request", observe);
  page.on("requestfinished", finished);
  page.on("requestfailed", failed);
  let selected = false;
  let matches: number | null = null;
  try {
    await press(control);
    // Saving opens the selected revision. Its list row is inert on narrow screens.
    await expect(surface.getByTestId("history-entry").filter({ hasText: "走查版本" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(surface.getByTestId("version-diff-labels")).toContainText("走查版本");
    selected = true;
  } finally {
    const observedAt = elapsed();
    // Read the same file once even after a failed UI assertion. Never submit a second checkpoint.
    page.off("request", observe);
    try {
      const read = await call<{ entries: { title: string | null; source: string }[] }>(
        owner,
        "history.timelinePage",
        { path: "agenda.md" },
        undefined,
        5000,
      );
      matches = read.entries.filter((row) => row.title === "走查版本" && row.source === "checkpoint").length;
    } catch {
      // Keep the original interaction failure and report an unconfirmed read separately.
    } finally {
      page.off("requestfinished", finished);
      page.off("requestfailed", failed);
    }
    await test.info().attach("checkpoint", {
      contentType: "application/json",
      body: JSON.stringify({ selected, observedAt, readAt: elapsed(), matches, calls: [...calls.values()] }),
    });
  }
  expect([...calls.values()].filter(({ name }) => name === "history.checkpoint")).toHaveLength(1);
  expect(matches).toBe(1);
}

async function versioning(walk: Walk) {
  const { page, surface, vault, press, capture } = walk;
  await press(surface.getByTestId("versioning-nav-git"));
  const gitPage = surface.getByTestId("git-page");
  await expect(gitPage.getByTestId("git-change")).toHaveCount(2);
  await press(button(gitPage, "全部暂存"));
  const staged = () => git(vault, "diff", "--cached", "--name-only");
  await expect.poll(staged).toBe(files.join("\n"));
  await press(button(gitPage, "暂存区"));
  await expect(gitPage.getByTestId("git-staged")).toHaveCount(2);
  await capture("全部暂存并读取临时仓库索引", { staged: staged().split("\n") });
  await press(button(gitPage, "全部取消暂存"));
  await expect.poll(staged).toBe("");
  await press(button(gitPage, "提交历史"));
  const graph = gitPage.getByTestId("commit-graph");
  const row = graph.getByRole("button", { name: "修订议程", exact: true });
  await press(row);
  const diff = graph.getByRole("region", { name: "差异 agenda.md", exact: true });
  await expect(diff).toContainText("第二版正文");
  await capture("全部取消暂存后查看指定提交差异", {
    staged: staged(),
    commit: git(vault, "rev-parse", "HEAD"),
    diff: await diff.innerText(),
  });
  await interruptVersioning(walk, row, diff);
  await press(surface.getByTestId("versioning-nav-history"));
  await surface.getByTestId("history-file").fill("agenda");
  await press(page.getByRole("option", { name: "agenda.md", exact: true }));
  await surface.getByLabel("版本名称").fill("走查版本");
  await saveCheckpoint(walk);
  await press(surface.getByTestId("history-edit-current"));
  const notes = page.getByTestId("notes-module");
  await expect(notes.getByTestId("note-toolbar")).toContainText("agenda.md");
  const editor = notes.getByTestId("markdown-editor").locator(".ProseMirror");
  await expect(editor).toContainText("待提交正文 agenda.md");
  await expect(editor).toBeEditable();
  await capture("从文件历史编辑当前笔记", { current: await editor.innerText() });
}

export const keyflows = { notes, tasks, ledger, mail, safe, homecli, ssh, automations, versioning };
