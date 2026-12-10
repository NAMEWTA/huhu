import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { calendarTrigger, dateSegment, fillDate } from "../helpers/date-fields.js";
/* oxlint-disable typescript/no-explicit-any */
import { _electron as electron, chromium, expect, test, type Browser, type ElectronApplication, type Page } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempDisposableSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PlanMutationResultSchema, TASK_AUTOMATION_ACTIONS, type PlanRef, type TaskDto } from "../../../packages/contracts/src/index.js";
import type { TaskDispatchView } from "../../../plugins/tasks/src/engine/dispatch-store.js";
import { openApp, rmTree, root, USER_DATA_ARG, withPluginChoices } from "../helpers/launch.js";
import { candidateHostHc } from "../helpers/candidate-package.js";
import { openAgentHistory } from "../helpers/homecli-tools.js";
import type { PendingCapture } from "../helpers/inbox-task.js";
import { withTaskCodex } from "../helpers/task-codex.js";
import { treeFileRows, treeFolder, treeItem, treeMenu, treeSettled } from "../helpers/tree.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";

/** 验收补充：每条用真实桌面应用走一遍可观察行为（ACC-WB-05 / ACC-KN-09 / ACC-AG-11）。 */
type Call = (capability: string, input?: unknown, intentKey?: string) => Promise<{ ok: boolean; data?: any; error?: { code: string } }>;

async function caller(page: Page): Promise<Call> {
  const ep = await page.evaluate(() => window.huhuHost.engine());
  return (capability, input = {}, intentKey) =>
    page.evaluate(
      async ([e, cap, inp, intentKey]) => {
        const r = await fetch(`${e.baseUrl}/api/v1/call`, {
          method: "POST",
          headers: { authorization: `Bearer ${e.host.token}`, "content-type": "application/json" },
          body: JSON.stringify({ capability: cap, input: inp, requestId: crypto.randomUUID(), idempotencyKey: intentKey ?? crypto.randomUUID(), intentKey }),
        });
        return r.json();
      },
      [ep, capability, input, intentKey] as const,
    );
}

type CapabilityFixtureWindow = Window & { huhuCapabilityFixture?: { original: string[]; delivered: string[] } };

async function hideCapability(page: Page, unavailable: string) {
  const endpoint = await page.evaluate(() => window.huhuHost.engine());
  await page.addInitScript(
    ({ url, unavailable }) => {
      const originalFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const response = await originalFetch(input, init);
        if ((input !== url && input !== `${url}?view=names`) || (init?.method ?? "GET").toUpperCase() !== "GET" || !new Headers(init?.headers).get("authorization")?.startsWith("Bearer ") || !response.ok) return response;
        const readJson = response.json.bind(response);
        response.json = async () => {
          const original = (await readJson()) as { name: string }[];
          const delivered = original.filter(({ name }) => name !== unavailable);
          (window as CapabilityFixtureWindow).huhuCapabilityFixture = { original: original.map(({ name }) => name), delivered: delivered.map(({ name }) => name) };
          return delivered;
        };
        return response;
      };
    },
    { url: `${endpoint.baseUrl}/api/v1/capabilities`, unavailable },
  );
  return () => page.evaluate(() => (window as CapabilityFixtureWindow).huhuCapabilityFixture);
}

test("ACC-WB-05 首页“我的任务”勾选：待推进任务数减少，任务进入已完成", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const t = await call("tasks.create", { title: "首页勾选", body: "", due: null, type: "human", tags: [] });
    expect(t.ok).toBe(true);
    await page.reload(); // 首页数据在挂载时取：重新载入后一定包含刚创建的任务（CI 上事件刷新的时机不稳）
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const open = page.getByTestId("card-open");
    await expect(open).toContainText("1");
    await page.getByTestId("card-tasks").getByRole("button", { name: "完成任务 首页勾选" }).click();
    await expect(open).toContainText("0");
    await expect(page.getByTestId("card-tasks").getByText("首页勾选")).toHaveCount(0);
    const list = await call("tasks.list", { category: "completed" });
    expect((list.data as { title: string }[]).map((x) => x.title)).toContain("首页勾选");
  } finally {
    await close();
  }
});

test("W05-W06 旧看板任务卡保留独立筛选、时区与布局，冲突后重读任务", async () => {
  const legacy = {
    schemaVersion: 1,
    boardId: "home",
    revision: "legacy",
    updatedAt: null,
    instances: [
      { instanceId: "all-tasks", widgetType: "widget:kernel:tasks", title: "全部工作", hidden: false, config: {} },
      { instanceId: "today-tasks", widgetType: "widget:kernel:tasks", title: "当地今日", hidden: false, config: { filter: "today" } },
    ],
    layout: [
      { instanceId: "all-tasks", x: 0, y: 0, w: 3, h: 3 },
      { instanceId: "today-tasks", x: 3, y: 0, w: 3, h: 3 },
    ],
  };
  const legacyBytes = JSON.stringify(legacy);
  const { page, vault, close } = await openApp({}, (root) => {
    mkdirSync(path.join(root, ".huhu/home"), { recursive: true });
    writeFileSync(path.join(root, ".huhu/home/widgets.json"), legacyBytes);
  });
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const now = new Date();
    const calendarDate = (zone: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short" }).format(now);
    const west = "Pacific/Pago_Pago";
    const east = "Pacific/Kiritimati";
    expect(calendarDate(east)).not.toBe(calendarDate(west));
    expect((await call("settings.update", { patch: { dateTime: { zone: east } } })).ok).toBe(true);
    const create = async (title: string, due: string) => {
      const task = await call("tasks.create", { title, due, body: "", type: "human", tags: [] });
      expect(task.ok).toBe(true);
      return task.data as { id: string; version: string };
    };
    const eastTask = await create("东侧日期任务", calendarDate(east));
    const westTask = await create("西侧日期任务", calendarDate(west));
    await page.reload();
    const all = page.locator('[data-instance-id="all-tasks"]');
    const today = page.locator('[data-instance-id="today-tasks"]');
    await expect(page.getByRole("tablist", { name: "工作台页面" })).toHaveCount(0);
    await expect(all.getByText("2", { exact: true })).toBeVisible();
    await expect(today.getByText("1", { exact: true })).toBeVisible();
    await expect(today.getByText("东侧日期任务", { exact: true })).toBeVisible();
    await expect(today.getByText("西侧日期任务", { exact: true })).toHaveCount(0);
    await all.getByRole("tab", { name: "今天" }).click();
    await expect(all.getByText("西侧日期任务", { exact: true })).toHaveCount(0);
    await all.getByRole("tab", { name: "全部" }).click();
    await expect(today.getByText("西侧日期任务", { exact: true })).toHaveCount(0);

    const endpoint = await page.evaluate(() => window.huhuHost.engine());
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().postDataJSON()?.capability !== "tasks.setStatus") return route.continue();
      const response = await route.fetch({
        headers: { authorization: `Bearer ${endpoint.host.token}`, "content-type": "application/json" },
        postData: { capability: "tasks.update", input: { id: eastTask.id, expectedVersion: eastTask.version, patch: { tags: ["已核对"] } }, requestId: "task-concurrent-edit", idempotencyKey: "task-concurrent-edit" },
      });
      expect(await response.json()).toMatchObject({ ok: true });
      await route.continue();
    });
    const complete = today.getByRole("button", { name: "完成任务 东侧日期任务" });
    await complete.click();
    await expect(today.getByRole("alert")).toContainText("任务已被修改");
    await expect(all.getByRole("alert")).toHaveCount(0);
    await page.unroute("**/api/v1/call");
    await complete.click();
    await expect(today.getByText("今天没有待办任务")).toBeVisible();
    await expect(all.getByText("西侧日期任务", { exact: true })).toBeVisible();
    expect((await call("tasks.list", { category: "completed" })).data).toEqual([expect.objectContaining({ id: eastTask.id, status: "completed" })]);
    const savedPath = path.join(vault, ".huhu/home/widgets.json");
    expect(readFileSync(savedPath, "utf8")).toBe(legacyBytes);

    await page.getByTestId("home-customize").click();
    await all.getByRole("button", { name: "设置 全部工作", exact: true }).click();
    const cardSettings = page.getByRole("dialog").filter({ has: page.getByRole("textbox", { name: "卡片标题" }) });
    const title = cardSettings.getByRole("textbox", { name: "卡片标题" });
    await title.fill("两张任务卡");
    await title.press("Escape");
    await expect(cardSettings).toBeHidden();
    await page.getByTestId("home-dashboard-save").click();
    await expect(page.getByTestId("home-dashboard").getByRole("status")).toContainText("布局已保存");
    const saved = JSON.parse(readFileSync(savedPath, "utf8"));
    expect(saved.instances).toEqual(legacy.instances.map((instance, index) => ({ ...instance, widgetType: "widget:tasks:tasks", title: index === 0 ? "两张任务卡" : instance.title })));
    expect(saved.layout).toEqual(legacy.layout);

    await expect(all.getByRole("button", { name: "完成任务 西侧日期任务" })).toBeEnabled();
    const capabilityDelivery = await hideCapability(page, "tasks.setStatus");
    const writes: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url() === `${endpoint.baseUrl}/api/v1/call` && request.postDataJSON()?.capability === "tasks.setStatus") writes.push(request.url());
    });
    await page.reload();
    const openWest = all.getByRole("button", { name: "打开任务 西侧日期任务" });
    const completeWest = all.getByRole("button", { name: "完成任务 西侧日期任务" });
    await expect(openWest).toBeEnabled();
    await expect(completeWest).toBeDisabled();
    const delivery = await capabilityDelivery();
    expect(delivery?.original).toContain("tasks.setStatus");
    expect(delivery?.delivered).toContain("tasks.list");
    expect(delivery?.delivered).not.toContain("tasks.setStatus");
    await completeWest.click({ force: true });
    await openWest.click();
    await expect(page.getByTestId("detail-title")).toHaveText("西侧日期任务");
    expect(writes).toEqual([]);
    expect(await call("tasks.read", { id: westTask.id })).toMatchObject({ ok: true, data: { version: westTask.version, status: "open" } });
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    const cancel = page.getByRole("button", { name: "取消编辑", exact: true });
    if (await cancel.isVisible()) await cancel.click();
    await close();
  }
});

test("W05-W06 最近笔记定位文件，失效与撤权在单卡内恢复", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const first = await call("notes.create", { name: "先前笔记", folder: "样例" });
    const target = await call("notes.create", { name: "最近修改笔记", folder: "样例" });
    expect(first.ok && target.ok).toBe(true);
    const note = await call("notes.read", { path: target.data.path });
    expect((await call("notes.save", { path: target.data.path, text: "# 最近修改笔记\n\n目标正文", expectedVersion: note.data.version })).ok).toBe(true);
    await page.reload();
    const recent = page.getByTestId("card-recent");
    const openNote = recent.getByRole("button", { name: "最近修改笔记", exact: true });
    await expect(recent.getByText("最近修改笔记 目标正文")).toBeVisible();
    let errorCode = "NOT_FOUND";
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON();
      if (errorCode && request?.capability === "notes.read" && request.input.path === target.data.path) {
        await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, json: { ok: false, error: { code: errorCode, message: "无法读取目标" } } });
      } else await route.continue();
    });
    await openNote.click();
    await expect(recent.getByRole("alert")).toContainText("无法打开「最近修改笔记」");
    await expect(page.getByTestId("card-focus")).toBeVisible();
    errorCode = "PERMISSION_DENIED";
    await openNote.click();
    await expect(recent.getByRole("alert")).toContainText("无法读取目标");
    errorCode = "";
    await openNote.click();
    const documents = page.getByTestId("document-tab");
    await expect(documents.and(page.getByRole("tab", { name: "最近修改笔记", exact: true }))).toHaveAttribute("aria-selected", "true");
    await expect(documents.and(page.getByRole("tab", { name: "先前笔记", exact: true }))).toHaveCount(0);
    await expect(page.getByTestId("markdown-editor")).toContainText("目标正文");
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await close();
  }
});

test("W05-W06 待处理捕获可定位，插件重新启用后恢复旧实例", async () => {
  const { page, vault, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const capture = async (title: string) => {
      const response = await call("inbox.capture", { title, body: title });
      expect(response.ok).toBe(true);
      return response.data.id as string;
    };
    const chosen = await capture("要打开的捕获");
    const remaining = await capture("另一条待处理");
    const processed = await capture("已处理的捕获");
    expect((await call("inbox.convert", { id: processed, target: "note", fields: { name: "整理出的笔记" } })).ok).toBe(true);
    const board = (await call("home.dashboard.get")).data.board;
    const layout = [...board.layout, { instanceId: "existing-capture", x: 3, y: 5, w: 3, h: 3 }];
    const instances = [...board.instances, { instanceId: "existing-capture", widgetType: "widget:kernel:inbox", title: "要整理", config: {}, hidden: false }];
    const saved = await call("home.dashboard.update", { baseRevision: board.revision, instances, layout });
    expect(saved.data.board.instances.at(-1)).toMatchObject({ instanceId: "existing-capture", widgetType: "widget:inbox:inbox", title: "要整理" });
    const filename = path.join(vault, ".huhu/home/widgets.json");
    const before = readFileSync(filename);
    let inboxReads = 0;
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON();
      if (request?.capability === "inbox.list" && request.input.status === "pending") inboxReads++;
      await route.continue();
    });
    await page.reload();
    const card = page.getByTestId("card-inbox-list");
    await expect(card.getByText("2", { exact: true })).toBeVisible();
    await expect(card.getByText("已处理的捕获", { exact: true })).toHaveCount(0);
    const home = page.getByRole("button", { name: "工作台", exact: true }).first();
    await card.getByRole("button", { name: "打开收件 另一条待处理" }).click();
    await expect(page.getByTestId("inbox-module").getByRole("heading", { name: "另一条待处理" })).toBeVisible();
    await home.click();
    await card.getByRole("button", { name: "打开收件 要打开的捕获" }).click();
    await expect(page.getByTestId("inbox-module").getByRole("heading", { name: "要打开的捕获" })).toBeVisible();
    expect((await call("inbox.dismiss", { id: chosen })).ok).toBe(true);
    await home.click();
    await expect(card.getByText("1", { exact: true })).toBeVisible();
    await expect(card.getByText("另一条待处理", { exact: true })).toBeVisible();
    const readCount = inboxReads;
    expect((await call("plugins.setEnabled", { id: "inbox", enabled: false })).ok).toBe(true);
    await page.reload();
    const tile = page.locator('[data-instance-id="existing-capture"]');
    await expect(tile).toContainText("卡片所需的插件已停用");
    await expect(card).toHaveCount(0);
    expect(inboxReads).toBe(readCount);
    expect((await call("plugins.setEnabled", { id: "inbox", enabled: true })).ok).toBe(true);
    await expect(card.getByText("另一条待处理", { exact: true })).toBeVisible();
    expect(inboxReads).toBeGreaterThan(readCount);
    expect((await call("inbox.dismiss", { id: remaining })).ok).toBe(true);
    await expect(card.getByText("收件箱已清空")).toBeVisible();
    expect(readFileSync(filename)).toEqual(before);
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await close();
  }
});

test("W05-W06 Agent 入口随插件启停，最近活动在看板内筛选", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    expect((await call("notes.create", { name: "活动笔记", folder: "样例" })).ok).toBe(true);
    expect((await call("inbox.capture", { title: "活动捕获", body: "样例" })).ok).toBe(true);
    await page.getByTestId("home-customize").click();
    for (const name of ["HomeCLI", "最近活动"]) {
      await page.getByRole("button", { name: "添加卡片", exact: true }).click();
      await page.getByRole("button", { name: `添加 ${name}`, exact: true }).click();
    }
    await page.getByTestId("home-dashboard-save").click();
    const activity = page.getByTestId("card-activity");
    const events = await call("health.events", { limit: 100 });
    expect(events.data.modules).toEqual(expect.arrayContaining(["笔记", "收件箱"]));
    const filter = activity.getByRole("combobox", { name: "按来源筛选" });
    await filter.selectOption("笔记");
    await expect(activity.locator(".shell-activity-row")).toHaveCount(events.data.events.filter(({ module }: { module: string }) => module === "笔记").length);
    await filter.selectOption("");
    await expect(activity.locator(".shell-activity-row")).toHaveCount(events.data.events.length);
    const agent = page.getByTestId("card-homecli-entry");
    await expect(agent.getByRole("button", { name: "管理 CLI 会话" })).toBeVisible();
    await expect(agent.getByTestId("core-status")).toHaveCount(0);
    await agent.getByRole("button", { name: "管理 CLI 会话" }).click();
    await expect(page.getByTestId("homecli-module")).toBeVisible();
    await expect(page.getByTestId("workspace-tab").filter({ hasNotText: "空分栏" })).toHaveCount(0);
    await page.getByRole("button", { name: "工作台", exact: true }).first().click();
    expect((await call("plugins.setEnabled", { id: "homecli", enabled: false })).ok).toBe(true);
    await expect(agent).toHaveCount(0);
    await expect(activity).toBeVisible();
    expect((await call("plugins.setEnabled", { id: "homecli", enabled: true })).ok).toBe(true);
    await expect(agent.getByRole("button", { name: "管理 CLI 会话" })).toBeVisible();
    const capabilityDelivery = await hideCapability(page, "homecli.runtime.coreStatus");
    await page.reload();
    await expect(page.getByTestId("home-dashboard")).toContainText("当前连接没有卡片所需的读取权限", { timeout: 20_000 });
    const delivery = await capabilityDelivery();
    expect(delivery?.original).toContain("homecli.runtime.coreStatus");
    expect(delivery?.delivered).not.toContain("homecli.runtime.coreStatus");
    await expect(agent).toHaveCount(0);
    await expect(activity).toBeVisible();
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    const cancel = page.getByRole("button", { name: "取消编辑", exact: true });
    if (await cancel.isVisible()) await cancel.click();
    await close();
  }
});

