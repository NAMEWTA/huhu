import { openWorkspaceTool } from "./helpers/homecli-tools.js";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  _electron as electron,
  chromium,
  expect,
  test,
  type ElectronApplication,
  type Locator,
  type Page,
} from "@playwright/test";
import {
  DOMAIN_AUTOMATION_ACTIONS,
  TASK_AUTOMATION_ACTIONS,
  type KnowledgeCapabilityOutput,
} from "../../packages/contracts/src/index.js";
import { startHcMachineCore } from "../../plugins/homecli/test/fixtures/hc-machine-core.js";
import { startHcTargetWorkspaces } from "../../plugins/homecli/test/fixtures/hc-target-workspaces.js";
import type { WorkspaceView } from "../../plugins/homecli/src/shared/workspace-layout.js";
import { openImapFixture } from "../../plugins/mail/test/fixtures/imap.js";
import { wikiModel } from "../../plugins/notes/test/fixtures/wiki-model.js";
import { genHostKey, startFakeSsh } from "../../plugins/ssh/test/fake-server.js";
import { startWorkbenchTopology } from "../../plugins/ssh/test/workbench-topology.js";
import { calendarTrigger, fillDate, fillTime } from "./helpers/date-fields.js";
import { rmTree, root, stopVaultCore, stubSystemTrash, testEnv, withPluginChoices } from "./helpers/launch.js";
import { openNoteProperties, treeFolder, treeItem, treeMenu, treeSettled } from "./helpers/tree.js";
import { engineReady } from "./knowledge/session-slow-bridge.js";
import { waitForWikiBuild } from "./knowledge/wiki-build.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "./helpers/public-workbench.js";
import {
  desktopCall as call,
  sshSessionPanel,
  sshSetting,
  sshTool,
  sshSidebar,
  fileMore,
  fileRowAction,
} from "./ssh/workbench.js";

/**
 * Linux actual-render captures for the five confirmed offline prototypes.
 * HUHU_SHOTS_DIR enables capture; use a fresh output directory for each candidate.
 * Each state starts a fresh Vault and records the visible surface even when navigation fails.
 */
const output = process.env["HUHU_SHOTS_DIR"];
test.skip(!output, "设置 HUHU_SHOTS_DIR 后采集视觉审计截图");
test.setTimeout(60_000);
const viewport = { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false };

type Desktop = { app: ElectronApplication; page: Page; vault: string; close(): Promise<void> };
type Cleanup = (close: () => void | Promise<void>) => void;
type Audit = Desktop & { temp: string; defer: Cleanup; useSurface: (page: Page) => Promise<void> };
type Surface = (audit: Audit) => Promise<void>;
type Setup = {
  seed?: (vault: string) => void;
  env?: (temp: string, defer: Cleanup) => Promise<Record<string, string>>;
};

async function openAuditApp(
  temp: string,
  env: Record<string, string> | undefined,
  seed: Setup["seed"],
): Promise<Desktop> {
  const vault = path.join(temp, "vault");
  mkdirSync(vault);
  withPluginChoices({ ledger: true, mail: true, homecli: true, safe: true, ssh: true, versioning: true }, seed)(vault);
  // Module tab layout is stored in Chromium's profile. Two independent Vaults can
  // otherwise inherit each other's device preferences during the same run.
  const app = await electron.launch({
    args: [root, "--no-sandbox", `--user-data-dir=${path.join(temp, "profile")}`],
    env: { ...testEnv(), HUHU_VAULT: vault, XDG_DATA_HOME: path.join(temp, "xdg-data"), TZ: "Asia/Taipei", ...env },
    timeout: 15_000,
  });
  try {
    const page = await app.firstWindow({ timeout: 12_000 });
    return {
      app,
      page,
      vault,
      async close() {
        // Unblock Engine flushes initiated as the main window closes.
        await Promise.all(app.windows().map((window) => window.unrouteAll({ behavior: "ignoreErrors" })));
        const plan = dialog(page, "新建计划");
        if (!page.isClosed() && (await plan.isVisible())) {
          await page.keyboard.press("Escape");
          const discard = button(dialog(page, "放弃未保存的更改？"), "放弃更改");
          await expect.poll(async () => (await discard.isVisible()) || !(await plan.isVisible())).toBe(true);
          if (await discard.isVisible()) await discard.click();
          await expect(plan).toBeHidden();
        }
        await app.close();
      },
    };
  } catch (error) {
    await app.close().catch(() => undefined);
    throw error;
  }
}

async function setViewport(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", viewport);
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])).toEqual([1280, 800, 1]);
}

function limitModuleWidth(page: Page, selector: string) {
  return page.addStyleTag({
    content: `${selector} { inline-size: 800px !important; block-size: 600px !important; flex: none !important; }`,
  });
}

function capture(id: string, enter: Surface, setup: Setup = {}) {
  test(id, async ({ browserName: _browserName }, info) => {
    const directory = output!;
    mkdirSync(directory, { recursive: true });
    const target = path.join(directory, id + ".app.png");
    const failed = path.join(directory, id + ".app.FAILED.png");
    rmSync(target, { force: true });
    rmSync(failed, { force: true });
    const temp = mkdtempSync(path.join(tmpdir(), "huhu-visual-audit-"));
    const cleanup: (() => void | Promise<void>)[] = [() => rmTree(temp), () => stopVaultCore(path.join(temp, "vault"))];
    const defer: Cleanup = (close) => {
      cleanup.push(close);
    };
    let desktop: Desktop | undefined;
    let surface: Page | undefined;
    const failures: unknown[] = [];
    const useSurface = async (page: Page) => {
      surface = page;
      page.setDefaultTimeout(4_000);
      page.setDefaultNavigationTimeout(8_000);
      await setViewport(page);
    };
    try {
      const fixtureEnv = await setup.env?.(temp, defer);
      desktop = await openAuditApp(temp, fixtureEnv, setup.seed);
      const { page } = desktop;
      await useSurface(page);
      await engineReady(page);
      await call(page, "settings.update", {
        patch: { appearance: { theme: "claude", mode: "light", fontSize: 14, motion: "reduced", density: "default" } },
      });
      await page.reload();
      await engineReady(page);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "claude");
      await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
      await enter({ ...desktop, temp, defer, useSurface });
      await (surface ?? page).screenshot({ path: target, animations: "disabled", scale: "css", timeout: 5_000 });
    } catch (cause) {
      failures.push(cause);
      rmSync(target, { force: true });
      const reason = cause instanceof Error ? cause.message : String(cause);
      info.annotations.push({ type: "visual-audit-failed", description: reason });
      console.log(`[visual-audit] ${id}: ${reason.split("\n")[0]}`);
      await info.attach("visual-audit-reason", { body: reason, contentType: "text/plain" });
      if (surface) {
        try {
          await surface.screenshot({ path: failed, animations: "disabled", scale: "css", timeout: 5_000 });
        } catch (screenshotError) {
          info.annotations.push({ type: "visual-audit-no-image", description: String(screenshotError) });
        }
      } else {
        info.annotations.push({ type: "visual-audit-no-image", description: "Electron 未返回可截图窗口" });
      }
    } finally {
      try {
        if (surface && surface !== desktop?.page) await surface.close();
      } catch (error) {
        failures.push(error);
      }
      try {
        await desktop?.close();
      } catch (error) {
        failures.push(error);
      }
      for (const close of cleanup.reverse()) {
        try {
          await close();
        } catch (error) {
          failures.push(error);
        }
      }
    }
    if (failures.length) throw new AggregateError(failures, `${id} 画面采集或清理失败`);
  });
}

const button = (surface: Page | Locator, name: string | RegExp) =>
  surface.getByRole("button", { name, exact: typeof name === "string" });
const dialog = (page: Page, name: string | RegExp) =>
  page.getByRole("dialog", { name, exact: typeof name === "string" });
const tab = (surface: Page | Locator, name: string | RegExp) =>
  surface.getByRole("tab", { name, exact: typeof name === "string" });
const menuItem = (surface: Page | Locator, name: string | RegExp) =>
  surface.getByRole("menuitem", { name, exact: typeof name === "string" });
const enterModule = (page: Page, name: string) =>
  button(page.getByRole("navigation", { name: "功能图标栏" }), name).click();
const confirm = async (surface: Locator) => {
  await expect(surface).toBeVisible();
};

const releasePath = "Docs/发布流程.md";
const releaseText = "发布前复核配置";
const memoryText = "桌面发布前复核主进程与引擎配置";
const noteTitle = "欢迎使用 HUHU.md";
const deleteTitle = "待删除笔记.md";
const notesSeed: Setup = {
  seed(vault) {
    mkdirSync(path.join(vault, "Docs"));
    writeFileSync(path.join(vault, releasePath), `# 发布流程\n\n${releaseText}\n\n记录任务结果。\n`);
    writeFileSync(
      path.join(vault, noteTitle),
      "---\ntags: [入门, 示例]\n状态: 在用\n日期: 2026-11-29\n---\n\n# 欢迎使用 HUHU\n\n正文中的 #入门 #示例 是普通文本。\n",
    );
    writeFileSync(path.join(vault, deleteTitle), "# 待删除副本\n");
  },
};
const openNotes = (page: Page) => enterModule(page, "知识库");
const notes = (page: Page) => page.getByTestId("notes-module");
const views = (page: Page) => notes(page).getByRole("tablist", { name: "知识库视图" });

async function openNote(page: Page, filename: string) {
  if (filename.includes("/")) {
    const folder = treeFolder(page, filename.split("/")[0]!).first();
    if ((await folder.getAttribute("aria-expanded")) !== "true") await folder.click();
  }
  await treeItem(page, filename.split("/").at(-1)!).first().click();
  await confirm(page.getByTestId("markdown-editor"));
}

async function trashDialog({ app, page }: Audit, refuse = false) {
  if (refuse) {
    await app.evaluate(({ shell }) => {
      shell.trashItem = async () => {
        throw new Error("测试回收站拒收");
      };
    });
  }
  await openNotes(page);
  await treeMenu(page, treeItem(page, deleteTitle), /删除|移到/);
  const deletion = page.getByTestId("notes-delete-dialog");
  await expect(deletion).toContainText("系统回收站");
  if (refuse) {
    await deletion.getByTestId("notes-delete-confirm").click();
    await confirm(dialog(page, /永久删除|无法放入回收站/));
  }
}

