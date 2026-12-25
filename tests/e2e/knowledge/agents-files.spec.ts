import { expect, test } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp } from "../helpers/launch.js";
import { treeSettled } from "../helpers/tree.js";

/** B06 read-only slice. Actual Electron, synthetic Vault and normal tree
 * activation. No content is loaded through the ordinary page editor. */
test("受控访问技能目录：自建文本真实回读、随包来源只读及显式刷新", async () => {
  const { page, vault, close } = await openApp();
  try {
    const relative = ".agents/fixture-user/SKILL.md";
    const local = path.join(vault, relative);
    mkdirSync(path.dirname(local), { recursive: true });
    writeFileSync(local, "合成技能文本第一版\n");
    const bundled = path.join(vault, ".agents/skills/huhu-guide/SKILL.md");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    const installed = readFileSync(bundled);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    const tree = page.getByTestId("notes-resource-tree");
    const row = (name: string) => tree.locator(`[data-item-path="${name}"]`);
    await row(".agents/").click();
    await row(".agents/fixture-user/").click();
    await row(relative).click();
    const viewer = page.getByTestId("agents-text-view");
    await expect(viewer.locator("pre")).toHaveText("合成技能文本第一版");
    await expect(viewer.getByRole("status")).toContainText("只读");
    await expect(page.locator(".ProseMirror,.cm-content")).toHaveCount(0);
    writeFileSync(local, "合成技能文本第二版\n");
    await viewer.getByRole("button", { name: "刷新内容" }).click();
    await expect(viewer.locator("pre")).toHaveText("合成技能文本第二版");
    await row(".agents/skills/").click();
    await row(".agents/skills/huhu-guide/").click();
    await row(".agents/skills/huhu-guide/SKILL.md").click();
    await expect(viewer.getByRole("status")).toHaveText("随包维护 · 只读");
    await expect(viewer.locator("pre")).not.toBeEmpty();
    expect(readFileSync(bundled).equals(installed)).toBe(true);
    expect(readFileSync(local, "utf8")).toBe("合成技能文本第二版\n");
  } finally {
    await close();
  }
});
