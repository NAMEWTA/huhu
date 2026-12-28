import { ledgerBusinessDayRange } from "../../packages/contracts/src/ledger.js";
import { randomUUID } from "node:crypto";
import { _electron as electron, expect, test, type Page } from "@playwright/test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { newVaultId } from "../../packages/contracts/src/ids.js";
import { FORMAT_VERSION, VaultJsonSchema } from "../../packages/vault/src/vault-metadata.js";
import { electronEnvironment, openScreenshotApp, rmTree, root, testEnv, withPluginChoices } from "./helpers/launch.js";
import { openNoteProperties, treeItem } from "./helpers/tree.js";
import type { AccountsView } from "../../plugins/ledger/src/shared/entries.js";
import { calendarTrigger } from "./helpers/date-fields.js";
import { addComment } from "./helpers/note-comment.js";
import { call } from "./knowledge/session-slow-bridge.js";

// 仅向本轮待审目录采集 Electron 内容区。公开前逐张核对，禁止直接输出到文档目录。
const DIR = process.env["HUHU_SHOTS_DIR"];
test.skip(!DIR, "设置 HUHU_SHOTS_DIR 才截图");
test.use({ trace: "off", screenshot: "off", video: "off" });

const wide = { width: 1440, height: 900 };
type Size = typeof wide;
const vaultName = "山海笔记";
const filename = "湖畔观察.md";
const note = `---
tags: [路线, 周末]
---

# 湖畔观察

清晨沿着湖东的小径走到木桥，水面还有一层薄雾。芦苇丛里传来短促的鸟鸣，几只白鹭从浅滩飞向对岸。

## 沿途记录

- 木桥旁的睡莲已经开花，靠岸的几朵还没有完全展开。
- 过了观鸟台，沿着林荫小路可以走到北岸的草坡。
- 回程在老树下休息，画了一张湖岸的轮廓图。

## 下次出发

带上望远镜和速写本，傍晚再来看看水鸟归巢的方向。路线和补给点记在 [[周末徒步]] 里。
`;

const seed = withPluginChoices(
  { homecli: true, ledger: true, mail: true, mcp: true, safe: true, ssh: true, versioning: true },
  (vault) => {
    const meta = VaultJsonSchema.parse({
      kind: "huhu-vault",
      id: newVaultId(),
      name: vaultName,
      formatVersion: FORMAT_VERSION,
      createdAt: new Date().toISOString(),
    });
    mkdirSync(path.join(vault, ".huhu"), { recursive: true });
    writeFileSync(path.join(vault, ".huhu", "vault.json"), JSON.stringify(meta) + "\n", { flag: "wx" });
    for (const [name, text] of [
      ["周末徒步.md", "# 周末徒步\n\n木桥、观鸟台、北岸草坡，沿湖走一圈。\n"],
      ["植物图鉴.md", "# 植物图鉴\n\n睡莲浮在水面，芦苇长在浅滩。\n"],
      ["阅读摘录.md", "# 阅读摘录\n\n用文字和速写记录四季的变化。\n"],
      [filename, note],
    ] as const) {
      writeFileSync(path.join(vault, name), text, { flag: "wx" });
    }
  },
);

async function viewport(page: Page, size: Size) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: 1, mobile: false });
  await expect
    .poll(() => page.evaluate(() => [window.innerWidth, window.innerHeight]))
    .toEqual([size.width, size.height]);
}

