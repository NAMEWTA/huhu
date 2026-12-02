import { expect, test, type Page } from "@playwright/test";
import type { TaskDto, TaskFolderTree, TaskFolderWriteResult } from "../../../packages/contracts/src/index.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const openTasks = (page: Page) => page.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name: "任务", exact: true }).click();
test("U04 完成原位停留、撤销恢复未完成、到期写入并可重开", async () => {
  const { app, page, close } = await openApp();
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 800));
    const created = await call<TaskDto>(page, "tasks.create", { title: "核对发布说明" });
    for (let index = 1; index <= 7; index++) {
      await call(page, "tasks.create", { title: `候选任务 ${index}`, due: "2026-12-02", tags: ["发布", "核对"] });
    }
    const read = () => call<TaskDto>(page, "tasks.read", { id: created.id });
    await openTasks(page);
    const list = page.getByTestId("task-list");
    const ongoing = list.locator('[data-group="open"]');
    const done = list.locator('[data-group="completed"]');
    const row = ongoing.locator(`[data-task-id="${created.id}"]`);
    const status = row.getByTestId("task-status");
    const rows = list.getByTestId("task-row");
    await expect(rows).toHaveCount(8);
    for (const taskRow of await rows.all()) await expect(taskRow).toBeInViewport();
    await expect(status).toHaveAttribute("data-status", "open");
    await expect(row.getByRole("checkbox")).toHaveCount(0);
    await expect.poll(() => row.evaluate((element) => element.getBoundingClientRect().height)).toBe(36);
    await expect(row.locator(".tasks-row-meta")).toHaveCount(0);
    await expect(done.getByRole("button")).toHaveAttribute("aria-expanded", "false");
    await expect(done.getByTestId("task-row")).toHaveCount(0);
    expect(await done.getByRole("button").evaluate((button) => button.getBoundingClientRect().width === button.closest("section")!.getBoundingClientRect().width)).toBe(true);
    await status.press("Space");
    await expect(status).toHaveAttribute("data-status", "completed");
    await expect(row).toHaveClass(/is-completed/);
    await expect(done.getByTestId("task-row")).toHaveCount(0);
    await page.getByRole("button", { name: "撤销", exact: true }).click();
    await expect(status).toHaveAttribute("data-status", "open");
    expect(await read()).toMatchObject({ status: "open", version: created.version });
    await ongoing.getByRole("button", { name: /未完成 · 8/ }).click();
    await expect(row).toBeHidden();
    await ongoing.getByRole("button", { name: /未完成 · 8/ }).click();

    await status.click();
    await expect(done.getByTestId("task-row")).toHaveCount(1, { timeout: 10_000 });
    expect(await read()).toMatchObject({ status: "completed" });
    await done.getByTestId("task-status").click();
    await expect.poll(async () => (await read()).status).toBe("open");
    await expect(list.locator('[data-group="open"]').locator(`[data-task-id="${created.id}"]`).getByTestId("task-status")).toHaveAttribute("data-status", "open");
  } finally {
    await close();
  }
});

test("U04 任务状态写入失败恢复原行，Agent 可手动完成", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const task = await call<TaskDto>(page, "tasks.create", { title: "磁盘失败时保持未完成" });
    const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
    const agent = await call<TaskDto>(page, "tasks.create", { title: "等待自动派遣", type: "agent", execution: { spaceId: space!.id, provider: "codex" } });
    const list = page.getByTestId("task-list");
    await openTasks(page);
    const completion = list.locator(`[data-task-id="${agent.id}"]`).getByTestId("task-status");
    await expect(completion).toHaveAccessibleName("完成 等待自动派遣");
    await expect(completion).toBeEnabled();

    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON();
      if (request?.capability !== "tasks.setStatus" || request.input?.id !== task.id) return route.continue();
      return route.fulfill({ json: { ok: false, error: { code: "INTERNAL", message: "模拟磁盘拒写" } } });
    });
    const row = list.locator('[data-group="open"]').locator(`[data-task-id="${task.id}"]`);
    await row.getByTestId("task-status").click();
    await expect(row.getByTestId("task-status")).toHaveAttribute("data-status", "completed");
    await expect(page.getByText("任务状态保存失败：模拟磁盘拒写", { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(row.getByTestId("task-status")).toHaveAttribute("data-status", "open");
    expect(await call<TaskDto>(page, "tasks.read", { id: task.id })).toMatchObject({ status: "open", version: task.version });
  } finally {
    await close();
  }
});

