import { checkDisclosure } from "../helpers/disclosure-target.js";
import { randomUUID } from "node:crypto";
import { calendarTrigger, fillDate } from "../helpers/date-fields.js";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import type {
  OwnedAutomationPlan,
  PlanRef,
  TaskDto,
  TaskFolderTree,
  TaskFolderWriteResult,
} from "../../../packages/contracts/src/index.js";
import { openApp, root, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const openTasks = (page: Page) =>
  page.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name: "任务", exact: true }).click();
const activeView = (page: Page) => page.locator('.tasks-views > [data-layer="active"]');
const activeList = (page: Page) =>
  activeView(page).locator('[data-testid="task-list"]:not(.tasks-folder-views > [data-layer="leaving"] *)');

type GraphWorkerAttempt = { url: string; failures: string[]; layouts: string[][] };
declare global {
  interface Window {
    tasksGraphWorkers?: GraphWorkerAttempt[];
  }
}
type GraphAssetProbe = { readGraphAssets(): { requested: string[]; loaded: string[] } };

test("完成前置立即进入接下来，重开前置恢复等待", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const before = await call<TaskDto>(page, "tasks.create", { title: "准备材料" });
    const after = await call<TaskDto>(page, "tasks.create", {
      title: "提交材料",
      prerequisiteIds: [before.id],
      availableAt: "2099-01-01T00:00:00Z",
    });
    await openTasks(page);
    await expect(page.getByTestId("task-nav-next")).toHaveAttribute("aria-current", "page");
    const row = (task: TaskDto) => activeList(page).locator(`[data-task-id="${task.id}"]`);
    await expect(row(before)).toBeVisible();
    await expect(row(after)).toHaveCount(0);
    const done = await call<TaskDto>(page, "tasks.setStatus", {
      id: before.id,
      expectedVersion: before.version,
      status: "completed",
    });
    await expect(row(after)).toBeVisible();
    await expect(row(before)).toHaveCount(0);
    await call(page, "tasks.setStatus", { id: done.id, expectedVersion: done.version, status: "open" });
    await expect(row(before)).toBeVisible();
    await expect(row(after)).toHaveCount(0);
  } finally {
    await close();
  }
});

test("S5 提前完成弹窗打开后前置重开，旧确认不写入，再确认只完成一次", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const a = await call<TaskDto>(page, "tasks.create", { title: "等校对" });
    const c = await call<TaskDto>(page, "tasks.create", { title: "等签字" });
    const done = await call<TaskDto>(page, "tasks.setStatus", {
      id: c.id,
      expectedVersion: c.version,
      status: "completed",
    });
    const b = await call<TaskDto>(page, "tasks.create", { title: "发布", prerequisiteIds: [a.id, c.id] });
    const read = () => call<TaskDto>(page, "tasks.read", { id: b.id });
    await openTasks(page);
    await page.locator('[data-folder-id="@root"]').getByTestId("task-folder-link").click();
    await activeList(page).locator(`[data-task-id="${b.id}"]`).getByTestId("task-open").click();
    const status = page.getByTestId("task-detail").getByTestId("task-status");
    const early = page.getByRole("dialog", { name: "提前完成任务" });
    const confirm = early.getByRole("button", { name: "确认提前完成" });
    await status.click();
    await expect(early.getByRole("button", { name: "取消" })).toBeFocused();
    await expect(early).toContainText(a.title);
    await call(page, "tasks.setStatus", { id: c.id, expectedVersion: done.version, status: "open" });
    await expect(early).not.toContainText(c.title);
    await confirm.click();
    await expect(page.getByText(/任务状态保存失败.*等待原因/).first()).toBeVisible();
    expect(await read()).toMatchObject({ version: b.version, status: "open" });
    await status.click();
    await expect(early).toContainText(a.title);
    await expect(early).toContainText(c.title);
    await confirm.press("Enter");
    await expect.poll(read).toMatchObject({ status: "completed" });
    expect((await read()).comments.filter((item) => item.event === "close")).toHaveLength(1);
  } finally {
    await close();
  }
});

test("接下来、快速收集与完成历史", async () => {
  const { app, page, close } = await openApp();
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
    const folder = (await call<TaskFolderWriteResult>(page, "tasks.folders.create", { parentId: null, name: "发布" }))
      .folder;
    const created = await call<TaskDto>(page, "tasks.create", { title: "核对发布说明" });
    await call(page, "tasks.create", { title: "已逾期任务", due: "2020-01-01" });
    await call(page, "tasks.create", { title: "远期任务", due: "2099-01-01" });
    await call(page, "tasks.create", { title: "放进发布文件夹", folderId: folder.id });
    const read = () => call<TaskDto>(page, "tasks.read", { id: created.id });
    await openTasks(page);

    // 三栏：左侧导航与文件夹树、中间列表、选中任务后右侧详情；中栏不小于 320。
    const workspace = page.getByTestId("task-workspace");
    await expect(workspace).toHaveAttribute("data-tier", "wide");
    await expect(page.getByTestId("task-nav-next")).toHaveAttribute("aria-current", "page");
    const title = activeView(page).getByTestId("task-page-title");
    await expect(title).toHaveText("接下来");
    if (await page.evaluate(() => matchMedia("(pointer: fine)").matches)) {
      await expect(title).toHaveCSS("font-size", "20px");
      await expect(page.locator(".tasks-search")).toHaveCSS("height", "32px");
      await expect(activeView(page).locator(".hu-quick-entry")).toHaveCSS("height", "44px");
    }

    // 只显示非空分组：已逾期在前，无截止时间在后；组标题整行可折叠并显示条数。
    const list = activeList(page);
    const groups = list.getByTestId("task-group");
    await expect(groups.first()).toHaveAttribute("data-group", "overdue");
    await expect(groups.last()).toHaveAttribute("data-group", "none");
    await expect(list.locator('[data-group="today"]')).toHaveCount(0);
    const none = list.locator('[data-group="none"]');
    await expect(none.getByRole("button", { name: /无截止时间/ })).toContainText("项");
    await none.getByRole("button", { name: /无截止时间/ }).click();
    await expect(none.getByTestId("task-row").first()).toBeHidden();
    await none.getByRole("button", { name: /无截止时间/ }).click();

    // 快速收集：目标可见，Enter 提交，成功后清空并留在输入框。
    const quick = page.getByTestId("task-quick-title");
    await expect(page.getByTestId("task-quick-target")).toContainText("根目录");
    await quick.fill("   ");
    await expect(page.getByTestId("task-quick-send")).toBeDisabled();
    await quick.fill("快速收集的任务");
    await quick.press("Enter");
    await expect(list.getByTestId("task-row").filter({ hasText: "快速收集的任务" })).toHaveCount(1);
    await expect(quick).toHaveValue("");
    await expect(quick).toBeFocused();

    // 圆圈与标题是两个独立目标；勾选后行原位停留 5 秒，可撤销，到期后写入并移出接下来。
    const row = list.locator(`[data-task-id="${created.id}"]`);
    const status = row.getByTestId("task-status");
    await expect(status).toHaveAccessibleName("完成 核对发布说明");
    await status.press("Space");
    await expect(status).toHaveAccessibleName("撤销完成 核对发布说明");
    await expect(page.getByTestId("task-pane").getByTestId("task-detail")).toHaveCount(0);
    expect(await read()).toMatchObject({ status: "open", version: created.version });
    await status.click();
    await expect(status).toHaveAccessibleName("完成 核对发布说明");
    await status.click();
    await expect(row).toHaveCount(0, { timeout: 10_000 });
    expect(await read()).toMatchObject({ status: "completed" });

    // 已完成：按完成日分组、新到旧；点圆圈重新打开。
    await page.getByTestId("task-nav-completed").click();
    await expect(activeView(page).getByTestId("task-page-title")).toHaveText("已完成");
    const doneRow = list.locator(`[data-task-id="${created.id}"]`);
    await expect(list.getByTestId("task-group").first()).toHaveAttribute("data-group", /^done-\d{4}-\d{2}-\d{2}$/);
    await expect(doneRow.getByTestId("task-status")).toHaveAttribute("data-status", "completed");
    await expect(doneRow.locator(".tasks-row-title")).toHaveCSS("text-decoration-line", "line-through");
    await expect(workspace.locator(".task-row.done .task-title, .task-item.done .task-title")).toHaveCount(0);
    await doneRow.getByTestId("task-status").click();
    await expect.poll(async () => (await read()).status).toBe("open");
    await page.getByTestId("task-nav-next").click();
    await expect(list.locator(`[data-task-id="${created.id}"]`).getByTestId("task-status")).toHaveAttribute(
      "data-status",
      "open",
    );

    // 点标题打开右侧详情，圆圈状态与列表一致；Esc 关闭，焦点回到该行标题。
    await list.locator(`[data-task-id="${created.id}"]`).getByTestId("task-open").click();
    await expect(page.getByTestId("task-detail")).toBeVisible();
    await expect(workspace.locator('[role="separator"]')).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("task-detail")).toHaveCount(0);
    await expect(list.locator(`[data-task-id="${created.id}"]`).getByTestId("task-open")).toBeFocused();

    // 分隔线：方向键 16px，Home 回标准宽度。
    const sidebarEdge = workspace.locator('[role="separator"][data-column="sidebar"]');
    await sidebarEdge.focus();
    await expect(sidebarEdge).toHaveAttribute("aria-valuenow", "220");
    await sidebarEdge.press("ArrowRight");
    await expect(sidebarEdge).toHaveAttribute("aria-valuenow", "236");
    await sidebarEdge.press("Home");
    await expect(sidebarEdge).toHaveAttribute("aria-valuenow", "220");
  } finally {
    await close();
  }
});

