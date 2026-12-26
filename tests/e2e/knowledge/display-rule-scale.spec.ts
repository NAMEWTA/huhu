import { expect, test, type Page, type Request, type Route } from "@playwright/test";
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

function listInput(request: Request) {
  if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
  const { capability, input } = request.postDataJSON() as { capability: string; input?: VaultListInput };
  if (capability === "vault.list" && input?.purpose === "workbench-files" && input.dir === directory) return input;
}

// Record the original request order through the last DOM observation. A new
// first page cannot erase a partial read, cancellation or repeated cursor.
function observePages(page: Page) {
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

async function readTreePages(requests: ReturnType<typeof observePages>["requests"], interrupted?: string) {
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

async function checkRows(page: Page, expected: string[], start: number, interrupted: boolean) {
  const folder = treeFolder(page, directory);
  const error = page.getByTestId("notes-resource-tree").getByRole("alert");
  await expect(folder).toHaveAttribute("aria-expanded", "true");
  if (interrupted) {
    await expect(error).toBeVisible();
    await expect(error).toHaveText(/\S/);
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

async function checkProjection(page: Page, expected: string[], action: () => Promise<void>, interruptAt?: string) {
  const observed = observePages(page);
  const endpoint = "**/api/v1/call";
  let aborted: Request | undefined;
  const interrupt = async (route: Route) => {
    const input = listInput(route.request());
    if (!aborted && interruptAt && input?.cursor === interruptAt) {
      aborted = route.request();
      await route.abort("failed");
    } else await route.continue();
  };
  try {
    if (interruptAt) await page.route(endpoint, interrupt);
    const start = performance.now();
    await action();
    const sizes = await readTreePages(observed.requests, interruptAt);
    const last = [...observed.requests.keys()].at(-1)!;
    if (interruptAt) expect(aborted === last).toBe(true);
    const rows = await checkRows(page, expected, start, !!interruptAt);
    expect(observed.requests.size).toBe(5);
    return { sizes, ...rows, lastCursor: observed.requests.get(last)!.input.cursor };
  } finally {
    if (interruptAt) await page.unroute(endpoint, interrupt);
    await observed.stop();
  }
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
    // Change only the view. No disk mutation or watcher can deliver the new
    // projection ahead of the manual retry. Interrupt only its real last cursor.
    const toggle = page.getByTestId("notes-hidden-toggle");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    if (!refreshed.lastCursor) throw new Error("缺少已核对的第五页游标");
    const interrupted = await test.step("暂显的末页失败时提示错误并保留上一次完整树", () =>
      checkProjection(page, visible, () => toggle.click(), refreshed.lastCursor));
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    const retried = await test.step("移除故障后手动刷新，五页重新读取并实际展示全部一万项", () =>
      checkProjection(page, paths, () => page.getByRole("button", { name: "刷新文件目录" }).click()));
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await call(page, "notes.hidden.get", {})).toMatchObject({ displayIgnore: rules });
    await app.park();
    const reopened = (await app.reopen()).page;
    await openTree(reopened);
    await expect(reopened.getByTestId("notes-hidden-toggle")).toHaveAttribute("aria-pressed", "false");
    expect(await call(reopened, "notes.hidden.get", {})).toMatchObject({ displayIgnore: rules });
    const restarted = await test.step("同库重开后保留规则与跨页匹配", () =>
      checkProjection(reopened, visible, () => treeFolder(reopened, directory).click()));
    const restored = await test.step("清空并保存后已展开目录恢复全部路径", async () =>
      checkProjection(reopened, paths, await changeRules(reopened, true)));
    expect(await call(reopened, "notes.hidden.get", {})).toMatchObject({ displayIgnore: "" });
    await expect(reopened.getByTestId("notes-hidden-manage")).toHaveCount(0);
    expect(disk()).toEqual(names);
    await test.info().attach("B07 目录分页和路径核对", {
      body: JSON.stringify({ opened, saved, refreshed, interrupted, retried, restarted, restored }),
      contentType: "application/json",
    });
  } finally {
    await app.close();
  }
});
