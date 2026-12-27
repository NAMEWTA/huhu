import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Locator,
  type Page,
} from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Settings } from "../../../packages/contracts/src/index.js";
import { electronEnvironment, openApp, rmTree, root, testEnv, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const wide = { width: 1440, height: 900 };
const capture = process.env.HUHU_P7_CAPTURE === "1";
const output = process.env.HUHU_P7_DIR ?? "";
type Desktop = Pick<Awaited<ReturnType<typeof openApp>>, "app" | "page">;
const button = (scope: Locator | Page, name: string) => scope.getByRole("button", { name, exact: true });
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const rail = (page: Page) => page.getByRole("navigation", { name: "功能图标栏" });
const home = (page: Page) => rail(page).locator('[data-module-id="home"]');
const customize = (page: Page) => page.getByTestId("home-customize");
const settings = (page: Page) => call<Settings>(page, "settings.get", {});

test.beforeAll(() => {
  if (capture && !output?.trim()) throw new Error("HUHU_P7_CAPTURE=1 需要设置 HUHU_P7_DIR");
});

async function nativeWindow(app: ElectronApplication) {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]!;
    return {
      bounds: win.getBounds(),
      content: win.getContentBounds(),
      minimum: win.getMinimumSize(),
      zoom: win.webContents.getZoomFactor(),
      platform: process.platform,
      versions: process.versions,
    };
  });
}

// Keep the interaction and viewport assertions active even when evidence output is off.
async function scene({ app, page }: Desktop, key: string, anchor: Locator, viewport = wide) {
  await test.step(key, async () => {
    await expect(anchor).toBeVisible();
    await expect(anchor).toBeInViewport();
    await expect.poll(() => page.evaluate(() => ({ width: innerWidth, height: innerHeight }))).toEqual(viewport);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(1);
    if (!capture) return;
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    const png = await page.screenshot({ animations: "disabled", scale: "css" });
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([viewport.width, viewport.height]);
    const measurements = await page.evaluate(() => {
      const html = document.documentElement;
      const style = getComputedStyle(html);
      const controls = Array.from(
        document.querySelectorAll<HTMLElement>(
          'button, input, select, textarea, [role="tab"], [role="menuitem"], [role="switch"], [role="dialog"]',
        ),
      )
        .filter((node) => {
          const r = node.getBoundingClientRect();
          return (
            r.width &&
            r.height &&
            r.right > 0 &&
            r.bottom > 0 &&
            r.x < innerWidth &&
            r.y < innerHeight &&
            !node.closest('[hidden], [aria-hidden="true"]') &&
            getComputedStyle(node).visibility === "visible"
          );
        })
        .map((node) => {
          const r = node.getBoundingClientRect();
          return {
            id: node.dataset.testid,
            role: node.getAttribute("role") ?? node.localName,
            label: node.getAttribute("aria-label") ?? node.innerText?.trim().slice(0, 80),
            x: r.x,
            y: r.y,
            w: r.width,
            h: r.height,
            focus: document.activeElement === node,
            selected: node.getAttribute("aria-selected"),
            font: getComputedStyle(node).fontSize,
          };
        });
      return {
        w: innerWidth,
        h: innerHeight,
        dpr: devicePixelRatio,
        theme: html.dataset.theme,
        mode: html.dataset.mode,
        density: html.dataset.density,
        motion: html.dataset.motion,
        motionPreference: html.dataset.motionPreference,
        font: style.getPropertyValue("--font-size").trim(),
        rootFont: style.fontSize,
        controls,
      };
    });
    const evidence = {
      key,
      ...measurements,
      requested: viewport,
      native: await nativeWindow(app),
      anchor: await anchor.boundingBox(),
      sha256: createHash("sha256").update(png).digest("hex"),
      capturedAt: new Date().toISOString(),
    };
    await mkdir(output, { recursive: true });
    await writeFile(path.join(output, key + ".png"), png, { flag: "wx" });
    await writeFile(path.join(output, key + ".json"), JSON.stringify(evidence, null, 2) + "\n", { flag: "wx" });
  });
}

async function workbench(
  run: (desktop: Desktop) => Promise<void>,
  plugins: Record<string, boolean> = {},
  native = false,
) {
  test.setTimeout(150_000);
  const desktop = await openApp({}, withPluginChoices(plugins));
  try {
    const { page } = desktop;
    await page.emulateMedia({ colorScheme: "light" });
    if (!native) await page.setViewportSize(wide);
    await engineReady(page);
    await expect(customize(page)).toBeEnabled({ timeout: 20_000 });
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "claude");
    await expect(page.locator("html")).toHaveAttribute("data-density", "default");
    await expect(page.locator("html")).toHaveCSS("--font-size", "14px");
    await run(desktop);
  } finally {
    await desktop.close();
  }
}

