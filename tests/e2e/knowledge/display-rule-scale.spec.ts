import { expect, test, type Page, type Response } from "@playwright/test";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CapabilityResult, VaultListInput, VaultListOutput } from "../../../packages/contracts/src/index.js";
import { initGraphRepository, runGraphGit } from "../../../packages/ui/test/commit-graph-fixture.js";
import { openRestartableOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { treeFolder, treeItem, treeSettled } from "../helpers/tree.js";
import { call } from "./session-slow-bridge.js";

const directory = "B07-scale";
const names = Array.from(
  { length: 10_000 },
  (_, i) => "item-" + String(i).padStart(4, "0") + (i % 100 === 49 ? ".TXT" : ".txt"),
);
const paths = names.map((name) => directory + "/" + name);
const rules = Array.from({ length: 100 }, (_, i) => {
  const prefix = "/" + directory + "/item-" + String(i).padStart(2, "0");
  return [prefix + "[0-4]?.txt", "!" + prefix + "00.txt"];
})
  .flat()
  .join("\n");

// The mirror only needs names. These rules match ordinary files, with no
// directory-only patterns. Keep .gitignore and .git outside the actual Vault.
function gitProjection() {
  const mirror = mkdtempSync(join(tmpdir(), "huhu-display-mirror-"));
  try {
    initGraphRepository(mirror);
    mkdirSync(join(mirror, directory));
    writeFileSync(join(mirror, ".gitignore"), rules);
    const ignored = new Set(
      runGraphGit(
        mirror,
        [
          "-c",
          "core.ignorecase=false",
          "-c",
          "core.excludesFile=/dev/null",
          "check-ignore",
          "--no-index",
          "-z",
          "--stdin",
        ],
        paths.join("\0") + "\0",
      )
        .split("\0")
        .filter(Boolean),
    );
    // Every block hides 01..48. Ordered negation brings back 00, and
    // case-sensitive matching leaves 49.TXT alone, including on NTFS.
    const visible = paths.filter((path) => !ignored.has(path));
    expect(visible).toEqual(paths.filter((_, i) => i % 100 === 0 || i % 100 >= 49));
    return visible;
  } finally {
    rmSync(mirror, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

// Observe the tree's own desktop calls. No second list client, response rewrite
// or direct access to the renderer's internal cache.
async function readTreePages(page: Page, action: () => Promise<void>) {
  const receipts: { input: VaultListInput; response: Response }[] = [];
  const observe = (response: Response) => {
    const request = response.request();
    if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
    const { capability, input } = request.postDataJSON() as { capability: string; input?: VaultListInput };
    if (capability !== "vault.list" || input?.purpose !== "workbench-files" || input.dir !== directory) return;
    if (!input.cursor) receipts.length = 0;
    receipts.push({ input, response });
  };
  page.on("response", observe);
  try {
    await action();
    await expect.poll(() => receipts.length, { timeout: 60_000 }).toBe(5);
    let cursor: string | undefined;
    const listed: string[] = [];
    const sizes: number[] = [];
    for (const { input, response } of receipts.slice()) {
      expect(input.limit).toBe(2_000);
      expect(input.includeProtected).toBe(false);
      expect(input.cursor).toBe(cursor);
      const result = (await response.json()) as CapabilityResult<VaultListOutput>;
      if (!result.ok) throw new Error("工作台未能列出合成目录");
      const { entries, nextCursor, counts, total } = result.data;
      expect(entries.every((entry) => entry.kind === "file" && !entry.protected)).toBe(true);
      sizes.push(entries.length);
      listed.push(...entries.map(({ path }) => path));
      cursor = nextCursor;
      if (sizes.length < 5) expect(cursor).toBeTruthy();
      else {
        expect(cursor).toBeUndefined();
        expect(total).toBe(paths.length);
        expect(counts).toEqual({ files: paths.length, dirs: 0 });
      }
    }
    expect(sizes).toEqual([2000, 2000, 2000, 2000, 2000]);
    expect(listed).toEqual(paths);
    return sizes;
  } finally {
    page.off("response", observe);
  }
}

async function checkProjection(page: Page, expected: string[], action: () => Promise<void>) {
  const start = performance.now();
  const sizes = await readTreePages(page, action);
  const folder = treeFolder(page, directory);
  await expect(folder).toHaveAttribute("aria-expanded", "true");
  await expect(folder).toHaveAttribute("aria-description", expected.length + " 个文件（含子目录）", {
    timeout: 30_000,
  });
  await expect(treeItem(page, names[0]!)).toBeVisible();
  await expect(treeItem(page, names[1]!)).toHaveCount(expected.includes(paths[1]!) ? 1 : 0);
  const countObservedMs = Math.round(performance.now() - start);
  await treeSettled(page);

  // Compare the union of exact identities across overlapping scroll windows,
  // excluding parked focus and folder replicas. A single viewport is not a count.
  const viewport = page.getByTestId("notes-resource-tree").locator("[data-file-tree-virtualized-scroll]");
  const result = await viewport.evaluate(async (node, prefix) => {
    const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const found = new Set<string>();
    const step = Math.floor(node.clientHeight * 0.75);
    if (step < 1) throw new Error("文件树视口不可用");
    let peakRows = 0;
    let windows = 0;
    const height = node.scrollHeight;
    for (let top = 0; top < height; top += step) {
      node.scrollTop = top;
      await frame();
      await frame();
      if (!node.isConnected) throw new Error("遍历时文件树已被替换");
      const rows = node.querySelectorAll<HTMLElement>(
        '[role="treeitem"][data-item-path]:not([data-item-parked="true"])',
      );
      peakRows = Math.max(peakRows, rows.length);
      windows++;
      for (const row of rows) {
        const path = row.dataset.itemPath;
        if (path?.startsWith(prefix) && row.dataset.itemType === "file") found.add(path);
      }
      if (node.scrollTop + node.clientHeight >= node.scrollHeight - 1) break;
    }
    node.scrollTop = 0;
    return { found: [...found].sort(), windows, peakRows };
  }, directory + "/");
  expect(result.windows).toBeGreaterThan(1);
  expect(result.peakRows).toBeLessThan(expected.length);
  expect(result.found).toEqual(expected);
  await expect(folder).toHaveAttribute("aria-expanded", "true");
  return {
    sizes,
    countObservedMs,
    windows: result.windows,
    peakRows: result.peakRows,
    matchedPaths: result.found.length,
  };
}

async function changeRules(page: Page, clear: boolean) {
  await page.getByRole("button", { name: "设置", exact: true }).first().click();
  await page.getByTestId("settings-nav-notes").click();
  const input = page.getByTestId("notes-display-rules-text");
  await expect(input).toHaveValue(clear ? rules : "");
  if (clear) await page.getByTestId("notes-display-rules-clear").click();
  else await input.fill(rules);
  return async () => {
    await page.getByTestId("notes-display-rules-save").click();
    await expect(page.getByTestId("notes-display-rules-status")).toHaveText("已保存");
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  };
}

async function openTree(page: Page) {
  await page.setViewportSize({ width: 1440, height: 1050 });
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 90_000 });
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  await expect(treeFolder(page, directory)).toBeVisible({ timeout: 30_000 });
  await treeSettled(page);
}

test("B07 一万真实文件与 200 行规则，跨五页核对展开、刷新、重开和清空后的树路径与计数", async () => {
  test.setTimeout(300_000);
  expect(rules.split("\n")).toHaveLength(200);
  const visible = gitProjection();
  const app = await openRestartableOwnedApp(
    {},
    withPluginChoices({ notes: true, homecli: false }, (root) => {
      mkdirSync(join(root, directory));
      for (const name of names) writeFileSync(join(root, directory, name), name, { flag: "wx" });
    }),
  );
  const disk = () =>
    readdirSync(join(app.vault, directory), { withFileTypes: true })
      .map((entry) => (entry.isFile() ? entry.name : null))
      .sort();
  try {
    expect(disk()).toEqual(names);
    const { page } = app;
    await openTree(page);
    const opened = await test.step("首次展开未设规则的目录", () =>
      checkProjection(page, paths, () => treeFolder(page, directory).click()));
    const saved = await test.step("保存规则并返回已展开目录，按 Git 对照保留 5200 项", async () =>
      checkProjection(page, visible, await changeRules(page, false)));
    await expect(page.getByTestId("notes-hidden-manage")).toHaveText("显示规则 200 条");
    expect(await call(page, "notes.hidden.get", {})).toMatchObject({ displayIgnore: rules });
    const refreshed = await test.step("已展开时手动刷新五页", () =>
      checkProjection(page, visible, () => page.getByRole("button", { name: "刷新文件目录" }).click()));
    await app.park();
    const reopened = (await app.reopen()).page;
    await openTree(reopened);
    expect(await call(reopened, "notes.hidden.get", {})).toMatchObject({ displayIgnore: rules });
    const restarted = await test.step("同库重开后保留规则与跨页匹配", () =>
      checkProjection(reopened, visible, () => treeFolder(reopened, directory).click()));
    const restored = await test.step("清空并保存后已展开目录恢复全部路径", async () =>
      checkProjection(reopened, paths, await changeRules(reopened, true)));
    expect(await call(reopened, "notes.hidden.get", {})).toMatchObject({ displayIgnore: "" });
    await expect(reopened.getByTestId("notes-hidden-manage")).toHaveCount(0);
    expect(disk()).toEqual(names);
    await test.info().attach("B07 目录分页和路径核对", {
      body: JSON.stringify({ opened, saved, refreshed, restarted, restored }),
      contentType: "application/json",
    });
  } finally {
    await app.close();
  }
});
