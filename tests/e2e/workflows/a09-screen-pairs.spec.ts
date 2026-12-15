import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { randomUUID } from "node:crypto";
import { expect, test as base, type Page } from "@playwright/test";
import { openApp } from "../helpers/launch.js";
import { expectDate, fillDate } from "../helpers/date-fields.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { pair, prototype, screen } from "../helpers/a09/screens.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";

const test = base.extend<{ desktop: Awaited<ReturnType<typeof openApp>> }>({
  desktop: async ({ browserName: _browserName }, use) => {
    const desktop = await openApp();
    try {
      await engineReady(desktop.page);
      await use(desktop);
    } finally {
      await desktop.close();
    }
  },
});
test.skip(!process.env["HUHU_A09_ROOT"], "由 tests/e2e/helpers/a09/run.sh 校验签收原型后运行");
test.use({ trace: "off", screenshot: "off", video: "off", deviceScaleFactor: 1, timezoneId: "Asia/Taipei" });
test.setTimeout(120_000);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const enter = (p: Page, name: string) => p.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name, exact: true }).click();
const wide = { width: 1360, height: 840 };

async function setup(app: Page, proto: Page, theme = "claude", viewport = wide) {
  await app.setViewportSize(viewport);
  await proto.setViewportSize(viewport);
  await call(app, "settings.update", { patch: { appearance: { theme, mode: "light", density: "default", fontSize: 14 }, dateTime: { zone: "Asia/Taipei" } } });
  await app.reload();
  await engineReady(app);
}

test("A09 #21 桌面监听与已收起明文的 Web Key", async ({ desktop, page: proto }) => {
  const app = desktop.page;
  await setup(app, proto);
  await prototype(proto, "host");
  const name = "A09 手机工作台";
  await enter(app, "设置");
  await app.getByTestId("settings-nav-host-access").click();
  await app.getByRole("switch", { name: "允许浏览器访问" }).click();
  await app.locator("#host-bind").fill("127.0.0.1");
  await app.locator("#host-port").fill("0");
  await button(app, "应用设置").click();
  await expect.poll(async () => (await call<{ listener: { state: string } }>(app, "host.status", {})).listener.state).toBe("running");
  const {
    listener: { addresses },
  } = await call<{ listener: { addresses: { url: string }[] } }>(app, "host.status", {});
  const endpoint = new URL(addresses[0]!.url);
  expect(endpoint.hostname).toBe("127.0.0.1");
  await button(app, "创建密钥").click();
  await app.locator("#create-key-name").fill(name);
  await app.locator("#create-key-purpose").selectOption("web");
  await app.getByRole("dialog", { name: "创建访问密钥" }).getByRole("button", { name: "创建密钥" }).click();
  const plaintext = app.getByRole("dialog", { name: "请保存访问密钥" });
  await plaintext.getByRole("button", { name: "完成" }).click();
  await expect(plaintext).toHaveCount(0);
  await expect(app.getByRole("table", { name: "访问密钥列表" }).getByText(name, { exact: true })).toBeVisible();
  await proto.locator("#host-enabled").check();
  await proto.locator("#host-bind").selectOption(endpoint.hostname);
  await proto.locator("#host-port").fill(endpoint.port);
  await button(proto, "应用设置").click();
  await expect(proto.locator("#main")).toContainText(endpoint.origin);
  await button(proto, "创建 Key").click();
  await proto.locator("#key-name").fill(name);
  await proto.locator("#key-purpose").selectOption("web");
  await proto.locator("#modal").getByRole("button", { name: "创建 Key", exact: true }).click();
  await button(proto, "完成").click();
  await expect(proto.getByLabel("Key 明文", { exact: true })).toHaveCount(0);
  await expect(proto.locator("#main")).toContainText(name);
  await pair(proto, app, "21-host", { host: "Electron", name, endpoint: endpoint.origin });
});

