import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { openApp } from "../helpers/launch.js";

test("#19 09 狭窄终端拖入文件和粘贴图片，确认送达后插入路径且不回车", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪");
    await page.getByRole("button", { name: "homecli", exact: true }).first().click();
    await page.getByTestId("homecli-workspace-tabstrip").getByRole("button", { name: "新终端", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    const pane = page.getByTestId("workspace-pane");
    const view = pane.getByTestId("terminal-view");
    await expect(view).toHaveAttribute("data-state", "open");
    await page.setViewportSize({ width: 800, height: 600 });
    await page.evaluate(() => {
      document.documentElement.style.zoom = "1.25";
    });
    const terminal = view.getByRole("application");
    await terminal.click();
    const screen = terminal.locator(".xterm-screen");
    for (const [kind, name, type] of [
      ["drop", "demo.txt", "text/plain"],
      ["paste", "image.png", "image/png"],
    ] as const) {
      const marker = `REACHED-${kind}`;
      await terminal.locator(".xterm-helper-textarea").pressSequentially(`printf '${marker}:%s\\n' `);
      await terminal.evaluate(
        (node, { kind, name, type }) => {
          const payload = new DataTransfer();
          payload.items.add(new File([new Uint8Array([32, 64, 255])], name, { type }));
          if (kind === "drop") node.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: payload }));
          else node.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: payload }));
        },
        { kind, name, type },
      );
      await expect(pane.getByRole("status")).toContainText("已插入 1 个目标路径");
      await expect(screen).not.toContainText(new RegExp(`${marker}:/`));
      await terminal.locator(".xterm-helper-textarea").press("Enter");
      await expect(screen).toContainText(new RegExp(`${marker}:/`));
    }
  } finally {
    await close();
  }
});

test("#19 09 同一文件再次保存后，旧的提交确认会被拒绝", async () => {
  const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const { page, vault, close } = await openApp({}, (root) => {
    git(root, "init", "-b", "main");
    git(root, "config", "user.name", "Fixture");
    git(root, "config", "user.email", "workbench@example.invalid");
    git(root, "config", "core.hooksPath", process.platform === "win32" ? "NUL" : "/dev/null");
    git(root, "config", "commit.gpgsign", "false");
    const file = path.join(root, "reviewed.txt");
    writeFileSync(file, "base contents\n");
    git(root, "add", "--", "reviewed.txt");
    git(root, "commit", "-m", "initial");
    writeFileSync(file, "reviewed edit\n");
  });
  try {
    const initial = git(vault, "rev-parse", "HEAD");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪");
    await page.getByRole("button", { name: "homecli", exact: true }).first().click();
    await page.getByRole("button", { name: "Ctrl+Shift+P 命令", exact: true }).click();
    await page.getByRole("dialog", { name: "工作台命令" }).getByRole("button", { name: "工作区变更", exact: true }).click();
    const changes = page.getByRole("complementary", { name: "工作区变更" });
    await changes.getByRole("treeitem", { name: /reviewed\.txt/ }).click();
    await expect(changes.getByRole("region", { name: "差异 reviewed.txt" })).toContainText("+reviewed edit");
    await changes.getByLabel("提交说明").fill("reviewed");
    await changes.getByRole("button", { name: "提交…", exact: true }).click();
    const confirmation = page.getByRole("dialog", { name: "确认提交文件" });
    await expect(confirmation.getByRole("checkbox", { name: /reviewed\.txt/ })).toBeChecked();
    writeFileSync(path.join(vault, "reviewed.txt"), "changed again\n");
    await confirmation.getByRole("button", { name: /提交所选/ }).click();
    await expect(confirmation).toContainText("文件已被修改");
    expect(git(vault, "rev-parse", "HEAD")).toBe(initial);
    expect(git(vault, "status", "--porcelain", "--", "reviewed.txt")).toBe("M reviewed.txt");
  } finally {
    await close();
  }
});