async function capture(page: Page, size: Size, name: string) {
  await page.mouse.move(size.width - 1, size.height - 1);
  const transient = page.locator('[role="alert"]:visible, [data-sonner-toast]:visible, [role="tooltip"]:visible');
  await expect(transient).toHaveCount(0);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  });
  await page.screenshot({
    path: path.join(DIR!, size.width + "-" + name + ".png"),
    animations: "disabled",
    caret: "hide",
    maskColor: "#a1a1aa",
    mask: [
      page.getByTestId("vault-demo-path"),
      page.getByTestId("svault-root"),
      page.getByTestId("svault-id"),
      page.getByTestId("cli-state"),
      page.getByTestId("cli-section").locator('[role="status"]'),
      page.locator('input[type="password"], input[type="email"], .homecli-machine-name, .ssh-local-path'),
      page.getByText(/\b[a-z]:[\\/]|\\\\[^\\]+\\|\/(?:Users|home|root|tmp|private|var|mnt|opt)\//i),
      page.getByText(/\S+@\S+\.\S+|Bearer\s+\S+/i),
    ].map((locator) => locator.filter({ visible: true })),
  });
}

async function withWorkbench(size: Size, run: (page: Page) => Promise<void>) {
  mkdirSync(DIR!, { recursive: true });
  const { page, close } = await openScreenshotApp(seed);
  try {
    await viewport(page, size);
    // 就绪文字在底栏的无障碍状态中，必须同时看到本次资料库和有数据的首页。
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await expect(page.getByTestId("vault-name")).toHaveText(vaultName);
    const board = page.getByTestId("home-dashboard");
    await expect(board.getByTestId("card-open").locator("strong")).toHaveText(/^\d/);
    const recent = board.getByTestId("card-recent").locator(".notes-home-widget-note");
    await expect(recent.filter({ hasText: "湖畔观察" })).toBeVisible();
    await expect(board.getByTestId("focus-time")).toBeVisible();
    await run(page);
  } finally {
    await close();
  }
}

// 名称保留原采集文件名。按模块标识导航，等对应页面内容，避免只拍到切换骨架。
const modules = [
  ["home", "工作台", "home-dashboard"],
  ["tasks", "任务", "task-workspace"],
  ["notes", "知识库", "notes-module"],
  ["ledger", "账本", "ledger-module"],
  ["mail", "邮件", "mail-no-accounts"],
  ["safe", "保险箱", "safe-setup"],
  ["automations", "自动化", "plan-directory"],
  ["versioning", "版本历史", "file-history"],
  ["ssh", "远程连接", "ssh-module"],
  ["homecli", "HomeCLI", "space-new"],
  ["health", "健康中心", "health-overall"],
  ["gateway", "能力网关", "cli-state"],
  ["plugins", "插件中心", "plugin-detail"],
  ["settings", "设置", "settings-module"],
] as const;

async function navigate(page: Page, id: (typeof modules)[number][0]) {
  const button = page.getByTestId("rail-module-" + id);
  if (id !== "home") await button.click();
  await expect(button).toHaveAttribute("aria-current", "page");
  const ready = modules.find(([key]) => key === id)![2];
  await expect(page.getByTestId(ready)).toBeVisible();
  if (id === "notes") {
    const item = treeItem(page, filename);
    await expect(item).toBeVisible();
    await item.click();
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
    await expect(editor).toBeVisible();
    await expect(editor).toBeEditable();
    await expect(editor).toContainText("傍晚再来看看水鸟归巢的方向");
    const saved = await call<{ text: string }>(page, "notes.read", { path: filename });
    expect(saved.text).toBe(note);
  } else if (id === "ledger") {
    await expect(page.getByTestId("ledger-module").getByRole("button", { name: "创建第一个账本" })).toBeVisible();
  } else if (id === "automations") {
    const plans = page.getByTestId("plan-directory");
    const ids = new Set<string>();
    for (const [title, interval] of [
      ["同步 Git 仓库", "每 30 秒"],
      ["同步 Git 仓库", "每 1 分钟"],
      ["资料库文本索引", "每 1 小时"],
    ] as const) {
      const opener = page.getByRole("button", { name: "打开计划 " + title, exact: true });
      const row = plans.locator("[data-plan-id]").filter({ has: opener, hasText: interval });
      await expect(row).toHaveCount(1);
      await expect(row.getByTestId("rule-row")).toBeVisible();
      await expect(row.getByRole("button", { name: "更多操作 " + title, exact: true })).toBeEnabled();
      const id = await row.getAttribute("data-plan-id");
      expect(id).toBeTruthy();
      ids.add(id!);
    }
    expect(ids.size).toBe(3);
  } else if (id === "ssh") {
    const ssh = page.getByTestId("ssh-module");
    const search = ssh.getByRole("textbox", { name: "搜索主机、地址、备注", exact: true });
    await expect(search).toBeVisible();
    await expect(search).toBeEditable();
    await expect(ssh.getByText("新建一台主机，或用快速连接试连。", { exact: true })).toBeVisible();
  } else if (id === "health") {
    await expect(page.getByTestId("health-module").getByText("本机活动名额", { exact: true })).toBeVisible();
  } else if (id === "gateway") {
    await expect(page.getByRole("tab", { name: "CLI", exact: true, selected: true })).toBeVisible();
    await expect(page.getByTestId("gateway-module").getByRole("heading", { name: "CLI 命令行" })).toBeVisible();
    await expect(page.getByTestId("cli-section").locator(".shell-cli-suggestions code").first()).toBeVisible();
  }
}

