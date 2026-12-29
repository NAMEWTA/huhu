import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { expectHomecliCoreConnected } from "../helpers/homecli-tools.js";
import { calendarTrigger, dateSegment, expectDate, fillDate } from "../helpers/date-fields.js";
import { chromium, expect, test, type Browser, type Locator, type Page, type TestInfo } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { release, tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { openApp, rmTree, root, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { fragmentHerdrEvents } from "../helpers/herdr-fragment-proxy.js";
import { DOMAIN_AUTOMATION_ACTIONS } from "../../../packages/contracts/src/index.js";
import type { DashboardView } from "../../../packages/contracts/src/home.js";
import type { WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";

const artifacts = process.env["HUHU_U0_DESKTOP_APP"] ?? root;
const size = { width: 1000, height: 720 };
const core = process.env["HUHU_HOMECLI_HC_BIN"] ?? "";
const noteName = "中文现场.md";
const diskText = "# 现场\n\n初始正文\n";

test.use({ trace: "off" });
test.skip(!process.env["HUHU_U0_DESKTOP_APP"], "U0 需要指定已构建的桌面目录和独立 Web");
test.beforeEach(() => {
  const windowsReady =
    process.platform === "win32" && test.info().tags.some((tag) => tag === "@dashboard" || tag === "@palette");
  test.skip(process.platform !== "linux" && !windowsReady, "此项需要 Linux 真实桌面");
});

async function runOnHosts(
  info: TestInfo,
  sample: (
    host: Page,
    name: "electron" | "web",
    vault: string,
    app: Awaited<ReturnType<typeof openApp>>["app"],
  ) => Promise<void>,
  prepare?: (vault: string) => void,
  windowSize = size,
  environment: Record<string, string> = {},
  firstHost: "electron" | "web" = "electron",
) {
  const runtime = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-u0-")));
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  let originalWindow: { size: [number, number]; zoom: number } | undefined;
  let browser: Browser | undefined;
  const results: unknown[] = [];
  const failures: string[] = [];
  try {
    desktop = await openApp({ ...environment, XDG_RUNTIME_DIR: runtime }, prepare, artifacts);
    await engineReady(desktop.page);
    originalWindow = await desktop.app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]!;
      return { size: window.getContentSize() as [number, number], zoom: window.webContents.getZoomFactor() };
    });
    await desktop.app.evaluate(({ BrowserWindow }, { width, height }) => {
      const window = BrowserWindow.getAllWindows()[0]!;
      window.setContentSize(width, height);
      window.webContents.setZoomFactor(1.25);
    }, windowSize);
    const electron = await desktop.app.evaluate(({ BrowserWindow }) => ({
      electron: process.versions.electron,
      chromium: process.versions.chrome,
      window: BrowserWindow.getAllWindows()[0]!.getContentSize(),
      zoom: BrowserWindow.getAllWindows()[0]!.webContents.getZoomFactor(),
    }));
    const webAccess = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "跨端工作台");
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 800, height: 576 } });
    await connectWebWorkbench(web, webAccess.link);
    await expect(web.getByTestId("home-dashboard")).toBeVisible();
    const hosts = { electron: desktop.page, web };
    const order = firstHost === "web" ? (["web", "electron"] as const) : (["electron", "web"] as const);
    for (const name of order) {
      const page = hosts[name];
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const geometry = await page.evaluate(() => ({
        viewport: [innerWidth, innerHeight],
        dpr: devicePixelRatio,
        theme: document.documentElement.dataset.theme,
        mode: document.documentElement.dataset.mode,
        fontSize: getComputedStyle(document.body).fontSize,
      }));
      const attempt = await sample(page, name, desktop.vault, desktop.app).then(
        () => ({ sampled: true }),
        (error: unknown) => ({ sampled: false, error: error instanceof Error ? error.message : String(error) }),
      );
      if ("error" in attempt) failures.push(`${name}: ${attempt.error}`);
      results.push({ name, geometry, errors, ...attempt });
    }
    await info.attach("environment", {
      body: JSON.stringify(
        {
          [process.platform]: release(),
          desktop: JSON.parse(readFileSync(path.join(artifacts, "out/build-info.json"), "utf8")),
          electron,
          webChromium: browser.version(),
          results,
        },
        null,
        2,
      ),
      contentType: "application/json",
    });
    expect(results, failures.join("\n\n")).toMatchObject([{ sampled: true }, { sampled: true }]);
  } finally {
    try {
      await browser?.close();
      if (desktop && originalWindow)
        await desktop.app.evaluate(({ BrowserWindow }, previous) => {
          const window = BrowserWindow.getAllWindows()[0];
          window?.setContentSize(...previous.size);
          window?.webContents.setZoomFactor(previous.zoom);
        }, originalWindow);
    } finally {
      try {
        await desktop?.close();
      } finally {
        rmTree(runtime);
      }
    }
  }
}

async function screenshot(info: TestInfo, page: Page, name: string) {
  const file = info.outputPath(`${name}.png`);
  await page.screenshot({ path: file });
  await info.attach(name, { path: file, contentType: "image/png" });
}

async function expectNarrowForm(dialog: Locator, name: string) {
  await dialog.evaluate((element) => {
    element.style.inlineSize = "460px";
  });
  const form = dialog.locator(".hu-form-columns");
  await expect
    .poll(
      () =>
        form.evaluate((container) => {
          const primary = container.querySelector(".hu-form-primary")!.getBoundingClientRect();
          const aside = container.querySelector(".hu-form-aside")!.getBoundingClientRect();
          // A fieldset can serialize a single grid track as minmax(0px, 1fr).
          return {
            narrow: container.clientWidth > 0 && container.clientWidth <= 460,
            stacked:
              primary.width > 0 &&
              aside.width > 0 &&
              Math.abs(primary.left - aside.left) < 1 &&
              aside.top >= primary.bottom - 1,
          };
        }),
      { message: `${name} 的窄表单应在同一列上下排列` },
    )
    .toEqual({ narrow: true, stacked: true });
}

async function openWorkbenchModule(page: Page, name: string) {
  const rail = page.getByRole("navigation", { name: "功能图标栏" });
  if (await rail.isVisible()) {
    await rail.getByRole("button", { name, exact: true }).click();
    return;
  }
  const drawer = page.getByTestId("workbench-drawer");
  await page.getByTestId("workbench-nav-button").click();
  await drawer.getByRole("button", { name, exact: true }).click();
  await expect(drawer).toHaveCount(0);
}

async function openSettingsPage(page: Page, section: string) {
  const current = page.getByTestId("workbench-tabs").getByRole("tab", { name: "设置", exact: true, selected: true });
  if (!(await current.isVisible())) await openWorkbenchModule(page, "设置");
  await expect(current).toBeVisible();
  const trigger = page.getByTestId("section-nav-button");
  const narrow = await page.evaluate(() => matchMedia("(max-width: 820px)").matches);
  if (narrow) {
    await expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    await trigger.click();
    const drawer = page.getByTestId("section-nav-drawer");
    await drawer.getByTestId(`settings-nav-${section}`).click();
    await expect(drawer).toHaveCount(0);
    return;
  }
  await expect(trigger).not.toHaveAttribute("aria-haspopup", "dialog");
  const sidebar = page.locator('[data-region="sidebar"]:not([inert])');
  if (!(await sidebar.isVisible())) await page.getByRole("button", { name: "展开导航", exact: true }).click();
  await sidebar.getByTestId(`settings-nav-${section}`).click();
}

test("U0 中文笔记编辑与受控保存失败", async ({ browserName }, info) => {
  void browserName;
  await runOnHosts(
    info,
    async (page, name, vault) => {
      const file = path.join(vault, noteName);
      await openSettingsPage(page, "editor");
      const autosave = page.getByRole("switch", { name: "自动保存" });
      if (await autosave.isChecked()) await autosave.click();
      await expect(autosave).not.toBeChecked();
      await openWorkbenchModule(page, "知识库");
      const notes = page.getByTestId("notes-module");
      await expect(notes).toBeVisible();
      const narrow = await page.evaluate(() => matchMedia("(max-width: 820px)").matches);
      const drawer = page.getByRole("dialog", { name: "笔记列表", exact: true });
      if (narrow) {
        if (name === "electron") await notes.getByRole("button", { name: "笔记列表", exact: true }).click();
        // The Web root route opens the list once the file catalogue has loaded.
        await expect(drawer).toBeVisible();
      }
      const explorer = (narrow ? drawer : notes).getByRole("complementary", { name: "知识库", exact: true });
      await explorer.getByTestId("notes-section-all").click();
      const fileRow = explorer.getByTestId("notes-resource-tree").locator(`[data-item-path="${noteName}"]`);
      await expect(fileRow).toBeVisible();
      await fileRow.press("Enter");
      if (narrow) await expect(drawer).toBeHidden();
      const noteTitle = noteName.slice(0, -3);
      await expect(
        notes.getByTestId("document-tabs").getByRole("tab", { name: noteTitle, exact: true }),
      ).toHaveAttribute("aria-selected", "true");
      const document = notes.getByRole("tabpanel", { name: noteTitle, exact: true });
      const editor = document.getByTestId("markdown-editor").locator(".ProseMirror");
      await expect(editor).toContainText("初始正文");

      const save = document.getByTestId("note-save");
      const original = readFileSync(file, "utf8");
      const normal = name === "electron" ? "桌面连续中文" : "网页连续中文";
      const pending = name === "electron" ? "桌面失败重试" : "网页失败重试";
      const append = async (text: string) => {
        await editor.click();
        await page.keyboard.press("Control+End");
        await page.keyboard.insertText(text);
      };
      for (const text of [normal, "再写", "收尾"]) await append(text);
      await expect(editor).toContainText(normal + "再写收尾");
      expect(readFileSync(file, "utf8")).toBe(original);
      await expect(save).toBeEnabled();
      await save.click();
      await expect.poll(() => readFileSync(file, "utf8")).toContain(normal + "再写收尾");
      const saved = readFileSync(file, "utf8");
      expect(saved).not.toBe(original);
      await screenshot(info, page, `${name}-04-save-normal`);

      let requestId = "";
      const observeWrite = (route: import("@playwright/test").Route) => {
        if (route.request().method() !== "POST") return route.continue();
        const request = route.request().postDataJSON() as {
          capability: string;
          requestId: string;
          input?: { path?: string };
        };
        if (request.capability !== "notes.save" || request.input?.path !== noteName) return route.continue();
        requestId = request.requestId;
        return route.fulfill({ json: { ok: false, error: { code: "INTERNAL", message: "发生未预期错误" } } });
      };
      await page.route("**/api/v1/call", observeWrite);
      try {
        await append(pending);
        await save.click();
        const failure = document.getByTestId("note-save-failed");
        await expect(failure).toBeVisible();
        await expect(failure).toContainText("保存失败：发生未预期错误");
        expect(requestId).not.toBe("");
        await expect(editor).toContainText(pending);
        expect(readFileSync(file, "utf8")).toBe(saved);
        await screenshot(info, page, `${name}-04-save-injected`);
      } finally {
        await page.unroute("**/api/v1/call", observeWrite);
      }
      await document.getByTestId("note-retry-save").click();
      await expect.poll(() => readFileSync(file, "utf8")).toContain(normal + "再写收尾" + pending);
      await expect(document.getByTestId("note-save-failed")).toBeHidden();
      await info.attach(`${name}-save`, {
        body: JSON.stringify({
          normal,
          pending,
          injectedErrorCode: "INTERNAL",
          requestId,
          savedBytesBefore: Buffer.byteLength(saved),
          retryBytes: Buffer.byteLength(readFileSync(file)),
        }),
        contentType: "application/json",
      });
    },
    (vault) => writeFileSync(path.join(vault, noteName), diskText),
  );
});

