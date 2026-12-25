import { expect, test, type CDPSession, type Locator, type Page } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp, stubSystemTrash } from "../helpers/launch.js";
import { treeFolder, treeItem, treeMenu, treeSettled } from "../helpers/tree.js";

async function openTree(page: Page): Promise<void> {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
}

test("A06 行内、右键与 Shift+F10 的目标一致，方向键和 Enter 可操作边缘菜单", async () => {
  const { app, page, vault, close } = await openApp();
  try {
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]!;
      window.setSize(1000, 720);
      window.webContents.setZoomFactor(1);
    });
    const name = "项目-35.md";
    for (let i = 0; i < 35; i++) writeFileSync(path.join(vault, `项目-${i.toString().padStart(2, "0")}.md`), "正文\n");
    writeFileSync(path.join(vault, name), "底部正文\n");
    await openTree(page);
    const root = page.getByTestId("notes-resource-tree");
    const first = treeItem(page, "项目-00.md");
    await first.focus();
    await first.press("End");
    const row = treeItem(page, name);
    await expect(row).toBeFocused();
    const menu = page.getByRole("menu").first();
    const relative = page.getByRole("menuitem", { name: "相对路径", exact: true });
    const copyPath = page.getByRole("menuitem", { name: "复制路径", exact: true });
    const checkBounds = async () => {
      await expect
        .poll(() =>
          menu.evaluate((element) => {
            const box = element.getBoundingClientRect();
            return box.top >= 0 && box.left >= 0 && box.bottom <= innerHeight + 1 && box.right <= innerWidth + 1;
          }),
        )
        .toBe(true);
    };
    const copied = () => app.evaluate(({ clipboard }) => clipboard.readText());
    const resetClipboard = () => app.evaluate(({ clipboard }) => clipboard.clear());
    await resetClipboard();
    await row.press("Shift+F10");
    await expect(menu).toBeVisible();
    await checkBounds();
    for (let step = 0; step < 15 && !(await copyPath.evaluate((item) => item.matches(":focus"))); step++) {
      await page.keyboard.press("ArrowDown");
    }
    await expect(copyPath).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(relative).toBeVisible();
    await page.keyboard.press("End");
    await expect(relative).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(copied).toBe(name);

    await resetClipboard();
    await row.click({ button: "right", position: { x: (await row.boundingBox())!.width - 38, y: 10 } });
    await expect(menu).toBeVisible();
    await checkBounds();
    await copyPath.hover();
    await relative.click();
    await expect.poll(copied).toBe(name);

    await resetClipboard();
    await row.hover();
    await root.getByRole("button", { name: "文件操作选项" }).click();
    await expect(menu).toBeVisible();
    await copyPath.hover();
    await relative.click();
    await expect.poll(copied).toBe(name);
    await row.press("Shift+F10");
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(row).toBeFocused();
  } finally {
    await close();
  }
});

