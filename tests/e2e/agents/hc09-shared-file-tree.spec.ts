import { expect, test, type Locator } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { treeItem, treeRename } from "../helpers/tree.js";
import { desktopCall, sshSessionPanel, sshSetting } from "../ssh/workbench.js";

const fixtures = [
  ["readme.md", "markdown"],
  ["config.json", "json"],
  ["main.ts", "code"],
  ["cover.png", "image"],
  ["source.unknown", "file"],
  [".gitignore", "file"],
] as const;

function prepare(root: string) {
  mkdirSync(path.join(root, "source", "nested"), { recursive: true });
  mkdirSync(path.join(root, "empty"));
  for (const [name] of fixtures) writeFileSync(path.join(root, "source", "nested", name), `文件内容 ${name}\n`);
  writeFileSync(path.join(root, "a-sibling.md"), "# 兄弟项\n");
}

const item = (tree: Locator, relative: string) => tree.locator(`[role="treeitem"][data-item-path="${relative}"]`);
const spriteGlyph = (row: Locator, glyph: string) =>
  row.locator(`[data-item-section="icon"] use[href="#huhu-tree-${glyph}"]`);

test("A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换", async () => {
  const { page, close } = await openApp(
    {},
    withPluginChoices({ homecli: true }, (root) => {
      const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
      git("init", "-b", "main");
      git("config", "user.name", "Fixture");
      git("config", "user.email", "tree@example.invalid");
      git("-c", "commit.gpgsign=false", "commit", "--allow-empty", "-m", "initial");
      prepare(root);
    }),
  );
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const trigger = page.getByRole("button", { name: "工作区工具", exact: true });
    const files = page.getByRole("complementary", { name: "工作区文件" });
    await trigger.click();
    const tree = files.getByRole("tree", { name: "目录内容" });
    const source = item(tree, "source/");
    const nested = item(tree, "source/nested/");
    await expect(item(tree, "a-sibling.md")).toBeVisible();
    const kinds = await tree
      .getByRole("treeitem")
      .evaluateAll((elements) => elements.map((el) => el.getAttribute("data-item-type")));
    expect(kinds).toContain("folder");
    expect(kinds).toContain("file");
    expect(kinds.lastIndexOf("folder")).toBeLessThan(kinds.indexOf("file"));
    await expect(spriteGlyph(source, "folder")).toHaveCount(1);
    await source.press("ArrowRight");
    await expect(source).toHaveAttribute("aria-expanded", "true");
    await expect(spriteGlyph(source, "folder-open")).toHaveCount(1);
    await nested.press("Enter");
    await expect(nested).toHaveAttribute("aria-expanded", "true");
    for (const [name, glyph] of fixtures)
      await expect(spriteGlyph(item(tree, `source/nested/${name}`), glyph)).toHaveCount(1);
    const markdown = item(tree, "source/nested/readme.md");
    await markdown.press("Enter");
    await expect(markdown).toHaveAttribute("aria-selected", "true");
    await expect(files.getByRole("region", { name: "所选文件" })).toContainText("文件内容 readme.md");
    await expect(markdown).toHaveCSS("outline-width", "2px");
    await expect(markdown).toHaveCSS("border-inline-start-width", "2px");
    await expect(markdown).toHaveCSS("border-inline-start-style", "solid");
    await expect(markdown).not.toHaveCSS("border-inline-start-color", "rgba(0, 0, 0, 0)");
    await page.keyboard.press("Escape");
    await expect(files.getByRole("region", { name: "所选文件" })).toHaveCount(0);
    await expect(markdown).toBeFocused();
    await expect(markdown).toHaveAttribute("aria-selected", "true");
    await files.getByRole("button", { name: /Git worktree|新建 Git 工作树/ }).click();
    await files.getByRole("button", { name: "返回文件", exact: true }).click();
    await expect(markdown).toHaveAttribute("aria-selected", "true");
    const empty = item(tree, "empty/");
    await empty.click();
    await expect(files.getByRole("status").filter({ hasText: "empty · 空目录" })).toBeVisible();
    await expect(empty).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(files).toBeHidden();
    await trigger.click();
    await expect(nested).toHaveAttribute("aria-expanded", "true");
    await expect(markdown).toHaveAttribute("aria-selected", "true");

    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Ctrl+Shift+P 命令", exact: true }).click();
    const commands = page.getByRole("dialog", { name: "工作台命令" });
    await commands.getByRole("button", { name: "工作区变更", exact: true }).click();
    await expect(commands).toHaveCount(0);
    const changes = page.getByRole("complementary", { name: "工作区变更" });
    const changeTree = changes.getByRole("tree", { name: "未提交变更" });
    const changed = item(changeTree, "source/nested/main.ts");
    await changed.press("Enter");
    await expect(changed).toHaveAttribute("aria-selected", "true");
    await expect(spriteGlyph(changed, "code")).toHaveCount(1);
    await changes.getByRole("button", { name: "切换为路径列表", exact: true }).click();
    await expect(changes.getByRole("button", { name: /source\/nested\/main\.ts/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await changes.getByRole("button", { name: "切换为目录树", exact: true }).click();
    await page.emulateMedia({ forcedColors: "active" });
    await expect(changed).toHaveAttribute("aria-selected", "true");
    await expect(changed).toHaveCSS("border-inline-start-width", "3px");
  } finally {
    await close();
  }
});

test("A10 笔记沿用文件字形，改名后保留打开文件和目录位置", async () => {
  const { page, vault, close } = await openApp({}, prepare);
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const explorer = page.getByTestId("notes-resource-tree");
    await item(explorer, "source/").press("ArrowRight");
    await item(explorer, "source/nested/").press("ArrowRight");
    for (const [name, glyph] of fixtures.filter(([name]) => !name.startsWith(".")))
      await expect(spriteGlyph(treeItem(page, name), glyph)).toHaveCount(1);
    const markdown = item(explorer, "source/nested/readme.md");
    await markdown.press("Enter");
    await expect(markdown).toHaveAttribute("data-item-selected", "true");
    await treeRename(page, markdown, "renamed");
    const renamed = item(explorer, "source/nested/renamed.md");
    await expect(async () => {
      expect(readFileSync(path.join(vault, "source", "nested", "renamed.md"), "utf8")).toBe("文件内容 readme.md\n");
      expect(existsSync(path.join(vault, "source", "nested", "readme.md"))).toBe(false);
    }).toPass({ timeout: 10_000 });
    await expect(renamed).toHaveAttribute("data-item-selected", "true");
    await expect(spriteGlyph(renamed, "markdown")).toHaveCount(1);
    await expect(item(explorer, "source/nested/")).toHaveAttribute("aria-expanded", "true");
    const openNote = page.getByTestId("document-tabs").getByRole("tab", { name: "renamed", exact: true });
    await expect(openNote).toHaveAttribute("aria-selected", "true");
    await expect(openNote).toHaveAttribute("title", "source/nested/renamed.md");
  } finally {
    await close();
  }
});

test("A10 SFTP 逐目录读取，保留权限提示、空目录和原文件表图标", async () => {
  const password = randomUUID();
  const server = await startFakeSsh({
    password,
    waitReadDirectory: (directory) =>
      directory === "/home/test/blocked" ? Promise.reject(new Error("fixture denied")) : undefined,
  });
  for (const relative of ["nested", "empty", "blocked", ".hidden"]) server.fs.dirs.add(`/home/test/${relative}`);
  for (const [name] of fixtures) server.fs.files.set(`/home/test/nested/${name}`, Buffer.from(name));
  const { page, close } = await openApp({}, withPluginChoices({ ssh: true }));
  const preferenceKey = "huhu.ssh.device-preferences.v1";
  let previousPreferences: string | null | undefined;
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    previousPreferences = await page.evaluate((key) => localStorage.getItem(key), preferenceKey);
    await desktopCall(page, "ssh.hosts.configure", {
      name: "文件树回环",
      host: "127.0.0.1",
      port: server.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: password }],
    });
    const ssh = page.getByRole("button", { name: "远程连接", exact: true }).first();
    await ssh.click();
    await sshSetting(page, "设备与连接");
    const settings = page.getByTestId("ssh-settings");
    await settings.getByRole("button", { name: "文件与传输", exact: true }).click();
    const device = settings.getByRole("form", { name: "本机文件视图", exact: true });
    await device.getByLabel("显示远端目录树").check();
    await device.getByLabel("显示以点开头的文件").uncheck();
    await device.getByRole("button", { name: "保存本机文件设置" }).click();
    await expect(device.getByRole("status")).toHaveText("已保存到本机。");
    await expect(settings.getByRole("spinbutton", { name: "并发传输数", exact: true })).toBeVisible();
    await expect(settings.getByText("正在读取库内设置…", { exact: true })).toHaveCount(0);
    const module = page.getByTestId("ssh-module");
    await module.getByRole("button", { name: "返回主机", exact: true }).click();
    await module.getByRole("button", { name: "连接", exact: true }).click();
    await page.getByTestId("hostkey-dialog").getByRole("button", { name: "信任并连接", exact: true }).click();
    await sshSessionPanel(page, "文件");
    const nav = page.getByRole("navigation", { name: "远端目录树" });
    const tree = nav.getByRole("tree", { name: "远端目录" });
    for (const directory of ["根目录/", "根目录/home/", "根目录/home/test/"])
      await item(tree, directory).press("ArrowRight");
    const empty = item(tree, "根目录/home/test/empty/");
    await expect(empty).toBeVisible();
    await expect(item(tree, "根目录/home/test/.hidden/")).toHaveCount(0);
    await empty.press("Enter");
    await expect(nav.getByRole("status").filter({ hasText: "empty · 空目录" })).toBeVisible();
    await item(tree, "根目录/home/test/blocked/").press("Enter");
    await expect(nav.getByRole("alert").filter({ hasText: "blocked" })).toBeVisible();
    const nested = item(tree, "根目录/home/test/nested/");
    await nested.press("Enter");
    await nav.getByRole("button", { name: "打开 nested", exact: true }).click();
    await expect(nested).toHaveAttribute("aria-selected", "true");
    const table = page.getByRole("table", { name: "远端目录项目" });
    for (const [name, glyph] of fixtures.filter(([name]) => !name.startsWith("."))) {
      await expect(table.getByRole("button", { name, exact: true }).locator(`[data-file-icon="${glyph}"]`)).toHaveCount(
        1,
      );
    }
    await expect(table.getByRole("button", { name: ".gitignore", exact: true })).toHaveCount(0);
  } finally {
    if (previousPreferences !== undefined)
      await page
        .evaluate(
          ({ key, saved }) => {
            if (saved === null) localStorage.removeItem(key);
            else localStorage.setItem(key, saved);
          },
          { key: preferenceKey, saved: previousPreferences },
        )
        .catch(() => undefined);
    await close();
    await server.close();
  }
});