test("U1 Task 和 Automation 在真实对话框中共享浮层与表单行为", async ({ browserName }, info) => {
  void browserName;
  await runOnHosts(
    info,
    async (page, name) => {
      page.setDefaultTimeout(10_000);
      await openSettingsPage(page, "appearance");
      await page.getByTestId("theme-vercel").click();
      await page.getByRole("tab", { name: "深色" }).click();
      await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");

      if (name === "electron") {
        for (let index = 1; index <= 14; index++) {
          await call(page, "tasks.folders.create", {
            parentId: null,
            name: `UX12 分类${String(index).padStart(2, "0")}`,
          });
        }
      }
      await openWorkbenchModule(page, "任务");
      const taskNew = page.getByTestId("task-new");
      await taskNew.click();
      const task = page.getByTestId("task-editor");
      await expect(task).toBeVisible();
      const due = task.getByTestId("task-due");
      await expect(dateSegment(due, "year")).toHaveAttribute("data-placeholder", "true");
      const folder = task.getByTestId("task-folder");
      await expect(folder.getByRole("option")).toHaveCount(15);
      await folder.selectOption({ label: "UX12 分类14" });
      const folderId = await folder.inputValue();
      expect(folderId).not.toBe("");

      const dateButton = calendarTrigger(due);
      await expect(dateButton).toHaveAccessibleName("选择截止日期");
      await dateButton.press("Enter");
      let calendar = task.getByRole("dialog", { name: "选择截止日期", exact: true });
      // React Aria keeps weekday headers visual and includes their names in the date cells.
      await expect(calendar.getByRole("grid").locator("thead th").first()).toHaveText(/一/);
      expect(
        await calendar.evaluate((element) => {
          const probe = document.createElement("span");
          probe.style.backgroundColor = "var(--panel)";
          element.append(probe);
          const themed = getComputedStyle(element).backgroundColor === getComputedStyle(probe).backgroundColor;
          probe.remove();
          return themed;
        }),
      ).toBe(true);
      await page.keyboard.press("Escape");
      await expect(calendar).toBeHidden();
      await expect(dateButton).toBeFocused();
      await expect(task).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(task).toBeHidden();
      await expect(taskNew).toBeFocused();

      // Exercise the component with a host-provided document locale and with a narrow form on the same viewport.
      await page.evaluate(() => {
        document.documentElement.lang = "en-US";
      });
      await taskNew.click();
      await expect(folder).toHaveValue(folderId);
      const titleField = task.getByLabel("任务名称");
      const bodyField = task.getByTestId("task-body");
      await task.evaluate((element) => {
        element.style.inlineSize = "460px";
      });
      await expect(task.locator(".hu-form-aside")).toHaveCount(0);
      await expect
        .poll(
          async () => {
            const [form, first, date, text] = await Promise.all([
              task.locator(".hu-form-columns").boundingBox(),
              titleField.boundingBox(),
              due.boundingBox(),
              bodyField.boundingBox(),
            ]);
            return (
              !!form &&
              form.width <= 460 &&
              !!first &&
              !!date &&
              !!text &&
              first.y + first.height <= text.y &&
              text.y + text.height <= date.y &&
              Math.abs(first.x - date.x) < 1 &&
              Math.abs(date.x - text.x) < 1
            );
          },
          { message: `${name} 任务名称、正文和截止日期在窄表单中自上而下排列` },
        )
        .toBe(true);
      const title = `${"包含较长名称且同时保留正文和截止日期的任务".repeat(3)} ${name}`;
      await titleField.fill(title);
      await bodyField.locator(".ProseMirror").fill("正文仍然可编辑");
      await expect(dateButton).toHaveAccessibleName("Choose 截止日期");
      await dateButton.press("Enter");
      calendar = task.getByRole("dialog", { name: "Choose 截止日期", exact: true });
      await expect(calendar.getByRole("grid").locator("thead th").first()).toHaveText("Sun");
      await page.keyboard.press("Escape");
      await expect(dateButton).toBeFocused();
      await fillDate(due, "2028-02-29");
      await expectDate(due, "2028-02-29");
      await dateButton.press("Enter");
      try {
        await expect(calendar.getByRole("gridcell", { selected: true })).toContainText("29");
      } catch (error) {
        const snapshot = await task.evaluate((form) => {
          const field = form.querySelector('[data-testid="task-due"]');
          const popup = form.querySelector(".hu-date-popover");
          return {
            locale: document.documentElement.lang,
            trigger: field?.querySelector("[data-date-trigger]")?.outerHTML,
            fieldValue: field?.querySelector<HTMLInputElement>("input")?.value,
            clearAvailable: !!field?.querySelector('button[aria-label="Clear 截止日期"]'),
            segments: Array.from(field?.querySelectorAll("[aria-valuenow]") ?? [], (part) => [
              part.getAttribute("data-segment"),
              part.getAttribute("aria-valuenow"),
            ]),
            activeElement: document.activeElement?.outerHTML.slice(0, 1200),
            month: popup?.querySelector<HTMLSelectElement>(".hu-date-month-picker")?.selectedOptions[0]?.textContent,
            layer: popup?.closest(".hu-anchored-popover")?.getAttributeNames(),
            grid: popup?.querySelector('[role="grid"]')?.outerHTML,
          };
        });
        await info.attach(`u1-${name}-leap-day`, {
          body: JSON.stringify(snapshot, null, 2),
          contentType: "application/json",
        });
        throw error;
      }
      await page.keyboard.press("Escape");
      await expectDate(due, "2028-02-29");
      await expect(dateButton).toBeFocused();
      await dateButton.press("Enter");
      await calendar.getByRole("button", { name: "Clear", exact: true }).click();
      await expect(dateSegment(due, "year")).toHaveAttribute("data-placeholder", "true");
      await expect(dateButton).toBeFocused();
      await fillDate(due, "2028-02-29");
      await task.getByRole("button", { name: "Clear 截止日期" }).click();
      await expect(dateSegment(due, "year")).toHaveAttribute("data-placeholder", "true");
      await expect(dateSegment(due, "month")).toBeFocused();
      await task.getByTestId("task-save").click();
      await expect(task).toBeHidden();
      const tasks = await call<{ title: string; due: string | null; body: string; folderId: string | null }[]>(
        page,
        "tasks.list",
        { category: "all" },
      );
      expect(tasks.find((row) => row.title === title)).toMatchObject({
        due: null,
        folderId,
        body: expect.stringContaining("正文仍然可编辑"),
      });
      await page.evaluate(() => {
        document.documentElement.lang = "zh-CN";
      });

      await openWorkbenchModule(page, "自动化");
      const newPlan = page.getByTestId("plan-directory").getByRole("button", { name: "新建计划", exact: true });
      await newPlan.click();
      const plan = page.getByRole("dialog", { name: "新建计划", exact: true });
      const action = plan.getByRole("combobox", { name: "动作", exact: true });
      const terminal = action.getByRole("option", { name: "固定终端命令", exact: true });
      if (name === "electron") await expect(terminal).toHaveAttribute("value", DOMAIN_AUTOMATION_ACTIONS.terminal);
      else await expect(terminal).toHaveCount(0);
      if (await action.evaluate(() => CSS.supports("appearance", "base-select"))) {
        await action.click();
        await expect.poll(() => action.evaluate((select) => select.matches(":open"))).toBe(true);
        await page.keyboard.press("Escape");
        await expect.poll(() => action.evaluate((select) => select.matches(":open"))).toBe(false);
        await expect(plan).toBeVisible();
        await expect(action).toBeFocused();
      }
      await action.selectOption(DOMAIN_AUTOMATION_ACTIONS.reminder);
      await expectNarrowForm(plan, `${name} 自动化计划`);
      await plan.getByLabel("提醒文本").fill("按容器重排的提醒");
      await plan.getByLabel("触发方式").selectOption({ label: "高级 Cron" });
      await plan.getByLabel("Cron 表达式").fill("30 9 * * *");
      await plan.getByLabel("保存后").selectOption("enabled");
      await plan.getByRole("button", { name: "预览计划" }).click();
      await expect(plan.locator("ol time")).toHaveCount(3);
      await expect(plan.getByRole("button", { name: "保存计划" })).toBeEnabled();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog", { name: "放弃未保存的更改？" }).getByRole("button", { name: "放弃更改" }).click();
      await expect(plan).toBeHidden();
      await expect(newPlan).toBeFocused();
    },
    withPluginChoices({}),
  );
});

