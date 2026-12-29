import { chromium, expect, test, type Browser, type CDPSession, type Locator, type Page } from "@playwright/test";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { openApp, openOwnedApp, stubSystemTrash } from "../helpers/launch.js";
import { treeFolder, treeItem, treeMenu, treeSettled } from "../helpers/tree.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call } from "./session-slow-bridge.js";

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
    const reason = "受保护的技能资源，可在工作台受控查看和复制路径；普通文件操作受限";
    await expect(folder).toHaveAttribute("data-file-restriction", reason);
    await folder.click();
    const protectedMarkdown = treeItem(page, "仅元信息.md");
    const protectedText = treeItem(page, "仅元信息.txt");
    for (const row of [protectedMarkdown, protectedText]) {
      await expect(row).toHaveAttribute("data-file-restriction", reason);
      await row.click();
      // B06 admits ordinary skill text only in the dedicated tree reader.
      // Generic note editors and the original protected mutation menus remain unavailable.
      const viewer = page.getByTestId("agents-text-view");
      await expect(viewer).toContainText("内容不能进入编辑器");
      await expect(viewer.getByRole("status")).toContainText("只读");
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
    const directories = () =>
      readdirSync(vault, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort();
    const before = directories();
    await newFolder.click();
    const rename = page.getByTestId("notes-resource-tree").locator("input:visible");
    await expect(rename).toBeFocused({ timeout: 15_000 });
    expect(directories()).toEqual(before);
    await rename.fill("取消目录");
    const refused = await rename.evaluate((field) => {
      const target = field.closest<HTMLElement>("[data-item-path]")!;
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(["请勿导入"], "未确认.txt", { type: "text/plain" }));
      const dispatch = (type: string) =>
        target.dispatchEvent(new DragEvent(type, { dataTransfer, composed: true, bubbles: true, cancelable: true }));
      const over = dispatch("dragover");
      const drop = dispatch("drop");
      return { over, drop, effect: dataTransfer.dropEffect };
    });
    expect(refused).toEqual({ over: false, drop: false, effect: "none" });
    await expect(rename).toBeFocused();
    await rename.press("Escape");
    await expect(rename).toHaveCount(0);
    expect(directories()).toEqual(before);
    await page.mouse.click(point.x, point.y, { button: "right" });
    await newFolder.click();
    await expect(rename).toBeFocused({ timeout: 15_000 });
    await rename.fill("未确认切走");
    await rename.blur();
    await expect(rename).toHaveCount(0);
    expect(directories()).toEqual(before);
    await page.mouse.click(point.x, point.y, { button: "right" });
    await newFolder.click();
    await expect(rename).toBeFocused({ timeout: 15_000 });
    await rename.fill("输入中");
    await rename.dispatchEvent("keydown", {
      key: "Enter",
      code: "Enter",
      isComposing: true,
      bubbles: true,
      composed: true,
    });
    await expect(rename).toBeFocused();
    expect(directories()).toEqual(before);
    await rename.fill("根目录新建");
    await rename.press("Enter");
    await expect.poll(() => existsSync(path.join(vault, "根目录新建")), { timeout: 15_000 }).toBe(true);
    expect(directories()).toEqual([...before, "根目录新建"].sort());
    expect(existsSync(path.join(vault, "未确认.txt"))).toBe(false);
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

async function copyTreePath(page: Page, row: Locator, kind: "相对路径" | "完整路径", keyboard = false) {
  if (keyboard) await row.press("Shift+F10");
  else await row.click({ button: "right" });
  const copy = page.getByRole("menuitem", { name: "复制路径", exact: true });
  await expect(copy).toBeVisible();
  await copy.focus();
  await copy.press("ArrowRight");
  const choice = page.getByRole("menuitem", { name: kind, exact: true });
  await expect(choice).toBeVisible();
  await choice.press("Enter");
}

// Synthetic clipboard boundary only: no native system clipboard is read or written.
// Observe Chromium's old and the real desktop IPC's new writers separately.
async function stubRendererCopy(page: Page) {
  await page.evaluate(() => {
    const fixture = { writes: [] as string[], deny: false };
    (window as unknown as { b09Copy: typeof fixture }).b09Copy = fixture;
    const writer = {
      writeText: async (text: string) => {
        if (fixture.deny) throw new Error("fixture denied");
        fixture.writes.push(text);
      },
      write: async (items: ClipboardItem[]) => {
        if (fixture.deny) throw new Error("fixture denied");
        const text = await (await items[0]!.getType("text/plain")).text();
        fixture.writes.push(text);
      },
    };
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: writer });
  });
}

test("B09 五项路径复制和锚点定位：真实跨虚拟视口父子选区、右键键盘一次写及拒绝", () => exerciseTreePaths(false));
test("B09 五项路径复制和锚点定位：820 × 568 笔记抽屉内用键盘定位长中文名", () => exerciseTreePaths(true));