test("U05 中文长标题、独立完成命中、撤销计数和日历定位", async () => {
  const { app, page, close } = await openApp();
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
    await openTasks(page);
    const quick = activeView(page).getByTestId("task-quick-title");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const title = "核对本月手册的目录与无障碍标注".repeat(9);
    await quick.fill(title);
    await quick.press("Enter");
    await expect(quick).toHaveValue("");
    await expect(quick).toBeFocused();
    const rows = activeList(page).getByTestId("task-row").filter({ hasText: title });
    await expect(rows).toHaveCount(1);
    const id = await rows.getAttribute("data-task-id");
    const read = () => call<TaskDto>(page, "tasks.read", { id });
    const original = await read();
    const geometry = await rows.evaluate((row) => {
      const title = row.querySelector<HTMLElement>(".tasks-row-title")!;
      const status = row.querySelector<HTMLElement>('[data-testid="task-status"]')!.getBoundingClientRect();
      const circle = row.querySelector(".hu-completion-indicator")!.getBoundingClientRect();
      const open = row.querySelector('[data-testid="task-open"]')!.getBoundingClientRect();
      return {
        multiline: title.offsetHeight > parseFloat(getComputedStyle(title).lineHeight) * 1.5,
        visible: title.scrollWidth <= title.clientWidth + 1 && open.left >= status.right,
        target: status.width >= 40 && status.height >= 44,
        centered: Math.abs(status.left + status.width / 2 - circle.left - circle.width / 2) < 1,
        diameter: circle.width,
      };
    });
    expect(geometry).toEqual({ multiline: true, visible: true, target: true, centered: true, diameter: 17 });
    const counter = page.getByTestId("task-nav-next").locator(".tasks-count");
    const before = Number(await counter.innerText());
    const status = rows.getByTestId("task-status");
    await status.click({ position: { x: 3, y: 4 } });
    await expect(counter).toHaveText(String(before - 1));
    await expect(page.getByTestId("task-detail")).toHaveCount(0);
    const preview = page.locator('[data-sonner-toast][data-removed="false"]').filter({ hasText: "5 秒内可撤销" });
    await expect(preview.getByRole("button", { name: "撤销", exact: true })).toBeVisible();
    const check = preview.locator(".hu-completion-feedback");
    await expect(check).toBeVisible();
    await expect(check).toHaveCSS("animation-name", "hu-motion-check-in");
    await expect(status.locator(".hu-completion-indicator")).toHaveCSS("animation-name", "hu-motion-check-in");
    await expect(counter.locator("[data-changed]")).toHaveCSS("animation-name", "hu-count-in");
    await status.press("Space");
    await expect(counter).toHaveText(String(before));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await status.locator(".hu-completion-indicator").click();
    await expect(preview).toHaveCount(1);
    await expect(check).toHaveCSS("animation-name", "none");
    await expect(status.locator(".hu-completion-indicator")).toHaveCSS("animation-name", "none");
    await expect(counter.locator("[data-changed]")).toHaveCSS("animation-name", "none");
    await rows.getByTestId("task-undo").click();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(counter).toHaveText(String(before));
    expect(await read()).toMatchObject({ status: "open", version: original.version });
    const open = rows.getByTestId("task-open");
    await open.press("Enter");
    const detail = page.getByTestId("task-detail");
    await expect(detail.getByTestId("detail-title")).toHaveValue(title);
    await fillDate(detail.getByTestId("task-due"), "2099-01-31");
    await expect(detail.getByTestId("task-order")).toHaveCount(0);
    await expect.poll(read).toMatchObject({ due: "2099-01-31", order: original.order });
    await expect(rows.locator('time[datetime="2099-01-31"]')).toBeVisible();
    await expect(detail.getByTestId("task-save-state")).toHaveText("已保存");
    await detail.getByTestId("detail-title").focus();
    await page.keyboard.press("Escape");
    await expect(detail).toBeHidden();
    await expect(open).toBeFocused();
    await page.getByTestId("task-nav-calendar").click();
    const calendar = activeView(page).getByTestId("task-calendar");
    const day = calendar.locator('[data-date="2099-01-31"]');
    await expect(day).toHaveAttribute("aria-pressed", "true");
    await day.press("ArrowRight");
    await expect(calendar.locator('[data-date="2099-02-01"]')).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(day).toBeFocused();
    await activeView(page).getByTestId("calendar-day").getByTestId("task-open").filter({ hasText: title }).click();
    await expect(detail).toHaveAttribute("data-detail-task-id", original.id);
  } finally {
    await close();
  }
});

test("U05 详细新建带前置和提醒，提醒结果不明只核对原提醒", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const before = await call<TaskDto>(page, "tasks.create", { title: "校验路线数据" });
    const title = "发布步道手册";
    const reminders: string[] = [];
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON();
      if (request?.capability !== "automations.plans.createUser") return route.continue();
      reminders.push(request.input.intentId);
      if (reminders.length > 1) return route.continue();
      return route.fulfill({ json: { ok: false, error: { code: "INTERNAL", message: "提醒回执丢失" } } });
    });
    await openTasks(page);
    await activeView(page).getByTestId("task-new").click();
    const editor = page.getByTestId("task-editor");
    await editor.getByRole("textbox", { name: "任务名称" }).fill(title);
    await editor.getByTestId("task-planning").click();
    const picker = editor.getByRole("combobox", { name: "前置任务" });
    await picker.fill(before.title);
    await picker.press("Enter");
    await fillDate(editor.getByTestId("task-create-reminder"), "2099-12-17T09:30");
    await editor.getByTestId("task-save").click();
    await expect(editor).toBeHidden();
    const detail = page.getByTestId("task-detail");
    await expect(detail.getByTestId("detail-title")).toHaveValue(title);
    await detail.getByTestId("task-reminders").click();
    const confirmation = page.getByRole("dialog", { name: "提醒计划" });
    const checkReminder = confirmation.getByRole("button", { name: "核对原提醒" });
    await checkReminder.click();
    await expect(confirmation).toContainText("提醒保存结果尚待核对");
    await checkReminder.click();
    await expect(confirmation.locator("[data-plan-id]")).toHaveCount(1);
    await expect(checkReminder).toHaveCount(0);
    await confirmation.getByRole("button", { name: "关闭提醒" }).click();
    await expect(confirmation).toBeHidden();
    expect(reminders).toHaveLength(2);
    expect(reminders[0]).toBeTruthy();
    expect(reminders[1]).toBe(reminders[0]);
    const matches = (await call<TaskDto[]>(page, "tasks.list", { category: "all" })).filter(
      (row) => row.title === title,
    );
    expect(matches).toHaveLength(1);
    expect(matches[0]!.prerequisiteIds).toEqual([before.id]);
    await detail.getByTestId("task-status").click();
    const early = page.getByRole("dialog", { name: "提前完成任务" });
    await expect(early).toBeVisible();
    await expect(detail.getByTestId("task-status")).toHaveAttribute("data-status", "open");
    await early.getByRole("button", { name: "取消" }).click();
    await expect(early).toBeHidden();
    expect((await call<TaskDto>(page, "tasks.read", { id: matches[0]!.id })).status).toBe("open");
  } finally {
    await close();
  }
});