test("P7 U02 新用户启动和三页导览，完成与跳过后归焦", async () => {
  const profile = await mkdtemp(path.join(tmpdir(), "huhu-p7-launch-"));
  let app: ElectronApplication | undefined;
  try {
    const env = testEnv();
    delete env.HUHU_VAULT;
    app = await electron.launch({
      args: [root, "--no-sandbox", "--user-data-dir=" + profile],
      env: electronEnvironment(env),
    });
    const page = await app.firstWindow();
    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize(wide);
    const trigger = page.getByTestId("vault-tour");
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20_000 });
    for (const id of ["vault-open", "vault-demo", "vault-new", "vault-import"])
      await expect(page.getByTestId(id)).toBeEnabled();
    await scene({ app, page }, "start", trigger);
    await trigger.click();
    const tour = page.getByTestId("workbench-tour");
    const next = tour.getByTestId("tour-next");
    await expect(tour.getByTestId("tour-pager")).toBeFocused();
    for (const [i, key] of ["start-tour", "start-tour-quick-note", "start-tour-notes"].entries()) {
      const dot = tour.locator(".shell-tour-dot").nth(i);
      await expect(dot).toHaveAttribute("aria-current", "step");
      if (i === 2) await expect(next).toHaveText("完成");
      await scene({ app, page }, key, dot);
      await next.click();
    }
    await expect(trigger).toBeFocused();
    await trigger.click();
    await tour.getByTestId("tour-skip").click();
    await expect(tour).toBeHidden();
    await expect(trigger).toBeFocused();
  } finally {
    try {
      await app?.close();
    } finally {
      rmTree(profile);
    }
  }
});