async function exerciseTreePaths(short: boolean) {
  test.setTimeout(120_000);
  const { app, page, vault, close } = await openOwnedApp();
  try {
    const directory = "B09-父目录";
    mkdirSync(path.join(vault, directory));
    writeFileSync(path.join(vault, directory, "子.md"), "合成子文件");
    // A viewport-size-dependent overscan can render all 45 old fixture rows.
    // Keep the five logical selections, but force genuinely disjoint windows.
    const syntheticCount = 165;
    const nameAt = (index: number) =>
      `B09-选-${String(index).padStart(3, "0")}${index === 0 ? "-项目资料与版本记录".repeat(6) : ""}.md`;
    for (let i = 0; i < syntheticCount; i++) writeFileSync(path.join(vault, nameAt(i)), "合成正文");
    await app.evaluate(({ BrowserWindow, clipboard, shell }) => {
      BrowserWindow.getAllWindows()[0]!.setContentSize(1000, 720);
      const fixture = { writes: [] as string[], reveals: [] as string[], deny: false };
      (clipboard as typeof clipboard & { b09Fixture: typeof fixture }).b09Fixture = fixture;
      clipboard.writeText = async (text: string) => {
        if (fixture.deny) throw new Error("fixture denied");
        fixture.writes.push(text);
      };
      shell.showItemInFolder = (target: string) => {
        fixture.reveals.push(target);
      };
    });
    await stubRendererCopy(page);
    const read = async () => {
      const native = await app.evaluate(
        ({ clipboard }) =>
          (clipboard as typeof clipboard & { b09Fixture: { writes: string[]; reveals: string[]; deny: boolean } })
            .b09Fixture,
      );
      const web = await page.evaluate(() => (window as unknown as { b09Copy: { writes: string[] } }).b09Copy.writes);
      return { writes: [...native.writes, ...web], reveals: native.reveals };
    };
    await openTree(page);
    if (short) {
      await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0]!;
        win.setMinimumSize(320, 500);
        win.setContentSize(820, 568);
      });
      await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([820, 568]);
      await page.getByRole("button", { name: "笔记列表", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "笔记列表" })).toBeVisible();
    }
    await treeSettled(page);
    const tree = page.getByTestId("notes-resource-tree");
    const scroll = tree.locator("[data-file-tree-virtualized-scroll]");
    const folder = treeFolder(page, directory);
    await folder.click();
    const child = treeItem(page, "子.md");
    await expect(child).toBeVisible();
    // The real lazy child listing does not discard its selected folder.
    await expect(folder).toHaveAttribute("data-item-selected", "true");
    await child.click({ modifiers: ["ControlOrMeta"] });
    await expect(folder).toHaveAttribute("data-item-selected", "true");
    await expect(child).toHaveAttribute("data-item-selected", "true");
    const reach = async (target: Locator, delta: number) => {
      for (let i = 0; i < 40 && !(await target.isVisible()); i++) {
        await scroll.hover();
        const before = await scroll.evaluate((el) => el.scrollTop);
        await page.mouse.wheel(0, delta);
        await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).not.toBe(before);
      }
      await expect(target).toBeVisible();
      await target.scrollIntoViewIfNeeded();
      await expect(target).toBeInViewport({ ratio: 1 });
    };
    const last = treeItem(page, nameAt(syntheticCount - 1));
    await reach(last, 310);
    await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect.poll(() => tree.locator('[data-item-path^="B09-选-"]').count()).toBeLessThan(syntheticCount);
    // The pinned tree keeps exactly its focused item parked outside the virtual flow.
    // Parked focus is not a mounted result in the new scroll window.
    await expect(child.and(tree.locator(':not([data-item-parked="true"][data-item-focused="true"])'))).toHaveCount(0);
    await last.click({ modifiers: ["ControlOrMeta"] });
    await expect(last).toHaveAttribute("data-item-selected", "true");
    await expect(child).toHaveCount(0); // after focus handoff even the parked physical row is gone
    const middle = treeItem(page, nameAt(82));
    await reach(middle, -280);
    // The wheel can still move the virtual window after a row first appears in the viewport.
    // Record the baseline once the real list has settled, before the original modifier click.
    await expect
      .poll(() =>
        middle.evaluate((row) => row.closest("[data-file-tree-virtualized-list]")?.hasAttribute("data-is-scrolling")),
      )
      .toBe(false);
    await expect(middle).toBeInViewport({ ratio: 1 });
    // Observe the original physical gesture, not a replay or a second click. Raw
    // paths, text, coordinates and logs are never attached; the five fixtures
    // are represented only by stable labels and bounded DOM counts.
    const fixturePaths = [directory, directory + "/子.md", nameAt(0), nameAt(82), nameAt(syntheticCount - 1)];
    await page
      .evaluate((paths) => {
        const labels = ["folder", "child", "first", "middle", "last"] as const;
        const captureWindow = window as Window & {
          __huhuB09MiddleSelection?: {
            finish: () => unknown;
            finishTimeline: () => unknown;
            finishWindowIdentity: () => unknown;
            cleanup: () => void;
          };
        };
        const treeRoot = () => document.querySelector('[data-testid="notes-resource-tree"]');
        const shadow = () =>
          Array.from(treeRoot()?.querySelectorAll("*") ?? [])
            .map((element) => element.shadowRoot)
            .find((root) => root?.querySelector("[data-file-tree-virtualized-scroll]")) ?? null;
        const classify = (row: HTMLElement | undefined) => {
          if (!row) return "none";
          const p = row.dataset.itemPath;
          const i = paths.findIndex((candidate, index) =>
            index === 0 ? p === candidate || p === candidate + "/" : p === candidate,
          );
          return labels[i] ?? "other";
        };
        const bounded = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(10000000, Math.round(n))) : null);
        const read = () => {
          const root = shadow();
          const viewport = root?.querySelector<HTMLElement>("[data-file-tree-virtualized-scroll]");
          const rows = Array.from(root?.querySelectorAll<HTMLElement>("[data-item-path]") ?? []);
          const known = rows.filter((row) => labels.some((label) => label === classify(row)));
          const flow = rows.filter((row) => row.dataset.itemParked !== "true");
          const frame = viewport?.getBoundingClientRect();
          const state = (label: (typeof labels)[number]) => {
            const matches = known.filter((row) => classify(row) === label);
            return {
              mounted: matches.length,
              selected: matches.filter((row) => row.dataset.itemSelected === "true").length,
              ariaSelected: matches.filter((row) => row.getAttribute("aria-selected") === "true").length,
              focused: matches.filter((row) => row.dataset.itemFocused === "true").length,
              parked: matches.filter((row) => row.dataset.itemParked === "true").length,
              inScrollViewport: frame
                ? matches.filter((row) => {
                    const box = row.getBoundingClientRect();
                    return (
                      box.top < frame.bottom &&
                      box.bottom > frame.top &&
                      box.left < frame.right &&
                      box.right > frame.left
                    );
                  }).length
                : null,
            };
          };
          return {
            treeFound: Boolean(root && viewport),
            scrollTop: viewport ? bounded(viewport.scrollTop) : null,
            scrollHeight: viewport ? bounded(viewport.scrollHeight) : null,
            selectedFixtureRows: known.filter((row) => row.dataset.itemSelected === "true").length,
            flowSyntheticRows: flow.filter(
              (row) => classify(row) === "first" || /^B09-选-\d{3}\.md$/.test(row.dataset.itemPath ?? ""),
            ).length,
            rows: Object.fromEntries(labels.map((label) => [label, state(label)])),
          };
        };
        const before = read();
        const events: Array<{
          event: string;
          target: string;
          ctrl: boolean;
          meta: boolean;
          shift: boolean;
          alt: boolean;
          button: number | null;
          defaultPrevented: boolean;
          selected: boolean | null;
          ariaSelected: boolean | null;
          focused: boolean | null;
          parked: boolean | null;
        }> = [];
        let overflow = false;
        const types = ["pointerdown", "mousedown", "pointerup", "mouseup", "click"];
        const onEvent = (event: Event) => {
          if (!(event instanceof MouseEvent) || !event.composedPath().includes(treeRoot() as Element)) return;
          if (events.length >= 16) {
            overflow = true;
            return;
          }
          const row = event
            .composedPath()
            .find((node): node is HTMLElement => node instanceof HTMLElement && node.hasAttribute("data-item-path"));
          events.push({
            event: event.type,
            target: classify(row),
            ctrl: event.ctrlKey,
            meta: event.metaKey,
            shift: event.shiftKey,
            alt: event.altKey,
            button: event.button >= -1 && event.button <= 4 ? event.button : null,
            defaultPrevented: event.defaultPrevented,
            selected: row ? row.dataset.itemSelected === "true" : null,
            ariaSelected: row ? row.getAttribute("aria-selected") === "true" : null,
            focused: row ? row.dataset.itemFocused === "true" : null,
            parked: row ? row.dataset.itemParked === "true" : null,
          });
        };
        const timelineTypes = ["pointerdown", "mousedown", "focusin", "pointerup", "mouseup", "click"] as const;
        const capturedShadow = shadow();
        const capturedViewport =
          capturedShadow?.querySelector<HTMLElement>("[data-file-tree-virtualized-scroll]") ?? null;
        const timelineState = (observeGeometry = false) => {
          const root =
            capturedShadow?.host.isConnected && treeRoot()?.contains(capturedShadow.host) ? capturedShadow : null;
          const viewport = root && capturedViewport?.isConnected ? capturedViewport : null;
          const list = root?.querySelector<HTMLElement>("[data-file-tree-virtualized-list]") ?? null;
          const tree = root?.querySelector<HTMLElement>("[data-file-tree-virtualized-root]") ?? null;
          const active = root?.activeElement;
          const activeRow = active instanceof HTMLElement ? active.closest<HTMLElement>("[data-item-path]") : null;
          const middle = Array.from(root?.querySelectorAll<HTMLElement>("[data-item-path]") ?? []).find(
            (row) => classify(row) === "middle" && row.dataset.itemParked !== "true",
          );
          // Avoid forcing layout at each pointer/focus callback. Real geometry
          // remains only at the before/after observation boundaries.
          const frame = observeGeometry ? viewport?.getBoundingClientRect() : undefined;
          const box = observeGeometry ? middle?.getBoundingClientRect() : undefined;
          return {
            sameViewport: Boolean(viewport && viewport === capturedViewport && root === capturedShadow),
            scrollTop: viewport ? bounded(viewport.scrollTop) : null,
            listScrolling: list ? list.hasAttribute("data-is-scrolling") : null,
            rootScrolling: tree ? tree.hasAttribute("data-is-scrolling") : null,
            active: classify(activeRow ?? undefined),
            middleSelected: middle ? middle.dataset.itemSelected === "true" : null,
            middleVisible:
              box && frame
                ? box.width > 0 &&
                  box.height > 0 &&
                  box.top >= frame.top &&
                  box.bottom <= frame.bottom &&
                  box.left >= frame.left &&
                  box.right <= frame.right
                : null,
          };
        };
        const timelineBefore = timelineState(true);
        // Additional read-only evidence for a physical window/row handoff. Inline
        // projection values are what the renderer committed, not measured geometry
        // or an inferred virtual range. Never force layout or change the gesture.
        const capturedList = capturedShadow?.querySelector<HTMLElement>("[data-file-tree-virtualized-list]") ?? null;
        const initialMiddle = Array.from(capturedList?.querySelectorAll<HTMLElement>("[data-item-path]") ?? []).find(
          (row) => classify(row) === "middle" && row.dataset.itemParked !== "true",
        );
        const px = (value: string | undefined) => {
          if (!value || !/^-?\d+(?:\.\d+)?px$/.test(value)) return null;
          const number = Math.round(Number(value.slice(0, -2)));
          return Number.isSafeInteger(number) && Math.abs(number) <= 10000000 ? number : null;
        };
        const fileRow = (node: EventTarget | null | undefined) =>
          node instanceof HTMLElement ? (node.closest<HTMLElement>("[data-item-path]") ?? undefined) : undefined;
        const syntheticOrdinal = (row: HTMLElement) => {
          if (classify(row) === "first") return 0;
          const match = /^B09-选-(\d{3})\.md$/.exec(row.dataset.itemPath ?? "");
          const number = match ? Number(match[1]) : -1;
          return number >= 0 && number < 165 ? number : null;
        };
        const windowIdentity = () => {
          const root =
            capturedShadow?.host.isConnected && treeRoot()?.contains(capturedShadow.host) ? capturedShadow : null;
          const viewport = root?.querySelector<HTMLElement>("[data-file-tree-virtualized-scroll]") ?? null;
          const list = viewport?.querySelector<HTMLElement>("[data-file-tree-virtualized-list]") ?? null;
          const flow = list?.querySelector<HTMLElement>("[data-file-tree-virtualized-sticky]") ?? null;
          const offset = list?.querySelector<HTMLElement>("[data-file-tree-virtualized-sticky-offset]") ?? null;
          const tree = root?.querySelector<HTMLElement>("[data-file-tree-virtualized-root]") ?? null;
          const rows = Array.from(flow?.querySelectorAll<HTMLElement>("[data-item-path]") ?? []).filter(
            (row) => row.dataset.itemParked !== "true",
          );
          const ordinals = rows.map(syntheticOrdinal).filter((number): number is number => number !== null);
          const middle = rows.find((row) => classify(row) === "middle");
          return {
            sameViewport: Boolean(viewport && viewport === capturedViewport && root === capturedShadow),
            sameList: Boolean(list && list === capturedList),
            scrollTop: viewport ? bounded(viewport.scrollTop) : null,
            offsetHeight: px(offset?.style.height),
            windowHeight: px(flow?.style.height),
            stickyTop: px(flow?.style.top),
            stickyBottom: px(flow?.style.bottom),
            firstOrdinal: ordinals[0] ?? null,
            lastOrdinal: ordinals.at(-1) ?? null,
            flowCount: ordinals.length,
            initialMiddleConnected: Boolean(initialMiddle?.isConnected),
            middleSameInitial: middle && initialMiddle ? middle === initialMiddle : null,
            listScrolling: list ? list.hasAttribute("data-is-scrolling") : null,
            rootScrolling: tree ? tree.hasAttribute("data-is-scrolling") : null,
            active: classify(fileRow(root?.activeElement)),
            middleSelected: middle ? middle.dataset.itemSelected === "true" : null,
          };
        };
        const windowBefore = windowIdentity();
        const windowEvents: Array<{
          event: string;
          target: ReturnType<typeof classify>;
          related: ReturnType<typeof classify>;
          sameAsPointerDown: boolean | null;
          state: ReturnType<typeof windowIdentity>;
        }> = [];
        let windowOverflow = false;
        let downSeen = false;
        let downRow: HTMLElement | undefined;
        const recordWindow = (event: string, row?: HTMLElement, related?: HTMLElement, state = windowIdentity()) => {
          if (event === "pointerdown" && !downSeen) {
            downSeen = true;
            downRow = row;
          }
          if (windowEvents.length >= 32) {
            windowOverflow = true;
            return;
          }
          windowEvents.push({
            event,
            target: classify(row),
            related: classify(related),
            sameAsPointerDown: downSeen && downRow && row ? downRow === row : null,
            state,
          });
        };
        const onShadowFocus = (event: Event) => {
          if (!(event instanceof FocusEvent)) return;
          recordWindow(
            event.type === "focusin" ? "shadow-focusin" : "shadow-focusout",
            fileRow(event.target),
            fileRow(event.relatedTarget),
          );
        };
        // Mutation delivery is asynchronous. A "projection-delivery" entry
        // records the first observed new committed window signature; it is
        // not a synthetic timestamp or proof of the exact commit instant.
        const projectionSignature = (state: ReturnType<typeof windowIdentity>) =>
          JSON.stringify([
            state.sameViewport,
            state.sameList,
            state.offsetHeight,
            state.windowHeight,
            state.stickyTop,
            state.stickyBottom,
            state.firstOrdinal,
            state.lastOrdinal,
            state.flowCount,
            state.initialMiddleConnected,
            state.middleSameInitial,
          ]);
        let priorProjection = projectionSignature(windowBefore);
        const projectionObserver = new MutationObserver(() => {
          const state = windowIdentity();
          const signature = projectionSignature(state);
          if (signature !== priorProjection) {
            priorProjection = signature;
            recordWindow("projection-delivery", undefined, undefined, state);
          }
        });
        const timeline: Array<{
          event: (typeof timelineTypes)[number] | "scroll";
          target: ReturnType<typeof classify>;
          state: ReturnType<typeof timelineState>;
        }> = [];
        let timelineOverflow = false;
        const recordTimeline = (event: Event) => {
          if (event.type === "scroll") {
            if (event.target !== capturedViewport) return;
          } else if (!event.composedPath().includes(treeRoot() as Element)) return;
          if (timeline.length >= 24) {
            timelineOverflow = true;
            return;
          }
          const label = event.type as (typeof timelineTypes)[number] | "scroll";
          if (label !== "scroll" && !timelineTypes.includes(label)) return;
          const row = event
            .composedPath()
            .find((node): node is HTMLElement => node instanceof HTMLElement && node.hasAttribute("data-item-path"));
          timeline.push({ event: label, target: classify(row), state: timelineState() });
        };
        const onWindowPointer = (event: Event) => {
          if (!event.composedPath().includes(treeRoot() as Element)) return;
          const row = event
            .composedPath()
            .find((node): node is HTMLElement => node instanceof HTMLElement && node.hasAttribute("data-item-path"));
          recordWindow(event.type, row);
        };
        const onWindowScroll = (event: Event) => {
          if (event.target === capturedViewport) recordWindow("scroll");
        };
        const cleanup = () => {
          for (const type of types) document.removeEventListener(type, onEvent, true);
          for (const type of types) document.removeEventListener(type, onWindowPointer, true);
          capturedViewport?.removeEventListener("scroll", onWindowScroll);
          for (const type of timelineTypes) document.removeEventListener(type, recordTimeline, true);
          capturedViewport?.removeEventListener("scroll", recordTimeline);
          capturedShadow?.removeEventListener("focusin", onShadowFocus, true);
          capturedShadow?.removeEventListener("focusout", onShadowFocus, true);
          projectionObserver.disconnect();
          delete captureWindow.__huhuB09MiddleSelection;
        };
        for (const type of types) document.addEventListener(type, onEvent, { capture: true, passive: true });
        for (const type of timelineTypes)
          document.addEventListener(type, recordTimeline, { capture: true, passive: true });
        capturedViewport?.addEventListener("scroll", recordTimeline, { passive: true });
        capturedShadow?.addEventListener("focusin", onShadowFocus, { capture: true, passive: true });
        capturedShadow?.addEventListener("focusout", onShadowFocus, { capture: true, passive: true });
        if (capturedShadow)
          projectionObserver.observe(capturedShadow, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["style", "data-item-path", "data-item-parked"],
          });
        for (const type of types) document.addEventListener(type, onWindowPointer, { capture: true, passive: true });
        capturedViewport?.addEventListener("scroll", onWindowScroll, { passive: true });
        captureWindow.__huhuB09MiddleSelection = {
          finish: () => ({ protocol: 1, phase: "middle-modifier-selection", before, after: read(), events, overflow }),
          finishTimeline: () => ({
            protocol: 1,
            phase: "middle-focus-timeline",
            before: timelineBefore,
            after: timelineState(true),
            events: timeline,
            overflow: timelineOverflow,
          }),
          finishWindowIdentity: () => ({
            protocol: 1,
            phase: "middle-window-identity",
            before: windowBefore,
            after: windowIdentity(),
            events: windowEvents,
            overflow: windowOverflow,
          }),
          cleanup,
        };
      }, fixturePaths)
      .catch(() => {});
    const middleScrollBefore = await scroll.evaluate((el) => el.scrollTop);
    try {
      await middle.click({ modifiers: ["ControlOrMeta"] });
      await expect(middle).toHaveAttribute("data-item-selected", "true");
      await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBe(middleScrollBefore);
    } catch (error) {
      try {
        const observation = await page.evaluate(() =>
          (
            window as Window & { __huhuB09MiddleSelection?: { finish: () => unknown } }
          ).__huhuB09MiddleSelection?.finish(),
        );
        if (observation)
          await test.info().attach("B09-middle-selection", {
            contentType: "application/json",
            body: Buffer.from(JSON.stringify(observation)),
          });
      } catch {
        /* preserve the original failure if a diagnostic is unavailable */
      }
      throw error;
    } finally {
      try {
        const timeline = await page.evaluate(() =>
          (
            window as Window & { __huhuB09MiddleSelection?: { finishTimeline: () => unknown } }
          ).__huhuB09MiddleSelection?.finishTimeline(),
        );
        if (timeline)
          await test.info().attach("B09-middle-focus-timeline", {
            contentType: "application/json",
            body: Buffer.from(JSON.stringify(timeline)),
          });
      } catch {
        /* optional bounded timing evidence must never change the real outcome */
      } finally {
        try {
          const identity = await page.evaluate(() =>
            (
              window as Window & { __huhuB09MiddleSelection?: { finishWindowIdentity: () => unknown } }
            ).__huhuB09MiddleSelection?.finishWindowIdentity(),
          );
          if (identity)
            await test.info().attach("B09-middle-window-identity", {
              contentType: "application/json",
              body: Buffer.from(JSON.stringify(identity)),
            });
        } catch {
          /* independent optional observation, not an assertion */
        }
        await page
          .evaluate(() =>
            (
              window as Window & { __huhuB09MiddleSelection?: { cleanup: () => void } }
            ).__huhuB09MiddleSelection?.cleanup(),
          )
          .catch(() => {});
      }
    }
    const first = treeItem(page, nameAt(0));
    await reach(first, -280);
    await first.click({ modifiers: ["ControlOrMeta"] });
    await expect(first).toHaveAttribute("data-item-selected", "true");
    await expect(last).toHaveCount(0);
    const selected = [directory, directory + "/子.md", nameAt(0), nameAt(82), nameAt(syntheticCount - 1)];
    const relative = selected.join("\n");
    const absolute = selected.map((p) => path.join(realpathSync(vault), ...p.split("/"))).join("\n");
    await copyTreePath(page, first, "相对路径");
    await expect.poll(read).toEqual({ writes: [relative], reveals: [] });
    await expect(page.getByText("已复制 5 项相对路径", { exact: true })).toBeVisible();
    await copyTreePath(page, first, "完整路径", true);
    await expect.poll(read).toEqual({ writes: [relative, absolute], reveals: [] });
    await expect(page.getByText("已复制 5 项完整路径", { exact: true })).toBeVisible();
    await first.click({ button: "right" });
    const only = `在系统文件管理器中显示（仅「${nameAt(0)}」）`;
    const reveal = page.getByRole("menuitem", { name: only, exact: true });
    const label = reveal.getByTitle(only, { exact: true });
    await expect(label).toHaveText(only);
    if (short) {
      await page.keyboard.press("Escape");
      await expect(reveal).toBeHidden();
      await expect(first).toHaveAttribute("data-item-selected", "true");
      await first.press("Shift+F10");
      await expect(reveal).toBeVisible();
      await expect(label).toHaveText(only);
      await expect(label).toHaveCSS("text-overflow", "ellipsis");
      expect(await label.evaluate((span) => span.clientWidth > 0 && span.scrollWidth > span.clientWidth)).toBe(true);
      const menu = page.getByRole("menu").filter({ has: reveal });
      const steps = await menu.getByRole("menuitem").count();
      for (let i = 0; i < steps && !(await reveal.evaluate((row) => row.matches(":focus"))); i++)
        await page.keyboard.press("ArrowDown");
      await expect(reveal).toBeFocused();
      await expect
        .poll(() =>
          reveal.evaluate((row) => {
            const menu = row.closest<HTMLElement>('[role="menu"]')!;
            const bounds = menu.getBoundingClientRect();
            const item = row.getBoundingClientRect();
            return (
              bounds.left >= 0 &&
              bounds.top >= 0 &&
              bounds.right <= innerWidth + 1 &&
              bounds.bottom <= innerHeight + 1 &&
              menu.scrollWidth <= menu.clientWidth + 1 &&
              item.top >= bounds.top - 1 &&
              item.bottom <= bounds.bottom + 1
            );
          }),
        )
        .toBe(true);
      await page.keyboard.press("Enter");
    } else await reveal.click();
    await expect
      .poll(read)
      .toEqual({ writes: [relative, absolute], reveals: [realpathSync(path.join(vault, nameAt(0)))] });
    const outside = treeItem(page, nameAt(2));
    await expect(first).toHaveAttribute("data-item-selected", "true");
    await expect(outside).not.toHaveAttribute("data-item-selected", "true");
    await outside.click({ button: "right" });
    const single = `在系统文件管理器中显示「${nameAt(2)}」`;
    await page.getByRole("menuitem", { name: single, exact: true }).click();
    const reveals = [nameAt(0), nameAt(2)].map((name) => realpathSync(path.join(vault, name)));
    await expect.poll(read).toEqual({ writes: [relative, absolute], reveals });
    const other = treeItem(page, nameAt(1));
    await expect(other).not.toHaveAttribute("data-item-selected", "true");
    await copyTreePath(page, other, "相对路径");
    const expected = [relative, absolute, nameAt(1)];
    await expect.poll(read).toEqual({ writes: expected, reveals });
    await app.evaluate(({ clipboard }) => {
      (clipboard as typeof clipboard & { b09Fixture: { deny: boolean } }).b09Fixture.deny = true;
    });
    await page.evaluate(() => {
      (window as unknown as { b09Copy: { deny: boolean } }).b09Copy.deny = true;
    });
    await copyTreePath(page, other, "相对路径", true);
    await expect(page.getByText("路径未复制，请确认选区及剪贴板权限后重试。", { exact: true })).toBeVisible();
    expect(await read()).toEqual({ writes: expected, reveals });
    expect(readFileSync(path.join(vault, directory, "子.md"), "utf8")).toBe("合成子文件");
  } finally {
    await close();
  }
}