test("分类轨道与关系图共用依赖", async () => {
  const { app, page, close } = await openApp();
  const renderer = join(root, "out", "renderer");
  try {
    const workers: string[] = [];
    const failedRequests: string[] = [];
    page.on("worker", (worker) => workers.push(worker.url()));
    page.on("requestfailed", (request) => failedRequests.push(request.url()));
    // The huhu-app handler serves built assets through net.fetch(file:). Observe that real
    // load boundary, including graph assets that this renderer did not report through Resource Timing.
    await app.evaluate(
      async ({ BrowserWindow, net }, directory) => {
        const fetch = net.fetch.bind(net);
        const requested = new Set<string>();
        const loaded = new Set<string>();
        (net as typeof net & GraphAssetProbe).readGraphAssets = () => ({
          requested: [...requested],
          loaded: [...loaded],
        });
        net.fetch = async (input, init) => {
          const url = typeof input === "string" ? input : input.url;
          const asset = url.startsWith(directory) ? `/${decodeURIComponent(url.slice(directory.length))}` : null;
          if (asset) requested.add(asset);
          const response = await fetch(input, init);
          if (asset && response.ok) loaded.add(asset);
          return response;
        };
        await BrowserWindow.getAllWindows()[0]!.webContents.session.clearCache();
      },
      pathToFileURL(renderer + sep).href,
    );
    await page.addInitScript(() => {
      const attempts: GraphWorkerAttempt[] = [];
      window.tasksGraphWorkers = attempts;
      const NativeWorker = window.Worker;
      window.Worker = class extends NativeWorker {
        constructor(...args: ConstructorParameters<typeof Worker>) {
          const attempt: GraphWorkerAttempt = {
            url: new URL(args[0], document.baseURI).href,
            failures: [],
            layouts: [],
          };
          attempts.push(attempt);
          super(...args);
          this.addEventListener("error", (event) => attempt.failures.push(event.message || "worker error"));
          this.addEventListener("messageerror", () => attempt.failures.push("worker messageerror"));
          this.addEventListener("message", ({ data: response }) => {
            // ELK sends { id, data } for both registration and layout. A layout returns the positioned input graph.
            const graph = response?.data as
              | { id?: string; width?: number; height?: number; children?: { id: string; x: number; y: number }[] }
              | undefined;
            if (
              graph?.id !== "root" ||
              !Number.isFinite(graph.width) ||
              !Number.isFinite(graph.height) ||
              !Array.isArray(graph.children)
            )
              return;
            if (
              graph.children.every(({ id, x, y }) => typeof id === "string" && Number.isFinite(x) && Number.isFinite(y))
            ) {
              attempt.layouts.push(graph.children.map(({ id }) => id).sort());
            }
          });
        }
      };
    });
    // The Electron window already exists. Reload to install the probe before any renderer code executes.
    await page.reload();
    const readWorkers = () =>
      page.evaluate(() => {
        if (!window.tasksGraphWorkers) throw new Error("任务图谱 Worker 探针未安装");
        return window.tasksGraphWorkers;
      });
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
    const site = (await call<TaskFolderWriteResult>(page, "tasks.folders.create", { parentId: null, name: "网站改版" }))
      .folder;
    const make = (title: string, order?: number) =>
      call<TaskDto>(page, "tasks.create", { title, folderId: site.id, ...(order === undefined ? {} : { order }) });
    const [draft, review, publish, extra] = [
      await make("写文案"),
      await make("评审文案"),
      await make("发布上线"),
      await make("补充素材"),
    ];
    const read = (id: string) => call<TaskDto>(page, "tasks.read", { id });
    const link = async (before: TaskDto, after: TaskDto) =>
      call(page, "tasks.dependencies.add", {
        beforeId: before.id,
        afterId: after.id,
        expectedGraphVersion: (await read(before.id)).graphVersion,
      });
    await link(draft, review);
    await link(review, publish);
    await link(draft, publish); // 被 写文案→评审文案→发布上线 隐含的冗余边

    await openTasks(page);
    await expect(activeView(page).getByTestId("task-page-title")).toHaveText("接下来");
    await expect(activeList(page).getByRole("button", { name: "打开任务 写文案", exact: true })).toBeVisible();
    expect(await readWorkers()).toEqual([]);
    expect(workers).toEqual([]);
    await page.getByTestId("task-folder-link").filter({ hasText: "网站改版" }).click();
    await expect(activeView(page).getByTestId("task-page-title")).toHaveText("网站改版");

    // 列表：沿拓扑次序，左侧是依赖轨道，传递冗余的线不画。
    const rail = page.getByTestId("task-rail-list");
    await expect(rail).toHaveAttribute("data-rail", "lines");
    await expect(rail.locator("svg.tasks-rail path")).toHaveCount(2);
    const railAligned = () =>
      rail.evaluate((list) => {
        const centers = [...list.querySelectorAll(".hu-completion-indicator")].map((circle) => {
          const box = circle.getBoundingClientRect();
          return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        });
        return [...list.querySelectorAll<SVGPathElement>("svg.tasks-rail path")].every((path) =>
          [0, path.getTotalLength()].every((distance) => {
            const point = path.getPointAtLength(distance).matrixTransform(path.getScreenCTM()!);
            return centers.some(({ x, y }) => Math.abs(point.x - x) < 1 && Math.abs(point.y - y) < 2);
          }),
        );
      });
    await expect.poll(railAligned).toBe(true);
    await expect(
      rail.getByTestId("task-row").evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset["taskId"])),
    ).resolves.toEqual(expect.arrayContaining([draft.id, review.id, publish.id]));
    const order = await rail
      .getByTestId("task-row")
      .evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset["taskId"]));
    expect(order.indexOf(draft.id)).toBeLessThan(order.indexOf(review.id));
    expect(order.indexOf(review.id)).toBeLessThan(order.indexOf(publish.id));

    // Locate the built assets by their contents so splitting or hashing chunks doesn't weaken the check.
    const files = readdirSync(renderer, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.(css|js)$/.test(file))
      .map((file) => ({
        path: `/${file.replaceAll("\\", "/")}`,
        source: readFileSync(join(renderer, file), "utf8"),
      }));
    const graphAssets = [
      files.filter(({ path, source }) => path.endsWith(".js") && source.includes("graph-unlink-dialog")),
      files.filter(({ path, source }) => path.endsWith(".js") && source.includes("react-flow__viewport")),
      files.filter(({ path, source }) => path.endsWith(".css") && source.includes(".tasks-graph-wrap")),
      files.filter(({ path, source }) => path.endsWith(".css") && source.includes(".react-flow__viewport")),
    ];
    for (const assets of graphAssets) expect(assets.length).toBeGreaterThan(0);
    const readAssets = () => app.evaluate(({ net }) => (net as typeof net & GraphAssetProbe).readGraphAssets());
    const beforeGraph = await readAssets();
    expect(beforeGraph.loaded).toContain("/desktop.html");
    for (const { path } of graphAssets.flat()) expect(beforeGraph.requested).not.toContain(path);
    expect(await readWorkers()).toEqual([]);
    expect(workers).toEqual([]);

    const segment = activeView(page).getByTestId("task-folder-view").getByRole("tab", { name: "关系图" });
    await segment.press("Space");
    const graph = activeView(page).locator('.tasks-folder-views > [data-layer="active"]').getByTestId("task-graph");
    await expect(graph).toBeVisible({ timeout: 15_000 });
    await expect(segment).toBeFocused();
    await expect
      .poll(async () => (await readAssets()).loaded)
      .toEqual(expect.arrayContaining(graphAssets.flat().map(({ path }) => path)));
    const ids = [draft.id, review.id, publish.id, extra.id].sort();
    await expect.poll(async () => (await readWorkers()).flatMap(({ layouts }) => layouts)).toContainEqual(ids);
    const attempts = await readWorkers();
    const layoutWorker = attempts.find(({ layouts }) =>
      layouts.some((nodes) => nodes.length === ids.length && nodes.every((id, index) => id === ids[index])),
    )!;
    await expect.poll(() => workers).toContain(layoutWorker.url);
    // Node's URL.origin is opaque for Electron's custom huhu-app scheme. Match its scheme and authority.
    const workerUrl = new URL(layoutWorker.url);
    const appUrl = new URL(page.url());
    expect([workerUrl.protocol, workerUrl.host]).toEqual([appUrl.protocol, appUrl.host]);
    await expect(graph).toHaveAttribute("data-direction", "across");
    await expect(graph.getByTestId("graph-node")).toHaveCount(4);
    expect(attempts.flatMap(({ failures }) => failures)).toEqual([]);
    expect(
      failedRequests.filter(
        (url) =>
          graphAssets.flat().some(({ path }) => path === new URL(url).pathname) ||
          attempts.some((attempt) => attempt.url === url),
      ),
    ).toEqual([]);
    await expect(graph.locator(".react-flow__edge")).toHaveCount(2); // 冗余边在图上隐去
    const node = (task: TaskDto) => graph.locator(`[data-testid="graph-node"][data-task-id="${task.id}"]`);
    const relations = graph.getByTestId("graph-relations");
    const relationSummary = relations.getByRole("button", { name: /查看连线/ });
    await expect(relationSummary).toContainText("2");
    const touchSession = await page.context().newCDPSession(page);
    try {
      await touchSession.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
      await checkDisclosure(relationSummary);
    } finally {
      await touchSession.send("Emulation.setTouchEmulationEnabled", { enabled: false });
      await touchSession.detach();
    }
    await expect(relationSummary).toHaveAttribute("aria-expanded", "false");
    await relationSummary.press("Space");
    await expect(relations.getByRole("listitem")).toHaveCount(2);
    await expect(relations.getByText("写文案 → 评审文案", { exact: true })).toBeVisible();
    await expect(relations.getByText("评审文案 → 发布上线", { exact: true })).toBeVisible();
    await relationSummary.press("Enter");

    await node(draft).press("Space");
    await expect(page.getByTestId("task-detail")).toHaveAttribute("data-detail-task-id", draft.id);
    await page.keyboard.press("Escape");
    await expect(node(draft)).toBeFocused();

    // 选节点 = 打开同一个右侧详情；详情里仍能看到全部显式前置。
    await node(publish).press("Enter");
    const detail = page.getByTestId("task-detail");
    const relation = (task: TaskDto) =>
      detail.getByTestId("task-dependencies").getByRole("button", { name: task.title, exact: true });
    await expect(detail).toBeVisible();
    await expect(node(publish)).toHaveAttribute("aria-current", "true");
    await expect(relation(draft)).toBeVisible();
    await expect(relation(review)).toBeVisible();

    // 连线模式：先前置、后续；成环给出路径且不写入；Esc 退出。
    await graph.getByTestId("graph-connect-toggle").click();
    await expect(graph.getByTestId("graph-connect-banner")).toContainText("请先点选前置事项");
    await expect(node(extra)).toBeInViewport({ ratio: 1 });
    await expect(node(publish)).toBeInViewport({ ratio: 1 });
    await node(extra).click();
    await node(publish).click();
    await expect.poll(async () => (await read(publish.id)).prerequisiteIds).toContain(extra.id);
    await node(publish).click();
    await node(draft).click();
    await expect(graph.getByTestId("graph-notice")).toContainText("环路");
    expect((await read(draft.id)).prerequisiteIds).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(graph.getByTestId("graph-connect-banner")).toHaveCount(0);
    await expect(detail).toBeVisible();
    await expect(relation(extra)).toBeVisible();

    // 键盘等价入口：选边、取消和确认都走键盘，再通过原生下拉选点并提交。
    const keys = graph.getByTestId("graph-keys");
    const remove = keys.getByRole("button", { name: "移除与 补充素材 的依赖" });
    await remove.press("Enter");
    const confirm = page.getByTestId("graph-unlink-dialog");
    await expect(confirm).toContainText("补充素材");
    await expect(confirm).toContainText("发布上线");
    await expect(confirm.getByTestId("graph-unlink-cancel")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    expect((await read(publish.id)).prerequisiteIds).toContain(extra.id);
    await expect(relation(extra)).toBeVisible();
    await remove.press("Enter");
    await confirm.getByTestId("graph-unlink-confirm").press("Enter");
    await expect.poll(async () => (await read(publish.id)).prerequisiteIds).not.toContain(extra.id);
    await expect(relation(extra)).toHaveCount(0);
    await expect(relation(draft)).toBeVisible();
    await expect(relation(review)).toBeVisible();
    await expect(confirm).toBeHidden();

    const picker = keys.getByTestId("graph-key-before-select");
    const optionIndex = await picker
      .locator("option")
      .evaluateAll(
        (options, id) => options.findIndex((option) => (option as HTMLOptionElement).value === id),
        extra.id,
      );
    expect(optionIndex).toBeGreaterThan(0);
    await picker.press("Space");
    await page.keyboard.press("Home");
    for (let i = 0; i < optionIndex; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(picker).toHaveValue(extra.id);
    await keys.getByTestId("graph-key-before-add").press("Enter");
    await expect.poll(async () => (await read(publish.id)).prerequisiteIds).toContain(extra.id);
    await expect(relation(extra)).toBeVisible();
    await detail.getByTestId("detail-close").press("Enter");
    await expect(node(publish)).toBeFocused();
    await expect(detail).toHaveCount(0);

    // 显隐已完成项；窄屏竖排。
    await call(page, "tasks.setStatus", {
      id: draft.id,
      status: "completed",
      expectedVersion: (await read(draft.id)).version,
    });
    await expect(graph.getByTestId("graph-node")).toHaveCount(4);
    await graph.getByTestId("graph-done-toggle").click();
    await expect(graph.getByTestId("graph-node")).toHaveCount(3);
    await graph.getByTestId("graph-done-toggle").click();
    await expect(graph.getByTestId("graph-node")).toHaveCount(4);
    // Exercise the renderer below Electron's native minimum width.
    const narrowWidth = 620;
    await page.setViewportSize({ width: narrowWidth, height: 800 });
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(narrowWidth);
    const workspace = page.getByTestId("task-workspace");
    await expect.poll(() => workspace.evaluate((element) => element.clientWidth)).toBeLessThan(680);
    await expect(workspace).toHaveAttribute("data-tier", "narrow");
    await expect(graph).toHaveAttribute("data-direction", "down");
    await expect
      .poll(async () => {
        const [before, after] = await Promise.all([node(review).boundingBox(), node(publish).boundingBox()]);
        return before !== null && after !== null && before.y + before.height <= after.y;
      })
      .toBe(true);
  } finally {
    await close();
  }
});

test("U04 任务状态写入失败恢复原行，Agent 可手动完成", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    await engineReady(page);
    const task = await call<TaskDto>(page, "tasks.create", { title: "磁盘失败时保持未完成" });
    const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
    const agent = await call<TaskDto>(page, "tasks.create", {
      title: "等待自动派遣",
      type: "agent",
      execution: { spaceId: space!.id, provider: "codex" },
    });
    const list = activeList(page);
    await openTasks(page);
    const completion = list.locator(`[data-task-id="${agent.id}"]`).getByTestId("task-status");
    await expect(completion).toHaveAccessibleName("完成 等待自动派遣");
    await expect(completion).toBeEnabled();

    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON();
      if (request?.capability !== "tasks.setStatus" || request.input?.id !== task.id) return route.continue();
      return route.fulfill({ json: { ok: false, error: { code: "INTERNAL", message: "模拟磁盘拒写" } } });
    });
    const row = list.locator(`[data-task-id="${task.id}"]`);
    await row.getByTestId("task-status").click();
    await expect(row.getByTestId("task-status")).toHaveAttribute("data-status", "completed");
    await expect(page.getByText("任务状态保存失败：模拟磁盘拒写", { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(row.getByTestId("task-status")).toHaveAttribute("data-status", "open");
    expect(await call<TaskDto>(page, "tasks.read", { id: task.id })).toMatchObject({
      status: "open",
      version: task.version,
    });
  } finally {
    await close();
  }
});