test("公开示例 1440×900：导航、能力网关与知识库", async () => {
  await withWorkbench(wide, async (page) => {
    const menu = page.getByTestId("workbench-nav-button");
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("button", { name: "固定侧栏", exact: true })).toBeVisible();
    await capture(page, wide, "导航");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await navigate(page, "gateway");
    await capture(page, wide, "网关示例");
    await page.getByRole("button", { name: "MCP 管理", exact: true }).first().click();
    await expect(page.getByRole("tab", { name: "服务与策略", selected: true })).toBeVisible();
    await expect(page.getByRole("switch", { name: "启用 MCP 服务" })).not.toBeChecked();
    await expect(page.getByRole("button", { name: "复制客户端配置" })).toBeDisabled();
    await page.getByRole("tab", { name: "工具目录", exact: true }).click();
    const tools = page.getByTestId("mcp-tools");
    await tools.getByRole("textbox", { name: "筛选能力" }).fill("tasks.list");
    await expect(tools.getByRole("button", { name: "查看能力 tasks.list", exact: true })).toBeVisible();
    await capture(page, wide, "MCP工具目录");
    await navigate(page, "notes");
    await capture(page, wide, "工作台示例");

    const trigger = page.getByTestId("notes-section-tags");
    await trigger.click();
    const picker = page.getByRole("dialog", { name: "标签筛选", exact: true });
    await picker.getByRole("button", { name: "周末", exact: true }).click();
    await expect(picker).toBeHidden();
    await expect(trigger).toHaveAccessibleName("标签列表 · 周末");
    await expect(treeItem(page, filename)).toBeVisible();
    await expect(treeItem(page, "阅读摘录.md")).toHaveCount(0);
    await capture(page, wide, "标签筛选");
    await page.getByRole("button", { name: "清除标签", exact: true }).click();
    await expect(treeItem(page, "阅读摘录.md")).toBeVisible();

    const contact = "联络簿.md";
    const text = "---\n生日: 1990-05-01\n---\n\n春季联络记录。\n";
    await call(page, "notes.create", { name: contact.slice(0, -3) });
    const { version } = await call<{ version: string }>(page, "notes.read", { path: contact });
    await call(page, "notes.save", { path: contact, text, expectedVersion: version });
    await treeItem(page, contact).click();
    const properties = await openNoteProperties(page);
    await properties.getByRole("button", { name: "打开 生日 的日期选择器" }).click();
    const calendar = page.locator(".editor-property-date");
    await expect(calendar.locator('[data-today="true"]')).toBeInViewport();
    await expect(calendar.getByRole("button", { name: "已选", exact: true })).toBeVisible();
    await capture(page, wide, "日期属性");
    await page.keyboard.press("Escape");
    await expect(calendar).toHaveCount(0);
    expect((await call<{ text: string }>(page, "notes.read", { path: contact })).text).toBe(text);
  });
});

