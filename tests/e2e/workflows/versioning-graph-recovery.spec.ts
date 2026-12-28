import { chromium, expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CapabilityResult } from "@huhu/contracts";
import type { GitHistoryResponse } from "../../../packages/contracts/src/git-history/read.js";
import { formatWebLocation } from "../../../packages/contracts/src/public-host.js";
import {
  graphGitOverrides,
  initGraphRepository,
  seedLargeCommitGraph,
} from "../../../packages/ui/test/commit-graph-fixture.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { graphSession, interruptibleGraphEvents } from "../helpers/versioning-graph-events.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

const aliases = ["refs/heads/b", "refs/remotes/o/r", "refs/tags/t"];
const draft = "工作区草稿.md";

test("B01 未出生分支先显示工作区且不伪造提交，键盘进入实际未暂存文件", async () => {
  const desktop = await openOwnedApp(
    graphGitOverrides(tmpdir()),
    withPluginChoices({ versioning: true }, (root) => {
      initGraphRepository(root);
      writeFileSync(join(root, draft), "未提交\n", { flag: "wx" });
    }),
  );
  try {
    const { page } = desktop;
    await engineReady(page);
    await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
    const graph = page.getByTestId("git-page").getByTestId("commit-graph");
    await expect(graph.getByText("当前范围没有提交。", { exact: true })).toBeVisible();
    await expect(graph.locator('strong[title="refs/heads/main"]')).toHaveText("main");
    await expect(graph.locator("tr[data-commit]")).toHaveCount(0);
    await expect(graph.getByRole("complementary", { name: "所选提交详情" })).toHaveCount(0);
    const worktree = graph.getByTestId("commit-graph-worktree-row").getByRole("button");
    await expect(worktree).toHaveAccessibleName(/^打开工作区变更 未暂存 [1-9]\d* · 暂存 0$/);
    await worktree.press("Enter");
    const change = page.getByTestId("git-change").filter({ hasText: draft });
    await expect(change).toBeVisible();
    await expect(change.getByRole("button", { name: "暂存", exact: true })).toBeEnabled();
    expect(readFileSync(join(desktop.vault, draft), "utf8")).toBe("未提交\n");
  } finally {
    await desktop.close();
  }
});

