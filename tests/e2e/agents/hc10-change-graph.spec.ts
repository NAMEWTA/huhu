import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, type Locator } from "@playwright/test";
import { openApp, openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { desktopCall } from "../ssh/workbench.js";

const git = (root: string, ...args: string[]) =>
  execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
function init(root: string) {
  git(root, "init", "-q", "-b", "main", "--template=");
  git(root, "config", "user.name", "图谱夹具");
  git(root, "config", "user.email", "graph@example.invalid");
  git(root, "config", "commit.gpgsign", "false");
  // Vault preserves bytes when switching branches, including on Git for Windows.
  git(root, "config", "core.autocrlf", "false");
}
function topology(root: string, prefix: string) {
  init(root);
  writeFileSync(path.join(root, ".gitignore"), ".huhu/\n.agents/\n");
  writeFileSync(path.join(root, "old.md"), `${prefix} 共同版本\n`);
  git(root, "add", ".");
  git(root, "commit", "-qm", `${prefix} 初始提交`);
  const base = git(root, "rev-parse", "HEAD");
  git(root, "switch", "-qc", "side");
  renameSync(path.join(root, "old.md"), path.join(root, "renamed.md"));
  writeFileSync(path.join(root, "cover.png"), Buffer.from([0, 255, 1]));
  git(root, "add", "-A");
  git(root, "commit", "-qm", `${prefix} 侧边变更`);
  const side = git(root, "rev-parse", "HEAD");
  git(root, "tag", "-am", "可见标签", "review-v1");
  git(root, "update-ref", "refs/remotes/origin/side", side);
  git(root, "switch", "-q", "main");
  writeFileSync(path.join(root, "main.md"), `${prefix} 主分支\n`);
  git(root, "add", ".");
  git(root, "commit", "-qm", `${prefix} 主分支变更`);
  git(root, "merge", "-q", "--no-ff", "-m", `${prefix} 合并分叉`, "side");
  return { base, side, head: git(root, "rev-parse", "HEAD") };
}
const fingerprint = (root: string) => [
  git(root, "show-ref"),
  git(root, "status", "--porcelain=v1", "-uall"),
  git(root, "rev-parse", "HEAD"),
];
const row = (surface: Locator, id: string) => surface.locator(`tr[data-commit="${id}"]`);
const node = (surface: Locator, pathname: string) => surface.locator(`[role="treeitem"][data-item-path="${pathname}"]`);

test("hc10 工作区图谱沿父提交审阅真实改名和二进制，返回后提交原选路径", async () => {
  let source!: ReturnType<typeof topology>;
  const pendingBytes = Buffer.from("未提交内容\n");
  const { page, vault, close } = await openOwnedApp(
    {},
    withPluginChoices({ homecli: true }, (root) => {
      source = topology(root, "工作区");
      writeFileSync(path.join(root, "pending.md"), pendingBytes);
    }),
  );
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByRole("button", { name: "Ctrl+Shift+P 命令", exact: true }).click();
    await page
      .getByRole("dialog", { name: "工作台命令" })
      .getByRole("button", { name: "工作区变更", exact: true })
      .click();
    const changes = page.getByRole("complementary", { name: "工作区变更" });
    const pending = node(changes.getByRole("tree", { name: "未提交变更" }), "pending.md");
    await pending.click();
    await page.setViewportSize({ width: 1440, height: 900 });
    const inspector = page.getByRole("separator", { name: "调整工作区工具宽度" });
    await expect(inspector).toHaveAttribute("aria-valuenow", "310");
    await expect(inspector).toHaveAttribute("aria-valuemax", "560");
    await inspector.press("ArrowLeft");
    await expect(inspector).toHaveAttribute("aria-valuenow", "326");
    const before = fingerprint(vault);
    const graphIndexBefore = readFileSync(path.join(vault, ".git", "index"));
    const graphFiles = () =>
      ["main.md", "renamed.md", "cover.png", "pending.md"].map((name) => readFileSync(path.join(vault, name)));
    const graphFilesBefore = graphFiles();
    const firstParent = git(vault, "rev-parse", source.head + "^1");
    await changes.getByRole("button", { name: "打开图谱" }).click();
    const graph = page.getByRole("region", { name: "Git 提交图谱" });
    await expect(changes).toBeHidden();
    await expect(graph.getByRole("columnheader")).toHaveText(["分支 / 标签", "图谱", "提交说明", "作者", "日期"]);
    await expect(row(graph, source.head).locator("[data-graph-node]")).toHaveAttribute("data-graph-node", "head");
    await expect(row(graph, source.side)).toContainText("review-v1");
    const details = graph.getByRole("complementary", { name: "所选提交详情" });
    const pane = graph.locator(".hu-graph-layout");
    await expect(pane).toHaveAttribute("data-layout", "stack");
    await expect(details).toBeHidden();
    await row(graph, source.head).getByRole("button").click();
    await expect(details.getByRole("heading", { name: "工作区 合并分叉" })).toBeVisible();
    await expect(inspector).toHaveAttribute("aria-valuenow", "326");
    await inspector.press("End");
    await expect(inspector).toHaveAttribute("aria-valuenow", "560");
    await expect(pane).toHaveAttribute("data-layout", "split");
    await expect(row(graph, source.head).getByRole("button")).toHaveAttribute("aria-pressed", "true");
    await node(details, "cover.png").click();
    await expect(details.getByRole("status").filter({ hasText: "二进制文件" })).toBeVisible();
    const compareParent = details.getByLabel("比较父提交", { exact: true });
    await expect(compareParent).toHaveValue(firstParent);
    await compareParent.selectOption(source.side);
    await expect(row(graph, source.head).getByRole("button")).toHaveAttribute("aria-pressed", "true");
    await expect(details.getByRole("heading", { name: "工作区 合并分叉" })).toBeVisible();
    await expect(details.getByRole("tree", { name: "变更文件" }).getByRole("treeitem")).toHaveCount(1);
    await expect(node(details, "cover.png")).not.toBeVisible();
    await expect(node(details, "main.md")).toBeVisible();
    await expect(details.locator(".hu-graph-stats")).toHaveText("+1 −0");
    await node(details, "main.md").press("Enter");
    const comparison = details.getByRole("region", { name: "差异 main.md", exact: true });
    await expect(comparison).toContainText("父提交 " + source.side.slice(0, 12));
    await expect(comparison).toContainText("工作区 主分支");
    await compareParent.selectOption(firstParent);
    await node(details, "cover.png").press("Enter");
    await expect(details.getByRole("status").filter({ hasText: "二进制文件" })).toBeVisible();
    await details.getByRole("button", { name: `跳转到父提交 ${source.side}` }).click();
    await expect(details.getByRole("heading", { name: "工作区 侧边变更" })).toBeVisible();
    const renamed = node(details, "renamed.md");
    await expect(renamed).toHaveAttribute("title", "old.md → renamed.md");
    await renamed.click();
    await details.getByRole("tab", { name: "并排", exact: true }).click();
    await expect(details.getByRole("region", { name: "差异 renamed.md" })).toContainText("工作区 共同版本");
    await details.getByRole("button", { name: "返回图谱" }).click();
    await expect(inspector).toHaveAttribute("aria-valuenow", "560");
    await expect(row(graph, source.side).getByRole("button")).toHaveAttribute("aria-pressed", "true");
    await expect(row(graph, source.side).getByRole("button")).toBeFocused();
    await graph.getByLabel("范围").selectOption("refs/remotes/origin/side");
    await expect(row(graph, source.head)).toHaveCount(0);
    await expect(row(graph, source.side)).toBeVisible();
    const width = graph.getByRole("separator", { name: "调整图谱列宽" });
    await width.press("Home");
    await expect(width).toHaveAttribute("aria-valuenow", "132");
    await width.press("ArrowRight");
    await expect(width).toHaveAttribute("aria-valuenow", "143");
    await page.setViewportSize({ width: 828, height: 650 });
    await expect(pane).toHaveAttribute("data-layout", "stack");
    await graph.getByRole("button", { name: "返回工作区变更" }).click();
    await expect(pending).toHaveAttribute("aria-selected", "true");
    expect(readFileSync(path.join(vault, ".git", "index"))).toEqual(graphIndexBefore);
    expect(graphFiles()).toEqual(graphFilesBefore);
    expect(fingerprint(vault)).toEqual(before);
    expect(readFileSync(path.join(vault, "pending.md"))).toEqual(pendingBytes);

    await changes.getByRole("button", { name: "提交…", exact: true }).click();
    const confirm = page.getByRole("dialog", { name: "确认提交文件" });
    await confirm.getByLabel("提交说明").fill("确认后提交");
    await expect(confirm.getByRole("checkbox", { name: /pending\.md/ })).toBeChecked();
    await confirm.getByRole("button", { name: "提交所选 1 个文件" }).click();
    await expect(changes.getByRole("status").filter({ hasText: "已提交" })).toBeVisible();
    expect(git(vault, "show", "--format=", "--name-only", "HEAD")).toBe("pending.md");
    expect(execFileSync("git", ["-C", vault, "cat-file", "blob", "HEAD:pending.md"])).toEqual(pendingBytes);
  } finally {
    await close();
  }
});

