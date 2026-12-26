import { openWorkspaceTool } from "../helpers/homecli-tools.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { _electron as electron, expect, test as base, type ElectronApplication, type Page } from "@playwright/test";
import { HerdrClient } from "../../../packages/herdr-client/src/client.js";
import type { Terminal } from "../../../plugins/homecli/src/engine/launch-binding.js";
import type { MachineStatus } from "../../../plugins/homecli/src/shared/machines.js";
import type { Space } from "../../../plugins/homecli/src/shared/space.js";
import type { WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";
import { isolatedCore, localCoreRelay } from "../../../scripts/homecli-isolated-core.mjs";
import { withFixtureCleanup } from "../helpers/candidate-desktop.js";
import {
  candidateEnvironment,
  candidateHostHc,
  candidatePackage,
  confirmCandidate,
  disposeCandidate,
} from "../helpers/candidate-package.js";
import { electronEnvironment, rmTree, stopVaultCore, testEnv } from "../helpers/launch.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";
import { desktopCall } from "../ssh/workbench.js";

type Core = Awaited<ReturnType<typeof isolatedCore>>;
type Relay = Awaited<ReturnType<typeof localCoreRelay>>;

type DualCore = {
  directory: string;
  local: Core;
  remote: Core;
  machine: MachineStatus;
  page: Page;
  reopen(): Promise<Page>;
};

const machineName = "hc08-lab";
const requestId = () => `hc-terminal-${randomUUID()}`;
const test = base.extend<{ dual: DualCore }>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright requires fixture dependency destructuring.
  dual: async ({}, use) => {
    test.setTimeout(120_000);
    const binary = await candidateHostHc();
    if (!binary) throw new Error("请为 hc08 准备官方 HC 可执行文件");
    const directory = mkdtempSync("/tmp/hc08-");
    const vault = path.join(directory, "vault");
    const artifact = Boolean(process.env["HUHU_TASK_JOURNEY_PACKAGE_ARTIFACT"]);
    let local: Core | undefined;
    let remote: Core | undefined;
    let relay: Relay | undefined;
    let desktop: ElectronApplication | undefined;
    async function closeDesktop() {
      if (!desktop) return;
      await desktop.close();
      desktop = undefined;
    }
    await withFixtureCleanup(async () => {
      mkdirSync(vault);
      seedPluginPreferences(vault, { homecli: true });
      local = await isolatedCore(path.join(directory, "local"), binary);
      remote = await isolatedCore(path.join(directory, "remote"), binary);
      await local.start();
      await remote.start();
      relay = await localCoreRelay(path.join(directory, "relay.sock"), remote.endpoint);

      const env = electronEnvironment({
        ...(artifact ? candidateEnvironment() : testEnv()),
        HUHU_VAULT: vault,
        HUHU_HOMECLI_CORE_ENDPOINT: local.endpoint,
        HUHU_HOMECLI_CORE_SESSION: local.session,
        HUHU_HOMECLI_HC_BIN: binary,
      });
      async function openDesktop() {
        desktop = await electron.launch({
          ...(artifact ? { executablePath: (await candidatePackage()).executablePath } : {}),
          args: [
            ...(artifact ? [] : [path.resolve(import.meta.dirname, "../../../apps/desktop")]),
            "--no-sandbox",
            `--user-data-dir=${path.join(directory, "desktop")}`,
          ],
          env,
        });
        const page = await desktop.firstWindow();
        await engineReady(page);
        if (artifact) await confirmCandidate(desktop, page);
        return page;
      }

      const page = await openDesktop();
      await desktopCall(page, "homecli.machines.add", {
        id: requestId(),
        interactive: false,
        target: { kind: "via", name: machineName, command: remote.via(relay.endpoint), session: remote.session },
      });
      const connectedMachine = async () =>
        (await desktopCall<{ machines: MachineStatus[] }>(page, "homecli.machines.list")).machines.find(
          ({ name }) => name === machineName,
        );
      await expect.poll(async () => (await connectedMachine())?.state).toBe("connected");
      const machine = await connectedMachine();
      if (!machine) throw new Error("隔离目标机未出现在机器列表");
      await use({
        directory,
        local,
        remote,
        machine,
        page,
        async reopen() {
          await closeDesktop();
          await stopVaultCore(vault);
          return openDesktop();
        },
      });
    }, [
      ["关闭桌面", closeDesktop],
      ["关闭 Vault 辅助进程", () => stopVaultCore(vault)],
      ["关闭隔离 relay", () => relay?.close()],
      ["停止本机隔离 Core", () => local?.stop()],
      ["停止目标机隔离 Core", () => remote?.stop()],
      ["移除夹具目录", () => rmTree(directory)],
    ]);
  },
});

