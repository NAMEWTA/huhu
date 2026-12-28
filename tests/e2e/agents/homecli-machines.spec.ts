import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DOMAIN_AUTOMATION_ACTIONS, type PlanRef } from "../../../packages/contracts/src/index.js";
import { HerdrClient } from "../../../packages/herdr-client/src/index.js";
import { _electron as electron, expect, test } from "@playwright/test";
import { startHcMachineCore } from "../../../plugins/homecli/test/fixtures/hc-machine-core.js";
import { startHcHistoryCore } from "../../../plugins/homecli/test/fixtures/hc-history-core.js";
import { startHcTargetWorkspaces } from "../../../plugins/homecli/test/fixtures/hc-target-workspaces.js";
import { openApp, rmTree, withPluginChoices } from "../helpers/launch.js";
import {
  candidateEnvironment,
  candidatePackage,
  confirmCandidate,
  disposeCandidate,
} from "../helpers/candidate-package.js";
import { openWorkspaceTool } from "../helpers/homecli-tools.js";
import { desktopCall } from "../ssh/workbench.js";
import type { Space } from "../../../plugins/homecli/src/shared/space.js";
import type { MachineStatus } from "../../../plugins/homecli/src/shared/machines.js";
import type { WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";

const id = () => `hc-terminal-${randomUUID()}`;
const packaged = Boolean(process.env["HUHU_TASK_JOURNEY_PACKAGE_ARTIFACT"]);
test.afterAll(disposeCandidate);

async function launch(
  coreEndpoint: string,
  previousVault?: string,
  plugins: Readonly<Record<string, boolean>> = {},
): Promise<Awaited<ReturnType<typeof openApp>>> {
  const overrides = { HUHU_HOMECLI_CORE_ENDPOINT: coreEndpoint, HUHU_HOMECLI_CORE_SESSION: "e2e-borrowed" };
  if (!packaged) {
    const opened = await openApp(
      { ...overrides, ...(previousVault && { HUHU_VAULT: previousVault }) },
      previousVault ? undefined : withPluginChoices({ homecli: true, ...plugins }),
    );
    return previousVault
      ? {
          ...opened,
          vault: previousVault,
          close: async () => {
            await opened.close();
            rmTree(previousVault);
          },
        }
      : opened;
  }
  const vault = previousVault ?? mkdtempSync(path.join(tmpdir(), "huhu-e2e-homecli-"));
  let app: Awaited<ReturnType<typeof electron.launch>> | undefined;
  try {
    if (!previousVault) seedPluginPreferences(vault, { homecli: true, ...plugins });
    app = await electron.launch({
      executablePath: (await candidatePackage()).executablePath,
      args: ["--no-sandbox", `--user-data-dir=${path.join(vault, "desktop")}`],
      env: { ...candidateEnvironment(), ...overrides, HUHU_VAULT: vault },
    });
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    await confirmCandidate(app, page);
    const application = app;
    return {
      app: application,
      page,
      vault,
      close: async () => {
        try {
          await application.close();
        } finally {
          rmTree(vault);
        }
      },
    };
  } catch (error) {
    await app?.close();
    rmTree(vault);
    throw error;
  }
}

test("删除已登记的测试机器并保护本机", async () => {
  const core = await startHcMachineCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    await desktopCall(page, "homecli.machines.add", {
      id: id(),
      target: { kind: "via", name: "box", command: "/fixture" },
      interactive: false,
    });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByRole("button", { name: "机器管理", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "机器管理" });
    await expect(dialog.locator('[data-machine-id="local"]')).toBeVisible();
    await expect(dialog.locator('[data-machine-id="local"]').getByRole("button", { name: /删除机器/ })).toHaveCount(0);
    await dialog.getByRole("button", { name: "删除机器 box" }).click();
    await page.getByRole("button", { name: "确认删除" }).click();
    await expect(dialog.locator('[data-machine-id="host-box"]')).toHaveCount(0);
    await expect(dialog.locator('[data-machine-id="local"]')).toBeVisible();
    expect(core.calls.filter((row) => row.method === "machine.rm")).toHaveLength(1);
    expect((await desktopCall<{ machines: MachineStatus[] }>(page, "homecli.machines.list")).machines).toEqual([]);
  } finally {
    await app?.close();
    await core.close();
  }
});

test("homecli 停用 SSH 后添加 HC machine 并在断线后重挂原终端", async () => {
  const core = await startHcMachineCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint, undefined, { ssh: true });
    const { page } = app;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await desktopCall(page, "plugins.setEnabled", { id: "ssh", enabled: false });
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await page.getByRole("button", { name: "机器管理", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "机器管理" });
    const local = dialog.locator('[data-machine-id="local"]');
    const localSummary = local.locator(".homecli-machine-summary button");
    await expect(localSummary).toContainText("本机");
    await localSummary.click();
    await expect(local.getByText(/服务版本 0\.1\.22/)).toBeVisible();
    await dialog.getByRole("button", { name: "添加机器" }).click();
    await dialog.getByLabel("连接方式").selectOption("via");
    const via = '"/fixture path/测试 relay" "a\\\"b"';
    await dialog.getByLabel("自定义命令", { exact: true }).fill(via);
    await dialog.getByLabel("机器名称").fill("box");
    await dialog.getByRole("button", { name: "添加", exact: true }).click();
    const machineRow = dialog.locator('[data-machine-id="host-box"]');
    await machineRow.locator(".homecli-machine-summary button").click();
    await expect(machineRow).toContainText("已连接");
    expect(core.calls.filter(({ method }) => method === "machine.add").at(-1)?.params).toMatchObject({
      name: "box",
      via,
    });
    await machineRow.getByRole("button", { name: "打开 Shell" }).click();
    await dialog.getByLabel("目标机目录").fill("/srv/app");
    await dialog.getByRole("button", { name: "确认" }).click();
    await expect(
      dialog
        .getByRole("region", { name: "Shell · box", exact: true })
        .getByText("Shell · box · box/t3", { exact: true }),
    ).toBeVisible();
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
    await desktopCall(page, "homecli.machines.add", {
      id: id(),
      target: { kind: "via", name: "box", command: "/fixture" },
      interactive: false,
    });
    const status = (await desktopCall<{ machines: MachineStatus[] }>(page, "homecli.machines.list")).machines[0]!;
    core.machines.get("box")!.state = "disconnected";
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await page.getByRole("button", { name: "机器管理", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "机器管理" });
    const machineRow = dialog.locator('[data-machine-id="host-box"]');
    await machineRow.locator(".homecli-machine-summary button").click();
    await expect(machineRow).toContainText("未连接");
    await machineRow.getByRole("button", { name: "连接 box", exact: true }).click();
    await expect
      .poll(() => core.calls.filter(({ method }) => method === "machine.connect").at(-1)?.params)
      .toEqual({ machine: status.name });
    await expect(machineRow.locator(".homecli-machine-summary button")).toContainText("已连接");
    core.machines.get("box")!.state = "needs_login";
    await expect(machineRow.locator(".homecli-machine-summary button")).toContainText("需要登录");
    await expect(machineRow.getByRole("button", { name: "连接 box", exact: true })).toHaveCount(0);
    await machineRow.getByRole("button", { name: "登录", exact: true }).click();
    const login = dialog.getByRole("region", { name: "登录 box", exact: true });
    await expect(login.getByText("登录 box · t1", { exact: true })).toBeVisible();
    await expect(login.getByRole("application", { name: "登录 box", exact: true })).toBeVisible();
    await expect.poll(() => core.attached).toEqual(["t1"]);
    const program = core.calls.find(({ method }) => method === "terminal.run")?.params;
    expect(program?.argv).toEqual([expect.any(String), "machine", "login", "--", "box"]);
    expect(program?.env).toMatchObject({ HC_SOCKET: core.endpoint, HC_SESSION: "e2e-borrowed" });
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});

test("homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    core.write("host-box", "app/box-only.txt", "selected change\n");
    core.write("host-box", "app/staged.txt", "keep staged\n");
    core.runGit("host-box", ["add", "--", "staged.txt"]);
    core.runGit("host-box", ["worktree", "add", "-b", "topic", "../linked"]);
    core.write("host-box", "linked/readme.txt", "committed in worktree\n");
    core.runGit("host-box", ["commit", "-am", "unpushed topic work"], "linked");
    core.write("host-box", "linked/dirty.txt", "dirty worktree\n");
    app = await launch(core.endpoint);
    const { page } = app;
    for (const name of ["box", "lab"]) {
      await desktopCall(page, "homecli.machines.add", {
        id: id(),
        target: { kind: "via", name, command: "/fixture" },
        interactive: false,
      });
    }
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    const workbench = page.getByTestId("homecli-module");
    for (const name of ["box", "lab"]) {
      await workbench.getByRole("button", { name: `在 ${name} 新建 Space`, exact: true }).click();
      await page.getByLabel("工作空间名称", { exact: true }).fill(name);
      await page.getByLabel("工作目录", { exact: true }).fill("/srv/app");
      await page.getByTestId("space-save").click();
      const workspace = workbench
        .getByRole("region", { name, exact: true })
        .filter({ has: page.locator(".homecli-space-heading") });
      await workspace.getByRole("button", { name: "新建会话" }).click();
      await expect(
        page.getByTestId("launch-agent").and(page.locator(`[data-agent="${name === "box" ? "codex" : "claude"}"]`)),
      ).toBeEnabled();
      await page.getByTestId("launch-shell").click();
      await expect(workspace.getByTestId("workspace-pane")).toHaveAttribute("data-terminal-address", name + "/t3");
      await workspace.getByRole("button", { name: "工作区工具", exact: true }).click();
      const files = page.getByRole("complementary", { name: "工作区文件" });
      await files.getByRole("treeitem", { name: "readme.txt", exact: true }).click();
      await expect(files.getByLabel("所选文件")).toContainText(`host-${name} content`);
      await files.getByRole("button", { name: "关闭 工作区文件" }).click();
    }
    await workbench.getByTestId("homecli-space-item").filter({ hasText: "box" }).click();
    {
      const toggle = workbench.getByRole("button", { name: "工作区工具", exact: true });
      if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
      await workbench.getByRole("tab", { name: "变更", exact: true }).click();
    }
    const changes = page.getByRole("complementary", { name: "工作区变更" });
    await changes.getByRole("button", { name: "提交…" }).click();
    const commit = page.getByRole("dialog", { name: "确认提交文件" });
    await commit.getByLabel("提交说明").fill("selected target only");
    await commit.getByRole("checkbox", { name: /staged\.txt/ }).uncheck();
    await commit.getByRole("button", { name: "提交所选 1 个文件", exact: true }).click();
    await expect(changes.getByRole("treeitem", { name: /box-only\.txt/ })).toHaveCount(0);
    expect(core.runGit("host-box", ["show", "--pretty=format:", "--name-only", "HEAD"]).trim()).toBe("box-only.txt");
    expect(core.runGit("host-box", ["diff", "--cached", "--name-only"]).trim()).toBe("staged.txt");
    expect(core.runGit("host-lab", ["log", "-1", "--format=%s"]).trim()).toBe("initial");
    await workbench.getByTestId("homecli-space-item").filter({ hasText: "box" }).click({ button: "right" });
    await page
      .getByRole("menu", { name: "box 的 Space 操作" })
      .getByRole("menuitem", { name: "新建 Git 工作树…", exact: true })
      .click();
    const worktree = page
      .getByRole("region", { name: "Git 工作树" })
      .locator(".homecli-tools-worktree")
      .filter({ hasText: "/srv/linked" });
    await worktree.getByRole("button", { name: "移除…" }).click();
    const removal = page.getByRole("dialog", { name: "移除 worktree？" });
    await expect(removal.getByText("dirty.txt", { exact: true })).toBeVisible();
    await expect(removal.getByText(/unpushed topic work/)).toBeVisible();
    const remove = removal.getByRole("button", { name: "移除 worktree", exact: true });
    await expect(remove).toBeDisabled();
    await removal.getByRole("checkbox").check();
    core.write("host-box", "linked/dirty.txt", "same file saved after confirmation\n");
    await remove.click();
    await expect(removal.getByRole("alert")).toBeVisible();
    await removal.getByRole("button", { name: "取消", exact: true }).click();
    await worktree.getByRole("button", { name: "移除…" }).click();
    await removal.getByRole("checkbox").check();
    await remove.click();
    await expect(worktree).toHaveCount(0);
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});