for (const size of [wide, { width: 1024, height: 768 }]) {
  test(`截图 ${size.width}×${size.height}：各模块主页面`, async () => {
    await withWorkbench(size, async (page) => {
      for (const [id, name] of modules) {
        await navigate(page, id);
        await capture(page, size, name);
      }
      await navigate(page, "plugins");
      await page.getByTestId("plugin-discover-open").click();
      await expect(page.getByRole("tab", { name: "发现插件", selected: true })).toBeVisible();
      await expect(page.getByTestId("plugin-discover").getByTestId("plugin-example").first()).toBeVisible();
      await capture(page, size, "插件中心-发现");
    });
  });
}

test("公开示例 1440×900：数据与存储四个分区", async () => {
  await withWorkbench(wide, async (page) => {
    await navigate(page, "settings");
    await page.getByTestId("settings-nav-data").click();
    const storage = page.getByTestId("settings-storage");
    const tab = (name: string) => storage.getByRole("tab", { name, exact: true });
    await expect(storage.getByRole("heading", { name: vaultName, exact: true })).toBeVisible();
    await expect(tab("文件结构")).toHaveAttribute("aria-selected", "true");
    await storage.getByPlaceholder("搜索路径或文件名…").fill("湖畔");
    const file = storage.getByTestId("storage-file");
    await expect(file).toHaveCount(1);
    await expect(file).toContainText(filename);
    await file.click();
    await expect(storage.getByTestId("storage-preview")).toContainText("清晨沿着湖东的小径");
    await capture(page, wide, "存储文件结构");

    await tab("索引与恢复").click();
    await expect(storage.getByTestId("storage-counts")).toContainText("篇笔记已建立索引");
    await expect(storage.getByTestId("storage-reindex")).toBeEnabled();
    await expect(storage.getByTestId("storage-pending-ops")).toContainText("没有未完成的操作");
    await capture(page, wide, "存储索引恢复");

    await tab("导出与迁移").click();
    await expect(tab("本机备份")).toHaveAttribute("aria-selected", "true");
    await tab("对外分享").click();
    await expect(tab("对外分享")).toHaveAttribute("aria-selected", "true");
    const notice = storage.getByText(/持有原加密口令的人仍可解锁/);
    await notice.scrollIntoViewIfNeeded();
    await expect(notice).toBeInViewport({ ratio: 0.99 });
    await expect(storage.getByTestId("storage-export")).toBeEnabled();
    await capture(page, wide, "存储导出分享");

    await tab("存储规则").click();
    await expect(storage.getByTestId("storage-rules")).toContainText(".huhu/operations/");
    await capture(page, wide, "存储规则");
    expect((await call<{ text: string }>(page, "notes.read", { path: filename })).text).toBe(note);
  });
});

test("截图 1440×900：启动页", async () => {
  mkdirSync(DIR!, { recursive: true });
  const profile = mkdtempSync(path.join(tmpdir(), "huhu-shots-profile-"));
  try {
    const env = testEnv();
    delete env["HUHU_VAULT"];
    const app = await electron.launch({
      args: [root, "--no-sandbox", "--user-data-dir=" + profile],
      env: electronEnvironment(env),
    });
    try {
      const page = await app.firstWindow();
      await viewport(page, wide);
      await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId("vault-recent")).toHaveCount(0);
      await expect(page.getByTestId("vault-demo-path")).toBeVisible();
      await expect(page.getByTestId("vault-open")).toBeEnabled();
      await capture(page, wide, "启动页");
    } finally {
      await app.close();
    }
  } finally {
    rmTree(profile);
  }
});