test("A09 #21 手机 SSH 已连接并送达输入", async ({ desktop, browser, page: proto }) => {
  const owner = desktop.page;
  const mobile = { width: 390, height: 844 };
  await setup(owner, proto, "claude", mobile);
  await prototype(proto, "host");
  await button(proto, "打开 Web").click();
  await proto.locator("#web-key").fill("demo-web-a");
  await button(proto, "登录").click();
  await button(proto, "打开工作台导航").click();
  await proto.locator("#navigation").getByRole("link", { name: "SSH", exact: true }).click();
  await proto.getByRole("link", { name: /东港网关/ }).click();
  await button(proto, "连接终端").click();
  const text = "检查联机状态";
  await proto.locator("#terminal-input").fill(text);
  await button(proto, "发送").click();
  await expect(proto.locator("#terminal-output")).toContainText(text);
  const password = randomUUID();
  const received: string[] = [];
  await call(owner, "plugins.setEnabled", { id: "ssh", enabled: true });
  const remote = await startFakeSsh({ password, onShellInput: (value) => received.push(value) });
  try {
    const app = await browser.newPage({ viewport: mobile, hasTouch: true, deviceScaleFactor: 1 });
    try {
      const { hostId } = await call<{ hostId: string }>(owner, "ssh.hosts.configure", {
        name: "东港网关",
        host: "127.0.0.1",
        port: remote.port,
        user: "fixture",
        authKind: "password",
        expectedRevision: null,
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [{ purpose: "password", action: "replace", value: password }],
      });
      const access = await createWebAccess(owner, await startLocalHost(owner), "手机工作台");
      await connectWebWorkbench(app, access.link);
      await app.goto(new URL("/ssh/" + hostId, access.origin).href);
      await button(app, "连接").last().click();
      await button(app, "信任并连接").click();
      const controls = app.getByRole("group", { name: /输入控制$/ });
      await controls.getByRole("button", { name: "输入文本" }).click();
      await app.getByLabel("终端输入文本").fill(text);
      await button(app, "插入终端").click();
      await expect.poll(() => received.join("").includes(text)).toBe(true);
      await expect(controls).toBeVisible();
      await pair(proto, app, "21-ssh", { host: "Chromium H5", hostId, session: "东港网关", delivered: text });
    } finally {
      await app.close();
    }
  } finally {
    await remote.close();
  }
});