test("homecli 同名远端历史分别预览和固定，恢复时在所选主机启动", async () => {
  const core = await startHcHistoryCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    for (const name of ["box", "lab"]) {
      await desktopCall(page, "homecli.machines.add", {
        id: id(),
        target: { kind: "via", name, command: "/fixture" },
        interactive: false,
      });
      await desktopCall(page, "homecli.workspaces.save", {
        machineId: `host-${name}`,
        name: `历史 ${name}`,
        directory: "/srv/app",
      });
    }
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const workbench = page.getByTestId("homecli-module");
    for (const name of ["box", "lab"]) {
      const project = workbench.getByTestId("homecli-space-item").filter({ hasText: `历史 ${name}` });
      await project.click();
      await project.click({ button: "right" });
      const actions = page.getByRole("menu", { name: `历史 ${name} 的 Space 操作` });
      await expect(actions).toBeVisible();
      await expect(actions.getByRole("menuitem", { name: "新建 Git 工作树…" })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(workbench.locator(".homecli-space-heading")).toHaveAttribute("data-machine", name);
      await openWorkspaceTool(page, "历史");
      const history = workbench.getByRole("region", { name: "目标机会话历史" });
      await expect(history.getByRole("tablist", { name: "历史提供方" })).toHaveCount(0);
      await history.getByRole("button", { name: "筛选历史" }).click();
      const providers = page.getByRole("group", { name: "启动程序" });
      await expect(providers.getByRole("button", { pressed: true })).toHaveCount(4);
      await page.keyboard.press("Escape");
      const row = history.getByTestId("history-item").filter({ hasText: `host-${name} 原句` });
      await row.getByRole("button", { expanded: false }).click();
      await expect(history.getByTestId("transcript-message").first()).toContainText(`host-${name} 原句`);
      await expect(history.getByText(`host-${name === "box" ? "lab" : "box"} 原句`, { exact: true })).toHaveCount(0);
      await row.getByRole("button", { name: /^固定会话 /u }).click();
      await expect(row).toContainText("已固定");
    }
    await workbench.getByRole("button", { name: "在原目录恢复", exact: true }).click();
    const confirmation = page.getByTestId("history-launch");
    const resume = confirmation.getByRole("button", { name: "恢复会话", exact: true });
    await expect(confirmation).toContainText("历史 lab");
    await expect(resume).toBeDisabled();
    await confirmation.getByRole("button", { name: "确认已核对目标机，原会话未运行" }).click();
    await resume.click();
    const canvas = workbench.getByRole("region", { name: "目标终端画布" });
    await expect(canvas.getByRole("tabpanel").getByTestId("workspace-pane")).toHaveAttribute(
      "data-terminal-address",
      /^lab\/t\d+$/u,
    );
    expect(core.calls.filter(({ method }) => method === "terminal.run").at(-1)?.params).toMatchObject({
      on: "host-lab",
      cwd: "/srv/app",
      argv: ["/opt/fixture/codex", "resume", expect.stringMatching(/^019a7c31/)],
    });
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});

test("U09 目标机历史拖至中心预选标签，拖至左缘确认后在原机分栏", async () => {
  const core = await startHcHistoryCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    await page.setViewportSize({ width: 1440, height: 900 });
    await desktopCall(page, "homecli.machines.add", {
      id: id(),
      target: { kind: "via", name: "lab", command: "/fixture" },
      interactive: false,
    });
    const space = await desktopCall<Space>(page, "homecli.workspaces.save", {
      machineId: "host-lab",
      name: "历史 lab",
      directory: "/srv/app",
    });
    const scope = { spaceId: space.id, spaceRevision: space.revision };
    const shellId = id();
    await desktopCall(page, "homecli.workspaces.launch", {
      ...scope,
      id: shellId,
      baseVersion: 0,
      target: { kind: "tab" },
      provider: "shell",
    });
    const runs = () => core.calls.filter(({ method }) => method === "terminal.run");
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const workbench = page.getByTestId("homecli-module");
    await workbench.getByTestId("homecli-space-item").filter({ hasText: "历史 lab" }).click();
    const canvas = workbench.getByRole("region", { name: "目标终端画布" });
    const panes = canvas.getByTestId("workspace-pane");
    await expect(panes).toHaveCount(1);
    {
      const toggle = workbench.getByRole("button", { name: "工作区工具", exact: true });
      if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
      await workbench.getByRole("tab", { name: "历史", exact: true }).click();
    }
    const row = workbench
      .getByRole("region", { name: "目标机会话历史" })
      .getByTestId("history-view")
      .filter({ hasText: "host-lab 原句" });
    await expect(row).toHaveAttribute("draggable", "true");
    const confirm = page.getByTestId("history-launch");
    await row.dragTo(panes.first());
    await expect(confirm.getByLabel("打开位置")).toHaveValue("tab");
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    expect(runs()).toHaveLength(1);
    const height = await panes.first().evaluate((node) => node.clientHeight);
    await row.dragTo(panes.first(), { targetPosition: { x: 8, y: height / 2 } });
    await expect(confirm.getByLabel("打开位置")).toHaveValue("left");
    const resume = confirm.getByRole("button", { name: "恢复会话", exact: true });
    await expect(resume).toBeDisabled();
    await confirm.getByRole("button", { name: "确认已核对目标机，原会话未运行" }).click();
    await resume.click();
    await expect(panes).toHaveCount(2);
    await expect(panes.first()).toHaveAttribute("data-active", "true");
    await expect(panes.last()).toHaveAttribute("data-session-id", shellId);
    const view = await desktopCall<WorkspaceView>(page, "homecli.layout.get", scope);
    expect(view.layout.tabs).toMatchObject([
      {
        pane: {
          axis: "columns",
          first: { sessionId: await panes.first().getAttribute("data-session-id") },
          second: { sessionId: shellId },
        },
      },
    ]);
    expect(runs()).toHaveLength(2);
    expect(runs()[1]?.params).toMatchObject({
      on: "host-lab",
      cwd: "/srv/app",
      argv: ["/opt/fixture/codex", "resume", expect.stringMatching(/^019a7c31/)],
    });
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});

test("自动化中心切换 HC 观察草稿的机器，并恢复、暂停和删除保存的计划", async () => {
  const core = await startHcHistoryCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint, undefined, { automations: true });
    const { page } = app;
    for (const name of ["box", "lab"]) {
      await desktopCall(page, "homecli.machines.add", {
        id: id(),
        target: { kind: "via", name, command: "/fixture" },
        interactive: false,
      });
    }
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    const plans = page.getByTestId("plan-directory");
    await plans.getByRole("button", { name: "新建计划" }).click();
    const editor = page.getByRole("dialog", { name: "新建计划" });
    const actionId = DOMAIN_AUTOMATION_ACTIONS.homecliObserve;
    await editor.getByLabel("动作", { exact: true }).selectOption(actionId);
    const machine = editor.getByLabel("会话或机器");
    const machineKey = (id: string) => JSON.stringify(["hc-machine", id, "fixture-engine-core", id]);
    await machine.selectOption({ label: "box" });
    await expect(machine).toHaveValue(machineKey("host-box"));
    await editor.getByLabel("提醒标题").fill("目标机连接观察");
    await editor.getByLabel("运行频率").fill("60");
    await editor.getByLabel("频率单位").selectOption({ label: "秒" });
    await editor.getByRole("button", { name: "预览计划" }).click();
    const save = editor.getByRole("button", { name: "保存计划" });
    await expect(save).toBeEnabled();
    await machine.selectOption({ label: "lab" });
    await expect(save).toBeDisabled();
    await editor.getByRole("button", { name: "预览计划" }).click();
    await save.click();
    await expect(editor).toBeHidden();

    const target = { kind: "homecli-observation", id: machineKey("host-lab") };
    const listed = await desktopCall<{ plans: PlanRef[] }>(page, "automations.plans.list", { actionId, limit: 10 });
    expect(listed.plans).toHaveLength(1);
    const { planId } = listed.plans[0]!;
    const read = () => desktopCall(page, "automations.plans.read", { planId });
    expect(await read()).toMatchObject({
      target,
      state: "paused",
      policy: { fixedFields: expect.arrayContaining([expect.objectContaining({ path: "target" })]) },
    });
    const row = plans.locator(`[data-plan-id="${planId}"]`);
    const detail = page.getByTestId("rule-detail");
    await expect(
      detail
        .locator("dl.automations-facts > dt")
        .filter({ hasText: /^执行目标$/u })
        .locator("+ dd"),
    ).toHaveText("lab");
    for (const [operation, state] of [
      ["恢复", "scheduled"],
      ["暂停", "paused"],
      ["删除计划", "retired"],
    ] as const) {
      await detail.getByRole("button", { name: operation, exact: true }).click();
      await page
        .getByRole("dialog", { name: operation, exact: true })
        .getByRole("button", { name: "确认" + operation, exact: true })
        .click();
      await expect.poll(read).toMatchObject({ planId, target, state });
    }
    await expect(row).toHaveCount(0);
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});

test("homecli 添加机器遇到需要登录或首次指纹时可在可见终端继续", async () => {
  const core = await startHcMachineCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    await page.getByRole("button", { name: "HomeCLI" }).first().click();
    await page.getByRole("button", { name: "机器管理", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "机器管理" });
    await dialog.getByRole("button", { name: "添加机器" }).click();
    for (const [index, target] of ["login-needed", "first-key"].entries()) {
      const name = `interactive-${index}`;
      await dialog.getByLabel("OpenSSH 目标或 Host 别名").fill(target);
      await dialog.getByLabel("机器名称").fill(name);
      await dialog.getByRole("button", { name: "添加", exact: true }).click();
      await dialog.getByRole("button", { name: "在终端中继续" }).click();
      await expect(
        dialog
          .getByRole("region", { name: "添加机器", exact: true })
          .getByText(`添加机器 · t${index + 1}`, { exact: true }),
      ).toBeVisible();
      expect(core.calls.filter(({ method }) => method === "terminal.run").at(-1)?.params.argv).toEqual([
        expect.any(String),
        "machine",
        "add",
        "--name",
        name,
        "--",
        target,
      ]);
    }
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});