test("Agent 未选 CLI 时点击空白收起详情，切换工作台后可继续编辑", async () => {
  const { app, page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
    const task = await call<TaskDto>(page, "tasks.create", { title: "待配置的任务" });
    await openTasks(page);
    const open = () => activeList(page).locator(`[data-task-id="${task.id}"]`).getByTestId("task-open").click();
    await open();
    await page.getByTestId("task-mode").getByText("Agent 执行").click();
    const detail = page.getByTestId("task-detail");
    await expect(detail).toContainText("Agent 执行需要选择 CLI");
    const list = activeList(page);
    await list.click({ position: { x: 20, y: await list.evaluate((node) => node.clientHeight - 20) } });
    await expect(detail).toBeHidden();
    await open();
    await expect(detail.getByTestId("task-agent-fields")).toBeVisible();
    await page.getByRole("button", { name: "工作台", exact: true }).first().click();
    await expect(page.getByTestId("task-workspace")).toBeHidden();
    await openTasks(page);
    await expect(page.getByTestId("task-workspace")).toHaveAttribute("data-detail", "closed");
    await open();
    await expect(detail.getByTestId("task-agent-fields")).toBeVisible();
    await expect(detail).toContainText("Agent 执行需要选择 CLI");
    expect(await call<TaskDto>(page, "tasks.read", { id: task.id })).toMatchObject({
      type: "human",
      version: task.version,
    });
    // 未配置完整的草稿可留在当前工作台，不能静默随窗口退出。观察真实关窗回执后继续编辑。
    const decision = await app.evaluate(async ({ BrowserWindow, ipcMain }) => {
      const { once } = process.getBuiltinModule("node:events") as typeof import("node:events");
      const reply = once(ipcMain, "huhu:flushed", { signal: AbortSignal.timeout(3000) });
      BrowserWindow.getAllWindows()[0]!.close();
      return (await reply)[2];
    });
    expect(decision).toBe("stay");
    await expect(detail.getByTestId("task-agent-fields")).toBeVisible();
    await expect(detail).toContainText("Agent 执行需要选择 CLI");
    await detail.getByTestId("task-mode").getByText("个人待办").click();
    await expect(detail.getByTestId("task-save-state")).toHaveText("已保存");
    expect(await call<TaskDto>(page, "tasks.read", { id: task.id })).toMatchObject({
      type: "human",
      version: task.version,
    });
  } finally {
    await close();
  }
});

test("macOS 任务 CLI 可选 Volta Codex、Pi 和原生 AGY ACP", async () => {
  test.skip(process.platform !== "darwin");
  const root = mkdtempSync(join(tmpdir(), "huhu-volta-"));
  try {
    const bin = join(root, "bin");
    const metadata = join(root, "tools/user/bins");
    mkdirSync(bin);
    mkdirSync(metadata, { recursive: true });
    const script = (file: string, text: string) => writeFileSync(file, "#!/bin/sh\n" + text, { mode: 0o700 });
    script(join(bin, "volta-shim"), "exit 126");
    for (const [name, pkg] of [
      ["codex", "@openai/codex"],
      ["pi", "@earendil-works/pi-coding-agent"],
    ] as const) {
      const dir = join(root, "tools/image/packages", pkg, "bin");
      mkdirSync(dir, { recursive: true });
      symlinkSync("volta-shim", join(bin, name));
      writeFileSync(join(metadata, name + ".json"), JSON.stringify({ name, package: pkg }));
      script(
        join(dir, name),
        name === "codex"
          ? 'if [ "$1" = --version ]; then echo "codex-cli 0.178.0"; else echo "--listen stdio://"; fi'
          : 'echo "--mode rpc --session-dir --agent-dir --no-extensions --no-mcp --no-builtin-tools --tools --extension --no-context-files --no-skills --no-prompt-templates --no-themes"',
      );
    }
    script(join(bin, "agy"), 'echo "  acp  Agent Client Protocol" >&2; echo "  --sandbox" >&2');
    const { page, close } = await openApp(
      {
        HUHU_CODEX_DISPATCH_BIN: join(bin, "codex"),
        HUHU_PI_DISPATCH_BIN: join(bin, "pi"),
        HUHU_AGY_DISPATCH_BIN: join(bin, "agy"),
      },
      withPluginChoices({ homecli: true }),
    );
    try {
      await engineReady(page);
      const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
      await openTasks(page);
      await page.getByTestId("task-new").click();
      const editor = page.getByTestId("task-editor");
      await editor.getByTestId("task-type").selectOption("agent");
      await editor.getByRole("combobox", { name: "工作目录（Space）" }).selectOption(space!.id);
      const cli = editor.getByRole("combobox", { name: "任务 CLI", exact: true });
      for (const provider of ["codex", "pi", "agy"]) {
        await expect(cli.locator(`option[value="${provider}"]`)).toBeEnabled();
        await cli.selectOption(provider);
        await expect(cli).toHaveValue(provider);
      }
    } finally {
      await close();
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

for (const zoom of [1, 1.25]) {
  test(`U04 1280×800 ${zoom * 100}% 个人待办和 Agent 单栏键盘创建`, async () => {
    const { app, page, vault, close } = await openApp({}, withPluginChoices({ homecli: true }));
    try {
      await engineReady(page);
      const spaces = await call<{ id: string; root: string }[]>(page, "homecli.workspaces.local.list", {});
      const workspace =
        spaces.find((item) => item.root === vault) ??
        (await call<{ id: string }>(page, "homecli.workspaces.local.save", { name: "键盘创建工作区", root: vault }));
      await app.evaluate(({ BrowserWindow }, factor) => {
        const window = BrowserWindow.getAllWindows()[0]!;
        window.setContentSize(1280, 800);
        window.webContents.setZoomFactor(factor);
      }, zoom);
      await expect
        .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.getZoomFactor()))
        .toBe(zoom);
      await page.route("**/api/v1/call", async (route) => {
        const request = route.request().postDataJSON();
        if (request?.capability !== "tasks.dispatch.targets" || request.input?.spaceId !== workspace.id)
          return route.continue();
        return route.fulfill({
          json: { ok: true, data: [{ provider: "codex", mode: "new", available: true, reason: null }] },
        });
      });
      await openTasks(page);
      const trigger = page.getByTestId("task-new");
      const editor = page.getByTestId("task-editor");
      const name = editor.getByRole("textbox", { name: "任务名称" });
      const save = editor.getByTestId("task-save");
      const body = editor.locator(".hu-modal-body");
      const fits = () =>
        editor.locator(".hu-form-primary").evaluate((main) => {
          const form = main.getBoundingClientRect();
          // React Aria 的隐藏日期输入位于表单列内，但其固定定位不占字段行。
          const fields = [...main.children]
            .filter(
              (field) => field.getAttribute("aria-hidden") !== "true" || getComputedStyle(field).position !== "fixed",
            )
            .map((field) => field.getBoundingClientRect());
          const body = main.closest(".hu-modal-body")!;
          return {
            stacked: fields.every(
              (field, index) =>
                Math.abs(field.left - form.left) < 2 && (index === 0 || field.top >= fields[index - 1]!.bottom - 1),
            ),
            narrow: main.closest("dialog")!.getBoundingClientRect().width <= 426,
            fitsInline: body.scrollWidth <= body.clientWidth + 1,
          };
        });

      await expect(trigger).toBeEnabled();
      await trigger.press("Enter");
      await expect(name).toBeFocused();
      await expect(editor.getByTestId("task-agent-fields")).toHaveCount(0);
      await expect(editor.getByTestId("task-available-at")).toHaveCount(0);
      await expect(editor.locator(".hu-form-aside, .hu-form-advanced")).toHaveCount(0);
      await expect.poll(fits).toEqual({ stacked: true, narrow: true, fitsInline: true });
      await expect(save).toBeInViewport({ ratio: 1 });
      await name.press("Enter");
      await expect(name).toHaveAttribute("aria-invalid", "false");
      await save.press("Enter");
      await expect(name).toHaveAttribute("aria-invalid", "true");
      await expect(name).toHaveAccessibleDescription("请填写任务名称");
      await expect(name).toBeFocused();
      await name.fill("键盘个人待办");
      await name.press("Enter");
      await expect(name).toBeFocused();
      expect(await call<TaskDto[]>(page, "tasks.list", { category: "all" })).not.toContainEqual(
        expect.objectContaining({ title: "键盘个人待办" }),
      );
      await save.press("Enter");
      await expect(editor).toHaveCount(0);
      const pane = page.getByTestId("task-pane");
      await expect(pane.getByTestId("detail-title")).toHaveValue("键盘个人待办");
      if (zoom === 1.25) {
        await expect(pane).toHaveAttribute("data-layout", "stack");
        await pane.getByTestId("task-pane-back").press("Enter");
        await expect(pane).toHaveAttribute("data-detail", "closed");
      }

      await expect(trigger).toBeEnabled();
      await trigger.press("Enter");
      await expect(name).toBeFocused();
      await name.fill("键盘 Agent 任务");
      const taskType = editor.getByTestId("task-type");
      const chooseLastOption = async (select: typeof taskType) => {
        await select.press("Space");
        await page.keyboard.press("End");
        await page.keyboard.press("Enter");
      };
      await chooseLastOption(taskType);
      await expect(taskType).toHaveValue("agent");
      const space = editor.getByRole("combobox", { name: "工作目录（Space）" });
      const cli = editor.getByRole("combobox", { name: "任务 CLI", exact: true });
      const dispatchTime = editor.getByTestId("task-available-at");
      await expect(dispatchTime).toBeAttached();
      await expect(space.locator('option[value]:not([value=""])').first()).toBeAttached();
      await expect(space.locator(`option[value="${workspace.id}"]`)).toBeEnabled();
      await chooseLastOption(space);
      await expect(space).toHaveValue(workspace.id);
      await expect(space).toBeInViewport({ ratio: 1 });
      const target = editor.getByRole("combobox", { name: "会话目标", exact: true });
      await target.focus();
      await expect(target).toBeInViewport({ ratio: 1 });
      await expect(cli.locator('option[value="codex"]')).toBeAttached();
      await expect(cli.locator('option[value="codex"]')).toBeEnabled();
      await expect(cli).toBeEnabled();
      await chooseLastOption(cli);
      await expect(cli).toHaveValue("codex");
      await expect(cli).toBeInViewport({ ratio: 1 });
      const dispatchYear = dispatchTime.locator('[data-segment="year"]');
      await dispatchYear.focus();
      await dispatchTime.evaluate((field) => field.scrollIntoView({ block: "center", behavior: "instant" }));
      await expect(dispatchYear).toBeFocused();
      await expect(dispatchTime).toBeInViewport({ ratio: 1 });
      await expect.poll(() => body.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
      await expect.poll(fits).toEqual({ stacked: true, narrow: true, fitsInline: true });
      await expect(save).toBeInViewport({ ratio: 1 });
      await save.press("Enter");
      await expect(editor).toBeHidden();
      await expect
        .poll(() => call<TaskDto[]>(page, "tasks.list", { category: "all" }))
        .toEqual(
          expect.arrayContaining([
            expect.objectContaining({ title: "键盘个人待办", type: "human" }),
            expect.objectContaining({
              title: "键盘 Agent 任务",
              type: "agent",
              status: "open",
              execution: expect.objectContaining({ provider: "codex", spaceId: workspace.id }),
            }),
          ]),
        );
    } finally {
      await close();
    }
  });
}

test("U04 创建写入失败保留表单，重试只创建一次", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const sequence: [string, string | null][] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname === "/api/v1/operations" && url.searchParams.get("capability") === "tasks.create")
        sequence.push(["lookup", url.searchParams.get("intentKey")]);
    });
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON();
      if (request?.capability !== "tasks.create") return route.continue();
      sequence.push(["create", request.intentKey]);
      if (sequence.length > 1) return route.continue();
      return route.fulfill({ json: { ok: false, error: { code: "INTERNAL", message: "模拟保存失败" } } });
    });
    await openTasks(page);
    const trigger = page.getByTestId("task-new");
    await expect(trigger).toBeEnabled();
    await trigger.press("Enter");
    const editor = page.getByTestId("task-editor");
    const name = editor.getByLabel("任务名称", { exact: true });
    const save = editor.getByTestId("task-save");
    await expect(name).toBeFocused();
    await name.fill("保留未保存的名称");
    await save.press("Enter");
    await expect(editor.getByRole("alert")).toContainText("模拟保存失败");
    await expect(name).toHaveValue("保留未保存的名称");
    await expect(save).toHaveText("核对并重试创建");
    await expect(save).toBeEnabled();
    expect(sequence).toHaveLength(1);
    const key = sequence[0]![1];
    expect(key).toBeTruthy();
    await save.press("Enter");
    await expect(editor).toBeHidden();
    expect(sequence).toEqual([
      ["create", key],
      ["lookup", key],
      ["create", key],
    ]);
    expect(
      (await call<TaskDto[]>(page, "tasks.list", { category: "all" })).filter(
        (task) => task.title === "保留未保存的名称",
      ),
    ).toHaveLength(1);
  } finally {
    await close();
  }
});