test("UX15 同步表单按容器重排，保存后从原计划继续管理", async ({ browserName }, info) => {
  void browserName;
  const fixture = mkdtempSync(path.join(tmpdir(), "huhu-ux15-"));
  try {
    const repository = path.join(fixture, `remote-${"long-repository-path-".repeat(5)}sync.git`);
    execFileSync("git", ["init", "--bare", repository]);
    const remote = pathToFileURL(repository).href;
    await runOnHosts(
      info,
      async (page, name) => {
        // Keep a locator failure from consuming the shared budget for both host samples.
        page.setDefaultTimeout(10_000);
        const mode = name === "electron" ? "full" : "follow";
        const branch = `ux15/${name}`;
        const rules = ["私有草稿/**", "scratch/**/*.tmp", "generated/"];
        const settings = page.getByTestId("sync-settings");
        const grid = settings.locator(".hu-sync-settings-grid");
        const save = settings.getByTestId("sync-save");
        const columns = () =>
          grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length);
        await page.setViewportSize({ width: 1600, height: 930 });
        await openSettingsPage(page, "versioning");
        await expect(settings).toBeVisible();
        await expect.poll(columns).toBe(2);
        await page.setViewportSize({ width: 480, height: 800 });
        await expect(page.locator('[data-region="sidebar"]')).toHaveCount(0);
        await expect.poll(columns).toBe(1);
        await settings.getByTestId("sync-remote").fill(remote);
        await settings.getByTestId("sync-branch").fill(branch);
        await settings.getByTestId(`sync-mode-${mode}`).click();
        await settings.getByTestId("sync-pull-sec").fill("3600");
        if (mode === "full") await settings.getByTestId("sync-push-sec").fill("3600");
        await settings.getByTestId("sync-exclude").fill(rules.join("\n"));
        await expect
          .poll(() => settings.evaluate((element) => element.scrollWidth <= element.clientWidth + 1))
          .toBe(true);
        const button = await save.boundingBox();
        expect(button?.height).toBeLessThan(60);
        await save.click();
        await expect(settings.getByTestId("sync-message")).toHaveText("已保存");
        const persisted = await call<{
          remote: string;
          branch: string;
          mode: string;
          exclude: string[];
          periodics: { pull: { planId: string }; sync: { planId: string } };
        }>(page, "sync.get", {});
        expect(persisted).toMatchObject({ remote, branch, mode, exclude: rules });
        const plan = mode === "full" ? persisted.periodics.sync : persisted.periodics.pull;
        await settings
          .getByRole("button", { name: mode === "full" ? "管理 Git 同步计划" : "管理 Git 拉取计划" })
          .click();
        await expect(page.getByTestId("plan-directory")).toBeVisible();
        await expect.poll(() => new URL(page.url()).searchParams.get("automation-plan")).toBe(plan.planId);
        await page.setViewportSize({ width: 1600, height: 930 });
        await openSettingsPage(page, "versioning");
        await expect(settings.getByTestId("sync-remote")).toHaveValue(remote);
        await expect(settings.getByTestId("sync-branch")).toHaveValue(branch);
        await expect(settings.getByTestId("sync-exclude")).toHaveValue(rules.join("\n"));
        await expect(settings.getByTestId(`sync-mode-${mode}`)).toBeChecked();
        await expect(save).toBeDisabled();
      },
      withPluginChoices({ versioning: true }),
    );
  } finally {
    rmTree(fixture);
  }
});

