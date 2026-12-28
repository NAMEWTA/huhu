import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  graphGitOverrides,
  initGraphRepository,
  largeCommitGraphSeries,
  runGraphGit,
  seedLargeCommitGraph,
} from "../../../packages/ui/test/commit-graph-fixture.js";
import { openRestartableOwnedApp, root as desktopRoot, withPluginChoices } from "../helpers/launch.js";
import { percentile } from "../helpers/ux-motion-trace.js";
import { desktopProcessMemory } from "../helpers/desktop-process-memory.js";
import {
  observeGraphAction,
  watchGitCalls,
  verifyScopeReset,
  type GitCall,
  type Operation,
  type Sample,
} from "./versioning-graph-cost-probe.js";

const warmRuns = 30;
const viewport = { width: 1440, height: 1080 };
const control = "a.txt";
const file = "b 版本.txt";
const marker = "所选提交首段差异";
const body = marker + "\n第二行内容\n";
const graphRoot = '[data-testid="git-page"] [data-testid="commit-graph"]';
const digest = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");

function prepare(root: string, count: number) {
  const git = initGraphRepository(root);
  git("config", "core.autocrlf", "false");
  seedLargeCommitGraph(root, count);
  // The shared fast-import fixture contains empty trees. Replace only the tip
  // tree, retaining its original timestamps, parents (including octopus) and message.
  const old = git("rev-parse", "HEAD");
  writeFileSync(join(root, control), "对照文件\n", { flag: "wx" });
  writeFileSync(join(root, file), body, { flag: "wx" });
  git("add", "--", control, file);
  const raw = git("cat-file", "commit", old).replace(/^tree [0-9a-f]+/u, "tree " + git("write-tree"));
  const head = runGraphGit(root, ["hash-object", "-t", "commit", "-w", "--stdin"], raw + "\n");
  git("update-ref", "refs/heads/main", head, old);
  const order = git("rev-list", "--topo-order", "--parents", "HEAD", "--branches", "--remotes", "--tags");
  const topology = order.split(/\r?\n/u).map((line) => line.split(" "));
  expect(topology).toHaveLength(count);
  expect(topology[0]![0]).toBe(head);
  expect(topology.some((row) => row.length === 4)).toBe(true);
  expect(git("show", head + ":" + file)).toBe(body.trimEnd());
  const snapshot = () => ({
    head: git("rev-parse", "HEAD"),
    refs: digest(git("show-ref")),
    index: digest(readFileSync(join(root, ".git", "index"))),
    files: [control, file].map((path) => digest(readFileSync(join(root, path)))),
  });
  return { head, topology, fingerprint: digest(order), snapshot };
}

type ScopeReset = {
  iteration: number;
  ref: string;
  startedMs: number;
  rowsMs?: number;
  diffMs?: number;
  verified?: true;
};

