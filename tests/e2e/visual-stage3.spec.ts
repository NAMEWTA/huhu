import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { _electron as electron, expect, test, type Locator, type Page } from "@playwright/test";
import { HerdrCore } from "../../packages/herdr-client/src/herdr-core.js";
import { machineId } from "../../packages/vault/src/vault-metadata.js";
import { HcMachines } from "../../plugins/homecli/src/engine/hc-machines.js";
import type { MachineStatus } from "../../plugins/homecli/src/shared/machines.js";
import type { Space } from "../../plugins/homecli/src/shared/space.js";
import type {
  WorkspaceLaunchView,
  WorkspaceTarget,
  WorkspaceView,
} from "../../plugins/homecli/src/shared/workspace-layout.js";
import { startHcTargetWorkspaces } from "../../plugins/homecli/test/fixtures/hc-target-workspaces.js";
import { isolatedCore, localCoreRelay } from "../../scripts/homecli-isolated-core.mjs";
import {
  electronEnvironment,
  isolatedRuntimeDisplayArgs,
  rmTree,
  root,
  stopVaultCore,
  testEnv,
  withPluginChoices,
} from "./helpers/launch.js";
import { treeFolder, treeItem } from "./helpers/tree.js";
import { call, engineReady } from "./knowledge/session-slow-bridge.js";

const output = process.env["HUHU_SHOTS_DIR"];
const coreBinary = process.env["HUHU_HOMECLI_HC_BIN"];
const viewport = { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false };
const project = "Huhu 开发";
const remoteRoot = "/srv/app";
const zone = "Asia/Taipei";
const hcRequestId = () => `hc-terminal-${randomUUID()}`;
const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole("button", { name, exact: typeof name === "string" });
const tool = (page: Page, name: string) =>
  page.getByRole("tablist", { name: "工作区工具" }).getByRole("tab", { name, exact: true });
const rail = (page: Page, name: string) => button(page.getByRole("navigation", { name: "功能图标栏" }), name).click();
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const aside = (page: Page, name: string) => page.getByRole("complementary", { name, exact: true });
const machines = (page: Page) => dialog(page, "机器管理");
const machine = (page: Page, id: string) => machines(page).locator(`[data-machine-id="${id}"]`);
const spaceRow = (page: Page, owner: Space) =>
  page.getByTestId("homecli-space-item").and(page.locator(`[data-space-id="${owner.id}"]`));
const pane = (page: Page, id: string) => page.getByTestId("workspace-pane").and(page.locator(`[data-pane-id="${id}"]`));
const git = (directory: string, ...args: string[]) =>
  execFileSync("git", ["-C", directory, ...args], { encoding: "utf8" }).trim();
const cleanups = async (steps: (() => unknown)[]) => {
  const errors: unknown[] = [];
  for (const step of steps) {
    try {
      await step();
    } catch (error) {
      errors.push(error);
    }
  }
  return errors;
};

test.skip(!output, "设置 HUHU_SHOTS_DIR 后采集阶段三截图");
test.skip(process.platform !== "linux", "阶段三截图按 Linux Electron 验收");
test.setTimeout(85_000);
test.use({ trace: "off", screenshot: "off", video: "off" });

function seedRepository(vault: string, checkout: string) {
  git(vault, "init", "-q", "-b", "main", "--template=");
  git(vault, "config", "user.name", "示例团队");
  git(vault, "config", "user.email", "review@example.invalid");
  git(vault, "config", "commit.gpgsign", "false");
  mkdirSync(path.join(vault, "src", "ui"), { recursive: true });
  mkdirSync(path.join(vault, "notes"));
  mkdirSync(path.join(vault, "assets"));
  writeFileSync(path.join(vault, ".gitignore"), ".huhu/\n.agents/\n");
  writeFileSync(path.join(vault, "README.md"), "# Huhu 开发\n\n工作区与关联工作树。\n");
  writeFileSync(path.join(vault, "package.json"), '{"name":"huhu-demo","private":true}\n');
  writeFileSync(path.join(vault, "src", "ui", "Pane.tsx"), 'export const title = "终端分栏";\n');
  writeFileSync(path.join(vault, "src", "workspace.ts"), 'export const scope = "space";\n');
  writeFileSync(path.join(vault, "notes", "plan.md"), "# 计划\n\n完成第一轮评审。\n");
  writeFileSync(path.join(vault, "notes", "agenda.md"), "# 议程\n\n周三 10:00。\n");
  writeFileSync(
    path.join(vault, "assets", "cover.png"),
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3AcAAAAASUVORK5CYII=",
      "base64",
    ),
  );
  git(vault, "add", ".");
  git(vault, "commit", "-qm", "建立项目与 Space");
  const base = git(vault, "rev-parse", "HEAD");
  git(vault, "worktree", "add", "-q", "-b", "feat/review", checkout);
  writeFileSync(path.join(checkout, "src", "workspace.ts"), 'export const scope = "worktree";\n');
  git(checkout, "add", ".");
  git(checkout, "commit", "-qm", "显示每个分栏的工作树");
  git(checkout, "tag", "review-v1");
  writeFileSync(path.join(vault, "index.md"), "# 索引\n\n- [[notes/plan]]\n");
  git(vault, "add", "index.md");
  git(vault, "commit", "-qm", "整理项目索引");
  git(vault, "merge", "-q", "--no-ff", "-m", "合并工作树面板", "feat/review");
  return base;
}