async function inviteTreeReader(desktop: Page, restricted: string) {
  const scope = { scopeId: "scope-bninecopy" };
  await call(
    desktop,
    "knowledge.sources.configure",
    {
      registration: { kind: "vault", path: restricted },
      expectedRevision: "r0",
      scope,
      permissions: { recall: true, evidence: true },
    },
    "b09-copy-origin",
  );
  const access = await createWebAccess(desktop, await startLocalHost(desktop), "B09 合成 Web 夹具");
  let { revision } = await call<{ revision: string }>(desktop, "knowledge.policy.read", {});
  const grant = async (enabled: boolean) => {
    const next = await call<{ revision: string }>(desktop, "knowledge.policy.update", {
      expectedRevision: revision,
      grants: enabled ? [{ subject: access.id, scope, purposes: ["recall", "evidence"] }] : [],
    });
    revision = next.revision;
  };
  await grant(true);
  const resources = { "knowledge.scopes": [scope.scopeId] };
  const preview = await call<{ revision: number; catalogRevision: string }>(desktop, "gateway.policy.preview", {
    resources,
  });
  await call(desktop, "gateway.policy.update", {
    resources,
    expectedRevision: preview.revision,
    catalogRevision: preview.catalogRevision,
  });
  await grant(false);
  return { link: access.link, grant };
}