for (const host of ["Electron", "Web"] as const) {
  test(`A09 #24 ${host} 的 T2 来源和同一计划中心`, async ({ desktop, browser, page: proto }) => {
    const owner = desktop.page;
    await setup(owner, proto, "vercel");
    await prototype(proto, "plans", "tasks/T2/reminders");
    const title = "核对分类任务卡片";
    const name = "任务提醒 · " + title;
    const at = "2099-12-05T08:30:00.000Z";
    const source = proto.locator('.source-card[data-plan-id="plan-task-t2"]');
    await expect(proto.locator("#source-title")).toHaveText(title);
    await expect(proto.locator("#source-view")).toContainText("A/a1");
    await expect(source).toContainText("16:30");
    // Move the signed sample forward through its own editor so its one-time reminder is pending on both clocks.
    await source.getByRole("button", { name: "快捷改期" }).click();
    await proto.locator("#at").fill("2099-12-05T16:30");
    await proto.locator("#save-plan").click();
    await expect(source).toContainText(/2099.12.05.*16:30/);
    const folder = async (name: string, parentId: string | null) => (await call<{ folder: { id: string } }>(owner, "tasks.folders.create", { name, parentId })).folder.id;
    const parentId = await folder("A", null);
    const folderId = await folder("a1", parentId);
    const task = await call<{ id: string }>(owner, "tasks.create", { title, folderId, tags: ["待审"], body: "核对任务在父分类视图中的归属和普通标签。提交确认前补齐宽屏和窄屏走查结果。" });
    const { plan } = await call<{ plan: { planId: string; revision: string; title: string } }>(owner, "automations.plans.createUser", {
      actionId: "tasks.todo.remind",
      target: { kind: "task", id: task.id },
      trigger: { kind: "once", at: "2099-12-04T08:30:00.000Z" },
      intent: "enabled",
      params: {},
      intentId: randomUUID(),
    });
    const app = host === "Web" ? await browser.newPage({ viewport: wide, timezoneId: "Asia/Taipei" }) : owner;
    try {
      if (host === "Web") await connectWebWorkbench(app, (await createWebAccess(owner, await startLocalHost(owner), "T2 来源")).link);
      await enter(app, "任务");
      await app.getByTestId("task-nav").locator(`[data-folder-id="${parentId}"]`).getByTestId("task-folder-link").click();
      await button(app, "打开任务 " + title).click();
      const reminder = app.getByTestId("detail-reminders").locator(`[data-plan-id="${plan.planId}"]`);
      await expect(reminder.getByRole("button", { name: /在中心管理/ })).toBeVisible();
      const read = () => call(app, "automations.plans.read", { planId: plan.planId });
      await fillDate(reminder, "2099-12-05T16:30");
      await reminder.getByRole("button", { name: "保存调整" }).click();
      await expect.poll(read).toMatchObject({ nextAt: at });
      await expectDate(reminder, "2099-12-05T16:30");
      const changed = await call<{ revision: string }>(app, "automations.plans.read", { planId: plan.planId });
      expect(changed.revision).not.toBe(plan.revision);
      const state = { host, taskId: task.id, folderId, planId: plan.planId, revision: changed.revision, at, title };
      await pair(proto, app, "24-source-" + host, state);
      await source.getByText("在自动化中管理", { exact: true }).click();
      await expect(proto).toHaveURL(/#plans\/plan-task-t2$/);
      await expect(proto.locator("#plan-title")).toHaveText(name);
      const editor = app.getByTestId("task-body").locator(".ProseMirror");
      const original = await call<{ body: string; version: string }>(app, "tasks.read", { id: task.id });
      try {
        await editor.fill("准备离开 T2 的临时草稿");
        await reminder.getByRole("button", { name: /在中心管理/ }).click();
        await app.getByRole("dialog", { name: "保留任务草稿？" }).getByRole("button", { name: "放弃改动" }).click();
      } finally {
        const discard = app.getByRole("dialog", { name: "保留任务草稿？" }).getByRole("button", { name: "放弃改动" });
        if (await discard.isVisible()) await discard.click();
        else if ((await editor.isVisible()) && (await editor.innerText()) === "准备离开 T2 的临时草稿") await editor.fill(original.body);
      }
      expect(await call(app, "tasks.read", { id: task.id })).toMatchObject({ body: original.body, version: original.version });
      await expect(app.getByTestId("rule-detail").getByRole("heading", { name: plan.title, exact: true })).toBeVisible();
      const inspector = app.getByTestId("rule-detail");
      const row = app.getByTestId("plan-directory").locator(`[data-plan-id="${plan.planId}"]`);
      await expect(inspector.locator("hgroup")).toHaveText(name);
      await expect(row.getByTestId("rule-row")).toHaveText(name);
      const nextTime = row.locator("time");
      await expect(nextTime).toHaveAttribute("datetime", at);
      await expect(nextTime).toContainText("16:30");
      await expect(inspector.getByText(`来源：任务 · 目标：${title}`, { exact: true })).toBeVisible();
      const raw = inspector.locator("details").filter({ has: app.getByText("查看技术详情", { exact: true }) });
      await expect(raw).not.toHaveAttribute("open", "");
      const visibleText = await inspector.innerText();
      for (const identity of ["planId", "revision", "managementKind", "createdVia", plan.planId, changed.revision]) expect(visibleText).not.toContain(identity);
      const geometry = await row.evaluate((element) => {
        const master = element.closest(".hu-master-detail-master")!.getBoundingClientRect();
        const detail = element.closest(".hu-master-detail")!.querySelector(".hu-master-detail-detail")!.getBoundingClientRect();
        const time = element.querySelector("time")!;
        const range = document.createRange();
        range.selectNodeContents(time);
        const text = range.getBoundingClientRect();
        return { master: master.width, detail: detail.width, lines: range.getClientRects().length, fits: text.right <= time.closest("td")!.getBoundingClientRect().right + 1 };
      });
      expect(geometry.master).toBeGreaterThan(geometry.detail);
      expect(geometry.detail).toBeGreaterThanOrEqual(315);
      expect(geometry.lines).toBe(1);
      expect(geometry.fits).toBe(true);
      await raw.locator("summary").press("Enter");
      await expect(raw.getByText(changed.revision, { exact: true })).toBeVisible();
      await raw.locator("summary").press("Enter");
      // Return the inspector to its first screen before capturing the pair.
      await inspector.getByRole("heading", { name: plan.title, exact: true }).focus();

      await expect.poll(read).toMatchObject({ nextAt: at, revision: changed.revision });
      await pair(proto, app, "24-center-" + host, state);
      await app.setViewportSize({ width: 390, height: 760 });
      await app.getByTestId("plan-pane-back").click();
      await expect(row.getByTestId("rule-row")).toBeVisible();
      await expect(row).toHaveCSS("display", "grid");
      expect(
        await nextTime.evaluate((time) => {
          const range = document.createRange();
          range.selectNodeContents(time);
          const rect = range.getBoundingClientRect();
          const cell = time.closest("td")!.getBoundingClientRect();
          return range.getClientRects().length === 1 && rect.left >= cell.left - 1 && rect.right <= cell.right + 1;
        }),
      ).toBe(true);
    } finally {
      if (app !== owner) await app.close();
    }
  });
}

for (const mode of ["light", "dark"] as const)
  for (const density of ["default", "compact", "touch"] as const) {
    test(`A09 #25 Tasks 跟随插件默认 ${mode} ${density}`, async ({ desktop, page: proto }) => {
      const app = desktop.page;
      await setup(app, proto);
      await prototype(proto, "plugins");
      await button(proto, "演示设置").click();
      await proto.locator("#scenario").selectOption("normal");
      await proto.locator("#density").selectOption(density);
      await button(proto, "载入场景").click();
      if ((await proto.locator("html").getAttribute("data-mode")) !== mode) await button(proto, "切换明暗主题").click();
      await expect(proto.getByRole("switch")).toBeChecked();
      await expect(proto.locator("#content")).toContainText("跟随插件默认");
      await enter(app, "设置");
      await app.getByTestId("settings-nav-appearance").click();
      const appearance = app.getByTestId("settings-appearance");
      await appearance.getByTestId("theme-claude").click();
      await appearance.getByRole("tab", { name: mode === "light" ? "浅色" : "深色", exact: true }).click();
      await appearance.getByRole("tab", { name: { default: "默认", compact: "紧凑", touch: "触摸" }[density], exact: true }).click();
      await enter(app, "插件中心");
      await app.locator('[data-testid="plugin-row"][data-plugin="tasks"]').click();
      const detail = app.getByTestId("plugin-detail").filter({ has: app.getByRole("heading", { name: "任务", level: 2, exact: true }) });
      await expect(detail.getByRole("switch")).toBeChecked();
      await expect(detail.getByTestId("plugin-restore")).toBeDisabled();
      await expect(detail).toContainText("跟随插件默认");
      await expect(detail.getByTestId("plugin-runtime-reason")).toContainText("已就绪");
      await pair(proto, app, `25-tasks-${mode}-${density}`, { host: "Electron", plugin: "tasks", choice: "default", mode, density });
    });
  }

test("A09 #27 A 聚合及同页 T2 正文", async ({ desktop, page: proto }) => {
  const app = desktop.page;
  await setup(app, proto, "claude", { width: 1440, height: 840 });
  await prototype(proto, "tasks");
  await app.clock.setFixedTime(new Date("2026-12-05T12:00:00+08:00"));
  const name = "核对分类任务卡片";
  const group = async (name: string, parentId: string | null = null) => (await call<{ folder: { id: string } }>(app, "tasks.folders.create", { name, parentId })).folder.id;
  const a = await group("A"),
    a1 = await group("a1", a),
    deep = await group("deep", a1),
    a2 = await group("a2", a);
  await group("a3", a);
  const b = await group("B"),
    b1 = await group("a1", b);
  await group("C");
  const create = (title: string, folderId: string | null, fields: object = {}) => call<{ id: string; version: string; graphVersion: string }>(app, "tasks.create", { title, folderId, ...fields });
  await create("整理发布清单", a, { tags: ["发布"], due: "2026-12-07" });
  const t2 = await create(name, a1, { tags: ["待审"], body: "核对任务在父分类视图中的归属和普通标签。\n提交确认前补齐宽屏和窄屏走查结果。", due: "2026-12-05", startAt: "2026-12-04T01:00:00.000Z" });
  const t3 = await create("归档深层任务", deep, { tags: ["待审"], due: "2026-12-05" });
  const t4 = await create("汇总验收结果", a2, { due: "2026-12-08" });
  const t5 = await create("复核交付材料", b1, { tags: ["待审"], due: "2026-12-05" });
  await create("保留交接记录", null);
  for (const task of [t3, t5]) {
    const { graphVersion } = await call<{ graphVersion: string }>(app, "tasks.read", { id: task.id });
    await call(app, "tasks.dependencies.add", { beforeId: task.id, afterId: t4.id, expectedGraphVersion: graphVersion });
  }
  const { version } = await call<{ version: string }>(app, "tasks.read", { id: t3.id });
  await call(app, "tasks.setStatus", { id: t3.id, expectedVersion: version, status: "completed" });
  await app.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name: "任务", exact: true }).click();
  await app.getByTestId("task-nav").locator(`[data-folder-id="${a}"]`).getByTestId("task-folder-link").click();
  const row = app.getByRole("button", { name: "打开任务 " + name, exact: true });
  await expect(row).toBeVisible();
  await expect(app.getByTestId("task-nav").locator(`[data-folder-id="${a}"]`).getByTestId("task-folder-link").locator(".tasks-count")).toHaveText("3");

  const prototypeT2 = proto.locator('#task-results [data-task-id="T2"] .tasks-row-open');
  await expect(prototypeT2).toContainText(name);
  await expect(proto.locator("#task-results")).toContainText("汇总验收结果");
  await pair(proto, app, "27-a", { host: "Electron", selectedFolder: "A", child: a1, taskId: t2.id });
  await row.click();
  await prototypeT2.click();
  await expect(proto.locator("#detail-body")).toBeVisible();
  await expect(app.getByTestId("task-body").locator(".ProseMirror")).toContainText("核对任务在父分类");
  expect(await call(app, "tasks.read", { id: t2.id })).toMatchObject({ title: name, folderId: a1, tags: ["待审"] });
  await pair(proto, app, "27-t2", { host: "Electron", selected: name, taskId: t2.id, folder: "A/a1" });
});

