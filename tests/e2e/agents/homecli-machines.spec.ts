import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { _electron as electron, expect, test } from "@playwright/test";
import { startHcMachineCore } from "../../../plugins/agent-cli/test/fixtures/hc-machine-core.js";
import { openApp, rmTree } from "../helpers/launch.js";
import { candidateEnvironment, candidatePackage, confirmCandidate, disposeCandidate } from "../helpers/candidate-package.js";
import { desktopCall } from "../ssh/workbench.js";
import type { MachineStatus } from "../../../plugins/agent-cli/src/shared/machines.js";

const id = () => `hc-terminal-${randomUUID()}`;
const packaged = Boolean(process.env["HUHU_TASK_JOURNEY_PACKAGE_ARTIFACT"]);
test.afterAll(disposeCandidate);

async function launch(coreEndpoint: string): Promise<Awaited<ReturnType<typeof openApp>>> {
  const overrides = { HUHU_HOMECLI_CORE_ENDPOINT: coreEndpoint, HUHU_HOMECLI_CORE_SESSION: "e2e-borrowed" };
  if (!packaged) return openApp(overrides);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-homecli-"));
  let app: Awaited<ReturnType<typeof electron.launch>> | undefined;
  try {
    app = await electron.launch({
      executablePath: (await candidatePackage()).executablePath,
      args: ["--no-sandbox", `--user-data-dir=${path.join(vault, "desktop")}`],
      env: { ...candidateEnvironment(), ...overrides, HUHU_VAULT: vault },
    });
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    await confirmCandidate(app, page);
    const application = app;
    return { app: application, page, vault, close: async () => { try { await application.close(); } finally { rmTree(vault); } } };
  } catch (error) {
    await app?.close();
    rmTree(vault);
    throw error;
  }
}

test("homecli 停用 SSH 后添加 HC machine 并在断线后重挂原终端", async () => {
  const core = await startHcMachineCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await desktopCall(page, "plugins.setEnabled", { id: "ssh", enabled: false });
    await page.getByRole("button", { name: "Agent CLI" }).first().click();
    await page.getByRole("button", { name: "HC 机器" }).click();
    const dialog = page.getByRole("dialog", { name: "HC 机器" });
    await expect(dialog.getByText(/0\.1\.22.*借用 Core/)).toBeVisible();
    await dialog.getByText("添加机器", { exact: true }).click();
    await dialog.getByLabel("连接方式").selectOption("via");
    const via = '"/fixture path/测试 relay" "a\\\"b"';
    await dialog.getByLabel("自定义命令", { exact: true }).fill(via);
    await dialog.getByLabel("机器名称").fill("box");
    await dialog.getByRole("button", { name: "添加", exact: true }).click();
    const machineRow = dialog.getByRole("listitem").filter({ hasText: "box" }).first();
    await expect(machineRow).toContainText("已连接");
    expect(core.calls.filter(({ method }) => method === "machine.add").at(-1)?.params).toMatchObject({ name: "box", via });
    await machineRow.getByRole("button", { name: "打开 Shell" }).click();
    await dialog.getByLabel("目标机目录").fill("/srv/app");
    await dialog.getByRole("button", { name: "确认" }).click();
    await expect(dialog.getByText("Shell · box · box/t3", { exact: true })).toBeVisible();
    await expect.poll(() => core.attached).toEqual(["box/t3"]);
    core.disconnect();
    const reconnect = dialog.getByRole("button", { name: "重新附着" });
    await expect(reconnect).toBeVisible();
    await reconnect.click();
    await expect.poll(() => core.attached).toEqual(["box/t3", "box/t3"]);
    core.dropRelay("box");
    await expect(reconnect).toBeVisible();
    await reconnect.click();
    await expect.poll(() => core.attached).toEqual(["box/t3", "box/t3", "box/t3"]);
    expect(core.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(1);
    expect(core.input).toEqual([]);
    expect([...core.terminals.keys()]).toContain("box/t3");
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
    expect(core.calls.map(({ method }) => method)).not.toContain("server.stop");
  }
});

test("homecli 区分机器协议重连和可见的官方登录终端", async () => {
  const core = await startHcMachineCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await desktopCall(page, "homecli.machines.add", { id: id(), target: { kind: "via", name: "box", command: "/fixture" }, interactive: false });
    const status = (await desktopCall<{ machines: MachineStatus[] }>(page, "homecli.machines.list")).machines[0]!;
    core.machines.get("box")!.state = "needs_login";
    await page.getByRole("button", { name: "Agent CLI" }).first().click();
    await page.getByRole("button", { name: "HC 机器" }).click();
    const dialog = page.getByRole("dialog", { name: "HC 机器" });
    const machineRow = dialog.getByRole("listitem").filter({ hasText: "box" }).first();
    await expect(machineRow).toContainText("需要登录");
    await machineRow.getByRole("button", { name: "重连", exact: true }).click();
    await expect.poll(() => core.calls.filter(({ method }) => method === "machine.connect").at(-1)?.params).toEqual({ machine: status.name });
    await machineRow.getByRole("button", { name: "登录", exact: true }).click();
    await expect(dialog.getByText(/^登录 box · t/)).toBeVisible();
    await expect.poll(() => core.attached).toEqual(["t1"]);
    const program = core.calls.find(({ method }) => method === "terminal.run")?.params;
    expect((program?.argv as string[]).slice(1)).toEqual(["machine", "login", "--", "box"]);
    expect(program?.env).toMatchObject({ HC_SOCKET: core.endpoint, HC_SESSION: "e2e-borrowed" });
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});