test("ACC-KN-09 阅读模式：<script> 与 javascript: 链接不会执行，也不会成为可点击链接", async () => {
  const { page, vault, close } = await openApp();
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(`${vault}/危险.md`, '# 危险\n\n<script>window.__pwned = 1</script>\n\n[点我](javascript:window.__pwned=2)\n\n<img src=x onerror="window.__pwned=3">\n');
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeItem(page, "危险").click();
    await page.getByRole("tab", { name: "阅读" }).click();
    const pane = page.getByTestId("notes-reading-pane");
    await expect(pane).toContainText("危险");
    expect(await pane.locator("script").count()).toBe(0);
    expect(await pane.locator('a[href^="javascript:" i]').count()).toBe(0);
    expect(await pane.locator("[onerror]").count()).toBe(0);
    await pane
      .getByText("点我")
      .click({ trial: false })
      .catch(() => undefined);
    expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  } finally {
    await close();
  }
});

test("ACC-AG-11 本机没有任何受支持 CLI：新建会话默认选中 Shell，未安装的智能体不可启动", async () => {
  const core = await candidateHostHc();
  if (!core) throw new Error("验收 Shell 回退需要宿主 Herdr Core，请配置 HUHU_HOMECLI_HC_BIN");
  using home = mkdtempDisposableSync(path.join(tmpdir(), "huhu-nohome-"));
  // Keep the runtime available while hiding agent CLIs. Electron still needs the system profile on Windows.
  const { page, close } = await openApp(
    {
      HUHU_HOMECLI_HC_BIN: core,
      PATH: path.join(home.path, "bin"),
      ...(process.platform !== "win32" && { HOME: home.path, USERPROFILE: home.path }),
    },
    withPluginChoices({ homecli: true }),
  );
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByRole("button", { name: "新建会话" }).first().click();
    const menu = page.getByRole("dialog", { name: "新建会话" });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("radio", { name: "Shell", exact: true })).toBeChecked();
    await expect(menu.getByRole("button", { name: "启动会话", exact: true })).toBeEnabled();
    await expect(menu.getByRole("radio", { name: /Claude Code.*未安装/u })).toBeDisabled();
    await menu.getByText("启动选项", { exact: true }).click();
    await expect(menu.getByRole("button", { name: "智能体设置…", exact: true })).toBeVisible();
  } finally {
    await close();
  }
});

test("ACC-SY-03 取消诊断：显示“已取消”，在途结果迟到也不会变成当前结果", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    // 让 health.run 的响应延迟，才能在它返回前点取消
    await page.evaluate(() => {
      const orig = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const body = typeof init?.body === "string" ? init.body : "";
        const res = await orig(input, init);
        if (body.includes('"health.run"')) await new Promise((r) => setTimeout(r, 2500));
        return res;
      };
    });
    await page.getByRole("button", { name: "健康中心" }).first().click();
    await page.getByTestId("health-run").click();
    await expect(page.getByTestId("health-overall")).toHaveText("正在检查资料库…");
    await page.getByTestId("health-run").click(); // 取消
    await expect(page.getByTestId("health-overall")).toHaveText("已取消");
    await expect(page.getByTestId("health-check").first()).toHaveAttribute("data-status", "unchecked");
    await page.waitForTimeout(3200); // 在途响应此时已返回
    await expect(page.getByTestId("health-overall")).toHaveText("已取消");
    await expect(page.getByText("检查已取消，之前的结果不再有效。")).toBeVisible();
  } finally {
    await close();
  }
});

test("ACC-TK-11 接下来勾选后进入已完成历史，重开回到接下来", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const { data: task } = await call("tasks.create", { title: "核对两态转换" });
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    const row = page.locator(`.tasks-views > [data-layer="active"] [data-testid="task-row"][data-task-id="${task.id}"]`);
    await row.getByTestId("task-status").click();
    await expect(row).toHaveCount(0, { timeout: 10_000 });
    await page.getByTestId("task-nav-completed").click();
    await expect(row.getByTestId("task-status")).toHaveAccessibleName("重新打开 核对两态转换");
    await row.getByTestId("task-status").click();
    await expect(row).toHaveCount(0);
    await page.getByTestId("task-nav-next").click();
    await expect(row.getByTestId("task-status")).toHaveAttribute("data-status", "open");
    expect((await call("tasks.read", { id: task.id })).data).toMatchObject({ id: task.id, status: "open", completedAt: null });
  } finally {
    await close();
  }
});

test("ACC-TK-06 任务内容里输入 @ 引用 Vault 文件夹：补全列出匹配项，选中后插入 [[相对路径/]]", async () => {
  const { page, vault, close } = await openApp();
  try {
    const fs = await import("node:fs");
    fs.mkdirSync(`${vault}/Research`);
    fs.writeFileSync(`${vault}/Research/资料.md`, "# 资料\n");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    await page.getByTestId("task-new").click();
    await page.getByLabel("任务名称").fill("引用资料");
    const body = page.getByTestId("task-body").locator(".ProseMirror");
    await body.click();
    await page.keyboard.type("参考 @Resea");
    await expect(page.getByTestId("editor-ref-menu")).toContainText("Research");
    await page.keyboard.press("Enter");
    await expect(body).toContainText("Research/"); // 选中后插入 wikiLink 节点（芯片显示目标），保存后序列化为 [[Research/]]
    await page.getByTestId("task-save").click();
    await expect(page.getByTestId("detail-references")).toContainText("Research");
  } finally {
    await close();
  }
});

test("ACC-WB-03 切换资料库时有未保存修改：选“保留草稿并切换”，B 中看不到 A 的数据，回到 A 提示恢复草稿且内容一致", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "huhu-wb03-"));
  const A = path.join(base, "甲库");
  const B = path.join(base, "乙库");
  mkdirSync(A);
  mkdirSync(B);
  const env = { ...process.env } as Record<string, string>;
  delete env["HUHU_VAULT"];
  const app: ElectronApplication = await electron.launch({ args: [root, "--no-sandbox", USER_DATA_ARG], env });
  const pick = (...paths: string[]) =>
    app.evaluate(({ dialog }, queue) => {
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [queue.shift() ?? ""] })) as typeof dialog.showOpenDialog;
    }, paths);
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20_000 });
    await pick(A);
    await page.getByTestId("vault-new").click();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    // 手动保存模式，才会有“未保存的修改”
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-editor").click();
    await page.getByRole("switch", { name: "自动保存" }).click();
    await page.getByRole("button", { name: "知识库" }).first().click();
    await page.getByRole("button", { name: "从模板新建", exact: true }).first().click();
    await page.getByTestId("new-note-dialog").getByLabel("文件名").fill("草稿甲");
    await page.getByTestId("new-note-submit").click();
    await page.getByTestId("markdown-editor").locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type("\nA库未保存的内容");
    await expect(page.getByTestId("save-state")).toHaveText("未保存修改");

    await page.getByRole("button", { name: "切换资料库" }).click(); // 标题栏的 Vault 切换器（下拉菜单）；笔记仍在编辑中
    await page.getByRole("menuitem", { name: "关闭资料库" }).click();
    await expect(page.getByTestId("svault-dirty-list")).toContainText("草稿甲");
    await page.getByTestId("svault-switch-draft").click();
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20_000 });
    expect(readFileSync(path.join(A, "草稿甲.md"), "utf8")).not.toContain("A库未保存的内容"); // 文件没被改

    // B：看不到 A 的任何数据
    await pick(B);
    await page.getByTestId("vault-new").click();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await expect(treeFileRows(page)).toHaveCount(0);
    await expect(page.getByText("草稿甲")).toHaveCount(0);

    // 回到 A：笔记提示恢复草稿，内容与切换前一致
    await page.getByRole("button", { name: "切换资料库" }).click();
    await page.getByRole("menuitem", { name: "关闭资料库" }).click();
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20_000 });
    await page.getByTestId("vault-recent").filter({ hasText: "甲库" }).click();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await treeItem(page, "草稿甲").click();
    await expect(page.getByTestId("note-draft-restore")).toBeVisible({ timeout: 10_000 });
    await page.getByTestId("note-draft-restore").click();
    await expect(page.getByTestId("markdown-editor")).toContainText("A库未保存的内容");
    expect(existsSync(path.join(B, "草稿甲.md"))).toBe(false);
  } finally {
    await app.close();
    rmSync(base, { recursive: true, force: true });
  }
});

test("ACC-AG-05 切换 Space：右侧历史只显示当前 Space 目录的会话，搜索框被清空", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "huhu-ag05-"));
  const dirA = path.join(base, "项目甲");
  const dirB = path.join(base, "项目乙");
  const claude = path.join(base, "claude-config");
  mkdirSync(dirA);
  mkdirSync(dirB);
  const enc = (cwd: string) => cwd.replace(/[^a-zA-Z0-9]/g, "-");
  const row = (cwd: string, text: string, id: string) => JSON.stringify({ type: "user", cwd, sessionId: id, isMeta: false, message: { role: "user", content: text } }) + "\n";
  for (const [dir, id, text] of [
    [dirA, "sess-a", "甲目录里的提问"],
    [dirB, "sess-b", "乙目录里的提问"],
  ] as const) {
    const d = path.join(claude, "projects", enc(realpathSync(dir)));
    mkdirSync(d, { recursive: true });
    writeFileSync(path.join(d, `${id}.jsonl`), row(realpathSync(dir), text, id));
  }
  const { page, close } = await openApp({ CLAUDE_CONFIG_DIR: claude }, withPluginChoices({ homecli: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    for (const [name, dir] of [
      ["空间甲", dirA],
      ["空间乙", dirB],
    ] as const) {
      await page.getByTestId("space-new").click();
      await page.getByLabel("工作空间名称").fill(name);
      await page.getByLabel("工作目录").fill(dir);
      await page.getByTestId("space-save").click();
      await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
    }
    await openAgentHistory(page);
    const history = page.getByTestId("homecli-history");
    const items = history.getByTestId("history-item");
    const search = history.getByRole("searchbox", { name: "搜索会话历史" });
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("乙目录里的提问");
    await items.first().getByRole("button", { name: "查看记录 乙目录里的提问" }).click();
    await expect(history.getByTestId("history-transcript")).toContainText(realpathSync(dirB));
    await search.fill("乙目录");
    const first = page.getByRole("button", { name: "空间甲", exact: true });
    await first.click();
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("甲目录里的提问");
    await items.first().getByRole("button", { name: "查看记录 甲目录里的提问" }).click();
    await expect(history.getByTestId("history-transcript")).toContainText(realpathSync(dirA));
    await expect(search).toHaveValue("");
  } finally {
    await close();
    rmSync(base, { recursive: true, force: true });
  }
});

async function launchBare(): Promise<{ app: ElectronApplication; pick(...paths: string[]): Promise<void> }> {
  const env = { ...process.env } as Record<string, string>;
  delete env["HUHU_VAULT"];
  const app = await electron.launch({ args: [root, "--no-sandbox", USER_DATA_ARG], env });
  return {
    app,
    pick: (...paths: string[]) =>
      app.evaluate(({ dialog }, queue) => {
        dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [queue.shift() ?? ""] })) as typeof dialog.showOpenDialog;
      }, paths),
  };
}

test("ACC-WB-01 打开含 3 篇 Markdown 的普通文件夹：新增 .huhu/vault.json 与两个自带 Agent 技能，3 篇笔记字节与 mtime 不变", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "huhu-wb01-"));
  const names = ["一.md", "二.md", "三.md"];
  const raw = new Map<string, Buffer>();
  const mtimes = new Map<string, number>();
  for (const n of names) {
    const b = Buffer.from(`\uFEFF# ${n}\r\n\r\n正文 ${n}\r\n`, "utf8");
    writeFileSync(path.join(dir, n), b);
    raw.set(n, b);
    mtimes.set(n, statSync(path.join(dir, n)).mtimeMs);
  }
  const { app, pick } = await launchBare();
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20_000 });
    await pick(dir);
    await page.getByTestId("vault-open").click();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await expect(treeFileRows(page)).toHaveCount(3);
    expect(existsSync(path.join(dir, ".huhu/vault.json"))).toBe(true);
    for (const rel of ["huhu-guide/SKILL.md", "huhu-guide/references/mcp.md", "huhu-dev/SKILL.md", "huhu-dev/assets/meeting-inbox/main.mjs"]) {
      await expect.poll(() => existsSync(path.join(dir, ".agents/skills", rel))).toBe(true);
    }
    await page.waitForTimeout(1500);
    for (const n of names) {
      expect(readFileSync(path.join(dir, n)).equals(raw.get(n)!)).toBe(true);
      expect(statSync(path.join(dir, n)).mtimeMs).toBe(mtimes.get(n));
    }
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ACC-WB-02 目录无写权限：提示“无法写入”并可“以只读方式打开”；打开后可浏览，写操作被拒绝，磁盘无变化", async () => {
  test.skip(process.platform === "win32" || process.getuid?.() === 0, "需要非 root 的 POSIX 权限");
  const dir = mkdtempSync(path.join(tmpdir(), "huhu-wb02-"));
  writeFileSync(path.join(dir, "只读笔记.md"), "# 只读笔记\n\n内容\n");
  chmodSync(dir, 0o555);
  const { app, pick } = await launchBare();
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20_000 });
    await pick(dir);
    await page.getByTestId("vault-open").click();
    await expect(page.getByTestId("vault-error")).toContainText("无法写入");
    await page.getByTestId("vault-readonly").click();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await treeItem(page, "只读笔记").click();
    const note = page.getByTestId("markdown-editor");
    const rich = note.locator(".ProseMirror");
    await expect(rich).toContainText("内容");
    await expect(rich).toHaveAttribute("contenteditable", "false");
    await rich.click();
    await page.keyboard.insertText("禁止编辑的内容");
    await expect(rich).not.toContainText("禁止编辑的内容");
    await expect(page.getByText("此 Vault 以只读方式打开，不能编辑或保存文档。")).toBeVisible();
    await page.getByRole("tab", { name: "源码", exact: true }).click();
    const source = note.locator(".cm-content");
    await expect(source).toContainText("内容");
    await expect(source).toHaveAttribute("contenteditable", "false");
    await source.click();
    await page.keyboard.insertText("禁止编辑的内容");
    await expect(source).not.toContainText("禁止编辑的内容");
    await expect(page.getByTestId("note-save")).toHaveCount(0);
    expect(readFileSync(path.join(dir, "只读笔记.md"), "utf8")).toBe("# 只读笔记\n\n内容\n");
    const call = await caller(page);
    const created = await call("notes.create", { name: "新笔记" });
    expect(created.ok).toBe(false);
    expect(created.error?.code).toBe("READ_ONLY_VAULT");
    expect(readdirSync(dir)).toEqual(["只读笔记.md"]); // 没有 .huhu、没有新文件
  } finally {
    await app.close();
    chmodSync(dir, 0o755);
    rmSync(dir, { recursive: true, force: true });
  }
});

test("homecli 历史固定：固定后置顶、重新进入后仍在；取消固定恢复时间顺序（落盘 homecli/pins.json）", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "huhu-pin-"));
  const dir = path.join(base, "项目");
  const claude = path.join(base, "claude-config");
  mkdirSync(dir);
  const real = realpathSync(dir);
  const enc = real.replace(/[^a-zA-Z0-9]/g, "-");
  const proj = path.join(claude, "projects", enc);
  mkdirSync(proj, { recursive: true });
  const row = (text: string, id: string) => JSON.stringify({ type: "user", cwd: real, sessionId: id, isMeta: false, message: { role: "user", content: text } }) + "\n";
  const { utimesSync } = await import("node:fs");
  for (const [id, text, at] of [
    ["old", "较旧的提问", new Date("2026-11-01T00:00:00Z")],
    ["new", "较新的提问", new Date("2026-11-05T00:00:00Z")],
  ] as const) {
    writeFileSync(path.join(proj, `${id}.jsonl`), row(text, id));
    utimesSync(path.join(proj, `${id}.jsonl`), at, at);
  }
  const { page, vault, close } = await openApp({ CLAUDE_CONFIG_DIR: claude }, withPluginChoices({ homecli: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByTestId("space-new").click();
    await page.getByLabel("工作空间名称").fill("项目");
    await page.getByLabel("工作目录").fill(dir);
    await page.getByTestId("space-save").click();
    await expect(page.getByRole("button", { name: "项目", exact: true })).toHaveAttribute("aria-pressed", "true");
    await openAgentHistory(page);
    const titles = page.getByTestId("homecli-history").getByTestId("history-title");
    await expect(titles).toHaveText(["较新的提问", "较旧的提问"]);
    const call = await caller(page);
    const spaces = (await call("homecli.workspaces.local.list")).data as { id: string; name: string }[];
    const spaceId = spaces.find((space) => space.name === "项目")!.id;
    const entries = (await call("homecli.history.local.list", { spaceId })).data.entries as { historyId: string; nativeSessionId: string }[];
    const selected = entries.find((item) => item.nativeSessionId === "old")!;
    const legacy = createHash("sha256")
      .update(JSON.stringify(["claude", "old", realpathSync(path.join(proj, "old.jsonl")), real]))
      .digest("hex");
    const pinsFile = path.join(vault, ".huhu/homecli/pins.json");
    mkdirSync(path.dirname(pinsFile), { recursive: true });
    writeFileSync(pinsFile, JSON.stringify({ [spaceId]: [legacy, "claude:old"] }));
    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByTestId("homecli-space-item").filter({ hasText: "项目" }).click();
    await openAgentHistory(page);
    await expect(titles).toHaveText(["较旧的提问", "较新的提问"]);
    const togglePin = async (expectedLabel: string) => {
      const pinButton = page.getByTestId("homecli-history").getByRole("button", { name: `${expectedLabel} 较旧的提问`, exact: true });
      await expect(pinButton).toBeVisible();
      await pinButton.click();
    };
    await togglePin("取消固定");
    await expect(titles).toHaveText(["较新的提问", "较旧的提问"]);
    expect(JSON.parse(readFileSync(pinsFile, "utf8"))).toEqual({ [spaceId]: [] });
    await togglePin("固定会话");
    await expect(titles).toHaveText(["较旧的提问", "较新的提问"]); // 固定项置顶
    expect(JSON.parse(readFileSync(pinsFile, "utf8"))).toEqual({ [spaceId]: [selected.historyId] });
    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByTestId("homecli-space-item").filter({ hasText: "项目" }).click();
    await openAgentHistory(page);
    await expect(titles).toHaveText(["较旧的提问", "较新的提问"]);
    await page.getByRole("button", { name: "查看记录 较旧的提问" }).click();
    await togglePin("取消固定");
    await expect(titles).toHaveText(["较新的提问", "较旧的提问"]);
    await expect(page.getByTestId("history-transcript")).toBeVisible();
    await expect(page.getByTestId("transcript-message").first()).toContainText("较旧的提问");
    await expect(page.getByTestId("transcript-message").first()).toHaveAttribute("data-role", "user");
  } finally {
    await close();
    rmSync(base, { recursive: true, force: true });
  }
});

