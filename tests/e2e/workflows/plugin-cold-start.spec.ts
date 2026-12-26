import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import {
  ActionDirectorySchema,
  DOMAIN_AUTOMATION_ACTIONS,
  PlanListPageSchema,
  TASK_AUTOMATION_ACTIONS,
  type AccessKeyCreateResult,
  type CapabilityCatalogEntry,
  type PluginStatus,
} from "../../../packages/contracts/src/index.js";
import { initializeMcp, mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { AUTOMATION_DATABASE_PATH } from "../../../packages/vault/src/paths.js";
import { electronEnvironment, rmTree, root, stopVaultCore, testEnv } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

const defaults = ["automations", "notes", "tasks"];
const disabled = ["homecli", "ledger", "mail", "safe", "ssh", "versioning"];
const all = [...defaults, "mcp", ...disabled].sort();
const rail = (page: Page) => page.locator('[data-region="rail"]');
const moduleButton = (page: Page, id: string) => rail(page).locator(`[data-module-id="${id}"]`);
const pluginRow = (page: Page, id: string) => page.locator(`[data-testid="plugin-row"][data-plugin="${id}"]`);

interface ColdStartProbe {
  waiting: boolean;
  release(): void;
  stop(): { installed: string; pending: string[]; seen: string[]; firstRailFrame: string[]; frames: number };
}

declare global {
  interface Window {
    coldStart?: ColdStartProbe;
  }
}

// Installed in the main world before either workbench's first script. Hold the real
// request, recording even transient rail contributions between Playwright assertions.
function observeColdStart() {
  const installed = document.readyState;
  const pending = new Set<string>();
  const seen = new Set<string>();
  const gate = Promise.withResolvers<void>();
  let released = false;
  let frames = 0;
  let firstRailFrame: string[] = [];
  let frame = 0;
  const sample = () => {
    // Kernel metrics (e.g. card-notes) are host content. Plugin widgets have a dedicated section.
    for (const item of document.querySelectorAll('[data-module-id], .shell-home-widget[data-testid^="card-"]')) {
      const id = item.getAttribute("data-module-id") ?? item.getAttribute("data-testid")!.split("-")[1]!;
      seen.add(id);
      if (!released) pending.add(id);
    }
  };
  const tick = () => {
    const rail = document.querySelector('[data-region="rail"]');
    if (!released && rail) {
      if (!frames)
        firstRailFrame = Array.from(rail.querySelectorAll("[data-module-id]"), (item) =>
          item.getAttribute("data-module-id")!,
        );
      frames++;
    }
    sample();
    frame = requestAnimationFrame(tick);
  };
  const observer = new MutationObserver(sample);
  observer.observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-module-id", "data-testid"],
  });
  frame = requestAnimationFrame(tick);
  const original = window.fetch;
  const probe = {
    waiting: false,
    release() {
      sample();
      released = true;
      gate.resolve();
    },
    stop() {
      sample();
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.fetch = original;
      return { installed, pending: [...pending], seen: [...seen], firstRailFrame, frames };
    },
  };
  window.coldStart = probe;
  window.fetch = async (input, init) => {
    if (
      !released &&
      String(input).endsWith("/api/v1/call") &&
      typeof init?.body === "string" &&
      JSON.parse(init.body).capability === "plugins.list"
    ) {
      probe.waiting = true;
      await gate.promise;
    }
    return original.call(window, input, init);
  };
}