test("hc10 Vault 同步保持待推拉方向，图谱读取独立仓库，显式同步才改变引用", async () => {
  const scratch = mkdtempSync(path.join(tmpdir(), "huhu-graph-remote-"));
  const remote = path.join(scratch, "vault.git");
  execFileSync("git", ["init", "--bare", "-q", "--initial-branch=main", remote]);
  let source!: ReturnType<typeof topology>;
  let incoming = "";
  try {
    const { page, vault, close } = await openApp(
      {},
      withPluginChoices({ versioning: true }, (root) => {
        source = topology(root, "Vault");
        git(root, "switch", "-qc", "fixture-incoming", source.side);
        writeFileSync(path.join(root, "incoming.md"), "远端真实版本\n");
        git(root, "add", ".");
        git(root, "commit", "-qm", "Vault 远端新提交");
        incoming = git(root, "rev-parse", "HEAD");
        git(root, "push", "-q", remote, "HEAD:main");
        git(root, "switch", "-q", "main");
        git(root, "branch", "-D", "fixture-incoming");
        writeFileSync(path.join(root, "outgoing.md"), "本地待提交文件\n");
      }),
    );
    try {
      await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
      await desktopCall(page, "sync.update", { remote, branch: "main" });
      await page.getByRole("button", { name: "版本历史" }).first().click();
      await page.getByTestId("versioning-nav-sync").click();
      await page.getByTestId("sync-preview").click();
      const preview = page.getByTestId("sync-preview-result");
      await expect(preview).toContainText(/本地领先\s*2/);
      await expect(preview).toContainText(/远端领先\s*1/);
      await expect(preview.getByRole("tab", { name: "待推送 · 1", exact: true })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(preview.getByRole("treeitem", { name: "outgoing.md", exact: true })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(preview.getByRole("region", { name: "差异 outgoing.md" })).toContainText("本地待提交文件");
      const pull = preview.getByRole("tab", { name: "待拉取 · 1", exact: true });
      await pull.click();
      const incomingFile = preview.getByRole("treeitem", { name: "incoming.md", exact: true });
      await incomingFile.click();
      const incomingDiff = preview.getByRole("region", { name: "差异 incoming.md" });
      await expect(incomingDiff).toContainText("远端真实版本");
      await incomingDiff.getByRole("tab", { name: "并排", exact: true }).click();
      const before = fingerprint(vault);
      const remoteBefore = git(remote, "show-ref");
      await page.getByRole("button", { name: "打开图谱" }).click();
      const graph = page.getByRole("region", { name: "Git 提交图谱" });
      await expect(preview).toBeHidden();
      await expect(row(graph, incoming)).toBeVisible();
      await graph.getByLabel("范围").selectOption("@head");
      await expect(row(graph, source.head)).toBeVisible();
      await expect(row(graph, incoming)).toHaveCount(0);
      await graph.getByLabel("范围").selectOption("refs/remotes/origin/main");
      await row(graph, incoming).getByRole("button", { name: "Vault 远端新提交" }).click();
      await expect(graph.getByRole("complementary", { name: "所选提交详情" })).toContainText("远端真实版本");
      await graph.getByRole("button", { name: "返回同步对比" }).click();
      await expect(pull).toHaveAttribute("aria-selected", "true");
      await expect(incomingFile).toHaveAttribute("aria-selected", "true");
      await expect(incomingDiff.getByRole("tab", { name: "并排", exact: true })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(fingerprint(vault)).toEqual(before);
      expect(git(remote, "show-ref")).toBe(remoteBefore);

      await page.getByTestId("sync-run").click();
      await page.getByTestId("sync-confirm").click({ timeout: 30000 });
      await expect(page.getByTestId("sync-message")).toContainText("同步完成", { timeout: 30_000 });
      expect(git(remote, "show", "refs/heads/main:outgoing.md")).toBe("本地待提交文件");
    } finally {
      await close();
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("hc10 Vault 文本冲突显示共同祖先与两侧，预览不自动确认", async () => {
  const scratch = mkdtempSync(path.join(tmpdir(), "huhu-graph-conflict-"));
  const remote = path.join(scratch, "vault.git");
  execFileSync("git", ["init", "--bare", "-q", "--initial-branch=main", remote]);
  const file = "agenda.md";
  const content = (line: string) => `# 议程\n\n${line}\n\n结束\n`;
  try {
    const { page, vault, close } = await openApp(
      {},
      withPluginChoices({ versioning: true }, (root) => {
        init(root);
        writeFileSync(path.join(root, ".gitignore"), ".huhu/\n");
        writeFileSync(path.join(root, file), content("共同议程"));
        git(root, "add", ".");
        git(root, "commit", "-qm", "共同基线");
        git(root, "switch", "-qc", "fixture-remote");
        writeFileSync(path.join(root, file), content("远端议程"));
        git(root, "commit", "-qam", "远端修改");
        git(root, "push", "-q", remote, "HEAD:main");
        git(root, "switch", "-q", "main");
        writeFileSync(path.join(root, file), content("本地议程"));
      }),
    );
    try {
      await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
      await desktopCall(page, "sync.update", { remote, branch: "main" });
      await page.getByRole("button", { name: "版本历史" }).first().click();
      await page.getByTestId("versioning-nav-sync").click();
      await page.getByTestId("sync-run").click();
      await page.getByTestId("sync-confirm").click({ timeout: 30000 });
      await expect(page.getByTestId("sync-conflict-banner")).toBeVisible({ timeout: 30_000 });
      const before = fingerprint(vault);
      const remoteBefore = git(remote, "show-ref");
      await page.getByTestId("sync-resolve").click();
      const conflict = page.getByTestId("conflict-view");
      await conflict.getByText("共同祖先", { exact: true }).click();
      await expect(conflict.getByTestId("block-base")).toContainText("共同议程");
      await expect(conflict.getByTestId("block-ours")).toContainText("本地议程");
      await expect(conflict.getByTestId("block-theirs")).toContainText("远端议程");
      await expect(conflict.getByTestId("conflict-apply")).toBeDisabled();
      expect(fingerprint(vault)).toEqual(before);
      expect(git(remote, "show-ref")).toBe(remoteBefore);
    } finally {
      await close();
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