const tasks = (page: Page) => page.getByTestId("task-list");
const taskTitle = "123";
async function taskList(page: Page, seeded = true) {
  if (seeded) {
    await call(page, "tasks.create", { title: taskTitle, due: "2026-12-02", tags: ["发布"] });
    await call(page, "tasks.create", { title: "复核工作台", tags: ["核对"] });
    const completed = await call<{ id: string; version: string }>(page, "tasks.create", { title: "确认任务分组" });
    await call(page, "tasks.setStatus", { id: completed.id, status: "completed", expectedVersion: completed.version });
  }
  await enterModule(page, "任务");
  await confirm(tasks(page));
  if (seeded) await confirm(tasks(page).getByTestId("task-row").filter({ hasText: taskTitle }).first());
}
async function taskDialog(page: Page) {
  await enterModule(page, "任务");
  await page.getByTestId("task-new").click();
  const editor = page.getByTestId("task-editor");
  await confirm(editor);
  return editor;
}
async function agentTaskDialog(page: Page) {
  const editor = await taskDialog(page);
  await editor.getByTestId("task-type").selectOption("agent");
  const fields = editor.getByTestId("task-agent-fields");
  await confirm(fields);
  const space = fields.getByRole("combobox", { name: "工作目录（Space）", exact: true });
  const cli = fields.getByRole("combobox", { name: "任务 CLI", exact: true });
  await expect(cli).toBeDisabled();
  const local = space.locator('option[value]:not([value=""])').first();
  await expect(local).toBeAttached();
  const spaceId = (await local.getAttribute("value"))!;
  await space.selectOption(spaceId);
  await expect(space).toHaveValue(spaceId);
  // Local dispatch probes can themselves wait 5 s. Observe completion of the real request before capturing.
  await expect(cli).toBeEnabled({ timeout: 15_000 });
  await expect(cli.locator('option[value]:not([value=""])').first()).toBeAttached();
  await editor.getByTestId("task-available-at").scrollIntoViewIfNeeded();
  await expect(cli).toBeInViewport();
  return editor;
}
async function taskStatus(page: Page, single: boolean) {
  await taskList(page);
  const row = tasks(page).getByTestId("task-row").filter({ hasText: taskTitle }).first();
  if (single) await expect(row.getByRole("checkbox")).toHaveCount(0, { timeout: 2_000 });
  await row.getByTestId("task-status").focus();
  await expect(row.getByTestId("task-status")).toHaveAccessibleName(`完成 ${taskTitle}`);
}

const ledger = (page: Page) => page.getByTestId("ledger-module");
async function ledgerNew(page: Page) {
  await enterModule(page, "账本");
  await button(ledger(page), "创建第一个账本").click();
  const create = dialog(page, /^(创建|新建)账本$/);
  await confirm(create);
  return create;
}
async function seedLedger(page: Page) {
  const create = await ledgerNew(page);
  await create.getByLabel("账本名称").fill("日常记账");
  await create.getByLabel("默认币种").selectOption("TWD");
  await create.getByLabel("首个资金账户").fill("银行");
  await button(create, /^(创建|新建)账本$/).click();
  await expect(create).toBeHidden();

  await page.getByTestId("ledger-nav-accounts").click();
  await button(ledger(page), "新增账户").click();
  const account = dialog(page, "新增资金账户");
  await account.getByLabel("账户名称").fill("现金");
  await button(account, "保存账户").click();
  await expect(account).toBeHidden();
  await page.getByTestId("ledger-nav-overview").click();
  for (const [title, type, amount] of [
    ["早餐铺", "expense", "42"],
    ["工资", "income", "15800"],
    ["现金转入", "transfer", "2000"],
  ] as const) {
    await button(ledger(page), "记一笔").click();
    const record = dialog(page, "记一笔");
    await record.getByLabel("事项").fill(title);
    await record.getByLabel("交易类型", { exact: true }).selectOption(type);
    if (type === "transfer") {
      await record.getByLabel("转出账户").selectOption({ label: "银行 · TWD" });
      await record.getByLabel("转入账户").selectOption({ label: "现金 · TWD" });
    } else {
      await record.getByLabel("资金账户").selectOption({ label: "银行 · TWD" });
    }
    await record.getByLabel("金额", { exact: true }).fill(amount);
    await button(record, "保存流水").click();
    await expect(record).toBeHidden();
  }
}
async function ledgerPage(page: Page, section: string, title: string) {
  await seedLedger(page);
  const nav = page.getByTestId(`ledger-nav-${section}`);
  await nav.click();
  await expect(nav).toHaveAttribute("aria-current", "page");
  await confirm(ledger(page).getByRole("heading", { name: title, level: 1, exact: true }));
}
async function ledgerRecord(page: Page) {
  await seedLedger(page);
  await button(ledger(page), "记一笔").click();
  const record = dialog(page, "记一笔");
  await confirm(record);
  return record;
}

async function mailAccount({ page, defer }: Audit) {
  const subject = "发布流程";
  const accountLabel = "工作邮箱";
  const imap = await openImapFixture({
    message: {
      uid: 1,
      uidValidity: 42,
      subject,
      source: `From: Sender <sender@example.test>\r\nTo: reader@example.test\r\nSubject: ${subject}\r\nDate: ${new Date().toUTCString()}\r\n\r\n${releaseText}\r\n`,
    },
  });
  defer(imap.close);
  const address = { host: "127.0.0.1", port: imap.port, security: "none" };
  const { setupId } = await call<{ setupId: string }>(page, "mail.accounts.testConnection", {
    settings: {
      provider: "custom_imap",
      email: "reader@example.test",
      label: accountLabel,
      auth: "password",
      imap: address,
      smtpEnabled: false,
      smtp: address,
    },
    password: "visual-audit-loopback",
  });
  const { accountId } = await call<{ accountId: string }>(page, "mail.accounts.save", { setupId, folders: ["INBOX"] });
  await call(page, "mail.sync.refresh", { accountId, folder: "INBOX" });
  await enterModule(page, "邮件");
  await button(page, accountLabel).click();
  await button(page.getByRole("complementary", { name: "联系人对话" }), /sender@example\.test/).click();
  await button(page.getByRole("region", { name: "往来邮件" }), subject).click();
  await confirm(page.getByText(releaseText, { exact: true }));
}
const planDirectory = (page: Page) => page.getByTestId("plan-directory");
async function newAutomation(page: Page) {
  await enterModule(page, "自动化");
  await button(planDirectory(page), "新建计划").click();
  const editor = dialog(page, "新建计划");
  await confirm(editor);
  return editor;
}
const gateway = (page: Page) => page.getByTestId("mcp-module");
async function gatewayTable(page: Page) {
  await enterModule(page, "MCP 管理");
  await gateway(page).getByRole("tab", { name: "工具目录", exact: true }).click();
  const catalog = gateway(page).getByRole("table", { name: "MCP 能力目录" });
  await confirm(catalog);
  return catalog;
}