function seedSync(vault: string, remote: string, base: string) {
  git(vault, "init", "-q", "--bare", "-b", "main", remote);
  git(vault, "switch", "-qc", "fixture-incoming", base);
  writeFileSync(path.join(vault, "notes", "review.md"), "# 远端评审\n\n请核对工作树入口。\n");
  git(vault, "add", "notes/review.md");
  git(vault, "commit", "-qm", "补充远端评审");
  git(vault, "push", "-q", remote, "HEAD:main");
  git(vault, "switch", "-q", "main");
  git(vault, "branch", "-D", "fixture-incoming");
  writeFileSync(path.join(vault, "notes", "plan.md"), "# 计划\n\n补充第二轮评审。\n");
}

type RemoteCore = Awaited<ReturnType<typeof startHcTargetWorkspaces>>;
type SessionCores = Awaited<ReturnType<typeof startSessionCores>>;
type Surface = {
  page: Page;
  vault: string;
  checkout: string;
  remote: string;
  core?: RemoteCore;
  sessionCores?: SessionCores;
};
type Setup = { localCore?: boolean; remoteCore?: boolean; sessionCores?: boolean; sync?: boolean; notes?: boolean };

function capture(id: string, setup: Setup, enter: (surface: Surface) => Promise<void>) {
  test(id, async ({ browserName: _browserName }, info) => {
    const directory = path.resolve(output!);
    mkdirSync(directory, { recursive: true });
    const target = path.join(directory, `${id}.app.png`);
    rmSync(target, { force: true });
    if (setup.localCore || setup.sessionCores)
      test.skip(!coreBinary || !existsSync(coreBinary), "设置 HUHU_HOMECLI_HC_BIN 为可执行的绝对路径");
    const temp = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-stage3-visual-")));
    const vault = path.join(temp, setup.notes ? "研究笔记" : project);
    const checkout = path.join(temp, "huhu-review");
    const remote = path.join(temp, "sync.git");
    const mode = id.endsWith("-dark") ? "dark" : "light";
    const env: NodeJS.ProcessEnv = { ...testEnv(), HUHU_VAULT: vault, TZ: zone };
    let app: Awaited<ReturnType<typeof electron.launch>> | undefined;
    let core: RemoteCore | undefined;
    let sessionCores: SessionCores | undefined;
    const closeSessionCores: (() => Promise<void>)[] = [];
    let failure: unknown;
    let cleanupErrors: unknown[] = [];
    try {
      mkdirSync(vault);
      const base = seedRepository(vault, checkout);
      if (setup.sync) withPluginChoices({ versioning: true })(vault);
      else if (!setup.notes) withPluginChoices({ homecli: true })(vault);
      if (setup.sync) seedSync(vault, remote, base);
      if (setup.notes) writeFileSync(path.join(vault, "README.md"), "# 研究笔记\n");
      if (setup.remoteCore) core = await startHcTargetWorkspaces();
      if (setup.sessionCores)
        sessionCores = await startSessionCores(temp, realpathSync(coreBinary!), closeSessionCores);
      const bin = path.join(temp, "bin");
      mkdirSync(bin);
      writeFileSync(
        path.join(bin, "codex"),
        [
          "#!/bin/sh",
          'if [ "$1" = "--version" ]; then echo "codex-cli 0.110.0"; exit 0; fi',
          'printf "接口调整\\n  已检查 Space 与关联工作树。\\n  等待核对文件预览。\\n"',
          "printf '\\033]7501;state=blocked:kind=permission:app=codex\\a'",
          "while IFS= read -r line; do :; done\n",
        ].join("\n"),
        { mode: 0o700 },
      );
      const launchEnv: NodeJS.ProcessEnv = {
        ...env,
        PATH: `${bin}${path.delimiter}${env.PATH ?? ""}`,
        XDG_DATA_HOME: path.join(temp, "xdg-data"),
        ...(core && { HUHU_HOMECLI_CORE_ENDPOINT: core.endpoint, HUHU_HOMECLI_CORE_SESSION: "e2e-borrowed" }),
        ...(sessionCores && {
          HUHU_HOMECLI_CORE_ENDPOINT: sessionCores.hub.endpoint,
          HUHU_HOMECLI_CORE_SESSION: sessionCores.hub.session,
        }),
      };
      // 避免继承执行者的远程 Core 或接入当前默认 Core。
      if (!core && !sessionCores) {
        delete launchEnv["HUHU_HOMECLI_CORE_ENDPOINT"];
        delete launchEnv["HUHU_HOMECLI_CORE_SESSION"];
      }
      const displayArgs = isolatedRuntimeDisplayArgs(launchEnv);
      app = await electron.launch({
        args: [root, "--no-sandbox", `--user-data-dir=${path.join(temp, "profile")}`, ...displayArgs],
        env: electronEnvironment(launchEnv),
        timeout: 15_000,
      });
      const page = await app.firstWindow({ timeout: 12_000 });
      page.setDefaultTimeout(8000);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setDeviceMetricsOverride", viewport);
      await page.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
      await engineReady(page);
      await call(page, "settings.update", {
        patch: {
          appearance: { theme: "claude", mode, fontSize: 14, motion: "reduced", density: "default" },
          dateTime: { zone },
        },
      });
      await page.reload();
      await engineReady(page);
      await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
      await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])).toEqual([1280, 800, 1]);
      await enter({ page, vault, checkout, remote, ...(core && { core }), ...(sessionCores && { sessionCores }) });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.screenshot({ path: target, animations: "disabled", scale: "css", timeout: 5000 });
    } catch (error) {
      failure = error;
      rmSync(target, { force: true });
      await info
        .attach("visual-stage3-reason", { body: String(error), contentType: "text/plain" })
        .catch(() => undefined);
    } finally {
      cleanupErrors = await cleanups([
        async () => {
          if (!app) return;
          try {
            await Promise.all(
              app.windows().map((window) => window.unrouteAll({ behavior: "ignoreErrors" }).catch(() => undefined)),
            );
          } finally {
            await app.close();
          }
        },
        () => stopVaultCore(vault, env),
        () => core?.close(),
        ...closeSessionCores.reverse(),
      ]);
      if (!cleanupErrors.length) rmTree(temp);
    }
    if (cleanupErrors.length) {
      rmSync(target, { force: true });
      throw new AggregateError(failure ? [failure, ...cleanupErrors] : cleanupErrors, `${id} 夹具清理失败 · ${temp}`);
    }
    if (failure) throw failure;
  });
}

