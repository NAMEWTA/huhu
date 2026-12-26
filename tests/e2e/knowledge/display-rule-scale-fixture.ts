import { expect, test, type Page, type Request } from "@playwright/test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CapabilityResult, VaultListInput, VaultListOutput } from "../../../packages/contracts/src/index.js";
import { initGraphRepository, runGraphGit } from "../../../packages/ui/test/commit-graph-fixture.js";
import { treeFolder, treeItem, treeSettled } from "../helpers/tree.js";

export const directory = "B07-scale";
export const names = Array.from(
  { length: 10_000 },
  (_, i) => "item-" + String(i).padStart(4, "0") + (i % 100 === 49 ? ".TXT" : ".txt"),
);
export const paths = names.map((name) => directory + "/" + name);
export const rules = Array.from({ length: 100 }, (_, i) => {
  const prefix = "/" + directory + "/item-" + String(i).padStart(2, "0");
  return [prefix + "[0-4]?.txt", "!" + prefix + "00.txt"];
})
  .flat()
  .join("\n");

// The mirror only needs names. These rules match ordinary files, with no
// directory-only patterns. Keep .gitignore and .git outside the actual Vault.
export function gitProjection() {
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

export function listInput(request: Request) {
  if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
  const { capability, input } = request.postDataJSON() as { capability: string; input?: VaultListInput };
  if (capability === "vault.list" && input?.purpose === "workbench-files" && input.dir === directory) return input;
}

// Record the original request order through the last DOM observation. A new
// first page cannot erase a partial read, cancellation or repeated cursor.
export function observePages(page: Page) {
  const requests = new Map<Request, { input: VaultListInput; state: string }>();
  const start = (request: Request) => {
    const input = listInput(request);
    if (input) requests.set(request, { input, state: "pending" });
  };
  const settle = (request: Request) => {
    const receipt = requests.get(request);
    if (receipt) receipt.state = request.failure()?.errorText ?? "finished";
  };
  page.on("request", start);
  page.on("requestfinished", settle);
  page.on("requestfailed", settle);
  return {
    requests,
    async stop() {
      page.off("request", start);
      page.off("requestfinished", settle);
      page.off("requestfailed", settle);
      const cursors = [...requests.values()].map(({ input }) => input.cursor);
      const log = [...requests.values()].map(({ input, state }, index) => ({
        ordinal: index + 1,
        first: !input.cursor,
        repeated: cursors.indexOf(input.cursor) !== index,
        state,
      }));
      await test.info().attach("B07 目录请求顺序与终态", {
        body: JSON.stringify(log),
        contentType: "application/json",
      });
    },
  };
}

export async function readTreePages(requests: ReturnType<typeof observePages>["requests"], interrupted?: string) {
  await expect
    .poll(() => [...requests.values()].filter(({ state }) => state !== "pending").length, { timeout: 60_000 })
    .toBeGreaterThanOrEqual(5);
  expect(requests.size).toBe(5);
  let cursor: string | undefined;
  const listed: string[] = [];
  const sizes: number[] = [];
  for (const [request, { input, state }] of requests) {
    expect(input.limit).toBe(2_000);
    expect(input.includeProtected).toBe(false);
    expect(input.cursor).toBe(cursor);
    if (sizes.length === 4 && interrupted) {
      expect(cursor).toBe(interrupted);
      expect(request.failure()).not.toBeNull();
      expect(await request.response()).toBeNull();
      break;
    }
    expect(state).toBe("finished");
    const response = await request.response();
    if (!response?.ok()) throw new Error("工作台目录请求失败");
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
  expect(sizes).toEqual(interrupted ? [2000, 2000, 2000, 2000] : [2000, 2000, 2000, 2000, 2000]);
  expect(listed).toEqual(interrupted ? paths.slice(0, 8000) : paths);
  return sizes;
}

export async function checkRows(page: Page, expected: string[], start: number, interrupted: boolean) {
  const folder = treeFolder(page, directory);
  const error = page.getByTestId("notes-resource-tree").getByRole("alert");
  await expect(folder).toHaveAttribute("aria-expanded", "true");
  if (interrupted) {
    await expect(error).toBeVisible();
    await expect(error).toHaveText(/\S/);
    // The retained rows and their badge must describe the same completed listing.
    await expect(folder).toHaveAttribute("aria-description", expected.length + " 个文件（含子目录）");
  } else {
    await expect(error).toHaveCount(0);
    await expect(folder).toHaveAttribute("aria-description", expected.length + " 个文件（含子目录）", {
      timeout: 30_000,
    });
  }
  await expect(treeItem(page, names[0]!)).toBeVisible();
  await expect(treeItem(page, names[1]!)).toHaveCount(expected.includes(paths[1]!) ? 1 : 0);
  const countObservedMs = interrupted ? null : Math.round(performance.now() - start);
  await treeSettled(page);

  // Keep each ordinal bound to its path across overlapping windows, excluding
  // parked focus and sticky folder replicas.
  const viewport = page.getByTestId("notes-resource-tree").locator("[data-file-tree-virtualized-scroll]");
  const result = await viewport.evaluate(
    async (node, { prefix, total }) => {
      const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const found = new Map<number, string>();
      const step = Math.floor(node.clientHeight * 0.75);
      if (step < 1) throw new Error("文件树视口不可用");
      let peakRows = 0;
      let maxRows = 0;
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
        const rowHeight = rows[0]?.getBoundingClientRect().height;
        if (!rowHeight) throw new Error("文件树缺少可测量的行");
        // Pierre renders at most one partial row plus ten extra rows on either side.
        const bound = Math.ceil(node.clientHeight / rowHeight) + 1 + 2 * 10;
        if (rows.length > bound) throw new Error("文件树视区挂载行数超限 " + rows.length + "/" + bound);
        maxRows = Math.max(maxRows, bound);
        peakRows = Math.max(peakRows, rows.length);
        windows++;
        let previous = 0;
        for (const row of rows) {
          const path = row.dataset.itemPath;
          if (!path?.startsWith(prefix) || row.dataset.itemType !== "file") continue;
          const position = Number(row.getAttribute("aria-posinset"));
          if (
            Number(row.getAttribute("aria-setsize")) !== total ||
            !Number.isInteger(position) ||
            position < 1 ||
            position > total ||
            (previous && position !== previous + 1)
          )
            throw new Error("文件树序号或总数异常 " + path + " " + position + "/" + row.getAttribute("aria-setsize"));
          if (found.has(position) && found.get(position) !== path) throw new Error("同一序号出现不同文件 " + position);
          found.set(position, path);
          previous = position;
        }
        if (node.scrollTop + node.clientHeight >= node.scrollHeight - 1) break;
      }
      node.scrollTop = 0;
      return { found: Array.from({ length: total }, (_, i) => found.get(i + 1)), windows, peakRows, maxRows };
    },
    { prefix: directory + "/", total: expected.length },
  );
  expect(result.windows).toBeGreaterThan(1);
  expect(result.peakRows).toBeLessThan(expected.length);
  expect(result.found).toEqual(expected);
  await expect(folder).toHaveAttribute("aria-expanded", "true");
  if (interrupted) await expect(error).toBeVisible();
  else await expect(error).toHaveCount(0);
  return {
    description: await folder.getAttribute("aria-description"),
    countObservedMs,
    windows: result.windows,
    peakRows: result.peakRows,
    maxRows: result.maxRows,
    matchedPaths: result.found.length,
  };
}

export async function changeRules(page: Page, clear: boolean) {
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

export async function openTree(page: Page) {
  await page.setViewportSize({ width: 1440, height: 1050 });
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 90_000 });
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  await expect(treeFolder(page, directory)).toBeVisible({ timeout: 30_000 });
  await treeSettled(page);
}

export function seedDirectory(root: string) {
  mkdirSync(join(root, directory));
  for (const name of names) writeFileSync(join(root, directory, name), name, { flag: "wx" });
}