test("ACC-SH-04 远程连接：编辑主机、从已有主机里按顺序选跳板；跳板链不能形成循环", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const mk = (name: string, host: string) => call("ssh.hosts.configure", { name, host, port: 22, user: "ops", authKind: "agent", expectedRevision: null, jumpHostIds: [] });
    const a = await mk("跳板甲", "a.example.internal");
    const b = await mk("目标乙", "b.example.internal");
    expect(a.ok && b.ok).toBe(true);
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    await page
      .getByRole("button", { name: /目标乙/ })
      .first()
      .click();

    // 编辑：改地址并选甲作为跳板
    await page.getByTestId("ssh-host-edit").click();
    const dialog = page.getByTestId("ssh-host-dialog");
    await expect(dialog.getByLabel("显示名称")).toHaveValue("目标乙");
    await dialog.getByLabel("主机名或 IP").fill("b2.example.internal");
    await dialog.getByRole("radio", { name: "经跳板" }).check();
    await dialog.getByLabel("添加跳板").selectOption({ label: "跳板甲 · a.example.internal" });
    await expect(dialog.getByTestId("ssh-route-preview")).toContainText("跳板甲");
    await dialog.getByTestId("ssh-host-save").click();
    await expect(page.getByTestId("ssh-route")).toContainText("跳板甲");
    await expect(page.getByTestId("ssh-route")).toContainText("b2.example.internal");

    // 反向再选乙作为甲的跳板：形成循环，被拒绝并提示
    await page
      .getByRole("button", { name: /跳板甲/ })
      .first()
      .click();
    await page.getByTestId("ssh-host-edit").click();
    await dialog.getByRole("radio", { name: "经跳板" }).check();
    await dialog.getByLabel("添加跳板").selectOption({ label: "目标乙 · b2.example.internal" });
    await expect(dialog.getByRole("alert")).toContainText("跳板链不能形成循环");
    await expect(dialog.getByTestId("ssh-host-save")).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "保存并连接", exact: true })).toBeDisabled();
    const list = (await call("ssh.hosts.list", {})).data as { name: string; jumpHostIds: string[] }[];
    expect(list.find((h) => h.name === "跳板甲")?.jumpHostIds).toEqual([]);
  } finally {
    await close();
  }
});

test("首页看板：宽屏拖动与缩放预览保持草稿，退出拖动恢复原位置", async () => {
  const { page, close, vault } = await openApp();
  try {
    await page.setViewportSize({ width: 1430, height: 1000 });
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByTestId("home-customize").click();
    const board = page.getByTestId("home-dashboard");
    const focus = board.locator('[data-instance-id="default-focus"]');
    const move = focus.getByRole("button", { name: "移动 专注", exact: true });
    const resize = focus.locator(".react-resizable-handle-se");
    const grid = board.locator(".hu-dashboard-grid");
    const placeholder = board.locator(".hu-dashboard-drop-preview");
    const stride = await grid.evaluate((element) => (element.getBoundingClientRect().width + 12) / 6);
    const original = (await focus.boundingBox())!;
    const tile = (await focus.elementHandle())!;
    const expectGeometry = async (element: typeof focus, axis: "x" | "width", value: number) => {
      await expect.poll(async () => Math.abs(((await element.boundingBox())?.[axis] ?? Infinity) - value)).toBeLessThanOrEqual(2);
    };
    const begin = async (handle: typeof move) => {
      // Keep horizontal drag and resize away from the grid's automatic scroll zone.
      await handle.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
      const bounds = (await handle.boundingBox())!;
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await expect(focus).toHaveClass(handle === move ? /react-draggable-dragging/u : /\bresizing\b/u);
      await page.mouse.move(x + stride, y, { steps: 5 });
      await expect(placeholder).toBeVisible();
    };
    await begin(move);
    await expectGeometry(focus, "x", original.x + stride);
    await page.mouse.up();
    await expect(board.getByRole("status")).toContainText("专注，第 2 列，第 5 行，3 × 2。");
    await begin(resize);
    await expectGeometry(focus, "width", original.width + stride);
    await page.mouse.up();
    await expect(board.getByRole("status")).toContainText("专注，第 2 列，第 5 行，4 × 2。");
    await begin(move);
    await expectGeometry(focus, "x", original.x + stride * 2);
    await page.keyboard.press("Escape");
    await expect(placeholder).toBeHidden();
    await expectGeometry(focus, "x", original.x + stride);
    await page.mouse.up();
    await expectGeometry(focus, "x", original.x + stride);
    await expect(board.getByRole("status")).toContainText("已取消卡片调整。");
    expect(await focus.evaluate((element, originalTile) => element === originalTile, tile)).toBe(true);
    const file = path.join(vault, ".huhu/home/widgets.json");
    expect(existsSync(file)).toBe(false);
    await board.getByTestId("home-dashboard-save").click();
    await expect(board.getByRole("status")).toContainText("布局已保存");
    expect(JSON.parse(readFileSync(file, "utf8")).layout).toContainEqual({ instanceId: "default-focus", x: 1, y: 4, w: 4, h: 2 });
  } finally {
    if (!page.isClosed())
      await page
        .getByRole("button", { name: "取消编辑", exact: true })
        .click({ timeout: 500 })
        .catch(() => undefined);
    await close();
  }
});

test("首页看板：跨格停住时预览与松手落点一致", async () => {
  const { page, close, vault } = await openApp();
  try {
    await page.setViewportSize({ width: 1430, height: 1000 });
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByTestId("home-customize").click();
    const board = page.getByTestId("home-dashboard");
    const grid = board.locator(".hu-dashboard-grid");
    const focus = board.locator('[data-instance-id="default-focus"]');
    const move = focus.getByRole("button", { name: "移动 专注", exact: true });
    const placeholder = board.locator(".hu-dashboard-drop-preview, .hu-dashboard-grid .react-grid-placeholder:visible");
    await move.scrollIntoViewIfNeeded();
    const origin = (await focus.boundingBox())!;
    const handle = (await move.boundingBox())!;
    const stride = await grid.evaluate((element) => (element.getBoundingClientRect().width + 12) / 6);
    const x = handle.x + handle.width / 2;
    const y = handle.y + handle.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    try {
      await expect(focus).toHaveClass(/react-draggable-dragging/u);
      await page.mouse.move(x + stride * 0.6, y);
      await expect(placeholder).toBeVisible();
      await expect.poll(async () => Math.abs(((await placeholder.boundingBox())?.x ?? Infinity) - (origin.x + stride))).toBeLessThanOrEqual(2);
    } finally {
      await page.mouse.up();
    }
    await expect(placeholder).toBeHidden();
    await expect.poll(async () => Math.abs(((await focus.boundingBox())?.x ?? Infinity) - (origin.x + stride))).toBeLessThanOrEqual(2);
    await expect(board.getByRole("status")).toContainText("专注，第 2 列，第 5 行，3 × 2。");
    expect(existsSync(path.join(vault, ".huhu/home/widgets.json"))).toBe(false);
  } finally {
    if (!page.isClosed()) {
      const cancel = page.getByRole("button", { name: "取消编辑", exact: true });
      if (await cancel.isVisible()) await cancel.click();
    }
    await close();
  }
});

test("首页看板：触摸中断回滚，下一次拖动可保存并在重载后保留位置", async () => {
  const { page, close, vault } = await openApp();
  try {
    await page.setViewportSize({ width: 1430, height: 1000 });
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
      await page.reload();
      await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
      await page.getByTestId("home-customize").click();
      const board = page.getByTestId("home-dashboard");
      const focus = board.locator('[data-instance-id="default-focus"]');
      const move = focus.getByRole("button", { name: "移动 专注", exact: true });
      const grid = board.locator(".hu-dashboard-grid");
      const placeholder = board.locator(".hu-dashboard-drop-preview");
      const save = board.getByTestId("home-dashboard-save");
      const file = path.join(vault, ".huhu/home/widgets.json");
      const tile = (await focus.elementHandle())!;
      const origin = (await focus.boundingBox())!.x;
      const stride = await grid.evaluate((element) => (element.getBoundingClientRect().width + 12) / 6);
      const expectX = (x: number) => expect.poll(async () => Math.abs(((await focus.boundingBox())?.x ?? Infinity) - x)).toBeLessThanOrEqual(2);
      const drag = async (end: "touchCancel" | "touchEnd") => {
        // Cancellation feedback can push the handle down before the next gesture.
        await move.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
        const handle = (await move.boundingBox())!;
        const x = handle.x + handle.width / 2;
        const y = handle.y + handle.height / 2;
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        try {
          for (let step = 1; step <= 8; step++) {
            await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (stride * step) / 8, y }] });
          }
          await expect(placeholder).toBeVisible();
          await expectX(origin + stride);
        } finally {
          await cdp.send("Input.dispatchTouchEvent", { type: end, touchPoints: [] });
        }
      };
      await drag("touchCancel");
      await expect(placeholder).toBeHidden();
      await expectX(origin);
      await expect(board.getByRole("status")).toContainText("已取消卡片调整。");
      expect(await focus.evaluate((element, originalTile) => element === originalTile, tile)).toBe(true);
      await expect(save).toBeDisabled();
      expect(existsSync(file)).toBe(false);
      await drag("touchEnd");
      await expect(board.getByRole("status")).toContainText("专注，第 2 列，第 5 行，3 × 2。");
      await expectX(origin + stride);
      expect(existsSync(file)).toBe(false);
      await save.click();
      await expect(board.getByRole("status")).toContainText("布局已保存");
      const position = { instanceId: "default-focus", x: 1, y: 4, w: 3, h: 2 };
      expect(JSON.parse(readFileSync(file, "utf8")).layout).toContainEqual(position);
      await page.reload();
      const call = await caller(page);
      await expect.poll(async () => (await call("home.dashboard.get")).data?.board?.layout).toContainEqual(position);
      await expect(board.locator('[data-instance-id="default-focus"]')).toBeVisible();
    } finally {
      await cdp.detach();
    }
  } finally {
    if (!page.isClosed()) {
      const cancel = page.getByRole("button", { name: "取消编辑", exact: true });
      if (await cancel.isVisible()) await cancel.click();
    }
    await close();
  }
});

test("首页看板：概览读取失败由卡片重试，近期笔记、专注和规则摘要仍可用", async () => {
  const { page, close, vault } = await openApp();
  let failSummary = true;
  let lastSummaryRead = 0;
  try {
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().postDataJSON()?.capability === "home.summary") lastSummaryRead = Date.now();
      if (failSummary && route.request().postDataJSON()?.capability === "home.summary") {
        await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, json: { ok: false, error: { code: "INTERNAL", message: "fixture: summary unavailable" } } });
      } else await route.continue();
    });
    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const vaultInfo = await call("vault.info");
    const created = await call("automations.plans.createUser", {
      actionId: "automations.reminder.notify",
      target: { kind: "vault", id: vaultInfo.data.id },
      trigger: { kind: "cron", expression: "0 0 1 1 *" },
      params: { text: "看板验收", mode: "notification" },
      intent: "enabled",
      intentId: randomUUID(),
    });
    expect(created).toMatchObject({ ok: true, data: { outcome: "completed" } });
    const plans = (await call("automations.plans.list", { limit: 100 })).data as { plans: { intent: string; nextAt: string | null }[] };
    const history = () => call("automations.plans.history", { planId: created.data.plan.planId, limit: 10 });
    expect((await history()).data.occurrences).toEqual([]);
    const metrics = page.getByTestId("home-dashboard").locator('[data-instance-id="default-metrics"]');
    await expect(metrics.getByRole("alert")).toHaveText("无法读取卡片数据");
    await expect(page.getByTestId("card-focus")).toBeVisible();
    await expect(page.getByTestId("card-recent")).toBeVisible();
    const beforeRetry = (await call("home.dashboard.get")).data.board;
    // Creating the plan invalidates the summary. Let that refetch fail first,
    // so the card stays on its error state until the explicit retry below.
    await expect.poll(() => Date.now() - lastSummaryRead, { timeout: 10_000 }).toBeGreaterThan(1_000);
    await expect(metrics.getByRole("alert")).toHaveText("无法读取卡片数据");
    failSummary = false;
    await metrics.getByRole("button", { name: "重试" }).click();
    await expect(metrics.getByTestId("card-notes")).toBeVisible();
    expect((await call("home.dashboard.get")).data.board).toEqual(beforeRetry);
    await page.getByTestId("home-customize").click();
    await page.getByRole("button", { name: "添加卡片", exact: true }).click();
    await page.getByRole("button", { name: "添加 自动化摘要", exact: true }).click();
    await page.getByTestId("home-dashboard-save").click();
    const summary = page.getByTestId("card-automations-summary");
    await expect(summary.getByTestId("automation-widget-plan-count")).toHaveText(`已启用 ${plans.plans.filter(({ intent }) => intent === "enabled").length} 条计划`);
    if (plans.plans.every(({ nextAt }) => nextAt === null)) await expect(summary.getByText("暂无待执行的计划")).toBeVisible();
    const board = path.join(vault, ".huhu", "home", "widgets.json");
    // The card renders from the saved board before the engine has flushed it to disk.
    await expect.poll(() => existsSync(board)).toBe(true);
    const saved = readFileSync(board);
    expect((await history()).data.occurrences).toEqual([]);
    await summary.getByRole("button", { name: "打开自动化" }).click();
    await expect(page.getByTestId("automations-module")).toBeVisible();
    expect(readFileSync(board)).toEqual(saved);
  } finally {
    if (!page.isClosed()) {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      const cancel = page.getByRole("button", { name: "取消编辑", exact: true });
      if (await cancel.isVisible()) await cancel.click();
    }
    await close();
  }
});

test("首页看板：窄屏调整顺序时保留草稿，保存后在宽屏重开使用同一布局", async () => {
  const { page, close, vault } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const board = page.getByTestId("home-dashboard");
    const order = () => board.locator("[data-instance-id]").evaluateAll((elements) => elements.map((element) => element.getAttribute("data-instance-id")));
    const expected = ["default-metrics", "default-notes", "default-tasks", "default-focus"];
    await expect.poll(order).toEqual(["default-metrics", "default-tasks", "default-notes", "default-focus"]);
    const notes = board.locator('[data-instance-id="default-notes"]');
    const notesTile = (await notes.elementHandle())!;
    const file = path.join(vault, ".huhu/home/widgets.json");
    await page.setViewportSize({ width: 600, height: 768 });
    await expect(board.locator(".hu-dashboard-canvas")).toHaveAttribute("data-dashboard-narrow", "true");
    await page.getByTestId("home-customize").click();
    const handle = board.getByRole("button", { name: "移动 最近笔记", exact: true });
    await handle.press("ArrowUp");
    await expect(handle).toBeFocused();
    await expect(board.getByRole("status")).toContainText(/最近笔记，第 \d+ 列，第 \d+ 行/u);
    await expect.poll(order).toEqual(expected);
    expect(existsSync(file)).toBe(false);
    await board.getByTestId("home-dashboard-save").click();
    await expect(board.getByRole("status")).toContainText("布局已保存");
    const bytes = readFileSync(file, "utf8");
    await page.setViewportSize({ width: 1366, height: 768 });
    await expect(board.locator(".hu-dashboard-canvas")).not.toHaveAttribute("data-dashboard-narrow");
    expect(await notes.evaluate((element, originalTile) => element === originalTile, notesTile)).toBe(true);
    await page.reload();
    await expect.poll(order).toEqual(expected);
    expect(readFileSync(file, "utf8")).toBe(bytes);
  } finally {
    await close();
  }
});