test("#19 09 工作台在同路径双机查看文件，从 Space 树与搜索定位原终端", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    for (const name of ["box", "lab"]) {
      await desktopCall(page, "homecli.machines.add", {
        id: id(),
        target: { kind: "via", name, command: "/fixture" },
        interactive: false,
      });
      const space = await desktopCall<{ id: string; revision: number }>(page, "homecli.workspaces.save", {
        machineId: `host-${name}`,
        name: `项目 ${name}`,
        directory: "/srv/app",
      });
      const scope = { spaceId: space.id, spaceRevision: space.revision };
      const layout = await desktopCall<WorkspaceView>(page, "homecli.layout.get", scope);
      await desktopCall(page, "homecli.workspaces.launch", {
        ...scope,
        baseVersion: layout.version,
        target: { kind: "tab" },
        provider: "shell",
        id: id(),
      });
      const origin = core.terminals.get(`${name}/t3`)!;
      Object.assign(origin, {
        title: "同名 Agent",
        status: { state: "blocked", app: "codex" },
        status_ms: 1_796_024_100_000,
      });
      const child = { ...origin, address: `${name}/t9`, pid: 4890, created_ms: origin.created_ms + 100, labels: {} };
      Object.assign(child, {
        parent: origin.address,
        title: "原 Agent 的子项",
        status: { state: "working", app: "pi" },
      });
      core.terminals.set(child.address, child);
    }
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await expect(page.getByRole("complementary", { name: "会话历史", exact: true })).toHaveCount(0);
    for (const name of ["box", "lab"]) {
      await page
        .getByTestId("homecli-space-item")
        .filter({ hasText: `项目 ${name}` })
        .click();
      await page.getByRole("button", { name: "工作区工具", exact: true }).click();
      const files = page.getByRole("complementary", { name: "工作区文件", exact: true });
      await files.getByRole("treeitem", { name: "readme.txt", exact: true }).click();
      await expect(files.getByLabel("所选文件")).toContainText(`host-${name} content`);
      await files.getByRole("button", { name: "关闭 工作区文件" }).click();
      const agents = page
        .getByRole("region", { name: "机器与 Space", exact: true })
        .getByRole("region", { name, exact: true });
      await expect(agents.getByRole("button").and(page.locator(`[title="同名 Agent · ${name}/t3"]`))).toHaveAttribute(
        "title",
        new RegExp(`${name}/t3`),
      );
      await agents
        .getByRole("button")
        .and(page.locator(`[title="原 Agent 的子项 · ${name}/t9"]`))
        .click();
      const terminal = page.getByTestId("homecli-live-terminal");
      await expect(terminal).toContainText(`${name}/t9`);
      await expect(terminal.locator(".xterm-helper-textarea")).toBeFocused();
      await expect.poll(() => core.attached.at(-1)).toBe(`${name}/t9`);
      await page.getByRole("button", { name: "返回", exact: true }).click();
      await expect(terminal).toHaveCount(0);
      await page.getByRole("button", { name: "转到工作区或 Agent（Ctrl+K）" }).press("Control+k");
      const search = page.getByRole("dialog", { name: "转到工作区或 Agent" });
      await search.getByRole("searchbox").fill("同名 Agent");
      await search.getByRole("button", { name: new RegExp(`${name}/t3`) }).click();
      await expect(page.getByRole("region", { name: "目标终端画布" }).getByRole("tabpanel")).toBeVisible();
    }
    await page.setViewportSize({ width: 800, height: 600 });
    const active = page.getByRole("region", { name: "项目 lab", exact: true });
    await active.getByRole("button", { name: "工作区工具", exact: true }).click();
    await page.getByRole("button", { name: "关闭 工作区文件" }).click();
    await expect(
      active.getByRole("region", { name: "目标终端画布" }).getByRole("tabpanel").getByRole("application"),
    ).toBeVisible();
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});

test("P04 接入宿主模式的测试端点，关闭视图和窗口保留共享 Core", async () => {
  const core = await startHcMachineCore(({ method }) =>
    method === "machine.exec"
      ? {
          result: {
            code: 0,
            stdout: Buffer.from("Linux x86_64\n").toString("base64"),
            stderr: "",
            truncated: false,
            timed_out: false,
          },
        }
      : undefined,
  );
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await openApp(
      { HC_SOCKET: core.endpoint, HC_SESSION: "fake-shared", HUHU_HOMECLI_ISOLATED_CORE: "0" },
      withPluginChoices({ homecli: true }),
    );
    const { page } = app;
    await desktopCall(page, "homecli.machines.add", {
      id: id(),
      target: { kind: "via", name: "ubuntu26", command: "/fixture" },
      interactive: false,
    });
    const live = {
      pid: 7342,
      created_ms: Date.now(),
      state: "live",
      labels: {},
      finished_ms: null,
      exit_code: null,
      cwd: "/srv/app",
    };
    core.terminals.set("ubuntu26/t23z", {
      ...live,
      address: "ubuntu26/t23z",
      title: "外部 Pi",
      status: { state: "working", app: "pi" },
    });
    core.terminals.set("t5", {
      ...live,
      address: "t5",
      title: "结束的 Codex",
      state: "finished",
      finished_ms: live.created_ms + 500,
      exit_code: 0,
      argv: ["codex"],
    });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const workbench = page.getByTestId("homecli-module");
    const host = workbench
      .getByRole("region", { name: "机器与 Space", exact: true })
      .getByRole("region", { name: "ubuntu26", exact: true });
    await expect(host.getByRole("button", { name: "ubuntu26", exact: true })).toBeVisible();
    await host.getByRole("button", { name: /未归类/ }).click();
    const inbox = workbench.getByRole("region", { name: "ubuntu26 / 未归类", exact: true });
    await expect(inbox.getByText("结束的 Codex")).toHaveCount(0);
    await inbox.getByRole("button", { name: /外部 Pi/ }).click();
    await expect(workbench.getByTestId("homecli-live-terminal")).toContainText("ubuntu26/t23z");
    await expect.poll(() => core.attached.at(-1)).toBe("ubuntu26/t23z");
    await workbench.getByRole("button", { name: "返回", exact: true }).click();
    await expect(workbench.getByTestId("homecli-live-terminal")).toHaveCount(0);

    await app.close();
    app = undefined;
    expect(core.terminals.get("ubuntu26/t23z")?.state).toBe("live");
    expect(core.calls.some(({ method }) => method === "server.stop" || method === "terminal.kill")).toBe(false);
  } finally {
    await app?.close();
    await core.close();
  }
});

test("P04 同目录派生保存与最后退出", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    for (const name of ["box", "lab"]) {
      await desktopCall(page, "homecli.machines.add", {
        id: id(),
        target: { kind: "via", name, command: "/fixture" },
        interactive: false,
      });
    }
    const live = { pid: 7342, created_ms: Date.now(), state: "live", labels: {}, finished_ms: null, exit_code: null };
    core.terminals.set("box/t3", { ...live, address: "box/t3", title: "外部 Shell 一", cwd: "/srv/app" });
    core.terminals.set("box/t4", { ...live, address: "box/t4", title: "外部 Shell 二", cwd: "/srv/app/" });
    core.terminals.set("lab/t3", { ...live, address: "lab/t3", title: "实验机 Shell", cwd: "/srv/app" });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const machine = (name: string) => page.getByRole("region", { name, exact: true });
    const box = machine("box").getByRole("button", { name: /未归类/ });
    const lab = machine("lab").getByRole("button", { name: /未归类/ });
    await expect(box).toHaveText("未归类 · 2");
    await expect(lab).toHaveText("未归类 · 1");
    expect(await desktopCall(page, "homecli.workspaces.list", {})).toEqual([]);

    await box.click();
    const inbox = page.getByRole("region", { name: "box / 未归类", exact: true });
    await expect(inbox.getByTestId("homecli-derived-space")).toHaveCount(1);
    await expect(inbox.getByRole("heading", { name: "/srv/app 2 个会话" })).toBeVisible();
    await inbox.getByRole("button", { name: /外部 Shell 一/ }).click();
    const terminal = page.getByTestId("homecli-live-terminal");
    await expect(terminal).toContainText("box/t3");
    await expect(terminal.locator(".xterm-helper-textarea")).toBeFocused();
    await expect.poll(() => core.attached.at(-1)).toBe("box/t3");

    core.terminals.get("box/t3")!.state = "finished";
    await expect(terminal).toContainText("终端已结束");
    await expect(box).toHaveText("未归类 · 1");
    core.terminals.get("box/t4")!.state = "finished";
    await expect(box).toHaveCount(0);
    await expect(lab).toHaveCount(1);

    await page.getByRole("button", { name: "保存为常用 Space" }).click();
    const dialog = page.getByRole("dialog", { name: "保存为常用 Space" });
    await dialog.getByRole("button", { name: "取消", exact: true }).click();
    expect(await desktopCall(page, "homecli.workspaces.list", {})).toEqual([]);
    await page.getByRole("button", { name: "保存为常用 Space" }).click();
    await dialog.getByLabel("工作空间名称").fill("常用项目");
    await dialog.getByRole("button", { name: "保存并打开", exact: true }).click();
    await expect(machine("box").getByTestId("homecli-space-item")).toContainText("常用项目");
    expect(await desktopCall(page, "homecli.workspaces.list", {})).toEqual([
      expect.objectContaining({ name: "常用项目", machineId: "host-box", root: "/srv/app" }),
    ]);
    await expect(terminal).toContainText("终端已结束");
  } finally {
    await app?.close();
    await core.close();
  }
});