test("UX16 Safe 三栏按账号取用明文，窄窗逐级返回并清理", async ({ browserName }, info) => {
  void browserName;
  const password = "UX16 synthetic fixture master";
  const accountSecret = "UX16 synthetic second password";
  type Session = { instanceId: string; generation: number; locked: boolean };
  await runOnHosts(
    info,
    async (page, name) => {
      page.setDefaultTimeout(10_000);
      if (name === "electron") {
        const initial = await call<Session>(page, "safe.status", {});
        await call(page, "safe.setup", {
          password,
          session: { instanceId: initial.instanceId, generation: initial.generation },
        });
        const status = await call<Session>(page, "safe.status", {});
        const session = { instanceId: status.instanceId, generation: status.generation };
        const first = await call<{ revision: number }>(page, "safe.entries.create", {
          session,
          expectedRevision: 0,
          name: "UX16 三账号站点",
          url: "https://three.example.test",
          accounts: [
            { account: "账号甲", password: "UX16 synthetic first password" },
            { account: "账号乙", password: accountSecret, email: "ux16-second@example.test" },
            { account: "账号丙", password: "UX16 synthetic third password" },
          ],
        });
        await call(page, "safe.entries.create", {
          session,
          expectedRevision: first.revision,
          name: "UX16 另一个站点",
          accounts: [{ account: "另一个站点的账号" }],
        });
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.locator('[data-region="rail"]').getByRole("button", { name: "保险箱", exact: true }).click();
      if ((await call<Session>(page, "safe.status", {})).locked) {
        await page.getByLabel("主密码", { exact: true }).fill(password);
        await page.getByRole("button", { name: "解锁保险箱" }).click();
      }
      const grid = page.getByTestId("safe-unlocked");
      const entriesPane = grid.getByTestId("safe-pane");
      const accountPane = grid.getByTestId("safe-account-pane");
      const entry = grid.getByTestId("safe-item").filter({ hasText: "UX16 三账号站点" });
      const summary = grid.getByTestId("safe-accounts");
      const backToEntries = entriesPane.getByRole("button", { name: "返回条目", exact: true });
      const backToAccounts = accountPane.getByRole("button", { name: "返回账号", exact: true });
      const accountRows = summary.getByTestId("safe-account-row");
      const second = accountRows.filter({ hasText: "账号乙" });
      const detail = grid.getByTestId("safe-account-detail");
      const secret = detail.getByTestId("secret-value");
      const reveals: string[] = [];
      page.on("request", (request) => {
        if (!request.url().endsWith("/api/v1/call") || request.method() !== "POST") return;
        const body = request.postDataJSON();
        if (body?.capability === "safe.accounts.reveal") reveals.push(body.input.accountId);
      });
      await entry.click();
      await expect(entriesPane).toHaveAttribute("data-layout", "split");
      await expect(accountPane).toHaveAttribute("data-layout", "split");
      await expect(accountRows).toHaveCount(3);
      await expect(entry).toBeVisible();
      await expect(summary).toBeVisible();
      await expect(detail).toBeVisible();
      const entries = grid.getByRole("region", { name: "个人条目", exact: true });
      await expect
        .poll(async () => {
          const [left, middle, right] = await Promise.all([
            entries.boundingBox(),
            summary.boundingBox(),
            detail.boundingBox(),
          ]);
          return !!left && !!middle && !!right && left.x + left.width <= middle.x && middle.x + middle.width <= right.x;
        })
        .toBe(true);
      await second.press("Enter");
      await expect(detail.getByRole("heading", { name: "账号乙", exact: true })).toBeFocused();
      await expect(detail).toContainText("ux16-second@example.test");
      await expect(secret).toHaveText("••••••••");
      expect(reveals).toEqual([]);
      await detail.getByRole("button", { name: "显示密码", exact: true }).click();
      await expect(secret).toHaveText(accountSecret);
      expect(reveals).toEqual([await second.getAttribute("data-account-id")]);

      await page.setViewportSize({ width: 490, height: 830 });
      await expect(entriesPane).toHaveAttribute("data-layout", "stack");
      await expect(accountPane).toHaveAttribute("data-layout", "stack");
      await expect(accountPane.getByRole("region", { name: "条目和账号", exact: true })).toHaveCount(0);
      await backToAccounts.click();
      await expect(second).toBeFocused();
      await expect(grid).not.toContainText(accountSecret);
      await expect(detail).toBeHidden();
      await second.click();
      await expect(secret).toHaveText("••••••••");
      expect(reveals).toHaveLength(1);
      await backToAccounts.click();
      await expect(second).toBeFocused();
      await backToEntries.click();
      await expect(entry).toBeFocused();
      await entry.click();
      await expect(second).toHaveAttribute("aria-pressed", "true");
      const addedName = `UX16 新增账号 ${name}`;
      await summary.getByRole("button", { name: "新增账号", exact: true }).click();
      const editor = page.getByRole("dialog", { name: "新增账号" });
      await editor.getByLabel("账号（必填）").fill(addedName);
      await editor.getByLabel("密码", { exact: true }).fill("UX16 synthetic new password");
      await editor.getByTestId("safe-save").click();
      await expect(detail.getByRole("heading", { name: addedName, exact: true })).toBeFocused();
      await expect(secret).toHaveText("••••••••");
      expect(reveals).toHaveLength(1);
      await detail.getByRole("button", { name: "删除账号", exact: true }).click();
      await page.getByTestId("safe-remove-confirmation").getByRole("button", { name: "确认删除账号" }).click();
      await expect(accountRows).toHaveCount(3);
      await backToEntries.click();
      await grid.getByTestId("safe-item").filter({ hasText: "UX16 另一个站点" }).click();
      await accountRows.filter({ hasText: "另一个站点的账号" }).click();
      await expect(detail.getByRole("heading", { name: "另一个站点的账号" })).toBeVisible();
      await expect(secret).toHaveText("未设置");
      await page.getByRole("button", { name: "手动锁定" }).click();
      await expect(page.getByTestId("safe-locked")).toBeVisible();
      await expect(secret).toHaveCount(0);
    },
    withPluginChoices({ safe: true }),
  );
});

test("UX17 外观按工作区重排四套主题，窄窗切换并重开保留", async ({ browserName }, info) => {
  void browserName;
  await runOnHosts(info, async (page, name) => {
    page.setDefaultTimeout(10_000);
    const appearance = page.getByTestId("settings-appearance");
    const grid = appearance.getByRole("group", { name: "主题", exact: true });
    const root = page.locator("html");
    const metrics = () =>
      grid.evaluate((element) => {
        const scroll = element.closest<HTMLElement>('[data-settings-page] > [role="region"][tabindex="0"]')!;
        const workspace = scroll.closest<HTMLElement>('[data-testid="settings-module"]')!.getBoundingClientRect();
        const options = [...element.querySelectorAll("button")].map((card) => card.getBoundingClientRect());
        const bounds = scroll.getBoundingClientRect();
        return {
          columns: getComputedStyle(element).gridTemplateColumns.split(" ").length,
          scrollFillsWidth:
            Math.abs(bounds.left - workspace.left) <= 1 && Math.abs(bounds.right - workspace.right) <= 1,
          pageFits: scroll.scrollWidth <= scroll.clientWidth + 1,
          viewport: [window.innerWidth, window.innerHeight],
          width: element.clientWidth,
          lastColumnFillsGrid: Math.abs(options.at(-1)!.right - element.getBoundingClientRect().right) <= 1,
          fontSize: getComputedStyle(document.documentElement).getPropertyValue("--font-size"),
        };
      });
    await page.setViewportSize({ width: 1920, height: 940 });
    await openSettingsPage(page, "appearance");
    await expect(grid.getByRole("button")).toHaveCount(4);
    await expect
      .poll(metrics)
      .toMatchObject({ columns: 4, scrollFillsWidth: true, pageFits: true, lastColumnFillsGrid: true });
    const firstWide = await metrics();
    await page.setViewportSize({ width: 1200, height: 850 });
    await expect.poll(metrics).toMatchObject({ columns: 4, pageFits: true, lastColumnFillsGrid: true });
    await page.setViewportSize({ width: 490, height: 830 });
    await expect(page.locator('[data-region="sidebar"]')).toHaveCount(0);
    await expect.poll(metrics).toMatchObject({ columns: 2, pageFits: true });
    const theme = name === "electron" ? "vercel" : "notion";
    const mode = name === "electron" ? "dark" : "light";
    await appearance.getByTestId(`theme-${theme}`).click();
    await expect(root).toHaveAttribute("data-theme", theme);
    await appearance.getByRole("tab", { name: mode === "dark" ? "深色" : "浅色", exact: true }).click();
    await expect(root).toHaveAttribute("data-mode", mode);
    const font = appearance.getByRole("slider", { name: "界面字号", exact: true });
    await font.press("Home");
    await expect.poll(metrics).toMatchObject({ fontSize: "12px" });
    await font.press("End");
    await expect.poll(metrics).toMatchObject({ fontSize: "18px", columns: 2, pageFits: true });
    const narrow = await metrics();
    await expect
      .poll(() => call(page, "settings.get", {}))
      .toMatchObject({ appearance: { theme, mode, fontSize: 18 } });
    await page.setViewportSize({ width: 1920, height: 940 });
    await page.reload();
    // Web restores the settings route. Clicking its active rail item would collapse the sidebar.
    if (name === "web")
      await expect(
        page.getByTestId("workbench-tabs").getByRole("tab", { name: "设置", exact: true, selected: true }),
      ).toBeVisible();
    await openSettingsPage(page, "appearance");
    await expect(root).toHaveAttribute("data-theme", theme);
    await expect(root).toHaveAttribute("data-mode", mode);
    await expect(appearance.getByTestId(`theme-${theme}`)).toHaveAttribute("aria-pressed", "true");
    await expect.poll(metrics).toMatchObject({
      fontSize: "18px",
      columns: 4,
      scrollFillsWidth: true,
      pageFits: true,
      lastColumnFillsGrid: true,
    });
    await info.attach(`${name}-appearance-reflow`, {
      body: JSON.stringify({ firstWide, narrow, reopened: await metrics(), theme, mode }),
      contentType: "application/json",
    });
  });
});

test("UX18 看板相邻卡片拖缩与键盘调整，保存重开和取消保留布局", { tag: "@dashboard" }, async () => {
  await runOnHosts(test.info(), async (page, name) => {
    page.setDefaultTimeout(10_000);
    await page.setViewportSize({ width: 1440, height: 930 });
    if (name === "web") await page.reload();
    const board = page.getByTestId("home-dashboard");
    const read = () => call<DashboardView>(page, "home.dashboard.get", {});
    const initial = (await read()).board;
    const notes = board.locator('[data-instance-id="default-notes"]');
    const tasks = board.locator('[data-instance-id="default-tasks"]');
    const cancel = board.getByRole("button", { name: "取消编辑", exact: true });
    const renderedPlacement = (tile: Locator) =>
      tile.evaluate((element) => {
        const grid = element.closest(".hu-dashboard-grid")!.getBoundingClientRect();
        const rect = element.getBoundingClientRect();
        // Match the six-column grid, its 12px gaps and 100px rows in DashboardGrid.
        const column = (grid.width + 12) / 6;
        return {
          x: Math.round((rect.x - grid.x) / column),
          y: Math.round((rect.y - grid.y) / 112),
          w: Math.round((rect.width + 12) / column),
          h: Math.round((rect.height + 12) / 112),
        };
      });
    const drag = async (target: Locator, cells: number) => {
      // A handle can be visible at the edge of the scroller, where Chromium
      // autoscrolls during a drag and changes the gesture's grid coordinates.
      await target.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
      await target.scrollIntoViewIfNeeded();
      const bounds = (await target.boundingBox())!;
      const stride = await board
        .locator(".hu-dashboard-grid")
        .evaluate((grid) => (grid.getBoundingClientRect().width + 12) / 6);
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      const preview = board.locator(".hu-dashboard-drop-preview");
      await page.mouse.move(x, y);
      await page.mouse.down();
      try {
        await page.mouse.move(x + stride * cells, y, { steps: 8 });
        await expect(preview).toBeVisible();
      } finally {
        await page.mouse.up();
      }
      await expect(preview).toBeHidden();
      await expect(board.locator(".placeholder-resizing")).toBeHidden();
    };
    try {
      expect(initial.layout).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ instanceId: "default-notes", x: 3, y: 1, w: 3 }),
          expect.objectContaining({ instanceId: "default-tasks", x: 0, y: 1, h: 3 }),
        ]),
      );
      await page.getByTestId("home-customize").click();
      expect(await board.locator(".hu-dashboard-card-controls select").count()).toBe(0);
      await drag(notes.getByRole("button", { name: "移动 最近笔记", exact: true }), -1);
      await expect.poll(() => renderedPlacement(notes)).toMatchObject({ x: 2, y: 1, w: 3 });
      await expect.poll(() => renderedPlacement(tasks)).toMatchObject({ y: 4, h: 3 });
      await drag(notes.locator(".react-resizable-handle-se"), 1);
      await expect(board.getByRole("status").filter({ hasText: "最近笔记，" })).toContainText(
        "第 3 列，第 2 行，4 × 3。",
      );
      await expect.poll(() => renderedPlacement(notes)).toEqual({ x: 2, y: 1, w: 4, h: 3 });
      const beforeKeyboard = { x: 0, y: 4, w: 3, h: 3 };
      await expect.poll(() => renderedPlacement(tasks)).toEqual(beforeKeyboard);
      const taskMove = tasks.getByRole("button", { name: "移动 我的任务", exact: true });
      await taskMove.press("Shift+ArrowDown");
      await expect(taskMove).toBeFocused();
      await expect(board.getByRole("status").filter({ hasText: "我的任务，" })).toContainText(
        "第 1 列，第 5 行，3 × 4。",
      );
      await expect.poll(() => renderedPlacement(tasks)).toEqual({ ...beforeKeyboard, h: 4 });
      expect((await read()).board.revision).toBe(initial.revision);
      await board.getByTestId("home-dashboard-save").click();
      await expect(board.getByRole("status").filter({ hasText: "布局已保存" })).toBeVisible();
      const saved = (await read()).board;
      const savedNotes = saved.layout.find(({ instanceId }) => instanceId === "default-notes")!;
      const savedTasks = saved.layout.find(({ instanceId }) => instanceId === "default-tasks")!;
      expect(savedNotes).toMatchObject({ x: 2, y: 1, w: 4 });
      expect(savedTasks).toMatchObject({ y: 4, h: 4 });
      await page.reload();
      await expect(notes).toBeVisible();
      const expectSavedPlacement = async () => {
        const { x, y, w, h } = savedNotes;
        await expect.poll(() => renderedPlacement(notes)).toEqual({ x, y, w, h });
        await expect
          .poll(() => renderedPlacement(tasks))
          .toEqual({ x: savedTasks.x, y: savedTasks.y, w: savedTasks.w, h: savedTasks.h });
      };
      await expectSavedPlacement();
      expect((await read()).board.layout).toEqual(saved.layout);
      await page.getByTestId("home-customize").click();
      await notes.getByRole("button", { name: "移动 最近笔记", exact: true }).press("ArrowLeft");
      await expect.poll(() => renderedPlacement(notes)).toMatchObject({ x: savedNotes.x - 1 });
      await expect(board.getByTestId("home-dashboard-save")).toBeEnabled();
      await cancel.click();
      await expectSavedPlacement();
      expect((await read()).board).toEqual(saved);
    } finally {
      try {
        if ((await cancel.isVisible()) && (await cancel.isEnabled())) await cancel.click();
      } finally {
        // The browser shares the Electron fixture Vault, even when an Electron assertion fails.
        const current = (await read()).board;
        if (current.revision !== initial.revision)
          await call(page, "home.dashboard.update", {
            baseRevision: current.revision,
            instances: initial.instances,
            layout: initial.layout,
          });
      }
    }
  });
});

