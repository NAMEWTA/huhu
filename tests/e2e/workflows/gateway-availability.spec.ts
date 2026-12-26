import { expect, test, type Page } from "@playwright/test";
import { fillDate } from "../helpers/date-fields.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function openMcp(page: Page) {
  await engineReady(page);
  await page.getByRole("button", { name: "MCP 管理", exact: true }).first().click();
  await expect(page.getByRole("tab", { name: "服务与策略" })).toHaveAttribute("aria-selected", "true");
}

test("新库默认启用管理插件并可检查内置能力，按键往返所属插件", async () => {
  const { page, close } = await openApp();
  try {
    await openMcp(page);
    const tools = page.getByTestId("mcp-tools");
    await expect(page.getByRole("button", { name: "复制客户端配置" })).toBeDisabled();
    await expect(page.getByRole("switch", { name: "启用 MCP 服务" })).not.toBeChecked();
    await page.getByRole("tab", { name: "工具目录", exact: true }).click();
    await expect(tools).not.toContainText("无法读取外部 MCP 目录");
    const filter = tools.getByRole("textbox", { name: "筛选能力" });
    await filter.fill("tasks.list");
    const item = tools.getByRole("button", { name: "查看能力 tasks.list", exact: true });
    await expect(item).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    for (const width of [1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const name = item.locator("code");
      const measure = await name.evaluate((code) => {
        const line = new Range();
        line.selectNodeContents(code);
        const frame = code.closest(".hu-data-table-scroll")!;
        const toggle = code.closest("tr")!.querySelector('[role="switch"]')!;
        return {
          lines: line.getClientRects().length,
          nameFits: code.scrollWidth <= code.clientWidth,
          fits: frame.scrollWidth <= frame.clientWidth + 1,
          switchFits: toggle.getBoundingClientRect().right <= frame.getBoundingClientRect().right,
        };
      });
      expect(measure).toEqual({ lines: 1, nameFits: true, fits: true, switchFits: true });
    }
    const scroller = tools.getByRole("region", { name: "滚动查看MCP 能力目录" });
    await scroller.press("F2");
    for (let i = 1; i < 5; i++) await page.keyboard.press("ArrowDown");
    const handle = tools.getByRole("button", { name: "调整“开放”列宽" });
    await expect(handle).toBeFocused();
    for (let i = 0; i < 16; i++) await handle.press("ArrowLeft");
    const toggle = tools.getByRole("switch", { name: "暴露 tasks.list", exact: true });
    const bounds = await toggle.evaluate((el) => {
      const cell = el.closest("td")!.getBoundingClientRect();
      const control = el.getBoundingClientRect();
      const state = el.previousElementSibling!;
      return {
        width: cell.width,
        hit: control.width,
        inside: control.left >= cell.left && control.right <= cell.right,
        textInside: state.getBoundingClientRect().left >= cell.left,
        full: !!state.textContent && state.parentElement!.title === state.textContent,
      };
    });
    expect(bounds.width).toBeCloseTo(60, 0);
    expect(bounds.hit).toBeGreaterThanOrEqual(42);
    expect(bounds).toMatchObject({ inside: true, textInside: true, full: true });
    await handle.press("Escape");
    await expect(scroller).toBeFocused();
    await item.press("Enter");
    const dialog = page.getByRole("dialog", { name: "能力详情" });
    await expect(dialog).toContainText("未选择开放");
    await dialog.getByRole("button", { name: "查看所属插件" }).press("Enter");
    const pane = page.locator('[data-pane="plugin:tasks"][data-layer="active"]');
    await expect(pane.getByTestId("plugin-detail").getByRole("heading", { name: "任务", exact: true })).toBeVisible();
    await expect(pane.getByTestId("plugin-permissions-runtime").getByTestId("plugin-capabilities")).toContainText(
      "tasks.list",
    );
    await page.getByRole("button", { name: "返回能力目录" }).press("Enter");
    await expect(filter).toHaveValue("tasks.list");
    await expect(item).toBeFocused();
  } finally {
    await close();
  }
});

test("停用 MCP 后状态栏进入插件中心，网关只提供 CLI、服务端和桌面宿主", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ mcp: false }));
  try {
    await engineReady(page);
    await expect(page.getByTestId("rail-module-mcp")).toHaveCount(0);
    await page.getByTestId("rail-module-gateway").click();
    await expect(page.getByTestId("gateway-module").getByRole("heading", { name: "CLI 命令行" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "MCP", exact: true })).toHaveCount(0);
    await expect(page.getByTestId("mcp-tools")).toHaveCount(0);
    const gateway = page.getByTestId("gateway-module");
    for (const [tab, heading] of [
      ["CLI", "命令行（huhu）"],
      ["服务端", "浏览器访问"],
      ["桌面宿主", "本机工作台"],
    ] as const) {
      await page.getByRole("tab", { name: tab, exact: true }).click();
      const overview = gateway.locator(".hu-gateway-overview").filter({
        has: page.getByRole("heading", { name: heading, level: 2, exact: true }),
      });
      await expect(overview).toBeVisible();
      await expect(overview.locator(":scope > .row")).toBeVisible();
      await expect(overview.locator(":scope > .row > .hu-badge")).toHaveCount(0);
    }
    await page.getByRole("tab", { name: "CLI", exact: true }).click();
    await expect(gateway.getByRole("heading", { name: "CLI 命令行" })).toBeVisible();
    await page.locator(".shell-status-bar").getByRole("button", { name: /MCP/ }).click();
    await expect(page.getByTestId("plugin-center")).toBeVisible();
    await expect(page.getByTestId("mcp-module")).toHaveCount(0);
  } finally {
    await close();
  }
});