test("A06/A10：三种入口显示同一限制，右键保留多选，空白菜单在根创建", async () => {
  const { page, vault, close } = await openApp();
  try {
    const protectedDir = path.join(vault, ".agents");
    mkdirSync(protectedDir, { recursive: true });
    writeFileSync(path.join(protectedDir, "仅元信息.md"), "Markdown 内容不能进入编辑器");
    writeFileSync(path.join(protectedDir, "仅元信息.txt"), "文本内容不能进入编辑器");
    for (const name of ["甲.md", "乙.md"]) writeFileSync(path.join(vault, name), "保留原字节");
    await openTree(page);
    await treeSettled(page);
    const folder = page.getByTestId("notes-resource-tree").locator('[data-item-path=".agents/"]');
    const reason = "受保护的资源，仅可查看元信息";
    await expect(folder).toHaveAttribute("data-file-restriction", reason);
    await folder.click();
    const protectedMarkdown = treeItem(page, "仅元信息.md");
    const protectedText = treeItem(page, "仅元信息.txt");
    for (const row of [protectedMarkdown, protectedText]) {
      await expect(row).toHaveAttribute("data-file-restriction", reason);
      await row.click();
      await expect(page.getByTestId("file-card")).toHaveAttribute("data-viewer", "protected");
      await expect(page.getByTestId("file-card")).toContainText("受保护的文件仅显示元信息");
      await expect(page.locator(".ProseMirror,.cm-content")).toHaveCount(0);
    }
    for (const open of [
      () => protectedMarkdown.click({ button: "right" }),
      async () => {
        await protectedMarkdown.hover();
        await page.getByTestId("notes-resource-tree").getByRole("button", { name: "文件操作选项" }).click();
      },
      () => protectedMarkdown.press("Shift+F10"),
    ]) {
      await open();
      await expect(page.getByTestId("file-tree-restriction-reason")).toHaveText(reason);
      await expect(page.getByRole("menuitem", { name: `重命名：${reason}` })).toBeDisabled();
      await page.keyboard.press("Escape");
    }

    const a = treeItem(page, "甲.md");
    const b = treeItem(page, "乙.md");
    await a.click();
    await b.click({ modifiers: ["ControlOrMeta"] });
    await expect(a).toHaveAttribute("data-item-selected", "true");
    await expect(b).toHaveAttribute("data-item-selected", "true");
    await b.click({ button: "right" });
    await expect(a).toHaveAttribute("data-item-selected", "true");
    await expect(b).toHaveAttribute("data-item-selected", "true");
    await expect(page.getByRole("menuitem", { name: /2.*(项|个)/ }).last()).toBeVisible();
    await page.keyboard.press("Escape");

    const scroll = page.getByTestId("notes-resource-tree").locator("[data-file-tree-virtualized-scroll]");
    const point = await scroll.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.bottom - 10 };
    });
    await page.mouse.click(point.x, point.y, { button: "right" });
    const menu = page.getByTestId("file-tree-root-menu");
    await expect(menu).toBeVisible();
    const newFolder = menu.getByRole("menuitem", { name: "新建文件夹" });
    await newFolder.focus();
    await newFolder.dispatchEvent("keydown", { key: "Enter", code: "Enter", isComposing: true });
    await expect(menu).toBeVisible();
    await newFolder.click();
    const rename = page.getByTestId("notes-resource-tree").locator("input:visible");
    await expect(rename).toBeFocused({ timeout: 15_000 });
    await rename.fill("根目录新建");
    await rename.press("Enter");
    await expect.poll(() => existsSync(path.join(vault, "根目录新建")), { timeout: 15_000 }).toBe(true);
    for (const name of ["甲.md", "乙.md"]) expect(readFileSync(path.join(vault, name), "utf8")).toBe("保留原字节");
  } finally {
    await close();
  }
});

test("A05：已挂载的树随外部 mkdir/rmdir 更新", async () => {
  const { page, vault, close } = await openApp();
  try {
    writeFileSync(path.join(vault, "基准.md"), "挂载时存在");
    await openTree(page);
    await expect(treeItem(page, "基准.md")).toBeVisible({ timeout: 30_000 });
    const externalDir = path.join(vault, "外部 空目录");
    const row = treeFolder(page, "外部 空目录");
    await expect(row).toHaveCount(0);
    mkdirSync(externalDir);
    await expect(row).toBeVisible({ timeout: 15_000 });
    rmdirSync(externalDir);
    await expect(row).toHaveCount(0, { timeout: 15_000 });
  } finally {
    await close();
  }
});

test("A07：非 Markdown 副本送入系统回收站，外部还原保留字节", async () => {
  const { app, page, vault, close } = await openApp();
  const original = path.join(vault, "原始 数据.json");
  const copy = path.join(vault, "原始 数据 · 副本.json");
  const trash = path.join(vault, ".huhu", "os-trash-fixture");
  const payload = path.join(trash, path.basename(copy));
  const bytes = Buffer.from('﻿{ "值": 42 }\r\n');
  try {
    await stubSystemTrash(app, trash);
    writeFileSync(original, bytes);
    await openTree(page);
    await treeMenu(page, treeItem(page, "原始 数据.json"), "创建副本");
    await expect.poll(() => existsSync(copy)).toBe(true);
    expect(readFileSync(copy)).toEqual(bytes);
    const list = page.getByTestId("notes-resource-tree");
    await treeMenu(page, list.locator('[data-item-path="原始 数据 · 副本.json"]'), /删除|移到/);
    await page.getByTestId("notes-delete-confirm").click();
    await expect(page.getByTestId("notes-delete-dialog")).toBeHidden();
    await expect.poll(() => existsSync(copy)).toBe(false);
    expect(readFileSync(payload)).toEqual(bytes);
    renameSync(payload, copy);
    await expect(treeItem(page, "原始 数据 · 副本.json")).toBeVisible();
    expect(readFileSync(copy)).toEqual(bytes);
    expect(readFileSync(original)).toEqual(bytes);
  } finally {
    await close();
  }
});