test("A09 UX S04 紧凑字号保存及恢复默认后可撤销", async ({ desktop, page: proto }) => {
  const app = desktop.page;
  await setup(app, proto);
  await prototype(proto, "ux");
  await proto.locator("#ctl-theme").selectOption("claude");
  await proto.locator('[data-rail="settings"]').click();
  const prototypeSettings = proto.locator('.wb-pane.is-active[data-scene="settings"]');
  await prototypeSettings.getByRole("tab", { name: "紧凑", exact: true }).click();
  await enter(app, "设置");
  await app.getByTestId("settings-nav-appearance").click();
  const appearance = app.getByTestId("settings-appearance");
  await appearance.getByRole("tab", { name: "紧凑", exact: true }).click();
  for (const slider of [prototypeSettings.locator("#set-font-range"), appearance.getByRole("slider", { name: "界面字号" })]) {
    const bounds = (await slider.boundingBox())!;
    const y = bounds.y + bounds.height / 2;
    const mouse = slider.page().mouse;
    await mouse.move(bounds.x + bounds.width / 3, y);
    await mouse.down();
    try {
      await mouse.move(bounds.x + bounds.width - 1, y, { steps: 8 });
    } finally {
      await mouse.up();
    }
    await expect(slider).toHaveValue("18");
  }
  await expect.poll(async () => (await call<{ appearance: { fontSize: number } }>(app, "settings.get", {})).appearance.fontSize).toBe(18);
  await expect(proto.locator("#set-font-val")).toHaveText("18 px");
  await pair(proto, app, "ux-settings", { host: "Electron", density: "compact", fontSize: 18 });
  await button(app, "恢复默认外观").click();
  await prototypeSettings.locator("#set-reset-defaults").click();
  await expect(prototypeSettings.locator("#set-font-range")).toHaveValue("14");
  await expect(appearance.getByRole("slider", { name: "界面字号" })).toHaveValue("14");
  await expect(button(app, "撤销")).toBeVisible();
  await expect(button(proto, "撤销")).toBeVisible();
  await pair(proto, app, "ux-settings-reset", { host: "Electron", fontSize: 14, undo: true });
});