function graphPage(web: Page, topology: string[][]) {
  const graph = web.getByTestId("git-page").getByTestId("commit-graph");
  const list = graph.getByRole("region", { name: "浏览提交" });
  const details = graph.getByRole("complementary", { name: "所选提交详情" });
  const row = (id: string) => list.locator('tr[data-commit="' + id + '"]');
  const root = topology[1000]![0]!;
  const target = row(root).getByRole("button");
  const back = graph.getByRole("button", { name: "返回 Git 变更", exact: true });
  const refresh = graph.getByRole("button", { name: "刷新提交", exact: true });
  const selection = async (index: number) => {
    const [id, ...parents] = topology[index - 1]!;
    await expect(row(id!).getByRole("button")).toHaveAttribute("aria-pressed", "true");
    await expect(list.locator('tr[data-selected="true"]')).toHaveCount(1);
    await expect(row(id!)).toHaveAttribute("aria-rowindex", String(index + 2));
    await expect(details.locator('code[title="' + id + '"]')).toBeVisible();
    const parentLinks = details.getByRole("button", { name: /^跳转到父提交 / });
    await expect
      .poll(() => parentLinks.evaluateAll((els) => els.map((el) => el.getAttribute("title"))))
      .toEqual(parents);
  };
  // The selected button remains mounted outside the virtual window. Never use a
  // Playwright action that would scroll it back before measuring the real position.
  const sample = () =>
    target.evaluate((button) => {
      const list = button.closest<HTMLElement>(".hu-graph-list")!;
      const rect = button.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const header = list.querySelector("thead")!.getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      const height = button.closest("tr")!.getBoundingClientRect().height;
      return {
        selected: button.closest("tr")!.getAttribute("data-commit"),
        focused: document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName,
        scrollTop: list.scrollTop,
        rowHeight: height,
        mounted: list.querySelectorAll("tr[data-commit]").length,
        limit: Math.ceil(list.clientHeight / height) + 1 + 6 + 10,
        hit:
          y > header.bottom && y < bounds.top + list.clientHeight && button.contains(document.elementFromPoint(x, y)),
      };
    });
  const inspectRoot = async (phase: string, focus: Locator) => {
    await selection(1001);
    await expect(details.getByText("初始提交", { exact: true })).toBeVisible();
    await expect(graph.locator(".hu-graph-layout")).toHaveAttribute("data-layout", "split");
    await expect(list.getByRole("table")).toHaveAttribute("aria-rowcount", "1003");
    const badges = row(root).locator(".hu-graph-ref[title]");
    await expect(badges).toHaveText(["o/r", "b", "t"]);
    expect(await badges.evaluateAll((els) => els.map((el) => el.getAttribute("title")).sort())).toEqual(aliases);
    try {
      await expect(focus).toBeFocused();
      await expect.poll(async () => (await sample()).hit, { message: phase + "后根提交中心可直接命中" }).toBe(true);
    } finally {
      await test.info().attach(phase, { body: JSON.stringify(await sample()), contentType: "application/json" });
    }
    for (let i = 0; i < aliases.length; i++) await expect(badges.nth(i)).toBeInViewport();
    const measured = await sample();
    expect(measured.scrollTop).toBeGreaterThan(measured.rowHeight * 900);
    expect(measured.mounted).toBeLessThanOrEqual(measured.limit);
    return measured;
  };
  return { graph, details, back, refresh, target, selection, inspectRoot, root };
}

async function readSeries(web: Page, topology: string[][], action: () => Promise<unknown>) {
  const wait = (continued: boolean) =>
    web.waitForResponse((response) => {
      const req = response.request();
      if (req.method() !== "POST" || new URL(req.url()).pathname !== "/api/v1/call") return false;
      const body = req.postDataJSON();
      return (
        body?.capability === "git.history" &&
        body.input?.request?.kind === "history" &&
        !!body.input.request.cursor === continued
      );
    });
  const [first, last] = await Promise.all([wait(false), wait(true), action()]);
  const page = async (response: typeof first) => {
    expect(response.ok()).toBe(true);
    const result = (await response.json()) as CapabilityResult<GitHistoryResponse>;
    if (!result.ok || result.data.kind !== "history") throw new Error("图谱读取失败");
    expect(result.data.head).toBe(topology[0]![0]);
    return result.data;
  };
  const head = await page(first);
  const tail = await page(last);
  expect(first.request().postDataJSON().input.request).toEqual({ kind: "history", ref: "*", limit: 1000 });
  expect(head.next).toBeTruthy();
  expect(last.request().postDataJSON().input.request).toEqual({
    kind: "history",
    ref: "*",
    limit: 100,
    cursor: head.next,
  });
  expect(head.commits).toHaveLength(1000);
  expect(tail.next).toBeNull();
  expect([...head.commits, ...tail.commits].map((entry) => [entry.id, ...entry.parents])).toEqual(topology);
}