test("B09 Web 无可信宿主根仅展示与复制真实相对路径，不调用系统定位，选区回查中撤权拒绝整批", async () => {
  test.setTimeout(120_000);
  const { page: desktop, vault, close } = await openApp();
  let browser: Browser | undefined;
  try {
    const control = "B09 Web 夹具.md";
    const restricted = "B09 Web 受限.md";
    writeFileSync(path.join(vault, control), "合成正文");
    writeFileSync(path.join(vault, restricted), "受限正文");
    await openTree(desktop);
    const access = await inviteTreeReader(desktop, restricted);
    // A real Chromium Web context does not need the desktop host's display.
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 1280, height: 840 }, locale: "zh-CN" });
    const web = await context.newPage();
    await connectWebWorkbench(web, access.link);
    await stubRendererCopy(web);
    await openModuleFromDrawer(web, "知识库");
    expect(await web.evaluate(() => typeof window.huhuHost)).toBe("undefined");
    const row = treeItem(web, control);
    const subject = treeItem(web, restricted);
    const writes = () => web.evaluate(() => (window as unknown as { b09Copy: { writes: string[] } }).b09Copy.writes);
    await expect(row).toBeVisible();
    await expect(subject).toHaveCount(0);
    await row.click({ button: "right" });
    await expect(web.getByRole("menuitem", { name: /系统文件管理器/ })).toHaveCount(0);
    const copy = web.getByRole("menuitem", { name: "复制路径", exact: true });
    await copy.focus();
    await copy.press("ArrowRight");
    await expect(web.getByRole("menuitem", { name: "完整路径", exact: true })).toHaveCount(0);
    await web.getByRole("menuitem", { name: "相对路径", exact: true }).press("Enter");
    await expect.poll(writes).toEqual([control]);
    await expect(web.getByText("已复制 1 项相对路径", { exact: true })).toBeVisible();

    const selectBoth = async () => {
      await row.click();
      await subject.click({ modifiers: ["ControlOrMeta"] });
      await expect(row).toHaveAttribute("data-item-selected", "true");
      await expect(subject).toHaveAttribute("data-item-selected", "true");
    };
    await access.grant(true);
    await expect(subject).toBeVisible();
    await selectBoth();
    await treeSettled(web);
    const copied = web.getByText(/^已复制 \d+ 项相对路径$/);
    await expect(copied).toHaveCount(0);

    // Hold the real authorized parent listing only. Fresh reads following the
    // policy change must reach the same Web session while this response waits.
    const release = Promise.withResolvers<void>();
    const pattern = "**/api/v1/call";
    let phase = "waiting";
    await web.route(pattern, async (route) => {
      const data = route.request().postDataJSON() as {
        capability?: string;
        input?: { dir?: string; purpose?: string };
      } | null;
      if (
        phase !== "waiting" ||
        data?.capability !== "vault.list" ||
        data.input?.dir !== "" ||
        data.input.purpose !== "workbench-files"
      )
        return route.continue();
      phase = "fetching";
      const response = await route.fetch();
      expect(await response.json()).toMatchObject({
        ok: true,
        data: {
          entries: expect.arrayContaining([
            expect.objectContaining({ path: control }),
            expect.objectContaining({ path: restricted }),
          ]),
        },
      });
      phase = "held";
      await release.promise;
      await route.fulfill({ response });
      phase = "delivered";
    });
    try {
      await copyTreePath(web, row, "相对路径", true);
      await expect.poll(() => phase).toBe("held");
      expect(await writes()).toEqual([control]);
      await access.grant(false);
      await expect(subject).toHaveCount(0);
      await expect(row).toBeVisible();
      const { entries } = await call<{ entries: { path: string }[] }>(web, "vault.list", {
        dir: "",
        includeProtected: false,
        purpose: "workbench-files",
      });
      const paths = entries.map((entry) => entry.path);
      expect(paths).toContain(control);
      expect(paths).not.toContain(restricted);
      release.resolve();
      await expect.poll(() => phase).toBe("delivered");
      await expect(web.getByText("路径未复制，请确认选区及剪贴板权限后重试。", { exact: true })).toBeVisible();
      await expect(copied).toHaveCount(0);
      await expect(subject).toHaveCount(0);
      expect(await writes()).toEqual([control]);
    } finally {
      release.resolve();
      await web.unroute(pattern);
    }
    await access.grant(true);
    await expect(subject).toBeVisible();
    await expect(subject).not.toHaveAttribute("data-item-selected", "true");
    await expect(copied).toHaveCount(0);
    expect(await writes()).toEqual([control]);
    await selectBoth();
    await copyTreePath(web, row, "相对路径", true);
    await expect(web.getByText("已复制 2 项相对路径", { exact: true })).toBeVisible();
    const result = await writes();
    expect(result).toHaveLength(2);
    expect(result[0]).toBe(control);
    expect(result[1]!.split("\n").sort()).toEqual([control, restricted].sort());
    expect(readFileSync(path.join(vault, control), "utf8")).toBe("合成正文");
    expect(readFileSync(path.join(vault, restricted), "utf8")).toBe("受限正文");
  } finally {
    await browser?.close();
    await close();
  }
});

