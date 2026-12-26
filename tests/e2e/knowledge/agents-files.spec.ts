import { expect, test } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp as openApp } from "../helpers/launch.js";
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
    await expect(viewer.getByRole("status")).toHaveText(["随包维护 · 只读"]);
    await expect(viewer.locator("pre")).toHaveText(installed.toString("utf8"));
    expect(readFileSync(bundled).equals(installed)).toBe(true);
    expect(readFileSync(local, "utf8")).toBe("合成技能文本第二版\n");
  } finally {
    await close();
  }
});

test("受控访问技能目录和编辑自建文本：显式建立来源、真实保存、外部修改后重开", async () => {
  const { page, vault, close } = await openApp();
  const folder = ".agents/fixture-personal";
  const relative = folder + "/MY-SKILL.md";
  const absolute = path.join(vault, relative);
  try {
    mkdirSync(path.join(vault, folder), { recursive: true });
    writeFileSync(path.join(vault, folder, "existing.txt"), "原来已有的合成文本");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    const tree = page.getByTestId("notes-resource-tree");
    const row = (name: string) => tree.locator(`[data-item-path="${name}"]`);
    await row(".agents/").click();
    await row(folder + "/").click();
    await tree.getByTestId("agents-create-text").click();
    const dialog = page.getByRole("dialog", { name: "新建个人技能文本" });
    await dialog.getByRole("textbox", { name: "文件名" }).fill("MY-SKILL.md");
    await dialog.getByRole("button", { name: "创建", exact: true }).click();
    const viewer = page.getByTestId("agents-text-view");
    await expect(viewer.getByText("本机创建 · 可编辑", { exact: true })).toBeVisible();
    const editor = viewer.locator(".cm-content[contenteditable=true]");
    await expect(editor).toBeVisible();
    await editor.click();
    await page.keyboard.insertText("真实自建技能正文");
    await expect(editor).toHaveText("真实自建技能正文");
    await editor.press("ControlOrMeta+s");
    await expect.poll(() => readFileSync(absolute, "utf8")).toBe("真实自建技能正文");
    await expect(viewer.getByTestId("save-state")).toHaveText("已保存");
    await expect(row(relative)).toBeVisible();
    await row(folder + "/existing.txt").click();
    await expect(viewer.locator("pre")).toHaveText("原来已有的合成文本");
    await expect(viewer.locator(".cm-content")).toHaveCount(0);
    writeFileSync(absolute, "磁盘外部修改后重新打开");
    await row(relative).click();
    await expect(viewer.getByText("本机创建 · 可编辑", { exact: true })).toBeVisible();
    await expect(editor).toHaveText("磁盘外部修改后重新打开");
    expect(readFileSync(absolute, "utf8")).toBe("磁盘外部修改后重新打开");
    expect(readFileSync(path.join(vault, folder, "existing.txt"), "utf8")).toBe("原来已有的合成文本");
  } finally {
    await close();
  }
});

test("B06 受控非文本：真实PNG/JPEG栅格解码，HTML与普通未知文件只显示元信息", async () => {
  const { page, vault, close } = await openApp();
  try {
    const folder = ".agents/fixture-preview";
    mkdirSync(path.join(vault, folder), { recursive: true });
    const images = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 3;
      canvas.height = 2;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#16886e";
      ctx.fillRect(0, 0, 3, 2);
      return [canvas.toDataURL("image/png"), canvas.toDataURL("image/jpeg")];
    });
    const files = ["raster.png", "raster.jpg"];
    for (const [index, name] of files.entries())
      writeFileSync(path.join(vault, folder, name), Buffer.from(images[index]!.split(",")[1]!, "base64"));
    writeFileSync(path.join(vault, folder, "readme.html"), "<p>PRIVATE-FIXTURE-HTML</p>");
    writeFileSync(path.join(vault, folder, "unknown.bin"), "PRIVATE-FIXTURE-BINARY");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    const row = (name: string) => page.getByTestId("notes-resource-tree").locator(`[data-item-path="${name}"]`);
    await row(".agents/").click();
    await row(folder + "/").click();
    const viewer = page.getByTestId("agents-text-view");
    for (const name of files) {
      await row(folder + "/" + name).click();
      const image = viewer.getByTestId("agents-raster-preview");
      await expect(image).toBeVisible();
      await expect
        .poll(() =>
          image.evaluate((el) => {
            const picture = el as HTMLImageElement;
            return [picture.complete, picture.naturalWidth, picture.naturalHeight];
          }),
        )
        .toEqual([true, 3, 2]);
      await expect(viewer.locator(".cm-content,.ProseMirror,iframe")).toHaveCount(0);
    }
    for (const name of ["readme.html", "unknown.bin"]) {
      await row(folder + "/" + name).click();
      await expect(viewer.getByTestId("agents-metadata-view")).toBeVisible();
      await expect(viewer).toContainText(name);
      await expect(viewer.getByTestId("agents-raster-preview")).toHaveCount(0);
      await expect(viewer.locator("iframe,.cm-content,.ProseMirror")).toHaveCount(0);
      await expect(viewer).not.toContainText("PRIVATE-FIXTURE-");
    }
  } finally {
    await close();
  }
});

