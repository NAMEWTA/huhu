import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import type { PluginStatus } from "../../../packages/contracts/src/index.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const status = async (page: Page, id: string) =>
  (await call<PluginStatus[]>(page, "plugins.list", {})).find((entry) => entry.id === id);

async function inspect(page: Page, id: string, external = false) {
  await page.setViewportSize({ width: 1360, height: 840 });
  await page
    .getByRole("navigation", { name: "功能图标栏" })
    .getByRole("button", { name: "插件中心", exact: true })
    .click();
  const center = page.getByTestId("plugin-center");
  if (external) await center.getByRole("tab", { name: /^外部 / }).click();
  await center.locator(`[data-testid="plugin-row"][data-plugin="${id}"]`).click();
  const detail = center.locator(`[data-pane="plugin:${id}"][data-layer="active"]`).getByTestId("plugin-detail");
  const toggle = detail.getByRole("switch", { name: "在此资料库启用" });
  await expect(toggle).toBeVisible();
  return { center, detail, toggle };
}
async function hitArea(toggle: Locator) {
  const size = await toggle.evaluate((node) => [node.clientWidth, node.clientHeight]);
  expect(Math.min(...size)).toBeGreaterThanOrEqual(44);
  return size;
}

test("插件中心拒绝旧版本选择，成功回执丢失后只重读，运行与工具开放独立", async () => {
  test.setTimeout(90_000);
  const { page, close } = await openApp({}, withPluginChoices({ tasks: false, mcp: true }));
  try {
    await engineReady(page);
    const { center, toggle } = await inspect(page, "tasks");
    const row = center.getByRole("switch", { name: "启用任务", exact: true });
    const original = await hitArea(toggle);
    await hitArea(row);
    await expect(toggle).not.toBeChecked();
    let writes = 0;
    let readAfterLoss = false;
    let dropped = false;
    await page.route("**/api/v1/call", async (route) => {
      const body = route.request().postDataJSON();
      if (dropped && body?.capability === "plugins.list") readAfterLoss = true;
      if (body?.capability !== "plugins.setEnabled" || body.input.id !== "tasks") return route.continue();
      if (++writes === 1) {
        const response = await route.fetch({
          postData: { ...body, input: { ...body.input, expectedVersion: "stale" } },
        });
        expect(await response.json()).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
        return route.fulfill({ response });
      }
      const accepted = await route.fetch();
      expect(await accepted.json()).toMatchObject({ ok: true, data: { desiredEnabled: true } });
      dropped = true;
      return route.fulfill({ status: 502, body: "" });
    });
    await toggle.press("Space");
    await expect(center.getByTestId("plugin-change-error")).toBeVisible();
    await expect(toggle).not.toBeChecked();
    expect(await status(page, "tasks")).toMatchObject({ desiredEnabled: false });
    await row.click();
    await expect(center.getByTestId("plugin-change-error")).toContainText("结果仍待确认");
    expect(readAfterLoss).toBe(true);
    expect(writes).toBe(2);
    await expect(row).toBeChecked();
    await expect(toggle).toBeChecked();
    expect(await hitArea(toggle)).toEqual(original);
    expect(await status(page, "tasks")).toMatchObject({ desiredEnabled: true, runtimeState: "active" });
    const capability = center
      .locator('[data-pane="plugin:tasks"][data-layer="active"]')
      .getByTestId("plugin-capabilities")
      .locator(".shell-plugin-capability")
      .filter({ has: page.getByText("tasks.list", { exact: true }) });
    await expect(capability).toContainText(/未开放|未确认授权/);
    await call(page, "gateway.update", { capability: "tasks.list", exposed: true });
    await center.getByRole("button", { name: "刷新插件状态" }).click();
    await expect(capability).toContainText("已选择开放");
    await expect(capability).toContainText("主体授权须另行核实");
    await expect(toggle).toBeChecked();
    expect(writes).toBe(2);
  } finally {
    await close();
  }
});

test("外部插件选择已保存但启动失败可重试，摘要变化后仅重新信任的版本在独立进程启动", async () => {
  test.setTimeout(120_000);
  const info = test.info();
  const { app, page, vault, close } = await openApp();
  try {
    await engineReady(page);
    const id = "daily-plugin-fixture";
    const source = info.outputPath("daily-extension");
    const log = info.outputPath("activations.log");
    const activations = () => readFileSync(log, "utf8").trim().split("\n").map(Number);
    mkdirSync(source, { recursive: true });
    writeFileSync(
      path.join(source, "huhu-plugin.json"),
      JSON.stringify({
        id,
        title: id,
        description: "启动与重信测试",
        version: "1.0.0",
        origin: "external",
        main: "main.mjs",
        defaultEnabled: false,
      }),
    );
    const script = `import { appendFileSync, existsSync } from "node:fs";
      export function activate() {
        const marker = ${JSON.stringify(log)};
        const first = !existsSync(marker);
        appendFileSync(marker, String(process.pid) + "\\n");
        if (first) throw new Error("首次启动失败");
      }`;
    writeFileSync(path.join(source, "main.mjs"), script);
    await call(page, "plugins.install", { source, grants: [] });
    const { detail, toggle } = await inspect(page, id, true);
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    const retry = detail.getByTestId("plugin-retry");
    await expect(retry).toHaveText("重试启动");
    await expect(toggle).toBeChecked();
    expect(await status(page, id)).toMatchObject({
      desiredEnabled: true,
      runtimeState: "failed",
      reasonCode: "activation-failed",
    });
    await retry.click();
    await expect.poll(() => status(page, id)).toMatchObject({ desiredEnabled: true, runtimeState: "active" });
    await expect(retry).toHaveCount(0);
    expect(activations()).toHaveLength(2);
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    const installed = path.join(vault, ".huhu/plugins/external", id, "1.0.0", "main.mjs");
    writeFileSync(installed, script + "\n// second");
    await toggle.click();
    const trust = page.getByTestId("plugin-trust-dialog");
    const digest = trust.getByTestId("plugin-trust-digest");
    await expect(digest).toBeVisible();
    const previous = await digest.innerText();
    expect(activations()).toHaveLength(2);
    writeFileSync(installed, script + "\n// final");
    await trust.getByTestId("plugin-trust-confirm").click();
    await expect(trust.getByTestId("plugin-trust-updated")).toBeVisible();
    await expect(digest).not.toHaveText(previous);
    expect(activations()).toHaveLength(2);
    await trust.getByTestId("plugin-trust-confirm").click();
    await expect.poll(() => status(page, id)).toMatchObject({ desiredEnabled: true, runtimeState: "active" });
    await expect(toggle).toBeChecked();
    expect(activations()).toHaveLength(3);
    const pid = activations()[2]!;
    expect(pid).toBeGreaterThan(0);
    expect(pid).not.toBe(app.process().pid);
    expect(pid).not.toBe(activations()[1]);
  } finally {
    await close();
  }
});