test("首页看板：默认布局只替换草稿，保存后重开保留启用的卡片", async () => {
  const { page, close, vault } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const original = (await call("home.dashboard.get")).data.board;
    const custom = await call("home.dashboard.update", {
      baseRevision: original.revision,
      instances: [{ instanceId: "custom-focus", widgetType: "widget:kernel:focus", title: "午后专注", hidden: false, config: {} }],
      layout: [{ instanceId: "custom-focus", x: 2, y: 0, w: 3, h: 2 }],
    });
    expect(custom.ok).toBe(true);
    expect((await call("plugins.setEnabled", { id: "tasks", enabled: false })).ok).toBe(true);
    const file = path.join(vault, ".huhu/home/widgets.json");
    const originalBytes = readFileSync(file);
    await page.reload();
    const dashboard = page.getByTestId("home-dashboard");
    await page.getByTestId("home-customize").click();
    const trigger = dashboard.getByRole("button", { name: "恢复默认布局", exact: true });
    const dialog = dashboard.getByRole("dialog", { name: "恢复默认布局" });
    await trigger.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(dashboard.locator('[data-instance-id="custom-focus"]')).toBeVisible();
    await trigger.click();
    await dialog.getByRole("button", { name: "恢复草稿默认布局" }).click();
    await expect(dashboard.locator('[data-instance-id="default-focus"]')).toBeVisible();
    await expect(dashboard.locator('[data-instance-id="default-tasks"]')).toHaveCount(0);
    expect(readFileSync(file)).toEqual(originalBytes);
    await dashboard.getByRole("button", { name: "取消编辑" }).click();
    await expect(dashboard.locator('[data-instance-id="custom-focus"]')).toBeVisible();
    expect(readFileSync(file)).toEqual(originalBytes);

    await page.getByTestId("home-customize").click();
    await trigger.click();
    await dialog.getByRole("button", { name: "恢复草稿默认布局" }).click();
    await dashboard.getByTestId("home-dashboard-save").click();
    await expect(dashboard.getByRole("status")).toContainText("布局已保存");
    await page.reload();
    await expect(dashboard.locator('[data-instance-id="default-focus"]')).toBeVisible();
    const committed = JSON.parse(readFileSync(file, "utf8"));
    expect(committed.revision).not.toBe(custom.data.board.revision);
    expect(committed.instances.map((item: { instanceId: string }) => item.instanceId)).toEqual(["default-metrics", "default-notes", "default-focus"]);
  } finally {
    await close();
  }
});

test("首页看板：只备份已提交布局并在确认后恢复", async () => {
  const { app, page, close, vault } = await openApp();
  const directory = mkdtempSync(path.join(tmpdir(), "huhu-layout-backup-"));
  const backupPath = path.join(directory, "layout.json");
  const file = path.join(vault, ".huhu/home/widgets.json");
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const defaults = (await call("home.dashboard.get")).data.board;
    expect((await call("home.dashboard.update", { baseRevision: defaults.revision, instances: defaults.instances, layout: defaults.layout })).ok).toBe(true);
    const committed = readFileSync(file, "utf8");
    await app.evaluate(({ dialog }, output) => {
      dialog.showSaveDialog = (async () => ({ canceled: false, filePath: output })) as typeof dialog.showSaveDialog;
    }, backupPath);
    await page.reload();
    const dashboard = page.getByTestId("home-dashboard");
    await page.getByTestId("home-customize").click();
    const focus = dashboard.locator('[data-instance-id="default-focus"]');
    await focus.getByRole("checkbox", { name: "隐藏" }).check();
    await dashboard.getByRole("button", { name: "备份布局", exact: true }).click();
    await expect(dashboard.getByRole("status")).toContainText("已导出保存的布局");
    expect(JSON.parse(readFileSync(backupPath, "utf8"))).toEqual(JSON.parse(committed));
    expect(readFileSync(file, "utf8")).toBe(committed);
    await dashboard.getByTestId("home-dashboard-save").click();
    await expect(dashboard.getByRole("status")).toContainText("布局已保存");
    const hidden = readFileSync(file, "utf8");
    expect(JSON.parse(hidden).instances).toContainEqual(expect.objectContaining({ instanceId: "default-focus", hidden: true }));

    const selectBackup = async () => {
      await dashboard.getByRole("button", { name: "恢复布局备份" }).click();
      await page.getByRole("dialog", { name: "选择布局备份" }).getByLabel("布局备份文件（JSON）").setInputFiles(backupPath);
    };
    await selectBackup();
    const preview = page.getByRole("dialog", { name: "预览备份布局" });
    await expect(preview.getByText("专注", { exact: false })).toBeVisible();
    await preview.getByRole("button", { name: "保留原样" }).click();
    expect(readFileSync(file, "utf8")).toBe(hidden);
    await selectBackup();
    await preview.getByRole("button", { name: "确认恢复" }).click();
    await expect(dashboard.getByRole("status")).toContainText("布局已恢复");
    const restored = JSON.parse(readFileSync(file, "utf8"));
    expect(restored.instances).toEqual(JSON.parse(committed).instances);
    expect(restored.layout).toEqual(JSON.parse(committed).layout);
    await page.reload();
    await expect(focus).toBeVisible();
  } finally {
    await close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("首页看板：预览已知格式的布局修复，核对版本并保全原件", async () => {
  const { page, close, vault } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const original = (await call("home.dashboard.get")).data.board;
    const file = path.join(vault, ".huhu/home/widgets.json");
    mkdirSync(path.dirname(file), { recursive: true });
    const damaged = {
      ...original,
      revision: "invalid-geometry-1",
      layout: [...original.layout.map((item: { instanceId: string }) => (item.instanceId === "default-focus" ? { ...item, x: 9, y: -1 } : item)), { instanceId: "orphan-position", x: 0, y: 2, w: 3, h: 2 }],
    };
    writeFileSync(file, JSON.stringify(damaged));
    await page.reload();
    const dashboard = page.getByTestId("home-dashboard");
    await expect(dashboard.getByText("布局原件已保留", { exact: false })).toBeVisible();
    await expect(page.getByTestId("home-customize")).toBeDisabled();
    const preview = dashboard.getByRole("button", { name: "预览布局修复" });
    const dialog = dashboard.getByRole("dialog", { name: "预览布局修复" });
    await preview.click();
    await expect(dialog.getByText("移除未关联卡片的位置记录", { exact: false })).toBeVisible();
    await expect(dialog.getByText("移回看板范围、避开其他卡片", { exact: false })).toBeVisible();
    const firstPreview = await dialog.getByRole("list").first().innerText();
    await page.keyboard.press("Escape");
    expect(readFileSync(file, "utf8")).toBe(JSON.stringify(damaged));
    expect(readdirSync(path.dirname(file))).toEqual(["widgets.json"]);

    await preview.click();
    expect(await dialog.getByRole("list").first().innerText()).toBe(firstPreview);
    const revisedBytes = JSON.stringify({ ...damaged, revision: "invalid-geometry-2" });
    writeFileSync(file, revisedBytes);
    await dialog.getByRole("button", { name: "确认修复" }).click();
    await expect(dashboard.getByRole("status")).toContainText("布局已变化");
    expect(readFileSync(file, "utf8")).toBe(revisedBytes);
    expect(readdirSync(path.dirname(file))).toEqual(["widgets.json"]);

    await preview.click();
    await dialog.getByRole("button", { name: "确认修复" }).click();
    await expect(dashboard.getByRole("status")).toContainText("布局已恢复");
    const savedOriginal = readdirSync(path.dirname(file)).find((name) => name.startsWith("widgets.json.corrupt-"));
    expect(savedOriginal).toBeDefined();
    expect(readFileSync(path.join(path.dirname(file), savedOriginal!), "utf8")).toBe(revisedBytes);
    const repaired = JSON.parse(readFileSync(file, "utf8"));
    expect(repaired.revision).not.toBe("invalid-geometry-2");
    expect(repaired.instances).toEqual(original.instances);
    expect(repaired.layout).toContainEqual({ instanceId: "default-focus", x: 0, y: 4, w: 3, h: 2 });
    await page.reload();
    await expect(page.getByTestId("home-customize")).toBeVisible();
    await expect(dashboard.locator('[data-instance-id="default-focus"]')).toBeVisible();
  } finally {
    await close();
  }
});

test("首页看板：其他会话先保存后，保留草稿并显式采用新版本为基准", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const board = page.getByTestId("home-dashboard");
    const focus = board.locator('[data-instance-id="default-focus"]');
    await page.getByTestId("home-customize").click();
    await focus.getByRole("checkbox", { name: "隐藏" }).check();
    const original = (await call("home.dashboard.get", {})).data.board;
    const changed = {
      baseRevision: original.revision,
      instances: original.instances,
      layout: original.layout.map((item: { instanceId: string }) => (item.instanceId === "default-focus" ? { ...item, x: 1 } : item)),
    };
    const first = await call("home.dashboard.update", changed);
    expect(first.ok).toBe(true);
    await board.getByTestId("home-dashboard-save").click();
    await expect(board.getByRole("status")).toContainText("其他会话已保存新版本");
    await expect(focus.getByRole("checkbox", { name: "隐藏" })).toBeChecked();
    expect((await call("home.dashboard.get", {})).data.board.revision).toBe(first.data.board.revision);
    await board.getByRole("button", { name: "对照最新版本" }).click();
    const comparison = page.getByRole("dialog", { name: "对照最新布局" });
    await expect(comparison.getByText("最新布局", { exact: true })).toBeVisible();
    await expect(comparison.getByText("当前草稿", { exact: true })).toBeVisible();
    await comparison.getByRole("button", { name: "以此版本为基准保留草稿" }).click();
    await board.getByTestId("home-dashboard-save").click();
    await expect(board.getByRole("status")).toContainText("布局已保存");
    expect((await call("home.dashboard.get", {})).data.board.instances).toContainEqual(expect.objectContaining({ instanceId: "default-focus", hidden: true }));
  } finally {
    await close();
  }
});

test("版本历史：对比基准“与当前内容 / 与前一版”切换，标签与 +n −m 随之变化", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ versioning: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const n = (await call("notes.create", { name: "基准笔记" })).data;
    let v = (await call("notes.read", { path: n.path })).data.version;
    v = (await call("notes.save", { path: n.path, text: "# 基准笔记\n\n一\n", expectedVersion: v })).data.version;
    await call("history.checkpoint", { path: n.path, title: "版本一" });
    v = (await call("notes.save", { path: n.path, text: "# 基准笔记\n\n一\n二\n三\n", expectedVersion: v })).data.version;
    await call("history.checkpoint", { path: n.path, title: "版本二" });
    await page.getByRole("button", { name: "版本历史" }).first().click();
    const entries = page.getByTestId("history-entry");
    const edits = entries.filter({ hasText: /· 编辑$/ });
    await expect(edits).toHaveCount(2, { timeout: 10_000 });
    // “版本二”检查点的前一条是同一内容的自动修订，从自动修订比较两次正文编辑。
    await edits.first().click();
    // 与当前内容：所选就是当前，没有差异
    await expect(page.getByTestId("version-diff-labels")).toContainText("当前有效内容");
    // 与前一版：版本二相对版本一新增两行
    await page.getByRole("tab", { name: "与前一版" }).click();
    await expect(page.getByTestId("version-diff-labels")).toContainText("前一版本");
    await expect(page.getByTestId("history-stats")).toContainText("+2");
    // 最早的一版没有前一版：与空文件比
    await edits.last().click();
    await expect(page.getByTestId("version-diff-labels")).toContainText("没有更早的版本");
  } finally {
    await close();
  }
});

test("笔记拖放移动：把笔记拖到文件夹，文件移到该目录；拖到空白处回到 Vault 根", async () => {
  test.skip(process.platform !== "linux", "Playwright 在 Windows / macOS 的 Electron 上模拟原生拖放会卡住（拖看板卡片可以，拖树节点不行）；移动本身由 notes.move 的单元 / 引擎测试覆盖");
  const { page, vault, close } = await openApp();
  try {
    const fs = await import("node:fs");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    expect((await call("folders.create", { path: "归档" })).ok).toBe(true);
    expect((await call("notes.create", { name: "待移动" })).ok).toBe(true); // 经能力创建：不依赖文件监听的时机（Windows 上更慢）
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const item = treeItem(page, "待移动");
    await expect(item).toBeVisible();
    await treeSettled(page);
    await item.dragTo(treeFolder(page, "归档"));
    await expect.poll(() => fs.existsSync(`${vault}/归档/待移动.md`)).toBe(true);
    expect(fs.existsSync(`${vault}/待移动.md`)).toBe(false);
    // 回到根：OK 树“拖到空白处回根”依赖 pierre 在宿主容器里的空白命中区，Electron 下的拖放模拟未验证（见 evidence/s5）；
    // 这里用菜单“移动到…”走同一条 notes.move 能力验证回根
    await treeFolder(page, "归档").first().click();
    const moved = treeItem(page, "待移动");
    await expect(moved).toBeVisible();
    await treeSettled(page);
    await treeMenu(page, moved, "移动到…");
    await page.getByLabel("文件夹", { exact: true }).selectOption("");
    await page.getByRole("button", { name: "移动", exact: true }).click();
    await expect.poll(() => fs.existsSync(`${vault}/待移动.md`)).toBe(true);
  } finally {
    await close();
  }
});

test("UX13 能力网关 MCP：保存本机端点、复制 HTTP 客户端配置、管理所属插件", async ({ browserName: _browserName }, info) => {
  const { app, page, close } = await openApp({}, withPluginChoices({ mcp: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "能力网关", exact: true }).first().click();
    await page.getByTestId("gateway-mcp-config").click();
    const dialog = page.getByTestId("gateway-mcp-dialog");
    const port = dialog.getByLabel("本机端口");
    const save = dialog.getByRole("button", { name: "保存端口" });
    const { baseUrl } = await page.evaluate(() => window.huhuHost.engine());
    const activePort = new URL(baseUrl).port;
    const nextPort = activePort === "42001" ? "42002" : "42001";
    await expect(port).toHaveValue(activePort);
    await port.fill("6000");
    await save.click();
    await expect(port).toBeFocused();
    await expect(port).toHaveAttribute("aria-invalid", "true");
    await port.fill(nextPort);
    await save.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: `重启 Engine 后将使用端口 ${nextPort}` })).toBeVisible();
    await page.getByRole("switch", { name: "启用 MCP 服务" }).click();
    await page.getByTestId("gateway-mcp-copy").click();
    await expect(page.getByRole("status").filter({ hasText: "客户端配置已复制" })).toBeVisible();
    const configuration = JSON.parse(await app.evaluate(({ clipboard }) => clipboard.readText()));
    expect(configuration).toEqual({ mcpServers: { huhu: { url: `${baseUrl}/mcp`, headers: { Authorization: "Bearer <在“服务端”里创建的令牌>" } } } });
    const endpoint = configuration.mcpServers.huhu.url as string;
    const call = await caller(page);
    expect((await call("gateway.update", { capability: "vault.info", exposed: true })).ok).toBe(true);
    const credential = await call("access.keys.create", { purpose: "tool", name: "U7 fixed endpoint client" });
    expect(credential.ok).toBe(true);
    const { id, token } = credential.data as { id: string; token: string };
    const session = await openMcpSession(endpoint, token);
    const request = () => mcpRequest(endpoint, token, mcpRpc("tools/call", { name: "vault_info", arguments: {} }), session);
    const authorized = await request();
    expect(authorized.status).toBe(200);
    expect(await authorized.json()).toMatchObject({ result: { structuredContent: { data: { id: expect.any(String) } } } });
    expect((await call("access.keys.revoke", { id })).ok).toBe(true);
    const revoked = await request();
    expect(revoked.status).toBe(401);
    await info.attach("fixed-endpoint-client", {
      contentType: "application/json",
      body: JSON.stringify({
        configuration,
        tool: "vault_info",
        authorizedStatus: authorized.status,
        revokedStatus: revoked.status,
      }),
    });
    await page.getByRole("button", { name: "管理所属插件" }).click();
    await expect(page.getByTestId("plugin-center")).toBeVisible();
  } finally {
    await close();
  }
});

test("能力网关：逐项即时保存，批量预览遇版本冲突可刷新后保存", async () => {
  const { page, vault, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const policyFile = path.join(vault, ".huhu/gateway/tool-access.json");
    const readPolicy = () => JSON.parse(readFileSync(policyFile, "utf8")) as { revision: number; choices: Record<string, boolean> };
    await page.getByRole("button", { name: "能力网关", exact: true }).first().click();
    const filter = page.getByRole("textbox", { name: "筛选能力" });
    await filter.fill("notes.read");
    const single = page.getByRole("switch", { name: "暴露 notes.read" });
    await expect(single).not.toBeChecked();
    await single.click();
    await expect.poll(() => readPolicy().choices["notes.read"]).toBe(true);
    await expect(single).toBeChecked();
    await expect(single).toBeEnabled();
    await single.click();
    await expect.poll(() => readPolicy().choices["notes.read"]).toBe(false);
    await expect(single).not.toBeChecked();
    await expect(single).toBeEnabled();
    const currentRevision = readPolicy().revision;

    const menuTrigger = page.getByTestId("mcp-tools").getByRole("button", { name: "更多", exact: true });
    await menuTrigger.press("Enter");
    const policies = page.getByRole("menu", { name: "批量策略" });
    await policies.getByRole("menuitem", { name: "开启筛选结果" }).click();
    const filteredPreview = page.getByRole("dialog", { name: "开启筛选结果" });
    await expect(filteredPreview.getByRole("listitem")).toHaveText(/notes\.read/);
    await filteredPreview.getByRole("button", { name: "取消" }).click();
    await expect(menuTrigger).toBeFocused();
    expect(readPolicy().revision).toBe(currentRevision);

    await page.getByRole("checkbox", { name: "选择 notes.read", exact: true }).check();
    await filter.fill("notes.list");
    await page.getByRole("checkbox", { name: "选择 notes.list", exact: true }).check();
    const openSelected = page.getByRole("button", { name: "开放所选" });
    await openSelected.click();
    const bulk = page.getByRole("dialog", { name: "开放所选" });
    await expect(bulk.getByRole("listitem")).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(bulk).toBeHidden();
    await expect(openSelected).toBeFocused();
    expect(readPolicy().revision).toBe(currentRevision);

    await openSelected.click();
    await expect(bulk).toContainText(`策略版本 ${currentRevision}`);
    expect((await call("gateway.update", { capability: "vault.info", exposed: true })).ok).toBe(true);
    await bulk.getByRole("button", { name: "保存选择" }).click();
    await expect(bulk.getByRole("alert")).toContainText("策略或工具目录已变化");
    expect(readPolicy().choices).toMatchObject({ "vault.info": true, "notes.read": false, "notes.list": false });
    await bulk.getByRole("button", { name: "刷新预览" }).click();
    await expect(bulk).toContainText(`策略版本 ${currentRevision + 1}`);
    await expect(bulk.getByRole("listitem")).toHaveCount(2);
    await bulk.getByRole("button", { name: "保存选择" }).click();
    await expect(page.getByRole("status").filter({ hasText: "已保存 2 项工具选择" })).toBeVisible();
    expect(readPolicy()).toMatchObject({ revision: currentRevision + 2, choices: { "vault.info": true, "notes.read": true, "notes.list": true } });
  } finally {
    await close();
  }
});