test.describe("已确认工作台修复", () => {
  capture("ux-showcase", async ({ page }) => ledgerPage(page, "overview", "总览"));
  capture("ux-showcase-table-bulk", async ({ page }) => {
    await ledgerPage(page, "records", "流水");
    await ledger(page).getByRole("checkbox", { name: "选择全部行" }).check();
    await confirm(button(ledger(page), /批量编辑 \d+ 笔/));
  });
  capture(
    "ux-vault-menu",
    async ({ page }) => {
      await openNotes(page);
      await page.getByTestId("vault-name").click();
      await confirm(page.getByTestId("vault-menu"));
    },
    notesSeed,
  );
  capture(
    "ux-knowledge-explorer",
    async ({ page }) => {
      await openNotes(page);
      await confirm(page.getByText("文件资源管理器", { exact: true }));
    },
    notesSeed,
  );
  capture("ux-knowledge-trash", trashDialog, notesSeed);
  capture("ux-knowledge-trash-refused", (audit) => trashDialog(audit, true), notesSeed);
  capture(
    "ux-knowledge-properties",
    async ({ page }) => {
      await openNotes(page);
      await openNote(page, noteTitle);
      await expect(await openNoteProperties(page)).toContainText("入门");
    },
    notesSeed,
  );
  capture(
    "ux-knowledge-source",
    async ({ page }) => {
      await openNotes(page);
      await openNote(page, noteTitle);
      await page.getByRole("tab", { name: "源码", exact: true }).click();
      await expect(page.getByTestId("markdown-editor")).toHaveAttribute("data-editor-mode", "source");
    },
    notesSeed,
  );
  capture(
    "ux-knowledge-managed",
    async ({ page }) => {
      const item = await seedMemory(page);
      await openNotes(page);
      await openMemory(page);
      await button(page.getByRole("region", { name: "记忆详情" }), /在编辑器中打开|打开笔记/).click();
      await confirm(await openNoteProperties(page));
      expect(item.path).toBeTruthy();
    },
    notesSeed,
  );
  for (const empty of [false, true]) {
    capture(
      empty ? "ux-knowledge-tags-empty" : "ux-knowledge-tags",
      async ({ page }) => {
        await openNotes(page);
        await page.getByTestId("notes-section-tags").click();
        await page.getByTestId("notes-tags-full-view").click();
        const list = page.getByTestId("notes-explorer-tree");
        if (empty) await expect(list.getByTestId("note-item")).toHaveCount(0);
        else
          await expect(
            list
              .locator(".notes-search-tree-line")
              .filter({ has: page.getByTestId("note-item").filter({ hasText: "欢迎使用 HUHU" }) }),
          ).toContainText("入门");
      },
      empty ? {} : notesSeed,
    );
  }
  capture("ux-tasks-list", async ({ page }) => taskList(page));
  capture("ux-tasks-empty", async ({ page }) => {
    await enterModule(page, "任务");
    await confirm(page.getByText("现在没有可做的任务。", { exact: true }));
  });
  capture("ux-tasks-status", async ({ page }) => taskStatus(page, false));
  capture("ux-tasks-complete", async ({ page }) => {
    await taskList(page);
    await tasks(page).getByTestId("task-row").filter({ hasText: taskTitle }).first().getByTestId("task-status").click();
    await confirm(button(page, "撤销"));
  });
  capture("ux-tasks-dialog", async ({ page }) => {
    await taskDialog(page);
  });
  capture("ux-tasks-agent", async ({ page }) => {
    const editor = await agentTaskDialog(page);
    await confirm(editor.getByTestId("task-available-at"));
  });
  capture("ux-tasks-calendar", async ({ page }) => {
    const editor = await taskDialog(page);
    await calendarTrigger(editor.getByTestId("task-due")).click();
    await confirm(dialog(page, "选择截止日期"));
  });
  capture("ux-ledger-empty", async ({ page }) => {
    await enterModule(page, "账本");
    await confirm(button(ledger(page), "创建第一个账本"));
  });
  capture("ux-ledger-new", async ({ page }) => {
    await ledgerNew(page);
  });
  for (const [id, nav, title] of [
    ["overview", "overview", "总览"],
    ["records", "records", "流水"],
    ["accounts", "accounts", "账户"],
    ["budgets", "budgets", "预算"],
    ["recurring", "recurring", "固定收支与贷款"],
    ["calendar", "calendar", "日历"],
    ["reports", "reports", "报表"],
    ["settings", "books", "账本设置"],
    ["import", "backups", "导入与恢复"],
  ])
    capture(`ux-ledger-${id}`, async ({ page }) => ledgerPage(page, nav!, title!));
  capture("ux-ledger-loans", async ({ page }) => {
    await ledgerPage(page, "recurring", "固定收支与贷款");
    await tab(ledger(page), "贷款").click();
    await confirm(ledger(page).getByRole("table", { name: "贷款", exact: true }));
  });
  capture("ux-ledger-record", async ({ page }) => {
    await ledgerRecord(page);
  });
  capture("ux-ledger-transfer", async ({ page }) => {
    const record = await ledgerRecord(page);
    await record.getByLabel("交易类型", { exact: true }).selectOption("transfer");
    await confirm(record.getByLabel(/转入账户|目标账户/));
  });
  capture("ux-ledger-range", async ({ page }) => {
    await ledgerPage(page, "reports", "报表");
    await calendarTrigger(ledger(page).getByRole("group", { name: "报表期间", exact: true })).click();
    await confirm(dialog(page, "选择报表期间"));
  });
  capture("ux-ledger-report-empty", async ({ page }) => {
    await ledgerPage(page, "accounts", "账户");
    await button(ledger(page), "新增账户").click();
    const account = dialog(page, "新增资金账户");
    await account.getByLabel("账户名称").fill("美元备用金");
    await account.getByLabel("账户币种").selectOption("USD");
    await button(account, "保存账户").click();
    await expect(account).toBeHidden();
    await page.getByTestId("ledger-nav-reports").click();
    await ledger(page).getByRole("combobox", { name: "报表币种", exact: true }).selectOption("USD");
    await confirm(
      ledger(page)
        .getByText(/所选期间没有流水/)
        .first(),
    );
  });
  capture("ux-mail-reading", mailAccount);
  capture("ux-mail-empty", async ({ page }) => {
    await enterModule(page, "邮件");
    await confirm(page.getByTestId("mail-no-accounts"));
  });
  capture("ux-mail-add", async ({ page }) => {
    await enterModule(page, "邮件");
    await button(page, "添加第一个邮箱").click();
    await confirm(dialog(page, "添加邮箱"));
  });
  for (const state of ["compose", "discard", "search", "outbox"] as const) {
    capture(`ux-mail-${state}`, async (audit) => {
      const { page } = audit;
      await mailAccount(audit);
      if (state === "search") {
        await button(page, /搜索全部邮件|搜索邮件/)
          .first()
          .click();
        await confirm(dialog(page, /邮件搜索|搜索.*邮件/));
        return;
      }
      if (state === "outbox") {
        await button(page, "发件箱").click();
        await confirm(page.getByRole("heading", { name: "发件箱" }).first());
        return;
      }
      await button(page, /^(写邮件|写信)$/)
        .first()
        .click();
      const editor = page.getByRole("form", { name: /写邮件|写信/ });
      await confirm(editor);
      if (state === "discard") {
        await editor.getByRole("textbox", { name: "正文", exact: true }).fill("待确认草稿");
        await button(editor, "关闭写信").click();
        await confirm(dialog(page, /丢弃草稿/));
      }
    });
  }
  for (const state of ["menu", "overflow", "multi"] as const) {
    capture(
      `ux-tabs-${state}`,
      async ({ page }) => {
        for (const name of [
          "知识库",
          "任务",
          "账本",
          "邮件",
          "自动化",
          "远程连接",
          "HomeCLI",
          "能力网关",
          "插件中心",
          "设置",
          "版本历史",
          "健康中心",
          "保险箱",
        ]) {
          await enterModule(page, name);
        }
        const strip = page.getByTestId("workbench-tabs");
        if (state === "overflow") {
          await button(strip, /另有 \d+ 个标签被收起/).click();
          await confirm(dialog(page, "被收起的标签"));
        } else if (state === "multi") {
          await button(strip, "标签排列").click();
          await page.getByRole("menuitemradio", { name: /多行/ }).click();
          await expect(strip).toHaveAttribute("data-layout", "multi");
        } else {
          await strip.getByRole("tab", { selected: true }).press("Shift+F10");
          await confirm(page.getByRole("menu", { name: "标签页操作" }));
        }
      },
      {
        async env(_temp, defer) {
          const core = await startHcMachineCore();
          defer(core.close);
          return coreSetup(core);
        },
      },
    );
  }
  capture("ux-automation-list", async ({ page }) => {
    const editor = await newAutomation(page);
    await editor.getByLabel("动作", { exact: true }).selectOption(DOMAIN_AUTOMATION_ACTIONS.reminder);
    await editor.getByLabel("提醒文本").fill(releaseText);
    await editor.getByLabel("触发方式").selectOption({ label: "日历" });
    await editor.getByLabel("周期", { exact: true }).selectOption({ label: "每天" });
    await fillDate(editor.getByRole("group", { name: "起始日期", exact: true }), "2099-04-13");
    await fillTime(editor.getByRole("group", { name: "本地时间", exact: true }), "09:30");
    await editor.getByLabel("保存后").selectOption("enabled");
    await button(editor, "预览计划").click();
    await button(editor, "保存计划").click();
    await expect(editor).toBeHidden();
    const pane = page.getByTestId("plan-pane");
    await expect(pane.getByRole("heading", { name: "通用提醒", exact: true })).toBeVisible();
    await button(pane, "查看触发记录").click();
    await button(page, "返回计划详情").click();
    await button(pane, "关闭详情").click();
    await confirm(button(planDirectory(page), "打开计划 通用提醒 · vault"));
  });
  capture("ux-automation-new", async ({ page }) => {
    await newAutomation(page);
  });
  capture("ux-automation-cron", async ({ page }) => {
    const editor = await newAutomation(page);
    await editor.getByLabel("动作", { exact: true }).selectOption(DOMAIN_AUTOMATION_ACTIONS.reminder);
    await editor.getByLabel("触发方式").selectOption({ label: "高级 Cron" });
    await confirm(editor.getByLabel("Cron 表达式"));
  });
  capture("ux-automation-template", async ({ page }) => {
    const editor = await newAutomation(page);
    await editor.getByText("从模板填入", { exact: true }).click();
    await button(editor, "一次性任务提醒").click();
    await expect(editor.getByLabel("动作", { exact: true })).toHaveValue(TASK_AUTOMATION_ACTIONS.reminder);
    const rule = editor.getByRole("combobox", { name: "重复规则", exact: true });
    await expect(rule).toHaveValue("once");
    await expect(rule.locator("option:checked")).toHaveText("一次性");
    await confirm(editor.getByRole("group", { name: "提醒时间", exact: true }));
  });
  for (const install of [false, true]) {
    capture(install ? "ux-extensions-install" : "ux-extensions-discover", async ({ page }) => {
      await enterModule(page, "插件中心");
      await button(page.getByTestId("plugin-center"), "发现插件").click();
      const card = page.locator('[data-testid="plugin-example"][data-plugin="quick-clip"]');
      await confirm(card);
      if (install) {
        await card.getByTestId("plugin-example-install").click();
        await confirm(page.getByTestId("plugin-permission-dialog"));
      }
    });
  }
  capture("ux-gateway-catalog", async ({ page }) => {
    await gatewayTable(page);
  });
  for (const preview of [false, true]) {
    capture(preview ? "ux-gateway-policy" : "ux-gateway-bulk", async ({ page }) => {
      const catalog = await gatewayTable(page);
      await gateway(page).getByLabel("筛选能力", { exact: true }).fill("tasks.create");
      const row = catalog.locator('[data-cap="tasks.create"]');
      const toggle = row.getByRole("switch");
      await expect(toggle).not.toBeChecked();
      await toggle.click();
      await expect(toggle).toBeChecked();
      await expect(toggle).toBeEnabled();
      await row.getByRole("checkbox").check();
      await confirm(button(gateway(page), "关闭所选"));
      if (preview) {
        await button(gateway(page), "关闭所选").click();
        await expect(dialog(page, "关闭所选")).toContainText("tasks.create");
      }
    });
  }
});

const home = (page: Page) => page.getByTestId("homecli-module");
const spaces = (page: Page) => home(page).getByRole("region", { name: "机器与 Space", exact: true });
const homeCli = (page: Page) => enterModule(page, "HomeCLI");
async function launchShell(page: Page) {
  const editor = dialog(page, "新建会话");
  await editor.getByRole("radio", { name: "Shell", exact: true }).check();
  await button(editor, "启动会话").click();
}
const homeTitle = "Herdr-core workbench wave report02";
const homeDirectory = "/home/wta/projects/huhu";
const homeAddress = "ubuntu26/t23z";

function coreSetup(core: { endpoint: string; close(): Promise<void> }): Record<string, string> {
  return {
    HUHU_HOMECLI_CORE_ENDPOINT: core.endpoint,
    HUHU_HOMECLI_CORE_SESSION: "visual-audit",
    HUHU_HOMECLI_ISOLATED_CORE: "1",
  };
}

function homeCapture<T extends Awaited<ReturnType<typeof startHcMachineCore>>>(
  id: string,
  start: () => Promise<T>,
  drive: (audit: Audit, core: T) => Promise<void>,
) {
  let core: T;
  capture(id, (audit) => drive(audit, core), {
    async env(_temp, defer) {
      core = await start();
      defer(core.close);
      return coreSetup(core);
    },
  });
}

async function addMachine(page: Page, name: string) {
  await call(page, "homecli.machines.add", {
    id: `hc-terminal-${randomUUID()}`,
    target: { kind: "via", name, command: "/fixture" },
    interactive: false,
  });
}