test("B06 根技能目录与普通文本可复制实际授权父子选区，移走一项拒绝整批", async () => {
  const { app, page, vault, close } = await openOwnedApp();
  const folder = ".agents/B06-personal";
  const file = folder + "/B06-SKILL.md";
  try {
    mkdirSync(path.join(vault, folder), { recursive: true });
    writeFileSync(path.join(vault, file), "合成技能原文");
    await app.evaluate(({ clipboard }) => {
      const fixture = { writes: [] as string[] };
      (clipboard as typeof clipboard & { b06Fixture: typeof fixture }).b06Fixture = fixture;
      clipboard.writeText = async (text: string) => {
        fixture.writes.push(text);
      };
    });
    await stubRendererCopy(page);
    const read = async () => {
      const native = await app.evaluate(
        ({ clipboard }) => (clipboard as typeof clipboard & { b06Fixture: { writes: string[] } }).b06Fixture.writes,
      );
      const renderer = await page.evaluate(
        () => (window as unknown as { b09Copy: { writes: string[] } }).b09Copy.writes,
      );
      return [...native, ...renderer];
    };
    await openTree(page);
    await treeSettled(page);
    // The sticky ancestor mirrors selection but is not a second tree item.
    const row = (relative: string) =>
      page.getByTestId("notes-resource-tree").locator(`[role="treeitem"][data-item-path="${relative}"]`);
    await row(".agents/").click();
    const parent = row(folder + "/");
    await parent.click();
    const child = row(file);
    await expect(parent).toHaveAttribute("data-item-selected", "true");
    await child.click({ modifiers: ["ControlOrMeta"] });
    await expect(parent).toHaveAttribute("data-item-selected", "true");
    await expect(child).toHaveAttribute("data-item-selected", "true");
    const relative = [folder, file].join("\n");
    const absolute = [folder, file].map((p) => path.join(realpathSync(vault), ...p.split("/"))).join("\n");
    await copyTreePath(page, child, "相对路径", true);
    await expect.poll(read).toEqual([relative]);
    await expect(page.getByText("已复制 2 项相对路径", { exact: true })).toBeVisible();
    await copyTreePath(page, child, "完整路径");
    await expect.poll(read).toEqual([relative, absolute]);
    await child.click({ button: "right" });
    await expect(
      page.getByRole("menuitem", {
        name: "重命名：受保护的技能资源，可在工作台受控查看和复制路径；普通文件操作受限",
        exact: true,
      }),
    ).toBeDisabled();
    const copy = page.getByRole("menuitem", { name: "复制路径", exact: true });
    await copy.focus();
    await copy.press("ArrowRight");
    const choice = page.getByRole("menuitem", { name: "相对路径", exact: true });
    await expect(choice).toBeVisible();
    renameSync(path.join(vault, file), path.join(vault, folder, "已移走.md"));
    await choice.press("Enter");
    await expect(page.getByText("路径未复制，请确认选区及剪贴板权限后重试。", { exact: true })).toBeVisible();
    expect(await read()).toEqual([relative, absolute]);
    expect(readFileSync(path.join(vault, folder, "已移走.md"), "utf8")).toBe("合成技能原文");
  } finally {
    await close();
  }
});