for (const zoom of [1, 1.25]) {
  test(`U04 1280×800 ${zoom * 100}% 个人待办和 Agent 双栏键盘创建`, async () => {
    const { app, page, close } = await openApp();
    try {
      await engineReady(page);
      await app.evaluate(({ BrowserWindow }, factor) => {
        const window = BrowserWindow.getAllWindows()[0]!;
        window.setContentSize(1280, 800);
        window.webContents.setZoomFactor(factor);
      }, zoom);
      await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.getZoomFactor())).toBe(zoom);
      await page.route("**/api/v1/call", async (route) => {
        if (route.request().postDataJSON()?.capability !== "homecli.runtime.catalog.detect") return route.continue();
        return route.fulfill({ json: { ok: true, data: [{ id: "codex", displayName: "Codex", headless: true, installed: true }] } });
      });
      await openTasks(page);
      const trigger = page.getByTestId("task-new");
      const editor = page.getByTestId("task-editor");
      const name = editor.getByRole("textbox", { name: "任务名称" });
      const save = editor.getByTestId("task-save");
      const fits = () =>
        editor.locator(".hu-form-grid").evaluate((grid) => {
          const main = grid.querySelector(".hu-form-primary")!.getBoundingClientRect();
          const aside = grid.querySelector(".hu-form-aside")!.getBoundingClientRect();
          const body = grid.closest(".hu-modal-body")!;
          return {
            twoColumns: aside.left >= main.right && Math.abs(aside.top - main.top) < 2,
            verticalOverflow: Math.max(0, body.scrollHeight - body.clientHeight - 1),
          };
        });

      await trigger.press("Enter");
      await expect(name).toBeFocused();
      await expect(editor.getByTestId("task-agent-fields")).toHaveCount(0);
      await expect(editor.getByTestId("task-available-at")).toHaveCount(0);
      await expect.poll(fits).toEqual({ twoColumns: true, verticalOverflow: 0 });
      await name.press("Enter");
      await expect(name).toHaveAttribute("aria-invalid", "true");
      await expect(name).toHaveAccessibleDescription("请填写任务名称");
      await expect(name).toBeFocused();
      await name.fill("键盘个人待办");
      await name.press("Enter");
      await expect(editor).toBeHidden();

      await trigger.press("Enter");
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
      await expect(dispatchTime).toBeInViewport();
      await expect(space.locator('option[value]:not([value=""])').first()).toBeAttached();
      await chooseLastOption(space);
      await expect(space).not.toHaveValue("");
      await expect(cli.locator('option[value="codex"]')).toBeAttached();
      await chooseLastOption(cli);
      await expect(cli).toHaveValue("codex");
      await expect.poll(fits).toEqual({ twoColumns: true, verticalOverflow: 0 });
      await expect(space).toBeInViewport({ ratio: 1 });
      await expect(editor.getByRole("combobox", { name: "会话目标", exact: true })).toBeInViewport({ ratio: 1 });
      await expect(cli).toBeInViewport({ ratio: 1 });
      await expect(dispatchTime).toBeInViewport({ ratio: 1 });
      await expect(save).toBeInViewport({ ratio: 1 });
      await save.press("Enter");
      await expect(editor).toBeHidden();
      await expect
        .poll(() => call<TaskDto[]>(page, "tasks.list", { category: "all" }))
        .toEqual(
          expect.arrayContaining([
            expect.objectContaining({ title: "键盘个人待办", type: "human" }),
            expect.objectContaining({ title: "键盘 Agent 任务", type: "agent", status: "open", execution: expect.objectContaining({ provider: "codex" }) }),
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
    let reject = true;
    await page.route("**/api/v1/call", async (route) => {
      if (!reject || route.request().postDataJSON()?.capability !== "tasks.create") return route.continue();
      reject = false;
      return route.fulfill({ json: { ok: false, error: { code: "INTERNAL", message: "模拟保存失败" } } });
    });
    await openTasks(page);
    await page.getByTestId("task-new").press("Enter");
    const editor = page.getByTestId("task-editor");
    const name = editor.getByRole("textbox", { name: "任务名称" });
    await name.fill("保留未保存的名称");
    await name.press("Enter");
    await expect(editor.getByRole("alert")).toContainText("模拟保存失败");
    await expect(name).toHaveValue("保留未保存的名称");
    await name.press("Enter");
    await expect(editor).toBeHidden();
    expect((await call<TaskDto[]>(page, "tasks.list", { category: "all" })).filter((task) => task.title === "保留未保存的名称")).toHaveLength(1);
  } finally {
    await close();
  }
});

test("P03 键盘完成与只读行", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const personal = await call<TaskDto>(page, "tasks.create", { title: "键盘完成个人任务" });
    const external = await call<TaskDto>(page, "tasks.create", { title: "只读来源任务" });
    let writes = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/v1/call") && request.postDataJSON()?.capability === "tasks.setStatus") writes += 1;
    });
    // 外部来源任务由 Engine 标记 readOnly；这里只改列表响应，状态写入走真实通道以证明不会发出。
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().postDataJSON()?.capability !== "tasks.list") return route.continue();
      const response = await route.fetch();
      const body = await response.json();
      if (body.ok && Array.isArray(body.data)) body.data = body.data.map((task: TaskDto) => (task.id === external.id ? { ...task, readOnly: true } : task));
      return route.fulfill({ response, json: body });
    });
    await openTasks(page);
    const list = page.getByTestId("task-list");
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
    await expect.poll(async () => (await call<TaskDto>(page, "tasks.read", { id: personal.id })).status, { timeout: 10_000 }).toBe("completed");
    expect(writes).toBe(1);

    // 只读行：鼠标和键盘都不提交。
    const locked = readOnly.getByTestId("task-status");
    await expect(locked).toHaveAttribute("aria-disabled", "true");
    await locked.click({ force: true });
    await locked.press("Space");
    expect(writes).toBe(1);

    // 标题仍打开详情。
    await row.getByRole("button", { name: "打开任务 键盘完成个人任务" }).click();
    await expect(page.getByTestId("task-detail")).toBeVisible();
  } finally {
    await close();
  }
});