test("P04 外部终端交互、租约和代次重连", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    await desktopCall(page, "homecli.machines.add", {
      id: id(),
      target: { kind: "via", name: "box", command: "/fixture" },
      interactive: false,
    });
    const address = "box/t3";
    const live = {
      address,
      title: "原终端",
      pid: 7342,
      created_ms: Date.now(),
      state: "live",
      labels: {},
      finished_ms: null,
      exit_code: null,
      cwd: "/srv/app",
    };
    core.terminals.set(address, live);
    core.terminals.set("t8", { ...live, address: "t8", title: "本机终端", cwd: app.vault });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const openSession = async (title: RegExp) => {
      await page.getByRole("button", { name: "全部会话", exact: true }).click();
      await page.getByRole("region", { name: "全部会话", exact: true }).getByRole("button", { name: title }).click();
    };
    const terminal = page.getByTestId("homecli-live-terminal");
    await openSession(/本机终端/);
    await expect(terminal).toContainText("t8");
    await expect(terminal).toContainText("只读观察");
    await page.keyboard.type("local-echo");
    expect(Buffer.concat(core.input).toString()).not.toContain("local-echo");

    await openSession(/原终端/);
    await expect(terminal).toContainText(address);
    await expect(terminal).toContainText("只读观察");
    await expect(terminal.locator(".xterm-helper-textarea")).toBeFocused();
    await page.keyboard.type("remote-echo");
    expect(Buffer.concat(core.input).toString()).not.toContain("remote-echo");
    const { agents: liveAgents } = await desktopCall<{ agents: { id: string; address: string }[] }>(
      page,
      "homecli.sessions.live",
      {},
    );
    const { sessionId } = await desktopCall<{ sessionId: string }>(page, "homecli.sessions.attach", {
      agentId: liveAgents.find((agent) => agent.address === address)!.id,
    });
    const second = await page.evaluateHandle(async (id) => {
      const endpoint = await window.huhuHost.engine();
      const url = new URL(`/ws/terminal/${id}?cols=80&rows=24`, endpoint.baseUrl.replace(/^http/, "ws"));
      const socket = new WebSocket(url, [`bearer.${endpoint.host.token}`]);
      const waitMode = (mode: string) =>
        new Promise<void>((resolve, reject) => {
          socket.addEventListener("message", function check(event) {
            if (typeof event.data !== "string" || JSON.parse(event.data).mode !== mode) return;
            socket.removeEventListener("message", check);
            resolve();
          });
          socket.addEventListener("error", () => reject(new Error("second terminal socket failed")), { once: true });
        });
      await waitMode("observe");
      return { socket };
    }, sessionId);
    await second.evaluate(({ socket }) => socket.send(new TextEncoder().encode("blocked-observer")));
    await page.getByRole("button", { name: "返回", exact: true }).click();
    await second.evaluate(({ socket }) => socket.close());
    await second.dispose();
    expect(Buffer.concat(core.input).toString()).not.toContain("blocked-observer");
    expect(core.terminals.get(address)?.state).toBe("live");

    await openSession(/原终端/);
    await expect(page.getByText("外部 · 只读观察", { exact: true })).toBeVisible();
    core.dropRelay("box");
    const reconnect = terminal.getByRole("button", { name: "重新附着" });
    await expect(reconnect).toBeVisible();
    await reconnect.click();
    await expect(page.getByText("外部 · 只读观察", { exact: true })).toBeVisible();

    core.dropRelay("box");
    await expect(reconnect).toBeVisible();
    const before = core.attached.length;
    core.terminals.set(address, { ...live, pid: live.pid + 1, title: "新进程" });
    await reconnect.click();
    await expect(terminal.getByText("原进程已失效。请从会话列表打开新的进程。")).toBeVisible();
    expect(core.attached).toHaveLength(before);
    expect(core.calls.some(({ method }) => method === "terminal.kill" || method === "terminal.run")).toBe(false);
  } finally {
    await app?.close();
    await core.close();
  }
});

test("homecli Codex 启动菜单在 1280 和 1440 宽度保留完整顶栏和原生单选控件", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    await desktopCall(page, "homecli.machines.add", {
      id: id(),
      target: { kind: "via", name: "box", command: "/fixture" },
      interactive: false,
    });
    await desktopCall(page, "homecli.workspaces.save", {
      machineId: "host-box",
      name: "启动器 Space",
      directory: "/srv/app",
    });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const workbench = page.getByTestId("homecli-module");
    await workbench.getByTestId("homecli-space-item").filter({ hasText: "启动器 Space" }).click();
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const launch = workbench.getByRole("button", { name: "新建会话", exact: true });
      const toggle = workbench.getByRole("button", { name: "工作区工具", exact: true });
      if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
      const tools = workbench.getByRole("tablist", { name: "工作区工具" });
      for (const control of [
        launch,
        ...["文件", "变更", "历史"].map((name) => tools.getByRole("tab", { name, exact: true })),
      ]) {
        await expect(control).toBeVisible();
        const bounds = await control.boundingBox();
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
      }
      await workbench.getByRole("button", { name: "新建会话" }).click();
      const launcher = page.getByRole("dialog", { name: "新建会话" });
      await launcher.getByRole("radio", { name: "Codex", exact: true }).check();
      const search = page.getByTestId("launch-menu-search");
      await search.fill("GPT-6.2");
      const radio = page.getByRole("radio", { name: "GPT-6.2 Sol", exact: true });
      await expect(radio).toBeVisible();
      const box = await radio.boundingBox();
      expect(box?.width).toBeLessThanOrEqual(17);
      expect(box?.height).toBeLessThanOrEqual(17);
      await expect(page.getByRole("textbox", { name: "附加提示词" })).toBeVisible();
      await expect(search).toBeFocused();
      await search.press("Escape");
      await expect(launcher).toBeHidden();
      await expect(workbench.getByRole("button", { name: "新建会话" })).toBeFocused();
    }
  } finally {
    await app?.close();
    await core.close();
  }
});

test("hc01 A1 A7 A12 同路径按机器保存，重开恢复上次选择与颜色，隐藏恢复和删除只影响配置", async () => {
  const project = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-hc01-project-")));
  writeFileSync(path.join(project, "keep.txt"), "保留");
  // 两台夹具均为 Linux，使用同一个目标路径。本机目录保留原生盘符。
  const targetRoot = process.platform === "win32" ? "/srv/app" : project;
  const core = await startHcTargetWorkspaces(targetRoot);
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { vault } = app;
    let { page } = app;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    for (const name of ["box", "lab"]) {
      await desktopCall(page, "homecli.machines.add", {
        id: id(),
        target: { kind: "via", name, command: "/fixture" },
        interactive: false,
      });
    }
    async function openWorkbench() {
      await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
      await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    }
    await openWorkbench();
    const runsBefore = core.calls.filter(({ method }) => method === "terminal.run").length;
    let module = page.getByTestId("homecli-module");
    let form = page.getByTestId("space-dialog");
    async function fillSpace(trigger: string, name: string, root: string) {
      await module.getByRole("button", { name: trigger, exact: true }).click();
      await form.getByLabel("工作空间名称").fill(name);
      await form.getByLabel("工作目录").fill(root);
      await form.getByTestId("space-save").click();
    }
    await fillSpace("在 本机 新建 Space", "本机项目", project);
    await expect(form).toBeHidden();
    await fillSpace("在 box 新建 Space", "同名项目", "/not-a-directory");
    await expect(form.getByRole("alert")).toBeVisible();
    await expect(form.getByLabel("工作目录")).toHaveValue("/not-a-directory");
    await form.getByLabel("工作目录").fill(targetRoot);
    await form.getByTestId("space-save").click();
    await expect(form).toBeHidden();
    await fillSpace("在 lab 新建 Space", "同名项目", targetRoot);
    await expect(form).toBeHidden();

    const saved = await desktopCall<Space[]>(page, "homecli.workspaces.list", {});
    const box = saved.find(({ machineId }) => machineId === "host-box")!;
    const lab = saved.find(({ machineId }) => machineId === "host-lab")!;
    expect(box.id).not.toBe(lab.id);
    expect(box.colorSlot).not.toBe(lab.colorSlot);
    expect(box.root).toBe(targetRoot);
    expect(lab.root).toBe(targetRoot);
    const local = await desktopCall<Space[]>(page, "homecli.workspaces.local.list", {});
    expect(local.find(({ root }) => root === project)).toMatchObject({ root: project, name: "本机项目" });
    let heading = module.locator(".homecli-space-heading");
    await expect(heading).toHaveAttribute("data-machine", "lab");
    await expect(heading.locator("code")).toHaveText(targetRoot);
    await app.app.close();
    app = await launch(core.endpoint, vault);
    page = app.page;
    await openWorkbench();
    module = page.getByTestId("homecli-module");
    form = page.getByTestId("space-dialog");
    heading = module.locator(".homecli-space-heading");
    await expect(heading).toHaveAttribute("data-machine", "lab");
    await expect(heading.locator("code")).toHaveText(targetRoot);
    await expect(heading.locator("[data-color-slot]")).toHaveAttribute("data-color-slot", String(lab.colorSlot));
    expect(await desktopCall<Space[]>(page, "homecli.workspaces.list", {})).toEqual(saved);
    expect(core.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(runsBefore);

    await fillSpace("在 lab 新建 Space", "重复", `${targetRoot}/.`);
    await expect(form).toBeHidden();
    expect(await desktopCall<Space[]>(page, "homecli.workspaces.list", {})).toEqual(saved);
    const boxRow = module.getByRole("region", { name: "box", exact: true });
    const boxMenu = boxRow.getByRole("button", { name: "同名项目 的 Space 操作" });
    const menu = page.getByRole("menu", { name: "同名项目 的 Space 操作" });
    await boxMenu.click();
    await menu.getByRole("menuitem", { name: "从侧栏隐藏" }).click();
    await expect(boxRow.getByTestId("homecli-space-item")).toHaveCount(0);
    await boxRow.getByRole("button", { name: /^已隐藏\s*1$/u, expanded: false }).click();
    const restore = boxRow.getByRole("button", { name: "重新显示 同名项目" });
    await expect(restore.locator("[data-color-slot]")).toHaveAttribute("data-color-slot", String(box.colorSlot));
    await restore.click();
    await expect(heading).toHaveAttribute("data-machine", "box");
    const directory = heading.locator("code");
    await expect(directory).toHaveText(targetRoot);
    await expect(directory).toBeVisible();

    const localRow = module.getByRole("region", { name: "本机", exact: true });
    await localRow.getByRole("button", { name: "本机项目 的 Space 操作" }).click();
    await page.getByRole("menuitem", { name: "删除 Space 配置…" }).click();
    const deletion = page.getByTestId("space-delete-dialog");
    await expect(deletion).toContainText(project);
    await deletion.getByRole("button", { name: "取消" }).click();
    await expect(localRow.getByTestId("homecli-space-item").filter({ hasText: "本机项目" })).toBeVisible();
    await localRow.getByRole("button", { name: "本机项目 的 Space 操作" }).click();
    await page.getByRole("menuitem", { name: "删除 Space 配置…" }).click();
    await deletion.getByTestId("space-delete-confirm").click();
    await expect(deletion).toBeHidden();
    await expect(localRow.getByTestId("homecli-space-item").filter({ hasText: "本机项目" })).toHaveCount(0);
    expect(readFileSync(path.join(project, "keep.txt"), "utf8")).toBe("保留");
  } finally {
    await app?.close();
    await core.close();
    rmTree(project);
  }
});