test("A07 拖到 Pierre 树空白处回到根目录，重名和移入自身保留原文件", async () => {
  const { page, vault, close } = await openApp();
  try {
    mkdirSync(path.join(vault, "目录", "子目录"), { recursive: true });
    writeFileSync(path.join(vault, "目录", "待移.txt"), "原始附件");
    writeFileSync(path.join(vault, "目录", "子目录", "占位.md"), "原有子文件\n");
    writeFileSync(path.join(vault, "重名.md"), "根目录源\n");
    writeFileSync(path.join(vault, "目录", "重名.md"), "子目录原文件\n");
    await openTree(page);
    const folder = treeFolder(page, "目录").and(page.locator('[data-item-path="目录/"]'));
    await folder.click();
    const file = treeItem(page, "待移.txt");
    await expect(file).toBeVisible();
    await treeSettled(page);
    const root = page.locator('[data-testid="notes-resource-tree"] [data-file-tree-virtualized-root]');
    const scroll = root.locator("[data-file-tree-virtualized-scroll]");
    const point = await scroll.evaluate((tree) => {
      const rect = tree.getBoundingClientRect();
      const shadow = tree.getRootNode() as ShadowRoot;
      const x = Math.round(rect.left + rect.width / 2);
      for (let y = Math.min(Math.floor(rect.bottom) - 4, innerHeight - 4); y > rect.top; y -= 4) {
        const hit = shadow.elementFromPoint(x, y);
        if (hit && tree.contains(hit) && !hit.closest("[data-item-path]")) return { x, y };
      }
      return null;
    });
    expect(point, "树视口应有可命中的空白区").not.toBeNull();
    const data = await page.evaluateHandle(() => new DataTransfer());
    try {
      await file.dispatchEvent("dragstart", { dataTransfer: data });
      await scroll.dispatchEvent("dragover", { dataTransfer: data, clientX: point!.x, clientY: point!.y });
      await expect(root).toHaveAttribute("data-file-tree-root-drag-target", "true");
      await scroll.dispatchEvent("drop", { dataTransfer: data, clientX: point!.x, clientY: point!.y });
    } finally {
      await data.dispose();
    }
    await expect.poll(() => existsSync(path.join(vault, "待移.txt"))).toBe(true);
    expect(readFileSync(path.join(vault, "待移.txt"), "utf8")).toBe("原始附件");
    expect(existsSync(path.join(vault, "目录", "待移.txt"))).toBe(false);

    const rootDupe = page.locator('[data-testid="notes-resource-tree"] [data-item-path="重名.md"]');
    await treeMenu(page, rootDupe, "移动到…");
    await page.getByLabel("文件夹", { exact: true }).selectOption("目录");
    await page.getByRole("button", { name: "移动", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
    expect(readFileSync(path.join(vault, "重名.md"), "utf8")).toBe("根目录源\n");
    expect(readFileSync(path.join(vault, "目录", "重名.md"), "utf8")).toBe("子目录原文件\n");
    await page.getByRole("button", { name: "取消", exact: true }).click();

    await treeMenu(page, folder, "移动到…");
    await page.getByLabel("文件夹", { exact: true }).selectOption("目录/子目录");
    await page.getByRole("button", { name: "移动", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
    expect(existsSync(path.join(vault, "目录", "子目录"))).toBe(true);
    expect(readFileSync(path.join(vault, "目录", "重名.md"), "utf8")).toBe("子目录原文件\n");
  } finally {
    await close();
  }
});

test("B08 标签浮层与保留的树操作：不占首屏、真实纵向列表、键盘触控与逐层列举", async () => {
  test.setTimeout(120_000);
  const { app, page, vault, close } = await openApp();
  let cdp: CDPSession | undefined;
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 720));
    const folderPath = "B08-00-重点";
    mkdirSync(path.join(vault, folderPath));
    const longTags = Array.from({ length: 60 }, (_, i) => `B08-标签-${String(i).padStart(2, "0")}`);
    writeFileSync(path.join(vault, folderPath, "保留.md"), `---\ntags: [材料, ${longTags.join(", ")}]\n---\n\n正文`);
    writeFileSync(path.join(vault, folderPath, "其他.md"), "井号 #材料");
    for (let i = 1; i <= 36; i++) {
      const dir = `B08-未展开-${String(i).padStart(2, "0")}`;
      mkdirSync(path.join(vault, dir));
      writeFileSync(path.join(vault, dir, "内容.md"), "不应逐目录全展开");
    }
    const listed = new Set<string>();
    await page.route("**/api/v1/call", async (route) => {
      const data = route.request().postDataJSON();
      if (data?.capability === "vault.list" && typeof data.input?.dir === "string") listed.add(data.input.dir);
      return route.continue();
    });
    await openTree(page);
    await treeSettled(page);
    const explorer = page.getByRole("complementary", { name: "知识库", exact: true });
    const tree = page.getByTestId("notes-explorer-tree");
    const trigger = page.getByTestId("notes-section-tags");
    const picker = page.getByRole("dialog", { name: "标签筛选", exact: true });
    const folder = treeFolder(page, folderPath);
    await expect(folder).toBeVisible();
    // The old product has a permanent tag cloud and a recursive expand command.
    await expect(explorer.locator(".notes-tag-cloud")).toHaveCount(0);
    await expect(explorer.getByRole("button", { name: "全部展开", exact: true })).toHaveCount(0);
    expect([...listed].some((dir) => dir.startsWith("B08-未展开-"))).toBe(false);
    await expect(folder).toHaveAttribute("aria-expanded", "false");
    await folder.click();
    await expect(treeItem(page, "其他.md")).toBeVisible();
    await expect.poll(() => listed.has(folderPath)).toBe(true);
    const mainGeometry = await tree.boundingBox();
    expect(mainGeometry).not.toBeNull();
    await trigger.press("Enter");
    await expect(picker).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(picker.getByRole("button", { name: "全部标签", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(async () => Math.abs((await tree.boundingBox())!.height - mainGeometry!.height))
      .toBeLessThanOrEqual(1);
    expect(await picker.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
    expect(await picker.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await picker.hover();
    await page.mouse.wheel(0, 10000);
    await expect.poll(() => picker.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(picker.getByTestId("notes-tags-full-view")).toBeInViewport({ ratio: 1 });
    const material = picker.getByRole("button", { name: "材料", exact: true });
    await material.press("Enter");
    await expect(picker).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAccessibleName("标签列表 · 材料");
    await expect(folder).toHaveAttribute("aria-expanded", "true");
    await expect(folder).toHaveAttribute("aria-description", "1 个文件（含子目录）");
    await expect(treeItem(page, "保留.md")).toBeVisible();
    await expect(treeItem(page, "其他.md")).toHaveCount(0);
    await trigger.press("Enter");
    await expect(material).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(picker).toBeVisible();
    await trigger.click();
    await expect(picker).toBeHidden();
    await trigger.click();
    await explorer.getByText("文件资源管理器", { exact: true }).click();
    await expect(picker).toBeHidden();
    const clear = explorer.getByRole("button", { name: "清除标签", exact: true });
    await clear.click();
    await expect(trigger).toHaveAccessibleName("标签列表");
    await expect(trigger).toBeFocused();
    await expect(treeItem(page, "其他.md")).toBeVisible();
    await expect(folder).toHaveAttribute("aria-expanded", "true");
    expect([...listed].some((dir) => dir.startsWith("B08-未展开-"))).toBe(false);

    // Ordinary desktop CDP touch is trusted native input; no DOM event spoofing.
    await page.emulateMedia({ reducedMotion: "reduce" });
    cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    const tap = async (target: Locator) => {
      await target.click({ trial: true });
      const rect = await target.boundingBox();
      expect(rect).not.toBeNull();
      const point = { x: rect!.x + rect!.width / 2, y: rect!.y + rect!.height / 2 };
      await cdp!.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
      await cdp!.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await tap(trigger);
    await expect(picker).toBeVisible();
    await tap(material);
    await expect(picker).toBeHidden();
    await expect(trigger).toHaveAccessibleName("标签列表 · 材料");
    await expect(treeItem(page, "其他.md")).toHaveCount(0);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await cdp.detach();
    cdp = undefined;
    await clear.click();
    await treeItem(page, "保留.md").click();
    await explorer.getByRole("button", { name: "全部收起", exact: true }).click();
    await expect(folder).toHaveAttribute("aria-expanded", "false");
    await explorer.getByRole("button", { name: "定位当前文件", exact: true }).click();
    await expect(folder).toHaveAttribute("aria-expanded", "true");
    await expect(treeItem(page, "保留.md")).toBeFocused();
    await trigger.click();
    await picker.getByTestId("notes-tags-full-view").click();
    await expect(picker).toBeHidden();
    await expect(explorer.getByRole("group", { name: "按标签筛选文件" })).toBeVisible();
    await expect(tree.getByTestId("note-item")).toHaveCount(1);
    await page.getByTestId("notes-open-archives").click();
    await expect(explorer.getByRole("button", { name: "全部展开", exact: true })).toBeVisible();
    await page.getByTestId("notes-section-all").click();
    await expect(explorer.getByRole("button", { name: "全部展开", exact: true })).toHaveCount(0);
    expect([...listed].some((dir) => dir.startsWith("B08-未展开-"))).toBe(false);
  } finally {
    await cdp?.detach().catch(() => undefined);
    await close();
  }
});