test("UX19 看板目录可按用途与来源搜索，区分单例、恢复、多实例和不可用来源", { tag: "@dashboard" }, async () => {
  await runOnHosts(test.info(), async (page, name) => {
    page.setDefaultTimeout(10_000);
    await page.setViewportSize({ width: 940, height: 850 });
    if (name === "web") await page.reload();
    const board = page.getByTestId("home-dashboard");
    const initial = (await call<DashboardView>(page, "home.dashboard.get", {})).board;
    const focus = board.locator('[data-instance-id="default-focus"]');
    const dialog = page.getByRole("dialog", { name: "添加卡片" });
    const search = dialog.getByRole("searchbox", { name: "搜索卡片" });
    const source = dialog.getByRole("combobox", { name: "卡片来源" });
    const catalogButton = board.getByRole("button", { name: "添加卡片", exact: true });
    const closeButton = dialog.getByRole("button", { name: "关闭", exact: true });
    const cancel = board.getByRole("button", { name: "取消编辑", exact: true });
    const focusChoice = dialog.getByRole("article", { name: "专注", exact: true });
    const taskChoice = dialog.getByRole("article", { name: "我的任务", exact: true });
    let tasksDisabled = false;
    try {
      await page.getByTestId("home-customize").click();
      await catalogButton.click();
      await source.selectOption("system");
      await search.fill("跟踪计时");
      await expect(focusChoice).toContainText("推荐尺寸 3 × 2");
      await expect(focusChoice.getByRole("button", { name: "已添加 专注" })).toBeDisabled();
      await expect(taskChoice).toHaveCount(0);
      // Escape in a nonempty search input clears the query before it can dismiss the dialog.
      await closeButton.click();
      await expect(dialog).toBeHidden();
      await expect(catalogButton).toBeFocused();
      await focus.getByRole("checkbox", { name: "隐藏" }).check();
      await catalogButton.click();
      await search.fill("专注");
      await focusChoice.getByRole("button", { name: "恢复隐藏卡片 专注" }).click();
      await expect(dialog).toBeHidden();
      await expect(focus.getByRole("checkbox", { name: "隐藏" })).not.toBeChecked();

      await catalogButton.click();
      await source.selectOption("plugin");
      await search.fill("今日安排");
      await expect(taskChoice).toContainText("已有 1 个");
      await taskChoice.getByRole("button", { name: "再添加一个 我的任务" }).click();
      await expect(dialog).toBeHidden();
      await board.getByTestId("home-dashboard-save").click();
      await expect(board.getByRole("status").filter({ hasText: "布局已保存" })).toBeVisible();
      const saved = (await call<DashboardView>(page, "home.dashboard.get", {})).board;
      const tasks = saved.instances.filter(({ widgetType }) => widgetType === "widget:tasks:tasks");
      expect(tasks).toHaveLength(2);
      expect(new Set(tasks.map(({ instanceId }) => instanceId)).size).toBe(2);
      expect(saved.instances.filter(({ widgetType }) => widgetType === "widget:kernel:focus")).toEqual([
        expect.objectContaining({ instanceId: "default-focus", hidden: false }),
      ]);

      await call(page, "plugins.setEnabled", { id: "tasks", enabled: false });
      tasksDisabled = true;
      await expect(board.getByText("卡片所需的插件已停用", { exact: true })).toHaveCount(2);
      await page.getByTestId("home-customize").click();
      await catalogButton.click();
      await search.fill("今日安排");
      await expect(taskChoice.getByRole("button", { name: "当前不可用 我的任务" })).toBeDisabled();
      await closeButton.click();
      await expect(dialog).toBeHidden();
      await cancel.click();
      expect((await call<DashboardView>(page, "home.dashboard.get", {})).board.instances).toEqual(saved.instances);
    } finally {
      if (await dialog.isVisible()) await closeButton.click();
      if ((await cancel.isVisible()) && (await cancel.isEnabled())) await cancel.click();
      if (tasksDisabled) await call(page, "plugins.setEnabled", { id: "tasks", enabled: true });
      const current = (await call<DashboardView>(page, "home.dashboard.get", {})).board;
      if (current.revision !== initial.revision)
        await call(page, "home.dashboard.update", {
          baseRevision: current.revision,
          instances: initial.instances,
          layout: initial.layout,
        });
    }
  });
});

test("F22 顶栏搜索支持模态键盘导航、输入法保护与焦点恢复", { tag: "@palette" }, async ({ browserName }, info) => {
  void browserName;
  await runOnHosts(
    info,
    async (page) => {
      const opener = page.getByTestId("search-toggle");
      const dialog = page.getByTestId("palette-dialog");
      const palette = dialog.getByRole("search", { name: "搜索与命令" });
      const search = palette.getByRole("combobox", { name: "搜索模块、命令和内容" });
      await expect(opener).toHaveAccessibleName("搜索与命令");
      await opener.click();
      await expect(search).toBeFocused();
      await expect(opener).toHaveAttribute("aria-expanded", "true");
      await expect(dialog.getByRole("listbox", { name: "搜索结果", exact: true })).toBeVisible();
      await expect(dialog).toHaveAccessibleName("搜索与命令");
      expect(await dialog.evaluate((node) => node.matches(":modal"))).toBe(true);
      await page.keyboard.press("Shift+Tab");
      await expect(dialog.getByRole("button", { name: "关闭", exact: true })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(search).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(opener).toHaveAttribute("aria-expanded", "false");
      await expect(opener).toBeFocused();

      await page.keyboard.press("ControlOrMeta+Shift+n");
      const outer = page.getByTestId("quick-new-note");
      const title = outer.getByLabel("笔记名称");
      await expect(title).toBeFocused();
      await page.keyboard.press("ControlOrMeta+k");
      await expect(dialog).toBeHidden();
      await expect(outer).toBeVisible();
      await expect(title).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(outer).toBeHidden();

      await opener.click();
      await search.fill("任务");
      for (const key of ["Escape", "Enter"]) {
        await search.dispatchEvent("keydown", { key, isComposing: true, bubbles: true, cancelable: true });
        await expect(search).toBeFocused();
      }
      await page.keyboard.press("Enter");
      await expect(dialog).toBeHidden();
      const destination = page.getByTestId("workbench-tabs").getByRole("tab", { name: "任务", exact: true });
      await expect(destination).toHaveAttribute("aria-selected", "true");
      await expect(destination).toBeFocused();
    },
    withPluginChoices({}),
  );
});

async function showAgent(page: Page) {
  await openWorkbenchModule(page, "HomeCLI");
  await expect(page.getByTestId("homecli-module")).toBeVisible();
}

function newTerminalButton(page: Page) {
  return page.getByRole("button", { name: "新建会话", exact: true });
}

async function splitSinglePaneDown(page: Page) {
  const strip = page.getByTestId("homecli-workspace-tabstrip");
  const down = strip.getByTestId("workspace-split-down");
  if (await strip.evaluate((node) => node.closest(".homecli-tabs")!.getBoundingClientRect().width <= 455)) {
    await expect(down).toBeHidden();
    await strip.getByRole("button", { name: "分栏更多操作", exact: true }).click();
    await page.getByRole("menuitem", { name: "向下分栏", exact: true }).click();
  } else await down.click();
}

async function launchShellPane(page: Page) {
  const editor = page.getByRole("dialog", { name: "新建会话", exact: true });
  await editor.getByRole("radio", { name: "Shell", exact: true }).check();
  return launchWorkspacePane(page, editor.getByRole("button", { name: "启动会话", exact: true }));
}

async function launchWorkspacePane(page: Page, launch: Locator) {
  const [response] = await Promise.all([
    page.waitForResponse((response) => {
      const request = response.request();
      return (
        request.method() === "POST" &&
        new URL(request.url()).pathname === "/api/v1/call" &&
        request.postDataJSON()?.capability === "homecli.sessions.launchInWorkspace"
      );
    }),
    launch.click(),
  ]);
  const result = (await response.json()) as {
    ok: boolean;
    error?: { code: string; message: string };
    data?: { sessionId: string; placement: { leaf: string } };
  };
  expect(
    result,
    result.error ? `${result.error.code}: ${result.error.message}` : "启动应返回已放置的会话",
  ).toMatchObject({
    ok: true,
    data: { sessionId: expect.any(String), placement: { leaf: expect.any(String) } },
  });
  await expect(page.getByTestId("launch-menu")).toHaveCount(0);
  const { sessionId, placement } = result.data!;
  const pane = page
    .getByTestId("workspace-pane")
    .and(page.locator(`[data-pane-id="${placement.leaf}"][data-session-id="${sessionId}"]`));
  await expect(pane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 15_000 });
  return pane;
}

async function lastRow(terminal: Locator, marker: string) {
  // The marker starts the row, so the echoed command line cannot match first.
  const line = terminal
    .locator(".xterm-rows > div")
    .filter({ hasText: new RegExp(`^\\s*${marker}`, "u") })
    .last();
  await expect(line).toContainText(marker, { timeout: 15_000 });
  return line.evaluate((element) => {
    const screen = element.closest(".xterm-screen")!.getBoundingClientRect();
    const row = element.getBoundingClientRect();
    const hit = document.elementFromPoint(row.left + 8, row.top + row.height / 2);
    const clippingAncestors: { className: string; overflow: string; bottom: number }[] = [];
    for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const overflow = getComputedStyle(ancestor).overflowY;
      const bottom = ancestor.getBoundingClientRect().bottom;
      if (overflow !== "visible" && bottom < row.bottom - 1)
        clippingAncestors.push({ className: ancestor.className, overflow, bottom });
    }
    return {
      row: row.toJSON(),
      screen: screen.toJSON(),
      viewport: element.closest(".hu-terminal-wrap")?.getBoundingClientRect().toJSON(),
      clippingAncestors,
      hitClass: hit?.className,
      hitInTerminal: !!hit?.closest(".xterm-screen"),
      rows: element.parentElement?.children.length,
    };
  });
}