test("P03 键盘完成与只读行", async () => {
  const { page, vault, close } = await openApp();
  try {
    await engineReady(page);
    const personal = await call<TaskDto>(page, "tasks.create", { title: "键盘完成个人任务" });
    const external = await call<TaskDto>(page, "tasks.create", { title: "只读来源任务" });
    let writes = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/v1/call") && request.postDataJSON()?.capability === "tasks.setStatus")
        writes += 1;
    });
    await call(page, "tasks.comments.add", { taskId: external.id, body: "只读任务原有评论" });
    const externalPath = join(vault, external.path);
    const file = readFileSync(externalPath, "utf8").replace("schema: 3", "schema: 999");
    writeFileSync(externalPath, file);
    await expect.poll(() => call<TaskDto>(page, "tasks.read", { id: external.id })).toMatchObject({ readOnly: true });
    await openTasks(page);
    await page.locator('[data-folder-id="@root"]').getByTestId("task-folder-link").click();
    const list = activeList(page);
    const row = list.locator(`[data-task-id="${personal.id}"]`);
    const readOnly = list.locator(`[data-task-id="${external.id}"]`);
    await expect(row).toBeVisible();
    await expect(readOnly).toBeVisible();

    // 行首圆圈的可访问名称含任务名。
    await expect(list.getByRole("checkbox")).toHaveCount(0);
    for (const item of [row, readOnly]) {
      await expect(item.locator(":scope > :first-child")).toHaveAttribute("data-testid", "task-status");
      await expect(item.getByTestId("task-status")).toHaveCount(1);
    }
    const status = row.getByTestId("task-status");
    await expect(status).toHaveAccessibleName("完成 键盘完成个人任务");
    const firstColumn = await row.evaluate((element) => {
      const trigger = element.querySelector('[data-testid="task-status"]')!.getBoundingClientRect();
      return trigger.left - element.getBoundingClientRect().left;
    });
    expect(firstColumn).toBeLessThanOrEqual(12);

    await status.press("Enter");
    await expect(status).toHaveAttribute("data-status", "completed");
    expect(writes).toBe(0);
    await expect
      .poll(async () => (await call<TaskDto>(page, "tasks.read", { id: personal.id })).status, { timeout: 10_000 })
      .toBe("completed");
    expect(writes).toBe(1);

    // 只读行：鼠标和键盘都不提交。
    const locked = readOnly.getByTestId("task-status");
    await expect(locked).toHaveAttribute("aria-disabled", "true");
    await locked.click({ force: true });
    await locked.press("Space");
    expect(writes).toBe(1);

    await readOnly.getByTestId("task-open").press("Enter");
    const detail = page.getByTestId("task-detail");
    await expect(detail.getByTestId("task-timeline")).toContainText("只读任务原有评论");
    await expect(detail.getByTestId("comment-composer")).toHaveCount(0);
    await expect(detail.getByRole("button", { name: "添加提醒" })).toHaveCount(0);
    await detail.getByTestId("task-status").press("Control+Enter");
    expect(readFileSync(externalPath, "utf8")).toBe(file);
    await page.keyboard.press("Escape");

    // 完成项已移出接下来。已完成页仍能通过原任务标题打开详情。
    await page.getByTestId("task-nav-next").press("Enter");
    await expect(row).toHaveCount(0);
    await page.getByTestId("task-nav-completed").press("Enter");
    await expect(activeView(page).getByTestId("task-page-title")).toHaveText("已完成");
    await row.getByTestId("task-open").press("Enter");
    await expect(page.getByTestId("task-detail")).toBeVisible();
  } finally {
    await close();
  }
});

test("只读 Vault 的根任务可浏览评论，快捷键、状态和排期均无写入", async () => {
  const { page, vault, close } = await openApp();
  try {
    await engineReady(page);
    const task = await call<TaskDto>(page, "tasks.create", { title: "T6 保留交接记录" });
    await call(page, "tasks.comments.add", { taskId: task.id, body: "交接评论保留在原任务" });
    const before = await call<TaskDto>(page, "tasks.read", { id: task.id });
    const contents = readFileSync(join(vault, before.path));
    expect(
      await page.evaluate((location) => window.huhuHost.vault.open(location, { kind: "open", readOnly: true }), vault),
    ).toMatchObject({ ok: true });
    await page.reload();
    await engineReady(page);
    expect(await call<TaskDto>(page, "tasks.read", { id: task.id })).toMatchObject({
      readOnly: true,
      folderId: null,
      version: before.version,
    });
    const writes: string[] = [];
    page.on("request", (request) => {
      if (!request.url().endsWith("/api/v1/call")) return;
      const name = request.postDataJSON()?.capability;
      if (
        typeof name === "string" &&
        /^(tasks\.(comments\.add|setStatus|update)|automations\.plans\.(createUser|update|delete|pause|resume|runNow))$/.test(
          name,
        )
      )
        writes.push(name);
    });
    await openTasks(page);
    const row = activeList(page).locator(`[data-task-id="${task.id}"]`);
    await row.getByTestId("task-open").press("Enter");
    const detail = page.getByTestId("task-detail");
    await expect(detail.getByTestId("task-timeline")).toContainText("交接评论保留在原任务");
    await expect(detail.getByTestId("comment-composer")).toHaveCount(0);
    await expect(detail.getByRole("button", { name: "添加提醒" })).toHaveCount(0);
    const status = detail.getByTestId("task-status");
    await expect(status).toHaveAttribute("aria-disabled", "true");
    await status.press("Space");
    await status.press("Control+Enter");
    await status.click({ force: true });
    await expect(status).toHaveAttribute("data-status", "open");
    expect(await call<TaskDto>(page, "tasks.read", { id: task.id })).toMatchObject({
      version: before.version,
      status: "open",
      comments: before.comments,
    });
    expect(readFileSync(join(vault, before.path))).toEqual(contents);
    expect(writes).toEqual([]);
  } finally {
    await close();
  }
});

test("分类色号自动分配，前八项取主题色且第九项使用扩展色", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    await openTasks(page);
    const form = page.getByRole("dialog", { name: "新建分类" });
    const folderLink = (slot: number) => page.getByTestId("task-folder-link").filter({ hasText: `测试分类 ${slot}` });
    for (let slot = 0; slot < 9; slot++) {
      await page.locator('[data-folder-id="@root"]').getByTestId("task-folder-link").click();
      await page.getByTestId("task-folder-new").click();
      await expect(form.locator("input, select")).toHaveCount(1);
      await form.getByLabel("分类名称").fill(`测试分类 ${slot}`);
      await form.getByRole("button", { name: "创建分类" }).click();
      await expect(form).toBeHidden();
      await expect(folderLink(slot)).toHaveAttribute("aria-current", "page");
    }
    const glyph = (slot: number) => folderLink(slot).locator(".tasks-folder-glyph");
    await expect(glyph(7)).toHaveAttribute("style", /--tasks-folder-ink-light: var\(--tag-8-text\)/);
    await expect(glyph(8)).toHaveAttribute("style", /--tasks-folder-ink-dark: hsl\(/);
    const tree = await call<TaskFolderTree>(page, "tasks.folders.list", {});
    expect(tree.folders.map(({ colorSlot }) => colorSlot)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    for (const slot of [0, 8]) {
      const folderId = tree.folders.find(({ colorSlot }) => colorSlot === slot)!.id;
      const task = await call<TaskDto>(page, "tasks.create", { title: `色样任务 ${slot}`, folderId });
      await folderLink(slot).click();
      const badge = activeList(page).locator(`[data-task-id="${task.id}"]`).getByTestId("task-path");
      await expect(glyph(slot)).toHaveAttribute("data-color-slot", String(slot));
      await expect(badge).toHaveAttribute("data-color-slot", String(slot));
      const html = page.locator("html");
      const beforeMode = await html.getAttribute("data-mode");
      const beforeColor = await badge.evaluate((control) => getComputedStyle(control).color);
      await page.getByTestId("theme-toggle").click();
      await expect(html).toHaveAttribute("data-mode", beforeMode === "dark" ? "light" : "dark");
      await expect.poll(() => badge.evaluate((control) => getComputedStyle(control).color)).not.toBe(beforeColor);
      await expect(badge).toHaveAttribute("data-color-slot", String(slot));
    }
    await page.reload();
    await engineReady(page);
    await openTasks(page);
    await folderLink(8).click();
    await expect(glyph(8)).toHaveAttribute("data-color-slot", "8");
    const extendedBadge = activeList(page)
      .getByTestId("task-row")
      .filter({ hasText: "色样任务 8" })
      .getByTestId("task-path");
    await expect(extendedBadge).toHaveAttribute("data-color-slot", "8");
  } finally {
    await close();
  }
});