test("A09 UI P1 已填写任务的四像素键盘焦点", async ({ desktop, page: proto }) => {
  const app = desktop.page;
  await setup(app, proto, "claude", { width: 1280, height: 800 });
  await prototype(proto, "ui");
  await proto.locator("#open-demo").click();
  await proto.locator("#wide-focus").check();
  await Promise.all([proto.evaluate(() => new Promise<void>((resolve) => document.getElementById("demo")!.addEventListener("close", () => resolve(), { once: true }))), proto.locator("#demo [data-close]").click()]);
  await proto.locator("#task-title").fill("草稿");
  await proto.locator("#task-title").press("Tab");
  const left = proto.locator("#task-save");
  const right = app.getByTestId("task-quick-send").filter({ visible: true });
  await enter(app, "任务");
  const title = app.getByTestId("task-quick-title").filter({ visible: true });
  const style = await app.addStyleTag({ content: ":root { --focus-width: 4px; }" });
  try {
    await title.fill("草稿");
    await app.getByTestId("task-quick-target").filter({ visible: true }).press("Tab");
    for (const control of [left, right]) {
      await expect(control).toBeFocused();
      await expect(control).toBeEnabled();
      await expect(control).toHaveCSS("outline-width", "4px");
      expect(await control.evaluate((el) => el.matches(":focus-visible"))).toBe(true);
    }
    await pair(proto, app, "ui-task-focus", { host: "Electron", draft: "草稿", focus: "添加任务", width: 4 });
  } finally {
    await title.fill("");
    await style.evaluate((el) => el.remove());
  }
});

test("A09 #25 外部周报插件启用及邮件停用的依赖确认", async ({ desktop, page: proto }) => {
  const app = desktop.page;
  await setup(app, proto);
  await prototype(proto, "plugins");
  await button(proto, "演示设置").click();
  await proto.locator("#scenario").selectOption("deps");
  await button(proto, "载入场景").click();
  const folder = test.info().outputPath("weekly");
  await mkdir(folder);
  await writeFile(
    path.join(folder, "huhu-plugin.json"),
    JSON.stringify({
      id: "weekly",
      title: "周报汇总",
      version: "1.0.0",
      description: "按项目汇总往来邮件，生成周报草稿。",
      origin: "external",
      main: "main.mjs",
      dependsOn: ["mail"],
      defaultEnabled: false,
    }),
  );
  await writeFile(path.join(folder, "main.mjs"), "export function activate() {}\n");
  await desktop.app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, folder);
  await enter(app, "插件中心");
  await app.getByRole("tab", { name: "发现插件" }).click();
  await app.getByTestId("plugin-install-folder").click();
  await app.getByTestId("plugin-install-confirm").click();
  const detail = app.getByTestId("plugin-detail");
  await expect(detail).toContainText("周报汇总");
  await detail.getByRole("switch").click();
  await proto.getByRole("switch").click();
  const confirm = app.getByTestId("plugin-confirm");
  await expect(confirm.getByTestId("plugin-also-enable")).toContainText("邮件");
  await expect(proto.locator("dialog[open] li")).toHaveText("邮件");
  await pair(proto, app, "25-enable-dependency", { host: "Electron", plugin: "weekly", willEnable: "mail" });
  await button(proto, "确认").click();
  await confirm.getByTestId("plugin-dependency-confirm").click();
  await app.getByRole("tab", { name: /^内置/ }).click();
  await app.locator('[data-plugin="mail"][data-testid="plugin-row"]').click();
  await expect(detail.getByRole("switch")).toBeChecked();
  await detail.getByRole("switch").click();
  await proto.locator('[data-action="origin-builtin"]:visible').click();
  await button(proto, "邮件").click();
  await proto.getByRole("switch").click();
  await expect(proto.locator("dialog[open] li")).toHaveText("周报汇总");
  await expect(confirm.getByTestId("plugin-also-disable")).toContainText("周报汇总");
  await pair(proto, app, "25-disable-dependency", { host: "Electron", plugin: "mail", affected: "weekly" });
  await confirm.getByRole("button", { name: "取消" }).click();
});