async function seedTarget(
  page: Page,
  core: Awaited<ReturnType<typeof startHcMachineCore>>,
  name: string,
  agent = false,
) {
  await addMachine(page, name);
  const space = await call<{ id: string; revision: number }>(page, "homecli.workspaces.save", {
    machineId: `host-${name}`,
    name: `项目 ${name}`,
    directory: "/srv/app",
  });
  const scope = { spaceId: space.id, spaceRevision: space.revision };
  const layout = await call<WorkspaceView>(page, "homecli.layout.get", scope);
  await call(page, "homecli.workspaces.launch", {
    ...scope,
    baseVersion: layout.version,
    target: { kind: "tab" },
    provider: "shell",
    id: `hc-terminal-${randomUUID()}`,
  });
  if (agent) {
    const parent = core.terminals.get(`${name}/t3`)!;
    const time = Date.now();
    Object.assign(parent, { title: "同名 Agent", status: { state: "blocked", app: "codex" }, status_ms: time });
    core.terminals.set(`${name}/t9`, {
      ...parent,
      address: `${name}/t9`,
      title: "原 Agent 的子项",
      parent: parent.address,
      pid: 4890,
      labels: {},
      status: { state: "working", app: "pi" },
    });
  }
}

function seedLive(core: Awaited<ReturnType<typeof startHcMachineCore>>) {
  const now = Date.now();
  core.terminals.set(homeAddress, {
    address: homeAddress,
    pid: 7342,
    created_ms: now,
    state: "live",
    labels: {},
    finished_ms: null,
    exit_code: null,
    cwd: homeDirectory,
    title: homeTitle,
    status: { state: "working", app: "pi" },
    status_ms: now,
  });
}

async function runtimeGate(page: Page, phase: "failed" | "download") {
  await page.route("**/api/v1/call", async (route) => {
    const capability = route.request().postDataJSON()?.capability;
    if (capability !== "homecli.runtime.prepare" && capability !== "homecli.runtime.status") return route.continue();
    await route.fulfill({
      json: {
        ok: true,
        data: {
          host: "Linux",
          phase,
          ownership: "owned",
          executable: null,
          daemon: null,
          ...(phase === "failed" && { reason: "尚未安装终端服务" }),
        },
      },
    });
  });
  await homeCli(page);
  const preparation = home(page).getByRole("region", { name: "终端服务准备" });
  if (phase === "download") await confirm(preparation.getByRole("progressbar", { name: "终端服务准备进度" }));
  else {
    await expect(preparation.getByRole("alert")).toHaveText("终端服务暂不可用（检测连接）。请重新检测或检查安装。");
    await confirm(button(preparation, "安装终端服务"));
  }
}