test("公开示例 1440×900：笔记选文批注与模板保存路径", async () => {
  await withWorkbench(wide, async (page) => {
    await navigate(page, "notes");
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
    const quote = "过了观鸟台，沿着林荫小路可以走到北岸的草坡。";
    const body = "下次可以从这里往回走，看看傍晚的湖面。";
    await addComment(page, editor, quote, body);
    const toggle = page.getByRole("button", { name: /^(打开评论|关闭评论)$/ });
    if ((await toggle.getAttribute("aria-label")) !== "关闭评论") await toggle.click();
    const inspector = page.getByTestId("note-inspector");
    await expect(inspector.getByRole("tab", { name: "批注" })).toHaveAttribute("aria-selected", "true");
    await expect(inspector.getByTestId("comment-thread")).toContainText(body);
    await expect(editor.getByText(quote, { exact: true })).toBeInViewport();
    await capture(page, wide, "选文批注");

    await call(page, "folders.create", { path: "活动筹备" });
    await page
      .getByRole("button", { name: "从模板新建", exact: true })
      .and(page.getByTitle("从模板新建", { exact: true }))
      .click();
    const dialog = page.getByTestId("new-note-dialog");
    const file = dialog.getByLabel("文件名", { exact: true });
    const prefix = await file.inputValue();
    expect(prefix).toMatch(/^\d{4}-\d{2}-\d{2} $/);
    const title = prefix + "湖畔自然课";
    await file.fill(title);
    await dialog.getByLabel("内容模板", { exact: true }).selectOption({ label: "会议纪要" });
    await dialog.getByLabel("文件夹", { exact: true }).selectOption({ label: "活动筹备" });
    await expect(dialog.locator(".notes-create-path")).toContainText("活动筹备 / " + title + ".md");
    const create = dialog.getByTestId("new-note-submit");
    await expect(create).toBeEnabled();
    await capture(page, wide, "从模板新建");
    await create.click();
    await expect(dialog).toBeHidden();
    const saved = await call<{ text: string }>(page, "notes.read", { path: "活动筹备/" + title + ".md" });
    expect(saved.text.trim().length).toBeGreaterThan(0);
  });
});

test("公开示例 1440×900：档案类型、记录和展开的两个子目录", async () => {
  await withWorkbench(wide, async (page) => {
    await navigate(page, "notes");
    await page.getByTestId("notes-open-archives").click();
    await page.getByRole("button", { name: "新建第一个类型" }).first().click();
    const dialog = page.getByTestId("archive-category-dialog");
    await dialog.getByLabel("类型名称").fill("课程");
    const icon = dialog.getByRole("button", { name: "教育", exact: true });
    await icon.click();
    await expect(icon).toHaveAttribute("aria-pressed", "true");
    await dialog.getByTestId("archive-field-add").click();
    await dialog.getByLabel("字段名").fill("上课地点");
    await capture(page, wide, "档案图标");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    const type = "合作单位";
    const name = "湖畔自然中心";
    const body = "一起筹备周末的自然观察课。第一站在木桥集合，沿着芦苇荡步行到观鸟台。";
    await call(page, "archives.types.save", {
      name: type,
      fields: [
        { name: "合作项目", type: "text" },
        { name: "集合地点", type: "text" },
      ],
    });
    await call(page, "archives.create", { type, name, body, fields: { 合作项目: "周末自然课", 集合地点: "东岸木桥" } });
    await page.getByTestId("archive-category-card").filter({ hasText: type }).click();
    await page.getByTestId("archive-row").filter({ hasText: name }).click();
    await expect(page.getByTestId("archive-body")).toContainText(body);
    const item = (name: string) => page.getByTestId("archive-file").filter({ hasText: name });
    const root = ".huhu/notes/archives/" + type + "/" + name;
    const samples = [
      ["活动方案", "路线说明"],
      ["观察记录", "鸟类清单"],
    ] as const;
    for (const [folder, file] of samples) {
      await call(page, "folders.create", { path: root + "/" + folder });
      await call(page, "notes.create", { name: file, folder: root + "/" + folder });
    }
    for (const [folder, file] of samples) {
      await item(folder).press("ArrowRight");
      await expect(item(file + ".md")).toBeVisible();
    }
    await expect(item("路线说明.md")).toBeVisible();
    await capture(page, wide, "档案详情");
  });
});