test("hc01 A14 窄窗的机器行展开完整 SSH 目标与原因，键盘重试一次并刷新当行", async () => {
  const core = await startHcMachineCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    const address = "ssh://developer@very-long-hostname-for-the-build-agent.example.test:2202";
    for (const [name, target] of [
      ["alias", "dev-server"],
      ["box", address],
    ] as const) {
      await desktopCall(page, "homecli.machines.add", {
        id: id(),
        target: { kind: "ssh", name, target },
        interactive: false,
      });
    }
    const box = core.machines.get("box")!;
    box.state = "unreachable";
    box.why = "连接超时，测试机返回的完整失败原因";
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.setViewportSize({ width: 520, height: 640 });
    await page.getByTestId("homecli-module").getByRole("button", { name: "会话导航", exact: true }).click();
    await page.getByTestId("homecli-sidebar-drawer").getByRole("button", { name: "机器管理", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "机器管理" });
    await expect(dialog.getByRole("button", { name: "添加机器" })).toBeVisible();
    for (const [width, padding] of [
      [440, "10px"],
      [441, "14px"],
    ] as const) {
      await page.setViewportSize({ width, height: 640 });
      await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
      const edges = dialog.locator(":scope > :is(.hu-modal-head, .hu-modal-body)");
      await expect
        .poll(() =>
          edges.evaluateAll((nodes) =>
            nodes.map((node) => {
              const style = getComputedStyle(node);
              return [style.paddingInlineStart, style.paddingInlineEnd];
            }),
          ),
        )
        .toEqual([
          [padding, padding],
          [padding, padding],
        ]);
    }
    await page.setViewportSize({ width: 520, height: 640 });
    const row = dialog.locator('[data-machine-id="host-box"]');
    const summary = row.locator(".homecli-machine-summary button");
    await expect(summary).toContainText(address);
    await expect(summary).toContainText("连接失败");
    await expect(dialog.locator('[data-machine-id="host-alias"] .homecli-machine-summary')).toContainText("dev-server");
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(row.locator(".homecli-machine-details")).toContainText(address);
    await expect(row.getByText(box.why, { exact: true })).toBeVisible();
    const retry = row.getByRole("button", { name: "重试连接 box" });
    await retry.focus();
    await page.keyboard.press("Enter");
    await expect(summary).toContainText("已连接");
    expect(core.calls.filter(({ method }) => method === "machine.connect")).toHaveLength(1);
    box.state = "needs_login";
    await expect(summary).toContainText("需要登录");
    await expect(row.getByRole("button", { name: "登录", exact: true })).toBeVisible();
  } finally {
    await app?.close();
    await core.close();
  }
});

