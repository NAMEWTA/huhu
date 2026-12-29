import type { DisplayRulePreferences, VaultListOutput } from "../../../packages/contracts/src/index.js";
import { chromium, expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeFolder, treeItem } from "../helpers/tree.js";
import {
  expectWorkbenchAppearance,
  setWorkbenchAppearance,
  workbenchAppearanceSamples,
  type AppearanceSample,
} from "../helpers/workbench-appearance-matrix.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "./session-slow-bridge.js";

test.use({ actionTimeout: 12_000, trace: "off", video: "off", screenshot: "off" });

const folder = "00-文件树长中文目录用于核对多选时路径没有被截断";
const note = "01-这份材料使用很长的中文名字来检查触控菜单和真实复制结果.md";
const hidden = "02-暂时隐藏的材料.md";
const photo = "03-合成静态图片.svg";
const script = "04-只展示元信息的测试文件.cmd";
const rule = "/" + folder + "/" + hidden;
const tag = "合成材料";
const tags = Array.from({ length: 60 }, (_, i) => "材料标签-" + String(i).padStart(2, "0"));
const files = new Map([
  [folder + "/" + note, `---\ntags: [${tag}, ${tags.join(", ")}]\n---\n\n材料正文`],
  [folder + "/" + hidden, "---\ntags: [" + tag + "]\n---\n\n隐藏正文"],
  [
    photo,
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#173644"/></svg>',
  ],
  [script, "rem metadata fixture only\r\n"],
  [".agents-extra/普通.md", "同前缀的普通文件"],
  [".agents/fixture-user/SKILL.md", "仅限本机的合成技能"],
]);
type Evidence = Record<string, unknown>;

async function target(control: Locator, label: string, evidence: Evidence) {
  await control.scrollIntoViewIfNeeded();
  await expect
    .poll(
      async () => {
        const value = await control.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          // The file tree renders inside an open shadow root.
          const root = node.getRootNode();
          const surface = root instanceof ShadowRoot ? root : document;
          const hit = surface.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return {
            parent: node.parentElement!.getBoundingClientRect().toJSON(),
            control: rect.toJSON(),
            hit: node.contains(hit),
            hitTag: hit?.localName,
            hitRole: hit?.getAttribute("role"),
            hitDialog: Boolean(hit?.closest("dialog[open]")),
            ownerDialog: Boolean(node.closest("dialog[open]")),
            modal: Boolean(document.querySelector("dialog:modal")),
            pageOverflow: document.documentElement.scrollWidth - innerWidth,
          };
        });
        evidence[label] = value;
        return value.hit && value.pageOverflow <= 2;
      },
      { message: label },
    )
    .toBe(true);
  const visibility = await control.evaluate(
    (node) =>
      new Promise<{ ratio: number; snapped: boolean; top: number; observedTop: number; visibleTop: number }>(
        (resolve) => {
          const observer = new IntersectionObserver(([entry]) => {
            if (!entry) return;
            observer.disconnect();
            const { boundingClientRect: observed, intersectionRect: visible } = entry;
            const rect = node.getBoundingClientRect();
            // Chromium can snap the shadow tree row to a whole pixel while the
            // clip still starts at the exact fractional top of its container.
            const snapped =
              node.getAttribute("role") === "treeitem" &&
              rect.top === node.parentElement!.getBoundingClientRect().top &&
              rect.top === visible.top &&
              observed.top === Math.round(rect.top) &&
              visible.top > observed.top &&
              visible.top - observed.top <= 0.5 &&
              visible.width === observed.width &&
              visible.bottom === observed.bottom;
            resolve({
              ratio: entry.intersectionRatio,
              snapped,
              top: rect.top,
              observedTop: observed.top,
              visibleTop: visible.top,
            });
          });
          observer.observe(node);
        },
      ),
  );
  evidence[label + "可见"] = visibility;
  if (!visibility.snapped) await expect(control, label).toBeInViewport({ ratio: 0.99 });
  return control;
}