test("公开示例 1440×900：现金账户与每日收支图", async () => {
  await withWorkbench(wide, async (page) => {
    const { id: bookId } = await call<{ id: string }>(page, "ledger.books.create", {
      name: "日常开支",
      defaultCurrency: "CNY",
      firstAccount: { name: "工资卡", type: "bank" },
    });
    const accounts = () => call<AccountsView>(page, "ledger.accounts.list", { bookId });
    const { zone, businessDate, book } = await accounts();
    const categories = new Map<string, string>();
    const entries = [
      ["插画稿费", "income", "稿费", "26000"],
      ["市集采购", "expense", "餐饮", "8300"],
      ["公园接驳车", "expense", "出行", "1600"],
      ["活动海报", "income", "稿费", "36000"],
      ["茶歇", "expense", "餐饮", "6500"],
      ["书店返款", "income", "其他", "4500"],
      ["湖畔午餐", "expense", "餐饮", "3200"],
    ] as const;
    const dateFor = (i: number) =>
      new Date(Date.parse(businessDate) - (entries.length - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    // The opening balance only includes transactions on or after its business date.
    const { id: accountId } = await call<{ id: string }>(page, "ledger.accounts.create", {
      bookId,
      expectedRevision: book.revision,
      openingMinor: "0",
      effectiveBusinessDate: dateFor(0),
      account: { name: "现金", type: "cash", currency: "CNY", labels: { accountTypeId: null, bankId: null } },
    });
    for (const [i, [title, type, category, amountMinor]] of entries.entries()) {
      if (!categories.has(category)) {
        const { id } = await call<{ id: string }>(page, "ledger.dictionaries.save", {
          bookId,
          expectedRevision: (await accounts()).book.revision,
          kind: "category",
          name: category,
        });
        categories.set(category, id);
      }
      await call(page, "ledger.records.create", {
        bookId,
        expectedRevision: (await accounts()).book.revision,
        intentKey: randomUUID(),
        title,
        record: {
          type,
          accountId,
          currency: "CNY",
          amountMinor,
          occurredAt: ledgerBusinessDayRange(dateFor(i), zone).from,
          categoryId: categories.get(category),
          tagIds: [],
          payee: null,
          memo: null,
          attachmentIds: [],
        },
      });
    }
    expect((await call<{ total: number }>(page, "ledger.records.list", { bookId })).total).toBe(entries.length);
    expect((await accounts()).accounts.find((row) => row.id === accountId)?.balanceMinor).toBe("46900");
    await page.getByTestId("rail-module-ledger").click();
    const panel = page.getByTestId("ledger-module");
    await expect(panel.getByText("湖畔午餐", { exact: true })).toBeVisible();
    await expect(panel.getByText("现金", { exact: true }).first()).toBeVisible();
    await capture(page, wide, "账本总览");
    await page.getByTestId("ledger-nav-reports").click();
    const period = calendarTrigger(panel.getByRole("group", { name: "报表期间", exact: true }));
    await period.click();
    await page
      .getByRole("dialog", { name: "选择报表期间" })
      .getByRole("button", { name: "近 30 天", exact: true })
      .click();
    await expect(period).toBeFocused();
    await expect(panel.getByRole("heading", { name: "每日收支", exact: true })).toBeVisible();
    const daily = panel.getByTestId("ledger-chart-daily-flow").locator("canvas").first();
    await expect(daily).toBeVisible();
    await daily.scrollIntoViewIfNeeded();
    await expect(daily).toBeInViewport();
    await expect(panel.getByRole("heading", { name: "支出分类分布", exact: true })).toBeVisible();
    await capture(page, wide, "账本报表");
  });
});
