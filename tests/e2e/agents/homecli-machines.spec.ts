import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { _electron as electron, expect, test } from "@playwright/test";
import { startHcMachineCore } from "../../../plugins/homecli/test/fixtures/hc-machine-core.js";
import { startHcHistoryCore } from "../../../plugins/homecli/test/fixtures/hc-history-core.js";
import { startHcTargetWorkspaces } from "../../../plugins/homecli/test/fixtures/hc-target-workspaces.js";
import { openApp, rmTree } from "../helpers/launch.js";
import { candidateEnvironment, candidatePackage, confirmCandidate, disposeCandidate } from "../helpers/candidate-package.js";
import { desktopCall } from "../ssh/workbench.js";
import type { MachineStatus } from "../../../plugins/homecli/src/shared/machines.js";
import type { WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";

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

test("homecli 停用 SSH 后添加 HC machine 并在断线后重挂原终端", async () => {
  const core = await startHcMachineCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await desktopCall(page, "plugins.setEnabled", { id: "ssh", enabled: false });
    await page.getByRole("button", { name: "homecli" }).first().click();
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
    await page.getByRole("button", { name: "homecli" }).first().click();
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
      await desktopCall(page, "homecli.machines.add", { id: id(), target: { kind: "via", name, command: "/fixture" }, interactive: false });
    }
    await page.getByRole("button", { name: "homecli" }).first().click();
    await page.getByRole("button", { name: "HC 机器" }).click();
    const dialog = page.getByRole("dialog", { name: "HC 机器" });
    const machines = dialog.getByRole("list", { name: "已添加的机器" });
    for (const name of ["box", "lab"]) {
      const row = machines.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
      await row.getByRole("button", { name: "工作区", exact: true }).click();
      const workspace = dialog.getByRole("region", { name: `${name} 工作区`, exact: true });
      await workspace.getByLabel("工作区名称").fill(name);
      await workspace.getByLabel("目标绝对目录").fill("/srv/app");
      await workspace.getByRole("button", { name: "新建工作区", exact: true }).click();
      await expect(workspace.getByRole("button", { name: name === "box" ? "codex" : "claude", exact: true })).toBeEnabled();
      await workspace.getByRole("button", { name: "文件", exact: true }).click();
      await workspace.getByRole("button", { name: "readme.txt", exact: true }).click();
      await expect(workspace.getByText(`host-${name} content`, { exact: true })).toBeVisible();
      await workspace.getByRole("button", { name: "启动 Shell", exact: true }).click();
      await expect(workspace.getByRole("tabpanel").getByText(`${name}/t3`, { exact: true })).toBeVisible();
    }
    await machines
      .getByRole("listitem")
      .filter({ has: page.getByText("box", { exact: true }) })
      .getByRole("button", { name: "工作区", exact: true })
      .click();
    const workspace = dialog.getByRole("region", { name: "box 工作区", exact: true });
    await workspace.getByRole("button", { name: "box · /srv/app", exact: true }).click();
    await workspace.getByRole("button", { name: "更改", exact: true }).click();
    const commit = workspace.getByRole("form", { name: "提交 Git 变更" });
    await commit.getByRole("checkbox", { name: /box-only\.txt/ }).check();
    await commit.getByLabel("提交说明").fill("selected target only");
    await commit.getByRole("button", { name: "提交所选 1 个文件", exact: true }).click();
    await expect(commit.getByRole("checkbox", { name: /box-only\.txt/ })).toHaveCount(0);
    expect(core.runGit("host-box", ["show", "--pretty=format:", "--name-only", "HEAD"]).trim()).toBe("box-only.txt");
    expect(core.runGit("host-box", ["diff", "--cached", "--name-only"]).trim()).toBe("staged.txt");
    expect(core.runGit("host-lab", ["log", "-1", "--format=%s"]).trim()).toBe("initial");
    await workspace.getByRole("button", { name: "Worktree", exact: true }).click();
    const worktree = workspace.getByRole("region", { name: "目标 Worktree" }).getByRole("listitem").filter({ hasText: "/srv/linked" });
    await worktree.getByRole("button", { name: "移除", exact: true }).click();
    const removal = page.getByRole("dialog", { name: "移除目标 Worktree" });
    await expect(removal.getByText("dirty.txt", { exact: true })).toBeVisible();
    await expect(removal.getByText(/unpushed topic work/)).toBeVisible();
    await expect(removal.getByRole("button", { name: "确认移除", exact: true })).toBeDisabled();
    await removal.getByRole("button", { name: "取消", exact: true }).click();
    await expect(worktree).toBeVisible();
    await worktree.getByRole("button", { name: "移除", exact: true }).click();
    await removal.getByRole("checkbox", { name: /确认移除该目录/ }).check();
    core.write("host-box", "linked/dirty.txt", "same file saved after confirmation\n");
    await removal.getByRole("button", { name: "确认移除", exact: true }).click();
    await expect(removal.getByRole("alert")).toBeVisible();
    await removal.getByRole("button", { name: "取消", exact: true }).click();
    await expect(worktree).toBeVisible();
    await worktree.getByRole("button", { name: "移除", exact: true }).click();
    await removal.getByRole("checkbox", { name: /确认移除该目录/ }).check();
    await removal.getByRole("button", { name: "确认移除", exact: true }).click();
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
      await desktopCall(page, "homecli.machines.add", { id: id(), target: { kind: "via", name, command: "/fixture" }, interactive: false });
    }
    await page.getByRole("button", { name: "homecli" }).first().click();
    await page.getByRole("button", { name: "HC 机器" }).click();
    const dialog = page.getByRole("dialog", { name: "HC 机器" });
    for (const name of ["box", "lab"]) {
      const row = dialog
        .getByRole("list", { name: "已添加的机器" })
        .getByRole("listitem")
        .filter({ has: page.getByText(name, { exact: true }) });
      await row.getByRole("button", { name: "工作区", exact: true }).click();
      const workspace = dialog.getByRole("region", { name: `${name} 工作区` });
      await workspace.getByLabel("工作区名称").fill(name);
      await workspace.getByLabel("目标绝对目录").fill("/srv/app");
      await workspace.getByRole("button", { name: "新建工作区", exact: true }).click();
      await workspace.getByRole("button", { name: "会话历史", exact: true }).click();
      const history = workspace.getByRole("region", { name: "目标机会话历史" });
      await history.getByRole("button", { name: "查询历史" }).click();
      await history.getByRole("button", { name: new RegExp(`host-${name} 原句 · 019a7c31`) }).click();
      await expect(history.getByText(`host-${name} 原句`, { exact: true })).toBeVisible();
      await history.getByRole("button", { name: "固定会话", exact: true }).click();
      await expect(history.getByRole("button", { name: /^已固定/ })).toBeVisible();
    }
    await dialog.getByRole("button", { name: "在原目录恢复" }).click();
    await expect(dialog.getByText(/Agent · lab · lab\/t/)).toBeVisible();
    expect(core.calls.filter(({ method }) => method === "terminal.run").at(-1)?.params).toMatchObject({ on: "host-lab", cwd: "/srv/app", argv: ["/opt/fixture/codex", "resume", expect.stringMatching(/^019a7c31/)] });
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});