for (const mobile of [false, true]) {
  test(`A09 UI P2 ${mobile ? "390px 邮件阅读与返回" : "桌面拖动联系人栏"}`, async ({ desktop, browser, page: proto }) => {
    const owner = desktop.page;
    const size = mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 };
    await setup(owner, proto, "claude", size);
    await prototype(proto, "ui");
    const subject = "资料库里的参考笔记";
    const body = "参考笔记已补全，读完可以直接在工作记录里留下想法。";
    const encoded = (text: string) => "=?UTF-8?B?" + Buffer.from(text).toString("base64") + "?=";
    const imap = await openImapFixture({
      message: {
        uid: 1,
        uidValidity: 42,
        subject,
        source: [
          `From: ${encoded("陈意")} <sender@example.test>`,
          "To: demo@example.test",
          "Subject: " + encoded(subject),
          "Date: Sun, 01 Nov 2026 10:00:00 GMT",
          "Content-Type: text/plain; charset=utf-8",
          "Content-Transfer-Encoding: base64",
          "",
          Buffer.from(body).toString("base64"),
        ].join("\r\n"),
      },
    });
    const app = mobile ? await browser.newPage({ viewport: size, hasTouch: true, isMobile: true }) : owner;
    try {
      await call(owner, "plugins.setEnabled", { id: "mail", enabled: true });
      const endpoint = { host: "127.0.0.1", port: imap.port, security: "none" };
      const { setupId } = await call<{ setupId: string }>(owner, "mail.accounts.testConnection", {
        settings: { provider: "custom_imap", email: "demo@example.test", label: "演示邮件", auth: "password", imap: endpoint, smtpEnabled: false, smtp: endpoint },
        password: "fixture-loopback-password",
      });
      const { accountId } = await call<{ accountId: string }>(owner, "mail.accounts.save", { setupId, folders: ["INBOX"] });
      await call(owner, "mail.sync.refresh", { accountId, folder: "INBOX", requestId: randomUUID() });
      if (mobile) {
        const url = new URL((await createWebAccess(owner, await startLocalHost(owner), "邮件手机验收")).link);
        url.pathname = "/mail";
        await connectWebWorkbench(app, url.href);
        await button(app, "切换邮箱").click();
        await app.getByRole("dialog", { name: "邮箱账号" }).getByRole("button", { name: "演示邮件", exact: true }).click();
      } else {
        await enter(app, "邮件");
        await app.getByRole("complementary", { name: "邮箱账号" }).getByRole("button", { name: "演示邮件", exact: true }).click();
      }
      await proto.locator("#nav-mail").click();
      const contact = app.getByTestId("mail-conversation-row").filter({ hasText: subject });
      await contact.click();
      await app.getByRole("region", { name: "往来邮件" }).getByRole("button", { name: subject, exact: true }).click();
      const reader = app.getByRole("region", { name: "邮件阅读" });
      await expect(reader).toContainText(body);
      await expect(reader.getByRole("status").filter({ hasText: "已读 · 服务器已确认" })).toBeVisible();
      const person = proto.locator("#people").getByText("陈意", { exact: true });
      await person.click();
      await proto.locator("#mail-action").click();
      await expect(proto.locator("#mail-action")).toHaveText("标为未读");
      await expect(proto.locator("#mail-body")).toHaveText(body);
      const participant = app.getByRole("group", { name: "公开参与者" }).getByText("sender@example.test", { exact: true });
      await expect(participant).toBeVisible();
      const lines = await participant.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return new Set(Array.from(range.getClientRects(), (rect) => rect.top)).size;
      });
      expect(lines, "当前详情栏能单行显示这条参与者地址").toBe(1);
      const state = { host: mobile ? "Chromium H5" : "Electron", subject, contact: "陈意", read: true };
      if (mobile) {
        await pair(proto, app, "ui-mail-detail", state);
        await proto.locator("#mail-back").click();
        await app.getByTestId("mail-pane-back").click();
        await expect(contact).toBeFocused();
        await expect(person).toBeFocused();
        await pair(proto, app, "ui-mail-back", state);
      } else {
        for (const [p, separator] of [
          [proto, proto.locator("#separator")],
          [app, app.getByRole("separator", { name: "调整联系人栏宽度" })],
        ] as const) {
          const width = Number(await separator.getAttribute("aria-valuenow"));
          const box = (await separator.boundingBox())!;
          const x = box.x + box.width / 2;
          const y = box.y + box.height / 2;
          await p.mouse.move(x, y);
          await p.mouse.down();
          try {
            await p.mouse.move(x + 248 - width, y, { steps: 5 });
          } finally {
            await p.mouse.up();
          }
          await expect(separator).toHaveAttribute("aria-valuenow", "248");
        }
        await pair(proto, app, "ui-mail-width", { ...state, width: 248 });
      }
    } finally {
      try {
        if (mobile) await app.close();
      } finally {
        await imap.close();
      }
    }
  });
}