test("普通 Herdr 事件拆分中文与 emoji 时，工作区标签和输出仍准确", async ({ browserName: _browserName }, info) => {
  test.setTimeout(90_000);
  const bytes = Buffer.from([0xe4, 0xb8, 0xad, 0xf0, 0x9f, 0xa6, 0x8a]); // 中🦊
  const directory = mkdtempSync(path.join(tmpdir(), "huhu-rpc-"));
  const relay = await fragmentHerdrEvents(directory, process.env.HUHU_HOMECLI_HC_BIN ?? core, bytes);
  try {
    await runOnHosts(
      info,
      async (page, host) => {
        await showAgent(page);
        await newTerminalButton(page).click();
        const pane = await launchShellPane(page);
        const id = (await pane.getAttribute("data-session-id"))!;
        const label = `工作区 ${bytes.toString("utf8")} ${host}`;
        await call(page, "homecli.sessions.rename", { id, name: label });
        const tab = page.getByRole("tab", { name: label, exact: true });
        await expect.poll(() => relay.subscriptions).toBeGreaterThan(0);
        const count = relay.boundaries.length;
        const terminal = pane.getByTestId("terminal-view");
        await terminal.locator(".xterm-helper-textarea").focus();
        await page.keyboard.type("sh .split-herdr.sh");
        await page.keyboard.press("Enter");
        await expect(tab.getByTestId("session-waiting")).toBeVisible();
        const sessions = () =>
          call<{ id: string; name: string; waiting?: { msg: string } }[]>(page, "homecli.sessions.list", {});
        await expect
          .poll(async () => (await sessions()).find((entry) => entry.id === id)?.waiting?.msg)
          .toBe(bytes.toString("utf8"));
        const rendered = terminal.locator(".xterm-rows > div").filter({ hasText: /^中🦊$/u });
        await expect(rendered).toHaveCount(1);
        expect(Buffer.from((await rendered.textContent())!.trim(), "utf8")).toEqual(bytes);
        expect(relay.boundaries.slice(count)).toEqual([[0xb8, 0x9f, 0x8a]]);
        await expect(tab).toContainText(label);
        await expect(pane.getByText(label, { exact: true })).toBeVisible();
        await page.keyboard.press("Enter");
        await expect(tab.getByTestId("session-waiting")).toHaveCount(0);
      },
      withPluginChoices({ homecli: true }, (vault) => {
        writeFileSync(
          path.join(vault, ".split-herdr.sh"),
          `printf '\\344'\nsleep .05\nprintf '\\270\\255\\360'\nsleep .05\nprintf '\\237\\246'\nsleep .05\nprintf '\\212\\r\\n'\nprintf '\\033]7501;state=blocked:kind=permission:msg=${bytes.toString("base64")}\\033\\\\'\nread -r answer\nprintf '\\033]7501;state=clear\\033\\\\'\n`,
        );
      }),
      size,
      { HUHU_HOMECLI_HC_BIN: relay.launcher },
    );
  } finally {
    await relay.close();
    rmTree(directory);
  }
});

test("U0 真实 PTY 分栏拖动后的末行与光标", async ({ browserName }, info) => {
  void browserName;
  test.setTimeout(90_000);
  await runOnHosts(
    info,
    async (page, name, vault) => {
      if (name === "web") await page.setViewportSize({ width: 800, height: 700 });
      await showAgent(page);
      await newTerminalButton(page).click();
      const pane = await launchShellPane(page);
      const affected = pane.getByTestId("terminal-view");
      await splitSinglePaneDown(page);
      await launchShellPane(page);
      await expect(page.getByTestId("workspace-pane").getByTestId("terminal-view")).toHaveCount(2);
      const handle = page.getByRole("separator", { name: "上下分栏高度" });
      await expect
        .poll(() =>
          handle.evaluate(
            (element) => Number(element.getAttribute("aria-valuemax")) - Number(element.getAttribute("aria-valuemin")),
          ),
        )
        .toBeGreaterThan(0);
      const bounds = (await handle.boundingBox())!;
      const before = await handle.getAttribute("aria-valuenow");
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await page.mouse.down();
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2 + 40, { steps: 7 });
      await page.mouse.up();
      await expect(handle).not.toHaveAttribute("aria-valuenow", before!);
      await affected.locator(".xterm-helper-textarea").focus();
      await expect(affected.getByTestId("terminal-observer")).toHaveCount(0);
      const sample = `.u0-pty-size-${name}`;
      await page.keyboard.type(`sh .u0-terminal.sh ${sample}`);
      await page.keyboard.press("Enter");
      const observation = await lastRow(affected, "U0-LAST-ROW");
      expect(observation.hitInTerminal).toBe(true);
      expect(observation.clippingAncestors).toEqual([]);
      const rows = affected.locator(".xterm-rows > div");
      await expect(rows.last()).toContainText("U0-LAST-ROW");
      await expect(rows.last().locator(".xterm-cursor")).toBeVisible();
      await screenshot(info, page, `${name}-12-terminal`);
      await info.attach(`${name}-terminal`, {
        body: JSON.stringify({ ...observation, ptySize: readFileSync(path.join(vault, sample), "utf8").trim() }),
        contentType: "application/json",
      });
    },
    withPluginChoices({ homecli: true }, (vault) =>
      writeFileSync(
        path.join(vault, ".u0-terminal.sh"),
        "stty size > \"$1\"\nread rows cols < \"$1\"\nprintf '\\033[2J\\033[H'\nfor i in 1 2 3 4 5 6 7 8 9; do printf 'PTY sample %s\\r\\n' \"$i\"; done\nprintf '\\033[%s;1H%s%s' \"$rows\" 'U0-LAST-' 'ROW'\nread answer\n",
      ),
    ),
    { width: 1160, height: 960 },
  );
});