test.skip(process.platform !== "linux", "双机夹具使用 Linux Unix sockets");
test.afterAll(disposeCandidate);

async function identities(core: Core) {
  const client = new HerdrClient({ endpoint: core.endpoint });
  const signal = AbortSignal.timeout(8_000);
  try {
    await client.connect(signal);
    const { terminals } = await client.call<{ terminals: Terminal[] }>("terminal.list", { all: true }, signal);
    return terminals
      .filter(({ address }) => !address.includes("/"))
      .map(({ address, name, pid, created_ms, cwd, state, exit_code }) => ({
        address,
        name,
        pid,
        created_ms,
        cwd,
        state,
        exit_code,
      }))
      .sort((a, b) => a.address.localeCompare(b.address));
  } finally {
    client.close();
  }
}

async function openWorkbench(page: Page) {
  await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
  return page.getByRole("region", { name: "机器与 Space", exact: true });
}

function saveLocal(page: Page, name: string, root: string) {
  return desktopCall<Space>(page, "homecli.workspaces.local.save", { name, root });
}

function saveRemote(page: Page, machineId: string, name: string, directory: string) {
  return desktopCall<Space>(page, "homecli.workspaces.save", { name, machineId, directory });
}

function spaceRow(page: Page, space: Space) {
  // The two same-name Spaces can include a branch in the accessible row name.
  return page.getByRole("button").and(page.locator(`[data-space-id="${space.id}"]`));
}

test("hc08 A1 A12 双机同路径建空 Space，并发越过八色后重开保留身份与色位", async ({ dual }) => {
  const { directory, local, remote, machine } = dual;
  let { page } = dual;
  const before = [await identities(local), await identities(remote)];
  const projects = Array.from({ length: 5 }, (_, index) => path.join(directory, `empty-${index}`));
  for (const project of projects) mkdirSync(project);
  const created = await Promise.all(
    projects.flatMap((project, index) => {
      const name = `同名空 Space ${index}`;
      return [saveLocal(page, name, project), saveRemote(page, machine.id, name, project)];
    }),
  );
  for (const [index, project] of projects.entries()) {
    const [localSpace, remoteSpace] = created.slice(index * 2, index * 2 + 2);
    expect(localSpace).toMatchObject({ machineId: expect.any(String), root: project });
    expect(localSpace?.machineId).not.toBe(machine.id);
    expect(remoteSpace).toMatchObject({ machineId: machine.id, root: project });
  }
  expect(new Set(created.map(({ id }) => id)).size).toBe(created.length);
  expect(new Set(created.map(({ colorSlot }) => colorSlot)).size).toBe(created.length);
  expect(Math.max(...created.map(({ colorSlot }) => colorSlot))).toBeGreaterThanOrEqual(8);

  const sidebar = await openWorkbench(page);
  const selected = created.at(-1)!;
  await spaceRow(page, selected).click();
  await expect(
    sidebar.getByRole("region", { name: machineName, exact: true }).locator(`[data-space-id="${selected.id}"]`),
  ).toHaveAttribute("aria-pressed", "true");
  const mark = (row: ReturnType<typeof spaceRow>) => row.locator("[data-color-slot]");
  const beforeMark = await mark(spaceRow(page, selected)).getAttribute("style");
  expect(beforeMark).toContain("--space-light");

  page = await dual.reopen();
  const reopened = await openWorkbench(page);
  await expect(reopened).toBeVisible();
  await expect(spaceRow(page, selected)).toHaveAttribute("aria-pressed", "true");
  for (const space of created) {
    await expect(mark(spaceRow(page, space))).toHaveAttribute("data-color-slot", String(space.colorSlot));
  }
  await expect(mark(spaceRow(page, selected))).toHaveAttribute("style", beforeMark!);
  const saved = [
    ...(await desktopCall<Space[]>(page, "homecli.workspaces.local.list")),
    ...(await desktopCall<Space[]>(page, "homecli.workspaces.list")),
  ];
  for (const { id, machineId, root, colorSlot, name } of created) {
    expect(saved.find((space) => space.id === id)).toMatchObject({ id, machineId, root, colorSlot, name });
  }
  expect([await identities(local), await identities(remote)]).toEqual(before);
});