async function tap(control: Locator, label: string, evidence: Evidence) {
  await target(control, label, evidence);
  await control.tap();
}

async function panel(container: Locator, label: string, evidence: Evidence) {
  await expect(container).toBeVisible();
  const value = await container.evaluate((el) => ({
    parent: el.parentElement!.getBoundingClientRect().toJSON(),
    rect: el.getBoundingClientRect().toJSON(),
    overflow: el.scrollWidth - el.clientWidth,
    scrollTop: el.scrollTop,
  }));
  evidence[label] = value;
  expect(value.overflow, label).toBeLessThanOrEqual(2);
  return value;
}

async function inspectRules(page: Page, evidence: Evidence) {
  const entry = page.getByTestId("settings-nav-notes").filter({ visible: true });
  if (!(await entry.isVisible())) await page.getByTestId("section-nav-button").tap();
  await entry.tap();
  await expect(page.getByTestId("section-nav-drawer")).toBeHidden();
  const input = page.getByTestId("notes-display-rules-text");
  await expect(input).toHaveValue(rule);
  await tap(input, "规则输入", evidence);
  await expect(input).toBeFocused();
  await input.fill(rule + "\n# 取消这行临时草稿");
  await expect(page.getByTestId("notes-display-rules-save")).toBeEnabled();
  await panel(page.getByTestId("notes-display-rules"), "显示规则", evidence);
  await tap(page.getByTestId("notes-display-rules-cancel"), "取消草稿", evidence);
  await expect(input).toHaveValue(rule);
  await expect(page.getByTestId("notes-display-rules-save")).toBeDisabled();
}

async function showTree(page: Page) {
  const tree = page.getByTestId("notes-explorer-tree").filter({ visible: true });
  const open = page.getByRole("button", { name: "笔记列表", exact: true });
  await expect(tree.or(open).first()).toBeVisible();
  if (await open.isVisible()) {
    if ((await open.getAttribute("aria-expanded")) !== "true") await open.tap();
    await expect(page.getByRole("dialog", { name: "笔记列表", exact: true })).toBeVisible();
  }
  await expect(tree).toBeVisible();
  return tree;
}