test("共享归属徽标、窄屏标签和三种任务创建入口", async () => {
  const { app, page, close } = await openApp();
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
    await openTasks(page);
    const createFolder = async (name: string, parentId: string | null = null) =>
      (await call<TaskFolderWriteResult>(page, "tasks.folders.create", { name, parentId })).folder;
    const a = await createFolder("A");
    const b = await createFolder("B");
    const a1 = await createFolder("a1", a.id);
    const b1 = await createFolder("a1", b.id);
    const folderLine = (id: string) => page.getByTestId("task-nav").locator(`[data-folder-id="${id}"]`);
    const folderLink = (id: string) => folderLine(id).getByTestId("task-folder-link");
    const row = (task: TaskDto) => activeList(page).locator(`[data-testid="task-row"][data-task-id="${task.id}"]`);

    await page.getByTestId("task-nav-calendar").click();
    const today = await activeView(page).locator('[data-date][aria-current="date"]').getAttribute("data-date");
    const tags = ["待审", "需要核对原始材料和最新修订记录", "需要同团队确认所有边界情况", "跨部门审批后再次检查"];
    const t2 = await call<TaskDto>(page, "tasks.create", { title: "核对各类文案", folderId: a1.id, tags, due: today });
    const t5 = await call<TaskDto>(page, "tasks.create", { title: "其他分支文案", folderId: b1.id, due: today });
    const rootTask = await call<TaskDto>(page, "tasks.create", { title: "未分类文案" });
    const finished = await call<TaskDto>(page, "tasks.create", {
      title: "已审核文案",
      folderId: a1.id,
      tags: ["待审"],
    });
    await call(page, "tasks.setStatus", { id: finished.id, expectedVersion: finished.version, status: "completed" });
    await expect(row(t2).getByTestId("task-path")).toHaveText("A / a1");
    await expect(row(t5).getByTestId("task-path")).toHaveText("B / a1");

    await page.getByTestId("task-nav-next").click();
    await expect(row(rootTask).getByTestId("task-path")).toHaveText("未分类");
    await expect(row(t2).getByTestId("task-tag-badge").first()).toHaveText("#待审");
    await page.getByTestId("task-search").fill("核对各类文案");
    await expect(row(t2).getByTestId("task-path")).toHaveText("a1");
    await page.getByTestId("task-nav-completed").click();
    await expect(row(finished).getByTestId("task-path")).toHaveText("a1");
    await expect(row(finished).getByTestId("task-tag-badge")).toHaveText("#待审");
    await folderLink("@root").click();
    const aFold = folderLine(a.id).getByRole("button", { name: "折叠 A", exact: true });
    await aFold.press("Enter");
    await expect(folderLink(a1.id)).toHaveCount(0);
    await row(t2).getByTestId("task-path").press("Enter");
    await expect(folderLink(a1.id)).toBeFocused();
    await expect(folderLink(a1.id)).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("task-detail")).toHaveCount(0);

    const quick = activeView(page).getByTestId("task-quick-title");
    const plus = activeView(page).getByTestId("task-new");
    const editor = page.getByTestId("task-editor");
    const formTitle = editor.getByRole("textbox", { name: "任务名称" });
    const list = () => call<TaskDto[]>(page, "tasks.list", { category: "all" });
    const countCreated = async (title: string) =>
      (await list()).filter((task) => task.title === title && task.folderId === a1.id).length;
    await expect(plus).toHaveAccessibleName("新建任务");
    await expect(plus).toHaveAttribute("title", "新建任务");
    await quick.fill("  详细新建  ");
    await plus.evaluate((control) => {
      const button = control as HTMLButtonElement;
      button.click();
      button.click();
    });
    await expect(editor).toHaveCount(1);
    await expect(formTitle).toHaveValue("  详细新建  ");
    await expect(editor.getByTestId("task-folder")).toHaveValue(a1.id);
    await editor.getByRole("button", { name: "取消" }).click();
    await expect(editor).toBeHidden();
    await expect(quick).toHaveValue("  详细新建  ");
    expect(await countCreated("详细新建")).toBe(0);
    await plus.click();
    await editor.getByTestId("task-save").click();
    await expect.poll(() => countCreated("详细新建")).toBe(1);
    await expect(editor).toBeHidden();
    await page.getByTestId("detail-close").click();

    await quick.fill("输入法提交");
    await quick.dispatchEvent("compositionstart");
    await quick.press("Enter");
    expect(await countCreated("输入法提交")).toBe(0);
    await quick.dispatchEvent("compositionend");
    await quick.press("Enter");
    await expect.poll(() => countCreated("输入法提交")).toBe(1);
    await expect(quick).toHaveValue("");
    await quick.fill("点击提交");
    await activeView(page).getByTestId("task-quick-send").click();
    await expect.poll(() => countCreated("点击提交")).toBe(1);

    await page.setViewportSize({ width: 390, height: 840 });
    await expect(page.getByTestId("task-workspace")).toHaveAttribute("data-tier", "narrow");
    await expect(row(t2).getByTestId("task-tag-badge")).toHaveCount(tags.length);
    await expect(row(t2).getByTestId("task-open")).toBeVisible();
    await expect(row(t2).getByTestId("task-status")).toBeVisible();
    const fits = await row(t2).evaluate((item) => {
      const bounds = item.getBoundingClientRect();
      return [...item.querySelectorAll('[data-testid="task-tag-badge"], [data-testid="task-path"]')].every((chip) => {
        const box = chip.getBoundingClientRect();
        return box.left >= bounds.left && box.right <= bounds.right && box.bottom <= bounds.bottom;
      });
    });
    expect(fits).toBe(true);
  } finally {
    await close();
  }
});

test("父分类聚合与批选", async () => {
  const { app, page, close } = await openApp();
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
    const create = async (name: string, parentId: string | null = null) =>
      (await call<TaskFolderWriteResult>(page, "tasks.folders.create", { name, parentId })).folder;
    const a = await create("A");
    const a1 = await create("a1", a.id);
    const deep = await create("deep", a1.id);
    const a2 = await create("a2", a.id);
    const a3 = await create("a3", a.id);
    const b = await create("B");
    const b1 = await create("a1", b.id);
    const c = await create("C");
    const make = (title: string, folderId: string | null) => call<TaskDto>(page, "tasks.create", { title, folderId });
    const [t1, t2, t3, t4, t5, t6] = [
      await make("T1", a.id),
      await make("T2", a1.id),
      await make("T3", deep.id),
      await make("T4", a2.id),
      await make("T5", b1.id),
      await make("T6", null),
    ];
    const read = ({ id }: TaskDto) => call<TaskDto>(page, "tasks.read", { id });
    for (const before of [t3, t5]) {
      await call(page, "tasks.dependencies.add", {
        beforeId: before.id,
        afterId: t4.id,
        expectedGraphVersion: (await read(before)).graphVersion,
      });
    }
    await call(page, "tasks.setStatus", { id: t3.id, status: "completed", expectedVersion: (await read(t3)).version });

    await openTasks(page);
    const folderLine = (id: string) => page.getByTestId("task-nav").locator(`[data-folder-id="${id}"]`);
    const folderLink = (id: string) => folderLine(id).getByTestId("task-folder-link");
    const list = activeList(page);
    const rows = list.locator('[data-testid="task-row"]:visible');
    const expectRows = async (tasks: TaskDto[]) => {
      await expect(rows).toHaveCount(tasks.length);
      await expect
        .poll(() =>
          rows.evaluateAll((elements) => elements.map((element) => element.getAttribute("data-task-id")).sort()),
        )
        .toEqual(tasks.map(({ id }) => id).sort());
    };
    const group = (id: string) => list.locator(`[data-group="ended-${id}"]`).getByRole("button", { name: /已完成/ });
    const count = (id: string) => folderLink(id).locator(".tasks-count");
    const viewSwitch = activeView(page).getByTestId("task-folder-view");
    const view = (name: string) => viewSwitch.getByRole("tab", { name, exact: true });

    await folderLink(a.id).press("Enter");
    await expect(folderLink(a.id)).toHaveAttribute("aria-current", "page");
    await expect(count(a.id)).toHaveText("3");
    await expectRows([t1, t2, t4]);
    const fold = folderLine(a.id).getByRole("button", { name: "折叠 A", exact: true });
    await fold.press("Enter");
    const unfold = folderLine(a.id).getByRole("button", { name: "展开 A", exact: true });
    await expect(unfold).toBeFocused();
    await expect(unfold).toHaveAttribute("aria-expanded", "false");
    await expect(folderLink(a1.id)).toHaveCount(0);
    await expectRows([t1, t2, t4]);
    await unfold.press("Enter");
    await group(a.id).click();
    await expectRows([t1, t2, t3, t4]);
    await folderLink(a1.id).click();
    await expectRows([t2]);
    await folderLink(b1.id).click();
    await expectRows([t5]);
    await folderLink(deep.id).click();
    await group(deep.id).click();
    await expectRows([t3]);
    for (const empty of [a3, c]) {
      await folderLink(empty.id).click();
      await expect(list.getByTestId("task-empty")).toBeVisible();
    }
    await folderLink("@root").click();
    await expect(count("@root")).toHaveText("5");
    await expectRows([t1, t2, t4, t5, t6]);

    await folderLink(a.id).click();
    await view("关系图").click();
    const graph = list.getByTestId("task-graph");
    const graphNode = (task: TaskDto) => graph.locator(`[data-testid="graph-node"][data-task-id="${task.id}"]`);
    await expect(graph.getByTestId("graph-node")).toHaveCount(5);
    for (const task of [t1, t2, t3, t4]) await expect(graphNode(task)).toHaveAttribute("data-scope", "inside");
    await expect(graphNode(t5)).toHaveAttribute("data-scope", "outside");
    await expect(graphNode(t5).locator("..")).toContainText("外部依赖");
    const relations = graph.getByTestId("graph-relations");
    await expect(relations).toContainText("T3 → T4");
    await expect(relations).toContainText("T5 → T4");
    const done = graph.getByTestId("graph-done-toggle");
    await done.click();
    await expect(graphNode(t3)).toHaveCount(0);
    await expect(relations).not.toContainText("T3 → T4");
    await done.click();
    await expect(graphNode(t3)).toHaveCount(1);

    await activeView(page).getByRole("button", { name: "批量选择", exact: true }).click();
    await expect(graph.getByRole("checkbox", { name: "选择 T5", exact: true })).toHaveCount(0);
    await graph.getByRole("checkbox", { name: "选择 T2", exact: true }).check();
    await view("列表").click();
    await expect(list.getByRole("checkbox", { name: "选择 T2", exact: true })).toBeChecked();
    await expect(activeView(page).getByTestId("task-page-title")).toHaveText("已选 1 项");
    const beforeT4 = await read(t4);
    const beforeT5 = await read(t5);
    await list.getByRole("button", { name: "移动", exact: true }).click();
    const move = page.getByTestId("task-move-dialog");
    await move.locator("select").selectOption(c.id);
    await move.getByRole("button", { name: "确认", exact: true }).click();
    await expect.poll(async () => (await read(t2)).folderId).toBe(c.id);
    await expect(count(a.id)).toHaveText("2");
    expect(await read(t4)).toMatchObject({
      version: beforeT4.version,
      folderId: a2.id,
      prerequisiteIds: expect.arrayContaining([t3.id, t5.id]),
    });
    expect(await read(t5)).toMatchObject({ version: beforeT5.version, folderId: b1.id });

    await folderLink(a1.id).click({ button: "right" });
    const menu = page.getByTestId("task-folder-menu");
    await expect(menu.getByRole("menuitem", { name: /手工排序|置顶|上移|下移/ })).toHaveCount(0);
    await menu.getByRole("menuitem", { name: "移到另一父分类" }).click();
    const editor = page.getByRole("dialog", { name: "移动分类" });
    const parent = editor.getByLabel("父级分类");
    const save = editor.getByRole("button", { name: "保存分类" });
    await expect(save).toBeDisabled();
    await expect(editor.getByLabel("排序位置")).toHaveCount(0);
    await expect(parent.locator(`option[value="${a1.id}"], option[value="${deep.id}"]`)).toHaveCount(0);
    const tree = () => call<TaskFolderTree>(page, "tasks.folders.list", {});
    const beforeRejectedMove = await tree();
    await parent.selectOption(b.id);
    await save.click();
    await expect(editor.getByText("目标分类已有同名子分类。")).toBeVisible();
    expect(await tree()).toEqual(beforeRejectedMove);
    await parent.selectOption(c.id);
    await save.click();
    await expect(editor).toBeHidden();
    await expect
      .poll(async () => (await tree()).folders.find(({ id }) => id === a1.id))
      .toMatchObject({ parentId: c.id, colorSlot: a1.colorSlot });
    await expect.poll(async () => (await read(t3)).folderPath).toEqual(["C", "a1", "deep"]);
    await folderLink(c.id).click();
    await expect(count(c.id)).toHaveText("1");
    await group(c.id).click();
    await expectRows([t2, t3]);
  } finally {
    await close();
  }
});