test("自动化中心可切换 HC 观察目标并暂停、删除计划", async () => {
  const core = await startHcHistoryCore();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    for (const name of ["box", "lab"]) {
      await desktopCall(page, "homecli.machines.add", { id: id(), target: { kind: "via", name, command: "/fixture" }, interactive: false });
    }
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    await page.getByRole("button", { name: "计划", exact: true }).click();
    const plans = page.getByTestId("plan-directory");
    await plans.getByRole("button", { name: "新建状态观察" }).click();
    const editor = page.getByRole("dialog", { name: "新建状态观察" });
    await editor.getByLabel("计划名称").fill("目标机连接观察");
    await editor.getByLabel("观察类型").selectOption("hc-machine");
    await editor.getByLabel("观察对象").selectOption({ label: "box" });
    await editor.getByRole("button", { name: "保存观察" }).click();
    const row = plans.locator("[data-plan-id]").filter({ hasText: "目标机连接观察" });
    const planId = await row.getAttribute("data-plan-id");
    await row.getByTestId("rule-row").click();
    const detail = page.getByTestId("rule-detail");
    await detail.getByRole("button", { name: "编辑观察" }).click();
    const change = page.getByRole("dialog", { name: "编辑状态观察" });
    await change.getByLabel("观察对象").selectOption({ label: "lab" });
    await change.getByRole("button", { name: "保存观察" }).click();
    await expect(change).toBeHidden();
    expect(await desktopCall(page, "automations.plans.readObservation", { planId })).toMatchObject({ target: { kind: "hc-machine", machineId: "host-lab", coreId: "fixture-engine-core" } });
    await detail.getByRole("button", { name: "启用", exact: true }).click();
    await detail.getByRole("button", { name: "暂停", exact: true }).click();
    await expect(detail).toContainText("已暂停");
    await detail.getByRole("button", { name: "更多操作" }).click();
    await page.getByRole("dialog", { name: "计划操作" }).getByRole("button", { name: "删除计划" }).click();
    await page.getByRole("dialog", { name: "删除计划" }).getByRole("button", { name: "删除计划" }).click();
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
    await page.getByRole("button", { name: "homecli" }).first().click();
    await page.getByRole("button", { name: "HC 机器" }).click();
    const dialog = page.getByRole("dialog", { name: "HC 机器" });
    await dialog.getByText("添加机器", { exact: true }).click();
    for (const [index, target] of ["login-needed", "first-key"].entries()) {
      const name = `interactive-${index}`;
      await dialog.getByLabel("OpenSSH 目标或 Host 别名").fill(target);
      await dialog.getByLabel("机器名称").fill(name);
      await dialog.getByRole("button", { name: "添加", exact: true }).click();
      await dialog.getByRole("button", { name: "在终端中继续" }).click();
      await expect(dialog.getByText(new RegExp(`添加机器 · t${index + 1}`, "u"))).toBeVisible();
      expect(core.calls.filter(({ method }) => method === "terminal.run").at(-1)?.params.argv).toEqual([expect.any(String), "machine", "add", "--name", name, "--", target]);
    }
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});