async function darkPrototype(proto: Page) {
  await proto.locator("#open-demo").click();
  await proto.locator("#demo-mode").selectOption("dark");
  await proto.locator("#demo [data-close]").click();
}

test("A09 UI P3 暗色下回访工作记录草稿", async ({ desktop, page: proto }) => {
  const app = desktop.page;
  await setup(app, proto, "claude", { width: 1280, height: 800 });
  await prototype(proto, "ui");
  await proto.locator("#nav-notes").click();
  const draft = "核对议程，并整理本周需要跟进的事项。";
  await proto.locator("#note-text").fill(draft);
  await proto.locator("#nav-tasks").click();
  await darkPrototype(proto);
  await proto.locator("#nav-notes").click();
  await expect(proto.locator("#note-text")).toHaveValue(draft);
  await call(app, "settings.update", { patch: { editor: { autosave: false } } });
  const note = await call<{ path: string }>(app, "notes.create", { name: "工作记录" });
  await enter(app, "知识库");
  await treeSettled(app);
  await treeItem(app, "工作记录").click();
  const editor = app.getByTestId("markdown-editor").locator(".ProseMirror");
  await editor.fill(draft);
  try {
    await app.getByTestId("theme-toggle").click();
    await enter(app, "任务");
    await enter(app, "知识库");
    await expect(editor).toHaveText(draft);
    const saved = await call<{ text: string }>(app, "notes.read", { path: note.path });
    expect(saved.text).not.toContain(draft);
    await pair(proto, app, "ui-notes-draft", { host: "Electron", note: note.path, draft, saved: false });
  } finally {
    await enter(app, "知识库");
    if (await editor.isVisible()) await editor.press("ControlOrMeta+s");
  }
});