test("hc08 A3 A6 A9 归入目录外的远端 Shell 后，文件等待明确检出且继续原进程", async ({ dual }) => {
  const { directory, local, remote, machine, page } = dual;
  const project = path.join(directory, "project");
  const external = path.join(directory, "project-neighbor");
  mkdirSync(project);
  mkdirSync(external);
  execFileSync("git", ["init", "-b", "main"], { cwd: project });
  execFileSync(
    "git",
    ["-c", "user.name=hc08", "-c", "user.email=hc08@example.test", "commit", "--allow-empty", "-m", "initial"],
    { cwd: project },
  );
  writeFileSync(path.join(project, "scope.txt"), "来自项目检出");
  writeFileSync(path.join(external, "scope.txt"), "来自实际终端目录");
  const name = "hc08-outside";
  const hiddenName = "hc08-other-vault";
  const space = await saveRemote(page, machine.id, "远端项目", project);
  await remote.json("run", "--bg", "--no-parent", "--name", name, "--cwd", external, "--", "/bin/sh", "-i");
  await remote.json(
    "run",
    "--bg",
    "--no-parent",
    "--name",
    hiddenName,
    "--label",
    "huhu.vault=hc08-separate-vault",
    "--cwd",
    external,
    "--",
    "/bin/sh",
    "-i",
  );
  const before = await identities(remote);
  const externalShell = before.find((record) => record.name === name);
  expect(externalShell).toMatchObject({
    cwd: external,
    pid: expect.any(Number),
    created_ms: expect.any(Number),
    state: "live",
  });
  expect(before.find((record) => record.name === hiddenName)).toMatchObject({ cwd: external, state: "live" });
  const address = `${machineName}/${externalShell!.address}`;

  const sidebar = await openWorkbench(page);
  await sidebar
    .getByRole("region", { name: machineName, exact: true })
    .getByRole("button", { name: "未归类 · 1", exact: true })
    .click();
  const inbox = page.getByRole("region", { name: `${machineName} / 未归类`, exact: true });
  await expect(inbox.getByRole("heading", { name: `${external} 1 个会话`, exact: true })).toBeVisible();
  await inbox.getByRole("button", { name: new RegExp(name) }).click();

  const terminal = page.getByRole("region", { name: "当前终端", exact: true });
  const workingDirectory = page.getByTestId("homecli-current-directory").locator("code");
  await expect(terminal.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
  await page.getByRole("button", { name: "归入 Space", exact: true }).click();
  const assign = page.getByRole("dialog", { name: "归入 Space", exact: true });
  await assign.getByRole("combobox", { name: "这台机器上的 Space", exact: true }).selectOption(space.id);
  await assign.getByRole("button", { name: "继续", exact: true }).click();
  await expect(assign).toBeHidden();
  await expect(terminal).toContainText(address);
  await expect(workingDirectory).toBeVisible();
  await expect(workingDirectory).toHaveAttribute("title", external);
  await expect(terminal.getByRole("button", { name: "分栏更多操作", exact: true })).toHaveCount(0);

  await openWorkspaceTool(page, "文件");
  const files = page.getByRole("tabpanel", { name: "文件", exact: true });
  await expect(files.getByRole("status")).toContainText("请选择有效工作树");
  await expect(files.getByRole("treeitem", { name: "scope.txt", exact: true })).toHaveCount(0);
  await files.getByRole("button", { name: "选择工作树", exact: true }).click();
  await files.getByRole("button", { name: "打开工作树", exact: true }).click();
  await files.getByRole("treeitem", { name: "scope.txt", exact: true }).press("Enter");
  await expect(files.getByRole("region", { name: "所选文件" })).toContainText("来自项目检出");

  await page.getByRole("button", { name: "全部会话", exact: true }).click();
  const all = page.getByRole("region", { name: "全部会话", exact: true });
  const search = all.getByRole("searchbox", { name: "搜索会话名称、目录或终端地址" });
  await search.fill(hiddenName);
  await expect(all.getByRole("heading", { name: "没有匹配的会话", exact: true })).toBeVisible();
  await search.fill(address);
  await all.getByRole("button", { name: new RegExp(name) }).click();
  await expect(terminal).toContainText(address);
  await expect(workingDirectory).toBeVisible();
  await expect(workingDirectory).toHaveAttribute("title", external);
  expect(await identities(remote)).toEqual(before);
  expect(await identities(local)).toHaveLength(0);
  expect(readFileSync(path.join(external, "scope.txt"), "utf8")).toBe("来自实际终端目录");
});

test("hc08 A4 保存远端同目录后重试原回执，自然退出只收起未保存组", async ({ dual }) => {
  const { directory, local, remote, page } = dual;
  const savedRoot = path.join(directory, "pinned-directory");
  const temporaryRoot = path.join(directory, "temporary-directory");
  mkdirSync(savedRoot);
  mkdirSync(temporaryRoot);
  const gates = ["hc08-pinned-one", "hc08-pinned-two", "hc08-temp"].map((name) => path.join(directory, name));
  for (const [index, gate] of gates.entries()) {
    await remote.json(
      "run",
      "--bg",
      "--no-parent",
      "--name",
      path.basename(gate),
      "--cwd",
      index < 2 ? savedRoot : temporaryRoot,
      "--",
      "/bin/sh",
      "-c",
      'while [ ! -f "$1" ]; do sleep 0.1; done',
      "sh",
      gate,
    );
  }
  const original = await identities(remote);
  expect(original).toHaveLength(3);
  const sidebar = await openWorkbench(page);
  const inboxButton = sidebar
    .getByRole("region", { name: machineName, exact: true })
    .getByRole("button", { name: /未归类/ });
  await expect(inboxButton).toHaveText("未归类 · 3");
  await inboxButton.click();
  const inbox = page.getByRole("region", { name: `${machineName} / 未归类`, exact: true });
  await expect(inbox.getByRole("heading", { name: `${savedRoot} 2 个会话`, exact: true })).toBeVisible();
  await inbox.getByRole("button", { name: /hc08-pinned-one/ }).click();
  const terminal = page.getByRole("region", { name: "当前终端", exact: true });
  await expect(terminal.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
  await page.getByRole("button", { name: "保存为常用 Space", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "保存为常用 Space", exact: true });
  const name = "常用远端目录";
  await dialog.getByLabel("工作空间名称").fill(name);
  const saveRequest = page.waitForRequest(
    (request) =>
      request.url().endsWith("/api/v1/call") &&
      request.method() === "POST" &&
      request.postDataJSON()?.capability === "homecli.workspaces.saveDiscovered",
  );
  await dialog.getByRole("button", { name: "保存并打开", exact: true }).click();
  const { input } = (await saveRequest).postDataJSON() as { input: unknown };
  await expect(dialog).toBeHidden();
  const read = () => desktopCall<Space[]>(page, "homecli.workspaces.list");
  const [saved] = await read();
  expect(saved).toMatchObject({ name, root: savedRoot });
  await expect(inboxButton).toHaveText("未归类 · 1");
  expect(await identities(remote)).toEqual(original);

  for (const gate of gates.slice(0, 2)) writeFileSync(gate, "exit normally\n");
  await expect(terminal).toContainText("终端已结束");
  await expect
    .poll(async () => (await identities(remote)).filter(({ cwd, state }) => cwd === savedRoot && state === "finished"))
    .toHaveLength(2);
  expect(await desktopCall<Space>(page, "homecli.workspaces.saveDiscovered", input)).toEqual(saved);
  expect(await read()).toEqual([saved]);
  await expect(spaceRow(page, saved!)).toBeVisible();

  writeFileSync(gates[2]!, "exit normally\n");
  await expect(inboxButton).toHaveCount(0);
  const exited = await identities(remote);
  expect(exited).toMatchObject(
    original.map(({ address, cwd, created_ms }) => ({ address, cwd, created_ms, state: "finished", exit_code: 0 })),
  );
  expect(await read()).toEqual([saved]);
  expect(await identities(local)).toHaveLength(0);
});

test("hc08 A16 取消远端同名 Space 操作保留本机双分栏草稿与两台 HC 进程", async ({ dual }) => {
  const { directory, local, remote, machine, page } = dual;
  const localRoot = path.join(directory, "local-work");
  const remoteRoot = path.join(directory, "remote-work");
  mkdirSync(localRoot);
  mkdirSync(remoteRoot);
  const name = "同名工作区";
  const localSpace = await saveLocal(page, name, localRoot);
  const remoteSpace = await saveRemote(page, machine.id, name, remoteRoot);
  const remoteScope = { spaceId: remoteSpace.id, spaceRevision: remoteSpace.revision };
  const remoteLayout = () => desktopCall<WorkspaceView>(page, "homecli.layout.get", remoteScope);
  const localLayout = () => desktopCall<WorkspaceView>(page, "homecli.layout.local.get", { spaceId: localSpace.id });
  await desktopCall(page, "homecli.workspaces.launch", {
    ...remoteScope,
    baseVersion: (await remoteLayout()).version,
    target: { kind: "tab" },
    provider: "shell",
    id: requestId(),
  });
  await openWorkbench(page);
  await spaceRow(page, localSpace).click();
  const workspace = page.getByRole("region", { name, exact: true });
  await expect(workspace.locator(".homecli-workspace-empty")).toContainText("新建会话");
  await workspace.getByRole("button", { name: "新建会话", exact: true }).click();
  await page.getByTestId("launch-shell").click();
  const panes = page.getByTestId("workspace-pane");
  await expect(panes.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
  await page.getByTestId("homecli-workspace-tabstrip").getByTestId("workspace-split-right").click();
  await page.getByTestId("launch-shell").click();
  await expect(panes).toHaveCount(2);
  await expect(page.getByRole("dialog", { name: "新建会话", exact: true })).toHaveCount(0);

  const drafts = ["hc08-left-draft", "hc08-right-draft"];
  const paneIds = await panes.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-pane-id")));
  for (const [index, draft] of drafts.entries()) {
    const pane = panes.nth(index);
    await expect(pane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    const input = pane.locator(".xterm-helper-textarea");
    await input.focus();
    await expect(input).toBeFocused();
    const command = `printf '${draft}\\n'`;
    await page.keyboard.type(command);
    await expect(pane.locator(".xterm-rows")).toContainText(command);
  }
  const localBefore = await identities(local);
  const remoteBefore = await identities(remote);
  expect(localBefore).toMatchObject(
    drafts.map(() => ({ cwd: localRoot, pid: expect.any(Number), created_ms: expect.any(Number) })),
  );
  expect(remoteBefore).toMatchObject([{ cwd: remoteRoot, pid: expect.any(Number), created_ms: expect.any(Number) }]);
  const layouts = [await localLayout(), await remoteLayout()];

  const row = spaceRow(page, remoteSpace);
  const menu = page.getByRole("menu", { name: `${name} 的 Space 操作`, exact: true });
  await row.click({ button: "right" });
  await expect(menu).toContainText(machineName);
  await expect(menu).toContainText(remoteRoot);
  await menu.getByRole("menuitem", { name: "编辑名称与目录…" }).click();
  const edit = page.getByRole("dialog", { name: "编辑 Space", exact: true });
  await expect(edit.getByLabel("工作目录")).toHaveValue(remoteRoot);
  await edit.getByLabel("工作空间名称").fill("取消的名称");
  await edit.getByRole("button", { name: "取消", exact: true }).click();
  await expect(row).toBeFocused();

  await row.press("Shift+F10");
  await menu.getByRole("menuitem", { name: "删除 Space 配置…" }).click();
  const close = page.getByTestId("space-delete-dialog");
  await expect(close).toContainText(remoteRoot);
  await close.getByRole("button", { name: "取消", exact: true }).click();
  await expect(row).toBeFocused();
  await expect(spaceRow(page, localSpace)).toHaveAttribute("aria-pressed", "true");
  await expect(workspace.getByRole("button", { name: "工作区工具", exact: true })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  expect(await panes.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-pane-id")))).toEqual(paneIds);
  expect([await localLayout(), await remoteLayout()]).toEqual(layouts);

  for (const [index, draft] of drafts.entries()) {
    const pane = panes.nth(index);
    await expect(pane.locator(".xterm-rows")).toContainText(draft);
    const input = pane.locator(".xterm-helper-textarea");
    await input.focus();
    await expect(input).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(pane.locator(".xterm-rows").getByText(draft, { exact: true })).toBeVisible();
  }
  expect(await identities(local)).toEqual(localBefore);
  expect(await identities(remote)).toEqual(remoteBefore);
});