test("P7 U02 桌面窗口下限、六档内容视口与宽窄导航恢复", async () => {
  await workbench(
    async (desktop) => {
      const { app, page } = desktop;
      expect((await nativeWindow(app)).minimum[0]).toBe(820);
      const nav = page.getByTestId("workbench-nav-button");
      const drawer = page.getByTestId("workbench-drawer");
      for (const [width, height] of [
        [1440, 900],
        [1280, 800],
        [1024, 768],
        [820, 680],
        [819, 680],
        [800, 680],
      ] as const) {
        await app.evaluate(
          ({ BrowserWindow }, size) => {
            const win = BrowserWindow.getAllWindows()[0]!;
            if (win.isMaximized()) win.unmaximize();
            win.setContentSize(size.width, size.height);
          },
          { width, height },
        );
        // A native window cannot shrink below 820. Measure that clamp separately from the renderer.
        await expect.poll(async () => (await nativeWindow(app)).content.width).toBe(Math.max(width, 820));
        if (width < 820) await page.setViewportSize({ width, height });
        if (width <= 820) {
          await expect(rail(page)).toHaveCount(0);
          await nav.click();
          await expect(drawer).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(drawer).toBeHidden();
          await expect(nav).toBeFocused();
        } else {
          await expect(home(page)).toHaveAttribute("aria-current", "page");
        }
        await scene(desktop, "window-" + width, customize(page), { width, height });
      }
      await app.evaluate(
        ({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]!.setContentSize(size.width, size.height),
        wide,
      );
      await page.setViewportSize(wide);
      await expect(home(page)).toHaveAttribute("aria-current", "page");
      await expect(drawer).toBeHidden();
    },
    {},
    true,
  );
});

async function cancelEdit(page: Page) {
  await button(page, "取消编辑").click();
  await expect(customize(page)).toBeFocused();
}

async function catalog(page: Page) {
  await button(page, "添加卡片").click();
  const panel = dialog(page, "添加卡片");
  await expect(panel.getByLabel("搜索卡片")).toBeVisible();
  return panel;
}

test("P7 U03 空资料库保留默认卡片，取消自定义不写布局", async () => {
  await workbench(async (desktop) => {
    const { page } = desktop;
    const board = () => call(page, "home.dashboard.get", {});
    const before = await board();
    await expect(page.getByTestId("card-tasks")).toContainText("任务都完成了");
    expect(await call(page, "tasks.list", { category: "all" })).toEqual([]);
    await scene(desktop, "empty", button(page, "关闭欢迎卡片"));
    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    const current = home(page);
    await expect.soft(rail(page)).toHaveCSS("width", coarse ? "53px" : "45px");
    await expect.soft(current).toHaveCSS("width", coarse ? "44px" : "41px");
    const hit = (await current.boundingBox())!;
    const glyph = (await current.locator("svg").boundingBox())!;
    expect.soft(glyph.width).toBe(coarse ? 18 : 15);
    expect.soft(Math.abs(glyph.x + glyph.width / 2 - hit.x - hit.width / 2)).toBeLessThanOrEqual(0.5);
    if (!coarse) {
      const module = page.getByTestId("home-module");
      const titlebar = page.getByTestId("window-titlebar");
      await expect.soft(titlebar).toHaveCSS("height", "40px");
      const chrome = (await titlebar.boundingBox())!;
      expect.soft((await module.boundingBox())!.y).toBe(chrome.y + chrome.height);
      await expect.soft(page.locator(".shell-status-bar")).toHaveCSS("height", "28px");
      const head = module.locator(".hu-page-head");
      await expect.soft(head.getByRole("heading", { name: "首页工作室" })).toBeVisible();
      await expect.soft(head.getByRole("button", { name: "关闭欢迎卡片" })).toBeVisible();
      await expect.soft(module.locator(".shell-home-scroll .shell-home-welcome")).toHaveCount(0);
      const tasks = (await page.getByTestId("card-tasks-tasks").boundingBox())!;
      const header = (await head.boundingBox())!;
      const metrics = (await page.getByTestId("card-open").boundingBox())!;
      expect.soft(metrics.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
      expect.soft(tasks.y).toBeGreaterThanOrEqual(metrics.y + metrics.height - 1);
      expect.soft(Math.round(tasks.y)).toBeLessThanOrEqual(312);
      expect.soft(tasks.height).toBe(324);
    }
    await customize(page).click();
    await expect(page.getByTestId("home-dashboard-save")).toBeDisabled();
    await scene(desktop, "empty-edit", button(page, "添加卡片"));
    await cancelEdit(page);
    expect(await board()).toEqual(before);
  });
});

async function studio(run: (desktop: Desktop) => Promise<void>) {
  await workbench(
    async (desktop) => {
      const { page } = desktop;
      const due = new Intl.DateTimeFormat("sv-SE", { timeZone: (await settings(page)).dateTime.zone }).format(
        new Date(),
      );
      await call(page, "vault.update", { name: "山海工作室" });
      await call(page, "tasks.create", { title: "核对旅行书单", due });
      await call(page, "tasks.create", { title: "下月归档", due: "2099-12-31" });
      await page.reload();
      await engineReady(page);
      await expect(page.getByTestId("vault-name")).toContainText("山海工作室");
      await expect(page.getByTestId("card-tasks")).toContainText("核对旅行书单");
      await run(desktop);
    },
    { tasks: true, notes: true },
  );
}

test("全局新建直达任务与速记", async () => {
  await workbench(
    async ({ page }) => {
      const trigger = page.getByTestId("global-create");
      const group = page.getByRole("group", { name: "快捷新建" });
      const task = button(group, "新建任务");
      const note = button(group, "新建笔记");
      const record = button(group, "记一笔");
      const book = await call<{ id: string }>(page, "ledger.books.create", {
        name: "出游",
        defaultCurrency: "CNY",
        firstAccount: { name: "现金" },
      });
      await expect(page.getByTestId("home-quick")).toHaveCount(0);
      await expect(page.getByTestId("capture-trigger")).toHaveCount(0);
      await expect(page.getByTestId("card-inbox")).toHaveCount(0);
      await expect(trigger).toHaveCount(1);
      await trigger.press("ArrowDown");
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      await expect(group.getByRole("button")).toHaveText(["新建任务", "新建笔记", "记一笔"]);
      await expect(task).toBeFocused();
      const anchor = (await trigger.boundingBox())!;
      expect((await task.boundingBox())!.y).toBeGreaterThanOrEqual(anchor.y + anchor.height);
      await task.press("ArrowDown");
      await expect(note).toBeFocused();
      await note.press("Escape");
      await expect(trigger).toBeFocused();
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
      await trigger.press("End");
      await expect(record).toBeFocused();
      await record.press("Tab");
      await expect(group).toBeHidden();
      await expect(trigger).not.toBeFocused();

      const taskForm = page.getByTestId("task-editor");
      await trigger.click();
      await task.click();
      await button(taskForm, "取消").click();
      await expect(home(page)).toHaveAttribute("aria-current", "page");
      await expect(trigger).toBeFocused();
      await trigger.click();
      await task.click();
      await taskForm.getByRole("textbox", { name: "任务名称" }).fill("核对徒步路线");
      await taskForm.getByTestId("task-save").click();
      await expect(taskForm).toBeHidden();
      await expect(page.getByTestId("task-detail").getByTestId("detail-title")).toHaveValue("核对徒步路线");

      const form = page.getByTestId("quick-new-note");
      const name = form.getByLabel("笔记名称");
      const template = form.getByLabel("笔记模板");
      const create = button(form, "创建笔记");
      const paths = async () => (await call<{ path: string }[]>(page, "notes.list", {})).map((entry) => entry.path);
      const before = await paths();
      await trigger.click();
      await note.click();
      await expect(template).toHaveValue("blank");
      await template.selectOption("quick-note");
      await name.fill("取消的速记");
      await name.press("Escape");
      await expect(form).toBeHidden();
      await expect(trigger).toBeFocused();
      await expect(page.getByTestId("task-detail")).toBeVisible();
      expect(await paths()).toEqual(before);

      await page.keyboard.press("Control+Shift+n");
      await expect(template).toHaveValue("quick-note");
      await expect(name).toBeFocused();
      await expect(name).toHaveValue(/^\d{4}-\d{2}-\d{2} $/);
      await name.fill("山行速记");
      await create.click();
      const notes = page.getByTestId("notes-module");
      const editor = notes
        .getByRole("tabpanel", { name: "山行速记", exact: true })
        .getByTestId("markdown-editor")
        .locator(".ProseMirror");
      await expect(editor).toContainText("下一步");
      const read = async () => (await call<{ text: string }>(page, "notes.read", { path: "山行速记.md" })).text;
      const original = await read();
      expect(original).toMatch(/^# 山行速记[\s\S]*## 想法[\s\S]*## 来源[\s\S]*## 下一步/);
      await trigger.click();
      await note.click();
      await name.fill("山行速记");
      await create.click();
      await expect(form.getByRole("alert")).toBeVisible();
      await expect(name).toHaveValue("山行速记");
      await expect(template).toHaveValue("blank");
      expect(await read()).toBe(original);
      await name.fill("普通笔记");
      await create.click();
      await expect(
        notes.getByTestId("document-tabs").getByRole("tab", { name: "普通笔记", exact: true }),
      ).toHaveAttribute("aria-selected", "true");
      expect((await paths()).filter((path) => !before.includes(path)).sort()).toEqual(["山行速记.md", "普通笔记.md"]);

      await trigger.click();
      await record.click();
      const entry = page.getByTestId("ledger-record-form");
      await entry.getByLabel("事项").fill("车票");
      await entry.getByLabel("金额", { exact: true }).fill("25.00");
      await button(entry, "保存流水").click();
      await expect(entry).toBeHidden();
      expect(await call(page, "ledger.records.list", { bookId: book.id })).toMatchObject({
        total: 1,
        rows: [{ title: "车票" }],
      });
      await page.reload();
      await engineReady(page);
      expect(await read()).toBe(original);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
      await trigger.click();
      await expect(group).toBeVisible();
      const box = (await group.boundingBox())!;
      expect(box.y).toBeGreaterThan((await trigger.boundingBox())!.y);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      expect(box.y + box.height).toBeLessThanOrEqual(844);
      expect(
        await group.evaluate((node) =>
          node
            .getAnimations({ subtree: true })
            .some(
              (animation) =>
                animation.effect instanceof KeyframeEffect &&
                animation.effect.getKeyframes().some((frame) => frame.transform),
            ),
        ),
      ).toBe(false);
      await trigger.click();
      await expect(group).toBeHidden();
    },
    { tasks: true, notes: true, ledger: true },
  );
});

test("P7 U03 工作台菜单、键盘与专注模式可返回", async () => {
  await studio(async (desktop) => {
    const { page } = desktop;
    const quick = page.getByTestId("global-create");
    await scene(desktop, "home", customize(page));
    await quick.hover();
    await expect.poll(() => quick.evaluate((node) => node.matches(":hover"))).toBe(true);
    await scene(desktop, "home-hover", quick);
    await page.mouse.move(0, 0);
    await customize(page).focus();
    await scene(desktop, "home-keyboard", customize(page));

    async function dismiss(key: string, trigger: Locator, panel: Locator) {
      await trigger.click();
      await scene(desktop, key, panel);
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(trigger).toBeFocused();
    }
    await dismiss("global-create", quick, page.getByRole("group", { name: "快捷新建" }));
    await dismiss("home-switch", button(page, "切换资料库"), page.getByRole("menu", { name: "资料库菜单" }));
    await dismiss("home-notifications", page.getByTestId("bell"), page.getByTestId("notification-panel"));
    const palette = page.getByTestId("command-palette");
    await page.keyboard.press("Control+k");
    await expect(palette.getByRole("combobox")).toBeFocused();
    await scene(desktop, "home-command", palette);
    await page.keyboard.press("Escape");
    await expect(palette).toBeHidden();
    await dismiss("home-open-tab", button(page, "打开功能标签"), palette);

    await button(page, "专注模式").click();
    const exit = button(page, "退出专注模式");
    await scene(desktop, "home-focus", exit);
    await exit.click();
    await expect(home(page)).toHaveAttribute("aria-current", "page");
    await quick.click();
    await button(page.getByRole("group", { name: "快捷新建" }), "新建笔记").click();
    await scene(desktop, "home-new", page.getByTestId("quick-new-note"));
    await page.keyboard.press("Escape");
    await expect(quick).toBeFocused();
    await expect(customize(page)).toBeEnabled();
    await button(page, "关闭欢迎卡片").click();
    await expect(page.locator("#home-welcome-title")).toBeHidden();
    await scene(desktop, "home-return", quick);
    await page.reload();
    await engineReady(page);
    await expect(customize(page)).toBeEnabled();
    await expect(page.locator("#home-welcome-title")).toHaveCount(0);
  });
});

test("P7 U03 布局备份、目录筛选、草稿离开与隐藏恢复不改原布局", async () => {
  await studio(async (desktop) => {
    const { page } = desktop;
    const board = () => call(page, "home.dashboard.get", {});
    const before = await board();
    const save = page.getByTestId("home-dashboard-save");
    await customize(page).click();
    await expect(save).toBeDisabled();
    await scene(desktop, "home-edit", save);
    await button(page, "恢复布局备份").click();
    const backup = dialog(page, "选择布局备份");
    await scene(desktop, "home-backup", backup);
    await backup.getByLabel("布局备份文件（JSON）").setInputFiles({
      name: "损坏布局.json",
      mimeType: "application/json",
      buffer: Buffer.from("{broken"),
    });
    const failure = page.getByText("所选文件不是可读取的当前格式布局备份。", { exact: true });
    await failure.scrollIntoViewIfNeeded();
    await scene(desktop, "home-invalid", failure);
    await expect(save).toBeDisabled();
    await button(page, "恢复默认布局").click();
    const reset = dialog(page, "恢复默认布局");
    await scene(desktop, "home-reset", reset);
    await button(reset, "返回草稿").click();
    await expect(reset).toBeHidden();
    const panel = await catalog(page);
    const search = panel.getByLabel("搜索卡片");
    await scene(desktop, "home-catalog", panel);
    const flip = button(panel, "查看 专注 的参数");
    await flip.click();
    await expect(flip).toHaveAttribute("aria-pressed", "true");
    const parameters = panel.getByText("专注 · 参数", { exact: true });
    await parameters.scrollIntoViewIfNeeded();
    await scene(desktop, "home-params", parameters);
    await flip.click();
    await search.fill("任务");
    await expect(search).toBeFocused();
    await scene(desktop, "home-input", panel.getByRole("article", { name: "我的任务", exact: true }));
    await search.fill("专注");
    await expect(panel.getByRole("article", { name: "我的任务", exact: true })).toHaveCount(0);
    await scene(desktop, "home-catalog-filter", panel.getByRole("article", { name: "专注", exact: true }));
    await search.fill("未安装的卡片名称");
    await expect(panel.getByRole("article")).toHaveCount(0);
    await scene(desktop, "home-catalog-empty", panel.getByText("没有符合条件的卡片。"));
    // Chromium's search field consumes Escape to clear a non-empty query.
    await search.clear();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();

    await button(page, "设置 我的任务").click();
    const config = dialog(page, "设置 我的任务");
    await scene(desktop, "home-config", config.getByLabel("卡片标题"));
    await page.keyboard.press("Escape");
    await expect(config).toBeHidden();
    const hide = page.locator('[data-instance-id="default-tasks"]').getByRole("checkbox", { name: "隐藏" });
    await hide.check();
    await expect(page.getByTestId("card-tasks")).toHaveCount(0);
    await expect(save).toBeEnabled();
    await scene(desktop, "home-hidden", hide);
    await button(rail(page), "知识库").click();
    const leave = dialog(page, "离开前处理看板草稿");
    await scene(desktop, "home-leave", leave);
    await button(leave, "继续编辑").click();
    await expect(hide).toBeChecked();
    await catalog(page);
    await search.fill("任务");
    const restore = button(panel, "恢复隐藏卡片 我的任务");
    await restore.scrollIntoViewIfNeeded();
    await scene(desktop, "home-catalog-restore", restore);
    await restore.click();
    await expect(hide).not.toBeChecked();
    await cancelEdit(page);
    await expect(page.getByTestId("card-tasks")).toContainText("核对旅行书单");
    expect(await board()).toEqual(before);
  });
});

test("P7 U03 今日任务、专注暂停和重置、习惯打卡重开读回", async () => {
  await studio(async (desktop) => {
    const { page } = desktop;
    const tasks = page.getByTestId("card-tasks");
    await expect(tasks).toContainText("下月归档");
    await tasks.getByRole("tab", { name: "今天" }).click();
    await expect(tasks).not.toContainText("下月归档");
    await scene(desktop, "home-today", tasks.getByText("核对旅行书单", { exact: true }));
    await tasks.getByRole("tab", { name: "全部" }).click();
    await expect(tasks).toContainText("下月归档");
    const timer = page.getByTestId("focus-time");
    const reset = page.getByTestId("focus-reset");
    const focus = () => call(page, "home.focus.get", {});
    await page.getByTestId("focus-start").click();
    await expect(timer).toHaveText(/^24:\d\d$/);
    await scene(desktop, "home-timer", page.getByTestId("focus-pause"));
    await page.getByTestId("focus-pause").click();
    await expect(page.getByTestId("focus-start")).toBeEnabled();
    await scene(desktop, "home-pause", reset);
    const paused = await focus();
    expect(paused).toMatchObject({ running: false });
    await reset.click();
    const confirm = dialog(page, "重置专注计时？");
    await scene(desktop, "home-reset-timer", confirm);
    await button(confirm, "取消").click();
    await expect(confirm).toBeHidden();
    expect(await focus()).toEqual(paused);
    await reset.click();
    await button(confirm, "重置计时").click();
    await expect(timer).toHaveText("25:00");
    expect(await focus()).toMatchObject({ running: false, remainingSec: 1500 });

    await customize(page).click();
    await button(await catalog(page), "添加 习惯").click();
    await page.getByTestId("home-dashboard-save").click();
    const habits = page.getByTestId("card-habits");
    await expect(habits).toBeInViewport();
    const focusBox = (await page.getByTestId("card-focus").boundingBox())!;
    const habitsBox = (await habits.boundingBox())!;
    expect(Math.abs(habitsBox.y - focusBox.y)).toBeLessThanOrEqual(1);
    expect(Math.round(habitsBox.x - focusBox.x - focusBox.width)).toBe(13); // 12px gutter plus panel border
    await habits.getByLabel("新习惯").fill("喝水");
    await button(habits, "添加").click();
    const water = habits.getByRole("checkbox", { name: "喝水" });
    await water.click();
    await expect(water).toBeChecked();
    await habits.scrollIntoViewIfNeeded();
    await scene(desktop, "home-habits", water);
    await page.reload();
    await engineReady(page);
    await expect(water).toBeChecked();
    await expect(timer).toHaveText("25:00");
  });
});

async function openSection(page: Page, section: string) {
  const module = page.getByTestId("settings-module");
  const trigger = button(rail(page), "设置");
  if ((await trigger.getAttribute("aria-current")) !== "page") await trigger.click();
  await page.getByTestId("settings-nav-" + section).click();
  await expect(module.locator("[data-settings-page]")).toHaveAttribute("data-settings-page", section);
  return module;
}

async function appearance(page: Page) {
  await openSection(page, "appearance");
  return page.getByTestId("settings-appearance");
}

async function applied(page: Page, expected: Partial<Settings["appearance"]>) {
  await expect.poll(async () => (await settings(page)).appearance).toMatchObject(expected);
  const html = page.locator("html");
  if (expected.theme) await expect(html).toHaveAttribute("data-theme", expected.theme);
  if (expected.mode)
    await expect(html).toHaveAttribute("data-mode", expected.mode === "system" ? "light" : expected.mode);
  if (expected.density) await expect(html).toHaveAttribute("data-density", expected.density);
  if (expected.motion === "reduced") await expect(html).toHaveAttribute("data-motion", "reduced");
  if (expected.fontSize) await expect(html).toHaveCSS("--font-size", expected.fontSize + "px");
}

async function homeScene(desktop: Desktop, key: string, expected: Partial<Settings["appearance"]>) {
  const { page } = desktop;
  await applied(page, expected);
  await home(page).click();
  await expect(home(page)).toHaveAttribute("aria-current", "page");
  await expect(customize(page)).toBeEnabled();
  await applied(page, expected);
  await scene(desktop, key, page.getByTestId("home-dashboard"));
}

async function resetAppearance(page: Page, original: Settings["appearance"]) {
  const panel = await appearance(page);
  await button(panel, "恢复默认外观").click();
  await applied(page, original);
  await expect(panel.getByTestId("theme-" + original.theme)).toHaveAttribute("aria-pressed", "true");
}

test("P7 U15 四种主题各切换明暗，返回工作台读回并恢复默认外观", async () => {
  await workbench(async (desktop) => {
    const { page } = desktop;
    const original = (await settings(page)).appearance;
    for (const theme of ["claude", "apple", "notion", "vercel"] as const) {
      for (const [mode, label] of [
        ["light", "浅色"],
        ["dark", "深色"],
      ] as const) {
        const panel = await appearance(page);
        await panel.getByTestId("theme-" + theme).click();
        await applied(page, { theme });
        await panel.getByRole("tab", { name: label, exact: true }).click();
        await homeScene(desktop, "theme-" + theme + "-" + mode, { ...original, theme, mode });
      }
    }
    await page.reload();
    await engineReady(page);
    await applied(page, { theme: "vercel", mode: "dark" });
    await resetAppearance(page, original);
  });
});

test("P7 U15 减少动效下的紧凑与触摸密度、字号两端及大字号卡片目录", async () => {
  await workbench(async (desktop) => {
    const { page } = desktop;
    const original = (await settings(page)).appearance;
    for (const [density, label] of [
      ["compact", "紧凑"],
      ["touch", "触摸"],
    ] as const) {
      const panel = await appearance(page);
      await panel.getByRole("tab", { name: "减少", exact: true }).click();
      await applied(page, { motion: "reduced" });
      await panel.getByRole("tab", { name: label, exact: true }).click();
      await homeScene(desktop, "density-" + density, { ...original, density, motion: "reduced" });
    }
    await resetAppearance(page, original);
    await home(page).click();
    for (const [fontSize, key] of [
      [12, "Home"],
      [18, "End"],
    ] as const) {
      const panel = await appearance(page);
      await panel.getByRole("slider", { name: "界面字号" }).press(key);
      await homeScene(desktop, "font-" + fontSize, { ...original, fontSize });
    }
    await customize(page).click();
    const panel = await catalog(page);
    await expect(panel.getByRole("article", { name: "专注", exact: true })).toBeVisible();
    await scene(desktop, "font-18-catalog", panel);
    await panel.getByLabel("搜索卡片").fill("专注");
    await button(panel, "查看 专注 的参数").scrollIntoViewIfNeeded();
    await expect(button(panel, "查看 专注 的参数")).toBeInViewport();
    await panel.getByLabel("搜索卡片").clear();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await cancelEdit(page);
    await resetAppearance(page, original);
  });
});

test("P7 U15 系统设置逐页操作、撤回编辑和引擎读回", async () => {
  await workbench(async (desktop) => {
    const { page, app } = desktop;
    const original = await settings(page);
    const panel = await appearance(page);
    await scene(desktop, "settings", panel.getByTestId("theme-claude"));
    await openSection(page, "vault");
    const description = page.getByTestId("svault-description");
    await scene(desktop, "settings-vault", description);
    const previous = await description.inputValue();
    const submit = page.getByTestId("svault-save");
    for (const value of ["山海工作室资料", previous]) {
      await description.fill(value);
      await submit.click();
      await expect(description).toBeEnabled();
      await expect(submit).toBeDisabled();
      await expect.poll(() => call(page, "vault.location", {})).toMatchObject({ description: value });
    }

    await openSection(page, "editor");
    const numbers = page.getByRole("switch", { name: "显示行号" });
    await scene(desktop, "settings-editor", page.getByTestId("settings-editor"));
    for (const state of [!original.editor.lineNumbers, original.editor.lineNumbers]) {
      await numbers.click();
      await expect.poll(async () => (await settings(page)).editor.lineNumbers).toBe(state);
      await expect(numbers).toBeChecked({ checked: state });
    }
    await openSection(page, "date-time");
    const zone = page.getByTestId("settings-zone");
    await scene(desktop, "settings-date-time", zone);
    for (const value of [original.dateTime.zone === "UTC" ? "Asia/Taipei" : "UTC", original.dateTime.zone]) {
      await zone.selectOption(value);
      await expect.poll(async () => (await settings(page)).dateTime.zone).toBe(value);
      await expect(zone).toHaveValue(value);
    }

    await openSection(page, "shortcuts");
    const search = page.getByRole("textbox", { name: "搜索操作、按键或范围…" });
    await scene(desktop, "settings-shortcuts", search);
    await search.fill("F6");
    await expect(page.getByTestId("shortcut-row")).toHaveCount(1);
    await search.fill("");
    await expect(page.getByTestId("shortcut-row").nth(1)).toBeVisible();

    await openSection(page, "host-access");
    const access = page.getByRole("switch", { name: "允许浏览器访问" });
    await expect(access).not.toBeChecked();
    await scene(desktop, "settings-host-access", access);
    await access.click();
    await page.getByLabel("监听地址", { exact: true }).fill("127.0.0.2");
    await button(page, "取消更改").click();
    await expect(access).not.toBeChecked();
    await expect(page.getByTestId("host-network-fields")).toBeHidden();

    await openSection(page, "data");
    await scene(desktop, "settings-data", page.getByTestId("storage-browser"));
    const storage = page.getByTestId("settings-storage");
    await storage.getByRole("tab", { name: "索引与恢复" }).click();
    await expect(page.getByTestId("storage-reindex")).toBeVisible();
    await storage.getByRole("tab", { name: "文件结构" }).click();
    await expect(page.getByTestId("storage-browser")).toBeVisible();
    await openSection(page, "about");
    const { versions } = await nativeWindow(app);
    await expect(page.getByTestId("about-electron")).toHaveText(versions.electron!);
    await expect(page.getByTestId("about-chrome")).toHaveText(versions.chrome!);
    await scene(desktop, "settings-about", page.getByTestId("about-version"));
    await home(page).click();
    await expect(customize(page)).toBeEnabled();
    expect(await settings(page)).toMatchObject({ editor: original.editor, dateTime: original.dateTime });
  });
});

test("P7 U15 五个插件设置入口，返回、筛选、展开和取消", async () => {
  await workbench(
    async (desktop) => {
      const { page } = desktop;
      const module = await openSection(page, "safe");
      const setup = button(module, "前往设置主密码");
      await scene(desktop, "settings-safe", setup);
      await setup.click();
      await expect(page.getByTestId("safe-setup")).toBeVisible();
      await openSection(page, "safe");
      await expect(setup).toBeVisible();

      await openSection(page, "versioning");
      const remote = module.getByTestId("sync-remote");
      await scene(desktop, "settings-versioning", remote);
      const current = await remote.inputValue();
      await remote.fill("https://example.invalid/studio.git");
      await remote.fill(current);
      await expect(remote).toHaveValue(current);

      await openSection(page, "ssh");
      const ssh = module.getByTestId("ssh-settings");
      const find = ssh.getByRole("textbox", { name: "搜索 SSH 设置" });
      await scene(desktop, "settings-ssh", find);
      await find.fill("P7-无此设置");
      await expect(ssh).toContainText("没有匹配的 SSH 设置");
      await find.fill("");
      await expect(ssh).not.toContainText("没有匹配的 SSH 设置");

      await openSection(page, "homecli");
      const row = module.getByTestId("homecli-provider-row").first();
      await scene(desktop, "settings-homecli", module.getByTestId("homecli-default"));
      const expand = row.locator("button[aria-expanded]").first();
      const initial = await expand.getAttribute("aria-expanded");
      await expand.click();
      await expect(expand).toHaveAttribute("aria-expanded", initial === "true" ? "false" : "true");
      await expand.click();
      await expect(expand).toHaveAttribute("aria-expanded", initial!);

      await openSection(page, "automations");
      const control = module.getByTestId("automatic-run-control");
      const pause = button(control, "暂停自动运行");
      await scene(desktop, "settings-automations", pause);
      await pause.click();
      const confirm = dialog(page, "暂停自动运行");
      await button(confirm, "取消").click();
      await expect(confirm).toBeHidden();
      await expect(control.getByRole("status")).toHaveText("自动运行已开启");
      await home(page).click();
      await expect(customize(page)).toBeEnabled();
    },
    { safe: true, versioning: true, ssh: true, homecli: true, automations: true },
  );
});

test("P7 U15 健康中心真实诊断、事件与通知筛选恢复并定位存储", async () => {
  await workbench(
    async (desktop) => {
      const { page } = desktop;
      await call(page, "notes.create", { name: "核实沿海步道", body: "询问南入口开放时间。" });
      await expect
        .poll(async () => (await call<{ modules: string[] }>(page, "health.events", { limit: 10 })).modules)
        .toContain("笔记");
      await button(rail(page), "健康中心").click();
      const run = page.getByTestId("health-run");
      const save = page.getByTestId("health-export");
      const overall = page.getByTestId("health-overall");
      await expect(overall).toHaveText("尚未检查");
      await expect(save).toBeDisabled();
      await scene(desktop, "health", run);
      await run.press("Enter");
      await expect(save).toBeEnabled({ timeout: 30_000 });
      await expect(page.getByTestId("health-check")).toHaveCount(6);
      await expect(page.locator('[data-check="safe"]')).toHaveAttribute("data-result", "info");
      await scene(desktop, "health-report", overall);

      for (const [section, kind, filter] of [
        ["logs", "事件", "事件来源"],
        ["notifications", "通知", "通知状态"],
      ] as const) {
        await page.getByTestId("health-nav-" + section).click();
        const search = page.getByRole("textbox", { name: "搜索" + kind + "内容或来源…" });
        const select = page.getByRole("combobox", { name: filter });
        await expect(select.locator("option").nth(1)).toBeAttached();
        if (section === "notifications") await expect(button(page, "全部标为已读")).toBeVisible();
        await scene(desktop, "health-" + section, search);
        await select.selectOption({ index: 1 });
        await search.fill("P7-不存在的" + kind);
        await expect(page.getByText("没有匹配的" + kind, { exact: true })).toBeVisible();
        await button(page, "清除筛选").click();
        await expect(search).toBeFocused();
        await expect(search).toHaveValue("");
        await expect(select).toHaveValue("");
      }
      await page.getByTestId("health-nav-all").click();
      await expect(save).toBeEnabled();
      await button(page, "索引 · 前往数据与存储").click();
      await expect(page.getByTestId("settings-storage")).toBeVisible();
      await home(page).click();
      await expect(customize(page)).toBeEnabled();
    },
    { safe: true, homecli: true },
  );
});