async function inspectTree(page: Page, evidence: Evidence) {
  const tree = await showTree(page);
  const parent = treeFolder(page, folder);
  const child = treeItem(page, note);
  const excluded = treeItem(page, hidden);
  const skill = page.getByTestId("notes-resource-tree").locator('[data-item-path=".agents/"]');
  // The tree filters ordinary dot directories. Verify the authorization
  // distinction before that filter, at the real Web listing entry point.
  const listing = await call<VaultListOutput>(page, "vault.list", { dir: "", purpose: "workbench-files" });
  const paths = listing.entries.map((entry) => entry.path);
  expect(paths).toContain(".agents-extra");
  expect(paths).not.toContain(".agents");
  await expect(treeFolder(page, ".agents-extra")).toHaveCount(0);
  await expect(skill).toHaveCount(0);
  await expect(parent).toBeVisible();
  if ((await parent.getAttribute("aria-expanded")) === "true") await parent.tap();
  await tap(parent, "长目录", evidence);
  await expect(child).toBeVisible();
  await expect(excluded).toHaveCount(0);
  const show = page.getByTestId("notes-hidden-toggle");
  await tap(show, "暂显", evidence);
  await expect(excluded).toBeVisible();
  await expect(skill).toHaveCount(0);
  await show.tap();
  await expect(excluded).toHaveCount(0);

  const trigger = page.getByTestId("notes-section-tags");
  const picker = page.getByRole("dialog", { name: "标签筛选", exact: true });
  const before = await panel(tree, "标签关闭时的树", evidence);
  await tap(trigger, "底部标签", evidence);
  await expect(picker.getByRole("button", { name: tags.at(-1)!, exact: true })).toBeVisible();
  const last = picker.getByTestId("notes-tags-full-view");
  await target(last, "完整标签视图", evidence);
  await expect(picker).toBeInViewport({ ratio: 0.99 });
  expect((await panel(picker, "标签列表", evidence)).scrollTop).toBeGreaterThan(0);
  const after = await panel(tree, "标签打开时的树", evidence);
  expect(Math.abs(before.rect.height - after.rect.height)).toBeLessThanOrEqual(1);
  await tap(picker.getByRole("button", { name: tag, exact: true }), "精确标签", evidence);
  await expect(picker).toBeHidden();
  await expect(trigger).toHaveAccessibleName("标签列表 · " + tag);
  await expect(child).toBeVisible();
  await expect(treeItem(page, photo)).toHaveCount(0);
  await trigger.press("Enter");
  await expect(picker.getByRole("button", { name: tag, exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await tap(page.getByRole("button", { name: "清除标签", exact: true }), "清除标签", evidence);
  await expect(trigger).toBeFocused();
  await expect(treeItem(page, photo)).toBeVisible();
  await expect(excluded).toHaveCount(0);

  // Reselect the parent after changing the filter. A modified click extends
  // selection without navigating out of the narrow file drawer.
  await expect(parent).toHaveAttribute("aria-expanded", "true");
  await parent.tap();
  await expect(parent).toHaveAttribute("aria-expanded", "false");
  await parent.tap();
  await target(child, "长文件名", evidence);
  await child.click({ modifiers: ["ControlOrMeta"] });
  await expect(parent).toHaveAttribute("data-item-selected", "true");
  await expect(child).toHaveAttribute("data-item-selected", "true");
  await child.press("Shift+F10");
  const item = (name: string) => page.getByRole("menuitem", { name, exact: true });
  const copy = await target(item("复制路径"), "复制路径", evidence);
  const drawer = page.getByRole("dialog", { name: "笔记列表", exact: true });
  if (await drawer.isVisible())
    await expect(drawer.getByRole("menuitem", { name: "复制路径", exact: true })).toBeVisible();
  await expect(page.getByRole("menu").first()).toBeInViewport({ ratio: 0.99 });
  await expect(page.getByRole("menuitem", { name: /系统文件管理器/ })).toHaveCount(0);
  await copy.press("ArrowRight");
  const relative = await target(item("相对路径"), "相对路径", evidence);
  await expect(item("完整路径")).toHaveCount(0);
  await relative.tap();
  await expect(page.getByText("已复制 2 项相对路径", { exact: true })).toBeVisible();
}

async function inspectViewer(page: Page, sample: AppearanceSample, evidence: Evidence) {
  await tap(treeItem(page, photo), "图片行", evidence);
  const dialog = page.getByTestId("notes-image-viewer");
  const image = dialog.getByTestId("file-image");
  const info = dialog.getByTestId("notes-image-info");
  const surface = dialog.getByTestId("notes-image-surface");
  await expect(surface).toBeFocused();
  await expect
    .poll(() => image.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]))
    .toEqual([1200, 900]);
  if (sample.width <= 680) {
    await expect(info).not.toHaveAttribute("open", /.*/);
    await tap(info.locator("summary"), "展开信息", evidence);
  }
  await expect(info).toHaveAttribute("open", "");
  await expect(info).toContainText(photo);
  await expect(info).toContainText("1,200 × 900 px");
  await panel(dialog, "图片详情", evidence);
  const picture = await panel(surface, "图片区域", evidence);
  const aside = await panel(dialog.getByTestId("notes-image-aside"), "信息区域", evidence);
  expect(picture.rect.height).toBeGreaterThan(0);
  if (sample.width <= 680) expect(aside.rect.top).toBeGreaterThanOrEqual(picture.rect.bottom - 1);
  else expect(aside.rect.left).toBeGreaterThanOrEqual(picture.rect.right - 1);

  const action = (name: string) => dialog.getByRole("button", { name, exact: true });
  await tap(action("查看原图"), "原图", evidence);
  await expect(surface).toHaveAttribute("data-original", "true");
  await expect.poll(() => image.evaluate((el) => [el.clientWidth, el.clientHeight])).toEqual([1200, 900]);
  await tap(action("适应窗口"), "适应窗口", evidence);
  await expect(surface).not.toHaveAttribute("data-original", /.*/);
  await expect(surface).toHaveJSProperty("scrollLeft", 0);
  await tap(action("返回图片目录"), "返回目录", evidence);
  const thumb = page.locator('[data-image-tile][data-image-path="' + photo + '"]');
  await expect(thumb).toBeFocused();
  await target(thumb, "目录焦点", evidence);

  await showTree(page);
  await tap(treeItem(page, script), "脚本行", evidence);
  const unknown = page.getByTestId("file-unknown").filter({ visible: true });
  await expect(unknown).toContainText(script);
  await panel(unknown, "无预览", evidence);
  await expect(page.getByTestId("file-open-external")).toHaveCount(0);
  const copy = unknown.getByRole("button", { name: "复制相对路径", exact: true });
  await expect(copy).toHaveCount(1);
  await tap(copy, "无预览复制", evidence);
}

// Keep synthetic paths off the system clipboard. Both real Web writers are observed.
async function observeCopies(page: Page) {
  const writes = await page.evaluateHandle(() => {
    const values: string[] = [];
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          values.push(text);
        },
        write: async (items: ClipboardItem[]) => {
          values.push(await (await items[0]!.getType("text/plain")).text());
        },
      },
    });
    return values;
  });
  return () => writes.jsonValue();
}