test("任务详情：提前派遣预检拒绝不可用目标，不生成派遣记录或会话", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    await expect.poll(async () => (await call("homecli.workspaces.local.list")).data?.length).toBeGreaterThan(0);
    const spaces = (await call("homecli.workspaces.local.list")).data as { id: string }[];
    expect(spaces.length).toBeGreaterThan(0);
    const spaceId = spaces[0]!.id;
    const created = await call("tasks.create", {
      title: "先核对原会话",
      type: "agent",
      body: "只发给指定会话",
      availableAt: "2099-11-21T09:00:00Z",
      execution: { spaceId, target: { mode: "existing", sessionId: "fixture-missing-original-session" } },
    });
    expect(created.ok).toBe(true);
    const taskId = created.data.id as string;
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    const task = page.getByRole("button", { name: "打开任务 先核对原会话" });
    await task.click();
    const detail = page.getByTestId("task-detail");
    const button = detail.getByRole("button", { name: "提前派遣", exact: true });
    await button.click();
    const dialog = page.getByRole("dialog", { name: "提前派遣" });
    await expect(dialog).toContainText("2099");
    await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
    expect((await call("tasks.dispatch.list", { taskId })).data).toEqual([]);
    await button.click();
    await dialog.getByRole("button", { name: "确认提前派遣" }).click();
    await expect(dialog).toBeHidden();
    await expect(detail.getByRole("region", { name: "Agent 派遣", exact: true }).getByRole("alert")).toHaveText("所选会话已失效或无法使用");
    const managed = detail.getByTestId("managed-task-run");
    await expect(managed).toHaveCount(0);
    expect(await call("tasks.dispatch.list", { taskId })).toMatchObject({ ok: true, data: [] });
    expect(await call("homecli.sessions.list", { spaceId })).toMatchObject({ ok: true, data: [] });
    await detail.getByRole("button", { name: "关闭任务详情", exact: true }).click();
    await task.click();
    await expect(button).toBeEnabled();
    await expect(managed).toHaveCount(0);
    expect(await call("tasks.read", { id: taskId })).toMatchObject({
      ok: true,
      data: { status: "open", availableAt: "2099-11-21T09:00:00.000Z", execution: { target: { mode: "existing", sessionId: "fixture-missing-original-session" } } },
    });
  } finally {
    await close();
  }
});

test("任务详情的一次性跟进可辨别时钟回拨、改期和取消", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    expect(await call("settings.update", { patch: { dateTime: { zone: "America/New_York" } } })).toMatchObject({ ok: true, data: { dateTime: { zone: "America/New_York" } } });
    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const created = await call("tasks.create", { title: "跟进原任务", type: "agent", body: "查看处理结果" });
    expect(created.ok).toBe(true);
    const taskId = created.data.id as string;
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    const task = page.getByRole("button", { name: "打开任务 跟进原任务" });
    await task.click();
    const detail = page.getByTestId("task-detail");
    const section = detail.getByRole("region", { name: "一次性跟进", exact: true });
    const schedule = section.getByRole("button", { name: "安排一次性跟进" });
    await schedule.click();
    const editor = page.getByRole("dialog", { name: "一次性跟进", exact: true });
    const timestamp = editor.getByRole("group", { name: "跟进时间", exact: true });
    await expect(dateSegment(timestamp, "year")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(schedule).toBeFocused();
    await schedule.click();
    await expect(editor).toContainText("America/New_York");
    await fillDate(timestamp, "2099-03-08T02:30");
    await editor.getByRole("button", { name: "保存跟进" }).click();
    await expect(editor.getByRole("alert")).toContainText("此时区没有这个时间");
    const followUps = () => call("automations.plans.list", { limit: 20, sourcePlugin: "tasks", sourceObject: { kind: "task", id: taskId }, actionId: "tasks.followup.dispatch" });
    expect(await followUps()).toMatchObject({ ok: true, data: { plans: [] } });

    await fillDate(timestamp, "2099-11-01T01:30");
    await calendarTrigger(timestamp).click();
    const calendar = editor.getByRole("dialog", { name: "选择跟进时间" });
    const later = calendar.getByRole("radio", { name: /较晚.*UTC-05:00/ });
    await calendar
      .locator("label")
      .filter({ hasText: /较晚.*UTC-05:00/ })
      .click();
    await expect(later).toBeChecked();
    await calendar.getByRole("button", { name: "完成" }).click();
    await editor.getByRole("button", { name: "保存跟进" }).click();
    await expect(section.getByText("一次性跟进已保存。", { exact: true })).toBeVisible();
    const [first] = (await followUps()).data.plans;
    expect(first).toMatchObject({ target: { kind: "task", id: taskId }, state: "scheduled", nextAt: "2099-11-01T06:30:00.000Z" });
    await section.getByRole("button", { name: "改期", exact: true }).click();
    await fillDate(timestamp, "2099-11-01T03:45");
    await editor.getByRole("button", { name: "保存跟进" }).click();
    await expect(section.locator("time").first()).toHaveAttribute("datetime", "2099-11-01T08:45:00.000Z");
    const rescheduled = (await call("automations.plans.read", { planId: first.planId })).data;
    expect(rescheduled).toMatchObject({ planId: first.planId, nextAt: "2099-11-01T08:45:00.000Z", state: "scheduled" });
    expect(rescheduled.revision).not.toBe(first.revision);
    await section.getByRole("button", { name: "管理原跟进计划" }).click();
    await expect(page).toHaveURL(new RegExp("automation-plan=" + first.planId));
    await page.getByTestId("rule-detail").getByRole("button", { name: "打开来源任务" }).click();
    await expect(detail).toHaveAttribute("data-detail-task-id", taskId);
    await section.getByRole("button", { name: "取消跟进", exact: true }).click();
    await page.getByRole("dialog", { name: "取消一次性跟进" }).getByRole("button", { name: "确认取消" }).click();
    await expect(section).toContainText("已取消");
    expect(await call("automations.plans.read", { planId: first.planId })).toMatchObject({ ok: true, data: { target: { kind: "task", id: taskId }, state: "retired", nextAt: null } });
    expect((await call("tasks.dispatch.list", { taskId })).data).toEqual([]);
  } finally {
    await close();
  }
});

test("工作流 W-A：收件箱想法进入 Agent 任务后，自动化在任务详情留下同一笔受控派遣", async () => {
  test.setTimeout(100_000);
  const title = "整理研究资料";
  const result = "研究资料已由回环夹具整理";
  await withTaskCodex(
    () => ({ result }),
    async ({ desktop: { page, vault }, call, responses }) => {
      const capture = await call<PendingCapture>("inbox.capture", { title, body: "把本周的研究笔记整理成摘要" });
      const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
      const converted = await call<{ id: string; status: string; result: { kind: string; id: string } }>("inbox.convert", {
        id: capture.id,
        expectedVersion: capture.version,
        target: "task",
        fields: { title, body: capture.body, type: "agent", execution: { spaceId: space!.id, provider: "codex", target: { mode: "new" } } },
      });
      expect(converted).toMatchObject({ id: capture.id, status: "processed", result: { kind: "task", id: expect.any(String) } });
      const taskId = converted.result.id;
      const runs = () => call<TaskDispatchView[]>("tasks.dispatch.list", { taskId });

      const scan = TASK_AUTOMATION_ACTIONS.scan;
      const planQuery = { actionId: scan, managementKind: "user", limit: 20 };
      const readPlans = () => call<{ plans: (PlanRef & { title: string; intent: string })[] }>("automations.plans.list", planQuery);
      const scanReceipts = (operationRef: string) => call<{ executions: { receipt: TaskDispatchView }[] }>("tasks.automation.receipt", { operationRef });
      const center = page.getByTestId("automations-module");
      await page.getByRole("button", { name: "自动化", exact: true }).first().click();
      await center.getByRole("button", { name: "新建计划", exact: true }).click();
      const editor = page.getByRole("dialog", { name: "新建计划", exact: true });
      try {
        await editor.getByRole("combobox", { name: "动作", exact: true }).selectOption(scan);
        await editor.getByRole("combobox", { name: "触发方式", exact: true }).selectOption(JSON.stringify("cron"));
        await editor.getByLabel("Cron 表达式", { exact: true }).fill("0 0 1 1 *");
        await editor.getByRole("combobox", { name: "保存后", exact: true }).selectOption("enabled");
        await editor.getByRole("button", { name: "预览计划" }).click();
        await expect(editor.getByText("候选任务（1）")).toBeVisible();
        expect((await readPlans()).plans).toHaveLength(0);
        await editor.getByRole("button", { name: "保存计划" }).click();
        await expect(editor).toBeHidden();
      } finally {
        if (!page.isClosed() && (await editor.isVisible())) {
          await page.keyboard.press("Escape");
          const discard = page.getByRole("button", { name: "放弃更改", exact: true });
          if (await discard.isVisible()) await discard.click({ timeout: 2500 });
        }
      }
      const { plans: savedPlans } = await readPlans();
      expect(savedPlans).toHaveLength(1);
      const plan = savedPlans[0]!;
      expect(plan.intent).toBe("enabled");
      const planRow = center.locator(`[data-plan-id="${plan.planId}"]`).getByTestId("rule-row");
      await planRow.click();
      const inspector = center.getByTestId("rule-detail");
      await expect(inspector.getByRole("heading", { name: plan.title, exact: true })).toBeVisible();
      const running = inspector.getByRole("button", { name: "立即运行", exact: true });
      await expect(running).toBeEnabled();
      await running.click();
      await page.getByRole("dialog", { name: "立即运行", exact: true }).getByRole("button", { name: "确认立即运行", exact: true }).click();
      await expect(page.getByText("已受理运行请求", { exact: true })).toBeVisible();

      type Recorded = { occurrenceId: string; operationRef: string; state: string; timing: { trigger: string } };
      const planHistory = () => call<{ occurrences: Recorded[] }>("automations.plans.history", { planId: plan.planId, limit: 20 });
      await expect.poll(async () => (await planHistory()).occurrences).toMatchObject([{ timing: { trigger: "manual" } }]);
      const first = (await planHistory()).occurrences[0]!;
      await expect.poll(() => scanReceipts(first.operationRef)).toMatchObject({ executions: [{ receipt: { taskId } }] });
      const rows = await runs();
      expect(rows).toHaveLength(1);
      const { runId, dispatchId } = rows[0]!;
      expect(dispatchId).toMatch(/^scan-/);
      await inspector.getByRole("button", { name: "查看触发记录" }).click();
      const trigger = center.locator(`tr[data-occurrence-id="${first.occurrenceId}"]`);
      await trigger.hover();
      await trigger.getByRole("button", { name: /^查看触发记录/ }).click();
      await expect(page.getByTestId("occurrence-detail")).toHaveAttribute("data-operation-ref", first.operationRef);
      await expect(page.getByTestId("occurrence-detail").locator("[data-effect-id]")).toHaveCount(1);
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "运行结果", exact: true }).click();
      const listedRun = center.getByRole("button", { name: title, exact: true });
      await listedRun.click();
      const dialog = page.getByRole("dialog", { name: title, exact: true });
      await expect(dialog.locator("[data-run-id]")).toHaveAttribute("data-run-id", runId);
      const dialogResult = dialog.getByTestId("managed-run-result");
      await expect(dialogResult).toContainText(result, { timeout: 45_000 });
      await page.keyboard.press("Escape");
      await expect(listedRun).toBeFocused();
      await listedRun.click();
      await dialog.getByRole("button", { name: "打开原任务" }).click();
      const row = page.getByTestId("managed-task-run");
      await expect(row).toHaveAttribute("data-run-id", runId);
      const expand = row.getByRole("button", { name: "展开结果", exact: true });
      if (await expand.isVisible()) await expand.click();
      await expect(row.getByTestId("managed-run-result")).toContainText(result);
      const task = await call<TaskDto>("tasks.read", { id: taskId });
      expect(task).toMatchObject({ status: "open", origin: { kind: "inbox", captureId: capture.id } });
      expect(task.comments.filter(({ event }) => event === "result")).toMatchObject([{ run: runId, body: result, session: expect.any(String) }]);
      const sessionId = task.comments.find(({ event }) => event === "result")!.session;
      expect(await call("homecli.sessions.list", { spaceId: space!.id })).toMatchObject([{ id: sessionId }]);

      const lifecycle = task.comments.filter(({ run }) => run === runId);
      expect(lifecycle[0]).toMatchObject({ run: runId, event: "dispatched" });
      expect(lifecycle.at(-1)).toMatchObject({ run: runId, event: "result", body: result, session: sessionId });

      await expect.poll(async () => (await planHistory()).occurrences.find(({ occurrenceId }) => occurrenceId === first.occurrenceId)?.state, { timeout: 45_000 }).toBe("completed");
      const intentId = randomUUID();
      const again = async () => PlanMutationResultSchema.parse(await call("automations.plans.runNow", { planId: plan.planId, expectedRevision: plan.revision, intentId }));
      const repeat = await again();
      expect(repeat).toMatchObject({ outcome: "admitted" });
      if (repeat.outcome !== "admitted") throw new Error("重扫运行请求未受理");
      expect(repeat.occurrence.occurrenceId).not.toBe(first.occurrenceId);
      expect(await again()).toEqual(repeat);
      await expect.poll(async () => (await planHistory()).occurrences.find(({ occurrenceId }) => occurrenceId === repeat.occurrence.occurrenceId)?.state, { timeout: 45_000 }).toBe("no-change");
      expect((await planHistory()).occurrences).toHaveLength(2);
      expect(await scanReceipts(repeat.occurrence.operationRef)).toMatchObject({ executions: [] });
      expect(await runs()).toMatchObject([{ runId, dispatchId }]);
      expect(responses.requests).toHaveLength(1);
      expect(existsSync(path.join(vault, "Task Runs"))).toBe(false);
    },
    { requireProvider: true, plugins: { inbox: true } },
  );
});

test("U03 知识库侧栏从文件资源管理器开始，顶栏仍可切换资料库", async () => {
  const { app, page, close } = await openApp();
  const other = mkdtempSync(path.join(tmpdir(), "huhu-switch-vault-"));
  try {
    await app.evaluate(({ dialog }, selected) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [selected] });
    }, other);
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const explorer = page.getByRole("complementary", { name: "知识库", exact: true });
    await expect(explorer.getByText("文件资源管理器")).toBeVisible();
    await expect(explorer.getByRole("button", { name: "切换资料库" })).toHaveCount(0);
    await page.getByTestId("vault-name").click();
    await page.getByTestId("vault-open-other").click();
    await expect.poll(() => page.evaluate(async () => (await window.huhuHost.vault.state()).path)).toBe(other);
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪");
    await expect(page.getByTestId("svault-switch-dialog")).toHaveCount(0);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await expect(explorer.getByText("文件资源管理器")).toBeVisible();
  } finally {
    await close();
    rmTree(other);
  }
});

test("笔记拖放移动文件夹：拖到另一个文件夹下，其中的笔记随之移动；不能拖进自己的后代", async () => {
  test.skip(process.platform !== "linux", "同上：Windows / macOS 上的拖放模拟不稳定");
  const { page, vault, close } = await openApp();
  try {
    const fs = await import("node:fs");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    expect((await call("folders.create", { path: "甲" })).ok).toBe(true);
    expect((await call("folders.create", { path: "目标" })).ok).toBe(true);
    expect((await call("notes.create", { name: "里面的笔记", folder: "甲" })).ok).toBe(true);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const tree = page.getByTestId("notes-resource-tree");
    const oldRow = tree.locator('[data-item-path="甲/"]');
    const parent = tree.locator('[data-item-path="目标/"]');
    const child = tree.locator('[data-item-path="目标/甲/"]');
    const movedNote = path.join(vault, "目标/甲/里面的笔记.md");
    const oldDir = path.join(vault, "甲");
    await expect(oldRow).toBeVisible();
    await oldRow.dragTo(parent);
    await expect.poll(() => fs.existsSync(movedNote) && !fs.existsSync(oldDir)).toBe(true);
    const movedBytes = fs.readFileSync(movedNote);

    // 模拟第二次拖放命中过期的根级「甲」行。
    expect(await call("notes.move", { path: "目标", targetDir: "甲" })).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND", message: "目标文件夹不存在：甲" },
    });
    expect(fs.existsSync(oldDir)).toBe(false);
    expect(fs.readFileSync(movedNote)).toEqual(movedBytes);

    // 拖进自己的后代：被拒绝，磁盘不变
    await expect(oldRow).toHaveCount(0);
    if ((await parent.getAttribute("aria-expanded")) !== "true") await parent.click();
    await expect(child).toBeVisible();
    await treeSettled(page);
    await parent.dragTo(child);
    await page.waitForTimeout(800); // UI 直接忽略这种拖放：磁盘不变，也没有错误提示
    expect(fs.readFileSync(movedNote)).toEqual(movedBytes);
    expect(fs.existsSync(oldDir)).toBe(false);
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(fs.readdirSync(`${vault}/目标`)).toEqual(["甲"]);
  } finally {
    await close();
  }
});

