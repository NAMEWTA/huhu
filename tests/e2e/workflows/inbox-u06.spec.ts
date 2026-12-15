import { chromium, expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { deliverMotionPointer, motionPoint } from "../helpers/ux-motion-evidence.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { openUxMotionApp } from "../helpers/ux-motion-vault.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

type RecordInfo = {
  id: string;
  path: string;
  version: string;
  title: string;
  body: string;
  status: string;
  result: { kind: string; id: string } | null;
};
const records = (page: Page) => call<RecordInfo[]>(page, "inbox.list", {});
const byId = async (page: Page, id: string) => (await records(page)).find((item) => item.id === id);
const pane = (page: Page) => page.getByTestId("inbox-pane");
const row = (page: Page, id: string) => pane(page).getByRole("tabpanel").locator(`[data-record-id="${id}"]`).getByTestId("capture-item");
const detail = (page: Page, id: string) => pane(page).locator(`[data-layer="active"] article[data-detail-capture-id="${id}"]`);
const capture = (page: Page, title: string) => call<RecordInfo>(page, "inbox.capture", { title, body: title + "的原文" });
const queue = (page: Page, name: string) => pane(page).getByRole("tab", { name, exact: true });
const dialog = (page: Page) => page.getByTestId("convert-dialog");
const enter = async (page: Page) => {
  await engineReady(page);
  await enterMotionModule(page, "收件箱");
  await expect(pane(page)).toBeVisible();
};

test("U06 非默认档案模板、取消、重名、来源回跳和重载后还原", async () => {
  const { page, close, vault } = await openApp({}, withPluginChoices({ notes: true, inbox: true }));
  try {
    await engineReady(page);
    for (const name of ["资料", "通讯录"]) {
      await call(page, "archives.types.save", {
        name,
        fields: [
          { name: "电话", type: "text" },
          { name: "人数", type: "number" },
        ],
      });
    }
    const idea = await capture(page, "采访预约");
    await enter(page);
    await row(page, idea.id).click();
    const view = detail(page, idea.id);
    const convert = view.getByRole("button", { name: "转为档案", exact: true });
    await convert.click();
    const form = dialog(page);
    await expect(form.getByTestId("inbox-convert-source")).toContainText(idea.title);
    const types = form.getByLabel("档案类型", { exact: true });
    const alternate = await types.locator("option").nth(1).getAttribute("value");
    if (!alternate) throw new Error("缺少第二个类型");
    await types.selectOption(alternate);
    await form.getByLabel("电话", { exact: true }).fill("01234");
    await form.getByRole("button", { name: "取消" }).click();
    await expect(form).toBeHidden();
    const original = await byId(page, idea.id);
    expect(original).toMatchObject({ status: "pending", result: null, version: idea.version });
    expect(await call(page, "archives.list", { type: alternate })).toEqual([]);
    await call(page, "archives.create", { type: alternate, name: "同名" });
    await convert.click();
    await types.selectOption(alternate);
    await form.getByLabel("档案名称", { exact: true }).fill("同名");
    await form.getByLabel("电话", { exact: true }).fill("01234");
    await form.getByLabel("人数", { exact: true }).fill("2");
    const save = form.getByRole("button", { name: "创建档案并完成处理" });
    await save.click();
    await expect(form).toContainText("已有同名");
    expect(await byId(page, idea.id)).toEqual(original);
    await expect(form.getByLabel("电话", { exact: true })).toHaveValue("01234");
    await form.getByLabel("档案名称", { exact: true }).fill("张三");
    await save.click();
    await expect(form).toBeHidden();
    const target = alternate + "张三/";
    await expect(view.getByRole("button", { name: "打开原档案" })).toBeVisible();
    expect(await byId(page, idea.id)).toMatchObject({ status: "processed", result: { kind: "archive", id: target } });
    expect(await call(page, "archives.read", { path: target })).toMatchObject({ fields: { 电话: "01234", 人数: 2 } });
    expect(readFileSync(path.join(vault, target, "index.md"), "utf8")).toContain(idea.body);
    expect(
      readdirSync(path.join(vault, alternate), { withFileTypes: true })
        .filter((item) => item.isDirectory())
        .map((item) => item.name)
        .sort(),
    ).toEqual(["同名", "张三"].sort());
    await view.getByRole("button", { name: "打开原档案" }).click();
    await expect(page.getByTestId("archive-view").getByRole("heading", { name: "张三", exact: true })).toBeVisible();
    await enterMotionModule(page, "收件箱");
    await expect(view).toContainText(idea.title);
    await view.getByRole("button", { name: "归档记录" }).click();
    await expect.poll(() => byId(page, idea.id)).toMatchObject({ status: "dismissed", result: { id: target } });
    await page.reload();
    await enter(page);
    await queue(page, "已归档").click();
    await row(page, idea.id).click();
    await expect(view.getByRole("button", { name: "打开原档案" })).toBeVisible();
    await view.getByRole("button", { name: "放回收件箱" }).click();
    await expect.poll(() => byId(page, idea.id)).toMatchObject({ status: "processed", result: { id: target } });
    await queue(page, "已整理").click();
    await expect(row(page, idea.id)).toBeVisible();
  } finally {
    await close();
  }
});

test("U06 预检后抢名或改模板均不写来源，重新确认后仅建预期目录", async () => {
  const { page, close, vault } = await openApp({}, withPluginChoices({ notes: true, inbox: true }));
  try {
    await engineReady(page);
    const type = ".huhu/notes/archives/采访/";
    const fields = [{ name: "电话", type: "text" }];
    await call(page, "archives.types.save", { name: "采访", fields });
    const source = await capture(page, "受访人");
    const original = await byId(page, source.id);
    const bytes = readFileSync(path.join(vault, source.path));
    await enter(page);
    await row(page, source.id).click();
    await detail(page, source.id).getByRole("button", { name: "转为档案", exact: true }).click();
    const form = dialog(page);
    await form.getByLabel("档案类型", { exact: true }).selectOption(type);
    const name = form.getByLabel("档案名称", { exact: true });
    const phone = form.getByLabel("电话", { exact: true });
    const save = form.getByRole("button", { name: "创建档案并完成处理" });
    await name.fill("抢占");
    await phone.fill("01234");

    // Insert a real competing write after UI checks and immediately before each conversion request.
    const writes = [
      { capability: "archives.create", input: { type, name: "抢占", body: "其他写者" } },
      { capability: "archives.types.save", input: { path: type, name: "采访", fields: [...fields, { name: "地区", type: "text" }] } },
    ];
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON();
      if (request?.capability !== "inbox.convert" || request.input?.id !== source.id) return route.continue();
      const write = writes.shift();
      if (write) {
        const response = await route.fetch({ postData: { ...write, requestId: randomUUID(), idempotencyKey: randomUUID() } });
        expect(await response.json()).toMatchObject({ ok: true });
      }
      await route.continue();
    });
    for (const code of ["NAME_CONFLICT", "INVALID_INPUT"]) {
      const reply = page.waitForResponse((response) => response.url().endsWith("/api/v1/call") && response.request().postDataJSON()?.capability === "inbox.convert");
      await save.click();
      expect(await (await reply).json()).toMatchObject({ ok: false, error: { code } });
      await expect(save).toBeEnabled();
      await expect(phone).toHaveValue("01234");
      expect(await byId(page, source.id)).toEqual(original);
      expect(readFileSync(path.join(vault, source.path))).toEqual(bytes);
      expect(await call(page, "archives.list", { type })).toEqual([expect.objectContaining({ name: "抢占" })]);
      if (code === "NAME_CONFLICT") await name.fill("正式");
    }
    await form.getByLabel("地区", { exact: true }).fill("北区");
    await save.click();
    await expect(form).toBeHidden();
    const target = type + "正式/";
    expect(await byId(page, source.id)).toMatchObject({ status: "processed", result: { kind: "archive", id: target } });
    expect(await call(page, "archives.read", { path: target })).toMatchObject({ fields: { 电话: "01234", 地区: "北区" } });
    expect(await call(page, "archives.read", { path: type + "抢占/" })).toMatchObject({ body: expect.stringContaining("其他写者") });
    const dirs = readdirSync(path.join(vault, type), { withFileTypes: true })
      .filter((item) => item.isDirectory())
      .map((item) => item.name);
    expect(dirs.sort()).toEqual(["抢占", "正式"].sort());
  } finally {
    await close();
  }
});