test("#19 09 工作台在同路径双机查看文件，从 Agents 与搜索定位原终端", async () => {
  const core = await startHcTargetWorkspaces();
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await launch(core.endpoint);
    const { page } = app;
    for (const name of ["box", "lab"]) {
      await desktopCall(page, "homecli.machines.add", { id: id(), target: { kind: "via", name, command: "/fixture" }, interactive: false });
      const space = await desktopCall<{ id: string; revision: number }>(page, "homecli.workspaces.save", { machineId: `host-${name}`, name: `项目 ${name}`, directory: "/srv/app" });
      const scope = { spaceId: space.id, spaceRevision: space.revision };
      const layout = await desktopCall<WorkspaceView>(page, "homecli.layout.get", scope);
      await desktopCall(page, "homecli.workspaces.launch", { ...scope, baseVersion: layout.version, target: { kind: "tab" }, provider: "shell", id: id() });
      const origin = core.terminals.get(`${name}/t3`)!;
      Object.assign(origin, { title: "同名 Agent", status: { state: "blocked", app: "codex" }, status_ms: 1_796_024_100_000 });
      const child = { ...origin, address: `${name}/t9`, pid: 4890, created_ms: origin.created_ms + 100, labels: {} };
      Object.assign(child, { parent: origin.address, title: "原 Agent 的子项", status: { state: "working", app: "pi" } });
      core.terminals.set(child.address, child);
    }
    await page.getByRole("button", { name: "homecli", exact: true }).first().click();
    await expect(page.getByRole("complementary", { name: "会话历史", exact: true })).toHaveCount(0);
    for (const name of ["box", "lab"]) {
      await page.getByRole("button", { name: `项目 ${name}`, exact: true }).click();
      await page.getByRole("button", { name: "Files", exact: true }).click();
      const files = page.getByRole("complementary", { name: "工作区文件", exact: true });
      await files.getByRole("button", { name: "readme.txt", exact: true }).click();
      await expect(files.getByLabel("所选文件")).toContainText(`host-${name} content`);
      await files.getByRole("button", { name: "关闭 工作区文件" }).click();
      const agents = page.getByRole("region", { name: "Agents", exact: true });
      await expect(agents.getByRole("button", { name: /^同名 Agent/ })).toHaveAttribute("title", new RegExp(`${name}/t3`));
      await agents.getByRole("button", { name: /原 Agent 的子项/ }).click();
      const peek = page.getByRole("region", { name: "Peek", exact: true });
      await expect(peek.getByLabel("只读终端屏幕")).toContainText(`${name}/t9`);
      await peek.getByRole("button", { name: "固定", exact: true }).click();
      await expect(peek.getByRole("button", { name: "取消固定", exact: true })).toBeEnabled();
      await peek.getByRole("button", { name: "关闭 Peek" }).click();
      await page.getByRole("button", { name: "搜索工作区或 Agent" }).click();
      const search = page.getByRole("dialog", { name: "转到工作区或 Agent" });
      await search.getByRole("searchbox").fill("同名 Agent");
      await search.getByRole("button", { name: new RegExp(`${name}/t3`) }).click();
      await expect(page.getByRole("region", { name: "目标终端画布" }).getByRole("tabpanel")).toBeVisible();
    }
    await page.setViewportSize({ width: 800, height: 600 });
    const active = page.getByRole("region", { name: "项目 lab", exact: true });
    await active.getByRole("button", { name: "Files", exact: true }).click();
    await page.getByRole("button", { name: "关闭 工作区文件" }).click();
    await expect(active.getByRole("tabpanel").getByRole("application")).toBeVisible();
  } finally {
    try {
      await app?.close();
    } finally {
      await core.close();
    }
  }
});
