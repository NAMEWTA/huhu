import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import type { startHcTargetWorkspaces } from "../../../plugins/homecli/test/fixtures/hc-target-workspaces.js";
import { call } from "../knowledge/session-slow-bridge.js";

type Targets = Awaited<ReturnType<typeof startHcTargetWorkspaces>>;

// A borrowed fixture Core routes the same POSIX path to two independent repositories.
// Machine and Space registration use the desktop engine, never a developer's HC session.
export async function inspectMachineGraphs(page: Page, core: Targets, vaultHead: string) {
  const directory = "/srv/app";
  async function register(name: string) {
    const machineId = "host-" + name;
    await call(page, "homecli.machines.add", {
      id: "hc-terminal-" + randomUUID(),
      target: { kind: "via", name, command: "/fixture" },
      interactive: false,
    });
    const space = await call<{ id: string; machineId: string; root: string }>(page, "homecli.workspaces.save", {
      machineId,
      directory,
      name: "同名项目",
    });
    expect(space).toMatchObject({ machineId, root: directory });
    const git = (...args: string[]) => core.runGit(machineId, args).trimEnd();
    core.write(machineId, "app/staged.txt", name + " 暂存\n");
    git("add", "--", "staged.txt");
    core.write(machineId, "app/staged.txt", name + " 工作副本\n");
    const snapshot = () => ({
      refs: git("show-ref", "--head"),
      index: git("ls-files", "--stage"),
      working: git("--no-optional-locks", "diff", "--no-ext-diff", "--binary"),
      untracked: git("ls-files", "--others"),
    });
    const head = git("rev-parse", "HEAD");
    const text = git("show", head + ":readme.txt");
    expect(text).toBe(machineId + " content");
    return { name, machineId, id: space.id, head, text, snapshot, before: snapshot() };
  }

  const box = await register("box");
  const lab = await register("lab");
  expect(box.id).not.toBe(lab.id);
  expect(new Set([vaultHead, box.head, lab.head]).size).toBe(3);
  const rail = page.getByRole("navigation", { name: "功能图标栏" });
  await rail.getByRole("button", { name: "HomeCLI", exact: true }).click();
  const module = page.getByTestId("homecli-module");
  const graph = module.getByTestId("commit-graph");
  const tools = module.getByRole("button", { name: "工作区工具", exact: true });
  const changes = module.getByRole("complementary", { name: "工作区变更" });
  const opener = changes.getByRole("button", { name: "打开图谱" });
  for (const target of [box, lab]) {
    // Switch directly from the open box graph. Its file and selection must disappear.
    const row = module.locator(`[data-testid="homecli-space-item"][data-space-id="${target.id}"]`);
    await row.click();
    await expect(row).toHaveAttribute("aria-pressed", "true");
    const heading = module.locator(".homecli-space-heading");
    await expect(heading).toHaveAttribute("data-machine", target.name);
    await expect(heading.locator("code")).toHaveText(directory);
    await expect(graph).toHaveCount(0);
    if ((await tools.getAttribute("aria-expanded")) !== "true") await tools.click();
    const tab = module.getByRole("tab", { name: "变更", exact: true });
    if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
    await expect(changes.getByRole("treeitem", { name: /staged\.txt/ })).toBeVisible();
    const start = core.calls.length;
    await opener.click();
    await expect(graph.getByText(target.name, { exact: true })).toBeVisible();
    await expect(graph.getByText(directory, { exact: true })).toBeVisible();
    await expect(graph.locator("tr[data-commit]")).toHaveCount(1);
    await graph.locator(`tr[data-commit="${target.head}"]`).getByRole("button").press("Enter");
    const details = graph.getByRole("complementary", { name: "所选提交详情" });
    await details.locator('[role="treeitem"][data-item-path="readme.txt"]').click();
    const preview = details.getByRole("region", { name: "文件预览" });
    await preview.getByRole("tab", { name: "文件内容", exact: true }).click();
    await expect(preview.locator("pre")).toHaveText(target.text);
    const reads = core.calls
      .slice(start)
      .filter(
        ({ method, params }) =>
          method === "machine.exec" && Array.isArray(params.argv) && params.argv.includes("--no-replace-objects"),
      );
    expect(reads.length).toBeGreaterThan(0);
    for (const { params } of reads) {
      expect(params).toMatchObject({
        on: target.machineId,
        cwd: directory,
        env: { GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" },
      });
    }
    await expect(graph.getByTestId("commit-graph-worktree-row")).toHaveCount(0);
    await expect(module.getByRole("button", { name: /^(?:暂存|取消暂存|提交…?$|推送)/ })).toHaveCount(0);
  }
  await graph.getByRole("button", { name: "返回工作区变更" }).click();
  await expect(opener).toBeFocused();
  await rail.getByRole("button", { name: "版本历史", exact: true }).click();
  for (const target of [box, lab]) expect(target.snapshot()).toEqual(target.before);
  expect(core.calls.some(({ method }) => method === "terminal.run" || method === "file.write")).toBe(false);
}