async function localProject({ page, vault }: Surface) {
  const [initial] = await call<Space[]>(page, "homecli.workspaces.local.list", {});
  if (!initial) throw new Error("隔离 Vault 没有默认 Space");
  const owner = await call<Space>(page, "homecli.workspaces.local.save", {
    id: initial.id,
    name: project,
    root: vault,
    expectedRevision: initial.revision,
  });
  await rail(page, "HomeCLI");
  await spaceRow(page, owner).click();
  await expect(page.getByRole("heading", { name: project, exact: true })).toBeVisible();
  return owner;
}

async function launchLocal(
  page: Page,
  owner: Space,
  name: string,
  provider: "shell" | "codex",
  target: WorkspaceTarget = { kind: "tab" },
  checkoutRoot?: string,
) {
  const current = await call<WorkspaceView>(page, "homecli.layout.local.get", { spaceId: owner.id });
  const started = await call<WorkspaceLaunchView>(page, "homecli.sessions.launchInWorkspace", {
    spaceId: owner.id,
    spaceRevision: owner.revision,
    requestId: randomUUID(),
    baseVersion: current.version,
    target,
    name,
    provider,
    ...(checkoutRoot && { checkoutRoot }),
  });
  if (!started.placement) throw new Error(`会话没有进入布局：${name}`);
  expect(started.receipt.checkoutRoot).toBe(checkoutRoot ?? owner.root);
  return started.placement;
}

