import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { rmTree, root, testEnv } from "../helpers/launch.js";
import { treeItem } from "../helpers/tree.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

async function expectLaunchMenu(page: Page, trigger: string, label: string) {
  const menu = page.getByRole("menu", { name: label });
  const geometry = await menu.evaluate((surface, id) => {
    const opener = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect();
    const item = surface.querySelector<HTMLElement>('[role="menuitem"]')!;
    // The inner surface scales on entry. The positioning layer stays at its final size.
    const layer = surface.closest(".hu-anchored-popover")!;
    const box = layer.getBoundingClientRect();
    const style = getComputedStyle(surface);
    return {
      display: style.display,
      overflow: style.overflowY,
      position: getComputedStyle(layer).position,
      itemDisplay: getComputedStyle(item).display,
      itemHeight: item.offsetHeight,
      width: box.width,
      gap: Math.max(box.top - opener.bottom, opener.top - box.bottom),
      overlap: Math.min(box.right, opener.right) - Math.max(box.left, opener.left),
      inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
    };
  }, trigger);
  expect(geometry).toMatchObject({
    display: "grid",
    overflow: "auto",
    position: "fixed",
    itemDisplay: "flex",
    inside: true,
  });
  expect(geometry.itemHeight).toBeGreaterThanOrEqual(32);
  expect(Math.abs(geometry.width - 228)).toBeLessThan(2);
  expect(Math.abs(geometry.gap - 5)).toBeLessThan(2);
  expect(geometry.overlap).toBeGreaterThan(0);
  return menu;
}

test("A17 受管示例首次不选目录，重启和继续保留内容，新副本与失败重试均不覆盖", async () => {
  test.setTimeout(240_000);
  const home = mkdtempSync(path.join(tmpdir(), "huhu-example-"));
  const profile = path.join(home, "private-profile");
  const busy = path.join(home, "busy");
  const target = path.join(home, "saved");
  const filename = "欢迎使用 HUHU.md";
  const marker = "受管示例写入验证";
  const content = (dir: string) => readFileSync(path.join(dir, filename), "utf8");
  const identity = (dir: string) => JSON.parse(readFileSync(path.join(dir, ".huhu/vault.json"), "utf8")).id;
  const current = (page: Page) => page.evaluate(async () => (await window.huhuHost.vault.state()).path);
  const env = { ...testEnv() } as Record<string, string>;
  delete env["HUHU_VAULT"];
  let app: ElectronApplication | undefined;
  async function launch() {
    await app?.close();
    app = await electron.launch({ args: [root, "--no-sandbox", "--user-data-dir=" + profile], env });
    await app.evaluate(({ dialog }) => {
      dialog.showOpenDialog = (async () => {
        throw new Error("unexpected directory picker");
      }) as typeof dialog.showOpenDialog;
    });
    return app.firstWindow();
  }
  async function closeVault(page: Page) {
    await page.getByTestId("vault-name").click();
    await page.getByTestId("vault-close").click();
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 30000 });
  }
  async function save(page: Page, dest: string) {
    await app!.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [folder] })) as typeof dialog.showOpenDialog;
    }, dest);
    await page.getByTestId("vault-name").click();
    await page.getByTestId("vault-demo-save").click();
    const modal = page.getByTestId("svault-switch-dialog");
    await expect(modal).toContainText(dest);
    await modal.getByTestId("svault-switch-confirm").click();
  }

  try {
    mkdirSync(busy);
    mkdirSync(target);
    writeFileSync(path.join(busy, "保留.txt"), "原内容");
    let page = await launch();
    await expect(page.getByTestId("vault-demo")).toBeVisible({ timeout: 30000 });
    await expect(page.locator(".shell-launch-highlights li")).toHaveCount(3);
    await page.getByTestId("vault-preview").click();
    const preview = await expectLaunchMenu(page, "vault-preview", "预览启动页主题");
    const themes = preview.getByRole("menuitem");
    await expect(themes).toHaveCount(8);
    await themes.last().click();
    await expect(page.getByTestId("vault-launch")).toHaveAttribute("data-mode", "dark");
    const more = page.getByTestId("vault-demo-more");
    await more.press("Enter");
    const options = await expectLaunchMenu(page, "vault-demo-more", "更多示例选项");
    await expect(options.getByTestId("vault-demo-folder")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(options).toBeHidden();
    await expect(more).toBeFocused();
    await expect(page.locator('link[data-huhu-style-slot="55"]')).toHaveCount(0);
    const displayed = await page.getByTestId("vault-demo-path").innerText();
    await page.getByTestId("vault-demo").click();
    await engineReady(page);
    const first = (await current(page))!;
    expect(path.relative(profile, first).startsWith("..")).toBe(false);
    expect(displayed).toContain(first);
    await expect(page.getByTestId("vault-name")).toContainText("示例模式");
    await page.getByTestId("rail-module-notes").click();
    await treeItem(page, filename).click();
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror[contenteditable=true]").first();
    await expect(editor).toBeVisible({ timeout: 30000 });
    await editor.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText(marker);
    await expect.poll(() => content(first), { timeout: 15000 }).toContain(marker);
    page = await launch();
    await engineReady(page);
    expect(await current(page)).toBe(first);
    expect(content(first)).toContain(marker);
    await closeVault(page);
    await page.getByTestId("vault-demo").click();
    await page.getByTestId("vault-demo-resume").click();
    await engineReady(page);
    expect(await current(page)).toBe(first);
    await save(page, busy);
    const modal = page.getByTestId("svault-switch-dialog");
    await expect(modal).toContainText("必须为空");
    await modal.getByRole("button", { name: "取消", exact: true }).click();
    expect(await current(page)).toBe(first);
    expect(content(first)).toContain(marker);
    expect(readdirSync(busy)).toEqual(["保留.txt"]);
    await closeVault(page);
    await page.getByTestId("vault-demo").click();
    await page.getByTestId("vault-demo-new").click();
    await engineReady(page);
    const other = (await current(page))!;
    expect(other).toBe(first + " 2");
    expect(identity(other)).not.toBe(identity(first));
    expect(content(other)).not.toContain(marker);
    await closeVault(page);
    await page
      .getByTestId("vault-recent")
      .filter({ hasText: path.basename(first) })
      .last()
      .click();
    await engineReady(page);
    expect(await current(page)).toBe(first);
    await save(page, target);
    await expect.poll(() => current(page), { timeout: 45000 }).toBe(target);
    await expect(page.getByTestId("vault-name")).not.toContainText("示例模式");
    expect(identity(target)).not.toBe(identity(first));
    expect(content(target)).toContain(marker);
    expect(content(first)).toContain(marker);
    await closeVault(page);
    page = await launch();
    await expect(page.getByTestId("vault-launch")).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId("vault-recent")).toHaveCount(0);
  } finally {
    await app?.close();
    rmTree(home);
  }
});