test("A09 UI P3 暗色下回访活动终端和原输出", async ({ desktop, page: proto }) => {
  const app = desktop.page;
  await setup(app, proto, "claude", { width: 1280, height: 800 });
  await prototype(proto, "ui");
  await proto.locator("#nav-terminal").click();
  await proto.locator("#terminal-add").click();
  await proto.locator("#nav-tasks").click();
  await darkPrototype(proto);
  await proto.locator("#nav-terminal").click();
  const message = "已收到示例消息";
  await expect(proto.locator("#terminal-log")).toContainText(message);
  await call(app, "plugins.setEnabled", { id: "homecli", enabled: true });
  await enter(app, "HomeCLI");
  await button(app, "新建会话").click();
  const menu = app.getByRole("dialog", { name: "新建会话" });
  await menu.getByRole("radio", { name: "Shell", exact: true }).check();
  await menu.getByRole("button", { name: "启动会话", exact: true }).click();
  const pane = app.getByTestId("workspace-pane");
  await expect(pane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
  const sessionId = await pane.getAttribute("data-session-id");
  expect(sessionId).toBeTruthy();
  const input = pane.locator(".xterm-helper-textarea");
  const escaped = Array.from(Buffer.from(message), (byte) => "\\" + byte.toString(8).padStart(3, "0")).join("");
  const command = process.platform === "win32" ? `[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(message).toString("base64")}'))` : "printf '" + escaped + "\\n'";
  await input.pressSequentially(command);
  await input.press("Enter");
  await expect(pane.locator(".xterm-rows")).toContainText(message);
  await app.getByTestId("theme-toggle").click();
  await enter(app, "任务");
  await enter(app, "HomeCLI");
  await expect(pane).toHaveAttribute("data-session-id", sessionId!);
  await expect(pane.locator(".xterm-rows")).toContainText(message);
  await pair(proto, app, "ui-terminal", { host: "Electron", sessionId, message });
});

test("A09 UI P4 四类作者规则的签收样例", async ({ page: proto }) => {
  await proto.setViewportSize({ width: 1280, height: 800 });
  await prototype(proto, "ui");
  await proto.locator("#open-demo").click();
  for (const [rule, outcome] of [
    ["button", "拦截"],
    ["chart", "通过"],
    ["shell", "拦截"],
    ["grid", "通过"],
  ] as const) {
    await proto.locator("#rule").selectOption(rule);
    await expect(proto.locator("#rule-result")).toContainText(outcome);
    await screen(proto, "ui-rule-" + rule + ".prototype.png");
  }
});

test("A09 UI P3 第四季度报表在暗色下查看十二月结余", async ({ desktop, page: proto }) => {
  const app = desktop.page;
  await setup(app, proto, "claude", { width: 1280, height: 800 });
  await prototype(proto, "ui");
  await proto.locator("#nav-ledger").click();
  await proto.getByRole("button", { name: "十二月", exact: true }).click();
  await darkPrototype(proto);
  await expect(proto.locator("#report-selection")).toHaveText("十二月结余 ¥8,000");
  await call(app, "plugins.setEnabled", { id: "ledger", enabled: true });
  const { id: bookId } = await call<{ id: string }>(app, "ledger.books.create", { name: "第四季度收支", defaultCurrency: "CNY", firstAccount: { name: "现金" } });
  for (const [month, income, expense] of [
    ["10", "1280000", "610000"],
    ["11", "1460000", "740000"],
    ["12", "1720000", "920000"],
  ] as const) {
    for (const [type, amountMinor] of [
      ["income", income],
      ["expense", expense],
    ] as const) {
      const { book, accounts } = await call<{ book: { revision: string }; accounts: { id: string }[] }>(app, "ledger.accounts.list", { bookId });
      await call(app, "ledger.records.create", {
        bookId,
        expectedRevision: book.revision,
        intentKey: randomUUID(),
        title: month + "月" + (type === "income" ? "收入" : "支出"),
        record: { type, accountId: accounts[0]!.id, currency: "CNY", amountMinor, occurredAt: "2026-" + month + "-05T04:00:00Z", categoryId: null, tagIds: [], payee: null, memo: null, attachmentIds: [] },
      });
    }
  }
  await enter(app, "账本");
  await app.getByTestId("ledger-nav-reports").click();
  const dates = app.getByRole("search", { name: "筛选报表" }).locator(".hu-date-segments");
  await fillDate(dates.first(), "2026-10-01");
  await fillDate(dates.last(), "2026-12-31");
  await expectDate(dates.first(), "2026-10-01");
  await expectDate(dates.last(), "2026-12-31");
  await app.getByTestId("theme-toggle").click();
  await expect(app.locator("html")).toHaveAttribute("data-mode", "dark");
  const trend = app.getByTestId("ledger-chart-monthly-trend").locator("canvas").first();
  await expect(trend).toBeVisible();
  await trend.scrollIntoViewIfNeeded();
  await expect(trend).toBeInViewport();
  // The legend and axes appear before ECharts finishes drawing the monthly series.
  await expect
    .poll(
      () =>
        trend.evaluate((node: HTMLCanvasElement) => {
          const context = node.getContext("2d")!;
          const palette = document.createElement("canvas").getContext("2d")!;
          const styles = getComputedStyle(node);
          const colors = ["--success-text", "--danger-text"].map((token) => {
            palette.fillStyle = styles.getPropertyValue(token).trim();
            palette.fillRect(0, 0, 1, 1);
            return palette.getImageData(0, 0, 1, 1).data.slice(0, 3);
          });
          const pixels = context.getImageData(Math.floor(node.width * 0.7), 0, Math.ceil(node.width * 0.1), Math.floor(node.height * 0.75)).data;
          return colors.every((color) => {
            for (let i = 0; i < pixels.length; i += 4) {
              if (pixels[i] === color[0] && pixels[i + 1] === color[1] && pixels[i + 2] === color[2] && pixels[i + 3] === 255) return true;
            }
            return false;
          });
        }),
      "趋势图的收入与支出折线已画至季度末",
    )
    .toBe(true);
  await pair(proto, app, "ui-ledger-quarter", { period: "2026-Q4", currency: "CNY", monthlyNet: [6700, 7200, 8000] });
  await app.getByText("月度趋势数据", { exact: true }).filter({ visible: true }).first().click();
  const net = app.getByRole("button", { name: "2026-12 结余 CNY 8000.00", exact: true });
  await net.click();
  const drill = app.getByRole("dialog", { name: "2026-12 结余明细" });
  for (const name of ["12月收入", "12月支出"]) await expect(drill.getByRole("rowheader", { name, exact: true })).toBeVisible();
  await screen(proto, "ui-ledger.prototype.png");
  await screen(app, "ui-ledger.product.png");
  await writeFile(test.info().outputPath("ui-ledger.json"), JSON.stringify({ bookId, period: "2026-Q4", month: "2026-12", currency: "CNY", net: "8000.00", disposition: "原型在表内选中月份，产品打开结余明细弹窗，保留独立原图" }, null, 2));
});

test("A09 UI P1 邮件已读与应用外观的原型键盘焦点", async ({ page: proto }) => {
  await proto.setViewportSize({ width: 1280, height: 800 });
  await prototype(proto, "ui");
  await proto.locator("#open-demo").click();
  await proto.locator("#wide-focus").check();
  await proto.locator("#demo [data-close]").click();
  for (const [module, id] of [
    ["mail", "mail-action"],
    ["settings", "appearance-save"],
  ] as const) {
    await proto.locator("#nav-" + module).click();
    const action = proto.locator("#" + id);
    await action.focus();
    await action.press("Shift+Tab");
    await proto.keyboard.press("Tab");
    await expect(action).toBeFocused();
    await expect(action).toHaveCSS("outline-width", "4px");
    expect(await action.evaluate((el) => el.matches(":focus-visible"))).toBe(true);
    await screen(proto, "ui-focus-" + module + ".prototype.png");
  }
});