async function splitProject(surface: Surface) {
  const { page, checkout, core } = surface;
  const owner = await localProject(surface);
  const first = await launchLocal(page, owner, "开发环境", "shell");
  const second = await launchLocal(
    page,
    owner,
    "接口调整",
    "codex",
    { kind: "leaf", ...first, direction: "right" },
    checkout,
  );
  // 重新进入工作台，从已保存的布局装入两个终端。
  await page.reload();
  await engineReady(page);
  await rail(page, "HomeCLI");
  await spaceRow(page, owner).click();
  const shell = pane(page, first.leaf);
  const review = pane(page, second.leaf);
  for (const view of [shell, review])
    await expect(view.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 15_000 });
  if (core) {
    // 机器管理使用能同时应答本机终端请求与远程机器请求的隔离端点。
    for (const view of [shell, review]) await expect(view.locator(".xterm-rows")).toContainText("fixture-ready");
  } else {
    await shell.locator(".xterm-helper-textarea").focus();
    await page.keyboard.type("printf '开发环境 · main\\n'");
    await page.keyboard.press("Enter");
    await expect(shell.locator(".xterm-rows")).toContainText("开发环境 · main");
    await expect(review.locator(".xterm-rows")).toContainText("已检查 Space 与关联工作树");
    await expect(review.getByText("需要处理", { exact: true })).toBeVisible();
  }
  await review.locator(".xterm").click();
  const tab = page
    .getByTestId("homecli-workspace-tabstrip")
    .getByRole("tab", { name: "开发环境 · 2 栏", exact: true, selected: true });
  const label = tab.locator(":scope > .hu-tabstrip-label");
  const status = tab.locator(":scope > .homecli-session-status");
  await expect(label).toHaveText("开发环境 · 2 栏");
  await expect(status).toHaveText(core ? "运行中" : "需要处理");
  await expect(status).toBeVisible();
  await expect(label).toHaveCSS("white-space", "nowrap");
  await expect.poll(() => label.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await expect
    .poll(async () => {
      const [name, activity] = await Promise.all([label.boundingBox(), status.boundingBox()]);
      return !!(
        name &&
        activity &&
        activity.x >= name.x + name.width &&
        Math.abs(name.y + name.height / 2 - (activity.y + activity.height / 2)) <= 1
      );
    })
    .toBe(true);
  if (!core) await expect(tab).toHaveAccessibleDescription(/需要你操作|需要处理/);
  return { owner, first, review };
}

async function addMachine(page: Page, name: string, target: string) {
  await call(page, "homecli.machines.add", {
    id: hcRequestId(),
    target: { kind: "ssh", name, target },
    interactive: false,
  });
}

async function remoteProject(surface: Surface, name = project) {
  const { page } = surface;
  await addMachine(page, "box", "ssh://dev@192.0.2.26:2222");
  const owner = await call<Space>(page, "homecli.workspaces.save", {
    name,
    machineId: "host-box",
    directory: remoteRoot,
  });
  const started = await call<{ terminal: { address: string } }>(page, "homecli.workspaces.launch", {
    spaceId: owner.id,
    spaceRevision: owner.revision,
    baseVersion: 0,
    id: hcRequestId(),
    provider: "shell",
    target: { kind: "tab" },
    name: name === project ? "远端审查" : "构建检查",
  });
  await rail(page, "HomeCLI");
  await spaceRow(page, owner).click();
  const canvas = page.getByRole("region", { name: "目标终端画布" });
  await expect(canvas.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
  return { owner, address: started.terminal.address };
}

async function scopeMenu(page: Page, owner: Space) {
  const name = `${owner.name} 的 Space 操作`;
  await button(page.locator(".homecli-space-heading"), name).click();
  const menu = page.getByRole("menu", { name, exact: true });
  await expect(menu).toContainText(owner.root);
  return menu;
}

async function showWorkspaceFiles(page: Page, checkout: string, { preview = false } = {}) {
  const tools = button(page, "工作区工具");
  if ((await tools.getAttribute("aria-expanded")) !== "true") await tools.click();
  const files = tool(page, "文件");
  if ((await files.getAttribute("aria-selected")) !== "true") await files.click();
  await expect(files).toHaveAttribute("aria-selected", "true");
  const panel = aside(page, "工作区文件");
  await expect(panel.getByRole("tabpanel", { name: "文件", exact: true })).toBeVisible();
  await expect(panel.getByText(checkout, { exact: true })).toBeVisible();
  await expect(button(panel, "新建 Git 工作树")).toBeVisible();
  const browser = panel
    .getByRole("region", { name: "文档与目录" })
    .filter({ has: page.getByText(checkout, { exact: true }) });
  const tree = browser.getByRole("tree", { name: "目录内容" });
  for (const path of ["src/", "src/ui/"]) {
    const directory = tree.locator(`[data-item-path="${path}"]`);
    if ((await directory.getAttribute("aria-expanded")) !== "true") await directory.click();
    await expect(directory).toHaveAttribute("aria-expanded", "true");
  }
  await expect(tree.locator('[data-item-path="src/ui/Pane.tsx"]')).toBeVisible();
  const file = tree.locator('[data-item-path="src/workspace.ts"]');
  await expect(file).toBeVisible();
  const filePreview = panel.getByRole("region", { name: "所选文件" });
  if (!preview) {
    await expect(filePreview).toHaveCount(0);
    return;
  }
  await file.press("Enter");
  await expect(file).toHaveAttribute("aria-selected", "true");
  await expect(filePreview).toContainText('"worktree"');
}

async function changes(surface: Surface) {
  const { page, vault } = surface;
  writeFileSync(path.join(vault, "README.md"), "# Huhu 开发\n\n工作区与关联工作树。\n开发环境使用 main。\n");
  expect(git(vault, "diff", "--name-only", "HEAD", "--", "README.md")).toBe("README.md");
  const { first } = await splitProject(surface);
  await pane(page, first.leaf).locator(".xterm").click();
  const tools = button(page, "工作区工具");
  if ((await tools.getAttribute("aria-expanded")) !== "true") await tools.click();
  await tool(page, "变更").click();
  const panel = aside(page, "工作区变更");
  await expect(panel.getByText(vault, { exact: true })).toBeVisible();
  const tree = panel.getByRole("tree", { name: "未提交变更", exact: true });
  await tree.getByRole("treeitem").first().press("End");
  const readme = tree.locator('[role="treeitem"][data-item-path="README.md"]');
  await expect(readme).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(readme).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByRole("region", { name: "差异 README.md" })).toContainText("开发环境使用 main。");
  return panel;
}