test("U06 快速捕获共用草稿，编辑长记录，取消转任务后按文件夹创建一次", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ inbox: true, tasks: true }));
  try {
    await engineReady(page);
    const { folder } = await call<{ folder: { id: string } }>(page, "tasks.folders.create", { parentId: null, name: "采访" });
    const source = await capture(page, "沿海采访".repeat(23));
    await enter(page);
    const trigger = page.getByTestId("inbox-quick-capture");
    await trigger.click();
    const draft = page.getByTestId("quick-capture").getByLabel("快速捕获内容");
    await draft.fill("下周二回访");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await page.keyboard.press("ControlOrMeta+Shift+n");
    await expect(draft).toHaveValue("下周二回访");
    await draft.press("Enter");
    await expect.poll(async () => (await records(page)).filter((item) => item.title === "下周二回访")).toHaveLength(1);
    await row(page, source.id).click();
    const view = detail(page, source.id);
    await view.getByRole("button", { name: "编辑收集条目" }).click();
    const edit = page.getByTestId("edit-capture-dialog");
    await edit.getByLabel("标题", { exact: true }).fill("码头采访");
    await edit.getByRole("button", { name: "保存修改" }).click();
    await expect(view.getByRole("heading", { name: "码头采访" })).toBeVisible();
    await page.getByRole("button", { name: "整理记录 码头采访" }).click();
    await page.getByRole("menuitem", { name: "转为任务" }).click();
    const form = dialog(page);
    await expect(form.getByTestId("inbox-convert-source")).toContainText("码头采访");
    const create = form.getByRole("button", { name: "创建任务并完成处理" });
    await form.getByLabel("任务名称").fill(" ");
    await expect(create).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(form).toBeHidden();
    expect(await byId(page, source.id)).toMatchObject({ title: "码头采访", status: "pending", result: null });
    const tasks = () => call<{ id: string; title: string }[]>(page, "tasks.list", {});
    expect((await tasks()).filter((task) => task.title === "码头采访")).toHaveLength(0);
    await view.getByRole("button", { name: "转为任务", exact: true }).click();
    await form.getByLabel("任务文件夹").selectOption(folder.id);
    await create.evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
    await expect(form).toBeHidden();
    await expect(view.getByRole("button", { name: "打开原任务" })).toBeVisible();
    const result = (await byId(page, source.id))?.result;
    expect(result?.kind).toBe("task");
    expect((await tasks()).filter((task) => task.title === "码头采访").map((task) => task.id)).toEqual([result?.id]);
    expect(await call(page, "tasks.read", { id: result?.id })).toMatchObject({ title: "码头采访", folderId: folder.id, body: source.body });
    await view.getByRole("button", { name: "打开原任务" }).click();
    await expect(page.getByTestId("detail-title")).toHaveText("码头采访");
  } finally {
    await close();
  }
});