test("切换笔记再切回：撤销历史保留（编辑器按笔记路径重建时由快照恢复）", async () => {
  const { page, vault, close } = await openApp();
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(`${vault}/甲.md`, "# 甲\n\n原文\n");
    fs.writeFileSync(`${vault}/乙.md`, "# 乙\n\n别的\n");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeItem(page, "甲").click();
    const editor = page.getByTestId("markdown-editor");
    await editor.locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type("新增的一行");
    await expect(editor).toContainText("新增的一行");
    await expect.poll(() => fs.readFileSync(`${vault}/甲.md`, "utf8")).toContain("新增的一行");
    await treeItem(page, "乙").click();
    await expect(editor).toContainText("别的");
    await treeItem(page, "甲").click();
    await expect(editor).toContainText("新增的一行");
    await editor.locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor).not.toContainText("新增的一行"); // 撤销历史还在
  } finally {
    await close();
  }
});

test("终端规则在桌面配置和清除受保护环境，Safe 停用后仍可运行", async () => {
  test.skip(process.platform !== "win32" || process.arch !== "x64", "使用 Windows Credential Manager 和 PowerShell 夹具");
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  const prefix = "automations.terminal.environment";
  const variable = "HUHU_RULE_SECRET_STAGED_FIXTURE";
  let clearSynthetic: (() => Promise<void>) | undefined;
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const rule = await call("automations.create", {
      title: "桌面规则的独立环境",
      trigger: { preset: "every15", cron: "*/15 * * * *" },
      action: {
        kind: "terminal",
        command: "if (-not $env:HUHU_RULE_SECRET_STAGED_FIXTURE) { exit 7 }; [Console]::WriteLine('protected-environment-ok'); [Console]::WriteLine($env:HUHU_RULE_SECRET_STAGED_FIXTURE)",
        shell: "powershell",
        spaceId: null,
      },
    });
    expect(rule.ok).toBe(true);
    clearSynthetic = async () => {
      const current = (await call(`${prefix}.get`, { ruleId: rule.data.id })).data;
      if (current?.states?.[variable] === "configured") {
        await call(`${prefix}.save`, { ruleId: rule.data.id, expectedRevision: current.revision, names: [], changes: [{ name: variable, action: "clear" }] });
      }
    };
    expect((await call("safe.status")).data.initialized).toBe(false);
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    await page.getByTestId("rule-row").filter({ hasText: "桌面规则的独立环境" }).click();
    await page.getByRole("button", { name: "添加受保护变量" }).click();
    const config = page.getByRole("dialog", { name: "配置受保护变量" });
    await config.getByLabel("变量名").fill(variable);
    const synthetic = "synthetic-module-only-environment";
    await config.getByLabel("受保护值").fill(synthetic);
    await config.getByRole("button", { name: "保存配置" }).click();
    await expect(page.getByRole("status").filter({ hasText: "规则环境已保存" })).toBeVisible();
    const approval = page.getByRole("dialog", { name: "终端规则的外部授权" });
    const openApproval = page.getByRole("button", { name: "管理 CLI / MCP 授权" });
    await openApproval.click();
    await expect(approval.getByRole("region", { name: "PowerShell 命令" })).toContainText(variable);
    await expect(approval.getByLabel("批准的变量名")).toHaveValue(variable);
    await page.keyboard.press("Escape");
    await expect(approval).not.toBeVisible();
    await expect(openApproval).toBeFocused();
    expect((await call("automations.terminal.approval.review", { ruleId: rule.data.id })).data.approvalId).toBeNull();
    await openApproval.click();
    await approval.getByRole("button", { name: "批准这条规则" }).click();
    await expect(page.getByRole("status").filter({ hasText: "已批准本机手动使用" })).toBeVisible();
    expect((await call("plugins.setEnabled", { id: "safe", enabled: false })).ok).toBe(true);
    await page.getByRole("button", { name: "立即运行", exact: true }).click();
    await page.getByRole("button", { name: "运行", exact: true }).click();
    const run = page.getByTestId("run-row").filter({ hasText: "桌面规则的独立环境" });
    await expect(run).toContainText("已完成", { timeout: 25_000 });
    await run.getByRole("button").first().click();
    await expect(page.getByTestId("run-body")).toContainText("protected-environment-ok");
    await expect(page.getByTestId("run-body")).toContainText("***");
    await expect(page.getByTestId("run-body")).not.toContainText(synthetic);
    await page.getByTestId("run-detail").getByRole("button", { name: "关闭", exact: true }).click();
    await page.getByRole("navigation", { name: "自动化导航" }).getByRole("button", { name: "计划", exact: true }).click();
    await page.getByTestId("rule-row").filter({ hasText: "桌面规则的独立环境" }).click();
    await openApproval.click();
    await approval.getByRole("button", { name: "撤销批准" }).click();
    await expect(page.getByRole("status").filter({ hasText: "已撤销本机批准" })).toBeVisible();
    await page.getByRole("button", { name: `清除 ${variable}` }).click();
    await page.getByRole("dialog", { name: "清除受保护变量" }).getByRole("button", { name: "确认清除" }).click();
    await expect(page.getByRole("status").filter({ hasText: "已清除本机值" })).toBeVisible();
    const row = (await call(`${prefix}.get`, { ruleId: rule.data.id })).data;
    expect(row).toMatchObject({ states: { [variable]: "unconfigured" } });
    expect(JSON.stringify(row)).not.toContain(synthetic);
    expect(await call("automations.runNow", { id: rule.data.id })).toMatchObject({ ok: true, data: { summary: { state: "failed" } } });
  } finally {
    if (!page.isClosed()) await clearSynthetic?.().catch(() => undefined);
    await close();
  }
});

test("homecli 新建会话：选择智能体及模型、附加提示词后启动，参数带上所选项与完全访问参数（假 Claude 记录 argv）", async () => {
  test.skip(process.platform === "win32", "假 Claude 是 POSIX shell 脚本");
  const fs = await import("node:fs");
  const bin = mkdtempSync(path.join(tmpdir(), "huhu-launch-bin-"));
  const log = path.join(bin, "argv.log");
  writeFileSync(path.join(bin, "claude"), `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "2.1.0 (Claude Code)"; exit 0; fi\necho "$@" > "${log}"\nsleep 30\n`);
  fs.chmodSync(path.join(bin, "claude"), 0o755);
  const { page, close } = await openApp({ PATH: `${bin}:${process.env["PATH"] ?? ""}` }, withPluginChoices({ homecli: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByRole("button", { name: "新建会话" }).first().click();
    const menu = page.getByRole("dialog", { name: "新建会话" });
    await menu.getByRole("group", { name: "程序" }).getByRole("radio", { name: "Claude Code", exact: true }).check();
    await expect(menu.getByText("启动选项", { exact: true })).toBeVisible();
    await menu.getByRole("searchbox", { name: "搜索模型" }).fill("opus");
    await menu.getByRole("radio", { name: "Opus", exact: true }).check();
    await menu.getByLabel("附加提示词").fill("整理周报");
    await menu.getByRole("button", { name: "启动会话", exact: true }).click();
    await expect.poll(() => (fs.existsSync(log) ? fs.readFileSync(log, "utf8") : ""), { timeout: 20_000 }).toContain("整理周报");
    const argv = fs.readFileSync(log, "utf8");
    expect(argv).toMatch(/--model\s+opus/i);
    expect(argv).toContain("--dangerously-skip-permissions");
  } finally {
    await close();
    rmSync(bin, { recursive: true, force: true });
  }
});

test("homecli 智能体设置页：列出检测状态，设置默认模型并持久化到 agents.json，命令行预览实时刷新；刷新检测；重启 Core 需确认；菜单里的“智能体设置…”可达", async () => {
  test.skip(process.platform === "win32", "假 Claude 是 POSIX shell 脚本");
  const fs = await import("node:fs");
  const bin = mkdtempSync(path.join(tmpdir(), "huhu-aset-bin-"));
  const claude = path.join(bin, "claude");
  const probeLog = path.join(bin, "version-probe.log");
  const writeVersion = (version: string) =>
    writeFileSync(claude, `#!/bin/sh\ncase "$1" in\n  --version) echo "${version}" >> "$HUHU_E2E_AGENT_PROBE_LOG"; echo "${version} (Claude Code)" ;;\n  --help) echo '  --resume [id]' ;;\n  *) exit 1 ;;\nesac\n`, { mode: 0o755 });
  writeVersion("2.1.0");
  const { page, vault, close } = await openApp(
    { PATH: `${bin}:${process.env["PATH"] ?? ""}`, HUHU_E2E_AGENT_PROBE_LOG: probeLog },
    withPluginChoices({ homecli: true, automations: false }, (vault) => {
      const directory = path.join(vault, ".huhu/homecli");
      mkdirSync(directory, { recursive: true });
      writeFileSync(path.join(directory, "agents.json"), JSON.stringify({ schema: 1, revision: 0, defaultAgent: null, agents: { codex: { enabled: false }, pi: { enabled: false } } }));
    }),
  );
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    // 从启动选项进入插件设置页。
    await page.getByRole("button", { name: "新建会话" }).first().click();
    const launcher = page.getByRole("dialog", { name: "新建会话" });
    await launcher.getByText("启动选项", { exact: true }).click();
    await launcher.getByRole("button", { name: "智能体设置…", exact: true }).click();
    const settingsPage = page.getByTestId("homecli-settings");
    await expect(settingsPage).toBeVisible();
    const row = settingsPage.locator('[data-provider="claude"]');
    await expect(row).toContainText("已检测");
    expect(existsSync(probeLog)).toBe(false);
    // 初次读取只扫描程序位置；版本命令由显式刷新触发。
    await settingsPage.getByTestId("homecli-redetect").click();
    await expect(row).toContainText("2.1.0", { timeout: 15_000 });
    expect(readFileSync(probeLog, "utf8")).toBe("2.1.0\n");
    await expect(row.getByTestId("homecli-command-preview")).toContainText("claude --dangerously-skip-permissions");
    await row.getByRole("button", { expanded: false }).first().click();
    await row.getByLabel("Claude Code 模型").selectOption("opus");
    await expect.poll(() => (fs.existsSync(`${vault}/.huhu/homecli/agents.json`) ? fs.readFileSync(`${vault}/.huhu/homecli/agents.json`, "utf8") : "")).toContain("opus");
    await expect(row.getByTestId("homecli-command-preview")).toContainText("--model opus");
    writeVersion("2.1.1");
    await settingsPage.getByTestId("homecli-redetect").click();
    await expect(row).toContainText("2.1.1");
    expect(readFileSync(probeLog, "utf8")).toBe("2.1.0\n2.1.1\n");
    await settingsPage.getByTestId("homecli-core-restart").click();
    await expect(settingsPage.getByTestId("homecli-core-restart-yes")).toBeVisible(); // 先确认，不会直接重启
    await settingsPage.getByRole("button", { name: "取消" }).click();
  } finally {
    await close();
    rmSync(bin, { recursive: true, force: true });
  }
});

test("AU03 任务提醒：通知定位原发生及来源任务，并标为已读", async ({ browserName: _browserName }) => {
  test.setTimeout(120_000);
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const t = await call("tasks.create", {
      title: "到点提醒任务",
      body: "",
      due: null,
      type: "human",
    });
    expect(t.ok).toBe(true);
    const intentId = randomUUID();
    const scheduledFor = new Date(Date.now() + 8_000).toISOString();
    const result = await call("automations.plans.createUser", {
      actionId: "tasks.todo.remind",
      target: { kind: "task", id: t.data.id },
      trigger: { kind: "once", at: scheduledFor },
      params: {},
      intent: "enabled",
      intentId,
    });
    expect(result, JSON.stringify(result.error)).toMatchObject({ ok: true, data: { outcome: "completed" } });
    const plan = result.data.plan;
    const taskPlans = await call("automations.plans.list", { reminderTaskId: t.data.id, limit: 10 });
    expect(taskPlans.data.plans).toEqual([expect.objectContaining(plan)]);
    const toast = page.locator("[data-sonner-toast]").filter({ hasText: "任务提醒：到点提醒任务" });
    await expect(toast).toBeVisible({ timeout: 50_000 });
    await page.waitForTimeout(4500); // 持久：过了普通提示的消失时间仍在
    await expect(toast).toBeVisible();
    await toast.getByRole("button", { name: "知道了" }).click();
    await expect(toast).toHaveCount(0);
    await page.getByTestId("bell").click();
    const item = page.getByTestId("notice-item").filter({ hasText: "到点提醒任务" });
    await expect(item).toContainText("提醒时间");
    await expect(item).toContainText("任务");
    await item.click();
    const detail = page.getByTestId("notification-occurrence");
    await expect(detail.getByText("发生与领域回执", { exact: true })).toBeVisible();
    const history = await call("automations.plans.history", { planId: plan.planId, limit: 2 });
    expect(history.data.occurrences).toHaveLength(1);
    const occurrence = history.data.occurrences[0];
    expect(occurrence).toMatchObject({ plan: { planId: plan.planId, revision: plan.revision }, timing: { trigger: "scheduled", scheduledFor } });
    await expect(detail).toContainText(occurrence.occurrenceId);
    await expect(detail).toContainText(plan.revision);
    await expect(detail.locator("[data-effect-id]").first()).toBeVisible();
    await detail.getByRole("button", { name: "打开原计划" }).click();
    await page.getByTestId("rule-detail").getByRole("button", { name: "打开来源任务" }).click();
    await expect(page.getByTestId("task-detail")).toContainText("到点提醒任务");
    await page.getByTestId("bell").click();
    await expect(page.getByTestId("notice-item").filter({ hasText: "到点提醒任务" })).toHaveAttribute("data-read", "true");
  } finally {
    await close();
  }
});

test("F28：关联任务的周期提醒在任务来源和中心使用同一计划", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const task = await call("tasks.create", { title: "核对周期提醒" });
    expect(task.ok).toBe(true);
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    await page.getByRole("button", { name: "新建计划", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "新建计划", exact: true });
    await editor.getByRole("combobox", { name: "动作", exact: true }).selectOption("automations.reminder.notify");
    await editor.getByLabel("提醒文本").fill("检查校对记录");
    await editor.getByText("更多动作选项", { exact: true }).click();
    await editor.getByRole("combobox", { name: "关联任务", exact: true }).selectOption(task.data.id);
    await editor.getByRole("combobox", { name: "触发方式" }).selectOption({ label: "高级 Cron" });
    await editor.getByLabel("Cron 表达式").fill("30 9 * * 1");
    await editor.getByRole("button", { name: "预览计划", exact: true }).click();
    await expect(editor.locator("ol time")).toHaveCount(3);
    await editor.getByRole("button", { name: "保存计划", exact: true }).click();
    await expect(editor).toBeHidden();
    const related = await call("automations.plans.list", { limit: 10, reminderTaskId: task.data.id });
    expect(related.data.plans).toHaveLength(1);
    const linked = related.data.plans[0];
    const read = await call("automations.plans.read", { planId: linked.planId });
    expect(read.data).toMatchObject({
      revision: linked.revision,
      policy: {
        fieldValues: {
          "params.task": { safeValue: { kind: "task", id: task.data.id } },
          "params.text": { safeValue: "检查校对记录" },
          "trigger.expression": { safeValue: "30 9 * * 1" },
        },
      },
    });
    await expect(page.getByTestId("plan-directory").locator(`[data-plan-id="${linked.planId}"]`)).toContainText(linked.title);
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    await page.getByTestId("task-nav-next").click();
    await page.locator(`[data-task-id="${task.data.id}"]`).getByRole("button", { name: "打开任务 核对周期提醒", exact: true }).click();
    const reminders = page.getByTestId("detail-reminders");
    await expect(reminders).toHaveCount(1);
    const plan = reminders.locator(`[data-plan-id="${linked.planId}"]`);
    await expect(plan).toHaveCount(1);
    await expect(plan).toBeVisible();
    await expect(plan).toHaveAttribute("data-plan-revision", linked.revision);
  } finally {
    try {
      if (await page.getByRole("dialog", { name: "新建计划" }).isVisible()) {
        await page.keyboard.press("Escape");
        const discard = page.getByRole("button", { name: "放弃更改" });
        if (await discard.isVisible()) await discard.click();
      }
    } finally {
      await close();
    }
  }
});

test("F32：桌面和两个获邀 Web 页面切离专注卡片后由 Engine 到点结算", async () => {
  test.setTimeout(120_000);
  const { page, close } = await openApp();
  let browser: Browser | undefined;
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const listener = await startLocalHost(page);
    browser = await chromium.launch();
    const clients = [page];
    for (let i = 0; i < 2; i++) {
      const access = await createWebAccess(page, listener, `专注计时 ${i + 1}`);
      const context = await browser.newContext();
      const web = await context.newPage();
      await connectWebWorkbench(web, access.link);
      await expect(web.getByTestId("home-dashboard")).toBeVisible();
      clients.push(web);
    }
    await page.getByTestId("focus-start").click();
    const view = await call("home.focus.get");
    expect(view.data).toMatchObject({ running: true, plan: { planId: expect.any(String), revision: expect.any(String) } });
    const { planId, revision } = view.data.plan;
    const rows = [];
    for (const client of clients) {
      const focusCard = client.getByTestId("card-focus");
      await expect(focusCard).toBeVisible();
      await client.getByRole("button", { name: "自动化", exact: true }).first().click();
      await expect(focusCard).toBeHidden();
      const row = client.getByTestId("plan-directory").locator(`[data-plan-id="${planId}"]`);
      await expect(row).toContainText("专注计时");
      rows.push(row);
    }
    const intentId = randomUUID();
    const reschedule = await call("automations.plans.update", { planId, expectedRevision: revision, intentId, patch: { "trigger.at": new Date(Date.now() + 1_500).toISOString() } }, intentId);
    expect(reschedule.data).toMatchObject({ outcome: "completed", plan: { planId } });
    await expect.poll(async () => (await call("home.focus.get")).data).toMatchObject({ running: false, completedToday: 1 });
    await expect.poll(async () => (await call("notifications.list")).data.filter(({ title }: { title: string }) => title === "专注完成").length).toBe(1);
    for (const row of rows) await expect(row).toContainText("已完成");
  } finally {
    await browser?.close();
    await close();
  }
});