test("多级分类与任务移动", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const createFolder = async (parentId: string | null, name: string) =>
      (await call<TaskFolderWriteResult>(page, "tasks.folders.create", { parentId, name })).folder;
    const work = await createFolder(null, "工作");
    await createFolder(null, "资料库");
    const site = await createFolder(work.id, "网站");
    const draft = await createFolder(site.id, "草稿");
    const task = await call<TaskDto>(page, "tasks.create", {
      title: "核对网站预览",
      folderId: site.id,
      tags: ["本周"],
    });
    const read = () => call<TaskDto>(page, "tasks.read", { id: task.id });
    await openTasks(page);
    const nav = page.getByTestId("task-nav");
    const folderLink = (name: string) => nav.getByTestId("task-folder-link").filter({ hasText: name });
    const list = activeList(page);
    const row = list.getByTestId("task-row").filter({ hasText: task.title });

    // 接下来里的分类路径可点进文件夹；筛选按分类（含子树）。
    await expect(row.getByRole("button", { name: "定位分类 工作 / 网站", exact: true })).toBeVisible();
    await page.getByTestId("task-filter-open").click();
    const filterDialog = page.getByRole("dialog", { name: "筛选任务" });
    await filterDialog.getByRole("checkbox", { name: "工作" }).check();
    await filterDialog.getByTestId("task-filter-apply").click();
    await expect(row).toHaveCount(1);
    await page.getByTestId("task-filter-open").click();
    await page.getByRole("dialog", { name: "筛选任务" }).getByRole("button", { name: "清除筛选" }).click();

    await row.getByRole("button", { name: "打开任务 核对网站预览" }).click();
    await page.getByTestId("task-folder").selectOption({ label: "工作 / 网站 / 草稿" });
    await expect.poll(read).toMatchObject({
      id: task.id,
      path: task.path,
      folderId: draft.id,
      inputRevision: task.inputRevision,
      inputHash: task.inputHash,
    });
    await expect(row.getByRole("button", { name: "定位分类 工作 / 网站 / 草稿", exact: true })).toBeVisible();
    const detail = page.getByTestId("task-detail");
    await expect(detail.getByTestId("task-folder")).toHaveValue(draft.id);
    await detail.getByRole("button", { name: "关闭任务详情" }).click();

    // 文件夹菜单：改名与外观（调用 tasks.folders.update）。
    const workActions = folderLink("工作").locator("..").locator(".tasks-folder-actions");
    await expect(workActions).toHaveCSS("opacity", "0");
    await folderLink("工作").hover();
    await expect(workActions).toHaveCSS("opacity", "1");
    await workActions.getByRole("button", { name: "文件夹操作 工作", exact: true }).click();
    await page
      .getByRole("menu", { name: "文件夹操作 · 工作", exact: true })
      .getByRole("menuitem", { name: "改名与外观", exact: true })
      .click();
    const edit = page.getByRole("dialog", { name: "编辑分类" });
    await edit.getByLabel("分类名称").fill("团队");
    await expect(edit.getByLabel("颜色", { exact: true })).toHaveCount(0);
    await edit.getByLabel("图标").selectOption("briefcase");
    await edit.getByRole("button", { name: "保存分类" }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(folderLink("团队")).toBeVisible();
    await expect(row.getByRole("button", { name: "定位分类 团队 / 网站 / 草稿", exact: true })).toBeVisible();

    // 用 Tab 显示行操作，再从键盘将「网站」移到「资料库」。
    const siteLink = folderLink("网站");
    const siteActions = siteLink.locator("..").locator(".tasks-folder-actions");
    const siteMenu = siteActions.getByRole("button", { name: "文件夹操作 团队 / 网站", exact: true });
    await page.mouse.move(0, 0);
    await expect(siteActions).toHaveCSS("opacity", "0");
    await siteLink.press("Tab");
    await expect(siteMenu).toBeFocused();
    await expect(siteActions).toHaveCSS("opacity", "1");
    await page.keyboard.press("Enter");
    await page
      .getByRole("menu", { name: "文件夹操作 · 团队 / 网站", exact: true })
      .getByRole("menuitem", { name: "移到另一父分类", exact: true })
      .click();
    const move = page.getByRole("dialog", { name: "移动分类" });
    await move.getByLabel("父级分类").selectOption({ label: "资料库" });
    await move.getByRole("button", { name: "保存分类" }).click();
    await expect(row.getByRole("button", { name: "定位分类 资料库 / 网站 / 草稿", exact: true })).toBeVisible();
    const tree = await call<TaskFolderTree>(page, "tasks.folders.list", {});
    expect(tree.folders.find(({ id }) => id === work.id)).toMatchObject({
      name: "团队",
      colorSlot: work.colorSlot,
      icon: "briefcase",
      openCount: 0,
    });
    expect(tree.folders.find(({ id }) => id === draft.id)).toMatchObject({ directOpenCount: 1, openCount: 1 });
    expect(await read()).toMatchObject({ id: task.id, path: task.path, folderPath: ["资料库", "网站", "草稿"] });

    // 触屏环境无需悬停，轻触行操作即可打开菜单。
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
      await expect.poll(() => page.evaluate(() => matchMedia("(hover: none)").matches)).toBe(true);
      const teamActions = folderLink("团队").locator("..").locator(".tasks-folder-actions");
      const teamMenu = teamActions.getByRole("button", { name: "文件夹操作 团队", exact: true });
      await expect(teamActions).toHaveCSS("opacity", "1");
      await teamMenu.scrollIntoViewIfNeeded();
      const { x, y, width, height } = (await teamMenu.boundingBox())!;
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: x + width / 2, y: y + height / 2 }],
      });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect(page.getByRole("menu", { name: "文件夹操作 · 团队", exact: true })).toBeVisible();
    } finally {
      await cdp.detach();
    }
  } finally {
    await close();
  }
});

test("T2 详情正文失焦自动保存，改期进入中心后保持已保存版本", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    await call(page, "settings.update", { patch: { dateTime: { zone: "UTC" } } });
    await page.reload();
    await engineReady(page);
    const task = await call<TaskDto>(page, "tasks.create", { title: "T2 核对交付", body: "原正文" });
    const { plan } = await call<{ plan: { planId: string; revision: string; title: string } }>(
      page,
      "automations.plans.createUser",
      {
        actionId: "tasks.todo.remind",
        target: { kind: "task", id: task.id },
        trigger: { kind: "once", at: "2099-12-16T09:30:00.000Z" },
        params: {},
        intent: "enabled",
        intentId: randomUUID(),
      },
    );
    await openTasks(page);
    await page.getByRole("button", { name: "打开任务 T2 核对交付" }).click();
    const detail = page.getByTestId("task-detail");
    const body = detail.getByTestId("task-body").locator(".ProseMirror");
    const updated = "改期前更新的 T2 正文";
    await body.fill(updated);
    await body.blur();
    const readBody = () => call<TaskDto>(page, "tasks.read", { id: task.id });
    await expect.poll(readBody).toMatchObject({ body: updated });
    const saved = await readBody();
    expect(saved.version).not.toBe(task.version);
    await detail.getByTestId("task-reminders").click();
    const reminder = page.getByTestId("detail-reminders");
    await reminder.getByRole("button", { name: "编辑提醒" }).click();
    await fillDate(reminder, "2099-12-17T09:30");
    await reminder.getByRole("button", { name: "应用更改" }).click();
    const read = () =>
      call<{ revision: string; nextAt: string | null }>(page, "automations.plans.read", { planId: plan.planId });
    await expect.poll(read).toMatchObject({ nextAt: "2099-12-17T09:30:00.000Z" });
    const changed = await read();
    expect(changed.revision).not.toBe(plan.revision);
    await expect(body).toHaveText(updated);
    await reminder.getByRole("button", { name: "在自动化中查看" }).click();
    await expect(page.getByTestId("rule-detail").getByRole("heading", { name: plan.title, exact: true })).toBeVisible();
    await expect(page.getByTestId("plan-directory").locator(`[data-plan-id="${plan.planId}"] time`)).toHaveAttribute(
      "datetime",
      changed.nextAt!,
    );
    expect(await read()).toMatchObject({ revision: changed.revision, nextAt: changed.nextAt });
    expect(await readBody()).toMatchObject({ version: saved.version, body: updated });
  } finally {
    await close();
  }
});