async function firstScreen(page: Page) {
  try {
    await page.waitForFunction(() => window.coldStart?.waiting);
    await expect(moduleButton(page, "plugins")).toBeVisible();
    await expect(page.locator('[data-instance-id="default-tasks"]')).toContainText("正在读取卡片目录");
    await page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
  } finally {
    await page.evaluate(() => window.coldStart?.release());
  }
  await engineReady(page);
  for (const id of defaults) await expect(moduleButton(page, id)).toBeVisible();
  await expect(page.getByTestId("card-tasks")).toBeVisible();
  const first = await page.evaluate(() => {
    if (!window.coldStart) throw new Error("首屏探针未安装");
    return window.coldStart.stop();
  });
  expect(first.installed).toBe("loading");
  expect(first.frames).toBeGreaterThan(0);
  expect(first.firstRailFrame).toContain("plugins");
  expect(first.firstRailFrame.filter((id) => all.includes(id))).toEqual([]);
  expect(first.pending.filter((id) => all.includes(id))).toEqual([]);
  expect(first.seen.filter((id) => all.includes(id)).sort()).toEqual([...defaults, "mcp"].sort());
  const list = await call<PluginStatus[]>(page, "plugins.list", {});
  expect(list.map(({ id }) => id).sort()).toEqual(all);
  await moduleButton(page, "plugins").click();
  for (const id of all) {
    const active = defaults.includes(id) || id === "mcp";
    expect(list.find((p) => p.id === id)).toMatchObject({
      origin: "builtin",
      selectionSource: "default",
      defaultEnabled: active,
      desiredEnabled: active,
      runtimeState: active ? "active" : "inactive",
      ...(!active && { reasonCode: "plugin-disabled" }),
    });
    await expect(pluginRow(page, id)).toBeVisible();
  }
  return {
    first,
    plugins: list
      .map(({ id, selectionSource, runtimeState, reasonCode }) => ({ id, selectionSource, runtimeState, reasonCode }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
}

async function schedules(page: Page, vault: string) {
  const { actions } = ActionDirectorySchema.parse(await call(page, "automations.plans.actions", {}));
  expect([...new Set(actions.map(({ pluginId }) => pluginId))].sort()).toEqual(defaults);
  const { plans, nextCursor } = PlanListPageSchema.parse(await call(page, "automations.plans.list", { limit: 100 }));
  expect(nextCursor).toBeNull();
  const rows = plans
    .map(({ planId, revision, actionId, source, state, nextAt }) => ({
      planId,
      revision,
      actionId,
      plugin: source.plugin,
      state,
      scheduled: Number(nextAt !== null),
    }))
    .sort((a, b) => a.planId.localeCompare(b.planId));
  expect(rows).toHaveLength(5);
  const scans = rows.filter(({ plugin }) => plugin === "tasks");
  expect(scans).toMatchObject([{ actionId: TASK_AUTOMATION_ACTIONS.scan, state: "scheduled", scheduled: 1 }]);
  const notes = rows.filter(({ plugin }) => plugin === "notes");
  const { knowledge, wiki } = DOMAIN_AUTOMATION_ACTIONS;
  expect(notes.map(({ actionId }) => actionId).sort()).toEqual([knowledge, knowledge, knowledge, wiki]);
  // A fresh vault has no model. The directory projects availability over
  // persisted state, while the scheduler must keep every Notes plan paused.
  for (const plan of plans.filter(({ source }) => source.plugin === "notes")) {
    const local = plan.actionId === knowledge && plan.target.id === "index";
    expect(plan).toMatchObject({
      intent: "paused",
      state: local ? "paused" : "blocked",
      availability: local ? { state: "ready" } : { state: "blocked", reason: "credentials-unavailable" },
      nextAt: null,
    });
  }

  // Inspect the complete scheduler store as well, including any rows hidden by discovery.
  const db = new DatabaseSync(path.join(vault, AUTOMATION_DATABASE_PATH), { readOnly: true, timeout: 5_000 });
  try {
    const stored = db
      .prepare(
        "SELECT plan_id AS planId, revision, action_id AS actionId, source_plugin AS plugin, state, next_at IS NOT NULL AS scheduled FROM plans",
      )
      .all();
    expect(stored).toHaveLength(rows.length);
    expect(stored).toEqual(expect.arrayContaining([...scans, ...notes.map((row) => ({ ...row, state: "paused" }))]));
    // The default scan may run on a quarter-hour boundary during startup.
    const unexpected = db
      .prepare("SELECT plan_id, occurrence_id FROM occurrences WHERE plan_id <> ?")
      .all(scans[0]!.planId);
    expect(unexpected).toEqual([]);
    return { rows, unexpected, actions: actions.map(({ actionId }) => actionId).sort() };
  } finally {
    db.close();
  }
}

async function cliDirectory(vault: string) {
  const cli = path.resolve(root, "../cli/dist/cli.mjs");
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [cli, "capabilities", "list", "--vault", vault, "--json"],
    { timeout: 15_000 },
  );
  const result = JSON.parse(stdout) as { ok: boolean; data: { name: string }[] };
  expect(result.ok).toBe(true);
  return result.data.map(({ name }) => name).sort();
}

test("旅程 1 · 全新 Vault 双端首屏、后台调度与 CLI 和公开 MCP 目录，全关后恢复", async ({ page: web }, info) => {
  test.setTimeout(120_000);
  const directory = mkdtempSync(path.join(tmpdir(), "huhu-cold-start-"));
  const vault = mkdtempSync(path.join(directory, "vault-"));
  const env = electronEnvironment({ ...testEnv(), HUHU_VAULT: vault });
  let app: ElectronApplication | undefined;
  try {
    // firstWindow() is already too late for a cold document. Register before the
    // real desktop main entry creates its first BrowserWindow, without a reload.
    const preload = path.join(directory, "observe.cjs");
    const setup = path.join(directory, "setup.cjs");
    writeFileSync(
      preload,
      `require("electron").contextBridge.executeInMainWorld({ func: ${observeColdStart.toString()} });`,
    );
    writeFileSync(
      setup,
      `const { app, session } = require("electron"); app.once("ready", () => session.defaultSession.registerPreloadScript({ type: "frame", filePath: ${JSON.stringify(preload)} }));`,
    );
    app = await electron.launch({
      args: ["-r", setup, root, "--no-sandbox", "--user-data-dir=" + path.join(directory, "desktop")],
      env,
    });
    const desktop = await app.firstWindow();
    const initial = await firstScreen(desktop);
    const before = await schedules(desktop, vault);
    const listener = await startLocalHost(desktop);
    const access = await createWebAccess(desktop, listener, "冷启动浏览器");
    await web.addInitScript(observeColdStart);
    const [, browser] = await Promise.all([
      connectWebWorkbench(web, access.link),
      web.waitForURL(access.origin + "/**").then(() => firstScreen(web)),
    ]);
    expect(browser.plugins).toEqual(initial.plugins);
    expect(await schedules(web, vault)).toEqual(before);
    expect(existsSync(path.join(vault, ".huhu/plugins.json"))).toBe(false);
    const cli = await cliDirectory(vault);
    expect(cli).toEqual([]);
    const key = await call<AccessKeyCreateResult>(desktop, "access.keys.create", {
      purpose: "tool",
      name: "冷启动目录",
    });
    const endpoint = access.origin + "/mcp";
    const closed = await mcpRequest(endpoint, key.token, initializeMcp);
    expect(closed.status).toBe(404);
    expect(await closed.json()).toMatchObject({ ok: false, error: { code: "NOT_FOUND", message: "MCP 服务未启用" } });
    await info.attach("cold-start.json", {
      contentType: "application/json",
      body: JSON.stringify({
        initial,
        browser,
        schedules: before,
        cli,
        mcpStatus: closed.status,
        generation: listener.generation,
      }),
    });

    const set = async (id: string, enabled: boolean) => {
      expect(await call(desktop, "plugins.setEnabled", { id, enabled })).toMatchObject({
        id,
        desiredEnabled: enabled,
        runtimeState: enabled ? "active" : "inactive",
      });
    };
    const catalog = await call<CapabilityCatalogEntry[]>(desktop, "capabilities.list", { includeInactive: true });
    const grants = ["tasks.list"];
    for (const id of disabled) {
      const entries = catalog.filter((entry) => entry.plugin === id);
      expect(entries.length, id).toBeGreaterThan(0);
      expect(
        entries.every(({ availability }) => availability === "plugin-disabled"),
        id,
      ).toBe(true);
      const read = entries.find(({ exposable, scope }) => exposable && scope === "read");
      if (read) grants.push(read.name);
    }
    await call(desktop, "gateway.mcp.update", { enabled: true });
    const handle = await openMcpSession(endpoint, key.token);
    const tools = async () => {
      const response = await mcpRequest(endpoint, key.token, mcpRpc("tools/list"), handle);
      expect(response.status).toBe(200);
      const { result } = (await response.json()) as { result: { tools: { name: string }[] } };
      return result.tools.map(({ name }) => name).sort();
    };
    expect(await tools()).toEqual([]);

    // Prove the disabled-plugin filter independently of the initially empty policy.
    for (const capability of grants) await call(desktop, "gateway.update", { capability, exposed: true });
    const permitted = { cli: await cliDirectory(vault), mcp: await tools() };
    expect(permitted).toEqual({ cli: ["tasks.list"], mcp: ["tasks_list"] });
    expect(await schedules(desktop, vault)).toEqual(before);
    await info.attach("public-directory.json", {
      contentType: "application/json",
      body: JSON.stringify({ grants, permitted, keyId: key.id, generation: listener.generation }),
    });

    for (const id of ["mcp", ...defaults]) await set(id, false);
    for (const page of [desktop, web]) {
      const plugins = await call<PluginStatus[]>(page, "plugins.list", {});
      expect(plugins.map(({ id }) => id).sort()).toEqual(all);
      expect(
        plugins.every((p) => !p.desiredEnabled && p.runtimeState === "inactive" && p.reasonCode === "plugin-disabled"),
      ).toBe(true);
      for (const id of defaults) await expect(moduleButton(page, id)).toHaveCount(0);
      await expect(pluginRow(page, "tasks")).toBeVisible();
    }
    expect(await cliDirectory(vault)).toEqual([]);
    expect((await mcpRequest(endpoint, key.token, mcpRpc("tools/list"), handle)).status).toBe(404);
    await pluginRow(web, "tasks").click();
    const toggle = web.getByTestId("plugin-detail").getByRole("switch", { name: "在此资料库启用" });
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    for (const page of [web, desktop]) {
      await expect(moduleButton(page, "tasks")).toBeVisible();
      const plugins = await call<PluginStatus[]>(page, "plugins.list", {});
      expect(plugins.filter((p) => p.runtimeState === "active").map(({ id }) => id)).toEqual(["tasks"]);
    }
    const recovered = await cliDirectory(vault);
    expect(recovered).toEqual(["tasks.list"]);
    await info.attach("plugin-recovery.json", {
      contentType: "application/json",
      body: JSON.stringify({ disabled: all, recovered }),
    });
  } finally {
    try {
      await app?.close();
    } finally {
      await stopVaultCore(vault, env);
      rmTree(directory);
    }
  }
});