test("UX08 实际 PTY 随分栏、视口和字号同步，末行完整可见", async ({ browserName }, info) => {
  void browserName;
  test.setTimeout(180_000);
  await runOnHosts(
    info,
    async (page, name, vault, app) => {
      type Grid = { rows: number; cols: number };
      const sizes = new Map<string, { grid: Grid; changedAt: number }>();
      const changes: { id: string; mode: string; grid: Grid; at: number }[] = [];
      page.on("websocket", (socket) => {
        const url = new URL(socket.url());
        if (!url.pathname.startsWith("/ws/terminal/")) return;
        const id = decodeURIComponent(url.pathname.split("/").at(-1)!);
        const connection = {
          grid: { rows: Number(url.searchParams.get("rows")), cols: Number(url.searchParams.get("cols")) },
          changedAt: performance.now(),
        };
        const record = (mode: string) => {
          connection.changedAt = performance.now();
          changes.push({ id, mode, grid: connection.grid, at: Math.round(connection.changedAt) });
        };
        record("connecting");
        socket.on("framereceived", ({ payload }) => {
          if (typeof payload !== "string") return;
          const reply = JSON.parse(payload) as { type?: string; mode?: string };
          if (reply.type !== "mode" || !reply.mode) return;
          record(reply.mode);
          if (reply.mode === "control") sizes.set(id, connection);
          else if (sizes.get(id) === connection) sizes.delete(id);
        });
        socket.on("framesent", ({ payload }) => {
          if (typeof payload !== "string") return;
          const resize = JSON.parse(payload) as Grid & { type?: string };
          if (resize.type !== "resize") return;
          connection.grid = { rows: resize.rows, cols: resize.cols };
          record("resize");
        });
        socket.on("close", () => {
          record("closed");
          if (sizes.get(id) === connection) sizes.delete(id);
        });
      });
      await showAgent(page);
      const history = page.getByRole("complementary", { name: "会话历史", exact: true });
      if (await history.isVisible()) await history.getByRole("button", { name: "关闭 会话历史" }).click();
      await newTerminalButton(page).click();
      const pane = await launchShellPane(page);
      const terminal = pane.getByTestId("terminal-view");
      await expect(terminal.getByTestId("terminal-observer")).toHaveCount(0);
      await expect(terminal).toHaveCSS("position", "relative");
      await expect(terminal.locator(".xterm")).toHaveCSS("position", "relative");
      await expect(terminal.locator(".xterm-viewport")).toHaveCSS("overflow-y", "scroll");
      const session = (await pane.getAttribute("data-session-id"))!;
      const grid = () => sizes.get(session)?.grid;
      const screenRows = terminal.locator(".xterm-rows > div");
      let reportedChanges = 0;
      const verify = (step: string) =>
        test.step(`${name}: ${step}`, async () => {
          const marker = `UX08-${step}`;
          const sample = `.${name}-${marker}`;
          const output = path.join(vault, sample);
          const input = terminal.locator(".xterm-helper-textarea");
          let expected: Grid | undefined;
          let pty: number[] | undefined;
          let observation: Awaited<ReturnType<typeof lastRow>> | undefined;
          try {
            await input.focus();
            await expect(input).toBeFocused();
            await expect(pane).toHaveAttribute("data-active", "true");
            if (await page.evaluate(() => matchMedia("(max-width: 820px)").matches)) {
              await expect(pane.getByRole("group", { name: /输入控制$/u })).toBeVisible();
            }
            // 激活窄窗分栏会加入输入控制条；只采样这次布局完成后的控制连接。
            const focusedAt = performance.now();
            await expect
              .poll(
                async () => {
                  const renderedRows = await screenRows.evaluateAll((rows) => {
                    const last = rows.at(-1);
                    const host = last?.closest(".hu-terminal");
                    if (!host || !last || last.getBoundingClientRect().bottom > host.getBoundingClientRect().bottom + 1)
                      return 0;
                    return rows.length;
                  });
                  const active = sizes.get(session);
                  if (
                    !active ||
                    renderedRows !== active.grid.rows ||
                    performance.now() - Math.max(focusedAt, active.changedAt) < 150
                  )
                    return undefined;
                  expected = active.grid;
                  return expected;
                },
                { message: `${name} ${step}: xterm must settle on the controlling connection` },
              )
              .toMatchObject({ rows: expect.any(Number), cols: expect.any(Number) });
            await expect(input).toBeFocused();
            await page.keyboard.type(`sh .ux08-terminal.sh ${marker} ${expected!.rows} ${expected!.cols} ${sample}`);
            await page.keyboard.press("Enter");
            observation = await lastRow(terminal, marker);
            await expect
              .poll(() => existsSync(output) && readFileSync(output, "utf8").trim().length > 0, {
                message: `${name} ${step}: stty sample written`,
              })
              .toBe(true);
            pty = readFileSync(output, "utf8").trim().split(/\s+/u).map(Number);
            expect(grid(), `${name} ${step}: grid changed during PTY sampling`).toEqual(expected);
            expect(pty, `${name} ${step}: stty rows and columns`).toEqual([expected!.rows, expected!.cols]);
            expect(observation.rows).toBe(expected!.rows);
            expect(observation.clippingAncestors).toEqual([]);
            expect(observation.hitInTerminal).toBe(true);
            const cursor = screenRows.last().locator(".xterm-cursor");
            await expect(cursor).toHaveText("#");
            expect(
              await cursor.evaluate((node) => {
                const cell = node.getBoundingClientRect();
                const screen = node.closest(".xterm-screen")!.getBoundingClientRect();
                const hit = document.elementFromPoint(cell.left + cell.width / 2, cell.top + cell.height / 2);
                return (
                  cell.width > 0 &&
                  cell.right <= screen.right + 1 &&
                  cell.bottom <= screen.bottom + 1 &&
                  !!hit?.closest(".xterm-screen")
                );
              }),
            ).toBe(true);
            await page.keyboard.press("Enter"); // 回到原 shell 及其滚动回看
            return expected!;
          } finally {
            const timeline = changes.slice(reportedChanges).filter(({ id }) => id === session);
            reportedChanges = changes.length;
            const file = info.outputPath(`${name}-${step}-grid.json`);
            writeFileSync(file, JSON.stringify({ expected, pty, latest: grid(), observation, timeline }));
            await info.attach(`${name}-${step}`, { path: file, contentType: "application/json" });
          }
        });
      const initial = await verify("initial");
      expect(initial.rows).toBeGreaterThan(1);
      await splitSinglePaneDown(page);
      const sibling = await launchShellPane(page);
      await expect(page.getByTestId("workspace-pane").getByTestId("terminal-view")).toHaveCount(2);
      await expect.poll(() => grid()?.rows ?? Infinity).toBeLessThan(initial.rows);
      await verify("split");
      for (const direction of ["left", "right", "up", "down"] as const) {
        const before = grid()!;
        const actions = page.getByRole("menu", { name: "分栏更多操作", exact: true });
        await sibling.getByRole("button", { name: "分栏更多操作" }).click();
        await actions.getByTestId("workspace-pane-move").click();
        if (direction === "left" || direction === "up") {
          await pane.getByRole("button", { name: "分栏更多操作" }).click();
          await actions.getByTestId(`workspace-split-${direction}`).click();
        } else {
          await pane.getByTestId(`workspace-split-${direction}`).click();
        }
        const horizontal = direction === "left" || direction === "right";
        const preceding = direction === "left" || direction === "up";
        await expect
          .poll(async () => {
            const [a, b] = await Promise.all([pane.boundingBox(), sibling.boundingBox()]);
            if (!a || !b) return false;
            const [original, moved] = horizontal ? [a.x, b.x] : [a.y, b.y];
            return preceding ? moved < original : moved > original;
          })
          .toBe(true);
        if (direction === "left" || direction === "up") await expect.poll(grid).not.toEqual(before);
        await verify(direction);
      }
      const handle = page.getByRole("separator", { name: "上下分栏高度" });
      await expect
        .poll(() =>
          handle.evaluate(
            (element) => Number(element.getAttribute("aria-valuemax")) - Number(element.getAttribute("aria-valuemin")),
          ),
        )
        .toBeGreaterThan(0);
      const beforeDrag = await verify("before-drag");
      const bounds = (await handle.boundingBox())!;
      const value = await handle.getAttribute("aria-valuenow");
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await page.mouse.down();
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2 + 45, { steps: 7 });
      await page.mouse.up();
      await expect(handle).not.toHaveAttribute("aria-valuenow", value!);
      await expect.poll(grid).not.toEqual(beforeDrag);
      const splitGrid = await verify("dragged");
      await sibling.getByRole("button", { name: "放大分栏" }).click();
      await expect(pane).toBeHidden();
      await sibling.getByRole("button", { name: "还原分栏" }).click();
      await expect(pane).toBeVisible();
      // 还原后仍由另一分栏激活。重新聚焦原终端并读回 PTY，再比较同一控制条布局。
      expect(await verify("restored")).toEqual(splitGrid);
      if (name === "electron") {
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(960, 760));
      } else {
        await page.setViewportSize({ width: 920, height: 680 });
      }
      await expect.poll(grid).not.toEqual(splitGrid);
      const resized = await verify("viewport");
      const sizePreference = await page.locator("html").evaluate((html) => ({
        value: html.style.getPropertyValue("--font-size"),
        priority: html.style.getPropertyPriority("--font-size"),
      }));
      try {
        await page.evaluate(() => {
          document.documentElement.style.setProperty("--font-size", "18px");
          window.dispatchEvent(new Event("huhu:appearance-changed"));
        });
        await expect.poll(() => grid()?.cols ?? Infinity).toBeLessThan(resized.cols);
        let last = await verify("font");
        if (name === "electron") {
          for (const zoom of [1.5, 1.25]) {
            const actual = await app.evaluate(({ BrowserWindow }, factor) => {
              const contents = BrowserWindow.getAllWindows()[0]!.webContents;
              contents.setZoomFactor(factor);
              return contents.getZoomFactor();
            }, zoom);
            expect(actual).toBeCloseTo(zoom, 2);
            await expect.poll(grid).not.toEqual(last);
            last = await verify(`zoom-${zoom * 100}`);
          }
        }
      } finally {
        await page.locator("html").evaluate((html, { value, priority }) => {
          if (value) html.style.setProperty("--font-size", value, priority);
          else html.style.removeProperty("--font-size");
          window.dispatchEvent(new Event("huhu:appearance-changed"));
        }, sizePreference);
        if (name === "electron")
          await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.setZoomFactor(1.25));
      }
    },
    withPluginChoices({ homecli: true }, (vault) =>
      writeFileSync(
        path.join(vault, ".ux08-terminal.sh"),
        `
set -eu
for attempt in $(seq 1 100); do
  stty size > "$4"
  read -r rows cols < "$4"
  [ "$rows" = "$2" ] && [ "$cols" = "$3" ] && break
  sleep .03
done
read -r rows cols < "$4"
printf '\\033[?1049h\\033[2J\\033[H'
i=0
while [ "$i" -lt "$((rows * 3))" ]; do
  printf 'PTY sample %s\\r\\n' "$i"
  i=$((i + 1))
done
printf '\\033[%s;1H%s\\033[K' "$rows" "$1"
printf '\\033[%s;%sH#\\033[%s;%sH' "$rows" "$cols" "$rows" "$cols"
read -r answer
printf '\\033[?1049l'
`,
      ),
    ),
    { width: 1180, height: 940 },
  );
});