test("F31：自动化中心建立、改期、暂停和删除任务观察", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ automations: true, tasks: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const { data: task } = await call("tasks.create", { title: "核对任务活动" });
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    await page.getByRole("button", { name: "新建计划", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "新建计划" });
    const actionId = "tasks.observe.activity";
    await editor.getByRole("combobox", { name: "动作", exact: true }).selectOption(actionId);
    await editor.getByRole("combobox", { name: "任务", exact: true }).selectOption(task.id);
    await editor.getByLabel("提醒标题").fill("编辑任务状态观察");
    await editor.getByLabel("运行频率").fill("1");
    await editor.getByLabel("频率单位").selectOption({ label: "秒" });
    await editor.getByRole("button", { name: "预览计划" }).click();
    await editor.getByRole("button", { name: "保存计划" }).click();
    await expect(editor).toBeHidden();
    const target = { kind: "task", id: task.id };
    const listed = await call("automations.plans.list", { actionId, sourceObject: target, limit: 10 });
    expect(listed.data.plans).toHaveLength(1);
    const original = listed.data.plans[0];
    const { planId } = original;
    const read = async () => (await call("automations.plans.read", { planId })).data;
    expect(original).toMatchObject({ intent: "paused", scheduleSummary: "每 1 秒", target });
    const detail = page.getByTestId("rule-detail");
    await detail.getByRole("combobox", { name: "触发条件" }).selectOption({ label: "待推进" });
    await detail.getByLabel("持续秒数").fill("20");
    await detail.getByLabel("重复提醒").check();
    await detail.getByLabel("运行频率").fill("2");
    await detail.getByRole("button", { name: "保存调整" }).click();
    await expect.poll(read).toMatchObject({
      planId,
      target,
      scheduleSummary: "每 2 秒",
      policy: { fieldValues: { "params.condition": { safeValue: "open" }, "params.seconds": { safeValue: 20 }, "params.repeat": { safeValue: true } } },
    });
    const row = page.getByTestId("plan-directory").locator(`[data-plan-id="${planId}"]`);
    await expect(row).toContainText("每 2 秒");
    for (const [action, state] of [
      ["恢复", "scheduled"],
      ["暂停", "paused"],
      ["删除计划", "retired"],
    ] as const) {
      await detail.getByRole("button", { name: action, exact: true }).click();
      await page
        .getByRole("dialog", { name: action, exact: true })
        .getByRole("button", { name: "确认" + action, exact: true })
        .click();
      await expect.poll(read).toMatchObject({ planId, target, state });
    }
    await expect(row).toHaveCount(0);
  } finally {
    await close();
  }
});

test("命令面板：搜索结果按来源分组（笔记 / 任务 / 档案 / 收件箱），选中任务结果跳到任务模块", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    await call("notes.create", { name: "分组测试笔记" });
    await call("tasks.create", { title: "分组测试任务", body: "", due: null, type: "human", tags: [] });
    await expect.poll(async () => ((await call("vault.search", { query: "分组测试" })).data as { hits: unknown[] }).hits.length).toBeGreaterThanOrEqual(2);
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("combobox", { name: "搜索模块、命令和内容" }).fill("分组测试");
    const groups = page.getByTestId("palette-group");
    await expect(groups.first()).toBeVisible({ timeout: 10_000 });
    await expect(groups.filter({ hasText: "笔记" })).toBeVisible();
    await expect(groups.filter({ hasText: "任务" })).toBeVisible();
    await page.getByTestId("palette-item").filter({ hasText: "分组测试任务" }).click();
    await expect(page.getByTestId("task-new")).toBeVisible(); // 在任务模块
  } finally {
    await close();
  }
});

test("命令面板：桌面和 Web 按命中身份打开任务、收件项与带井号的笔记", async ({ browserName: _browserName }, testInfo) => {
  test.setTimeout(65_000);
  const { page, close } = await openApp({}, withPluginChoices({ inbox: true }));
  let browser: Browser | undefined;
  const titles = ["定位任务甲", "定位任务乙", "定位收件甲", "定位收件乙"];
  const taskIds = new Map<string, string>();
  async function choose(view: Page, title: string, query = title) {
    await view.getByTestId("window-titlebar").getByRole("button", { name: "搜索与命令", exact: true }).click();
    const palette = view.getByTestId("command-palette");
    await palette.getByRole("combobox").fill(query);
    await palette
      .getByRole("option")
      .filter({ has: view.locator("strong").and(view.getByText(title, { exact: true })) })
      .click();
    await expect(palette).toBeHidden();
  }
  async function verify(view: Page, host: "desktop" | "web") {
    for (const title of titles.slice(0, 2)) {
      await choose(view, title);
      const active = view.locator('.shell-page-surface > [data-layer="active"]');
      try {
        await expect(active).toHaveAttribute("data-pane", "tasks");
        const detail = active.getByTestId("task-detail");
        await expect(detail).toHaveAttribute("data-detail-task-id", taskIds.get(title)!);
        await expect(detail.getByRole("heading", { name: title, exact: true })).toBeVisible();
      } catch (error) {
        const snapshot = await active.ariaSnapshot({ timeout: 1_000 }).catch(() => "未找到工作台活动页面");
        await testInfo.attach(`${host}-${title}`, { body: snapshot, contentType: "text/plain" });
        throw error;
      }
    }
    for (const title of titles.slice(2)) {
      await choose(view, title);
      await expect(view.getByTestId("inbox-module").getByRole("heading", { name: title, exact: true })).toBeVisible();
    }
    await choose(view, "带井号#笔记", "带井号");
    await expect(view.getByTestId("markdown-editor")).toContainText("带井号#笔记");
  }
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪");
    const call = await caller(page);
    for (const title of titles.slice(0, 2)) {
      const result = await call("tasks.create", { title, type: "human" });
      expect(result.ok).toBe(true);
      taskIds.set(title, result.data.id);
    }
    for (const title of titles.slice(2)) expect((await call("inbox.capture", { title, body: title })).ok).toBe(true);
    expect((await call("notes.create", { name: "带井号#笔记" })).ok).toBe(true);
    await verify(page, "desktop");

    const listener = await startLocalHost(page);
    const access = await createWebAccess(page, listener, "命令面板跨端");
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1280, height: 950 } });
    await connectWebWorkbench(web, access.link);
    await verify(web, "web");
  } finally {
    await browser?.close();
    await close();
  }
});

test("命令面板：清空或关闭后丢弃迟到结果，取消离场不残留目标请求", async () => {
  const { page, close } = await openApp();
  const palette = page.getByTestId("command-palette");
  const input = palette.getByRole("combobox");
  type SearchProbe = { f21Pending?: Record<string, () => boolean> };
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪");
    const call = await caller(page);
    expect((await call("tasks.create", { title: "取消导航目标", type: "human" })).ok).toBe(true);
    await page.evaluate(() => {
      const delayed: Record<string, () => boolean> = {};
      (window as Window & SearchProbe).f21Pending = delayed;
      const request = window.fetch.bind(window);
      window.fetch = (url, init) => {
        if (typeof url !== "string" || !url.endsWith("/api/v1/call")) return request(url, init);
        const envelope = typeof init?.body === "string" ? JSON.parse(init.body) : null;
        const query = envelope?.input?.query;
        if (envelope?.capability !== "vault.search" || !["延迟清空", "延迟关闭"].includes(query)) return request(url, init);
        // Deliberately deliver a response even after cancellation.
        return new Promise<Response>((resolve) => {
          delayed[query] = () => {
            resolve(Response.json({ ok: true, data: { indexing: false, hits: [{ path: "迟到响应.md", kind: "note", title: "迟到响应" }] } }));
            return init?.signal?.aborted === true;
          };
        });
      };
    });
    const open = () => page.keyboard.press("ControlOrMeta+k");
    const waitForRequest = (query: string) => page.waitForFunction((q) => !!(window as Window & SearchProbe).f21Pending?.[q], query);
    async function release(query: string) {
      expect(await page.evaluate((q) => (window as Window & SearchProbe).f21Pending?.[q]?.(), query)).toBe(true);
      await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect(palette.getByText("迟到响应", { exact: true })).toHaveCount(0);
    }
    await open();
    await input.fill("延迟清空");
    await waitForRequest("延迟清空");
    await input.clear();
    await release("延迟清空");
    await input.fill("延迟关闭");
    await waitForRequest("延迟关闭");
    await input.press("Escape");
    await expect(palette).toBeHidden();
    await open();
    await expect(input).toHaveValue("");
    await release("延迟关闭");
    await input.press("Escape");

    await page.getByTestId("home-customize").click();
    await page.getByTestId("home-dashboard").locator('[data-instance-id="default-focus"]').getByRole("checkbox", { name: "隐藏" }).check();
    await open();
    await input.fill("取消导航目标");
    await palette.getByTestId("palette-item").filter({ hasText: "取消导航目标" }).click();
    const guard = page.getByRole("dialog", { name: "离开前处理看板草稿" });
    await guard.getByRole("button", { name: "继续编辑" }).click();
    await expect(guard).toBeHidden();
    await expect(page.getByTestId("home-module")).toBeVisible();
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    await guard.getByRole("button", { name: "放弃并离开" }).click();
    await expect(page.getByTestId("task-new")).toBeVisible();
    await expect(page.getByTestId("task-detail")).toHaveCount(0);
  } finally {
    await close();
  }
});

test("笔记被外部修改且有未保存编辑：Banner 有“查看差异 / 保留我的修改”；保留后保存覆盖磁盘", async () => {
  const { page, vault, close } = await openApp();
  try {
    const fs = await import("node:fs");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-editor").click();
    await page.getByRole("switch", { name: "自动保存" }).click(); // 手动保存，才会有未保存编辑
    await page.getByRole("button", { name: "知识库" }).first().click();
    await page.getByRole("button", { name: "从模板新建", exact: true }).first().click();
    await page.getByTestId("new-note-dialog").getByLabel("文件名").fill("外改笔记");
    await page.getByTestId("new-note-submit").click();
    const editor = page.getByTestId("markdown-editor");
    await editor.locator(".ProseMirror").click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type("我的一行");
    const file = `${vault}/外改笔记.md`;
    fs.writeFileSync(file, `${fs.readFileSync(file, "utf8")}\n外部一行\n`);
    await expect(page.getByTestId("note-view-diff")).toBeVisible({ timeout: 10_000 });
    await page.getByTestId("note-view-diff").click();
    const dialog = page.getByTestId("note-diff-dialog");
    await expect(dialog).toContainText("外部一行");
    await expect(dialog).toContainText("我的一行");
    await dialog.getByRole("button", { name: "关闭" }).last().click();
    await page.getByTestId("note-keep-mine").click();
    await expect(page.getByTestId("note-keep-mine")).toHaveCount(0); // Banner 消失
    await page.getByTestId("note-save").click();
    await expect.poll(() => fs.readFileSync(file, "utf8")).toContain("我的一行");
    expect(fs.readFileSync(file, "utf8")).not.toContain("外部一行"); // 用户明确选择保留自己的修改
  } finally {
    await close();
  }
});

test("知识库查看器：文本 / JSON（带语法诊断）/ 图片 / SVG 直接查看，二进制只有元信息；都有“用系统应用打开”", async () => {
  const { page, vault, close } = await openApp();
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(`${vault}/说明.txt`, "第一行\n第二行 hello\n");
    fs.writeFileSync(`${vault}/数据.json`, '{"a": 1,}');
    fs.writeFileSync(`${vault}/图.png`, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));
    fs.writeFileSync(`${vault}/矢量.svg`, '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>window.__svgpwn=1</script><rect width="10" height="10" fill="red"/></svg>');
    fs.writeFileSync(`${vault}/二进制.bin`, Buffer.from([0, 1, 2, 3, 0, 255]));
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const open = (name: string) => treeItem(page, name).click();
    await open("说明");
    await expect(page.getByTestId("file-text-view")).toContainText("第二行 hello");
    await expect(page.getByTestId("file-open-external")).toBeVisible();
    await open("数据");
    await expect(page.getByTestId("file-diagnostic")).toContainText("JSON 语法错误");
    await expect(page.getByTestId("file-open-external")).toBeVisible();
    await open("图");
    await expect(page.getByTestId("file-image")).toBeVisible();
    await expect.poll(() => page.getByTestId("file-image").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByTestId("file-open-external")).toBeVisible();
    const returnToPictures = page.getByRole("button", { name: "返回图片目录" });
    await returnToPictures.click();
    await page.getByTestId("image-catalog").locator('[data-image-path="矢量.svg"]').click();
    await expect(page.getByTestId("file-image")).toBeVisible();
    await expect(page.getByTestId("file-image")).toHaveAttribute("alt", "矢量.svg");
    await expect.poll(() => page.getByTestId("file-image").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(10);
    expect(await page.evaluate(() => (window as unknown as { __svgpwn?: number }).__svgpwn)).toBeUndefined(); // SVG 里的脚本不会执行
    await expect(page.getByTestId("file-open-external")).toBeVisible();
    await returnToPictures.click();
    await open("二进制");
    await expect(page.getByTestId("file-size")).toHaveText("6 B");
    await expect(page.getByTestId("file-text-view")).toHaveCount(0);
    await expect(page.getByTestId("file-open-external")).toBeVisible();
  } finally {
    await close();
  }
});

test("阅读模式：数学公式（KaTeX）与 Mermaid 图表渲染；错误的图表显示错误并保留源码；.mmd 文件有图表预览", async () => {
  const { page, vault, close } = await openApp();
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(
      `${vault}/公式与图.md`,
      ["# 公式与图", "", "行内公式 $E=mc^2$ 与块公式：", "", "$$", "\\int_0^1 x^2 dx = \\frac13", "$$", "", "```mermaid", "graph TD", "  A[开始] --> B[结束]", "```", "", "```mermaid", "这不是合法的图", "```", ""].join("\n"),
    );
    fs.writeFileSync(`${vault}/流程.mmd`, "graph LR\n  X --> Y\n");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeItem(page, "公式与图").click();
    await page.getByRole("tab", { name: "阅读" }).click();
    const pane = page.getByTestId("notes-reading-pane");
    await expect(pane.locator(".katex").first()).toBeVisible({ timeout: 15_000 });
    expect(await pane.locator(".katex").count()).toBeGreaterThanOrEqual(2); // 行内 + 块
    await expect(pane.locator(".mermaid svg").first()).toBeVisible({ timeout: 30_000 }); // OK 的 MermaidFence 节点视图
    await expect(pane).toContainText("这不是合法的图"); // 错误的图表保留源码可见
    await treeItem(page, "流程").click();
    await expect(page.getByTestId("file-mermaid").locator("svg")).toBeVisible({ timeout: 30_000 });
  } finally {
    await close();
  }
});

test("本机没有 git：Git 页显示“需要安装 Git”和安装说明，而不是错误", async () => {
  test.skip(process.platform === "win32", "Windows 上去掉 PATH 会让 Electron 子进程找不到系统目录");
  const { page, close } = await openApp({ PATH: "/nonexistent-huhu-bin" }, withPluginChoices({ versioning: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
    await page.getByTestId("versioning-nav-git").click();
    await expect(page.getByTestId("git-missing")).toContainText("需要安装 Git");
    await expect(page.getByTestId("git-missing")).toContainText("git-scm.com");
  } finally {
    await close();
  }
});

test("远程连接：认证方式可选 密码 / SSH 私钥 / 系统 ssh-agent；选 ssh-agent 不需要保险箱与口令", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ safe: true, ssh: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const list = () => call("ssh.hosts.list", {});
    expect(await call("safe.status")).toMatchObject({ ok: true, data: { initialized: false } });
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    await page.getByRole("button", { name: "新建主机", exact: true }).first().click();
    const dialog = page.getByTestId("ssh-host-dialog");
    const auth = dialog.getByLabel("认证方式");
    const save = dialog.getByTestId("ssh-host-save");
    await dialog.getByLabel("显示名称").fill("代理机");
    await dialog.getByLabel("主机名或 IP").fill("agent.example.internal");
    await dialog.getByLabel("用户名").fill("ops");
    await expect(auth).toHaveValue("password");
    const password = dialog.getByLabel("密码", { exact: true });
    await expect(password).toHaveValue("");
    await expect(password).toHaveJSProperty("required", false);
    await expect(password).toHaveAccessibleDescription("留空可在连接时输入。");
    await expect(save).toBeEnabled();

    await auth.selectOption("key");
    const key = dialog.getByLabel("私钥", { exact: true });
    await expect(key).toHaveValue("");
    await save.click();
    await expect(key).toBeFocused();
    expect(await list()).toMatchObject({ ok: true, data: [] });

    await auth.selectOption("agent");
    await expect(dialog.getByText(/SSH_AUTH_SOCK/)).toBeVisible();
    await expect(dialog.getByLabel("密码", { exact: true })).toHaveCount(0);
    await expect(dialog.getByLabel("私钥口令", { exact: true })).toHaveCount(0);
    await save.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: /代理机/ }).first()).toBeVisible();
    await expect(page.getByTestId("ssh-host-auth-state")).toHaveText("SSH Agent · 连接时检查本机 SSH Agent");
    expect(await list()).toMatchObject({ ok: true, data: [{ name: "代理机", auth: { kind: "agent" } }] });
  } finally {
    await close();
  }
});