test("hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点都指向原 Space", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    await desktopCall(page, "homecli.machines.add", {
      id: id(),
      target: { kind: "via", name: "box", command: "/fixture" },
      interactive: false,
    });
    const target = await desktopCall<Space>(page, "homecli.workspaces.save", {
      name: "同名",
      machineId: "host-box",
      directory: "/srv/app",
    });
    await desktopCall(page, "homecli.workspaces.launch", {
      spaceId: target.id,
      spaceRevision: target.revision,
      baseVersion: 0,
      id: id(),
      provider: "shell",
      target: { kind: "tab" },
    });
    await desktopCall(page, "homecli.workspaces.local.save", { name: "同名", root: path.dirname(app.vault) });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const module = page.getByTestId("homecli-module");
    await module
      .getByRole("region", { name: "本机", exact: true })
      .getByTestId("homecli-space-item")
      .filter({ hasText: "同名" })
      .click();
    await module.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    const localPane = module.getByTestId("workspace-pane").first();
    await expect(localPane).toBeVisible();
    const paneId = await localPane.getAttribute("data-pane-id");
    const remotes = module.getByRole("region", { name: "box", exact: true });
    const row = remotes.getByTestId("homecli-space-item");
    const menu = page.getByRole("menu", { name: "同名 的 Space 操作" });
    await row.click({ button: "right" });
    await expect(menu).toContainText("/srv/app");
    await expect(menu.getByRole("menuitem", { name: "编辑名称与目录…" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(menu.getByRole("menuitem", { name: "删除 Space 配置…" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(row).toBeFocused();

    await page.setViewportSize({ width: 560, height: 620 });
    const navigationToggle = module.getByRole("button", { name: "会话导航", exact: true });
    const drawer = page.getByTestId("homecli-sidebar-drawer");
    const narrowRemotes = drawer.getByRole("region", { name: "box", exact: true });
    const narrowRow = narrowRemotes.getByTestId("homecli-space-item");
    await navigationToggle.click();
    await narrowRow.press("Shift+F10");
    await expect(menu).toBeVisible();
    const bounds = await menu.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(560);
    await page.keyboard.press("Enter");
    const editor = page.getByTestId("space-dialog");
    await expect(editor).toContainText("box · /fixture");
    await expect(editor.getByLabel("工作目录")).toHaveValue("/srv/app");
    await editor.getByLabel("工作空间名称").fill("放弃的修改");
    await editor.getByRole("button", { name: "取消" }).click();
    await expect(navigationToggle).toBeFocused();
    await expect(module.locator(".homecli-space-heading")).toHaveAttribute("data-machine", "本机");
    await expect(localPane).toHaveAttribute("data-pane-id", paneId!);

    await navigationToggle.click();
    await expect(narrowRow).toContainText("同名");
    await narrowRow.press("Shift+F10");
    await expect(menu.getByRole("menuitem", { name: "删除 Space 配置…" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(drawer).toBeVisible();
    await expect(narrowRow).toBeFocused();
    await expect(localPane).toHaveAttribute("data-pane-id", paneId!);
    await narrowRemotes.getByRole("button", { name: "同名 的 Space 操作" }).click();
    await menu.getByRole("menuitem", { name: "管理机器 box" }).click();
    const management = page.getByRole("dialog", { name: "机器管理" });
    await expect(management.locator('[data-machine-id="host-box"] .homecli-machine-summary button')).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await page.keyboard.press("Escape");
    await expect(navigationToggle).toBeFocused();
    await module.locator(".homecli-space-heading").getByRole("button", { name: "同名 的 Space 操作" }).click();
    await menu.getByRole("menuitem", { name: "删除 Space 配置…" }).click();
    const deletion = page.getByTestId("space-delete-dialog");
    await expect(deletion).toContainText("本机");
    await expect(deletion.getByRole("listitem")).toContainText("终端");
    await expect(deletion.getByRole("button", { name: "查看停止范围" })).toBeVisible();
    await expect(deletion.getByTestId("space-delete-confirm")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(
      module.locator(".homecli-space-heading").getByRole("button", { name: "同名 的 Space 操作" }),
    ).toBeFocused();
  } finally {
    await app?.close();
    await core.close();
  }
});

test("hc02 同机独立项目保留同名检出，添加关联目录定位原 Space", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    core.runGit("host-box", ["clone", "--quiet", ".", "../atlas"]);
    core.runGit("host-box", ["worktree", "add", "-b", "feat/review", "../box-review"]);
    core.runGit("host-box", ["worktree", "add", "-b", "feat/review", "../atlas-review"], "atlas");
    core.runGit("host-lab", ["worktree", "add", "-b", "feat/review", "../box-review"]);
    app = await launch(core.endpoint);
    const { page } = app;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    for (const name of ["box", "lab"]) {
      await desktopCall(page, "homecli.machines.add", {
        id: id(),
        target: { kind: "via", name, command: "/fixture" },
        interactive: false,
      });
    }
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const module = page.getByTestId("homecli-module");
    const editor = page.getByTestId("space-dialog");
    async function save(machine: string, name: string, folder: string) {
      await module.getByRole("button", { name: `在 ${machine} 新建 Space`, exact: true }).click();
      await editor.getByLabel("工作空间名称").fill(name);
      await editor.getByLabel("工作目录").fill(folder);
      await editor.getByTestId("space-save").click();
      await expect(editor).toBeHidden();
    }
    const listBefore = core.runGit("host-box", ["worktree", "list", "--porcelain", "-z"]);
    const initialRuns = core.terminals.size;
    await save("box", "App", "/srv/box-review");
    const heading = module.locator(".homecli-space-heading");
    await expect(heading.getByRole("heading", { name: "App", exact: true })).toBeVisible();
    await expect(heading.locator("code")).toHaveText("/srv/box-review");
    await expect(heading).toHaveAttribute("data-branch", "feat/review");
    await save("box", "重复 App", "/srv/app");
    await save("box", "Atlas", "/srv/atlas");
    await save("lab", "App", "/srv/box-review");
    const box = module.getByRole("region", { name: "box", exact: true });
    const lab = module.getByRole("region", { name: "lab", exact: true });
    await expect(box.getByTestId("homecli-space-item")).toHaveCount(2);
    await expect(lab.getByTestId("homecli-space-item")).toHaveCount(1);
    for (const name of ["App", "Atlas"])
      await box.getByRole("button", { name: `展开 ${name} 项目`, exact: true }).click();
    const appTree = box.getByRole("list", { name: "App 的工作树" });
    const atlasTree = box.getByRole("list", { name: "Atlas 的工作树" });
    await expect(appTree.locator('[data-checkout-root="/srv/box-review"]')).toContainText("feat/review");
    const atlasReview = atlasTree.locator('[data-checkout-root="/srv/atlas-review"]');
    await expect(atlasReview).toContainText("feat/review");
    await atlasReview.click();
    await expect(heading.getByRole("heading", { name: "Atlas", exact: true })).toBeVisible();
    await expect(heading.locator("code")).toHaveText("/srv/atlas-review");
    await expect(heading).toHaveAttribute("data-branch", "feat/review");
    const start = module.getByRole("button", { name: "在此工作树启动", exact: true });
    await expect(start).toHaveCount(1);
    await expect(start).toBeEnabled();
    const canvas = module.getByRole("region", { name: "目标终端画布" });
    await expect(canvas.getByText("这个工作树还没有活跃会话", { exact: true })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "启动会话", exact: true })).toHaveCount(0);
    expect(core.runGit("host-box", ["worktree", "list", "--porcelain", "-z"])).toBe(listBefore);
    expect(core.terminals.size).toBe(initialRuns);
    const saved = await desktopCall<Space[]>(page, "homecli.workspaces.list", {});
    expect(saved.map(({ machineId, root }) => [machineId, root])).toEqual(
      expect.arrayContaining([
        ["host-box", "/srv/app"],
        ["host-box", "/srv/atlas"],
        ["host-lab", "/srv/app"],
      ]),
    );
    expect(saved).toHaveLength(3);
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});

test("hc02 文件标题工作树入口保留所在检出和文件，创建、取消及移除都沿用原 Space", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    for (let index = 0; index < 36; index++) core.write("host-box", `app/entry-${index}.txt`, "scroll fixture");
    app = await launch(core.endpoint);
    const { page } = app;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await desktopCall(page, "homecli.machines.add", {
      id: id(),
      target: { kind: "via", name: "box", command: "/fixture" },
      interactive: false,
    });
    const space = await desktopCall<Space>(page, "homecli.workspaces.save", {
      name: "项目",
      machineId: "host-box",
      directory: "/srv/app",
    });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const module = page.getByTestId("homecli-module");
    const region = module.getByRole("region", { name: "box", exact: true });
    await region.getByTestId("homecli-space-item").click();
    await module.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    await expect.poll(() => core.terminals.get("box/t3")?.cwd).toBe("/srv/app");
    const pane = module.locator('[data-testid="workspace-pane"][data-terminal-address="box/t3"]');
    await expect(pane).toHaveAttribute("data-active", "true");
    await expect(pane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    await module.getByRole("button", { name: "工作区工具", exact: true }).click();
    const files = page.getByRole("complementary", { name: "工作区文件" });
    const tree = files.getByRole("tree", { name: "目录内容" });
    const scrollBody = tree.locator("[data-file-tree-virtualized-scroll]");
    const staged = tree.getByRole("treeitem", { name: "staged.txt", exact: true });
    const readme = tree.getByRole("treeitem", { name: "readme.txt", exact: true });
    await expect
      .poll(() => scrollBody.evaluate((node) => node.clientHeight > 0 && node.scrollHeight > node.clientHeight))
      .toBe(true);
    const firstFile = tree.getByRole("treeitem").first();
    await expect(firstFile).toBeInViewport();
    await firstFile.press("End");
    await expect(staged).toBeFocused();
    await expect(staged).not.toHaveAttribute("data-item-parked", "true");
    await expect(staged).toBeInViewport();
    await expect(readme).toBeVisible();
    await expect.poll(() => scrollBody.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await page.keyboard.press("ArrowUp");
    await expect(readme).toBeFocused();
    await expect(readme).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(readme).toHaveAttribute("aria-selected", "true");
    await expect(files.getByLabel("所选文件")).toContainText("host-box content");
    // Compare the natural keyboard position after opening the preview.
    const scrollBefore = await scrollBody.evaluate((element) => element.scrollTop);
    expect(scrollBefore).toBeGreaterThan(0);
    const branch = files.getByRole("button", { name: "新建 Git 工作树", exact: true });
    await branch.hover();
    await expect(page.getByRole("tooltip")).toHaveText("新建 Git 工作树");
    await page.mouse.move(0, 0);
    await files.getByRole("button", { name: "关闭 工作区文件", exact: true }).focus();
    await page.keyboard.press("Shift+Tab");
    await expect(branch).toBeFocused();
    await expect(page.getByRole("tooltip")).toHaveText("新建 Git 工作树");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("tooltip")).toBeHidden();
    await expect(files.getByLabel("所选文件")).toBeVisible();
    await page.keyboard.press("Enter");

    const tools = files.getByRole("region", { name: "Git 工作树" });
    await expect(tools).toContainText("/srv/app");
    await expect(tools.getByLabel("新分支")).toBeVisible();
    await tools.getByRole("button", { name: "返回文件" }).click();
    await expect(branch).toBeFocused();
    await expect(files.getByLabel("所选文件")).toContainText("host-box content");
    await expect.poll(() => scrollBody.evaluate((element) => element.scrollTop)).toBe(scrollBefore);

    await branch.click();
    await tools.getByLabel("新分支").fill("feat/review");
    await tools.getByLabel("目标绝对目录").fill("/srv/review");
    await tools.getByRole("button", { name: "建立 worktree" }).click();
    await expect(module.locator(".homecli-space-heading code")).toHaveText("/srv/review");
    await expect(module.locator(".homecli-space-heading")).toHaveAttribute("data-branch", "feat/review");
    await expect(region.getByTestId("homecli-space-item")).toHaveCount(1);
    expect(core.terminals.size).toBe(1);
    core.write("host-box", "review/readme.txt", "review only");
    await files.getByRole("treeitem", { name: "readme.txt", exact: true }).click();
    await expect(files.getByLabel("所选文件")).toContainText("review only");
    await module.getByRole("button", { name: "在此工作树启动", exact: true }).click();
    await expect(page.getByTestId("launch-menu")).toContainText("/srv/review");
    await page.getByTestId("launch-shell").click();
    await expect.poll(() => core.terminals.get("box/t4")?.cwd).toBe("/srv/review");

    await branch.click();
    await expect(tools).toContainText("feat/review");
    const review = tools.locator(".homecli-tools-worktree").filter({ hasText: "/srv/review" });
    await review.getByRole("button", { name: "移除…" }).click();
    const confirmation = page.getByRole("dialog", { name: "移除 worktree？" });
    await expect(confirmation.getByText("readme.txt", { exact: true })).toBeVisible();
    await confirmation.getByRole("button", { name: "取消", exact: true }).click();
    await expect(review).toBeVisible();
    const reviewPath = core.runGit("host-box", ["rev-parse", "--show-toplevel"], "review").trim();
    const inventory = () => core.runGit("host-box", ["worktree", "list", "--porcelain", "-z"]).split("\0");
    expect(inventory()).toContain(`worktree ${reviewPath}`);
    expect(core.runGit("host-box", ["restore", "readme.txt"], "review")).toBe("");
    core.terminals.get("box/t4")!.state = "finished";
    await review.getByRole("button", { name: "移除…" }).click();
    if (await confirmation.getByRole("checkbox").count()) await confirmation.getByRole("checkbox").check();
    await confirmation.getByRole("button", { name: "移除 worktree", exact: true }).click();
    await expect(review).toHaveCount(0);
    expect(inventory()).not.toContain(`worktree ${reviewPath}`);
    expect((await desktopCall<Space[]>(page, "homecli.workspaces.list", {})).map(({ id }) => id)).toEqual([space.id]);
    expect(core.terminals.get("box/t3")?.state).toBe("live");
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});

test("hc02 本机关联工作树添加后只保存主 Space，分离 HEAD 可直接打开文件", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-hc02-local-")));
  const core = await startHcMachineCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    const project = path.join(root, "project");
    const linked = path.join(root, "linked");
    mkdirSync(project);
    const git = (...args: string[]) => execFileSync("git", ["-C", project, ...args], { encoding: "utf8" }).trim();
    git("init", "--quiet", "-b", "main");
    writeFileSync(path.join(project, "README.md"), "main checkout");
    git("add", "README.md");
    git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "--quiet", "-m", "initial");
    git("worktree", "add", "--quiet", "--detach", linked);
    writeFileSync(path.join(linked, "README.md"), "detached checkout");
    const shortHead = git("rev-parse", "HEAD").slice(0, 7);
    const inventory = git("worktree", "list", "--porcelain", "-z");
    app = await launch(core.endpoint);
    const { page } = app;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const module = page.getByTestId("homecli-module");
    const sidebar = module.getByRole("region", { name: "本机", exact: true });
    await sidebar.getByTestId("space-new").click();
    const creation = page.getByTestId("space-dialog");
    await creation.getByLabel("工作空间名称").fill("本机项目");
    await creation.getByLabel("工作目录").fill(linked);
    await creation.getByTestId("space-save").click();
    await expect(creation).toBeHidden();
    const heading = module.locator(".homecli-space-heading");
    await expect(heading.getByRole("heading", { name: "本机项目", exact: true })).toBeVisible();
    await expect(heading.locator("code")).toHaveText(linked);
    await expect(heading).toHaveAttribute("data-branch", `分离 HEAD · ${shortHead}`);
    await sidebar.getByRole("button", { name: "展开 本机项目 项目", exact: true }).click();
    const checkout = sidebar
      .getByTestId("homecli-checkout")
      .and(page.locator(`[data-checkout-root=${JSON.stringify(linked)}]`));
    await expect(checkout).toContainText(`分离 HEAD · ${shortHead}`);
    await expect(checkout).toHaveAttribute("aria-pressed", "true");
    await module.getByRole("button", { name: "工作区工具", exact: true }).click();
    const files = page.getByRole("complementary", { name: "工作区文件" });
    await files.getByRole("treeitem", { name: "README.md", exact: true }).click();
    await expect(files.getByLabel("所选文件")).toContainText("detached checkout");
    expect(git("worktree", "list", "--porcelain", "-z")).toBe(inventory);
    const spaces = await desktopCall<Space[]>(page, "homecli.workspaces.local.list", {});
    expect(spaces.filter(({ root }) => root === project || root === linked)).toEqual([
      expect.objectContaining({ name: "本机项目", root: project }),
    ]);
    expect(core.terminals.size).toBe(0);
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
      rmTree(root);
    }
  }
});

test("hc03 A2 主树 Shell 与关联检出 Agent 在原 Space 分别落位", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    core.runGit("host-box", ["worktree", "add", "-b", "feat/review", "../review"]);
    app = await launch(core.endpoint);
    const { page } = app;
    for (const name of ["box", "lab"]) {
      await desktopCall(page, "homecli.machines.add", {
        id: id(),
        target: { kind: "via", name, command: "/fixture" },
        interactive: false,
      });
    }
    const box = await desktopCall<Space>(page, "homecli.workspaces.save", {
      machineId: "host-box",
      name: "启动目标",
      directory: "/srv/app",
    });
    await desktopCall<Space>(page, "homecli.workspaces.save", {
      machineId: "host-lab",
      name: "启动目标",
      directory: "/srv/app",
    });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const module = page.getByTestId("homecli-module");
    await module.getByRole("region", { name: "box", exact: true }).getByTestId("homecli-space-item").click();
    await module.getByRole("button", { name: "启动会话", exact: true }).click();
    const form = page.getByRole("dialog", { name: "新建会话" });
    await expect(form).toContainText("box / 启动目标");
    await expect(form).toContainText("/srv/app");
    await expect(form.getByRole("radio", { name: "Shell", exact: true })).toBeChecked();
    await expect(form.getByRole("radio", { name: /Claude Code/u })).toHaveCount(0);
    await form.getByRole("button", { name: "启动会话", exact: true }).dblclick();
    await expect.poll(() => core.terminals.get("box/t3")?.cwd).toBe("/srv/app");

    await module.getByTestId("workspace-split-right").click();
    await expect(form.getByLabel("打开位置")).toHaveValue("right");
    await form.getByLabel("打开位置").selectOption("left");
    await form.getByLabel("目标工作树").selectOption("/srv/review");
    await expect(form.locator("code")).toHaveText("/srv/review");
    await form.getByRole("radio", { name: "Codex", exact: true }).check();
    await form.getByLabel("会话名称（可选）").fill("审查进程");
    await form.getByRole("button", { name: "追加参数", exact: true, expanded: false }).click();
    await form.getByLabel("追加参数（可选）").fill("--fixture\nliteral words");
    await form.getByRole("button", { name: "启动会话", exact: true }).click();
    await expect(module.getByTestId("workspace-pane").filter({ hasText: "审查进程" })).toBeVisible();
    const panes = module.getByTestId("workspace-pane");
    await expect(panes).toHaveCount(2);
    await expect(panes.first()).toContainText("审查进程");
    expect([...core.terminals.values()]).toMatchObject([
      { address: "box/t3", cwd: "/srv/app", labels: { "huhu.space": box.id } },
      {
        address: "box/t4",
        cwd: "/srv/review",
        argv: ["/opt/box/codex", "--fixture", "literal words"],
        labels: { "huhu.space": box.id },
      },
    ]);
    expect(core.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(2);
  } finally {
    await app?.close();
    await core.close();
  }
});