test("U06 筛选全选后批量归档、还原、取消删除和刷新核对", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await engineReady(page);
    const a = await capture(page, "校样甲");
    const b = await capture(page, "校样乙");
    const keep = await capture(page, "保留原件");
    await enter(page);
    const search = pane(page).getByPlaceholder("搜索收集内容…");
    const selected = pane(page).getByRole("group", { name: "所选记录" });
    const selectBoth = async () => {
      await search.fill("校样");
      await pane(page).getByRole("checkbox", { name: "选择收集记录 校样甲" }).check();
      await selected.getByRole("button", { name: "全选" }).click();
      await expect(selected).toContainText("已选 2 条");
    };
    const statuses = async () => (await records(page)).map((item) => [item.id, item.status]).sort();
    await selectBoth();
    await selected.getByRole("button", { name: "归档" }).click();
    await expect.poll(statuses).toEqual(
      [
        [a.id, "dismissed"],
        [b.id, "dismissed"],
        [keep.id, "pending"],
      ].sort(),
    );
    await queue(page, "待处理").press("End");
    await expect(queue(page, "已归档")).toHaveAttribute("aria-selected", "true");
    await selectBoth();
    await selected.getByRole("button", { name: "还原" }).click();
    await expect.poll(statuses).toEqual([a, b, keep].map(({ id }) => [id, "pending"]).sort());
    await queue(page, "已归档").press("Home");
    await selectBoth();
    const remove = selected.getByRole("button", { name: "删除", exact: true });
    await remove.click();
    const confirm = page.getByTestId("inbox-delete-dialog");
    await expect(confirm.getByRole("button", { name: "取消" })).toBeFocused();
    await expect(confirm.getByRole("group", { name: "删除对象" }).locator("strong")).toHaveCount(2);
    await expect(confirm).not.toContainText(keep.title);
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    expect(await records(page)).toHaveLength(3);
    await remove.click();
    await confirm.getByRole("button", { name: "移到系统回收站" }).click();
    await expect(confirm.getByRole("button", { name: "永久删除" }).or(page.getByText("没有匹配的内容", { exact: true }))).toBeVisible();
    const permanent = confirm.getByRole("button", { name: "永久删除" });
    if (await permanent.isVisible()) await permanent.click();
    await expect(confirm).toBeHidden();
    await expect.poll(statuses).toEqual([[keep.id, "pending"]]);
    await page.reload();
    await enter(page);
    await expect(row(page, keep.id)).toBeVisible();
    await expect(pane(page).getByTestId("capture-item")).toHaveCount(1);
  } finally {
    await close();
  }
});