test("UX09 Space 树定位同一终端，标签按工作区分组且刷新保留布局", async ({ browserName }, info) => {
  void browserName;
  test.setTimeout(120_000);
  const otherName = "UX09 第二工作区";
  type Entry = { id: string; spaceId: string; terminalId: string | null };
  let launched: Entry[] = [];
  await runOnHosts(
    info,
    async (page, name, vault, app) => {
      page.setDefaultTimeout(10_000);
      if (name === "web") {
        await call(await app.firstWindow(), "homecli.runtime.prepare", {});
        await expectHomecliCoreConnected(page);
      }
      await showAgent(page);
      const panes = page.getByTestId("workspace-pane");
      const top = page.getByTestId("homecli-workspace-tabstrip");
      const items = top.getByRole("tab");
      const navigation = page.getByRole("button", { name: "会话导航", exact: true });
      const drawer = page.getByTestId("homecli-sidebar-drawer");
      const openTree = async () => {
        if (await navigation.isVisible()) {
          await navigation.click();
          await expect(drawer).toBeVisible();
        }
      };
      const spaces = page
        .getByRole("region", { name: "机器与 Space", exact: true })
        .getByRole("region", { name: "本机", exact: true });
      // Web 字节流绑定到启动者的会话代次；桌面随后核对同一批终端。
      if (name === "web") {
        const start = async () => {
          await newTerminalButton(page).click();
          await launchShellPane(page);
          await expect(panes.getByTestId("terminal-view")).toHaveCount(1);
          await splitSinglePaneDown(page);
          await launchShellPane(page);
          await expect(panes.getByTestId("terminal-view")).toHaveCount(2);
        };
        await start();
        await openTree();
        await spaces.getByRole("button", { name: "在 本机 新建 Space", exact: true }).click();
        const form = page.getByTestId("space-dialog");
        await form.getByLabel("工作空间名称").fill(otherName);
        await form.getByLabel("工作目录", { exact: true }).fill(path.join(vault, "ux09-other"));
        await form.getByTestId("space-save").click();
        await expect(form).toBeHidden();
        await openTree();
        await expect(spaces.getByTestId("homecli-space-item").filter({ hasText: otherName })).toHaveAttribute(
          "aria-pressed",
          "true",
        );
        if (await drawer.isVisible()) await drawer.getByRole("button", { name: "关闭会话导航" }).click();
        await start();
      }
      const list = () => call<Entry[]>(page, "homecli.sessions.list", {});
      const readLayout = async (spaceId: string) =>
        (await call<WorkspaceView>(page, "homecli.layout.local.get", { spaceId })).layout;
      await expect.poll(async () => (await list()).length).toBe(4);
      const identity = ({ id, spaceId, terminalId }: Entry) => ({ id, spaceId, terminalId });
      const before = (await list()).map(identity);
      if (name === "web") launched = before;
      else {
        expect(launched).toHaveLength(4);
        expect(before).toEqual(expect.arrayContaining(launched));
      }
      const spaceIds = [...new Set(before.map(({ spaceId }) => spaceId))];
      expect(spaceIds).toHaveLength(2);
      const groups = await Promise.all(
        spaceIds.map(async (spaceId) => {
          const sessions = before.filter((entry) => entry.spaceId === spaceId);
          expect(sessions).toHaveLength(2);
          for (const session of sessions) expect(session.terminalId).toEqual(expect.any(String));
          const layout = await readLayout(spaceId);
          expect(layout.tabs).toHaveLength(1);
          return { spaceId, sessions, layout, tab: layout.tabs[0]!.id };
        }),
      );
      expect(new Set(groups.map(({ tab }) => tab)).size).toBe(2);
      const bySession = (id: string) => page.locator(`[data-session-id="${id}"]`);
      const verify = async ({ spaceId, sessions, tab }: (typeof groups)[number]) => {
        const space = spaces.getByTestId("homecli-space-item").and(page.locator(`[data-space-id="${spaceId}"]`));
        await openTree();
        await space.click();
        await expect(drawer).toBeHidden();
        await openTree();
        await expect(space).toHaveAttribute("aria-pressed", "true");
        if (await drawer.isVisible()) await drawer.getByRole("button", { name: "关闭会话导航" }).click();
        await expect(drawer).toBeHidden();
        await expect(items).toHaveCount(1);
        await expect(items).toHaveAttribute("data-strip-tab", tab);
        await expect(panes).toHaveCount(2);
        for (const { id } of sessions) {
          const treeItem = spaces.getByTestId("space-session").and(bySession(id));
          const pane = panes.and(bySession(id));
          await openTree();
          await treeItem.click();
          await expect(drawer).toBeHidden();
          await openTree();
          await expect(treeItem).toHaveAttribute("aria-current", "true");
          await expect(treeItem.locator('[data-provider-icon="shell"]')).toBeVisible();
          if (await drawer.isVisible()) await drawer.getByRole("button", { name: "关闭会话导航" }).click();
          await expect(drawer).toBeHidden();
          await expect(items).toHaveAttribute("aria-selected", "true");
          await expect(items.locator('[data-provider-icon="shell"]')).toBeVisible();
          await expect(pane).toHaveAttribute("data-active", "true");
          await expect(pane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
        }
      };
      for (const group of [...groups, ...groups]) await verify(group);
      await openTree();
      await spaces.getByRole("button", { name: "本机", exact: true }).click();
      await expect(spaces.getByRole("button", { name: "本机", exact: true })).toHaveAttribute("aria-expanded", "false");
      await expect(spaces.getByTestId("homecli-space-item")).toHaveCount(0);
      if (await drawer.isVisible()) await drawer.getByRole("button", { name: "关闭会话导航" }).click();
      await expect(items).toHaveCount(1);
      await page.reload();
      await showAgent(page);
      for (const group of groups) {
        await verify(group);
        expect(await readLayout(group.spaceId)).toEqual(group.layout);
      }
      const after = (await list()).map(identity);
      expect(after).toHaveLength(before.length);
      expect(after).toEqual(expect.arrayContaining(before.map(identity)));
      await info.attach(`${name}-session-navigation`, {
        body: JSON.stringify(before),
        contentType: "application/json",
      });
    },
    withPluginChoices({ homecli: true }, (vault) => mkdirSync(path.join(vault, "ux09-other"))),
    { width: 1340, height: 950 },
    {},
    "web",
  );
});

test("UX10 按需启动器支持模型搜索、键盘返回和窄窗启动", async ({ browserName }, info) => {
  void browserName;
  test.setTimeout(120_000);
  const bin = mkdtempSync(path.join(tmpdir(), "huhu-ux10-"));
  const argvFile = path.join(bin, "claude.argv");
  const readArgv = () => (existsSync(argvFile) ? readFileSync(argvFile, "utf8").trimEnd().split("\n") : []);
  writeFileSync(
    path.join(bin, "claude"),
    `#!/bin/sh
if [ "$1" = "--version" ]; then printf '2.1.0 (Claude Code)\\n'; exit 0; fi
printf '%s\\n' "$@" > "$0.argv"
printf 'UX10-ARGV:%s\\n' "$@"
while IFS= read -r line; do :; done
`,
    { mode: 0o700 },
  );
  try {
    await runOnHosts(
      info,
      async (page, name) => {
        await showAgent(page);
        const history = page.getByRole("complementary", { name: "会话历史", exact: true });
        if (await history.isVisible()) await history.getByRole("button", { name: "关闭 会话历史" }).click();
        await page.setViewportSize({ width: 690, height: 525 });
        const trigger = newTerminalButton(page);
        await expect(trigger).toBeEnabled();
        await trigger.focus();
        await expect(trigger).toBeFocused();
        await page.keyboard.press("Enter");
        const menu = page.getByRole("dialog", { name: "新建会话" });
        await expect(menu).toBeVisible();
        const provider = menu
          .getByRole("group", { name: "程序" })
          .getByRole("radio", { name: "Claude Code", exact: true });
        const advanced = menu.getByRole("button", { name: "启动选项", exact: true });
        const search = menu.getByRole("searchbox", { name: "搜索模型" });
        const submit = menu.getByRole("button", { name: "启动会话", exact: true });
        await menu.getByRole("radio", { name: "Shell", exact: true }).check();
        await expect(provider).toBeEnabled();
        await expect(search).toBeHidden();
        const compact = await menu.boundingBox();
        await provider.focus();
        await page.keyboard.press("Space");
        await expect(provider).toBeChecked();
        await advanced.focus();
        await page.keyboard.press("Tab");
        await expect(search).toBeFocused();
        await search.fill("no-matching-program-abc");
        await search.press("Enter");
        await expect(menu.getByText("没有匹配的模型", { exact: true })).toBeVisible();
        await expect(search).toBeFocused();
        await search.fill("opus");
        await page.keyboard.press("Enter");
        await expect(menu.getByRole("radio", { name: "Opus", exact: true })).toBeChecked();
        await menu.getByLabel("推理档位").selectOption("high");
        await expect(menu.getByRole("checkbox", { name: "快速模式", exact: true })).toBeVisible();
        await search.fill("haiku");
        await page.keyboard.press("Enter");
        await expect(menu.getByRole("radio", { name: "Haiku", exact: true })).toBeChecked();
        await expect(menu.getByLabel("推理档位")).toHaveCount(0);
        await expect(menu.getByRole("checkbox", { name: "快速模式", exact: true })).toHaveCount(0);
        await advanced.focus();
        await page.keyboard.press("Enter");
        await expect(search).toBeHidden();
        await expect(advanced).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);
        await expect(trigger).toBeFocused();

        await trigger.click();
        await menu.getByRole("radio", { name: "Shell", exact: true }).check();
        await provider.check();
        await search.fill("opus");
        await menu.getByRole("radio", { name: "Opus", exact: true }).check();
        await expect(menu.getByLabel("推理档位")).toHaveValue("");
        await menu.getByLabel("推理档位").selectOption("high");
        const prompt = `ux10-prompt-${name}`;
        await menu.getByLabel("附加提示词").fill(prompt);
        const bounds = await menu.evaluate((node) => {
          const box = node.getBoundingClientRect();
          return {
            left: box.left,
            right: box.right,
            top: box.top,
            bottom: box.bottom,
            width: box.width,
            viewport: { width: innerWidth, height: innerHeight },
          };
        });
        await expect(submit).toBeInViewport({ ratio: 1 });
        expect(bounds.left).toBeGreaterThanOrEqual(0);
        expect(bounds.top).toBeGreaterThanOrEqual(0);
        expect(bounds.right).toBeLessThanOrEqual(bounds.viewport.width);
        expect(bounds.bottom).toBeLessThanOrEqual(bounds.viewport.height);
        const pane = await launchWorkspacePane(page, submit);
        await expect(menu).toHaveCount(0);
        await expect.poll(readArgv).toContain(prompt);
        const argv = readArgv();
        for (const [flag, value] of [
          ["--model", "opus"],
          ["--effort", "high"],
        ] as const) {
          const index = argv.indexOf(flag);
          expect(argv.slice(index, index + 2)).toEqual([flag, value]);
        }
        await expect(pane.locator(".xterm-rows")).toContainText(`UX10-ARGV:${prompt}`);
        await info.attach(`${name}-launcher-geometry`, {
          body: JSON.stringify({ compact, bounds, argv }),
          contentType: "application/json",
        });
      },
      withPluginChoices({ homecli: true }),
      { width: 1050, height: 800 },
      { PATH: `${bin}:${process.env["PATH"] ?? ""}` },
    );
  } finally {
    rmTree(bin);
  }
});