test("多级分类与任务移动", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const createFolder = async (parentId: string | null, name: string) => (await call<TaskFolderWriteResult>(page, "tasks.folders.create", { parentId, name })).folder;
    const work = await createFolder(null, "工作");
    await createFolder(null, "资料库");
    const site = await createFolder(work.id, "网站");
    const draft = await createFolder(site.id, "草稿");
    const task = await call<TaskDto>(page, "tasks.create", { title: "核对网站预览", folderId: site.id, tags: ["本周"] });
    const read = () => call<TaskDto>(page, "tasks.read", { id: task.id });
    await openTasks(page);
    const filter = page.getByTestId("task-folder-filter");
    await expect(filter.getByRole("option", { name: "工作 / 网站 / 草稿 · 0" })).toHaveCount(1);
    await filter.selectOption({ label: "工作 · 1" });
    const row = page.getByTestId("task-list").getByTestId("task-row").filter({ hasText: task.title });
    await expect(row.getByRole("button", { name: "工作 / 网站" })).toBeVisible();
    await row.getByRole("button", { name: `打开任务 ${task.title}` }).click();
    await page.getByTestId("detail-edit").click();
    await page.getByTestId("task-folder").selectOption({ label: "工作 / 网站 / 草稿" });
    await page.getByTestId("task-save").click();
    await expect.poll(read).toMatchObject({ id: task.id, path: task.path, folderId: draft.id, inputRevision: task.inputRevision, inputHash: task.inputHash });
    await expect(row.getByRole("button", { name: "工作 / 网站 / 草稿" })).toBeVisible();
    const detail = page.getByTestId("task-detail");
    await expect(detail.getByRole("button", { name: "工作 / 网站 / 草稿" })).toBeVisible();
    await detail.getByRole("button", { name: "关闭任务详情" }).click();

    await page.getByRole("button", { name: "编辑分类", exact: true }).click();
    const edit = page.getByRole("dialog", { name: "编辑分类" });
    await edit.getByLabel("分类名称").fill("团队");
    await edit.getByLabel("颜色").selectOption("teal");
    await edit.getByLabel("图标").selectOption("briefcase");
    await edit.getByRole("button", { name: "保存分类" }).click();
    await expect(row.getByRole("button", { name: "团队 / 网站 / 草稿" })).toBeVisible();

    await filter.selectOption({ label: "团队 / 网站 · 1" });
    await page.getByRole("button", { name: "移动分类", exact: true }).click();
    const move = page.getByRole("dialog", { name: "移动分类" });
    await move.getByLabel("父级分类").selectOption({ label: "资料库" });
    await move.getByRole("button", { name: "保存分类" }).click();
    await expect(row.getByRole("button", { name: "资料库 / 网站 / 草稿" })).toBeVisible();
    await filter.selectOption({ label: "团队 · 0" });
    await expect(row).toHaveCount(0);
    await filter.selectOption({ label: "资料库 · 1" });
    await expect(row.getByRole("button", { name: "资料库 / 网站 / 草稿" })).toBeVisible();
    const tree = await call<TaskFolderTree>(page, "tasks.folders.list", {});
    expect(tree.folders.find(({ id }) => id === work.id)).toMatchObject({ name: "团队", color: "teal", icon: "briefcase", openCount: 0 });
    expect(tree.folders.find(({ id }) => id === draft.id)).toMatchObject({ directOpenCount: 1, openCount: 1 });
    expect(await read()).toMatchObject({ id: task.id, path: task.path, folderPath: ["资料库", "网站", "草稿"] });
  } finally {
    await close();
  }
});