test("B06–B10 受邀 Web 八组外观下触控文件树、规则、标签、多选与附件", async () => {
  test.setTimeout(240_000);
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (vault) => {
      for (const [name, body] of files) {
        const path = join(vault, name);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, body, { flag: "wx" });
      }
    }),
  );
  let browser: Browser | undefined;
  try {
    await engineReady(desktop.page);
    const read = () => call<DisplayRulePreferences>(desktop.page, "notes.hidden.get", {});
    await call(desktop.page, "notes.hidden.set", {
      kind: "displayRules",
      expectedVersion: (await read()).version,
      displayIgnore: rule,
    });
    const stored = await read();
    expect(stored.displayIgnore).toBe(rule);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "文件树外观");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ locale: "zh-CN", hasTouch: true, viewport: { width: 1440, height: 900 } });
    await connectWebWorkbench(page, access.link);
    expect(await page.evaluate(() => navigator.maxTouchPoints)).toBeGreaterThan(0);
    const copies = await observeCopies(page);
    const expected: string[] = [];
    for (const sample of workbenchAppearanceSamples) {
      const { theme, mode, width, height, density, fontSize } = sample;
      await test.step(`${theme} ${mode} ${width}×${height} ${density} ${fontSize}px`, async () => {
        const evidence: Evidence = { sample };
        try {
          await setWorkbenchAppearance(page, sample);
          await expectWorkbenchAppearance(page, sample);
          await inspectRules(page, evidence);
          await openModuleFromDrawer(page, "知识库");
          await expect(page.getByTestId("notes-module")).toBeVisible();
          await expectWorkbenchAppearance(page, sample);
          await inspectTree(page, evidence);
          expected.push([folder, folder + "/" + note].join("\n"));
          await expect.poll(copies).toEqual(expected);
          evidence.multiSelectionCopied = true;
          await inspectViewer(page, sample, evidence);
          expected.push(script);
          await expect.poll(copies).toEqual(expected);
          expect(await read()).toEqual(stored);
          for (const [name, body] of files) expect(readFileSync(join(desktop.vault, name), "utf8")).toBe(body);
          evidence.filesAndRulesUnchanged = true;
        } finally {
          await test.info().attach(`vault-files-${theme}-${mode}.json`, {
            body: JSON.stringify(evidence),
            contentType: "application/json",
          });
        }
      });
    }
  } finally {
    await browser?.close();
    await desktop.close();
  }
});