async function syncPreview({ page, remote }: Surface) {
  await call(page, "sync.update", { remote, branch: "main" });
  await rail(page, "版本历史");
  await page.getByTestId("versioning-nav-sync").click();
  await page.getByTestId("sync-preview").click();
  const preview = page.getByTestId("sync-preview-result");
  await expect(preview.getByRole("tab", { name: /待推送/ })).toHaveAttribute("aria-selected", "true");
  await expect(preview).toContainText(/远端领先\s*1/);
  await expectTextDiff(preview);
  await expect(preview.getByText("正在读取文件版本…", { exact: true })).toBeHidden();
}

async function expectTextDiff(scope: Locator) {
  const diff = scope.getByRole("region", { name: /^差异 / });
  await expect(diff).toBeVisible();
  await expect(diff.getByRole("tab", { name: "统一", exact: true, selected: true })).toBeVisible();
}

async function expectGraphReady(page: Page) {
  const graph = page.getByTestId("commit-graph");
  await expect(graph.getByRole("table", { name: "Git 提交历史" })).toBeVisible();
  const details = graph.getByRole("complementary", { name: "所选提交详情" });
  await expect(details.getByRole("heading", { level: 2 })).toBeVisible();
  await expectTextDiff(details);
  await expect(graph.getByText(/正在读取(?:提交|文件版本)…/)).toHaveCount(0);
}

const localCore = { localCore: true };
const remoteCore = { remoteCore: true };
const workbench = async (surface: Surface, { preview = false } = {}) => {
  const { page, checkout } = surface;
  const { review } = await splitProject(surface);
  await showWorkspaceFiles(page, checkout, { preview });
  const terminalInput = review.locator(".xterm-helper-textarea");
  await terminalInput.focus();
  await expect(terminalInput).toBeFocused();
  if (preview) {
    const files = aside(page, "工作区文件");
    await expect(
      files.getByRole("tree", { name: "目录内容" }).locator('[data-item-path="src/workspace.ts"]'),
    ).toHaveAttribute("aria-selected", "true");
  }
};

