import { expect, test, type Locator, type Request } from "@playwright/test";
import type { CapabilityResult } from "@huhu/contracts";
import type { GitHistoryRequest, GitHistoryResponse } from "../../../packages/contracts/src/git-history/read.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  graphGitOverrides,
  initGraphRepository,
  largeCommitGraphSeries,
  runGraphGit,
  seedLargeCommitGraph,
} from "../../../packages/ui/test/commit-graph-fixture.js";
import { openRestartableOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const timeout = 30_000;

// Measure the live control and its own scrollport. The other half of a stack
// is intentionally off screen and must not be used as the viewport.
async function inspectControl(control: Locator) {
  return control.evaluate((element) => {
    const owner = element.closest<HTMLElement>(
      ".hu-graph-list, .hu-graph-details, .hu-graph-toolbar, .hu-master-detail-detail",
    )!;
    const parent = owner.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const left = parent.left + owner.clientLeft;
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    return {
      viewport: [innerWidth, innerHeight],
      ratio: devicePixelRatio,
      owner: [parent.x, parent.y, owner.clientWidth, owner.clientHeight],
      control: [box.x, box.y, box.width, box.height],
      scrollTop: owner.scrollTop,
      overflow: Math.max(owner.scrollWidth - owner.clientWidth, document.documentElement.scrollWidth - innerWidth),
      fits: box.left >= Math.max(0, left) - 1 && box.right <= Math.min(innerWidth, left + owner.clientWidth) + 1,
      hit: !element.closest("[inert], [hidden]") && element.contains(document.elementFromPoint(x, y)),
    };
  });
}

// Measure actual rows, including the selected and keyboard anchors outside the
// scrollport. Worktree is row zero. Neither a spacer nor CSS token is the oracle.
async function inspectWindow(list: Locator, position: number) {
  return list.evaluate((element, position) => {
    const worktree = element.querySelector('[data-testid="commit-graph-worktree-row"]')!.getBoundingClientRect();
    const bounds = element.getBoundingClientRect();
    const top = element.querySelector("thead")!.getBoundingClientRect().bottom;
    const bottom = bounds.top + element.clientHeight;
    const rows = Array.from(element.querySelectorAll<HTMLTableRowElement>("tr[data-commit]"), (row) => {
      const index = Number(row.getAttribute("aria-rowindex")) - 2;
      const box = row.getBoundingClientRect();
      const button = row.querySelector("button")!;
      const target = button.getBoundingClientRect();
      const x = (target.left + target.right) / 2;
      const y = (target.top + target.bottom) / 2;
      return {
        index,
        id: row.dataset.commit,
        hit:
          y > top &&
          y < bottom &&
          !button.disabled &&
          element.ownerDocument.elementFromPoint(x, y)?.closest("button") === button,
        drift: Math.abs(box.top - worktree.top - index * worktree.height),
        height: box.height,
      };
    });
    return {
      rows,
      height: worktree.height,
      viewport: element.clientHeight,
      scrollTop: element.scrollTop,
      limit: Math.ceil(element.clientHeight / worktree.height) + 1 + 6 + 10,
      hit: rows.find((row) => row.index === position)?.hit ?? false,
    };
  }, position);
}

// Compare rendered lane endpoints in screen coordinates, including the nested
// SVG transforms at larger font sizes. Count edges independently from Git.
async function crossing(list: Locator, position: number, topology: string[][]) {
  const prefix = topology.slice(0, position);
  const seen = new Set(prefix.map(([id]) => id));
  const edges = prefix.flatMap(([, ...parents]) => parents.filter((id) => !seen.has(id)));
  expect(edges.length).toBeGreaterThan(0);
  const { outgoing, incoming } = await list.evaluate((element, position) => {
    const ends = (n: number, fromTop: boolean) => {
      const row = element.querySelector(`tr[aria-rowindex="${n + 2}"]`)!;
      const box = row.getBoundingClientRect();
      const points = Array.from(row.querySelectorAll("path"), (path) => {
        const point = path.getPointAtLength(fromTop ? 0 : path.getTotalLength());
        return point.matrixTransform(path.getScreenCTM()!);
      });
      return points
        .filter((p) => Math.abs(p.y - (fromTop ? box.top : box.bottom)) < 1)
        .sort((a, b) => a.x - b.x)
        .map((p) => ({ x: p.x, y: p.y }));
    };
    return { outgoing: ends(position, false), incoming: ends(position + 1, true) };
  }, position);
  expect(outgoing).toHaveLength(edges.length);
  expect(incoming).toHaveLength(edges.length);
  for (const [i, p] of outgoing.entries()) {
    expect(Math.abs(p.x - incoming[i]!.x)).toBeLessThan(1);
    expect(Math.abs(p.y - incoming[i]!.y)).toBeLessThan(1);
  }
}

test("B01 真实项目图 1001 条跨页父边、大字号缩放命中和窄屏焦点回退", () => verifyHistory(1001));

test("B01 真实项目图 10000 条逐页原始拓扑、深页命中及窄屏回返", () => {
  test.skip(process.env["HUHU_GRAPH_PERF"] !== "1", "按需遍历完整的万条图谱");
  return verifyHistory(10000);
});

async function verifyHistory(count: 1001 | 10000) {
  test.setTimeout(count === 1001 ? 240_000 : 600_000);
  const isolated = mkdtempSync(join(tmpdir(), "huhu-graph-viewport-"));
  let session: Awaited<ReturnType<typeof openRestartableOwnedApp>> | undefined;
  let topology!: string[][];
  const zoomChecks: { factor: number; name: string; result: Awaited<ReturnType<typeof inspectControl>> }[] = [];
  const windows: {
    position: number;
    loaded: number;
    mounted: number;
    height: number;
    limit: number;
    viewport: number;
    scrollTop: number;
    hit: boolean;
    drift: number;
  }[] = [];
  try {
    session = await openRestartableOwnedApp(
      graphGitOverrides(isolated),
      withPluginChoices({ versioning: true, homecli: false }, (root) => {
        const git = initGraphRepository(root);
        seedLargeCommitGraph(root, count);
        topology = git("rev-list", "--topo-order", "--parents", "HEAD", "--branches", "--remotes", "--tags")
          .split(/\r?\n/u)
          .map((line) => line.split(" "));
        expect(topology).toHaveLength(count);
        expect(topology[0]![0]).toBe(git("rev-parse", "HEAD"));
        expect(topology.some((commit) => commit.length === 4)).toBe(true);
        expect(topology[999]!.slice(1)).toContain(topology[1000]![0]);
        if (count === 1001) expect(topology[999]!.slice(1)).toEqual([topology[1000]![0]]);
        expect(topology[count - 1]).toHaveLength(1);
      }),
    );
    const { app, page, vault } = session;
    await engineReady(page);
    const fingerprint = () => [runGraphGit(vault, ["show-ref", "--head"]), runGraphGit(vault, ["ls-files", "--stage"])];
    const before = fingerprint();
    const win = await app.browserWindow(page);
    const resize = async (width: number, height: number) => {
      await win.evaluate(
        (w, { width, height }) => {
          w.setMinimumSize(320, 568);
          w.setContentSize(width, height);
        },
        { width, height },
      );
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
    };
    const zoom = async (factor: number) => {
      await win.evaluate((w, factor) => w.webContents.setZoomFactor(factor), factor);
      await expect.poll(() => win.evaluate((w) => w.webContents.getZoomFactor())).toBeCloseTo(factor, 2);
    };
    const rail = page.getByRole("navigation", { name: "功能图标栏" });
    const open = () => rail.getByRole("button", { name: "版本历史", exact: true }).click();
    const graph = page.getByTestId("git-page").getByTestId("commit-graph");
    const pane = graph.locator(".hu-graph-layout");
    const list = graph.getByRole("region", { name: "浏览提交" });
    const table = list.getByRole("table", { name: "Git 提交历史" });
    const total = graph.locator('.hu-graph-toolbar [role="status"]');
    const more = list.getByRole("button", { name: "加载更多", exact: true });
    const details = graph.getByRole("complementary", { name: "所选提交详情" });
    const id = (position: number) => topology[position - 1]![0]!;
    const row = (position: number) => table.locator(`tr[data-commit="${id(position)}"]`);
    const button = (position: number) => row(position).getByRole("button");
    const selection = async (position: number) => {
      await expect(details.locator(`code[title="${id(position)}"]`)).toBeVisible({ timeout });
      const parents = details.getByRole("button", { name: /^跳转到父提交 / });
      expect(await parents.evaluateAll((elements) => elements.map((el) => el.getAttribute("title")))).toEqual(
        topology[position - 1]!.slice(1),
      );
    };
    let loaded = 0;
    let cursor: string | null = null;
    const historyRequests: Request[] = [];
    function isPage(request: Request) {
      if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return false;
      const call = request.postDataJSON();
      return call.capability === "git.history" && call.input.request.kind === "history";
    }
    function record(request: Request) {
      if (isPage(request)) historyRequests.push(request);
    }
    const readPage = async (action: () => Promise<void>) => {
      const receipt = historyRequests.length;
      const [response] = await Promise.all([
        page.waitForResponse((response) => isPage(response.request()), { timeout }),
        action(),
      ]);
      expect(historyRequests.length).toBe(receipt + 1);
      expect(historyRequests[receipt] === response.request()).toBe(true);
      expect(response.ok()).toBe(true);
      const input = response.request().postDataJSON().input.request as GitHistoryRequest;
      expect(input).toEqual({ kind: "history", ref: "*", limit: 100, ...(loaded ? { cursor } : {}) });
      const result = (await response.json()) as CapabilityResult<GitHistoryResponse>;
      if (!result.ok || result.data.kind !== "history") throw new Error("图谱分页读取失败");
      const data = result.data;
      expect(data.head).toBe(id(1));
      expect(data.commits.map((commit) => [commit.id, ...commit.parents])).toEqual(
        topology.slice(loaded, loaded + 100),
      );
      loaded += data.commits.length;
      cursor = data.next;
      expect(!!cursor).toBe(loaded < count);
      await expect(total).toHaveText(loaded + " 个提交");
      await expect(table).toHaveAttribute("aria-rowcount", String(loaded + 2));
    };
    const check = async (position: number) => {
      let measured!: Awaited<ReturnType<typeof inspectWindow>>;
      const slot = windows.length;
      await expect
        .poll(
          async () => {
            measured = await inspectWindow(list, position);
            const { rows, limit, height, viewport, scrollTop, hit } = measured;
            const drift = Math.max(0, ...rows.map((r) => r.drift));
            windows[slot] = { position, loaded, mounted: rows.length, limit, height, viewport, scrollTop, hit, drift };
            return hit;
          },
          { message: `第 ${position} 行中心应命中对应的提交按钮` },
        )
        .toBe(true);
      const { rows, limit, height } = measured;
      expect(rows.length).toBeLessThanOrEqual(limit);
      expect(rows.length).toBeLessThan(loaded);
      expect(new Set(rows.map((r) => r.index)).size).toBe(rows.length);
      expect(rows.map((r) => r.id)).toEqual(rows.map((r) => id(r.index)));
      expect(Math.max(...rows.map((r) => r.drift))).toBeLessThan(1);
      expect(Math.max(...rows.map((r) => Math.abs(r.height - height)))).toBeLessThan(1);
      return height;
    };
    const center = async (position: number) => {
      await list.evaluate((el, n) => {
        const base = el.querySelector('[data-testid="commit-graph-worktree-row"]')!.getBoundingClientRect();
        const top = el.querySelector("thead")!.getBoundingClientRect().bottom;
        el.scrollTop += base.top + (n + 0.5) * base.height - (top + el.getBoundingClientRect().bottom) / 2;
      }, position);
      return check(position);
    };

    await resize(1280, 860);
    await open();
    await expect(total).toHaveText("100 个提交", { timeout });
    loaded = 100;
    const normal = await center(50);
    await rail.getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("settings-nav-appearance").click();
    await page.getByTestId("settings-appearance").getByRole("slider", { name: "界面字号", exact: true }).press("End");
    await expect(page.locator("html")).toHaveCSS("--font-size", "18px");
    await open();
    await expect(total).toHaveText("100 个提交", { timeout });
    await expect(pane).toHaveAttribute("data-layout", "split");
    loaded = 0;
    page.on("request", record);
    await readPage(() => graph.getByRole("button", { name: "刷新提交" }).click());
    expect(await center(100)).toBeGreaterThan(normal);
    await button(100).click();
    await selection(100);

    while (loaded < 1000) {
      await list.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await expect(more).toBeInViewport();
      await readPage(() => more.click());
      await expect(button(100)).toHaveAttribute("aria-pressed", "true");
      if (loaded === 200) {
        await center(100);
        await check(101);
        await crossing(list, 100, topology);
        await button(101).focus();
        await page.keyboard.press("ArrowUp");
        await expect(button(100)).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(button(101)).toBeFocused();
        await expect(button(100)).toHaveAttribute("aria-pressed", "true");
      } else {
        await center(loaded - 100);
        await check(loaded - 99);
        await crossing(list, loaded - 100, topology);
        await center(loaded - 50);
      }
    }

    const merge = topology.findIndex((commit, index) => index > 200 && commit.length === 4) + 1;
    expect(merge).toBeGreaterThan(200);
    await center(merge);
    await crossing(list, merge, topology);
    await button(merge).click();
    await selection(merge);

    const scale = await page.evaluate(() => devicePixelRatio);
    await zoom(1.25);
    await expect.poll(() => page.evaluate(() => devicePixelRatio)).toBeCloseTo(scale * 1.25, 2);
    await center(850);
    await check(851);
    await crossing(list, 850, topology);
    await button(850).click();
    await selection(850);
    await zoom(1);
    await expect.poll(() => page.evaluate(() => devicePixelRatio)).toBeCloseTo(scale, 2);
    await expect(pane).toHaveAttribute("data-layout", "split");
    await center(1000);
    await button(1000).click();
    await selection(1000);
    // Follow the actual parent across page ten, then walk any remaining pages.
    await readPage(() => details.getByRole("button", { name: "跳转到父提交 " + id(1001) }).click());
    await selection(1001);
    await check(1001);
    await crossing(list, 1000, topology);
    while (loaded < count) {
      await list.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await expect(more).toBeInViewport();
      const boundary = loaded;
      await readPage(() => more.click());
      await expect(button(1001)).toHaveAttribute("aria-pressed", "true");
      await center(boundary);
      await check(boundary + 1);
      await crossing(list, boundary, topology);
    }
    expect(loaded).toBe(count);
    await expect(more).toHaveCount(0);
    if (count === 10000) {
      await center(count);
      await button(count).click();
      await selection(count);
    }
    await expect(details.getByText("初始提交", { exact: true })).toBeVisible();
    await details.press("Escape");
    await expect(button(count)).toBeFocused();
    await check(count);

    await expect(row(850)).toHaveCount(0);
    const search = graph.getByLabel("查找提交、作者或哈希");
    await search.fill(id(850));
    await expect(total).toHaveText("1 条匹配");
    await graph.getByRole("button", { name: "定位下一条" }).click();
    await selection(850);
    await check(850);
    await expect(row(850)).toHaveAttribute("data-matched", "true");
    await search.clear();
    await expect(total).toHaveText(count + " 个提交");
    await expect(row(850)).toHaveAttribute("data-matched", "false");
    await expect(button(850)).toHaveAttribute("aria-pressed", "true");

    await resize(390, 844);
    await expect(pane).toHaveAttribute("data-layout", "stack");
    await expect(pane).toHaveAttribute("data-detail", "open");
    await selection(850);
    await graph.getByRole("button", { name: "返回图谱", exact: true }).press("Enter");
    await expect(pane).toHaveAttribute("data-detail", "closed");
    await expect(pane).not.toHaveAttribute("data-moving", "closing");
    await expect(button(850)).toBeFocused();
    await check(850);
    await page.keyboard.press("ArrowDown");
    await expect(button(851)).toBeFocused();
    await expect(button(850)).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Enter");
    await selection(851);
    await details.press("Escape");
    await expect(button(851)).toBeFocused();
    await expect(pane).not.toHaveAttribute("data-moving", "closing");
    await check(851);
    await resize(1280, 860);
    await expect(pane).toHaveAttribute("data-layout", "split");
    await expect(button(851)).toHaveAttribute("aria-pressed", "true");
    await expect(total).toHaveText(count + " 个提交");

    let active = 851;
    for (const factor of [1, 2]) {
      await test.step(`B01 ${factor * 100}% 缩放下 320×568 键盘滚动、选择与原位返回`, async () => {
        // BrowserWindow accepts DIP. Verify the effective CSS viewport and the
        // renderer scale independently of Electron's reported zoom.
        await resize(320 * factor, 568 * factor);
        await zoom(factor);
        await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([320, 568]);
        await expect.poll(() => page.evaluate(() => devicePixelRatio)).toBeCloseTo(scale * factor, 2);
        await expect(pane).toHaveAttribute("data-layout", "stack");
        await expect(pane).toHaveAttribute("data-detail", "closed");
        const reachable = async (control: Locator, name: string) => {
          const slot = zoomChecks.length;
          await expect
            .poll(
              async () => {
                const result = await inspectControl(control);
                zoomChecks[slot] = { factor, name, result };
                return result.fits && result.hit && result.overflow <= 1;
              },
              { message: `${name} 应在当前层可命中且无需横向滚动` },
            )
            .toBe(true);
        };
        await reachable(search, "查找提交");
        await reachable(graph.getByRole("button", { name: "刷新提交" }), "刷新提交");
        const height = await center(active);
        await expect(button(active)).toBeFocused();
        const start = await list.evaluate((el) => ({ top: el.scrollTop, height: el.clientHeight }));
        const next = active + Math.ceil(start.height / height) + 1;
        for (let position = active + 1; position <= next; position++) {
          await page.keyboard.press("ArrowDown");
          await expect(button(position)).toBeFocused();
        }
        await expect(button(active)).toHaveAttribute("aria-pressed", "true");
        await check(next);
        await reachable(button(next), `提交 ${next}`);
        const offset = await list.evaluate((el) => el.scrollTop);
        expect(offset).toBeGreaterThan(start.top);
        await page.keyboard.press("Enter");
        await expect(pane).toHaveAttribute("data-detail", "open");
        await expect(pane).not.toHaveAttribute("data-moving", "opening");
        await selection(next);
        await expect(details).toBeFocused();
        await reachable(graph.getByRole("button", { name: "返回图谱", exact: true }), "返回图谱");
        for (const name of ["复制作者", "复制提交时间", "复制完整 OID"]) {
          await page.keyboard.press("Tab");
          const control = details.getByRole("button", { name, exact: true });
          await expect(control).toBeFocused();
          await reachable(control, name);
        }
        await page.keyboard.press("Escape");
        await expect(pane).toHaveAttribute("data-detail", "closed");
        await expect(pane).not.toHaveAttribute("data-moving", "closing");
        await expect(button(next)).toBeFocused();
        await expect(button(next)).toHaveAttribute("aria-pressed", "true");
        await check(next);
        await reachable(button(next), `返回提交 ${next}`);
        expect(Math.abs((await list.evaluate((el) => el.scrollTop)) - offset)).toBeLessThanOrEqual(1);
        active = next;
      });
    }
    await zoom(1);
    await resize(1280, 860);
    await expect(pane).toHaveAttribute("data-layout", "split");
    await expect(button(active)).toHaveAttribute("aria-pressed", "true");
    page.off("request", record);
    expect(historyRequests.length).toBe(Math.ceil(count / 100));
    expect(historyRequests.every((request) => !request.failure())).toBe(true);
    expect(fingerprint()).toEqual(before);
    await win.dispose();
  } finally {
    try {
      await test.info().attach("graph-topology.json", {
        body: JSON.stringify({ fixtureSeries: largeCommitGraphSeries, count, head: topology?.[0]?.[0] }),
        contentType: "application/json",
      });
      await test
        .info()
        .attach("graph-viewport.json", { body: JSON.stringify(windows, null, 2), contentType: "application/json" });
      await test.info().attach("graph-zoom.json", {
        body: JSON.stringify(zoomChecks, null, 2),
        contentType: "application/json",
      });
    } finally {
      try {
        await session?.close();
      } finally {
        rmSync(isolated, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      }
    }
  }
}