async function round(
  page: Page,
  fixture: ReturnType<typeof prepare>,
  samples: Sample[],
  iteration: number,
  resets: ScopeReset[],
) {
  const { head, topology } = fixture;
  const sample = (operation: Operation) => {
    const item: Sample = {
      phase: iteration === 0 ? "cold" : iteration === 1 ? "warmup" : "warm",
      iteration,
      operation,
      outcome: "failed",
      reads: [],
    };
    samples.push(item);
    return item;
  };
  const graph = page.locator(graphRoot);
  const list = graph.locator(".hu-graph-list");
  const total = graph.locator('.hu-graph-toolbar [role="status"]');
  const row = (id: string) => `${graphRoot} tr[data-commit="${id}"] button`;
  const details = graph.getByRole("complementary", { name: "所选提交详情" });
  const entry = (name: string) => details.locator(`[role="treeitem"][data-item-path="${name}"]`);
  const launcher = page
    .getByRole("navigation", { name: "功能图标栏" })
    .getByRole("button", { name: "版本历史", exact: true });
  const first = topology[100]![0]!;
  let cursor: string | null = null;
  const checkPage =
    (start: number): Parameters<typeof observeGraphAction>[3] =>
    async (request, result) => {
      expect(request).toEqual({ kind: "history", ref: "*", limit: 100, ...(start ? { cursor } : {}) });
      if (result.kind !== "history") throw new Error("缺少真实历史页");
      expect(result.head).toBe(head);
      expect(result.commits.map(({ id, parents }) => [id, ...parents])).toEqual(topology.slice(start, start + 100));
      expect(result.next).toBeTruthy();
      cursor = result.next;
      await expect(total).toHaveText(`${start + 100} 个提交`);
      const id = topology[start]![0]!;
      const target = page.locator(row(id));
      if (start === 0)
        await list.evaluate((el) => {
          el.scrollTop = 0;
        });
      await target.scrollIntoViewIfNeeded();
      await target.click();
      await expect(target).toHaveAttribute("aria-pressed", "true");
      await expect(details.locator(`code[title="${id}"]`)).toBeVisible();
    };
  await expect(graph).toHaveCount(0);
  await observeGraphAction(sample("entry"), launcher, row(head), checkPage(0));
  await entry(control).click();
  await expect(details.getByRole("region", { name: "差异 " + control })).toContainText("对照文件");
  const line = `${graphRoot} [aria-label="差异 ${file}"] .hu-review-unified-row.add code`;
  await observeGraphAction(
    sample("file"),
    entry(file),
    line,
    async (request, result) => {
      const parent = topology[0]![1];
      expect(request).toMatchObject({ kind: "file", id: head, path: file, parent });
      expect(result).toMatchObject({
        kind: "file",
        id: head,
        path: file,
        parent,
        before: { kind: "absent" },
        after: { kind: "text", text: body },
      });
      await expect(details.getByRole("region", { name: "差异 " + file })).toContainText("第二行内容");
    },
    marker,
  );
  await list.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  const more = list.getByRole("button", { name: "加载更多", exact: true });
  await expect(more).toBeInViewport();
  await observeGraphAction(sample("nextPage"), more, row(first), checkPage(100));

  // Restore the UI's own default 100-row selection before closing the module.
  // Neither these extra reads nor memory sampling is inside a timed operation.
  const scope = graph.getByLabel("范围");
  for (const ref of ["@head", "*"]) {
    await list.evaluate((el) => {
      el.scrollTop = 0;
    });
    const reset: ScopeReset = { iteration, ref, startedMs: performance.now() };
    resets.push(reset);
    await verifyScopeReset(page, ref, head, control, async () => {
      await scope.selectOption(ref);
      await expect(total).toHaveText("100 个提交");
      reset.rowsMs = performance.now();
      await expect(details.getByRole("region", { name: "差异 " + control })).toContainText("对照文件");
      reset.diffMs = performance.now();
    });
    reset.verified = true;
  }
  const tabs = page.getByTestId("workbench-tabs");
  await tabs.locator('[data-strip-tab="versioning"]').hover();
  await tabs.getByRole("button", { name: "关闭版本历史标签", exact: true }).click();
  await expect(graph).toHaveCount(0);
}

function summarize(samples: Sample[]) {
  return (["entry", "nextPage", "file"] as const).map((operation) => {
    const warm = samples.filter((s) => s.phase === "warm" && s.operation === operation);
    const values = warm.flatMap((s) => (s.outcome === "ok" && s.elapsedMs !== undefined ? [s.elapsedMs] : []));
    return {
      operation,
      success: values.length,
      failed: warm.filter((s) => s.outcome === "failed").length,
      timeout: warm.filter((s) => s.outcome === "timeout").length,
      notRun: warmRuns - warm.length,
      p50Ms: percentile(values, 0.5),
      p95Ms: percentile(values, 0.95),
    };
  });
}