test("端口错误与取消启动保持宿主原状，来源读取失败可重试并保留目录与导入校验", async () => {
  test.setTimeout(90_000);
  const { page, close } = await openApp({}, withPluginChoices({ mcp: true }));
  try {
    let fail = true;
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      if (fail && request.method() === "POST" && request.postDataJSON().capability === "mcp.sources.list") {
        await route.fulfill({
          json: { ok: false, error: { code: "INTERNAL", message: "来源暂不可读", retryable: false } },
        });
      } else await route.continue();
    });
    await openMcp(page);
    const status = async () => (await call<{ mcp: { enabled: boolean } }>(page, "gateway.get", {})).mcp;
    const before = await status();
    expect(before.enabled).toBe(false);
    await page.getByRole("tab", { name: "工具目录", exact: true }).click();
    const tools = page.getByTestId("mcp-tools");
    await expect(tools).toContainText("无法读取外部 MCP 目录");
    await tools.getByRole("textbox", { name: "筛选能力" }).fill("tasks.list");
    await expect(tools.getByRole("button", { name: "查看能力 tasks.list", exact: true })).toBeVisible();
    fail = false;
    await tools.getByRole("button", { name: "重试", exact: true }).click();
    await expect(tools).toContainText("全目录");
    await page.getByRole("tab", { name: "服务与策略", exact: true }).click();
    await page.getByTestId("gateway-mcp-config").click();
    const dialog = page.getByTestId("gateway-mcp-dialog");
    const port = dialog.getByLabel("本机端口");
    await port.fill("6000");
    await dialog.getByRole("button", { name: "保存端口" }).click();
    await expect(port).toHaveAttribute("aria-invalid", "true");
    await expect(port).toBeFocused();
    await dialog.getByRole("button", { name: "取消" }).click();
    await expect(dialog).toBeHidden();
    expect(await status()).toEqual(before);
    const toggle = page.getByRole("switch", { name: "启用 MCP 服务" });
    await toggle.press("Space");
    const confirmation = page.getByRole("dialog", { name: "启动 MCP 服务？" });
    await expect(confirmation.getByRole("button", { name: "取消" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(confirmation).toBeHidden();
    await expect(toggle).not.toBeChecked();
    expect(await status()).toEqual(before);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("tab", { name: "工具目录", exact: true }).click();
    for (const [name, id] of [
      ["资源", "resources"],
      ["资源模板", "templates"],
      ["提示词", "prompts"],
      ["工具", "tools"],
    ] as const) {
      await page.getByRole("tab", { name, exact: true }).click();
      await expect(page.getByTestId("mcp-" + id)).toBeVisible();
    }
    await page.getByRole("button", { name: "管理外部来源" }).press("Enter");
    await expect(page.getByRole("heading", { name: "外部 MCP 服务", exact: true })).toBeFocused();
    await page.getByRole("button", { name: "导入 JSON" }).click();
    const importer = page.getByRole("dialog", { name: "导入 MCP 配置" });
    await importer.getByRole("textbox").fill("{");
    await importer.getByRole("button", { name: "预览导入" }).click();
    await expect(importer).toContainText("MCP 导入 JSON 无效");
    await expect(importer.getByRole("button", { name: "提交所选变更" })).toBeDisabled();
    await importer.getByRole("button", { name: "取消" }).click();
    await expect(page.getByText(/还没有外部来源/)).toBeVisible();
  } finally {
    await close();
  }
});

test("切换后的知识工具按开放名单登记，网关与插件授权均无向量工具", async () => {
  const { page, close } = await openApp();
  try {
    await openMcp(page);
    type Entry = { plugin: string; name: string; exposable: boolean; selected: boolean | null; exposed: boolean };
    const entries = await call<Entry[]>(page, "capabilities.list", { includeInactive: true });
    const knowledge = entries.filter(
      (entry) => entry.plugin === "notes" && /^(knowledge|memory|wiki)\./.test(entry.name),
    );
    const allowed = [
      "knowledge.describe",
      "knowledge.search",
      "knowledge.read",
      "knowledge.context.get",
      "knowledge.context.check",
      "knowledge.sources.list",
      "knowledge.sessions.search",
      "knowledge.sessions.read",
      "knowledge.cite",
      "knowledge.sources.ingest",
      "memory.timeline",
      "memory.skills.list",
      "memory.skills.read",
      "memory.skills.export",
      "memory.remember",
      "memory.propose",
      "memory.skills.propose",
      "wiki.status",
      "wiki.pages",
      "wiki.lint",
      "wiki.history",
      "wiki.diff",
    ];
    expect(
      knowledge
        .filter((entry) => entry.exposable)
        .map((entry) => entry.name)
        .sort(),
    ).toEqual(allowed.sort());
    expect(knowledge.filter((entry) => !entry.exposable)).toHaveLength(24);
    expect(knowledge.filter((entry) => entry.selected || entry.exposed)).toEqual([]);
    const removed = ["knowledge.index.status", "knowledge.index.rebuild"];
    await page.getByRole("tab", { name: "工具目录", exact: true }).click();
    const tools = page.getByTestId("mcp-tools");
    const filter = tools.getByRole("textbox", { name: "筛选能力" });
    await filter.fill("knowledge.search");
    await expect(tools.getByRole("switch", { name: "暴露 knowledge.search" })).not.toBeChecked();
    for (const name of removed) {
      expect(entries.some((entry) => entry.name === name)).toBe(false);
      await filter.fill(name);
      await expect(tools.getByText("没有匹配的能力")).toBeVisible();
    }
    await page.getByRole("button", { name: "插件中心", exact: true }).first().click();
    await page.locator('[data-testid="plugin-row"][data-plugin="notes"]').click();
    const detail = page.locator('[data-pane="plugin:notes"][data-layer="active"]').getByTestId("plugin-capabilities");
    await expect(detail).toContainText("knowledge.search");
    for (const name of removed) await expect(detail).not.toContainText(name);
  } finally {
    await close();
  }
});

test("授权到期按库时间解释且不延长", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    await engineReady(page);
    const openIn = async (zone: string) => {
      await call(page, "settings.update", { patch: { dateTime: { zone } } });
      await page.reload();
      await openMcp(page);
    };
    const section = page.getByRole("region", { name: "Vault SSH 配置管理权" });
    const entry = section.getByRole("listitem").filter({ hasText: "CLI（本机）" });
    const expiresOn = "2099-12-31";
    const policy = () => call(page, "gateway.get", {});
    const stored = { toolAccess: { resources: { "ssh.management": [{ subject: "cli", expiresOn }] } } };
    await openIn("Asia/Taipei");
    await section.getByRole("button", { name: "授予管理权" }).click();
    const dialog = page.getByRole("dialog", { name: "授予 SSH 配置管理权" });
    await dialog.getByLabel("主体", { exact: true }).selectOption("cli");
    await fillDate(dialog, expiresOn);
    const expected = "本库时间 2100年1月1日 08:00 失效";
    await expect(dialog).toContainText(expected);
    await dialog.getByRole("button", { name: "保存管理授权" }).click();
    await expect(entry).toContainText(expected);
    expect(await policy()).toMatchObject(stored);
    // 只推进渲染进程时钟，跨过同一个 UTC 边界，另查引擎持久化的到期日。
    await page.clock.install({ time: new Date("2099-12-31T23:58:00Z") });
    await openIn("Pacific/Honolulu");
    await expect(entry).toContainText("本库时间 2099年12月31日 14:00 失效");
    await expect(entry).toContainText("有效");
    await page.clock.fastForward(120_000);
    await expect(entry).toContainText("已到期");
    expect(await policy()).toMatchObject(stored);
  } finally {
    await close();
  }
});