capture("stage3-workbench", localCore, workbench);
capture("stage3-workbench-dark", localCore, workbench);
capture("stage3-empty", localCore, async ({ page, vault }) => {
  const release = path.join(path.dirname(vault), "release");
  mkdirSync(release);
  const owner = await call<Space>(page, "homecli.workspaces.local.save", { name: "发布清单", root: release });
  await rail(page, "HomeCLI");
  await spaceRow(page, owner).click();
  const heading = page.locator(".homecli-space-heading");
  await expect(heading.getByRole("heading", { name: "发布清单", exact: true })).toBeVisible();
  await expect(heading.locator("code")).toHaveText(release);
  await expect(page.locator(".homecli-workspace-empty")).toContainText("新建会话");
  await expect(button(page, "启动会话")).toBeEnabled();
  await expect(button(page, "新建会话")).toBeEnabled();
  await expect
    .poll(async () => (await call<{ phase: string }>(page, "homecli.runtime.status", {})).phase)
    .toBe("ready");
  await expect(page.getByRole("progressbar", { name: "终端服务准备进度" })).toBeHidden();
  await expect(page.getByText("检查终端服务", { exact: true })).toBeHidden();
  const canvas = page.locator(".homecli-workspace-empty");
  const [area, group] = await Promise.all([canvas.boundingBox(), canvas.locator(".hu-empty-state").boundingBox()]);
  if (!area || !group) throw new Error("未显示空 Space 的内容区域");
  expect(Math.abs(area.x + area.width / 2 - (group.x + group.width / 2))).toBeLessThanOrEqual(2);
  expect(Math.abs(area.y + area.height / 2 - (group.y + group.height / 2))).toBeLessThanOrEqual(2);
});
capture("stage3-launch", localCore, async (surface) => {
  await workbench(surface);
  await button(surface.page, "新建会话").click();
  const shell = dialog(surface.page, "新建会话").getByRole("radio", { name: "Shell", exact: true });
  await shell.check();
  await expect(shell).toBeChecked();
});
capture("stage3-terminate", localCore, async (surface) => {
  const { first } = await splitProject(surface);
  const shell = pane(surface.page, first.leaf);
  await shell.locator(".xterm").click();
  await showWorkspaceFiles(surface.page, surface.vault);
  await button(shell, "分栏更多操作").click();
  await expect(surface.page.getByRole("menuitem", { name: /^终止并关闭/ })).toBeVisible();
});
capture("stage3-close-all", localCore, async (surface) => {
  const { owner } = await splitProject(surface);
  await showWorkspaceFiles(surface.page, surface.checkout);
  await (await scopeMenu(surface.page, owner)).getByRole("menuitem", { name: "删除 Space 配置…" }).click();
  const confirmation = surface.page.getByTestId("space-delete-dialog");
  await button(confirmation, "查看停止范围").click();
  await expect(button(confirmation, "停止后删除配置")).toBeEnabled();
});
capture("stage3-parked", localCore, async (surface) => {
  await splitProject(surface);
  const { page } = surface;
  await page.getByTestId("homecli-workspace-tabstrip").getByRole("tab", { selected: true }).press("Shift+F10");
  await page.getByRole("menuitem", { name: "全部关闭" }).click();
  const empty = page.locator(".homecli-workspace-empty");
  await expect(empty).toContainText("新建会话");
  await showWorkspaceFiles(page, surface.vault);
  await empty.click();
  const tree = aside(page, "工作区文件").getByRole("tree", { name: "目录内容" });
  await expect(tree.locator('[data-item-path="src/ui/"]')).not.toBeFocused();
  const machineTree = aside(page, "Home CLI 导航").locator(".homecli-tools-sidebar-scroll");
  await expect.poll(() => machineTree.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
});
const fileWorkbench = (surface: Surface) => workbench(surface, { preview: true });
capture("stage3-files", localCore, fileWorkbench);
capture("stage3-files-dark", localCore, fileWorkbench);
capture("stage3-changes", localCore, async (surface) => {
  await changes(surface);
});
capture("stage3-graph", localCore, async (surface) => {
  const panel = await changes(surface);
  await button(panel, "打开图谱").click();
  await surface.page
    .getByTestId("commit-graph")
    .locator('tr[data-commit]:has([data-graph-node="head"])')
    .getByRole("button")
    .click();
  await expectGraphReady(surface.page);
});
capture("stage3-vault", { sync: true }, syncPreview);
capture("stage3-vault-graph", { sync: true }, async (surface) => {
  await syncPreview(surface);
  await button(surface.page, "打开图谱").click();
  await expectGraphReady(surface.page);
  await expect(button(surface.page, "返回同步对比")).toBeVisible();
});
capture("stage3-notes", { notes: true }, async ({ page }) => {
  await rail(page, "知识库");
  await treeFolder(page, "notes").press("ArrowRight");
  await treeItem(page, "plan.md").press("Enter");
  await expect(page.getByTestId("document-tabs").getByRole("tab", { name: "plan", exact: true })).toBeVisible();
  await expect(page.getByText("完成第一轮评审。", { exact: true })).toBeVisible();
  await expect(page.getByText("加载中…", { exact: true })).toHaveCount(0);
});
capture("stage3-space-menu", localCore, async (surface) => {
  const { owner } = await splitProject(surface);
  const activeTab = surface.page.getByTestId("homecli-workspace-tabstrip").locator(".hu-tabstrip-item[data-selected]");
  await expect(activeTab).toHaveCSS("border-top-left-radius", "8px");
  await expect(activeTab).toHaveCSS("box-shadow", "none");
  await scopeMenu(surface.page, owner);
});
capture("stage3-remote-menu", remoteCore, async (surface) => {
  const { owner } = await remoteProject(surface);
  await scopeMenu(surface.page, owner);
});
capture("stage3-machines", remoteCore, async (surface) => {
  const { page, core } = surface;
  await addMachine(page, "box", "ssh://dev@192.0.2.26:2222");
  await addMachine(page, "alias", "dev-server");
  await addMachine(page, "staging", "ssh://dev@staging.example.test:2202");
  core!.machines.get("staging")!.state = "unreachable";
  core!.machines.get("staging")!.why = "连接超时（测试机）";
  await workbench(surface);
  await button(page, "机器管理").click();
  await machine(page, "host-staging").locator(".homecli-machine-summary button").click();
  await expect(button(machine(page, "host-staging"), "重试连接 staging")).toBeVisible();
  await expect(machine(page, "host-staging")).toContainText("连接超时（测试机）");
});

// hc04 · SessionBrowser 与 WorkbenchSpaces
async function startSessionCores(temp: string, binary: string, steps: (() => Promise<void>)[]) {
  async function start(name: string) {
    const core = await isolatedCore(path.join(temp, name), binary);
    steps.push(() => core.stop());
    await core.start();
    return core;
  }
  async function target(name: string) {
    const core = await start(name);
    const relay = await localCoreRelay(path.join(temp, `${name}.sock`), core.endpoint);
    steps.push(() => relay.close());
    return { name, core, relay };
  }
  return { binary, hub: await start("hub"), box: await target("box"), lab: await target("lab") };
}

function sessionProgram(title: string, state: "blocked" | "idle" | "working", provider: string) {
  return [
    "/bin/sh",
    "-c",
    String.raw`printf '\033]2;%s\007\033]7501;state=%s:app=%s\033\\' "$1" "$2" "$3"; exec /bin/cat`,
    "hc08-session",
    title,
    state,
    provider,
  ];
}

async function sessions({ page, vault, sessionCores }: Surface) {
  if (!sessionCores) throw new Error("会话截图缺少隔离 HC");
  const { hub, box, lab, binary } = sessionCores;
  async function addTarget(target: typeof box) {
    await call(page, "homecli.machines.add", {
      id: hcRequestId(),
      target: {
        kind: "via",
        name: target.name,
        command: target.core.via(target.relay.endpoint),
        session: target.core.session,
      },
      interactive: false,
    });
    const find = async () =>
      (await call<{ machines: MachineStatus[] }>(page, "homecli.machines.list", {})).machines.find(
        ({ name }) => name === target.name,
      );
    await expect.poll(async () => (await find())?.state).toBe("connected");
    const machine = await find();
    if (!machine) throw new Error(`未找到隔离目标 ${target.name}`);
    await call(page, "homecli.workspaces.save", { name: project, machineId: machine.id, directory: vault });
    return machine;
  }
  const target = await addTarget(box);
  await addTarget(lab);
  const run = async (core: typeof hub, argv: string[], parent?: string) => {
    const started = (await core.json(
      "run",
      "--bg",
      "--cwd",
      vault,
      ...(parent ? ["--parent", parent] : ["--no-parent"]),
      "--",
      ...argv,
    )) as { address: string };
    return started.address;
  };
  const parent = await run(box.core, sessionProgram("接口调整", "blocked", "codex"));
  await run(box.core, sessionProgram("远端审查", "idle", "claude-code"), parent);
  await run(box.core, sessionProgram("开发环境", "working", "shell"));
  await run(lab.core, sessionProgram("构建检查", "blocked", "pi"));

  // 使用 Tasks 共用的启动器登记原 HC 与进程代次。
  const { id: vaultId } = await call<{ id: string }>(page, "vault.info", {});
  const deviceId = machineId();
  const runtimeDir = path.join(vault, ".huhu", "runtime", deviceId);
  const core = new HerdrCore({
    bin: binary,
    vaultId,
    machineId: deviceId,
    runtimeDir: path.join(runtimeDir, "herdr"),
    borrowedEndpoint: hub.endpoint,
    session: hub.session,
  });
  const signal = AbortSignal.timeout(12_000);
  const launch = new HcMachines(core, {
    vaultId,
    deviceId,
    stateDir: path.join(runtimeDir, "homecli-terminals"),
    signal,
    readOnly: false,
  });
  const request = hcRequestId();
  try {
    await launch.launchProgram(
      target,
      vault,
      request,
      { argv: sessionProgram("核对用例", "idle", "pi"), controlled: true },
      signal,
    );
    expect(await launch.terminal(request, signal)).toMatchObject({
      state: "live",
      identity: { controlled: true, pid: expect.any(Number) },
    });
  } finally {
    core.dispose();
  }

  await rail(page, "HomeCLI");
  await button(page, "全部会话").click();
  const all = page.getByRole("region", { name: "全部会话", exact: true });
  for (const [name, provider] of [
    ["接口调整", "codex"],
    ["远端审查", "claude"],
    ["开发环境", "shell"],
    ["构建检查", "pi"],
  ] as const) {
    const row = all.getByTestId("space-session").filter({ hasText: name });
    await expect(row.locator(`[data-provider-icon="${provider}"]`)).toBeVisible();
  }
  const controlled = all.getByTestId("space-session").and(all.locator(`[data-session-id="${request}"]`));
  await expect(controlled).toContainText("核对用例");
  await expect(controlled.locator('[data-provider-icon="pi"]')).toBeVisible();
  await expect(controlled.getByText("受控任务", { exact: true })).toBeVisible();
  await expect(all.getByText("受控任务", { exact: true })).toHaveCount(1);
  const groups = all.getByTestId("homecli-session-group");
  await expect(groups.getByRole("heading", { name: "需要处理 3", exact: true })).toBeVisible();
  await expect(groups.getByRole("heading", { name: "待命 1", exact: true })).toBeVisible();
  lab.relay.disconnect();
  for (const name of ["需要处理 2", "运行中 1", "待命 1", "待核对 1"])
    await expect(groups.getByRole("heading", { name, exact: true })).toBeVisible({ timeout: 12_000 });
}
capture("stage3-sessions", { sessionCores: true }, sessions);
capture("stage3-sessions-dark", { sessionCores: true }, sessions);
capture("stage3-unclassified", remoteCore, async ({ page, core }) => {
  await addMachine(page, "lab", "ssh://dev@192.0.2.26:2222");
  core!.makeDirectory("host-lab", "ops");
  const live = {
    pid: 7342,
    created_ms: 1796024000000,
    state: "live",
    labels: {},
    finished_ms: null,
    exit_code: null,
    cwd: "/srv/ops",
  };
  core!.terminals.set("lab/t12", { ...live, address: "lab/t12", title: "日志检查", argv: ["/bin/sh"] });
  core!.terminals.set("lab/t13", {
    ...live,
    address: "lab/t13",
    title: "部署检查",
    argv: ["/opt/fixture/bin/pi"],
    status: { state: "idle" },
  });
  await rail(page, "HomeCLI");
  await button(page.getByRole("region", { name: "lab", exact: true }), /^未归类/).click();
  const inbox = page.getByRole("region", { name: "lab / 未归类", exact: true });
  await expect(inbox.getByRole("heading", { name: /\/srv\/ops/ })).toBeVisible();
  await expect(inbox.getByTestId("space-session")).toHaveCount(2);
  const deploy = inbox.getByTestId("space-session").filter({ hasText: "部署检查" });
  await expect(deploy).toContainText("Pi · lab/t13");
  await expect(deploy.locator('[data-provider-icon="pi"]')).toBeVisible();
});

// hc07 · 已接受的布局、远端连接恢复、检测更新入口
async function offlineScenarios(surface: Surface, reconnect: boolean) {
  const { page, core } = surface;
  const { owner, address } = await remoteProject(surface, "夜间构建");
  const workspace = page.getByRole("region", { name: owner.name, exact: true });
  const savedPane = workspace.getByTestId("workspace-pane");
  const terminal = savedPane.getByTestId("terminal-view");
  const viewport = terminal.locator(".xterm-rows");
  await expect(viewport).toContainText("fixture-ready");
  const paneId = await savedPane.getAttribute("data-pane-id");
  const sessionId = await savedPane.getAttribute("data-session-id");
  if (!paneId || !sessionId) throw new Error("远端夹具没有接受首个会话");
  const originalAttachments = core!.attached.length;
  const box = core!.machines.get("box")!;
  box.state = "disconnected";
  delete box.why;
  core!.dropRelay("box");
  const offline = workspace.getByRole("status").filter({ hasText: "显示上次布局，终端状态待核对。" });
  await expect(offline).toBeVisible();
  await expect(workspace.locator(".homecli-space-heading").getByText("未连接", { exact: true })).toBeVisible();
  await expect(savedPane).toHaveAttribute("data-pane-id", paneId);
  await expect(savedPane.getByText("待核对", { exact: true }).first()).toBeVisible();
  await expect(terminal).toHaveAttribute("data-state", "paused");
  await expect(terminal).toHaveAttribute("inert", "");
  await expect(viewport).toContainText("fixture-ready");
  await expect(button(workspace, "新建会话")).toBeDisabled();
  const reconnectButton = button(workspace, "重新连接");
  await expect(reconnectButton).toBeEnabled();
  const activeTab = workspace.getByTestId("homecli-workspace-tabstrip").locator(".hu-tabstrip-item[data-selected]");
  await expect(activeTab).toHaveCSS("border-top-left-radius", "8px");
  await expect(activeTab).toHaveCSS("box-shadow", "none");
  if (!reconnect) return;
  core!.terminals.get(address)!.status = { state: "done" };
  await reconnectButton.click();
  await expect(offline).toBeHidden();
  await expect(terminal).toHaveAttribute("data-state", "open");
  await expect(savedPane).toHaveAttribute("data-pane-id", paneId);
  await expect(savedPane).toHaveAttribute("data-session-id", sessionId);
  await expect.poll(() => core!.attached.length).toBeGreaterThan(originalAttachments);
  await expect.poll(() => core!.attached.at(-1)).toBe(address);
  await expect(savedPane.getByText("待命", { exact: true })).toBeVisible();
}
capture("stage3-offline", remoteCore, (surface) => offlineScenarios(surface, false));
capture("stage3-reconnected", remoteCore, (surface) => offlineScenarios(surface, true));
capture("stage3-hc-check", localCore, async (surface) => {
  await workbench(surface);
  const { page } = surface;
  await button(page, "机器管理").click();
  const local = machine(page, "local");
  await local.locator(".homecli-machine-summary button").click();
  await expect(local.locator(".homecli-machine-summary button")).toHaveAttribute("aria-expanded", "true");
  await expect(button(local, "检测与更新")).toBeEnabled();
});