test("B2 自建个人技能真实目录、保存重开；同目录后来新增内容只读且随包技能不变", async () => {
  const { page, vault, close } = await openApp();
  const folder = ".agents/skills/自建";
  const relative = folder + "/SKILL.md";
  const extra = folder + "/user-added.md";
  const bundled = path.join(vault, ".agents/skills/huhu-guide/SKILL.md");
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    const installed = readFileSync(bundled);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    const tree = page.getByTestId("notes-resource-tree");
    const row = (name: string) => tree.locator(`[data-item-path="${name}"]`);
    const ordinaryName = "B06-本次普通笔记.md";
    const ordinaryFile = path.join(vault, ordinaryName);
    await page.locator(".notes-note-list").getByRole("button", { name: "新建笔记", exact: true }).click();
    const noteForm = page.getByTestId("new-note-dialog");
    await noteForm.getByLabel("文件名").fill("B06-本次普通笔记");
    await noteForm.getByTestId("new-note-submit").click();
    const noteToolbar = page.getByTestId("note-toolbar");
    await expect(noteToolbar).toContainText(ordinaryName);
    const ordinaryEditor = page.getByTestId("markdown-editor");
    await noteToolbar.getByRole("tab", { name: "源码", exact: true }).click();
    const ordinarySource = ordinaryEditor.locator(".cm-content");
    await expect(ordinarySource).toBeVisible();
    await ordinarySource.click();
    await ordinarySource.press("ControlOrMeta+End");
    await page.keyboard.insertText("\n普通笔记真实保存");
    await ordinarySource.press("ControlOrMeta+s");
    await expect.poll(() => readFileSync(ordinaryFile, "utf8")).toContain("普通笔记真实保存");
    const ordinarySaved = readFileSync(ordinaryFile);
    await expect(row(ordinaryName)).toBeVisible();
    await row(".agents/").click();
    await row(".agents/skills/").click();
    await expect(tree.getByTestId("agents-create-text")).toHaveCount(0);
    await tree.getByTestId("agents-create-skill").click();
    const dialog = page.getByRole("dialog", { name: "新建个人技能" });
    await expect(dialog.getByRole("textbox", { name: "目录名" })).toHaveValue("自建");
    await dialog.getByRole("button", { name: "取消", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(existsSync(path.join(vault, folder))).toBe(false);
    await tree.getByTestId("agents-create-skill").click();
    await expect(dialog.getByRole("textbox", { name: "目录名" })).toHaveValue("自建");
    await dialog.getByRole("button", { name: "创建", exact: true }).click();
    const viewer = page.getByTestId("agents-text-view");
    await expect(viewer.getByText("本机创建 · 可编辑", { exact: true })).toBeVisible();
    const editor = viewer.locator(".cm-content[contenteditable=true]");
    await expect(editor).toBeVisible();
    await editor.click();
    await page.keyboard.insertText("真实自建技能正文");
    await editor.press("ControlOrMeta+s");
    await expect.poll(() => readFileSync(path.join(vault, relative), "utf8")).toBe("真实自建技能正文");
    await expect(viewer.getByTestId("save-state")).toHaveText("已保存");
    await expect(row(folder + "/")).toBeVisible();
    writeFileSync(path.join(vault, extra), "用户后来普通新增");
    await tree.getByRole("button", { name: "刷新文件目录" }).click();
    const createdFolder = row(folder + "/");
    await expect(createdFolder).toHaveAttribute("aria-expanded", /^(true|false)$/);
    if ((await createdFolder.getAttribute("aria-expanded")) === "false") await createdFolder.click();
    await expect(createdFolder).toHaveAttribute("aria-expanded", "true");
    await row(extra).click();
    await expect(viewer.locator("pre")).toHaveText("用户后来普通新增");
    await expect(viewer.getByRole("status")).toContainText("只读");
    await expect(viewer.locator(".cm-content")).toHaveCount(0);
    writeFileSync(path.join(vault, relative), "自建正文外部原地修改");
    await tree.getByRole("button", { name: "刷新文件目录" }).click();
    await row(relative).click();
    await expect(viewer.getByText("本机创建 · 可编辑", { exact: true })).toBeVisible();
    await expect(editor).toHaveText("自建正文外部原地修改");
    expect(readFileSync(path.join(vault, relative), "utf8")).toBe("自建正文外部原地修改");
    await row(ordinaryName).click();
    await expect(noteToolbar).toContainText(ordinaryName);
    await expect(ordinaryEditor).toContainText("普通笔记真实保存");
    expect(readFileSync(ordinaryFile).equals(ordinarySaved)).toBe(true);
    await row(relative).click();
    await expect(viewer.getByText("本机创建 · 可编辑", { exact: true })).toBeVisible();
    await expect(editor).toHaveText("自建正文外部原地修改");
    expect(readFileSync(ordinaryFile).equals(ordinarySaved)).toBe(true);
    expect(readFileSync(bundled).equals(installed)).toBe(true);
    expect(readFileSync(path.join(vault, extra), "utf8")).toBe("用户后来普通新增");
  } finally {
    await close();
  }
});