for (const journey of ["强制刷新", "页面重载并断线重连"] as const) {
  test("B01 受邀 Web 跨页跳父后" + journey + "，深页选中、焦点与滚动仍可用", async () => {
    test.setTimeout(180_000);
    const isolated = mkdtempSync(join(tmpdir(), "huhu-graph-recovery-"));
    let desktop: Awaited<ReturnType<typeof openOwnedApp>> | undefined;
    let browser: Browser | undefined;
    try {
      let git!: ReturnType<typeof initGraphRepository>;
      let topology!: string[][];
      let entry!: string;
      desktop = await openOwnedApp(
        graphGitOverrides(isolated),
        withPluginChoices({ versioning: true, homecli: false }, (root) => {
          git = initGraphRepository(root);
          seedLargeCommitGraph(root, 1001);
          const base = git("rev-list", "--max-parents=0", "HEAD");
          for (const alias of aliases) git("update-ref", alias, base);
          topology = git("rev-list", "--topo-order", "--parents", "HEAD", "--branches", "--remotes", "--tags")
            .split(/\r?\n/u)
            .map((line) => line.split(" "));
          expect(topology).toHaveLength(1001);
          expect(topology[1000]).toEqual([base]);
          expect(topology[999]!.slice(1)).toEqual([base]);
          entry = formatWebLocation({ module: "versioning", target: "git/commits/" + topology[999]![0] });
          writeFileSync(join(root, draft), "仍未提交\n", { flag: "wx" });
        }),
      );
      const { page, vault } = desktop;
      await engineReady(page);
      const access = await createWebAccess(page, await startLocalHost(page), "深页恢复");
      browser = await chromium.launch({ headless: true });
      const web = await browser.newPage({
        viewport: { width: 1440, height: 800 },
        locale: "zh-CN",
        reducedMotion: "reduce",
      });
      const stream = await interruptibleGraphEvents(web);
      const url = new URL(access.link);
      url.pathname = entry;
      const snapshot = () => ({
        refs: git("show-ref", "--head"),
        index: git("ls-files", "--stage", "-z"),
        draft: createHash("sha256")
          .update(readFileSync(join(vault, draft)))
          .digest("hex"),
      });
      const before = snapshot();
      const view = graphPage(web, topology);
      await readSeries(web, topology, async () => {
        await connectWebWorkbench(web, url.href);
        await view.selection(1000);
        await view.details.getByRole("button", { name: "跳转到父提交 " + view.root }).click();
      });
      const selected = formatWebLocation({ module: "versioning", target: "git/commits/" + view.root });
      await expect.poll(() => new URL(web.url()).pathname).toBe(selected);
      const initial = await view.inspectRoot("跳父", view.details);
      if (journey === "强制刷新") {
        await readSeries(web, topology, () => view.refresh.click());
        const updated = await view.inspectRoot("强制刷新", view.refresh);
        expect(Math.abs(updated.scrollTop - initial.scrollTop)).toBeLessThanOrEqual(1);
      } else {
        const owner = await graphSession(web, access.origin);
        await expect.poll(() => !!stream.current()).toBe(true);
        const original = stream.current();
        await readSeries(web, topology, () => web.reload());
        await expect.poll(() => stream.current() !== original).toBe(true);
        const restored = await view.inspectRoot("页面重载", view.back);
        expect(Math.abs(restored.scrollTop - initial.scrollTop)).toBeLessThanOrEqual(1);
        await stream.reconnect();
        const resumed = await graphSession(web, access.origin);
        expect(resumed.sessionId === owner.sessionId).toBe(true);
        expect(resumed.vaultInstance === owner.vaultInstance).toBe(true);
        const recovered = await view.inspectRoot("断线重连", view.back);
        expect(Math.abs(recovered.scrollTop - restored.scrollTop)).toBeLessThanOrEqual(1);
      }
      expect(new URL(web.url()).pathname).toBe(selected);
      await web.keyboard.press("Escape");
      await expect(view.target).toBeFocused();
      await web.keyboard.press("ArrowUp");
      const previous = view.graph.locator('tr[data-commit="' + topology[999]![0] + '"] button');
      await expect(previous).toBeFocused();
      await expect(view.target).toHaveAttribute("aria-pressed", "true");
      await web.keyboard.press("Enter");
      await view.selection(1000);
      expect(snapshot()).toEqual(before);
    } finally {
      try {
        await browser?.close();
      } finally {
        try {
          await desktop?.close();
        } finally {
          rmSync(isolated, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
        }
      }
    }
  });
}