test.describe("#19 homecli", () => {
  for (const state of [
    "sidebar",
    "sidebar-collapsed",
    "empty",
    "workbench",
    "commands",
    "goto",
    "theme",
    "narrow",
  ] as const) {
    homeCapture(`h19-${state}`, startHcMachineCore, async ({ page }) => {
      if (state === "workbench") await addMachine(page, "ubuntu26");
      if (state === "sidebar") await addMachine(page, "ubuntu26");
      await homeCli(page);
      await confirm(home(page));
      if (state === "sidebar") {
        await confirm(button(spaces(page), "ubuntu26"));
      } else if (state === "sidebar-collapsed") {
        await button(home(page), "收起侧栏").click();
        await expect(button(home(page), "显示侧栏")).toHaveAttribute("aria-expanded", "false");
      } else if (state === "narrow") {
        await limitModuleWidth(page, ".homecli-workbench-root");
        await expect.poll(async () => (await home(page).boundingBox())?.width).toBe(800);
      } else if (state === "empty") {
        await confirm(home(page).getByText("Space 已保存。可以在这个目录启动 Agent CLI 或 Shell。", { exact: true }));
        await expect(button(home(page), "启动会话")).toBeEnabled();
      } else if (state === "commands" || state === "goto") {
        await page.keyboard.press(state === "commands" ? "Control+Shift+p" : "Control+k");
        await confirm(dialog(page, state === "commands" ? "工作台命令" : "转到工作区或 Agent"));
      } else {
        await confirm(spaces(page));
      }
    });
  }
  homeCapture("h19-gate", startHcMachineCore, async ({ page }) => runtimeGate(page, "failed"));
  homeCapture("h19-gate-installing", startHcMachineCore, async ({ page }) => runtimeGate(page, "download"));
  for (const state of [
    "gate-offline",
    "machine-add",
    "machine-recovery",
    "machine-settings",
    "runtime",
    "new-space",
  ] as const) {
    homeCapture(`h19-${state}`, startHcMachineCore, async ({ page }, core) => {
      if (state === "gate-offline" || state === "machine-recovery" || state === "machine-settings") {
        for (const [name, status] of [
          ["lab-nas", "needs_login"],
          ["build-01", "needs_update"],
          ["edge-pi", "offline"],
        ] as const) {
          await addMachine(page, name);
          core.machines.get(name)!.state = status;
        }
      }
      await homeCli(page);
      if (state === "new-space") {
        await button(spaces(page), /新建 Space/)
          .first()
          .click();
        await confirm(dialog(page, "新建 Space"));
      } else if (state === "runtime") {
        await confirm(home(page));
        await page.keyboard.press("Control+Shift+p");
        await button(dialog(page, "工作台命令"), "智能体与运行时设置").click();
        await confirm(page.getByTestId("homecli-core-row"));
      } else if (state === "gate-offline") {
        await confirm(button(spaces(page), "edge-pi"));
      } else {
        await button(home(page), "机器管理").click();
        const machines = dialog(page, "机器管理");
        await confirm(machines);
        if (state === "machine-add") {
          await button(machines, "添加机器").click();
          await confirm(machines.getByLabel("连接方式"));
        } else {
          await expect(
            machines
              .getByTestId("homecli-machine-entry")
              .filter({ hasText: "edge-pi" })
              .locator(".homecli-machine-summary button"),
          ).toContainText("未连接");
        }
      }
    });
  }
  for (const state of [
    "launch-menu",
    "split",
    "pane-menu",
    "agents",
    "agent-terminal",
    "history",
    "files",
    "changes",
    "changes-confirm",
    "worktree",
    "close",
    "same-path",
  ] as const) {
    homeCapture(`h19-${state}`, startHcTargetWorkspaces, async ({ page }, core) => {
      await seedTarget(page, core, "box", true);
      if (state === "same-path") await seedTarget(page, core, "lab", true);
      if (state === "changes" || state === "changes-confirm")
        core.write("host-box", "app/readme.txt", "核对工作台变更\n");
      await homeCli(page);
      await home(page)
        .getByTestId("homecli-space-item")
        .filter({ hasText: state === "same-path" ? "项目 lab" : "项目 box" })
        .click();
      if (state === "agents") {
        await button(home(page), "全部会话").click();
        await confirm(home(page).getByRole("region", { name: "全部会话", exact: true }));
      } else if (state === "history") {
        await openWorkspaceTool(page, "历史");
        await confirm(page.getByRole("complementary", { name: "会话历史" }));
      } else if (state === "agent-terminal") {
        await button(spaces(page).getByRole("region", { name: "box", exact: true }), /原 Agent 的子项/).click();
        const preview = dialog(page, "预览终端").getByRole("region", { name: "当前终端", exact: true });
        await expect(preview).toContainText("box/t9");
        await confirm(preview.getByText("外部 · 只读观察", { exact: true }));
        await expect(preview.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
      } else if (state === "worktree") {
        const item = home(page).getByTestId("homecli-space-item").filter({ hasText: "项目 box" });
        await item.click({ button: "right" });
        await page
          .getByRole("menu", { name: "项目 box 的 Space 操作" })
          .getByRole("menuitem", { name: "新建 Git 工作树…" })
          .click();
        await confirm(page.getByRole("complementary", { name: "工作区文件" }));
        await confirm(page.getByLabel(/新分支|分支名称/));
      } else if (state === "files" || state === "changes" || state === "changes-confirm") {
        await openWorkspaceTool(page, state === "files" ? "文件" : "变更");
        const panel = page.getByRole("complementary", { name: state === "files" ? "工作区文件" : "工作区变更" });
        await confirm(panel);
        if (state === "changes-confirm") {
          await button(panel, "提交…").click();
          await dialog(page, "确认提交文件").getByLabel("提交说明").fill("核对变更");
          await expect(dialog(page, "确认提交文件")).toContainText("readme.txt");
        }
      } else if (state === "same-path") {
        await confirm(home(page).getByRole("region", { name: "项目 lab", exact: true }));
        await confirm(spaces(page).locator('[title="同名 Agent · lab/t3"]'));
      } else if (state === "launch-menu") {
        await button(home(page), "新建会话").click();
        await confirm(dialog(page, "新建会话").getByRole("group", { name: "程序" }));
      } else if (state === "close") {
        await home(page)
          .getByTestId("homecli-workspace-tabstrip")
          .getByRole("tab", { selected: true })
          .press("Shift+F10");
        await confirm(menuItem(page, "全部关闭"));
      } else if (state === "split") {
        await home(page).getByTestId("workspace-split-right").filter({ visible: true }).first().click();
        await launchShell(page);
        await expect(home(page).getByTestId("terminal-view").filter({ visible: true })).toHaveCount(2);
      } else {
        await button(home(page), "分栏更多操作").filter({ visible: true }).first().click();
        await confirm(page.getByTestId("workspace-split-left"));
      }
    });
  }
  capture(
    "h19-local-terminal",
    async ({ page }) => {
      await homeCli(page);
      await button(home(page), "新建会话").click();
      await launchShell(page);
      await expect(home(page).getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    },
    {
      async env(temp) {
        const bin = process.env["HUHU_HOMECLI_HC_BIN"];
        if (!bin || !existsSync(bin)) throw new Error("需要将 HUHU_HOMECLI_HC_BIN 设为已安装的官方 HC 绝对路径");
        const runtime = path.join(temp, "runtime");
        mkdirSync(runtime, { mode: 0o700 });
        return { XDG_RUNTIME_DIR: runtime, HUHU_HOMECLI_HC_BIN: bin };
      },
    },
  );
});

const ssh = (page: Page) => page.getByTestId("ssh-module");
const sshHostName = "db-d-prod-04";
const sshPassword = "visual-audit-loopback";
const sshTrust = (page: Page) => page.getByTestId("hostkey-dialog");
const openSsh = (page: Page) => enterModule(page, "远程连接");

async function saveSshHost(
  page: Page,
  port: number,
  name = sshHostName,
  password = sshPassword,
  jumpHostIds: string[] = [],
  host = "127.0.0.1",
  user = "fixture",
) {
  return call<{ hostId: string }>(page, "ssh.hosts.configure", {
    name,
    host,
    user,
    port,
    authKind: "password",
    expectedRevision: null,
    jumpHostIds,
    connectTimeoutSec: 4,
    vaultPassphrase: "ssh-fixture-wrap",
    credentials: [{ purpose: "password", action: "replace", value: password }],
  });
}
async function selectSshHost(page: Page, name: string) {
  await button(await sshSidebar(page), new RegExp(`^${name}(?: |$)`))
    .first()
    .click();
}
async function startSsh(
  { page, defer }: Audit,
  options: Parameters<typeof startFakeSsh>[0] = {},
  password = sshPassword,
) {
  const server = await startFakeSsh({ password: sshPassword, ...options });
  defer(server.close);
  server.fs.files.set("/home/test/README.md", Buffer.from("# 测试远端目录\n"));
  server.fs.files.set("/home/test/nginx.conf", Buffer.from("worker_processes auto;\n"));
  server.fs.files.set("/home/test/.env.example", Buffer.from("FIXTURE=1\n"));
  await saveSshHost(page, server.port, sshHostName, password);
  await openSsh(page);
  await selectSshHost(page, sshHostName);
  return server;
}
const connectSsh = (page: Page) => button(ssh(page), /^(连接|重新连接)$/).click();
const trustSsh = (page: Page) => button(sshTrust(page), "信任并连接").click();
async function connectedSsh(audit: Audit) {
  const server = await startSsh(audit);
  await connectSsh(audit.page);
  await trustSsh(audit.page);
  await expect(ssh(audit.page).getByTestId("terminal-view").first()).toHaveAttribute("data-state", "open");
  return server;
}
async function sshFiles(audit: Audit, connected = false) {
  if (!connected) await connectedSsh(audit);
  const workspace = await sshSessionPanel(audit.page, "文件");
  const files = workspace.getByTestId("files-panel");
  await expect(files.getByTestId("files-path")).toHaveText("/home/test");
  return files;
}
async function topology(audit: Audit, mode: "normal" | "otp" | "offline" | "route" = "normal") {
  const { page, defer } = audit;
  const topo = await startWorkbenchTopology(
    mode === "otp" ? { C: { keyboardRounds: [[{ text: "动态口令", echo: false, answer: "123456" }]] } } : {},
  );
  defer(topo.close);
  const ids: string[] = [];
  for (const node of topo.nodes) {
    const jump = ids.at(-1);
    const { hostId } = await saveSshHost(
      page,
      node.port,
      node.name,
      node.password,
      jump ? [jump] : [],
      node.host,
      node.user,
    );
    ids.push(hostId);
  }
  if (mode === "offline") await topo.nodes[2]!.server.close();
  if (mode === "route") await saveSshHost(page, 2201, "第二目标", sshPassword, [ids[2]!]);
  await openSsh(page);
  await selectSshHost(page, "D");
  return topo;
}
async function editSshHost(page: Page) {
  await button(ssh(page), /^(编辑|编辑主机)$/)
    .first()
    .click();
  const form = page.getByTestId("ssh-host-dialog");
  await confirm(form);
  return form;
}
async function pickSshUpload(audit: Audit) {
  const { page, temp } = audit;
  const localFile = path.join(temp, "README.md");
  writeFileSync(localFile, "本次上传的合成 README\n");
  const files = await sshFiles(audit);
  const source = files.getByTestId("files-upload-from");
  if (!(await source.isVisible())) await button(files, "上传").click();
  await page.getByTestId("files-upload-from").fill(localFile);
  await page.getByTestId("files-upload-go").click();
}

test.describe("#20 SSH", () => {
  capture("s20-directory", async (audit) => {
    await startSsh(audit);
    await confirm((await sshSidebar(audit.page)).getByRole("button", { name: "设置", exact: true }));
  });
  for (const state of ["new", "edit", "draft-test", "storage"] as const) {
    capture(
      `s20-host-${state}`,
      async (audit) => {
        const { page } = audit;
        if (state === "storage") await openSsh(page);
        else await startSsh(audit);
        if (state === "edit" || state === "draft-test") {
          const form = await editSshHost(page);
          if (state === "draft-test") {
            await button(form, "测试").click();
            await confirm(form.getByText(/测试.*成功|草稿可连接|可达|核对主机密钥/).first());
          }
        } else {
          await button(await sshSidebar(page), /新增 SSH 主机|新建主机/).click();
          const form = page.getByTestId("ssh-host-dialog");
          await confirm(form);
          if (state === "storage") {
            await form.getByLabel("显示名称").fill("资料库加密保存");
            await form.getByLabel("主机名或 IP").fill("127.0.0.1");
            await form.getByLabel("用户名").fill("fixture");
            await form.getByLabel("密码", { exact: true }).fill(sshPassword);
            await confirm(form.getByLabel("独立加密口令"));
            await confirm(form.getByLabel("再次输入口令"));
          }
        }
      },
      state === "storage"
        ? { env: async (temp) => ({ DBUS_SESSION_BUS_ADDRESS: "unix:path=" + path.join(temp, "absent-session-bus") }) }
        : {},
    );
  }
  capture("s20-quick", async ({ page }) => {
    await openSsh(page);
    await button(await sshSidebar(page), "快速连接").click();
    await confirm(dialog(page, "快速连接"));
  });
  capture("s20-route", async (audit) => {
    await topology(audit, "route");
    const form = await editSshHost(audit.page);
    await confirm(form.getByText("C", { exact: true }).first());
  });
  capture("s20-route-impact", async (audit) => {
    await topology(audit, "route");
    const { page } = audit;
    await selectSshHost(page, "C");
    const form = await editSshHost(page);
    const hosts = await call<{ id: string; name: string }[]>(page, "ssh.hosts.list", {});
    const alternative = hosts.find((host) => host.name === "A");
    if (!alternative) throw new Error("没有可替换的跳板 A");
    await form.getByLabel("更换直接跳板", { exact: true }).selectOption(alternative.id);
    await form.getByTestId("ssh-host-save").click();
    await confirm(dialog(page, "确认修改共用跳板"));
  });
  for (const state of ["connect-progress", "trust", "otp", "connect-cancel", "hop-offline", "auth-failed"] as const) {
    capture(`s20-${state}`, async (audit) => {
      const { page } = audit;
      if (state === "auth-failed") await startSsh(audit, {}, "wrong-fixture-password");
      else if (state === "trust" || state === "connect-cancel") await startSsh(audit);
      else await topology(audit, state === "otp" ? "otp" : state === "hop-offline" ? "offline" : "normal");
      await connectSsh(page);
      if (state === "connect-progress") {
        await confirm(ssh(page).getByTestId("ssh-session-tab"));
        await confirm(
          ssh(page)
            .getByText(/第 1 跳|正在连接/)
            .first(),
        );
      } else if (state === "trust") {
        await confirm(sshTrust(page));
      } else if (state === "connect-cancel") {
        await confirm(sshTrust(page));
        await page.keyboard.press("Escape");
        await expect(sshTrust(page)).toBeHidden();
        await confirm(button(ssh(page), "重新连接"));
      } else if (state === "otp" || state === "hop-offline") {
        const count = state === "otp" ? 3 : 2;
        for (let hop = 1; hop <= count; hop++) {
          await expect(sshTrust(page)).toContainText(`第 ${hop} 跳`);
          await trustSsh(page);
        }
        if (state === "otp") await confirm(dialog(page, "SSH 交互认证").getByLabel("动态口令"));
        else
          await confirm(
            ssh(page)
              .getByRole("alert")
              .filter({ hasText: /第 3 跳.*C.*无法从第 2 跳到达第 3 跳/ })
              .first(),
          );
      } else {
        await trustSsh(page);
        await confirm(
          ssh(page)
            .getByText(/认证失败|密码被拒|恢复本机 SSH 身份/)
            .first(),
        );
      }
    });
  }
  capture("s20-changed-key", async (audit) => {
    const { page, defer } = audit;
    const first = await connectedSsh(audit);
    await button(ssh(page), "断开连接").click();
    await page
      .getByRole("dialog", { name: /断开 SSH 连接/ })
      .getByRole("button", { name: "断开并结束终端", exact: true })
      .click();
    await confirm(button(ssh(page), "重新连接"));
    await first.close();
    const next = await startFakeSsh({ port: first.port, hostKey: genHostKey(), password: sshPassword });
    defer(next.close);
    await connectSsh(page);
    await expect(sshTrust(page)).toHaveAccessibleName("主机密钥发生变化");
    await expect(sshTrust(page)).toContainText(next.fingerprint);
  });
  capture("s20-session", async (audit) => {
    await connectedSsh(audit);
  });
  for (const state of [
    "split",
    "split-menu",
    "files-drawer",
    "drawer-closed",
    "editor",
    "editor-conflict",
    "independent-files",
    "disconnected",
    "tunnels",
    "tunnel-conflict",
  ] as const) {
    capture(`s20-${state}`, async (audit) => {
      const { page, defer } = audit;
      const server = await connectedSsh(audit);
      if (state === "split" || state === "split-menu") {
        await button(ssh(page), "会话操作").click();
        const right = page.getByRole("menuitem", { name: "向右分栏", exact: true });
        await confirm(right);
        if (state === "split") {
          await right.click();
          await expect(ssh(page).getByTestId("terminal-view")).toHaveCount(2);
        }
        return;
      }
      if (state === "disconnected") {
        for (const connection of server.conns) connection.end();
        await confirm(button(ssh(page), "重新连接"));
        return;
      }
      if (state === "tunnels" || state === "tunnel-conflict") {
        const pane = await sshSessionPanel(page, "隧道");
        await button(pane, "新建规则").click();
        const editor = dialog(page, "新建转发规则");
        await confirm(editor);
        if (state === "tunnel-conflict") {
          const local = createServer();
          defer(
            () => new Promise<void>((resolve, reject) => local.close((error) => (error ? reject(error) : resolve()))),
          );
          await new Promise<void>((resolve, reject) => {
            local.once("error", reject);
            local.listen(0, "127.0.0.1", resolve);
          });
          const address = local.address();
          if (!address || typeof address === "string") throw new Error("无法创建回环端口占用夹具");
          await editor.getByLabel("规则名称").fill("占用的本地端口");
          await editor.getByLabel("自动分配监听端口").uncheck();
          await editor.getByLabel("固定监听端口").fill(String(address.port));
          await editor.getByLabel("目标端口").fill("80");
          await button(editor, "保存规则").click();
          await pane.getByRole("switch", { name: "占用的本地端口 启用转发", exact: true }).click();
          await confirm(pane.getByText(/端口.*占用|EADDRINUSE/).first());
        }
        return;
      }
      const files = await sshFiles(audit, true);
      if (state === "drawer-closed") {
        await button(ssh(page), /^(面板|收起面板)$/)
          .first()
          .click();
        await expect(files).toBeHidden();
      } else if (state === "independent-files") {
        await fileMore(files, "在新页签打开独立文件视图");
        await expect(ssh(page).getByTestId("ssh-independent-files")).toContainText("原连接在线");
      } else if (state === "editor" || state === "editor-conflict") {
        await fileRowAction(files, "README.md", "编辑");
        const editor = dialog(page, /编辑远端文本/);
        await confirm(editor);
        if (state === "editor-conflict") {
          await editor.getByRole("textbox", { name: "正文", exact: true }).fill("待保存草稿");
          server.fs.files.set("/home/test/README.md", Buffer.from("# 回环服务端同时修改的版本\n\n与本地草稿不同。\n"));
          server.fs.timestamps.set("/home/test/README.md", Math.floor(Date.now() / 1000) + 60);
          await button(editor, "保存远端文件").click();
          await confirm(editor.getByText(/远端文件已变化/));
        }
      }
    });
  }
  for (const state of ["upload-conflict", "transfers"] as const) {
    capture(`s20-${state}`, async (audit) => {
      const { page } = audit;
      await pickSshUpload(audit);
      await button(ssh(page).locator(".ssh-module-status"), "传输中心").click();
      const job = dialog(page, "传输中心").getByTestId("ssh-transfer-row").filter({ hasText: "README.md" });
      await expect(job).toHaveAttribute("data-state", "waiting");
      await button(job, "处理冲突").click();
      const conflict = dialog(page, "已存在同名文件");
      await confirm(conflict);
      if (state === "transfers") {
        await button(conflict, "保留原文件").click();
        await expect(job).toHaveAttribute("data-state", "cancelled");
      }
    });
  }
  for (const [id, title] of [
    ["grants", "授权"],
    ["known", "已知主机"],
    ["routes", "跳板路由"],
    ["keys", "密钥"],
    ["log", "会话日志"],
    ["snippets", "快捷命令"],
    ["import", "导入"],
  ] as const) {
    capture(`s20-settings-${id}`, async (audit) => {
      await startSsh(audit);
      if (id === "import") {
        const sidebar = await sshSidebar(audit.page);
        await sidebar.getByRole("button", { name: /^命令/ }).click();
        await dialog(audit.page, "SSH 命令").getByRole("button", { name: "导入主机", exact: true }).click();
        await confirm(audit.page.getByTestId("ssh-import-dialog"));
      } else {
        await sshSetting(audit.page, title);
      }
    });
  }
  capture("s20-theme", async (audit) => {
    await startSsh(audit);
  });
  capture("s20-narrow", async (audit) => {
    await startSsh(audit);
    const { page } = audit;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setDeviceMetricsOverride", { ...viewport, width: 819 });
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(819);
    const toggle = button(ssh(page), "主机目录");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await confirm(await sshSidebar(page));
  });
});

const memory = (page: Page) => notes(page).getByRole("tabpanel", { name: "记忆", exact: true }).first();
const memoryDetails = (page: Page) => page.getByRole("region", { name: "记忆详情", exact: true });
async function memoryView(page: Page, name?: string) {
  await tab(views(page), /^记忆/).click();
  await confirm(memory(page));
  if (name) {
    const subview = notes(page).getByRole("tablist", { name: "记忆功能" });
    if (["来源", "核心记忆", "技能草案", "智能体接入"].includes(name)) {
      await memory(page).getByRole("button", { name: "更多记忆功能", exact: true }).click();
      await page
        .getByRole("menu", { name: "更多记忆功能" })
        .getByRole("menuitem", { name: new RegExp(`^${name}`) })
        .click();
    } else {
      await tab(subview, new RegExp(`^${name}`)).click();
    }
    await confirm(notes(page).getByRole("tabpanel", { name, exact: true }).first());
  }
}
async function registerReleaseSource(page: Page) {
  await call(page, "knowledge.sources.configure", {
    registration: { kind: "vault", path: releasePath },
    expectedRevision: "r0",
    permissions: { model: true, wiki: true, recall: true, evidence: true },
  });
}
async function seedMemory(page: Page) {
  const result = await call<KnowledgeCapabilityOutput<"knowledge.search">>(page, "knowledge.search", {
    view: "raw",
    query: releaseText,
  });
  const source = result.hits[0];
  if (!source) throw new Error("知识库样例原句未被索引");
  const saved = await call<KnowledgeCapabilityOutput<"memory.remember">>(page, "memory.remember", {
    statement: memoryText,
    type: "experience",
    scope: {},
    core: true,
    sourceRefs: [source.ref],
  });
  return call<KnowledgeCapabilityOutput<"knowledge.read">>(page, "knowledge.read", { ref: saved.ref });
}
async function openMemory(page: Page) {
  await memoryView(page);
  await memory(page).getByRole("row").filter({ hasText: memoryText }).first().click();
  await expect(memoryDetails(page).getByRole("heading", { name: memoryText })).toBeVisible();
}
async function knowledgeModel({ page, defer }: Audit) {
  const provider = await wikiModel();
  defer(provider.close);
  await call(page, "knowledge.model.configure", {
    endpoint: provider.endpoint,
    model: "wiki-fixture",
    enabled: true,
    expectedRevision: null,
  });
}
const wiki = (page: Page) => notes(page).getByRole("tabpanel", { name: "Wiki", exact: true });
async function openWiki(audit: Audit, build: boolean) {
  const { page } = audit;
  await knowledgeModel(audit);
  await call(page, "knowledge.sources.configure", {
    registration: { kind: "vault", path: "铜湾.md" },
    expectedRevision: "r0",
    permissions: { model: true, wiki: true, recall: true, evidence: true },
  });
  await openNotes(page);
  await tab(views(page), /^Wiki/).click();
  if (build) {
    await button(wiki(page), "立即更新").click();
    await waitForWikiBuild(page, 1);
    const publish = wiki(page).getByRole("list", { name: "构建阶段" }).getByRole("listitem").last();
    await expect(publish).toContainText("Validate / Publish");
    await expect(publish).toContainText("完成");
    await expect(button(wiki(page), "立即更新")).toBeEnabled();
  }
  await confirm(wiki(page));
}

test.describe("#18 知识库", () => {
  capture(
    "k18-all",
    async ({ page }) => {
      await openNotes(page);
      await expect(views(page).getByRole("tab")).toHaveCount(2);
      await confirm(treeFolder(page, "Docs").first());
    },
    notesSeed,
  );
  for (const state of ["note-inspector", "remember"] as const) {
    capture(
      `k18-${state}`,
      async ({ page }) => {
        if (state === "note-inspector") await registerReleaseSource(page);
        await openNotes(page);
        await openNote(page, releasePath);
        if (state === "note-inspector") {
          await button(page, "文档详情").click();
          await tab(page.getByTestId("note-inspector"), "来源").click();
          await confirm(page.getByRole("region", { name: "来源详情" }));
        } else {
          const line = page
            .getByTestId("markdown-editor")
            .locator(".ProseMirror")
            .getByText(releaseText, { exact: true });
          await line.click();
          await page.keyboard.press("Home");
          await page.keyboard.press("Shift+End");
          await button(page, "记住所选").click();
          await expect(dialog(page, "记住").getByLabel("记忆内容")).toHaveValue(releaseText);
        }
      },
      notesSeed,
    );
  }
  for (const state of [
    "memory-list",
    "memory-detail",
    "evidence",
    "timeline",
    "correct",
    "forget",
    "restored-tombstone",
  ] as const) {
    capture(
      `k18-${state}`,
      async ({ app, page, vault, temp }) => {
        const item = await seedMemory(page);
        await openNotes(page);
        if (state === "memory-list") {
          await memoryView(page);
          await confirm(memory(page).getByRole("row").filter({ hasText: memoryText }).first());
          return;
        }
        await openMemory(page);
        if (state === "evidence" || state === "timeline") {
          const name = state === "evidence" ? "证据" : "时间线";
          await tab(memoryDetails(page), new RegExp(`^${name}`)).click();
          await confirm(memoryDetails(page).getByRole("tabpanel", { name, exact: true }));
        } else if (state === "correct" || state === "forget") {
          await button(memoryDetails(page), state === "correct" ? "更正…" : "遗忘…").click();
          await confirm(dialog(page, state === "correct" ? "更正记忆" : "遗忘记忆"));
        } else if (state === "restored-tombstone") {
          if (!item.path) throw new Error("样例记忆没有受管路径");
          await button(notes(page), "返回文档").click();
          await treeSettled(page);
          const file = path.join(vault, item.path);
          const indexedPaths = async () => {
            const snapshot = await call<{ entries: { path: string }[] }>(page, "vault.indexSnapshot");
            return snapshot.entries.map((entry) => entry.path);
          };
          // The explorer hides internal directories. An authorized module read is independent of watcher timing.
          await expect(treeItem(page, item.path)).toHaveCount(0);
          expect((await call<{ text: string }>(page, "notes.read", { path: item.path })).text).toContain(memoryText);
          const original = readFileSync(file);
          expect(original.toString("utf8")).toContain(memoryText);
          const trash =
            process.platform === "linux" ? path.join(temp, "xdg-data", "Trash", "files") : path.join(temp, "trash");
          if (process.platform !== "linux") await stubSystemTrash(app, trash);
          const saved = path.join(trash, path.basename(item.path));
          expect(await call(page, "notes.delete", { path: item.path })).toMatchObject({
            status: "removed",
            path: item.path,
            disposition: "trash",
          });
          expect(existsSync(file)).toBe(false);
          expect(readFileSync(saved)).toEqual(original);
          const receipt = await call<KnowledgeCapabilityOutput<"memory.forget">>(page, "memory.forget", {
            mode: "apply",
            ref: item.ref,
            expectedRevision: item.revision,
          });
          expect(receipt).toMatchObject({ mode: "apply", deletionEpoch: 1 });
          renameSync(saved, file);
          expect(readFileSync(file)).toEqual(original);
          const denied = async () => {
            await expect(call(page, "notes.read", { path: item.path })).rejects.toThrow("NOT_FOUND");
            await expect(call(page, "knowledge.read", { ref: item.ref })).rejects.toThrow("NOT_FOUND");
          };
          await denied();
          if (receipt.mode !== "apply") throw new Error("缺少清理回执");
          await expect
            .poll(
              async () =>
                (
                  await call<KnowledgeCapabilityOutput<"memory.cleanup.read">>(page, "memory.cleanup.read", {
                    cleanupId: receipt.cleanupId,
                  })
                ).cleanup,
              { timeout: 15_000 },
            )
            .toContainEqual(expect.objectContaining({ kind: "index", state: "cleared" }));
          expect(await call(page, "vault.reindex")).toMatchObject({ completed: true });
          expect(await indexedPaths()).not.toContain(item.path);
          await denied();
          await treeSettled(page);
          await expect(treeItem(page, path.basename(item.path))).toHaveCount(0);
          await memoryView(page);
          await memory(page).getByRole("switch", { name: "显示已遗忘" }).click();
          await confirm(memory(page).getByText("已阻止继续读取", { exact: true }).first());
        }
      },
      notesSeed,
    );
  }
  for (const [id, label] of [
    ["review", "审核队列"],
    ["sources", "来源"],
    ["search", "检索"],
    ["core", "核心记忆"],
    ["skills", "技能草案"],
    ["agent", "智能体接入"],
  ] as const) {
    capture(
      `k18-${id}`,
      async ({ page }) => {
        if (id === "skills") await registerReleaseSource(page);
        if (id === "review")
          await call(page, "memory.propose", { statement: "独立待审核条目", type: "fact", scope: {} });
        else await seedMemory(page);
        await openNotes(page);
        if (id === "skills") {
          await openMemory(page);
          await button(memoryDetails(page), "新建技能草案…").click();
          const form = dialog(page, "从经验新建技能草案");
          await form.getByLabel("技能名称").fill("发布复核");
          await form.getByLabel("技能 Markdown").fill("# 发布复核\n\n执行前复核配置。");
          await button(form, "提交草案").click();
          await expect(form).toBeHidden();
          await confirm(
            memory(page)
              .getByRole("region", { name: "技能审核详情" })
              .getByRole("heading", { name: "发布复核", exact: true }),
          );
          return;
        }
        await memoryView(page, label);
        const subview = notes(page).getByRole("tabpanel", { name: label, exact: true });
        if (id === "search") {
          await subview.getByLabel("知识查询").fill("桌面");
          await button(subview, "检索").click();
          await confirm(subview.getByText(memoryText).first());
        } else if (id === "review") {
          await subview.getByRole("row").filter({ hasText: "独立待审核条目" }).dblclick();
          await confirm(page.getByRole("region", { name: "候选详情" }));
        } else if (id === "core") {
          const pinned = subview.getByRole("list", { name: "常驻条目", exact: true });
          await confirm(button(pinned, "经验 · 桌面发布前复核…"));
          await expect(pinned).toContainText("参考既有经验 · 1 条独立证据");
          await expect(pinned).not.toContainText(memoryText);
          await expect(button(pinned, "移出核心")).toBeEnabled();
        }
      },
      notesSeed,
    );
  }
  capture(
    "k18-restricted",
    async ({ page, defer, useSurface }) => {
      const scope = { scopeId: "scope-visuala" };
      const readOnlyScope = { scopeId: "scope-visualb" };
      await call(page, "memory.remember", { statement: "桌面发布检查 · 项目 A", type: "fact", scope });
      await call(page, "memory.remember", { statement: "桌面发布检查 · 项目 B", type: "fact", scope: readOnlyScope });
      const access = await createWebAccess(page, await startLocalHost(page), "知识检索审计");
      const browser = await chromium.launch();
      defer(() => browser.close());
      const guest = await browser.newPage();
      await connectWebWorkbench(guest, access.link);
      await useSurface(guest);
      await confirm(guest.getByTestId("home-dashboard"));
      const bootstrap = await guest.request.get(new URL("/api/v1/bootstrap", access.origin).href);
      expect(bootstrap.ok()).toBe(true);
      const otherKey = await call<{ id: string }>(page, "access.keys.create", { purpose: "web", name: "项目 B 检索" });
      await bootstrap.dispose();
      const policy = await call<KnowledgeCapabilityOutput<"knowledge.policy.read">>(page, "knowledge.policy.read", {});
      await call(page, "knowledge.policy.update", {
        expectedRevision: policy.revision,
        grants: [
          { subject: access.id, scope, purposes: ["recall"] },
          { subject: otherKey.id, scope: readOnlyScope, purposes: ["recall"] },
        ],
      });
      const resources = { "knowledge.scopes": [scope.scopeId, readOnlyScope.scopeId] };
      const preview = await call<{ revision: number; catalogRevision: string }>(page, "gateway.policy.preview", {
        resources,
      });
      await call(page, "gateway.policy.update", {
        resources,
        expectedRevision: preview.revision,
        catalogRevision: preview.catalogRevision,
      });
      await guest.reload();
      await expect(guest.locator("html")).toHaveAttribute("data-theme", "claude");
      await expect(guest.locator("html")).toHaveAttribute("data-mode", "light");
      await openNotes(guest);
      await memoryView(guest, "检索");
      const search = notes(guest).getByRole("tabpanel", { name: "检索", exact: true });
      await search.getByLabel("知识查询").fill("桌面发布检查");
      await button(search, "检索").click();
      await confirm(search.getByText("桌面发布检查 · 项目 A").first());
      await expect(search.getByText("桌面发布检查 · 项目 B")).toHaveCount(0);
    },
    notesSeed,
  );
  const wikiSeed: Setup = {
    seed(vault) {
      notesSeed.seed?.(vault);
      writeFileSync(path.join(vault, "铜湾.md"), "---\ncategory: acceptance\n---\n铜湾目前开放。\n");
    },
  };
  for (const state of ["home", "page", "preview", "build", "empty"] as const) {
    capture(
      `k18-wiki-${state}`,
      async (audit) => {
        const { page } = audit;
        await openWiki(audit, state !== "empty");
        if (state === "empty") {
          await confirm(
            wiki(page)
              .getByText(/尚未发布 Wiki|等待首次构建/)
              .first(),
          );
          return;
        }
        const directory = wiki(page).getByRole("navigation", { name: "Wiki 目录" });
        if (state === "preview") {
          await button(wiki(page), /更新预览/).click();
          await confirm(dialog(page, "Wiki 更新预览"));
        } else if (state === "build") {
          await confirm(wiki(page).getByRole("heading", { name: "构建状态" }));
          await confirm(wiki(page).getByRole("list", { name: "构建阶段" }));
        } else {
          await button(directory, state === "home" ? "总览" : "铜湾").click();
          await confirm(
            state === "home"
              ? wiki(page).getByRole("heading", { name: "Wiki 首页" })
              : wiki(page).getByRole("article", { name: "铜湾" }),
          );
        }
      },
      wikiSeed,
    );
  }
  capture(
    "k18-automation",
    async (audit) => {
      const { page } = audit;
      await knowledgeModel(audit);
      await openNotes(page);
      await memoryView(page);
      await button(page, /整理：计划/).click();
      const inspector = page.getByTestId("rule-detail");
      await confirm(inspector.getByRole("heading", { name: "知识整理", exact: true }));
      await confirm(button(inspector, "打开来源知识库"));
    },
    notesSeed,
  );
  capture(
    "k18-enable",
    async ({ page, vault }) => {
      await openNotes(page);
      await memoryView(page, "来源");
      const purposes = notes(page).getByRole("region", { name: "资料范围与用途" });
      await button(purposes, "添加目录用途…").click();
      const editor = dialog(page, "添加目录用途");
      await editor.getByLabel("资料库内目录路径").fill("Memories");
      await confirm(button(editor, "保存范围用途"));
      for (const directory of ["Wiki", "Memories"]) {
        expect(readFileSync(path.join(vault, directory, "现有文件.md"), "utf8")).toBe("# 普通未受管文件\n");
      }
    },
    {
      seed(vault) {
        notesSeed.seed?.(vault);
        for (const name of ["Wiki", "Memories"]) {
          mkdirSync(path.join(vault, name));
          writeFileSync(path.join(vault, name, "现有文件.md"), "# 普通未受管文件\n");
        }
      },
    },
  );
  capture("k18-empty", async ({ page }) => {
    await openNotes(page);
    await memoryView(page);
    await confirm(
      memory(page)
        .getByText(/没有匹配的记忆|没有记忆/)
        .first(),
    );
  });
  capture(
    "k18-readonly",
    async ({ page, vault }) => {
      await registerReleaseSource(page);
      expect(
        await page.evaluate(
          (location) => window.huhuHost.vault.open(location, { kind: "open", readOnly: true }),
          vault,
        ),
      ).toMatchObject({ ok: true });
      await page.reload();
      await engineReady(page);
      expect(await call(page, "vault.info", {})).toMatchObject({ readOnly: true });
      await openNotes(page);
      await openNote(page, releasePath);
      await button(page, "文档详情").click();
      await tab(page.getByTestId("note-inspector"), "来源").click();
      await expect(button(page, "记住…")).toHaveCount(0);
      await confirm(notes(page).getByRole("region", { name: "来源详情" }));
    },
    notesSeed,
  );
  capture(
    "k18-theme",
    async ({ page }) => {
      await openNotes(page);
      await confirm(treeFolder(page, "Docs").first());
    },
    notesSeed,
  );
});

async function timeSettings(page: Page) {
  await enterModule(page, "设置");
  const panel = page.getByTestId("settings-datetime");
  await page.getByTestId("settings-nav-date-time").click();
  await confirm(panel);
  return panel;
}
async function changeZone(page: Page, zone: string) {
  const settings = await timeSettings(page);
  const field = settings.getByTestId("settings-zone");
  const saved = page.waitForResponse(
    (response) => {
      const request = response.request();
      if (!response.url().endsWith("/api/v1/call") || request.method() !== "POST") return false;
      const requestBody = request.postDataJSON();
      return requestBody?.capability === "settings.update" && requestBody.input?.patch?.dateTime?.zone === zone;
    },
    { timeout: 6_000 },
  );
  const isSelect = await field.evaluate((element) => element.tagName === "SELECT");
  if (isSelect) await field.selectOption(zone);
  else {
    await field.fill(zone);
    await field.press("Tab");
  }
  expect((await saved).ok()).toBe(true);
  await expect(field).toHaveValue(zone);
}

test.describe("v001 修复", () => {
  capture("v001-chrome-selects", async ({ page }) => {
    const panel = await timeSettings(page);
    await confirm(panel.getByTestId("settings-zone"));
    await expect(panel.getByTestId("settings-zone").getByRole("option", { name: "UTC", exact: true })).toHaveCount(1);
  });
  capture("v001-chrome-task-modal", async ({ page }) => {
    await taskDialog(page);
  });
  capture("v001-chrome-ledger-modal", async ({ page }) => {
    const create = await ledgerNew(page);
    await expect(create.getByLabel("业务时区")).toHaveCount(0, { timeout: 2_000 });
  });
  capture("v001-timezone", async ({ page }) => {
    const panel = await timeSettings(page);
    await confirm(panel.getByTestId("settings-zone"));
  });
  capture("v001-timezone-utc", async ({ page }) => {
    await changeZone(page, "UTC");
    await ledgerPage(page, "calendar", "日历");
    await confirm(ledger(page).getByRole("table", { name: /业务日历/ }));
  });
  capture("v001-timezone-import", async ({ page }) => {
    await ledgerPage(page, "records", "流水");
    await button(ledger(page), "导入账单").click();
    const wizard = dialog(page, "导入账单");
    const chooser = page.waitForEvent("filechooser");
    await button(wizard, "选择文件").click();
    await (await chooser).setFiles(path.resolve(import.meta.dirname, "../fixtures/ledger/generic.csv"));
    const source = wizard.getByRole("combobox", { name: "导入数据来源时区" });
    await source.selectOption("UTC");
    await expect(source).toHaveValue("UTC");
    await button(wizard, "预览账单").click();
    await confirm(wizard.getByRole("heading", { name: "核对账单" }));
  });
  capture("v001-timezone-dst", async ({ page }) => {
    await changeZone(page, "America/New_York");
    const editor = await agentTaskDialog(page);
    const instant = editor.getByTestId("task-available-at");
    await fillDate(instant, "2026-11-01T01:30");
    await calendarTrigger(instant).click();
    const calendar = dialog(page, "选择最早派遣时间");
    await expect(calendar.getByRole("radio")).toHaveCount(2);
  });
  capture("v001-tasks-list", async ({ page }) => {
    await taskList(page);
    const row = tasks(page).getByTestId("task-row").filter({ hasText: taskTitle }).first();
    await confirm(row.getByTestId("task-status"));
    await expect(row.getByRole("checkbox")).toHaveCount(0, { timeout: 2_000 });
  });
  capture("v001-tasks-status", async ({ page }) => taskStatus(page, true));
  capture("v001-tasks-detail", async ({ page }) => {
    await taskList(page);
    await tasks(page)
      .getByTestId("task-row")
      .filter({ hasText: taskTitle })
      .first()
      .getByText(taskTitle, { exact: true })
      .click();
    await confirm(page.getByTestId("task-detail"));
  });

  for (const state of ["derived", "terminal", "space-terminal", "saved", "after-exit", "offline"] as const) {
    homeCapture(
      `v001-homecli-${state}`,
      () =>
        startHcMachineCore(({ method, params }) => {
          if (method !== "machine.exec" || params.on !== "host-ubuntu26" || !Array.isArray(params.argv)) return;
          const [command, , script, , directory] = params.argv as unknown[];
          let stdout: string;
          if (command === "uname") stdout = "Linux x86_64\n";
          else if (
            command === "/bin/sh" &&
            typeof script === "string" &&
            script.startsWith("CDPATH=") &&
            directory === homeDirectory
          )
            stdout = homeDirectory + "\n";
          else if (
            command === "git" &&
            params.cwd === homeDirectory &&
            params.argv.slice(-2).join(" ") === "rev-parse --is-inside-work-tree"
          ) {
            return {
              result: {
                code: 128,
                stdout: "",
                stderr: Buffer.from("fatal: not a git repository").toString("base64"),
                truncated: false,
                timed_out: false,
              },
            };
          } else return;
          return {
            result: {
              code: 0,
              stdout: Buffer.from(stdout).toString("base64"),
              stderr: "",
              truncated: false,
              timed_out: false,
            },
          };
        }),
      async ({ page }, core) => {
        await addMachine(page, "ubuntu26");
        seedLive(core);
        await homeCli(page);
        const host = spaces(page).getByRole("region", { name: "ubuntu26", exact: true });
        const inbox = host.getByRole("button", { name: /^未归类/ });
        await inbox.click();
        const derived = home(page).getByTestId("homecli-derived-space").filter({ hasText: "huhu" });
        await confirm(derived);
        if (state === "derived") return;
        const currentTerminal = home(page).getByTestId("homecli-live-terminal");
        if (state === "space-terminal" || state === "saved") {
          await button(derived, new RegExp(homeTitle)).click();
          if (state === "saved") {
            await button(home(page), "保存为常用 Space").first().click();
            const save = dialog(page, "保存为常用 Space");
            await confirm(save);
            await button(save, "保存并打开").click();
            await expect(save).toBeHidden();
            await confirm(host.getByTestId("homecli-space-item").filter({ hasText: "huhu" }));
            expect(await call(page, "homecli.workspaces.list", { machineId: "host-ubuntu26" })).toEqual([
              expect.objectContaining({ name: "huhu", root: homeDirectory, machineId: "host-ubuntu26" }),
            ]);
            return;
          }
        } else {
          await button(home(page), "全部会话").click();
          await button(
            home(page).getByRole("region", { name: "全部会话", exact: true }),
            new RegExp(homeTitle),
          ).click();
        }
        await confirm(currentTerminal);
        const terminal = currentTerminal.getByTestId("terminal-view");
        await expect(terminal).toHaveAttribute("data-state", "open");
        await expect.poll(() => core.attached).toContain(homeAddress);
        if (state === "terminal" || state === "space-terminal") {
          await confirm(currentTerminal.getByText("外部 · 只读观察", { exact: true }));
          await confirm(terminal.getByText("观察模式 · 不能输入", { exact: true }));
          const input = terminal.locator(".xterm-helper-textarea");
          await input.focus();
          await expect(input).toBeFocused();
          await page.keyboard.type("pwd");
          await page.keyboard.press("Enter");
          const { agents } = await call<{ agents: { address: string }[] }>(page, "homecli.sessions.live", {});
          expect(agents).toContainEqual(expect.objectContaining({ address: homeAddress }));
          expect(core.input).toEqual([]);
        } else if (state === "after-exit") {
          const line = core.terminals.get(homeAddress)!;
          Object.assign(line, { state: "finished", finished_ms: Date.now(), exit_code: 0 });
          core.dropRelay("ubuntu26");
          await confirm(currentTerminal.getByText(/终端已结束/).first());
          await expect(inbox).toHaveCount(0);
        } else {
          core.machines.get("ubuntu26")!.state = "offline";
          core.dropRelay("ubuntu26");
          await confirm(button(currentTerminal, "重新附着"));
        }
      },
    );
  }

  for (const state of [
    "files-drawer",
    "address",
    "bookmarks",
    "more-menu",
    "hidden",
    "batch",
    "archive",
    "backend",
    "forwarding",
    "monitor",
    "transfers",
    "standalone",
    "runtime",
    "shared-tools",
  ] as const) {
    capture(`v001-ssh-${state}`, async (audit) => {
      const { page } = audit;
      const files = await sshFiles(audit);
      if (state === "files-drawer") {
        await confirm(button(files, "更多"));
        await confirm(button(files, "上级"));
        return;
      }
      if (state === "address") {
        await button(files, "编辑路径").filter({ visible: true }).last().click();
        await expect(files.getByRole("textbox", { name: /远端目录路径|目录路径|远端路径/ })).toBeFocused();
        return;
      }
      if (state === "bookmarks") {
        await button(files, "书签").click();
        await confirm(menuItem(page, /添加当前目录书签/));
        return;
      }
      if (state === "batch") {
        await files.getByRole("checkbox", { name: /选择 README\.md/ }).check();
        await confirm(button(files, /归档/).first());
        return;
      }
      if (state === "forwarding") {
        const workspace = await sshSessionPanel(page, "隧道");
        await confirm(workspace.getByTestId("ssh-forwarding"));
        return;
      }
      if (state === "monitor" || state === "transfers") {
        const name = state === "monitor" ? "监控" : "传输";
        const workspace = ssh(page).locator(".ssh-connection-workspace:visible");
        const panel = tab(workspace, name);
        await panel.click();
        await expect(panel).toHaveAttribute("aria-selected", "true");
        return;
      }
      if (state === "runtime" || state === "shared-tools") {
        if (state === "runtime") {
          await sshTool(page, "工作区模板");
          await confirm(button(ssh(page), "新建模板"));
        } else {
          await sshSetting(page, "授权");
          await confirm(ssh(page).getByRole("heading", { name: "MCP 与共享工具权限" }));
        }
        return;
      }
      await button(files, "更多").click();
      const more = page.getByRole("menu").filter({ visible: true });
      if (state === "hidden") {
        const toggle = more.getByRole("menuitemcheckbox", { name: "显示隐藏文件", exact: true });
        const hidden = files.getByText(".env.example", { exact: true });
        await expect(toggle).toBeChecked();
        await confirm(hidden);
        await toggle.click();
        await expect(more).toBeHidden();
        await expect(hidden).toHaveCount(0);
        await confirm(files.getByText("README.md", { exact: true }));
        await button(files, "更多").click();
        await expect(toggle).not.toBeChecked();
        await toggle.click();
        await expect(more).toBeHidden();
        await confirm(hidden);
      } else if (state === "archive" || state === "backend") {
        const title = state === "archive" ? /远端.*ZIP.*归档/ : /文件后端与权限/;
        await menuItem(more, title).click();
        await confirm(dialog(page, title));
      } else if (state === "standalone") {
        await menuItem(more, "在新页签打开独立文件视图").click();
        await confirm(ssh(page).getByTestId("ssh-independent-files"));
      } else {
        await confirm(more);
      }
    });
  }
});
