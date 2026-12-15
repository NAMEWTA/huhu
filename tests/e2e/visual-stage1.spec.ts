import { mkdirSync, mkdtempSync, rmSync, copyFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { _electron as electron, expect, test, type Locator, type Page } from "@playwright/test";
import type { TaskDto, TaskFolderWriteResult } from "@huhu/contracts";
import { startHcMachineCore } from "../../plugins/homecli/test/fixtures/hc-machine-core.js";
import { openImapFixture } from "../../plugins/mail/test/fixtures/imap.js";
import { startFakeSsh } from "../../plugins/ssh/test/fake-server.js";
import { dateSegment, fillDate } from "./helpers/date-fields.js";
import { rmTree, root, stopVaultCore, testEnv, withPluginChoices } from "./helpers/launch.js";
import { treeItem } from "./helpers/tree.js";
import { call, engineReady } from "./knowledge/session-slow-bridge.js";
import { sshSidebar } from "./ssh/workbench.js";

const output = process.env["HUHU_SHOTS_DIR"];
const viewport = { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false };
const screenshot = { animations: "disabled", scale: "css", timeout: 5000 } as const;
const zone = "Asia/Taipei";
test.skip(!output, "设置 HUHU_SHOTS_DIR 后采集阶段一截图");
test.setTimeout(85_000);
test.use({ trace: "off", screenshot: "off", video: "off" });

type Defer = (close: () => unknown) => void;
type Surface = { page: Page; defer: Defer };
type Setup = {
  seed?: (vault: string) => void;
  env?: (defer: Defer) => Promise<Record<string, string>>;
};

function capture(id: string, enter: (surface: Surface) => Promise<void>, setup: Setup = {}) {
  test(id, async ({ browserName: _browserName }, info) => {
    const directory = path.resolve(output!);
    const target = path.join(directory, id + ".app.png");
    const failed = path.join(directory, id + ".app.FAILED.png");
    mkdirSync(directory, { recursive: true });
    rmSync(target, { force: true });
    rmSync(failed, { force: true });

    const temp = mkdtempSync(path.join(tmpdir(), "huhu-stage1-visual-"));
    const vault = path.join(temp, "vault");
    const cleanup: (() => unknown)[] = [() => rmTree(temp), () => stopVaultCore(vault)];
    const defer: Defer = (close) => {
      cleanup.push(close);
    };
    const mode = id.endsWith("-dark") ? "dark" : "light";
    const failures: unknown[] = [];
    let page: Page | undefined;
    try {
      mkdirSync(vault);
      withPluginChoices({ inbox: true, ledger: true, mail: true, homecli: true, safe: true, ssh: true, versioning: true }, setup.seed)(vault);
      const fixtureEnv = await setup.env?.(defer);
      // A fresh Chromium profile also isolates saved zoom, module tabs and layout.
      const app = await electron.launch({
        args: [root, "--no-sandbox", `--user-data-dir=${path.join(temp, "profile")}`],
        env: { ...testEnv(), HUHU_VAULT: vault, XDG_DATA_HOME: path.join(temp, "xdg-data"), TZ: zone, ...fixtureEnv },
        timeout: 15_000,
      });
      defer(async () => {
        try {
          await Promise.all(app.windows().map((window) => window.unrouteAll({ behavior: "ignoreErrors" })));
        } finally {
          await app.close();
        }
      });
      page = await app.firstWindow({ timeout: 12_000 });
      page.setDefaultTimeout(5000);
      page.setDefaultNavigationTimeout(8000);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setDeviceMetricsOverride", viewport);
      await page.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
      await engineReady(page);
      await call(page, "settings.update", {
        patch: { appearance: { theme: "claude", mode, fontSize: 14, motion: "reduced", density: "default" }, dateTime: { zone } },
      });
      await page.reload();
      await engineReady(page);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "claude");
      await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
      await expect.poll(() => page!.evaluate(() => [innerWidth, innerHeight, devicePixelRatio, matchMedia("(prefers-reduced-motion: reduce)").matches])).toEqual([1280, 800, 1, true]);
      await enter({ page, defer });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.screenshot({ ...screenshot, path: target });
    } catch (cause) {
      failures.push(cause);
      rmSync(target, { force: true });
      const reason = cause instanceof Error ? cause.message : String(cause);
      info.annotations.push({ type: "visual-stage1-failed", description: reason });
      console.error(`FAIL ${id} ${reason.split("\n")[0]}`);
      await info.attach("visual-stage1-reason", { body: reason, contentType: "text/plain" });
      try {
        if (!page || page.isClosed()) throw new Error("Electron 未返回可截图窗口");
        await page.screenshot({ ...screenshot, path: failed });
      } catch (error) {
        info.annotations.push({ type: "visual-stage1-no-image", description: String(error) });
        console.error(`NO IMAGE ${id} ${String(error)}`);
      }
    } finally {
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

const button = (surface: Page | Locator, name: string | RegExp) => surface.getByRole("button", { name, exact: typeof name === "string" });
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const rail = (page: Page, name: string) => button(page.getByRole("navigation", { name: "功能图标栏" }), name).click();
const title = (page: Page, value: string) => expect(taskView(page).getByTestId("task-page-title")).toHaveText(value);

async function limitModuleWidth(page: Page, testId: string, width: number) {
  await page.addStyleTag({ content: `[data-testid="${testId}"] { inline-size: ${width}px !important; flex: none !important; }` });
  await expect.poll(() => page.getByTestId(testId).evaluate((element) => element.clientWidth)).toBe(width);
}

const taskView = (page: Page) => page.locator('.tasks-views > [data-layer="active"]');
const taskRow = (page: Page, id: string) =>
  taskView(page)
    .getByTestId("task-row")
    .and(page.locator(`[data-task-id="${id}"]`));
const taskNav = (page: Page, id: string) => page.getByTestId(`task-nav-${id}`);
const taskTitle = "核对首页文案";
const previewTitle = "生成首页预览";
const archivedTitle = "归档访谈素材";
const siteName = "网站改版";
const emptyName = "待整理";
const folder = async (page: Page, name: string, parentId: string | null = null, icon?: string) => (await call<TaskFolderWriteResult>(page, "tasks.folders.create", { name, parentId, icon })).folder;

const day = (offset = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(Date.now() + offset * 86_400_000);

async function seedTasks(page: Page) {
  const work = await folder(page, "工作", null, "briefcase");
  const site = await folder(page, siteName, work.id, "laptop");
  const review = await folder(page, "周报", work.id, "file");
  const study = await folder(page, "学习", null, "book");
  const life = await folder(page, "生活", null, "coffee");
  await folder(page, "灵感", study.id, "lightbulb");
  const draft = await call<TaskDto>(page, "tasks.create", {
    title: taskTitle,
    folderId: site.id,
    order: 1,
    tags: ["发布"],
    body: "核对导航、首页首屏和行动按钮的文字。\n\n参照 [[首页文案.md]]，确认后交给 Agent 生成预览。",
  });
  const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
  if (!space) throw new Error("隔离 Vault 没有提供本机 Space");
  const preview = await call<TaskDto>(page, "tasks.create", {
    title: previewTitle,
    type: "agent",
    folderId: site.id,
    order: 2,
    tags: ["发布"],
    due: day(),
    prerequisiteIds: [draft.id],
    body: "根据确认后的文案生成首页预览并返回链接。",
    execution: { spaceId: space.id, provider: "codex", target: { mode: "new" } },
  });
  await call(page, "tasks.create", { title: "发布预览链接", folderId: site.id, order: 3, due: day(3), prerequisiteIds: [preview.id] });
  const archived = await call<TaskDto>(page, "tasks.create", { title: archivedTitle, folderId: site.id, order: 4, due: day(-1) });
  await call(page, "tasks.setStatus", { id: archived.id, expectedVersion: archived.version, status: "completed" });
  await call(page, "tasks.create", { title: "报销十一月的差旅费", folderId: life.id, due: day(-1) });
  await call(page, "tasks.create", { title: "准备周五的读书分享", folderId: study.id, due: day(2), tags: ["阅读"] });
  await call(page, "tasks.create", { title: "安排周末徒步路线", folderId: life.id, due: day(4) });
  await call(page, "tasks.create", { title: "整理冬季阅读清单", folderId: study.id, due: day(13) });
  await call(page, "tasks.create", { title: "整理桌面的收件", folderId: review.id });
  return { draft, preview, archived };
}

async function tasks(page: Page, width?: number) {
  await rail(page, "任务");
  if (width) {
    await limitModuleWidth(page, "tasks-module", width);
    await expect(page.getByTestId("task-workspace")).toHaveAttribute("data-tier", "narrow");
  }
  await title(page, "接下来");
}

async function openFolder(page: Page, name = siteName) {
  const nav = page.getByTestId("task-nav");
  if (!(await nav.isVisible())) await page.getByTestId("task-nav-toggle").click();
  await nav.getByTestId("task-folder-link").filter({ hasText: name }).click();
  await title(page, name);
}

async function openTask(page: Page, task: TaskDto) {
  await taskRow(page, task.id).getByTestId("task-open").click();
  await expect(page.getByTestId("detail-title")).toHaveText(task.title);
}

const withTasks = (id: string, enter: (page: Page, data: Awaited<ReturnType<typeof seedTasks>>) => Promise<void>, width?: number) =>
  capture(
    id,
    async ({ page }) => {
      const data = await seedTasks(page);
      await tasks(page, width);
      await enter(page, data);
    },
    {
      seed(vault) {
        writeFileSync(path.join(vault, "首页文案.md"), "# 首页文案\n\n核对标题、首屏和行动按钮。\n");
      },
    },
  );

withTasks("tasks-next", async (page, { draft }) => {
  await expect(taskRow(page, draft.id)).toBeVisible();
  await expect(taskView(page).locator('[data-group="overdue"]')).toBeVisible();
});
const longTitle = "核对首页文案并同步导航、首屏标题、行动按钮与页脚的全部中文措辞，确认后交给 Agent 生成预览";
async function window1024(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false });
  await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([1024, 768]);
}
withTasks("tasks-next-1024-dark", async (page, { draft }) => {
  await window1024(page);
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  await expect(taskRow(page, draft.id)).toBeVisible();
  await expect(taskView(page).locator('[data-group="overdue"]')).toBeVisible();
  await page.mouse.move(0, 0);
});
withTasks("tasks-detail-1024-longtitle", async (page, { draft }) => {
  await window1024(page);
  await openTask(page, draft);
  const editor = page.getByTestId("task-detail-editor");
  await editor.getByRole("textbox", { name: "任务名称" }).fill(longTitle);
  await button(editor, "保存任务").click();
  await expect(editor).toBeHidden();
  await expect(page.getByTestId("detail-title")).toHaveText(longTitle);
  await expect(taskRow(page, draft.id)).toContainText(longTitle);
  await expect(page.getByTestId("detail-body")).toContainText(draft.body.split("\n")[0]!);
  await page.mouse.move(0, 0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
withTasks("tasks-chain", async (page, { draft }) => {
  await taskRow(page, draft.id).getByTestId("task-chain-toggle").click();
  await expect(taskView(page).getByTestId("task-chain")).toContainText(previewTitle);
});
withTasks("tasks-rails", async (page) => {
  await openFolder(page);
  await taskView(page).getByTestId("task-folder-view").getByRole("tab", { selected: true }).click();
  await page.mouse.move(0, 0);
  await expect(page.locator(".tasks-folderline.active > .tasks-folder-actions")).toHaveCSS("opacity", "0");
  const list = taskView(page).getByTestId("task-rail-list");
  await expect(list).toHaveAttribute("data-rail", "lines");
  await expect(list.locator("svg.tasks-rail path")).toHaveCount(2);
});
function graphState(id: string, width?: number) {
  withTasks(
    id,
    async (page) => {
      await openFolder(page);
      await taskView(page).getByTestId("task-folder-view").getByRole("tab", { name: "关系图", exact: true }).click();
      const graph = taskView(page).getByTestId("task-graph");
      await expect(graph).toHaveAttribute("data-direction", width ? "down" : "across", { timeout: 15_000 });
      const nodes = graph.getByTestId("graph-node");
      await expect(nodes).toHaveCount(4, { timeout: 15_000 });
      for (const title of [taskTitle, previewTitle, "发布预览链接", archivedTitle]) {
        await expect(nodes.getByText(title, { exact: true })).toBeVisible();
      }
      await expect(graph.locator(".react-flow__edge")).toHaveCount(2, { timeout: 15_000 });
      await expect(graph.locator(".react-flow__edge-path[marker-end]")).toHaveCount(0);
    },
    width,
  );
}
graphState("tasks-graph");
graphState("tasks-graph-narrow", 390);
withTasks("tasks-completed", async (page, { archived }) => {
  await taskNav(page, "completed").click();
  await title(page, "已完成");
  await expect(button(taskView(page), "批量选择")).toHaveText("");
  const row = taskRow(page, archived.id);
  await expect(row.getByTestId("task-status")).toHaveAttribute("data-status", "completed");
  const task = row.getByTestId("task-open");
  await expect(task).toHaveText(archived.title);
  await expect(task).toBeInViewport();
});

async function calendar(page: Page) {
  await taskNav(page, "calendar").click();
  await button(page.getByTestId("task-calendar"), new RegExp(`^${day()}(?: |$)`)).click();
  await expect(page.getByTestId("calendar-day")).toContainText(previewTitle);
}
withTasks("tasks-calendar", async (page) => {
  await calendar(page);
  await expect(taskView(page).getByTestId("task-quick-title")).toHaveAttribute("placeholder", new RegExp(`^${day()} ·`));
});
withTasks("tasks-reminder", async (page, { preview }) => {
  await calendar(page);
  await openTask(page, preview);
  await button(page.getByTestId("detail-reminders"), "添加提醒").click();
  const reminder = dialog(page, "添加任务提醒");
  await fillDate(reminder, `${day(1)}T09:30`);
  await expect(button(reminder, "保存提醒")).toBeEnabled();
  await dateSegment(reminder, "year").focus();
});
withTasks("tasks-detail", async (page, { draft }) => {
  await openTask(page, draft);
  await page.mouse.move(0, 0);
  await expect(page.getByTestId("task-pane")).toHaveAttribute("data-layout", "split");
  await expect(taskRow(page, draft.id).getByTestId("task-chain-toggle")).toBeVisible();
  const body = page.getByTestId("task-detail-editor").getByTestId("task-body");
  await expect(body).toContainText(draft.body.split("\n")[0]!);
  await expect(body.locator("[data-wiki-link]")).toBeVisible();
});
withTasks(
  "tasks-detail-narrow-dark",
  async (page, { draft }) => {
    await openTask(page, draft);
    const pane = page.getByTestId("task-pane");
    await expect(pane).toHaveAttribute("data-layout", "stack");
    await expect(pane).toHaveAttribute("data-detail", "open");
    await expect(pane.getByTestId("task-pane-back")).toBeVisible();
    const body = pane.getByTestId("task-detail-editor").getByTestId("task-body");
    await expect(body).toContainText(draft.body.split("\n")[0]!);
    await expect(body.locator("[data-wiki-link]")).toBeVisible();
    const reader = body.getByTestId("editor-scroll-container");
    await expect.poll(() => reader.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    const dependency = pane.getByTestId("task-dependencies").getByRole("button", { name: previewTitle, exact: true });
    await dependency.scrollIntoViewIfNeeded();
    await expect(dependency).toBeInViewport({ ratio: 0.75 });
    await body.scrollIntoViewIfNeeded();
  },
  390,
);

function createTaskState(id: string, label: string, agent = false) {
  withTasks(id, async (page) => {
    if (agent) {
      await page.route("**/api/v1/call", (route) => {
        if (route.request().postDataJSON()?.capability !== "homecli.runtime.catalog.detect") return route.continue();
        return route.fulfill({ json: { ok: true, data: [{ id: "codex", displayName: "Codex", headless: true, installed: true }] } });
      });
    }
    await page.getByTestId("task-new").click();
    const editor = page.getByTestId("task-editor");
    await editor.getByRole("textbox", { name: "任务名称" }).fill(label);
    if (agent) {
      await editor.getByTestId("task-type").selectOption("agent");
      const execution = editor.getByTestId("task-agent-fields");
      const space = execution.getByRole("combobox", { name: "工作目录（Space）" });
      const option = space.locator('option[value]:not([value=""])').first();
      await expect(option).toBeAttached();
      const spaceId = (await option.getAttribute("value"))!;
      await space.selectOption(spaceId);
      const cli = execution.getByRole("combobox", { name: "任务 CLI", exact: true });
      await cli.selectOption("codex");
      await cli.evaluate((field) => field.scrollIntoView({ block: "center" }));
      await expect(execution.locator("legend")).toBeInViewport({ ratio: 1 });
      await expect(space).toBeInViewport({ ratio: 1 });
      await expect(space).toHaveValue(spaceId);
      await expect(cli).toBeInViewport({ ratio: 1 });
      await expect(cli).toHaveValue("codex");
    } else {
      await expect(editor.getByTestId("task-body")).toBeInViewport({ ratio: 1 });
    }
  });
}
createTaskState("tasks-new-personal", "校对评审稿");
createTaskState("tasks-new-agent", "生成验收摘要", true);

withTasks("tasks-batch", async (page) => {
  await openFolder(page);
  await button(taskView(page), "批量选择").click();
  await button(taskView(page), "全选").click();
  await expect(taskView(page).getByRole("checkbox", { checked: true })).toHaveCount(3);
});
withTasks("tasks-copy", async (page) => {
  await openFolder(page);
  await taskView(page).getByTestId("task-folder-menu-open").click();
  await page.getByTestId("task-folder-menu").getByRole("menuitem", { name: "复制分类", exact: true }).click();
  await button(page.getByTestId("task-copy-dialog"), "复制").click();
  const receipt = page.getByTestId("task-copy-receipt");
  await expect(receipt).toContainText(siteName + " 副本");
  await button(receipt.locator(".hu-modal-footer"), "关闭").click();
  await expect(receipt).toBeHidden();
  await title(page, siteName + " 副本");
  const names = page.getByTestId("task-folder-link").locator(".tasks-truncate");
  await expect
    .poll(async () => {
      const labels = await names.allTextContents();
      const source = labels.indexOf(siteName);
      return source < 0 ? [] : labels.slice(source, source + 3);
    })
    .toEqual([siteName, siteName + " 副本", "周报"]);
  await page.mouse.move(0, 0);
});
withTasks("tasks-dispatch", async (page, { draft, preview }) => {
  await openFolder(page);
  await openTask(page, preview);
  const agent = page.getByTestId("detail-agent");
  const card = agent.getByTestId("task-dispatch-card");
  await expect(card).toContainText("未派发");
  await expect(card.getByTestId("task-readiness-reasons").locator("li")).toHaveText([`等待前置「${taskTitle}」`]);
  await expect(card).not.toContainText(draft.id);
  await expect(button(card, "派发给 Agent")).toBeDisabled();
  await card.scrollIntoViewIfNeeded();
  await expect(agent.getByRole("heading", { name: "Agent 执行" })).toBeInViewport();
  await expect(button(card, "派发给 Agent")).toBeInViewport();
});
withTasks("tasks-empty", async (page) => {
  await folder(page, emptyName);
  await openFolder(page, emptyName);
  const empty = taskView(page).getByTestId("task-empty");
  await expect(empty).toBeVisible();
  await empty.getByRole("heading").click();
  const activeFolder = page.locator(".tasks-folderline.active");
  await expect(activeFolder.locator(":focus")).toHaveCount(0);
  await expect(activeFolder.locator(".tasks-folder-actions")).toHaveCSS("opacity", "0");
});

const coastTitle = "海岸踏查的取景笔记";
const coastBody = "沿着步道走到岬角，第一处开阔的视野正好能看见整条海岸线。下次整理影像时，先从这张照片开始。";
const archivedCapture = "保存上一轮采访提纲";
const imageName = "岬角与海岸线.jpg";
const inboxPane = (page: Page) => page.getByTestId("inbox-pane");
const inboxRecord = (page: Page, name = coastTitle) => inboxPane(page).getByRole("tabpanel").getByTestId("capture-item").filter({ hasText: name });
const seedCoast: Setup = {
  seed(vault) {
    const assets = path.resolve(import.meta.dirname, "../../.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/assets");
    copyFileSync(path.join(assets, "jungle-coast.jpg"), path.join(vault, imageName));
    copyFileSync(path.join(assets, "watery-view.jpg"), path.join(vault, "隔水望岸.jpg"));
    copyFileSync(path.join(assets, "view-from-the-sky.jpg"), path.join(vault, "高处的水湾.jpg"));
    writeFileSync(path.join(vault, coastTitle + ".md"), "# " + coastTitle + "\n\n" + coastBody);
  },
};

async function seedInbox(page: Page) {
  for (const [name, body] of [
    ["整理这周的路线草图", "把沿途停留点标在草图上，留给下一次踏查使用。"],
    ["周五读书会的三个问题", "带上上次没来得及展开的段落，在会前发给大家。"],
    ["补记水面的颜色", "下午的水面比上午更清透，适合和岸边那张照片并排看。"],
    ["下次访谈前，再走一遍导览", "第一次打开 Vault 时，看看哪一步需要停下来想。"],
    [coastTitle, coastBody + "\n\n![[岬角与海岸线.jpg]]"],
  ] as const)
    await call(page, "inbox.capture", { title: name, body });
  const archived = await call<{ id: string }>(page, "inbox.capture", { title: archivedCapture, body: "保留原始提纲，后续采访可以再回看。" });
  await call(page, "inbox.dismiss", { id: archived.id });
}

const withInbox = (id: string, enter: (page: Page) => Promise<void>) =>
  capture(
    id,
    async ({ page }) => {
      await seedInbox(page);
      await rail(page, "收件箱");
      await expect(inboxRecord(page)).toBeVisible();
      await enter(page);
    },
    seedCoast,
  );

async function expectCoastReading(page: Page) {
  const pane = inboxPane(page);
  await expect(pane.getByRole("heading", { name: coastTitle, exact: true })).toBeVisible();
  const photo = button(pane, `打开关联图片 ${imageName}`).locator("img");
  await expect(photo).toBeInViewport();
  await expect.poll(() => photo.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
}

async function readInbox(page: Page, layout: "stack" | "split") {
  if (layout === "stack") await limitModuleWidth(page, "inbox-module", 420);
  const pane = inboxPane(page);
  await expect(pane).toHaveAttribute("data-layout", layout);
  const record = inboxRecord(page);
  await record.click();
  if (layout === "stack") await expect(pane).toHaveAttribute("data-detail", "open");
  else await expect(record).toBeVisible();
  await expect(pane.getByRole("heading", { name: coastTitle, exact: true })).toBeVisible();
}
withInbox("motion-01-inbox-push", (page) => readInbox(page, "stack"));
withInbox("motion-15-inbox-split", (page) => readInbox(page, "split"));
withInbox("motion-03-tabs", async (page) => {
  await readInbox(page, "split");
  await expect(inboxRecord(page)).toHaveAttribute("aria-current", "true");
  await rail(page, "工作台");
  await rail(page, "知识库");
  const tab = page.getByTestId("workbench-tabs").getByRole("tab", { name: "收件箱", exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  await expect(page.locator('.shell-page-surface > [data-layer="leaving"]')).toHaveCount(0);
  await expect(inboxRecord(page)).toHaveAttribute("aria-current", "true");
  await expectCoastReading(page);
});
capture("motion-04-rail", async ({ page }) => {
  await rail(page, "收件箱");
  await rail(page, "邮件");
  const card = page.getByTestId("mail-no-accounts").locator(".hu-mail-account-empty-card");
  await expect(card.getByRole("heading", { name: "还没有邮箱账户", exact: true })).toBeVisible();
  await expect.poll(() => card.evaluate((element) => Math.abs(element.getBoundingClientRect().height - 194))).toBeLessThanOrEqual(2);
});
withInbox("motion-05-new", async (page) => {
  await button(page, "展开完整编辑").click();
  await page.getByTestId("quick-capture-dialog").getByRole("textbox", { name: "标题", exact: true }).fill("补记海岸步道");
});
withInbox("motion-05-filter", async (page) => {
  await button(page, "筛选").click();
  await expect(page.getByTestId("inbox-filter-dialog")).toBeVisible();
});
withInbox("motion-06-drawer-dark", async (page) => {
  await readInbox(page, "split");
  await page.getByTestId("workbench-nav-button").click();
  const drawer = page.getByTestId("workbench-drawer");
  await expect(drawer).toHaveAttribute("data-side", "left");
  const current = drawer.getByTestId("drawer-module-inbox");
  await expect(current).toHaveAttribute("aria-current", "page");
  await expect(current).toHaveCSS("background-color", "rgb(59, 43, 36)");
  await expect(current).toHaveCSS("color", "rgb(250, 249, 245)");
});

async function revealDelete(page: Page) {
  const more = button(inboxPane(page), coastTitle + "的操作");
  await more.press("Enter");
  await expect(more).toHaveAttribute("aria-expanded", "true");
  const remove = button(inboxPane(page), "删除 " + coastTitle);
  await expect(remove).toBeFocused();
  return remove;
}
withInbox("motion-07-delete", async (page) => {
  await (await revealDelete(page)).click();
  const confirm = page.getByTestId("inbox-delete-dialog");
  await expect(confirm).toBeVisible();
  const target = confirm.getByRole("group", { name: "删除对象" });
  await expect(target.locator("strong")).toHaveText(coastTitle);
  await expect(target).toHaveText(coastTitle);
  await expect(button(confirm, "取消")).toBeFocused();
});
withInbox("motion-08-search", async (page) => {
  await page.getByTestId("search-toggle").click();
  const palette = page.getByTestId("command-palette");
  const input = palette.getByRole("combobox", { name: "搜索模块、命令和内容" });
  await input.fill("海岸");
  const first = page.getByRole("listbox", { name: "搜索结果" }).getByRole("option").first();
  await expect(first).toHaveAccessibleName(`${coastTitle} ${coastTitle}.md`);
  await expect(first).toHaveAttribute("aria-selected", "true");
  await expect(input).toHaveAttribute("aria-activedescendant", (await first.getAttribute("id"))!);
  await expect(first).toHaveCSS("background-color", "rgb(245, 240, 232)");
  await expect(first).toHaveCSS("border-top-color", "rgb(204, 120, 92)");
});
withInbox("motion-09-category", async (page) => {
  const tab = page.getByRole("tablist", { name: "收集状态" }).getByRole("tab", { name: "已归档", exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  await expect(inboxRecord(page, archivedCapture)).toBeVisible();
});
withInbox("motion-10-tour", async (page) => {
  await page.getByTestId("workbench-nav-button").click();
  await page.getByTestId("drawer-tour").click();
  const tour = page.getByTestId("workbench-tour");
  const second = button(tour, "转到第2页");
  await second.click();
  await expect(second).toHaveAttribute("aria-current", "step");
  await expect(tour.getByTestId("tour-pager")).toHaveCSS("scrollbar-width", "none");
  expect(await tour.evaluate((element) => getComputedStyle(element, "::backdrop").backdropFilter)).toBe("none");
  expect(await tour.evaluate((element) => getComputedStyle(element, "::backdrop").backgroundColor)).toBe("rgba(20, 20, 19, 0.4)");
});
withInbox("motion-13-reveal", async (page) => {
  await readInbox(page, "split");
  const record = inboxRecord(page);
  const more = button(inboxPane(page), coastTitle + "的操作");
  await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(record).toHaveAttribute("aria-current", "true");
  const remove = button(inboxPane(page), "删除 " + coastTitle);
  await expect(remove).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() =>
      remove.evaluate((element) => {
        const action = element.getBoundingClientRect();
        const scroller = element.parentElement!;
        const row = scroller.getBoundingClientRect();
        const face = scroller.querySelector(".hu-swipe-row-face")!.getBoundingClientRect();
        return Math.max(Math.abs(action.right - row.right), Math.abs(action.top - row.top), Math.abs(action.height - row.height), Math.abs(action.left - face.right));
      }),
    )
    .toBeLessThanOrEqual(1);
  await expectCoastReading(page);
});

async function imageDetail(page: Page) {
  await rail(page, "知识库");
  await treeItem(page, imageName).click();
  const image = page.getByTestId("file-image");
  const back = button(page, "返回图片目录");
  await expect(image).toBeVisible();
  await back.click();
  await page.locator(`[data-image-tile][data-image-path="${imageName}"]`).click();
  await expect(image).toHaveAttribute("alt", imageName);
  await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator("[data-shared-image]")).toHaveCount(0);
}
capture(
  "motion-02-image",
  async ({ page }) => {
    await imageDetail(page);
    const metadata = page.locator(".notes-image-pane:not([hidden]) .notes-image-metadata");
    await expect(metadata).toBeInViewport();
    await expect.poll(() => metadata.evaluate((element) => Math.round(element.getBoundingClientRect().width))).toBe(694);
  },
  seedCoast,
);
capture(
  "motion-16-image-collapsed",
  async ({ page }) => {
    await imageDetail(page);
    const detail = page.locator(".notes-image-pane:not([hidden]) .hu-collapsible-header");
    await detail.evaluate((element) => element.scrollTo({ top: element.scrollHeight, behavior: "instant" }));
    await expect
      .poll(() =>
        detail.evaluate((element) => {
          const cover = element.querySelector(".hu-collapsible-header-cover")!.getBoundingClientRect();
          return cover.bottom <= element.getBoundingClientRect().top + 1;
        }),
      )
      .toBe(true);
    await expect(button(detail, "返回图片目录")).toBeInViewport();
    await expect(detail.getByRole("heading", { name: "文件信息", exact: true })).toBeInViewport();
    await expect(detail.locator(".notes-image-metadata")).toBeInViewport({ ratio: 1 });
  },
  seedCoast,
);

function mailState(id: string, step: 1 | 2 | 3) {
  capture(id, async ({ page, defer }) => {
    const imap = await openImapFixture({ stallList: step === 2 });
    defer(imap.close);
    await rail(page, "邮件");
    await button(page.getByTestId("mail-no-accounts"), "添加第一个邮箱").click();
    const account = dialog(page, "添加邮箱");
    await account.getByLabel("邮箱地址（必填）").fill("reader@example.test");
    await account.getByLabel("显示名称").fill("工作邮箱");
    await account.locator('input[name="password"]').fill("stage1-visual-loopback");
    await account.getByLabel("IMAP 主机").fill("127.0.0.1");
    await account.getByLabel("IMAP 端口").fill(String(imap.port));
    await account.getByLabel("IMAP 安全模式").selectOption("none");
    await account.getByLabel("启用 SMTP 发送").uncheck();
    const current = account.locator('[aria-current="step"]');
    await expect(current).toHaveText("1/3 账户信息");
    if (step === 1) return;
    await button(account, "下一步").click();
    if (step === 2) {
      await expect(current).toHaveText("2/3 验证连接");
      await expect(account.getByRole("status").filter({ hasText: "正在验证连接" })).toBeVisible();
      return;
    }
    await expect(current).toHaveText("3/3 选择文件夹");
    await expect(account.getByText(/IMAP 连接成功/)).toBeVisible();
  });
}
mailState("motion-11-mail-account", 1);
mailState("motion-11-mail-verify", 2);
mailState("motion-11-mail-folders", 3);

async function editHome(page: Page) {
  await rail(page, "工作台");
  await page.getByTestId("home-customize").click();
  return page.getByTestId("home-dashboard");
}
capture("motion-12-flip", async ({ page }) => {
  const home = await editHome(page);
  await button(home, "添加卡片").click();
  const catalog = dialog(page, "添加卡片");
  const flip = button(catalog, "查看 专注 的参数");
  await flip.click();
  await expect(flip).toHaveAttribute("aria-pressed", "true");
  await expect(catalog.locator(".hu-dashboard-catalog-card[data-flipped] .hu-dashboard-flip-back")).not.toHaveAttribute("inert");
});
capture("motion-14-sort", async ({ page, defer }) => {
  const home = await editHome(page);
  // A dirty layout draft joins the window exit transaction; discard it after the screenshot so the fixture can close.
  defer(() => button(home, "取消编辑").click());
  // The prototype reorders a list. The production board exposes those controls in its single-column layout.
  await limitModuleWidth(page, "home-module", 620);
  const canvas = home.locator(".hu-dashboard-canvas");
  await expect(canvas).toHaveAttribute("data-dashboard-narrow", "true");
  const tiles = canvas.locator("[data-sortable-id]");
  await expect(tiles.nth(1)).toBeVisible();
  const firstId = (await tiles.nth(0).getAttribute("data-sortable-id"))!;
  const secondId = (await tiles.nth(1).getAttribute("data-sortable-id"))!;
  await tiles.nth(0).locator("[data-sortable-handle]").press("ArrowDown");
  await expect(tiles.nth(0)).toHaveAttribute("data-sortable-id", secondId);
  await expect(tiles.nth(1)).toHaveAttribute("data-sortable-id", firstId);
  await expect(canvas.locator("[data-sortable-lifted]")).toHaveCount(0);
  await expect(home.getByTestId("home-dashboard-save")).toBeEnabled();
});

capture("motion-ssh-drawer", async ({ page, defer }) => {
  const password = "stage1-visual-loopback";
  const server = await startFakeSsh({ password });
  defer(server.close);
  server.fs.files.set("/home/test/README.md", Buffer.from("# 海岸影像样例\n"));
  const name = "海岸归档主机";
  await call(page, "ssh.hosts.configure", {
    name,
    host: "127.0.0.1",
    user: "fixture",
    port: server.port,
    authKind: "password",
    expectedRevision: null,
    vaultPassphrase: "ssh-fixture-wrap",
    credentials: [{ purpose: "password", action: "replace", value: password }],
  });
  await rail(page, "远程连接");
  const ssh = page.getByTestId("ssh-module");
  await limitModuleWidth(page, "ssh-module", 840);
  await button(await sshSidebar(page), /^海岸归档主机(?: |$)/)
    .first()
    .click();
  await button(ssh, /^(连接|重新连接)$/).click();
  await button(page.getByTestId("hostkey-dialog"), "信任并连接").click();
  await expect(ssh.getByTestId("terminal-view").first()).toHaveAttribute("data-state", "open");
  const panel = button(ssh.locator(".ssh-connection-workspace"), "面板");
  await expect(panel).toHaveAttribute("aria-expanded", "false");
  await panel.click();
  const drawer = dialog(page, "SSH 面板").and(page.locator("dialog:modal"));
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveAttribute("data-side", "right");
  await expect(drawer.getByRole("tab", { name: "文件", exact: true })).toHaveAttribute("aria-selected", "true");
  const files = drawer.getByTestId("files-panel");
  await expect(files.getByTestId("files-path")).toHaveText("/home/test");
  await expect(button(files, "README.md")).toBeVisible();
  await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])).toEqual([1280, 800, 1]);
});
capture(
  "motion-homecli-space",
  async ({ page }) => {
    await rail(page, "HomeCLI");
    await page.getByTestId("space-new").click();
    await expect(dialog(page, "新建 Space")).toBeVisible();
  },
  {
    async env(defer) {
      const core = await startHcMachineCore();
      defer(core.close);
      return { HUHU_HOMECLI_CORE_ENDPOINT: core.endpoint, HUHU_HOMECLI_CORE_SESSION: "stage1-visual", HUHU_HOMECLI_ISOLATED_CORE: "1" };
    },
  },
);
capture("motion-ledger-import", async ({ page }) => {
  await rail(page, "账本");
  await button(page.getByTestId("ledger-module"), "创建第一个账本").click();
  const create = page.getByRole("dialog", { name: /^(创建|新建)账本$/ });
  await create.getByLabel("账本名称").fill("日常记账");
  await create.getByLabel("默认币种").selectOption("TWD");
  await create.getByLabel("首个资金账户").fill("银行");
  await button(create, /^(创建|新建)账本$/).click();
  await expect(create).toBeHidden();
  await page.getByTestId("ledger-nav-backups").click();
  await button(page.getByTestId("ledger-module"), "打开导入向导").click();
  const importDialog = dialog(page, "导入账单");
  await expect(importDialog.locator('input[type="file"]')).toHaveCount(1);
  await expect(importDialog.getByText("选择文件", { exact: true })).toBeVisible();
});
capture("motion-safe-entry", async ({ page }) => {
  await rail(page, "保险箱");
  await expect(page.getByTestId("safe-setup")).toBeVisible();
  await page.getByLabel("主密码", { exact: true }).fill("stage1 visual fixture vault");
  await page.getByLabel("确认主密码", { exact: true }).fill("stage1 visual fixture vault");
  await page.getByLabel("我已了解").check();
  await button(page, "创建保险箱").click();
  await page.getByTestId("safe-new").click({ timeout: 15_000 });
  await expect(page.getByTestId("safe-item-dialog")).toBeVisible();
});
