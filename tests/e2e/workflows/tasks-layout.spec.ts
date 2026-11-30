import { expect, test, type Page } from "@playwright/test";
import type { TaskDto } from "../../../packages/contracts/src/index.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const openTasks = (page: Page) => page.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name: "任务", exact: true }).click();

test("U04 完成原位停留、撤销恢复进行中、到期写入并可重开", async () => {
  const { app, page, close } = await openApp();
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 800));
    const created = await call<TaskDto>(page, "tasks.create", { title: "核对发布说明" });
    const started = await call<TaskDto>(page, "tasks.setStatus", { id: created.id, status: "in_progress", expectedVersion: created.version });
    for (let index = 1; index <= 7; index++) {
      await call(page, "tasks.create", { title: `候选任务 ${index}`, due: "2026-12-02", project: "Huhu", tags: ["发布", "核对"] });
    }
    const read = () => call<TaskDto>(page, "tasks.read", { id: created.id });
    await openTasks(page);
    const list = page.getByTestId("task-list");
    const ongoing = list.locator('[data-group="in_progress"]');
    const done = list.locator('[data-group="completed"]');
    const row = ongoing.getByTestId("task-row");
    const check = row.getByRole("checkbox");
    const rows = list.getByTestId("task-row");
    await expect(rows).toHaveCount(8);
    for (const taskRow of await rows.all()) await expect(taskRow).toBeInViewport();
    await expect(check).not.toBeChecked();
    await expect.poll(() => row.evaluate((element) => element.getBoundingClientRect().height)).toBe(36);
    await expect(row.locator(".tasks-row-meta")).toHaveCount(0);
    await expect(done.getByRole("button")).toHaveAttribute("aria-expanded", "false");
    await expect(done.getByTestId("task-row")).toHaveCount(0);
    expect(await done.getByRole("button").evaluate((button) => button.getBoundingClientRect().width === button.closest("section")!.getBoundingClientRect().width)).toBe(true);
    await check.press("Space");
    await expect(check).toBeChecked();
    await expect(row).toHaveClass(/is-completed/);
    await expect(done.getByTestId("task-row")).toHaveCount(0);
    await page.getByRole("button", { name: "撤销", exact: true }).click();
    await expect(check).not.toBeChecked();
    expect(await read()).toMatchObject({ status: "in_progress", version: started.version });
    await ongoing.getByRole("button", { name: /进行中 · 1/ }).click();
    await expect(row).toBeHidden();
    await ongoing.getByRole("button", { name: /进行中 · 1/ }).click();

    await check.click();
    await expect(done.getByTestId("task-row")).toHaveCount(1, { timeout: 10_000 });
    expect(await read()).toMatchObject({ status: "completed" });
    await done.getByRole("checkbox", { name: "重新打开任务 核对发布说明" }).click();
    await expect.poll(async () => (await read()).status).toBe("not_started");
    await expect(list.locator('[data-group="not_started"]').locator(`[data-task-id="${created.id}"]`).getByRole("checkbox")).not.toBeChecked();
  } finally {
    await close();
  }
});

test("U04 任务状态写入失败恢复原行，Agent 的进行中菜单项禁用", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const task = await call<TaskDto>(page, "tasks.create", { title: "磁盘失败时保持未开始" });
    const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
    const agent = await call<TaskDto>(page, "tasks.create", { title: "等待自动派遣", type: "agent", execution: { spaceId: space!.id, provider: "codex" } });
    const list = page.getByTestId("task-list");
    await openTasks(page);
    const agentMenu = list.locator(`[data-task-id="${agent.id}"]`).getByTestId("task-status");
    await agentMenu.press("ArrowDown");
    const menu = page.getByRole("menu", { name: "任务状态 等待自动派遣" });
    await expect(menu.getByRole("menuitemradio")).toHaveCount(3);
    await expect(menu.getByRole("menuitemradio", { name: "进行中" })).toBeDisabled();
    await expect(menu.getByRole("menuitemradio", { name: "未开始" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitemradio", { name: "已完成" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(agentMenu).toBeFocused();

    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON();
      if (request?.capability !== "tasks.setStatus" || request.input?.id !== task.id) return route.continue();
      return route.fulfill({ json: { ok: false, error: { code: "INTERNAL", message: "模拟磁盘拒写" } } });
    });
    const row = list.locator('[data-group="not_started"]').locator(`[data-task-id="${task.id}"]`);
    await row.getByRole("checkbox").click();
    await expect(row.getByRole("checkbox")).toBeChecked();
    await expect(page.getByText("任务状态保存失败：模拟磁盘拒写", { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(row.getByRole("checkbox")).not.toBeChecked();
    expect(await call<TaskDto>(page, "tasks.read", { id: task.id })).toMatchObject({ status: "not_started", version: task.version });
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
            expect.objectContaining({ title: "键盘 Agent 任务", type: "agent", status: "not_started", execution: expect.objectContaining({ provider: "codex" }) }),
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