test("U06 Web 1280 从 cap-uxmotion0 切到 cap-uxmotion1，缩窄、返回、刷新读回同一 ID", async () => {
  test.setTimeout(120_000);
  const desktop = await openUxMotionApp();
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "U06 收件选择");
    const browser = await chromium.launch();
    try {
      const wide = { width: 1280, height: 800 };
      const page = await browser.newPage({ viewport: wide });
      await connectWebWorkbench(page, access.link);
      await enterMotionModule(page, "收件箱");
      const host = pane(page);
      await expect(host).toHaveAttribute("data-layout", "split");
      const first = "cap-uxmotion0";
      const second = "cap-uxmotion1";
      const events = await page.evaluateHandle(() => {
        const hits: object[] = [];
        const observe = (event: MouseEvent) => {
          if (!event.isTrusted || !(event.target instanceof Element)) return;
          const node = event.target.closest<HTMLElement>("[data-record-id]");
          const point = document.elementFromPoint(event.clientX, event.clientY);
          hits.push({
            type: event.type,
            id: node?.dataset.recordId,
            hit: point?.closest("[data-record-id]")?.getAttribute("data-record-id"),
            position: node?.closest("[aria-posinset]")?.getAttribute("aria-posinset"),
            active: document.activeElement?.closest("[data-record-id]")?.getAttribute("data-record-id"),
            selected: document.querySelector('[data-testid="capture-item"][aria-current="true"]')?.closest("[data-record-id]")?.getAttribute("data-record-id"),
            detail: document.querySelector('[data-layer="active"] article[data-detail-capture-id]')?.getAttribute("data-detail-capture-id"),
          });
        };
        document.addEventListener("pointerdown", observe, true);
        document.addEventListener("click", observe, true);
        return () => {
          document.removeEventListener("pointerdown", observe, true);
          document.removeEventListener("click", observe, true);
          return hits;
        };
      });
      let hits: object[] = [];
      try {
        await expect(row(page, first)).toHaveAccessibleName(/UX12 收件 0/);
        await row(page, first).click();
        await expect(row(page, first)).toHaveAttribute("aria-current", "true");
        await expect(detail(page, first).locator("h2")).toHaveText("UX12 收件 0");
        await expect(row(page, second)).toHaveAccessibleName(/UX12 收件 1/);
        const point = await motionPoint(row(page, second));
        const start = performance.now();
        await deliverMotionPointer(page, point, "mouse");
        await delay(Math.max(0, 100 - (performance.now() - start)));
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(host).toHaveAttribute("data-layout", "stack");
        await expect(detail(page, second).locator("h2")).toHaveText("UX12 收件 1");
        await expect(detail(page, second)).toContainText("样本正文 1");
      } finally {
        hits = await events.evaluate((finish) => finish());
        await events.dispose();
        await test.info().attach("U06 收件点击路径", { body: JSON.stringify(hits), contentType: "application/json" });
      }
      expect(hits).toEqual([first, second].flatMap((id) => ["pointerdown", "click"].map((type) => expect.objectContaining({ type, id, hit: id }))));
      await host.getByTestId("inbox-pane-back").click();
      await expect(row(page, second)).toBeFocused();
      await expect(row(page, second)).toHaveAttribute("aria-current", "true");
      await row(page, second).press("Enter");
      await expect(page).toHaveURL(/\/inbox\/cap-uxmotion1$/);
      await page.reload();
      await expect(detail(page, second).locator("h2")).toHaveText("UX12 收件 1");
      await page.setViewportSize(wide);
      await expect(host).toHaveAttribute("data-layout", "split");
      await expect(row(page, second)).toHaveAttribute("aria-current", "true");
      expect(await byId(desktop.page, second)).toMatchObject({ title: "UX12 收件 1", status: "pending" });
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