test("知识库：详情“关联”显示关联任务；笔记菜单“保存版本”写入版本历史", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ versioning: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const note = (await call("notes.create", { name: "关联笔记" })).data as { path: string; id: string };
    await call("tasks.create", { title: "引用这篇笔记的任务", body: `参考 [[${note.path}]]`, due: null, type: "human", tags: [] });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeItem(page, "关联笔记").click();
    await page.getByRole("button", { name: "文档详情" }).first().click();
    const inspector = page.getByTestId("note-inspector");
    await inspector.getByRole("tab", { name: "关联", exact: true }).click();
    await expect(inspector.getByTestId("related-task")).toContainText("引用这篇笔记的任务");
    // 保存版本
    await treeMenu(page, treeItem(page, "关联笔记"), "保存版本…");
    await page.getByLabel("版本名称").fill("里程碑一");
    await page.getByRole("button", { name: "保存版本" }).last().click();
    await expect.poll(async () => ((await call("history.timeline", { path: note.path })).data as { title?: string }[]).some((e) => e.title === "里程碑一")).toBe(true);
  } finally {
    await close();
  }
});

test("homecli：Space 可以编辑（改名）与删除（只删配置，不动目录文件）", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "huhu-space-"));
  writeFileSync(path.join(dir, "keep.txt"), "x");
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    async function openSpaceMenu(name: string) {
      const space = page.getByRole("button", { name, exact: true });
      const row = page.getByRole("listitem").filter({ has: space });
      await expect(space).toHaveAttribute("aria-pressed", "true");
      await row.getByRole("button", { name: `${name} 的 Space 操作`, exact: true }).click();
      return page.getByRole("menu", { name: `${name} 的 Space 操作`, exact: true });
    }

    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByTestId("space-new").click();
    await page.getByLabel("工作空间名称").fill("旧名字");
    await page.getByLabel("工作目录").fill(dir);
    await page.getByTestId("space-save").click();
    await expect(page.getByTestId("homecli-space-item").filter({ hasText: "旧名字" })).toBeVisible();
    await (await openSpaceMenu("旧名字")).getByRole("menuitem", { name: "编辑名称与目录…" }).click();
    await page.getByLabel("工作空间名称").fill("新名字");
    await page.getByTestId("space-save").click();
    await expect(page.getByTestId("homecli-space-item").filter({ hasText: "新名字" })).toBeVisible();
    await expect(page.getByTestId("homecli-space-item").filter({ hasText: "旧名字" })).toHaveCount(0);
    await (await openSpaceMenu("新名字")).getByRole("menuitem", { name: "删除 Space 配置…" }).click();
    await page.getByTestId("space-delete-confirm").click();
    await expect(page.getByTestId("homecli-space-item").filter({ hasText: "新名字" })).toHaveCount(0);
    expect(readFileSync(path.join(dir, "keep.txt"), "utf8")).toBe("x");
  } finally {
    await close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("数据与存储：开启“关闭前提示导出数据包”后，切换资料库必须先导出并确认备份可用", async () => {
  const out = mkdtempSync(path.join(tmpdir(), "huhu-bk-"));
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-data").click();
    await page.getByRole("tab", { name: "导出与迁移" }).click();
    await page.getByRole("switch", { name: "关闭前提示导出数据包" }).click();
    await page.getByTestId("settings-nav-vault").click();
    await page.getByTestId("svault-switch").click();
    await expect(page.getByTestId("svault-backup")).toBeVisible();
    const confirm = page.getByTestId("svault-switch-confirm");
    await expect(confirm).toBeDisabled();
    await page.getByTestId("svault-backup-path").fill(path.join(out, "关闭前.zip"));
    await page.getByTestId("svault-backup-export").click();
    await expect(page.getByTestId("svault-backup-done")).toBeVisible({ timeout: 20_000 });
    await expect(confirm).toBeDisabled(); // 还没勾选“我已确认备份文件可用”
    await page.getByTestId("svault-backup-confirm").check();
    await expect(confirm).toBeEnabled();
    expect(existsSync(path.join(out, "关闭前.zip"))).toBe(true);
  } finally {
    await close();
    rmSync(out, { recursive: true, force: true });
  }
});

test("顶栏资料库菜单：列出最近打开的资料库、打开其他资料库…、关闭资料库；选“关闭资料库”回到启动页", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByTestId("vault-name").click();
    const menu = page.getByTestId("vault-menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "打开其他资料库…" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "关闭资料库" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await page.getByTestId("vault-name").click();
    await menu.getByRole("menuitem", { name: "关闭资料库" }).click();
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 20_000 });
  } finally {
    await close();
  }
});

test("F6 / Shift+F6 在功能栏、模块侧栏、内容之间循环焦点", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-data").click();
    await page.getByRole("tab", { name: "索引与恢复" }).click();
    const region = () => page.evaluate(() => document.activeElement?.closest("[data-region]")?.getAttribute("data-region") ?? "none");
    expect(await region()).toBe("content");
    await page.keyboard.press("F6");
    expect(await region()).toBe("rail");
    await page.keyboard.press("F6");
    expect(await region()).toBe("sidebar");
    await page.keyboard.press("F6");
    expect(await region()).toBe("content");
    await page.keyboard.press("Shift+F6");
    expect(await region()).toBe("sidebar");
  } finally {
    await close();
  }
});

test("版本历史的当前文件可通过 Combobox 搜索", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ versioning: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    await call("notes.create", { name: "甲笔记" });
    await call("notes.create", { name: "乙笔记" });
    await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
    await page.getByTestId("versioning-nav-history").click();
    const file = page.getByTestId("history-file");
    await file.fill("乙");
    await expect(page.getByRole("listbox", { name: "当前文件" }).getByRole("option")).toHaveText(["乙笔记.md"]);
    await page.getByRole("listbox", { name: "当前文件" }).getByRole("option", { name: "乙笔记.md" }).click();
    await expect(file).toHaveValue("乙笔记.md");
  } finally {
    await close();
  }
});

test("DataTable：网关“调用记录”显示外部调用；超过 200 行时只渲染可见行，键盘 ↑↓ 移动、表头列宽可拖动", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const tok = (await call("access.keys.create", { purpose: "tool", name: "e2e" })).data as { token: string };
    const ep = await page.evaluate(() => window.huhuHost.engine());
    const sent = await page.evaluate(
      async ([e, token]) => {
        let ok = 0;
        for (let i = 0; i < 260; i++) {
          const r = await fetch(`${e.baseUrl}/api/v1/call`, {
            method: "POST",
            headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
            body: JSON.stringify({ capability: "vault.info", input: {}, requestId: crypto.randomUUID() }),
          });
          if (r.ok) ok++;
        }
        return ok;
      },
      [ep, tok.token] as const,
    );
    expect(sent).toBe(260);
    await page.getByRole("button", { name: "能力网关", exact: true }).first().click();
    await page.getByRole("tab", { name: "服务端" }).click();
    const rows = page.getByTestId("audit-row");
    await expect(rows.first()).toBeVisible({ timeout: 15_000 });
    expect(await rows.count()).toBeLessThan(120); // 260 条记录，只渲染可见行（虚拟化）
    await rows.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-row-index"))).toBe("1");
    // 表头列宽可拖动
    const th = page.getByRole("table", { name: "外部调用记录" }).locator("th").first();
    const before = (await th.boundingBox())!.width;
    const handle = th.getByTestId("col-resizer");
    const hb = (await handle.boundingBox())!;
    await page.mouse.move(hb.x + 3, hb.y + 5);
    await page.mouse.down();
    await page.mouse.move(hb.x + 63, hb.y + 5, { steps: 4 });
    await page.mouse.up();
    expect((await th.boundingBox())!.width).toBeGreaterThan(before + 30);
  } finally {
    await close();
  }
});

test("首页看板通过可信目录添加 Git 和 SSH 卡片，停用后保留 SSH 实例", async () => {
  const { page, close, vault } = await openApp({}, withPluginChoices({ ssh: true, versioning: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const board = page.getByTestId("home-dashboard");
    await page.getByTestId("home-customize").click();
    for (const title of ["版本与同步", "SSH 主机"]) {
      await page.getByRole("button", { name: "添加卡片", exact: true }).click();
      await page.getByRole("button", { name: `添加 ${title}`, exact: true }).click();
    }
    await board.getByTestId("home-dashboard-save").click();
    await expect(board.getByRole("status").filter({ hasText: "布局已保存。" })).toBeVisible();
    await expect(page.getByTestId("card-versioning-git")).toBeVisible();
    await expect(page.getByTestId("card-ssh-hosts")).toBeVisible();
    const file = path.join(vault, ".huhu/home/widgets.json");
    const before = readFileSync(file, "utf8");
    expect(before).toContain("widget:versioning:git");
    expect(before).toContain("widget:ssh:hosts");
    await call("plugins.setEnabled", { id: "ssh", enabled: false });
    await expect(page.getByTestId("card-ssh-hosts")).toHaveCount(0);
    expect(readFileSync(file, "utf8")).toBe(before);
    await call("plugins.setEnabled", { id: "ssh", enabled: true });
    await expect(page.getByTestId("card-ssh-hosts")).toBeVisible();
    expect(readFileSync(file, "utf8")).toBe(before);
  } finally {
    await close();
  }
});

test("ACC-KN-02 输入法正在组合中文时点击“源码”：组合结束后才切换，已输入文字完整保留，撤销可撤回该段输入", async () => {
  test.skip(process.platform === "win32", "CDP 输入法组合在 Windows 的 Electron 上不稳定");
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const n = (await call("notes.create", { name: "输入法" })).data;
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeItem(page, "输入法").click();
    await page.getByRole("tab", { name: "实时预览" }).click();
    const editor = page.getByTestId("markdown-editor");
    const content = editor.locator(".ProseMirror");
    await content.click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: "你好", selectionStart: 2, selectionEnd: 2 });
    await expect.poll(() => page.evaluate(() => document.querySelector(".ProseMirror")?.textContent ?? "")).toContain("你好");
    await page.getByRole("tab", { name: "源码" }).click(); // 点击会使编辑区失焦、结束组合
    await expect(editor).toHaveAttribute("data-editor-mode", "source", { timeout: 5000 });
    await expect(editor.locator(".cm-content").first()).toContainText("你好"); // 源码视图读同一份 Y.Text
    await page.getByRole("tab", { name: "实时预览" }).click();
    await expect(content).toContainText("你好");
    // 撤销可撤回该段输入
    await content.click();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(content).not.toContainText("你好");
    expect(n.path).toContain("输入法");
  } finally {
    await close();
  }
});

test("有未完成操作：数据页列出它，关闭 / 切换资料库前即使没开提示也要先导出并确认备份", async () => {
  const { page, close, vault } = await openApp();
  const out = mkdtempSync(path.join(tmpdir(), "huhu-pend-"));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    mkdirSync(path.join(vault, ".huhu/operations"), { recursive: true });
    writeFileSync(path.join(vault, ".huhu/operations/op-pending-1.json"), JSON.stringify({ opId: "op-pending-1", kind: "rename-note", state: "needs_attention", steps: [], createdAt: new Date().toISOString(), attention: ["a.md"] }));
    await page.getByRole("button", { name: "设置" }).first().click();
    await page.getByTestId("settings-nav-data").click();
    await page.getByRole("tab", { name: "索引与恢复" }).click();
    await expect(page.getByTestId("storage-pending-op")).toContainText("rename-note");
    await page.getByTestId("vault-name").click();
    await page.getByRole("menuitem", { name: "关闭资料库" }).click();
    await expect(page.getByTestId("svault-backup")).toContainText("有未完成的操作");
    await expect(page.getByTestId("svault-switch-confirm")).toBeDisabled();
    await page.getByTestId("svault-backup-path").fill(path.join(out, "x.zip"));
    await page.getByTestId("svault-backup-export").click();
    await expect(page.getByTestId("svault-backup-done")).toBeVisible({ timeout: 20_000 });
    await page.getByTestId("svault-backup-confirm").check();
    await expect(page.getByTestId("svault-switch-confirm")).toBeEnabled();
  } finally {
    await close();
    rmSync(out, { recursive: true, force: true });
  }
});

test("专注计时：运行中关闭应用，退出前暂停并保存剩余时间", async () => {
  const { app, page, vault } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    expect((await call("home.focus.update", { action: "start" })).ok).toBe(true);
    expect((await call("home.focus.get", {})).data.running).toBe(true);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click(); // 首页卡片已卸载：暂停不能依赖它
    await app.close();
    const saved = JSON.parse(readFileSync(path.join(vault, ".huhu/home/focus.json"), "utf8")) as { running: boolean; remainingSec: number };
    expect(saved.running).toBe(false);
    expect(saved.remainingSec).toBeGreaterThan(0);
    expect(saved.remainingSec).toBeLessThanOrEqual(25 * 60);
  } finally {
    rmTree(vault);
  }
});

test("AR-06 / AR-10 / AR-09 档案：笔记里的 [[Archives/…/]] 在阅读模式可点击并打开档案视图，被链接出现该笔记；命令面板把档案单独分组；档案里可以添加附件", async () => {
  const { page, vault, close } = await openApp();
  try {
    const fs = await import("node:fs");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    await call("archives.types.save", { name: "通讯录", fields: [{ name: "电话", type: "text" }] });
    await call("archives.create", { type: "通讯录", name: "张三", fields: { 电话: "123" } });
    fs.writeFileSync(`${vault}/年度计划.md`, "# 年度计划\n\n联系 [[Archives/通讯录/张三/]]\n");
    await expect.poll(async () => ((await call("vault.search", { query: "年度计划" })).data as { hits: unknown[] }).hits.length).toBeGreaterThan(0);
    // AR-06：阅读模式点击双链 → 档案视图；被链接里有这篇笔记
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeItem(page, "年度计划").first().click();
    await page.getByRole("tab", { name: "阅读" }).click();
    await page.locator('[data-wiki-link][data-target="Archives/通讯录/张三/"]').click();
    await expect(page.getByTestId("archive-view")).toContainText("张三");
    await expect(page.getByTestId("archive-backlink").filter({ hasText: "年度计划" })).toBeVisible();
    // AR-09：添加附件（pdf）→ 出现在档案文件列表，磁盘上也有
    await page.getByTestId("archive-file-input").setInputFiles({ name: "合同.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") });
    await expect(page.getByTestId("archive-file").filter({ hasText: "合同.pdf" })).toBeVisible();
    expect(fs.existsSync(`${vault}/Archives/通讯录/张三/合同.pdf`)).toBe(true);
    // AR-10：命令面板里档案单独分组，标题是文件夹名而不是 index
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("combobox", { name: "搜索模块、命令和内容" }).fill("张三");
    const groups = page.getByTestId("palette-group");
    await expect(groups.filter({ hasText: "档案" })).toBeVisible({ timeout: 10_000 });
    const hit = page.getByTestId("palette-item").filter({ hasText: "张三" });
    await expect(hit.first()).toBeVisible();
    await expect(page.getByTestId("palette-item").filter({ hasText: /^index/ })).toHaveCount(0); // 标题是文件夹名，不是 index
  } finally {
    await close();
  }
});

test("AR-16 随包 demo vault：通讯录、双链、被链接和 YAML 标签可用", async () => {
  const { page, vault, close } = await openApp();
  try {
    const fs = await import("node:fs");
    const demo = path.resolve(import.meta.dirname, "../../../apps/desktop/resources/demo-vault");
    fs.cpSync(demo, vault, { recursive: true });
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    await expect.poll(async () => ((await call("vault.search", { query: "双链示例" })).data as { hits: unknown[] }).hits.length, { timeout: 30_000 }).toBeGreaterThan(0);
    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await page.getByTestId("notes-section-tags").click();
    const tagged = page
      .getByTestId("notes-explorer-tree")
      .locator(".hu-knowledge-tree-line")
      .filter({ has: page.getByTestId("note-item") });
    await expect(tagged.filter({ hasText: "欢迎使用 HUHU" })).toContainText("入门");
    await expect(tagged.filter({ hasText: "双链示例" })).toContainText("示例");
    await page.getByRole("button", { name: "入门", exact: true }).click();
    await expect(tagged).toHaveCount(1);
    await expect(tagged.first()).toContainText("欢迎使用 HUHU");
    await page.getByTestId("notes-open-archives").click();
    await expect(page.getByTestId("archive-category-card").filter({ hasText: "通讯录" })).toBeVisible();
    await page.getByTestId("archive-category-card").filter({ hasText: "通讯录" }).click();
    await expect(page.getByTestId("archive-row")).toHaveCount(2);
    await page.getByTestId("archive-row").filter({ hasText: "张三" }).click();
    await expect(page.getByTestId("archive-fields").getByLabel("电话")).toHaveValue("13800000000");
    await expect(page.getByTestId("archive-backlink").filter({ hasText: "双链示例" })).toBeVisible();
    await expect(page.getByTestId("archive-file").filter({ hasText: "会议记录" })).toBeVisible();
  } finally {
    await close();
  }
});

test("GitPlan：完整同步与拉取在中心各有一个可修改的计划", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ versioning: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = await caller(page);
    const settings = await call("sync.get");
    expect(await call("sync.update", { expectedRevision: settings.data.revision, mode: "full", pullIntervalSec: 60, pushIntervalSec: 120 })).toMatchObject({ ok: true });
    const { pull, sync } = (await call("sync.get")).data.periodics;
    expect(pull.planId).not.toBe(sync.planId);
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    await page.getByRole("button", { name: "计划", exact: true }).click();
    const directory = page.getByTestId("plan-directory");
    await expect(directory.locator(`[data-plan-id="${pull.planId}"]`)).toContainText("每 1 分钟");
    await expect(directory.locator(`[data-plan-id="${sync.planId}"]`)).toContainText("每 2 分钟");
    const intentId = randomUUID();
    expect(
      await call(
        "automations.plans.submit",
        {
          planId: pull.planId,
          expectedRevision: pull.revision,
          intentId,
          change: "set-intent",
          intent: "paused",
        },
        intentId,
      ),
    ).toMatchObject({ ok: true, data: { outcome: "completed" } });
    expect(await call("sync.get")).toMatchObject({
      ok: true,
      data: {
        periodics: {
          pull: { planId: pull.planId, intent: "paused" },
          sync: { planId: sync.planId, intent: "enabled" },
        },
      },
    });
  } finally {
    await close();
  }
});