test("B12 贴边提醒无横滚且可保存：原生窄屏空态、读盘失败、长列表、嵌套日期回焦", async ({
  browserName: _browserName,
}, testInfo) => {
  test.setTimeout(180_000);
  const { app, page, close } = await openApp();
  try {
    await engineReady(page);
    await call(page, "settings.update", {
      patch: { dateTime: { zone: "Asia/Taipei" }, appearance: { motion: "reduced" } },
    });
    const task = await call<TaskDto>(page, "tasks.create", { title: "B12 独立长列表夹具" });
    let failRead = true;
    let failedReads = 0;
    const writes: string[] = [];
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON();
      if (request?.capability === "automations.plans.list" && request.input?.reminderTaskId === task.id && failRead) {
        failedReads++;
        return route.fulfill({
          json: {
            ok: false,
            error: { code: "INTERNAL", message: "提醒列表测试读取故障" },
          },
        });
      }
      if (
        [
          "automations.plans.createUser",
          "automations.plans.update",
          "automations.plans.pause",
          "automations.plans.resume",
          "automations.plans.delete",
        ].includes(request?.capability)
      ) {
        writes.push(request.capability);
      }
      return route.continue();
    });
    const nativeWindow = await app.browserWindow(page);
    const nativeViewport = (width: number) =>
      expect
        .poll(async () => ({
          native: await nativeWindow.evaluate((win) => win.getContentSize()),
          renderer: await page.evaluate(() => ({
            width: innerWidth,
            height: innerHeight,
            narrow: matchMedia("(max-width: 820px)").matches,
          })),
        }))
        .toEqual({ native: [width, 568], renderer: { width, height: 568, narrow: true } });
    await test.step("B12-native-01-window-390", async () => {
      await nativeWindow.evaluate((win) => {
        win.setMinimumSize(320, 568);
        win.setContentSize(390, 568);
      });
      await nativeViewport(390);
    });
    // The Electron resize command returns before matchMedia's subscription
    // necessarily commits AppShell's actual navigation mode. A one-shot
    // rail.isVisible() can choose a disappearing wide rail (#487).
    // Prove the intended narrow UI is ready, then use its normal controls.
    const navButton = page.getByTestId("workbench-nav-button");
    const drawer = page.getByTestId("workbench-drawer");
    const overlayNav = drawer.getByRole("navigation", { name: "工作台导航", exact: true });
    const taskNav = overlayNav.getByRole("button", { name: "任务", exact: true });
    await test.step("B12-native-02-narrow-trigger", async () => {
      await expect(page.getByRole("navigation", { name: "功能图标栏", exact: true })).toHaveCount(0);
      await expect(navButton).toHaveAttribute("aria-haspopup", "dialog");
      await expect(navButton).toHaveAttribute("aria-expanded", "false");
      await expect(navButton).toBeVisible();
      await expect(navButton).toBeEnabled();
      await expect(navButton).toBeInViewport({ ratio: 1 });
      await navButton.click();
    });
    await test.step("B12-native-03-narrow-drawer", async () => {
      await expect(navButton).toHaveAttribute("aria-expanded", "true");
      await expect(drawer).toBeVisible();
      await expect(page.locator('dialog:modal[data-testid="workbench-drawer"]')).toHaveCount(1);
      await expect(overlayNav).toBeVisible();
      await expect(taskNav).toHaveCount(1);
      await expect(taskNav).toHaveAttribute("data-module-id", "tasks");
      await expect(taskNav).toBeVisible();
      await expect(taskNav).toBeEnabled();
      await taskNav.click();
    });
    await test.step("B12-native-04-task-ready", async () => {
      await expect(page.locator('dialog[open][data-testid="workbench-drawer"]')).toHaveCount(0);
      await expect(navButton).toHaveAttribute("aria-expanded", "false");
      await expect(page.getByTestId("tasks-module")).toBeVisible();
      await page.getByRole("button", { name: "打开任务 " + task.title, exact: true }).click();
    });
    const detail = page.getByTestId("task-detail");
    await expect(detail).toBeVisible();
    await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    const trigger = detail.getByTestId("task-reminders");
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const surface = page.getByRole("dialog", { name: "提醒计划", exact: true });
    const panel = page.getByTestId("detail-reminders");
    const scroll = panel.locator(".tasks-reminder-body");
    // Prove actual geometry before asserting a class or data attribute: the old surface
    // is 18rem wide while its fixed-width child is 360px, including the empty state.
    const noHorizontal = () =>
      expect
        .poll(() =>
          surface.evaluate((surface) => {
            const panel = surface.querySelector<HTMLElement>('[data-testid="detail-reminders"]')!;
            const rect = surface.getBoundingClientRect();
            const child = panel.getBoundingClientRect();
            const viewport = window.visualViewport;
            const right = viewport ? viewport.offsetLeft + viewport.width : innerWidth;
            const top = viewport?.offsetTop ?? 0;
            const bottom = viewport ? top + viewport.height : innerHeight;
            const left = viewport?.offsetLeft ?? 0;
            return {
              surfaceFits:
                rect.left >= left - 1 && rect.right <= right + 1 && rect.top >= top - 1 && rect.bottom <= bottom + 1,
              panelFits:
                child.left >= rect.left - 1 &&
                child.right <= rect.right + 1 &&
                surface.scrollWidth <= surface.clientWidth + 1,
              innerFits: panel.scrollWidth <= panel.clientWidth + 1,
            };
          }),
        )
        .toEqual({ surfaceFits: true, panelFits: true, innerFits: true });
    await expect(surface).toBeVisible();
    await noHorizontal();
    await expect(panel.getByRole("alert")).toContainText("提醒列表测试读取故障");
    expect(failedReads).toBeGreaterThan(0);
    failRead = false;
    await panel.getByRole("button", { name: "重新读取", exact: true }).click();
    await expect(panel).toContainText("还没有提醒计划");
    await noHorizontal();
    await expect(panel.getByRole("button", { name: "添加提醒", exact: true })).toBeInViewport({ ratio: 1 });
    await testInfo.attach("B12-empty-right-narrow", {
      body: await surface.screenshot({ animations: "disabled", scale: "css" }),
      contentType: "image/png",
    });
    expect(writes).toHaveLength(0);

    await panel.getByRole("button", { name: "添加提醒", exact: true }).click();
    const field = panel.locator(".tasks-reminder-form > .hu-date-control");
    await fillDate(field, "2099-04-25T19:03");
    await noHorizontal();
    const dateButton = calendarTrigger(field);
    await dateButton.click();
    const date = page.getByRole("dialog", { name: "选择提醒时间", exact: true });
    await expect(date).toBeVisible();
    await expect(surface).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(date).toBeHidden();
    await expect(surface).toBeVisible();
    await expect(dateButton).toBeFocused();
    const save = panel.getByRole("button", { name: "保存提醒", exact: true });
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport({ ratio: 1 });
    await testInfo.attach("B12-form-narrow", {
      body: await surface.screenshot({ animations: "disabled", scale: "css" }),
      contentType: "image/png",
    });
    await save.click();
    await expect(panel.locator("[data-plan-id]")).toHaveCount(1);
    const list = async () =>
      (
        await call<{ plans: PlanRef[] }>(page, "automations.plans.list", {
          limit: 100,
          reminderTaskId: task.id,
        })
      ).plans;
    const first = (await list())[0]!;
    const read = (planId: string) => call<OwnedAutomationPlan["detail"]>(page, "automations.plans.read", { planId });
    expect(await read(first.planId)).toMatchObject({
      policy: {
        fieldValues: {
          "trigger.at": { safeValue: "2099-04-25T11:03:00.000Z" },
        },
      },
    });
    expect(writes).toEqual(["automations.plans.createUser"]);
    await page.keyboard.press("Escape");
    await expect(surface).toBeHidden();
    await expect(trigger).toBeFocused();

    // Seed only the test Vault through its original business API; there is no DOM data injection.
    for (let day = 1; day <= 20; day++) {
      await call(page, "automations.plans.createUser", {
        actionId: "tasks.todo.remind",
        target: { kind: "task", id: task.id },
        trigger: { kind: "once", at: `2099-04-${String(day).padStart(2, "0")}T01:30:00.000Z` },
        params: {},
        intent: "enabled",
        intentId: randomUUID(),
      });
    }
    expect(await list()).toHaveLength(21);
    writes.length = 0;
    await trigger.click();
    const rows = panel.locator("[data-plan-id]");
    await expect(rows).toHaveCount(21);
    await noHorizontal();
    await expect(scroll).toBeVisible();
    expect(await scroll.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
    // The fixed reminder header must stay in view while the sole body scrolls.
    const header = panel.locator("header");
    const headerBefore = await header.boundingBox();
    await scroll.hover();
    await page.mouse.wheel(0, 10000);
    await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    const last = rows.last();
    const id = (await last.getAttribute("data-plan-id"))!;
    const del = last.getByRole("button", { name: "删除提醒", exact: true });
    await del.scrollIntoViewIfNeeded();
    await expect(del).toBeInViewport({ ratio: 1 });
    await expect(header).toBeInViewport({ ratio: 1 });
    const headerAfter = await header.boundingBox();
    expect(Math.abs(headerAfter!.y - headerBefore!.y)).toBeLessThanOrEqual(1);
    await noHorizontal();
    await testInfo.attach("B12-long-list-bottom", {
      body: await surface.screenshot({ animations: "disabled", scale: "css" }),
      contentType: "image/png",
    });

    // Return from confirmation to exactly the original button and scroll, with no mutation.
    const offset = await scroll.evaluate((el) => el.scrollTop);
    await del.click();
    await panel.getByRole("button", { name: "取消", exact: true }).click();
    await expect(del).toBeFocused();
    await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBe(offset);
    expect(writes).toHaveLength(0);
    const planSwitch = last.getByRole("switch", { name: /^启用提醒/ });
    await planSwitch.click();
    await expect.poll(async () => (await read(id)).intent).toBe("paused");
    await expect(planSwitch).toBeFocused();
    await planSwitch.click();
    await expect.poll(async () => (await read(id)).intent).toBe("enabled");
    await expect(planSwitch).toBeFocused();
    await del.click();
    await panel.getByRole("button", { name: "确认删除", exact: true }).click();
    await expect(rows).toHaveCount(20);
    expect((await list()).map(({ planId }) => planId)).not.toContain(id);
    await expect
      .poll(() =>
        panel.evaluate((root) => {
          const active = root.ownerDocument.activeElement;
          return root.contains(active) && active?.getAttribute("aria-label") === "删除提醒";
        }),
      )
      .toBe(true);
    expect(writes).toEqual(["automations.plans.pause", "automations.plans.resume", "automations.plans.delete"]);

    await test.step("B12-native-05-window-320", async () => {
      await nativeWindow.evaluate((win) => win.setContentSize(320, 568));
      await nativeViewport(320);
    });
    await noHorizontal();
    const add = panel.getByRole("button", { name: "添加提醒", exact: true });
    await add.scrollIntoViewIfNeeded();
    await expect(add).toBeInViewport({ ratio: 1 });
    await panel.getByRole("button", { name: "关闭提醒", exact: true }).click();
    await expect(surface).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(rows).toHaveCount(20);
    await noHorizontal();
    await page.keyboard.press("Escape");
    await expect(surface).toBeHidden();
    await expect(trigger).toBeFocused();
  } finally {
    await close();
  }
});