test("hc03 A7 超时与布局冲突核对原终端，切回 Space 和重新落位不重复启动", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    for (const name of ["box", "lab"]) {
      await desktopCall(page, "homecli.machines.add", {
        id: id(),
        target: { kind: "via", name, command: "/fixture" },
        interactive: false,
      });
      await desktopCall<Space>(page, "homecli.workspaces.save", {
        machineId: "host-" + name,
        name,
        directory: "/srv/app",
      });
    }
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const module = page.getByTestId("homecli-module");
    const select = (name: string) =>
      module.getByRole("region", { name, exact: true }).getByTestId("homecli-space-item").click();
    await select("box");
    const runCount = () => core.calls.filter(({ method }) => method === "terminal.run").length;
    core.faults.loseRunReply = true;
    core.faults.terminalUnavailable = true;
    await module.getByRole("button", { name: "启动会话", exact: true }).click();
    await page.getByRole("dialog", { name: "新建会话" }).getByRole("button", { name: "启动会话", exact: true }).click();
    const recovery = module.getByTestId("workspace-launch-recovery");
    await expect(recovery).toContainText("待核对");
    expect(runCount()).toBe(1);
    await select("lab");
    await expect(recovery).toBeHidden();
    await select("box");
    await expect(recovery).toBeVisible();
    expect(runCount()).toBe(1);

    core.faults.terminalUnavailable = false;
    core.faults.conflictOnLayout = true;
    await recovery.getByRole("button", { name: "核对原启动" }).click();
    const placed = module.locator('[data-testid="workspace-pane"][data-terminal-address="box/t3"]');
    await expect(placed).toBeVisible();
    await expect(recovery).toBeHidden();
    const spaces = await desktopCall<Space[]>(page, "homecli.workspaces.list", {});
    const box = spaces.find(({ machineId }) => machineId === "host-box")!;
    const saved = await desktopCall<WorkspaceView>(page, "homecli.layout.get", {
      spaceId: box.id,
      spaceRevision: box.revision,
    });
    const session = await placed.getAttribute("data-session-id");
    expect(session).toBeTruthy();
    expect(saved.layout.tabs).toMatchObject([{ pane: { sessionId: session } }]);
    expect(core.terminals.get("box/t3")?.keep).toBe(true);
    expect(runCount()).toBe(1);
    expect(core.terminals.size).toBe(1);
  } finally {
    await app?.close();
    await core.close();
  }
});

test("hc03 A8 本机模板回到发起 Space，取消普通环境启动保持 HC 清单", async () => {
  const project = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-hc03-project-")));
  const core = await startHcMachineCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    const space = await desktopCall<Space>(page, "homecli.workspaces.local.save", { name: "模板项目", root: project });
    const profile = await desktopCall<{ id: string }>(page, "homecli.sessions.environments.save", {
      expectedRevision: null,
      name: "审查环境",
      provider: "shell",
      ordinary: [{ name: "HUHU_FIXTURE_THEME", value: "apricot" }],
    });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const module = page.getByTestId("homecli-module");
    await module
      .getByRole("region", { name: "本机", exact: true })
      .getByTestId("homecli-space-item")
      .filter({ hasText: "模板项目" })
      .click();
    const start = module.getByRole("button", { name: "启动会话", exact: true });
    await start.click();
    const form = page.getByRole("dialog", { name: "新建会话" });
    await expect(form).toContainText("本机 / 模板项目");
    await form.getByRole("radio", { name: "Shell", exact: true }).check();
    await form.getByText("启动选项", { exact: true }).click();
    await form.getByRole("combobox", { name: "启动环境", exact: true }).selectOption(profile.id);
    const before = [...core.terminals.values()];
    await form.getByRole("button", { name: "取消", exact: true }).click();
    await expect(form).toBeHidden();
    expect([...core.terminals.values()]).toEqual(before);
    expect(core.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(0);

    await start.click();
    await form.getByRole("radio", { name: "会话模板", exact: true }).check();
    await expect(form.getByLabel("目标机模板")).toHaveValue("fixture-review");
    await form.getByRole("button", { name: "启动会话", exact: true }).click();
    await expect(module.getByRole("tab", { name: /fixture-review/ })).toBeVisible();
    expect([...core.terminals.values()]).toMatchObject([
      { address: "t1", cwd: project, labels: { "huhu.space": space.id } },
    ]);
    expect(core.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(1);
  } finally {
    await app?.close();
    await core.close();
    rmTree(project);
  }
});

test("hc04 独立 HC 启动匹配同机检出，单独归入与保存目录均继续原终端", async () => {
  const core = await startHcTargetWorkspaces();
  const external = new HerdrClient({ endpoint: core.endpoint });
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    for (const name of ["box", "lab"])
      await desktopCall(page, "homecli.machines.add", {
        id: id(),
        target: { kind: "via", name, command: "/fixture" },
        interactive: false,
      });
    const save = (machineId: string, name: string) =>
      desktopCall<Space>(page, "homecli.workspaces.save", { name, machineId, directory: "/srv/app" });
    const box = await save("host-box", "项目");
    await save("host-lab", "项目");
    core.makeDirectory("host-box", "linked");
    core.runGit("host-box", ["worktree", "add", "-b", "review", "../linked"]);
    core.makeDirectory("host-box", "linked/src");
    core.makeDirectory("host-lab", "linked/src");
    core.makeDirectory("host-box", "app2");
    core.makeDirectory("host-box", "app/vendor");
    core.runGit("host-box", ["init", "-b", "nested"], "app/vendor");
    await external.connect();
    async function run(on: string, cwd: string, title: string) {
      const { address } = await external.call<{ address: string }>("terminal.run", {
        on,
        cwd,
        argv: ["/bin/sh"],
        labels: {},
      });
      core.terminals.get(address)!.title = title;
      return address;
    }
    const checkout = await run("host-box", "/srv/linked/src", "检出里的终端");
    core.terminals.get(checkout)!.foreground = { cwd: "/srv/temp" };
    const single = await run("host-box", "/srv/app2", "仅归入这一项");
    const first = await run("host-box", "/srv/temp", "保存目录一");
    const second = await run("host-box", "/srv/temp", "保存目录二");
    await run("host-box", "/srv/app/vendor", "独立嵌套仓库");
    await run("host-lab", "/srv/linked/src", "另一台机器");
    const pendingRuns = core.calls.filter(({ method }) => method === "terminal.run").length;

    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const machine = page.getByRole("region", { name: "box", exact: true });
    await machine.getByRole("button", { name: "展开 项目 项目" }).click();
    const linkedCheckout = machine.getByTestId("homecli-checkout").filter({ hasText: "review" });
    await expect(linkedCheckout).toBeVisible();
    await expect(machine.getByRole("button", { name: /打开会话 检出里的终端/ })).toBeVisible();
    await expect(
      page.getByRole("region", { name: "lab", exact: true }).getByRole("button", { name: /未归类 · 1/ }),
    ).toBeVisible();

    const openInbox = () => machine.getByRole("button", { name: /未归类/ }).click();
    const inbox = page.getByRole("region", { name: "box / 未归类", exact: true });
    await openInbox();
    await expect(inbox.getByRole("heading", { name: /\/srv\/app\/vendor/ })).toBeVisible();
    await inbox.getByRole("button", { name: /仅归入这一项/ }).click();
    const terminal = page.getByTestId("homecli-live-terminal");
    await expect(terminal).toContainText(single);
    await expect(terminal.locator(".xterm-helper-textarea")).toBeFocused();
    await page.getByRole("button", { name: "归入 Space", exact: true }).click();
    const assign = page.getByRole("dialog", { name: "归入 Space", exact: true });
    await assign.getByRole("combobox", { name: "这台机器上的 Space", exact: true }).selectOption(box.id);
    await assign.getByRole("button", { name: "继续", exact: true }).click();
    await expect(assign).toBeHidden();
    await expect(terminal).toContainText(single);
    await expect(terminal).toContainText("外部");
    await expect(terminal).toContainText("只读观察");
    await terminal.locator(".xterm-helper-textarea").focus();
    await page.keyboard.type("same-after-assignment");
    expect(Buffer.concat(core.input).toString()).not.toContain("same-after-assignment");

    await openInbox();
    await expect(inbox.getByRole("button", { name: /仅归入这一项/ })).toHaveCount(0);
    await inbox.getByRole("button", { name: /保存目录一/ }).click();
    await expect(terminal).toContainText(first);
    await page.getByRole("button", { name: "保存为常用 Space", exact: true }).click();
    const saveDirectory = page.getByRole("dialog", { name: "保存为常用 Space" });
    await saveDirectory.getByLabel("工作空间名称").fill("保存两个终端");
    await saveDirectory.getByRole("button", { name: "保存并打开" }).click();
    await expect(terminal).toContainText(first);
    await expect(machine.getByTestId("homecli-space-item").filter({ hasText: "保存两个终端" })).toHaveCount(1);
    const after = await desktopCall<{ agents: { address: string; spaceId: string }[] }>(page, "homecli.sessions.live");
    expect(after.agents.find(({ address }) => address === first)?.spaceId).toBe(
      after.agents.find(({ address }) => address === second)?.spaceId,
    );
    expect(core.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(pendingRuns);
    expect(core.calls.some(({ method }) => method === "terminal.kill")).toBe(false);
  } finally {
    external.close();
    await app?.close();
    await core.close();
  }
});

test("hc04 A15 A18 全部会话组合筛选、分组计数、原终端定位与离线状态", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    for (const name of ["box", "lab"]) {
      await desktopCall(page, "homecli.machines.add", {
        id: id(),
        target: { kind: "via", name, command: "/fixture" },
        interactive: false,
      });
      await desktopCall<Space>(page, "homecli.workspaces.save", {
        name: "同名项目",
        machineId: `host-${name}`,
        directory: "/srv/app",
      });
    }
    const live = {
      pid: 7342,
      created_ms: Date.now(),
      state: "live",
      labels: {},
      finished_ms: null,
      exit_code: null,
      cwd: "/srv/app",
    };
    core.terminals.set("box/t3", {
      ...live,
      address: "box/t3",
      title: "修订主项",
      status: { state: "blocked", app: "codex" },
    });
    core.terminals.set("box/t4", {
      ...live,
      address: "box/t4",
      title: "修订子项",
      parent: "box/t3",
      status: { state: "idle", app: "pi" },
    });
    core.terminals.set("box/t5", { ...live, address: "box/t5", title: "当前运行" });
    core.terminals.set("box/t6", { ...live, address: "box/t6", title: "当前待命", status: { state: "idle" } });
    core.terminals.set("lab/t3", { ...live, address: "lab/t3", title: "修订另一台", status: { state: "blocked" } });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const openAll = page.getByRole("button", { name: "全部会话", exact: true });
    await openAll.click();
    const all = page.getByRole("region", { name: "全部会话", exact: true });
    const search = all.getByRole("searchbox", { name: "搜索会话名称、目录或终端地址" });
    await expect(all.getByRole("heading", { name: "全部会话", exact: true })).toBeFocused();
    await expect(search).not.toBeFocused();
    const groups = all.getByTestId("homecli-session-group");
    await expect(groups.getByRole("heading", { name: "需要处理 3", exact: true })).toBeVisible();
    await expect(groups.getByRole("heading", { name: "运行中 1", exact: true })).toBeVisible();
    await expect(groups.getByRole("heading", { name: "待命 1", exact: true })).toBeVisible();
    await expect(groups.getByRole("button", { name: /修订子项.*待命/ })).toBeVisible();
    await expect(
      groups.getByRole("button", { name: /修订主项/ }).locator('[data-provider-icon="codex"]'),
    ).toBeVisible();
    await expect(groups.getByRole("button", { name: /修订子项/ }).locator('[data-provider-icon="pi"]')).toBeVisible();
    core.machines.get("lab")!.state = "unreachable";
    const unknown = groups.getByRole("heading", { name: "待核对 1", exact: true });
    await expect(unknown).toBeVisible();
    await page.emulateMedia({ forcedColors: "active" });
    await expect(unknown.locator('[data-state="unknown"]')).toHaveCSS("border-top-style", "solid");
    await expect(
      groups.getByRole("heading", { name: "需要处理 2", exact: true }).locator('[data-state="action"]'),
    ).toHaveCSS("transform", /matrix/);
    await page.emulateMedia({ forcedColors: "none", colorScheme: "dark" });
    core.machines.get("lab")!.state = "connected";
    await expect(unknown).toHaveCount(0);
    await expect(groups.getByRole("heading", { name: "需要处理 3", exact: true })).toBeVisible();

    await page.setViewportSize({ width: 640, height: 720 });
    await search.fill("修订");
    await all.getByRole("button", { name: "筛选会话 · 筛选" }).press("Enter");
    await all.getByRole("group", { name: "状态" }).getByRole("radio", { name: "待处理" }).press("Space");
    await all.getByRole("group", { name: "机器" }).getByRole("radio", { name: "box", exact: true }).press("Space");
    const toggle = all.getByRole("button", { name: "筛选会话 · 待处理 · box" });
    await toggle.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    const row = all.getByTestId("space-session");
    await expect(row).toHaveCount(1);
    const identity = await row.getAttribute("data-agent-id");
    const bySpace = all.getByRole("radio", { name: "Space", exact: true });
    await bySpace.press("Space");
    await expect(groups.getByRole("heading", { name: "box / 同名项目 1", exact: true })).toBeVisible();
    await expect(row).toHaveAttribute("data-agent-id", identity!);
    await row.click();
    await expect(page.getByTestId("homecli-live-terminal")).toContainText("box/t3");
    await expect.poll(() => core.attached.at(-1)).toBe("box/t3");

    await page.getByTestId("homecli-module").getByRole("button", { name: "会话导航", exact: true }).click();
    const drawer = page.getByTestId("homecli-sidebar-drawer");
    await drawer.getByRole("button", { name: "全部会话", exact: true }).click();
    await expect(drawer).toBeHidden();
    await toggle.press("Enter");
    await all.getByRole("button", { name: "清除筛选", exact: true }).click();
    await expect(search).toHaveValue("修订");
    await expect(bySpace).toBeChecked();
    await expect(row).toHaveCount(3);
    await search.fill("没有命中");
    await all.getByRole("button", { name: "清空搜索与筛选" }).click();
    await expect(search).toHaveValue("");
    await expect(bySpace).toBeChecked();
    await expect(row).toHaveCount(5);
    expect(core.calls.some(({ method }) => method === "terminal.run" || method === "terminal.kill")).toBe(false);
  } finally {
    await app?.close();
    await core.close();
  }
});