test("B09 配对诊断：已稳定可命中的真实中段控制键点击与五项路径复制", async () => {
  test.setTimeout(120_000);
  const { app, page, vault, close } = await openOwnedApp();
  try {
    const directory = "B09-父目录";
    mkdirSync(path.join(vault, directory));
    writeFileSync(path.join(vault, directory, "子.md"), "合成子文件");
    // A viewport-size-dependent overscan can render all 45 old fixture rows.
    // Keep the five logical selections, but force genuinely disjoint windows.
    const syntheticCount = 165;
    const nameAt = (index: number) => `B09-选-${String(index).padStart(3, "0")}.md`;
    for (let i = 0; i < syntheticCount; i++) writeFileSync(path.join(vault, nameAt(i)), "合成正文");
    await app.evaluate(({ BrowserWindow, clipboard, shell }) => {
      BrowserWindow.getAllWindows()[0]!.setContentSize(1000, 720);
      const fixture = { writes: [] as string[], reveals: [] as string[], deny: false };
      (clipboard as typeof clipboard & { b09Fixture: typeof fixture }).b09Fixture = fixture;
      clipboard.writeText = async (text: string) => {
        if (fixture.deny) throw new Error("fixture denied");
        fixture.writes.push(text);
      };
      shell.showItemInFolder = (target: string) => {
        fixture.reveals.push(target);
      };
    });
    await stubRendererCopy(page);
    const read = async () => {
      const native = await app.evaluate(
        ({ clipboard }) =>
          (clipboard as typeof clipboard & { b09Fixture: { writes: string[]; reveals: string[]; deny: boolean } })
            .b09Fixture,
      );
      const web = await page.evaluate(() => (window as unknown as { b09Copy: { writes: string[] } }).b09Copy.writes);
      return { writes: [...native.writes, ...web], reveals: native.reveals };
    };
    await openTree(page);
    await treeSettled(page);
    const tree = page.getByTestId("notes-resource-tree");
    const scroll = tree.locator("[data-file-tree-virtualized-scroll]");
    const folder = treeFolder(page, directory);
    await folder.click();
    const child = treeItem(page, "子.md");
    await expect(child).toBeVisible();
    // The real lazy child listing does not discard its selected folder.
    await expect(folder).toHaveAttribute("data-item-selected", "true");
    await child.click({ modifiers: ["ControlOrMeta"] });
    await expect(folder).toHaveAttribute("data-item-selected", "true");
    await expect(child).toHaveAttribute("data-item-selected", "true");
    const reach = async (target: Locator, delta: number) => {
      for (let i = 0; i < 40 && !(await target.isVisible()); i++) {
        await scroll.hover();
        const before = await scroll.evaluate((el) => el.scrollTop);
        await page.mouse.wheel(0, delta);
        await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).not.toBe(before);
      }
      await expect(target).toBeVisible();
      await target.scrollIntoViewIfNeeded();
      await expect(target).toBeInViewport({ ratio: 1 });
    };
    const last = treeItem(page, nameAt(syntheticCount - 1));
    await reach(last, 310);
    await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect.poll(() => tree.locator('[data-item-path^="B09-选-"]').count()).toBeLessThan(syntheticCount);
    // The pinned tree keeps exactly its focused item parked outside the virtual flow.
    // Parked focus is not a mounted result in the new scroll window.
    await expect(child.and(tree.locator(':not([data-item-parked="true"][data-item-focused="true"])'))).toHaveCount(0);
    await last.click({ modifiers: ["ControlOrMeta"] });
    await expect(last).toHaveAttribute("data-item-selected", "true");
    await expect(child).toHaveCount(0); // after focus handoff even the parked physical row is gone
    const middle = treeItem(page, nameAt(82));
    await reach(middle, -280);
    type Hit = { x: number; y: number; scrollTop: number };
    let stableHitObserved = false;
    let mouseGestureIssued = false;
    let middleSelected = false;
    let scrollUnchanged = false;
    let fiveCopied = false;
    // Distinct fixture/control, not the original case. No fixed delay, automatic
    // retry of the click, editor injection, or replacement of native selection.
    // The condition is a genuinely hittable row in a committed, non-scrolling
    // window; the one raw physical mouse gesture avoids locator action scrolling.
    const hit = () =>
      tree.evaluate((container, expected): Hit | null => {
        const root =
          Array.from(container.querySelectorAll("*"))
            .map((element) => element.shadowRoot)
            .find((candidate) => candidate?.querySelector("[data-file-tree-virtualized-scroll]")) ?? null;
        if (!root) return null;
        const matches = Array.from(root.querySelectorAll<HTMLElement>("[data-item-path]")).filter(
          (row) => row.dataset.itemPath === expected && row.dataset.itemParked !== "true",
        );
        const element = matches.length === 1 ? matches[0] : null;
        if (!element?.isConnected) return null;
        const viewport = root.querySelector<HTMLElement>("[data-file-tree-virtualized-scroll]");
        const list = root.querySelector<HTMLElement>("[data-file-tree-virtualized-list]");
        const treeRoot = root.querySelector<HTMLElement>("[data-file-tree-virtualized-root]");
        if (!viewport || !list || !treeRoot || !list.contains(element)) return null;
        if (list.hasAttribute("data-is-scrolling") || treeRoot.hasAttribute("data-is-scrolling")) return null;
        const b = element.getBoundingClientRect();
        const v = viewport.getBoundingClientRect();
        if (
          b.width <= 0 ||
          b.height <= 0 ||
          b.left < v.left ||
          b.right > v.right ||
          b.top < v.top ||
          b.bottom > v.bottom
        )
          return null;
        const x = b.left + b.width / 2;
        const y = b.top + b.height / 2;
        const actual = root.elementFromPoint(x, y);
        if (!actual || actual.closest("[data-item-path]") !== element || document.elementFromPoint(x, y) !== root.host)
          return null;
        return { x, y, scrollTop: viewport.scrollTop };
      }, nameAt(82));
    try {
      // Stable readiness is bounded and only observed. Then read the coordinates
      // once more; if ownership changes, this distinct control fails, no retry click.
      await expect.poll(async () => Boolean(await hit()), { timeout: 5_000 }).toBe(true);
      const point = await hit();
      expect(point).not.toBeNull();
      if (!point) throw new Error("B09 stable hit was lost");
      stableHitObserved = true;
      const modifier = process.platform === "darwin" ? "Meta" : "Control";
      await page.keyboard.down(modifier);
      try {
        mouseGestureIssued = true;
        await page.mouse.click(point.x, point.y);
      } finally {
        await page.keyboard.up(modifier);
      }
      await expect(middle).toHaveAttribute("data-item-selected", "true");
      middleSelected = true;
      await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBe(point.scrollTop);
      scrollUnchanged = true;
      const first = treeItem(page, nameAt(0));
      await reach(first, -280);
      await first.click({ modifiers: ["ControlOrMeta"] });
      await expect(first).toHaveAttribute("data-item-selected", "true");
      await expect(last).toHaveCount(0);
      const selected = [directory, directory + "/子.md", nameAt(0), nameAt(82), nameAt(syntheticCount - 1)];
      await copyTreePath(page, first, "相对路径");
      await expect.poll(read).toEqual({ writes: [selected.join("\n")], reveals: [] });
      await expect(page.getByText("已复制 5 项相对路径", { exact: true })).toBeVisible();
      fiveCopied = true;
    } finally {
      try {
        await test.info().attach("B09-stable-hit-control", {
          contentType: "application/json",
          body: Buffer.from(
            JSON.stringify({
              protocol: 1,
              stableHitObserved,
              mouseGestureIssued,
              middleSelected,
              scrollUnchanged,
              fiveCopied,
            }),
          ),
        });
      } catch {
        /* independent optional observation, not an assertion */
      }
    }
  } finally {
    await close();
  }
});