for (const count of [1001, 10_000]) {
  test(`B01/B02 图谱成本 · ${count} 条真实提交`, async () => {
    test.skip(process.env["HUHU_GRAPH_PERF"] !== "1", "按需采集真实图谱操作成本");
    test.setTimeout(120_000 + (warmRuns + 2) * 90_000);
    const samples: Sample[] = [];
    const gitCallsByRound: GitCall[][] = [];
    const resets: ScopeReset[] = [];
    const memory: Awaited<ReturnType<typeof desktopProcessMemory>>[] = [];
    const report = test.info().outputPath("graph-cost.json");
    const isolated = mkdtempSync(join(tmpdir(), "huhu-graph-cost-"));
    let session: Awaited<ReturnType<typeof openRestartableOwnedApp>> | undefined;
    let fixture!: ReturnType<typeof prepare>;
    let before: ReturnType<typeof fixture.snapshot> | undefined;
    let after: typeof before;
    let completed = 0;
    let stage = "launch";
    let machine: unknown;
    const overBudget = () => samples.filter((s) => s.timing && s.timing.peakMountedRows > s.timing.rowBudget).length;
    const save = () => {
      writeFileSync(
        report,
        JSON.stringify(
          {
            machine,
            fixtureSeries: largeCommitGraphSeries,
            count,
            viewport,
            stage,
            completed,
            warmRuns,
            samples,
            memory,
            overBudget: overBudget(),
            gitCallsByRound,
            resets,
            rounds: {
              completed,
              incomplete: gitCallsByRound.length - completed,
              notRun: warmRuns + 2 - gitCallsByRound.length,
              incompleteResets: resets.filter((r) => !r.verified).length,
            },
            boundaries: {
              entry: "版本历史可信按下至 HEAD 行可命中",
              file: "文件可信按下至首行差异文字可命中",
              nextPage: "真实续页请求发起至第 101 行可命中",
              frames: "帧间隔自按下前一帧至命中，长任务及长帧与按下到命中区间相交，均含续页请求发出前的工作",
              rows: "从按下到命中后两帧逐帧记录挂载提交行峰值，另列末次采样的视口与相交行",
              rounds: "整轮须完成两次范围复位、关闭及内存采样。warm 仅统计三项独立操作",
              resets:
                "与 gitCallsByRound 共用测试进程单调时钟，列出切换、行数正确和差异匹配的时点。pending 表示观测截止时未完成，HTTP 完成不代表业务成功",
              reads: "每项采样窗口内的 Git 能力调用。整轮额外含对照与范围复位。字节数仅计目标响应的解码正文",
              memory: "每轮后每进程工作集及进程生命期峰值，KiB。缺失为 null",
            },
            fixture: fixture && {
              fingerprint: fixture.fingerprint,
              first: fixture.topology[0],
              boundary: fixture.topology.slice(99, 101),
            },
            before,
            after,
            warm: summarize(samples),
          },
          null,
          2,
        ),
      );
    };
    try {
      session = await openRestartableOwnedApp(
        graphGitOverrides(isolated),
        withPluginChoices({ versioning: true, homecli: false }, (root) => {
          fixture = prepare(root, count);
        }),
      );
      const { app, page, vault } = session;
      await page.setViewportSize(viewport);
      await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 60_000 });
      expect(resolve(await app.evaluate(({ app }) => app.getAppPath()))).toBe(resolve(desktopRoot));
      const build = join(desktopRoot, "out/build-info.json");
      const buildBytes = readFileSync(build);
      machine = {
        platform: process.platform,
        desktopBuild: JSON.parse(buildBytes.toString("utf8")),
        arch: process.arch,
        gitHead: runGraphGit(resolve(import.meta.dirname, "../../.."), ["rev-parse", "HEAD"]),
        electron: await app.evaluate(() => process.versions.electron),
        chromium: await app.evaluate(() => process.versions.chrome),
      };
      before = fixture.snapshot();
      for (let iteration = 0; iteration < warmRuns + 2; iteration++) {
        stage = "round " + iteration;
        const calls: GitCall[] = [];
        gitCallsByRound.push(calls);
        const stop = watchGitCalls(page, calls);
        try {
          await round(page, fixture, samples, iteration, resets);
        } finally {
          stop();
        }
        memory.push(await desktopProcessMemory(app, page, vault));
        completed++;
        save();
      }
      stage = "readback";
      after = fixture.snapshot();
      expect(after).toEqual(before);
      for (const summary of summarize(samples)) expect(summary.success).toBe(warmRuns);
      stage = "DOM";
      expect(readFileSync(build).equals(buildBytes)).toBe(true);
      expect(overBudget(), "图谱挂载行数超出视口、预渲染与键盘定位所需范围").toBe(0);
      stage = "complete";
    } finally {
      try {
        if (before && !after) after = fixture.snapshot();
      } finally {
        try {
          save();
          await test.info().attach("graph-cost.json", { path: report, contentType: "application/json" });
        } finally {
          try {
            await session?.close();
          } finally {
            rmSync(isolated, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
          }
        }
      }
    }
  });
}