test("hc07 A5 A7 断线保留布局并撤销旧输入，同代重连、改名和地址复用逐一核对", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    await desktopCall(page, "homecli.machines.add", {
      id: id(),
      target: { kind: "via", name: "box", command: "/fixture" },
      interactive: false,
    });
    const space = await desktopCall<Space>(page, "homecli.workspaces.save", {
      name: "原工作区",
      machineId: "host-box",
      directory: "/srv/app",
    });
    const scope = { spaceId: space.id, spaceRevision: space.revision };
    const launched = await desktopCall<{ terminal: { address: string }; workspace: WorkspaceView }>(
      page,
      "homecli.workspaces.launch",
      { ...scope, baseVersion: 0, id: id(), provider: "shell", target: { kind: "tab" } },
    );
    core.terminals.get(launched.terminal.address)!.status = { app: "pi", state: "idle" };
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByTestId("homecli-space-item").filter({ hasText: space.name }).click();
    const workspace = page.getByRole("region", { name: space.name, exact: true });
    const pane = workspace.getByTestId("workspace-pane");
    const terminal = pane.getByTestId("terminal-view");
    await expect(terminal).toHaveAttribute("data-state", "open");
    const viewport = terminal.locator(".xterm-rows");
    await expect(viewport).toContainText("fixture-ready");
    const renderer = await terminal.locator(".hu-terminal").elementHandle();
    const paneId = await pane.getAttribute("data-pane-id");
    const before = core.attached.length;
    const machine = core.machines.get("box")!;
    const terminalAddress = launched.terminal.address;
    await terminal.locator(".xterm-helper-textarea").focus();
    machine.state = "unreachable";
    machine.why = "测试机断线";
    core.dropRelay("box");
    await expect(workspace.getByText("显示上次布局，终端状态待核对。", { exact: false })).toBeVisible();
    await expect(pane).toHaveAttribute("data-pane-id", paneId!);
    await expect(workspace.locator(".homecli-tabs .homecli-session-status")).toHaveAttribute("aria-label", "待核对");
    await expect(terminal).toHaveAttribute("data-state", "paused");
    await expect(terminal).toHaveAttribute("inert", "");
    await expect(viewport).toContainText("fixture-ready");
    await expect(workspace.getByRole("button", { name: "新建会话" })).toBeDisabled();
    await page.keyboard.type("discarded-by-offline");
    await workspace.getByRole("button", { name: "重新连接", exact: true }).click();
    await expect(terminal).toHaveAttribute("data-state", "open");
    expect(await terminal.locator(".hu-terminal").evaluate((element, previous) => element === previous, renderer)).toBe(
      true,
    );
    await expect(
      workspace.locator('.homecli-tabs [aria-selected="true"] .homecli-session-marker[data-state="waiting"]'),
    ).toBeVisible();
    await expect.poll(() => core.attached.length).toBeGreaterThan(before);
    await expect.poll(() => core.attached.at(-1)).toBe(terminalAddress);
    await workspace.getByRole("button", { name: "分栏更多操作", exact: true }).click();
    await expect(page.getByRole("menuitem", { name: "中断当前命令", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await terminal.locator(".xterm-helper-textarea").focus();
    await page.keyboard.type("resumed-by-new-lease");
    await expect.poll(() => Buffer.concat(core.input).toString()).toContain("resumed-by-new-lease");
    expect(Buffer.concat(core.input).toString()).not.toContain("discarded-by-offline");

    await desktopCall(page, "homecli.machines.change", {
      action: "rename",
      target: { id: "host-box", name: "box" },
      name: "renamed",
    });
    const renamed = terminalAddress.replace("box/", "renamed/");
    await expect.poll(() => core.attached.at(-1)).toBe(renamed);
    await expect(pane).toHaveAttribute("data-pane-id", paneId!);
    machine.state = "unreachable";
    core.dropRelay("renamed");
    await expect(terminal).toHaveAttribute("data-state", "paused");
    const original = core.terminals.get(renamed)!;
    core.terminals.set(renamed, {
      ...original,
      pid: original.pid + 1,
      created_ms: original.created_ms + 1,
      labels: {},
      title: "新一代外部 Shell",
    });
    const attachCount = core.attached.length;
    await workspace.getByRole("button", { name: "重新连接", exact: true }).click();
    await expect(pane.getByText("原进程已失效", { exact: true }).first()).toBeVisible();
    await expect(terminal).toHaveCount(0);
    await page.getByRole("button", { name: "全部会话", exact: true }).click();
    await expect(
      page.getByRole("region", { name: "全部会话", exact: true }).getByRole("button", { name: /新一代外部 Shell/ }),
    ).toBeVisible();
    expect(core.attached).toHaveLength(attachCount);
    expect(core.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(1);
    expect(core.calls.some(({ method }) => method === "terminal.kill")).toBe(false);
  } finally {
    await app?.close();
    await core.close();
  }
});

test("hc07 A14 机器管理保持当前行，展示失败原因并重试到已连接", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    await desktopCall(page, "homecli.machines.add", {
      id: id(),
      target: { kind: "via", name: "box", command: "/fixture" },
      interactive: false,
    });
    core.machines.get("box")!.state = "disconnected";
    core.faults.connectFailure = true;
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByRole("button", { name: "机器管理", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "机器管理" });
    const row = dialog.locator('[data-machine-id="host-box"]');
    await row.locator(".homecli-machine-summary button").click();
    await row.getByRole("button", { name: "连接 box", exact: true }).press("Enter");
    await expect(row.getByText("目标机连接超时，测试夹具拒绝此次重试", { exact: true })).toBeVisible();
    await expect(row.locator(".homecli-machine-summary button")).toHaveAttribute("aria-expanded", "true");
    core.faults.connectFailure = false;
    await row.getByRole("button", { name: "重试连接 box", exact: true }).press("Enter");
    await expect(row.locator(".homecli-machine-summary button")).toContainText("已连接");
    await expect(row.locator(".homecli-machine-summary button")).toHaveAttribute("aria-expanded", "true");
    await expect(dialog).toBeVisible();
    expect(core.calls.filter(({ method }) => method === "machine.connect")).toHaveLength(2);
    core.machines.get("box")!.state = "needs_login";
    await expect(row.getByRole("button", { name: "登录", exact: true })).toBeVisible();
  } finally {
    await app?.close();
    await core.close();
  }
});

test("hc07 A17 Space 菜单与机器管理共享指定机器的检测结果", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    const observed: unknown[] = [];
    const states: Record<string, { phase: string; version: string; latest: string }> = {};
    await page.route("**/api/v1/call", async (route) => {
      const body = route.request().postDataJSON() as {
        capability?: string;
        input?: { target?: { id: string } };
      } | null;
      if (body?.capability === "homecli.machines.checkUpdate") {
        observed.push(body.input);
        const id = body.input?.target?.id ?? "local";
        const state = { phase: id === "local" ? "latest" : "updated", version: "0.1.25", latest: "0.1.25" };
        states[id] = state;
        return route.fulfill({ json: { ok: true, data: state } });
      }
      if (body?.capability === "homecli.machines.updateState")
        return route.fulfill({ json: { ok: true, data: states } });
      return route.continue();
    });
    await desktopCall(page, "homecli.machines.add", {
      id: id(),
      target: { kind: "via", name: "box", command: "/fixture" },
      interactive: false,
    });
    await desktopCall<Space>(page, "homecli.workspaces.save", {
      name: "远端更新检查",
      machineId: "host-box",
      directory: "/srv/app",
    });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByTestId("homecli-space-item").filter({ hasText: "远端更新检查" }).click({ button: "right" });
    const menu = page.getByRole("menu", { name: "远端更新检查 的 Space 操作" });
    await menu.getByRole("menuitem", { name: "检测与更新" }).press("Enter");
    await expect(menu.getByRole("status", { exact: true })).toHaveText("已更新至 0.1.25");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "机器管理", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "机器管理" });
    const box = dialog.locator('[data-machine-id="host-box"]');
    await expect(box.getByText("已更新至 0.1.25")).toBeVisible();
    const local = dialog.locator('[data-machine-id="local"]');
    await local.getByRole("button", { name: "检测与更新", exact: true }).press("Enter");
    await expect(local.getByText("已是最新 · 0.1.25")).toBeVisible();
    expect(observed).toEqual([{ target: { id: "host-box", name: "box" } }, {}]);
  } finally {
    await app?.close();
    await core.close();
  }
});
