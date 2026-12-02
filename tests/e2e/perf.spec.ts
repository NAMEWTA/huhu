/* oxlint-disable typescript/no-explicit-any */
import { _electron as electron, chromium, expect, test, type ElectronApplication, type Locator, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, readlinkSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { HerdrClient, HerdrCore } from "../../packages/herdr-client/src/index.js";
import { OperationLog, SemanticRepository, VaultFiles } from "../../packages/vault/src/index.js";
import { machineId } from "../../packages/vault/src/vault.js";
import { fixtureProcessRunning } from "../../plugins/homecli/test/fixtures/core-cli.js";
import { openImapFixture } from "../../plugins/mail/test/fixtures/imap.js";
import { createScaleVault, seedTaskScrollVault } from "../perf/scale-vault.js";
import { withFixtureCleanup, withFixtureDeadline } from "./helpers/candidate-desktop.js";
import { expectHomecliCoreConnected, openAgentHistory } from "./helpers/homecli-tools.js";
import { openApp, rmTree, root, USER_DATA_ARG } from "./helpers/launch.js";
import { sampleMotion, traceMotion } from "./helpers/motion-perf.js";
import { observeTaskPerformance, observeTaskQuit, observeTerminalFlood, observeTerminalFloodBridge, readTerminalFloodTail } from "./helpers/perf-diagnostics.js";
import { observePluginPerformance } from "./helpers/plugin-perf-diagnostics.js";
import { treeFileRows, treeFolder, treeItem, treeSettled } from "./helpers/tree.js";
import { call as engineCall, engineReady } from "./knowledge/session-slow-bridge.js";

import { journeyMachine, journeyPercentiles, launchJourney, measureNoteJourney, noteScenarios, prepareNotes, seedComments } from "./perf-note-journey.js";

const HERDR = process.env["HUHU_HOMECLI_HC_BIN"] ?? "";

const p95 = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.max(0, Math.ceil(xs.length * 0.95) - 1)] ?? 0;

/**
 * 时间类阈值只在本机 / 专门的性能任务里严格断言：CI 上的共享虚拟机比开发机慢得多、抖动大，
 * 严格断言会让整条流水线随机变红；CI 里仍然测量并写进注解（设置 HUHU_PERF_STRICT=1 可强制严格）。
 */
const STRICT = !process.env["CI"] || process.env["HUHU_PERF_STRICT"] === "1";
function atMost(value: number, max: number): void {
  if (STRICT) expect(value).toBeLessThanOrEqual(max);
}

/** quality.md §3 中可以在 E2E 里自动测量的指标：测量值写进用例注解，超过目标即失败。 */
function note(name: string, value: string) {
  test.info().annotations.push({ type: "perf", description: `${name}: ${value}` });
  console.log(`[perf] ${name}: ${value}`);
}

test("冷启动到工作台可交互 ≤ 3 s；插件停用/启用 ≤ 300 ms；Engine 常驻内存 ≤ 600 MiB（2,000 篇笔记）", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-perf-"));
  for (let i = 0; i < 2000; i++) {
    const dir = path.join(vault, `文件夹${i % 40}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, `笔记${i}.md`), `# 笔记${i}\n\n${"这是一段用来撑大索引的正文，包含发布、计划、复盘等词。".repeat(20)}\n`);
  }
  const t0 = Date.now();
  const app = await electron.launch({ args: [root, "--no-sandbox", USER_DATA_ARG], env: { ...process.env, HUHU_VAULT: vault } });
  let diagnostics: ReturnType<typeof observePluginPerformance> | undefined;
  try {
    const page = await app.firstWindow();
    if (process.env["HUHU_PERF_DIAGNOSTICS"] === "1") diagnostics = observePluginPerformance(page, test.info());
    await expect(page.getByTestId("home-module")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const cold = Date.now() - t0;
    note("冷启动到首页可交互", `${cold} ms（目标 ≤ 3000）`);
    atMost(cold, 3000);

    const ep = await page.evaluate(() => window.huhuHost.engine());
    const call = (capability: string, input: unknown = {}) =>
      page.evaluate(
        async ([e, cap, inp]) => {
          const r = await fetch(`${e.baseUrl}/api/v1/call`, {
            method: "POST",
            headers: { authorization: `Bearer ${e.token}`, "content-type": "application/json" },
            body: JSON.stringify({ capability: cap, input: inp, requestId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() }),
          });
          return r.json();
        },
        [ep, capability, input] as const,
      );
    // 等索引建完再量内存
    await expect.poll(async () => ((await call("vault.search", { query: "笔记1999" })) as any).data?.indexing, { timeout: 60_000 }).toBe(false);

    diagnostics?.mark("index-ready");
    const t1 = Date.now();
    diagnostics?.mark("disable-start", t1);
    expect(((await call("plugins.setEnabled", { id: "inbox", enabled: false })) as any).ok).toBe(true);
    const off = Date.now() - t1;
    diagnostics?.mark("disable-end", t1 + off);
    const t2 = Date.now();
    diagnostics?.mark("enable-start", t2);
    expect(((await call("plugins.setEnabled", { id: "inbox", enabled: true })) as any).ok).toBe(true);
    const on = Date.now() - t2;
    diagnostics?.mark("enable-end", t2 + on);
    note("插件停用 / 启用", `${off} ms / ${on} ms（目标 ≤ 300）`);
    atMost(off, 300);
    atMost(on, 300);

    const runtime = path.join(vault, ".huhu", "runtime");
    const pid = Number(readFileSync(path.join(runtime, readdirSync(runtime).sort().at(-1) as string, "engine.json"), "utf8").match(/"pid":(\d+)/)?.[1]);
    if (process.platform !== "win32") {
      const rssKiB = Number(execFileSync("ps", ["-o", "rss=", "-p", String(pid)], { encoding: "utf8" }).trim());
      note("Engine 常驻内存", `${(rssKiB / 1024).toFixed(0)} MiB（目标 ≤ 600）`);
      expect(rssKiB / 1024).toBeLessThanOrEqual(600);
    }
  } finally {
    try {
      if (diagnostics) await withFixtureDeadline(2_000, () => diagnostics!.attach()).catch(() => console.error("[perf-diagnostics] plugin attachment incomplete"));
    } finally {
      await app.close();
      rmSync(vault, { recursive: true, force: true });
    }
  }
});

test("打开 1 MiB Markdown 到可编辑 ≤ 500 ms", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-perf-"));
  // 真实笔记按段落组织：每行一段（空行分隔）。单个 1 MiB 的超长段落会触发 @lezer/markdown 行内解析（LinkEnd）的超线性回扫，
  // 是上游解析器的已知病态输入（4 MiB 约 10 s），不是“打开 1 MiB 笔记”的典型场景，见 progress.md。
  const line = "这是一行用于测试大文档打开速度的正文，包含 **加粗**、`行内代码` 与 [[链接]]。\n\n";
  writeFileSync(path.join(vault, "大文档.md"), `# 大文档\n\n${line.repeat(Math.ceil((1024 * 1024) / Buffer.byteLength(line)))}`);
  const app = await electron.launch({ args: [root, "--no-sandbox", USER_DATA_ARG], env: { ...process.env, HUHU_VAULT: vault } });
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    const item = treeItem(page, "大文档");
    await expect(item).toBeVisible({ timeout: 20_000 });
    await treeSettled(page); // 启动后的首轮索引会让树重新列举一次；Playwright 的 click 会等行停稳，那段时间不属于“打开文档”
    // 页内计时：t0 = 点击的 pointerdown 时刻，终点 = 编辑区含正文且状态行显示整份文档行数（全文都已载入）。
    // 不用两次 expect().toContain*：它们按 100/250/500/1000 ms 退避轮询，会给结果加上最多 1 s 的量化误差（同一实现测得 215 / 470 / 900 ms 三档）。
    await page.evaluate(() => {
      (window as unknown as { __t0: number }).__t0 = 0;
      document.addEventListener("pointerdown", () => ((window as unknown as { __t0: number }).__t0 = performance.now()), { capture: true, once: true });
    });
    await item.click();
    // 超过 LARGE_DOC_CHARS 的文档默认以源码模式（CodeMirror，视口渲染）打开；富文本表示延后到切换时才构建（P-S3-01）
    const handle = await page.waitForFunction(
      () => {
        const cm = document.querySelector('[data-testid="markdown-editor"] .cm-content');
        const ready = !!cm && (cm.textContent ?? "").includes("大文档") && /\d{4,} 行/.test(document.body.innerText);
        return ready ? performance.now() - (window as unknown as { __t0: number }).__t0 : false;
      },
      null,
      { polling: "raf", timeout: 10_000 },
    );
    const ms = Math.round((await handle.jsonValue()) as number);
    note("打开 1 MiB 文档到可编辑", `${ms} ms（目标 ≤ 500）`);
    atMost(ms, 500);
  } finally {
    await app.close();
    rmSync(vault, { recursive: true, force: true });
  }
});

/** 编辑器探针：keydown → 编辑区 DOM 更新完成的时间（应用自己的处理耗时；不含合成器绘制，Xvfb 没有真实 vsync）。 */
const editProbe = () => {
  const w = window as unknown as { __edit?: number[]; __huhuPerf?: { t0: number; cm: number[]; toString: number[]; onChange: number[] } };
  w.__edit = [];
  w.__huhuPerf = { t0: 0, cm: [], toString: [], onChange: [] };
  let t0 = 0;
  document.addEventListener(
    "keydown",
    () => {
      t0 = performance.now();
      if (w.__huhuPerf) w.__huhuPerf.t0 = t0;
    },
    true,
  );
  new MutationObserver(() => {
    if (t0 > 0) {
      w.__edit?.push(performance.now() - t0);
      t0 = 0;
    }
  }).observe(document.querySelector(".ProseMirror")!, { childList: true, subtree: true, characterData: true });
};

test("编辑输入延迟 p95 ≤ 16 ms（实时预览，5,000 行文档）", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-perf-"));
  const body = Array.from({ length: 5000 }, (_, i) => `第 ${i} 行：这是一段正文，包含 **加粗**、\`代码\` 与 [[链接${i % 50}]]。`).join("\n\n");
  writeFileSync(path.join(vault, "长文.md"), `# 长文\n\n${body}\n`);
  const app = await electron.launch({ args: [root, "--no-sandbox", USER_DATA_ARG], env: { ...process.env, HUHU_VAULT: vault } });
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await treeItem(page, "长文").click();
    const content = page.getByTestId("markdown-editor").locator(".ProseMirror");
    await expect(content).toContainText("长文", { timeout: 15_000 });
    await content.click();
    await page.keyboard.press("ControlOrMeta+Home");
    await page.keyboard.press("ArrowDown");
    await page.evaluate(editProbe);
    // 用 ASCII：Playwright 的 type() 对非 US 键盘字符走 insertText，不派发 keydown，探针会一个样本都没有
    for (let i = 0; i < 80; i++) await page.keyboard.type("a", { delay: 25 });
    await page.waitForTimeout(300);
    const lat = await page.evaluate(() => (window as unknown as { __edit: number[] }).__edit);
    expect(lat.length).toBeGreaterThan(60);
    const stages = await page.evaluate(() => (window as unknown as { __huhuPerf: { cm: number[]; toString: number[]; onChange: number[] } }).__huhuPerf);
    const median = (xs: number[]) => {
      if (xs.length === 0) return "未采到（n=0）";
      const sorted = [...xs].sort((a, b) => a - b);
      return `${sorted[Math.floor(sorted.length / 2)]!.toFixed(1)} ms（n=${sorted.length}）`;
    };
    note("输入延迟分阶段（中位数）", `keydown→CM 事务完成 ${median(stages.cm)}；doc.toString() ${median(stages.toString)}；onChange 同步部分 ${median(stages.onChange)}`);
    const v = p95(lat);
    note("编辑输入延迟（keydown→编辑区 DOM 更新）", `p95 ${v.toFixed(1)} ms，最大 ${Math.max(...lat).toFixed(1)} ms，样本 ${lat.length}（目标 p95 ≤ 16 ms）`);
    atMost(v, 16);
  } finally {
    await app.close();
    rmSync(vault, { recursive: true, force: true });
  }
});

test("任务列表 1,000 行滚动：没有超过 50 ms 的长任务", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-perf-"));
  const collectDiagnostics = process.env["HUHU_PERF_DIAGNOSTICS"] === "1";
  let app: ElectronApplication | undefined;
  let diagnostics: Awaited<ReturnType<typeof observeTaskPerformance>> | undefined;
  try {
    // Measure list scrolling on a populated Vault without live file-import work.
    await seedTaskScrollVault(vault, 1001);
    const seeded = Date.now();
    app = await electron.launch({ args: [root, "--no-sandbox", USER_DATA_ARG], env: { ...process.env, HUHU_VAULT: vault } });
    const page = await app.firstWindow();
    if (collectDiagnostics) {
      diagnostics = await observeTaskPerformance(page, test.info());
      diagnostics.mark("file-writes-done", seeded);
    }
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    await expect(page.getByTestId("task-row")).toHaveCount(1001, { timeout: 30_000 });
    await expect(page.getByTestId("task-row").first()).toBeVisible({ timeout: 30_000 });
    diagnostics?.mark("first-row-visible");
    // 用相邻 rAF 回调的间隔衡量卡顿（本环境不上报 longtask 条目）；正向对照：人为阻塞 120 ms，必须被看到
    const result = await page.evaluate(async (collectDiagnostics) => {
      const frame = () => new Promise<number>((r) => requestAnimationFrame((t) => r(t)));
      const gaps = async (work: (i: number) => void, n: number) => {
        const out: number[] = [];
        let last = await frame();
        for (let i = 0; i < n; i++) {
          work(i);
          const t = await frame();
          out.push(t - last);
          last = t;
        }
        return out;
      };
      const control = await gaps((i) => {
        if (i === 2) {
          const end = performance.now() + 120;
          while (performance.now() < end);
        }
      }, 6);
      const row = document.querySelector('[data-testid="task-row"]') as HTMLElement | null;
      let el: HTMLElement | null = row;
      while (el && el.scrollHeight <= el.clientHeight + 4) el = el.parentElement;
      const target = el ?? document.scrollingElement!;
      const total = target.scrollHeight - target.clientHeight;
      const scrollStart = collectDiagnostics ? performance.timeOrigin + performance.now() : undefined;
      const scroll = await gaps((i) => (target.scrollTop = (total * i) / 90), 91);
      const scrollEnd = collectDiagnostics ? performance.timeOrigin + performance.now() : undefined;
      const rows = document.querySelectorAll<HTMLElement>('[data-testid="task-row"]');
      let diagnostics;
      if (collectDiagnostics) {
        const firstTaskId = rows[0]?.dataset["taskId"];
        const lastTaskId = rows[rows.length - 1]?.dataset["taskId"];
        diagnostics = {
          scrollStart: scrollStart!,
          scrollEnd: scrollEnd!,
          ...(firstTaskId !== undefined ? { firstTaskId } : {}),
          ...(lastTaskId !== undefined ? { lastTaskId } : {}),
          scrollTop: target.scrollTop,
        };
      }
      return {
        controlMax: Math.max(...control),
        longs: scroll.filter((g) => g > 66),
        worst: Math.max(...scroll),
        total,
        rows: rows.length,
        diagnostics,
      };
    }, collectDiagnostics);
    if (result.diagnostics) diagnostics?.recordScroll(result.diagnostics);
    expect(result.controlMax, "帧间隔探针看不到人为的 120 ms 阻塞").toBeGreaterThan(100);
    note("任务列表 1,000 行滚动", `帧间隔最大 ${result.worst.toFixed(0)} ms，超过 66 ms（约 4 帧）的有 ${result.longs.length} 次；可滚动高度 ${result.total}px；DOM 行数 ${result.rows}`);
    expect(result.total).toBeGreaterThan(0);
    // 目标：没有 >50 ms 的卡顿；帧间隔量化为 16.7 ms，>50 ms 即至少 4 帧（>66 ms）才会被算作一次卡顿
    if (STRICT) expect(result.longs).toEqual([]);
    const pendingRows = page.getByTestId("task-list").getByTestId("task-row");
    await pendingRows.nth(39).getByTestId("task-path").focus();
    await page.keyboard.press("Tab");
    await expect(pendingRows.nth(40).getByTestId("task-status")).toBeFocused();
  } finally {
    try {
      await diagnostics?.finishProfile();
      await diagnostics?.attach("before-close");
      if (collectDiagnostics && app) await observeTaskQuit(app, vault);
    } finally {
      diagnostics?.mark("app.close-start");
      try {
        await app?.close();
      } finally {
        diagnostics?.mark("app.close-settled");
        rmTree(vault);
        await diagnostics?.attach("after-close");
      }
    }
  }
});

async function stopTerminalPerfCore(vault: string, runtime: string, coreStarted: boolean): Promise<void> {
  const meta = path.join(vault, ".huhu", "vault.json");
  if (!coreStarted && !existsSync(meta)) return;
  const { id: vaultId } = JSON.parse(readFileSync(meta, "utf8")) as { id: string };
  const machine = machineId();
  const core = new HerdrCore({ bin: HERDR, vaultId, machineId: machine, runtimeDir: path.join(vault, ".huhu", "runtime", machine, "herdr") });
  const filename = path.basename(core.endpoint);
  const endpoint = path.join(runtime, filename);
  const holderPrefix = `${path.basename(filename, ".sock")}.holder`;
  const socket = lstatSync(endpoint, { throwIfNoEntry: false });
  if (coreStarted && !socket) throw new Error("已连接的终端性能夹具缺少 Core socket，无法确认停止");
  const pids: number[] = [];
  if (socket) {
    if (!socket.isSocket() || socket.uid !== process.getuid?.()) throw new Error("终端性能夹具的 Core socket 类型或所有者不符");
    const client = new HerdrClient({ endpoint });
    const deadline = AbortSignal.timeout(8_000);
    try {
      await client.connect(deadline);
      const status = await client.call<{ pid: number; holders: { pid: number }[] }>("server.status", {}, deadline);
      if (!Array.isArray(status.holders)) throw new Error("缺少终端性能夹具的 holder 身份");
      pids.push(status.pid, ...status.holders.map(({ pid }) => pid));
      if (pids.some((pid) => !Number.isSafeInteger(pid) || pid <= 0)) throw new Error("终端性能夹具返回无效的 Core 或 holder PID");
      if (process.platform === "linux") expect(readlinkSync(`/proc/${status.pid}/exe`), "终端性能夹具的 Core 可执行文件").toBe(realpathSync(HERDR));
      expect(await client.call("server.stop", {}, deadline), "终端性能夹具的 Core 停止回执").toMatchObject({ stopped: true });
    } finally {
      client.close();
    }
  }
  await expect
    .poll(
      () => ({
        pids: pids.filter(fixtureProcessRunning),
        sockets: readdirSync(runtime).filter((name) => name === filename || name === `${holderPrefix}.sock` || (name.startsWith(`${holderPrefix}.`) && name.endsWith(".sock"))),
      }),
      { timeout: 8_000, message: "终端性能夹具的 Core 与 holder 已退出" },
    )
    .toEqual({ pids: [], sockets: [] });
}

type TerminalPerfCloseTiming = {
  closeStartedAt: number | null;
  closeSettledAt: number | null;
  closeDeadlineAt: number | null;
  closeError: string | null;
  closeLateSettledAt: number | null;
  enginePid: number | null;
  engineDescriptorRemoved: boolean | null;
};

async function closeTerminalPerfDesktop(launch: Promise<ElectronApplication>, vault: string, timing: TerminalPerfCloseTiming, coreStarted: boolean) {
  let stoppedWaiting = false;
  // Give observer setup its own budget so it cannot use time reserved for close.
  await withFixtureDeadline(1_000, async () => {
    const app = await launch;
    if (!stoppedWaiting) await observeTaskQuit(app, vault);
  }).catch(() => {
    stoppedWaiting = true;
    console.error("[huhu-task-quit] " + JSON.stringify({ event: "main-observers-wait-skipped", at: Date.now() }));
  });

  let operationSettled = false;
  try {
    const descriptor = path.join(vault, ".huhu", "runtime", machineId(), "engine.json");
    // Desktop may spend 3 s checking and 3 s flushing, then wait up to 15 s for Engine stop.
    const desktopPid = await withFixtureDeadline(24_000, async () => {
      let lateError: string | null = null;
      try {
        const app = await launch;
        try {
          const pid = app.process().pid;
          if (!pid) throw new Error("终端性能夹具缺少 Electron PID");
          if (coreStarted || existsSync(descriptor)) {
            const { pid: enginePid } = JSON.parse(readFileSync(descriptor, "utf8")) as { pid: number };
            if (!Number.isSafeInteger(enginePid) || enginePid <= 0) throw new Error("终端性能夹具返回无效的 Engine PID");
            timing.enginePid = enginePid;
          }
          return pid;
        } finally {
          timing.closeStartedAt = Date.now();
          await app.close();
        }
      } catch (error) {
        if (timing.closeDeadlineAt !== null) lateError = error instanceof Error ? error.message : String(error);
        throw error;
      } finally {
        operationSettled = true;
        if (timing.closeStartedAt !== null) {
          const at = Date.now();
          if (timing.closeDeadlineAt === null) {
            timing.closeSettledAt = at;
          } else {
            timing.closeLateSettledAt = at;
            console.error("[huhu-task-quit] " + JSON.stringify({ event: "app.close-late-settled", at, closeError: lateError }));
          }
        }
      }
    });
    const pids = timing.enginePid === null ? [desktopPid] : [desktopPid, timing.enginePid];
    await expect.poll(() => pids.filter(fixtureProcessRunning), { timeout: 3_000, message: "终端性能夹具的 Electron 与 Engine 已退出" }).toEqual([]);
    if (timing.enginePid !== null) {
      timing.engineDescriptorRemoved = !existsSync(descriptor);
      expect(timing.engineDescriptorRemoved, "Engine 应在正常停机时移除端点描述符").toBe(true);
    }
  } catch (error) {
    if (!operationSettled) timing.closeDeadlineAt = Date.now();
    timing.closeError = error instanceof Error ? error.message : String(error);
    throw error;
  }
}

type TerminalPerfFixture = {
  vault: string;
  signal: AbortSignal;
  coreStarted: boolean;
  bridge?: ReturnType<typeof observeTerminalFloodBridge>;
  launch(): Promise<ElectronApplication>;
};

const terminalPerfTest = test.extend<{ terminalPerf: TerminalPerfFixture }>({
  terminalPerf: [
    async ({ browserName }, use, info) => {
      void browserName;
      info.skip(!existsSync(HERDR) || process.platform === "win32", "需要 Herdr Core 与 POSIX shell（yes）");
      const directory = mkdtempSync(path.join("/tmp", "huhu-flood-"));
      const vault = path.join(directory, "vault");
      const runtime = path.join(directory, "runtime");
      const teardown = new AbortController();
      const collectDiagnostics = process.env["HUHU_PERF_DIAGNOSTICS"] === "1";
      // Quit observation starts only after the measurement, so it stays on to localize the intermittent CI close stall.
      const closeTiming: TerminalPerfCloseTiming = {
        closeStartedAt: null,
        closeSettledAt: null,
        closeDeadlineAt: null,
        closeError: null,
        closeLateSettledAt: null,
        enginePid: null,
        engineDescriptorRemoved: null,
      };
      let launch: Promise<ElectronApplication> | undefined;
      let desktopClosed = false;
      let coreStopped = false;
      let directoryRemoved = false;
      const fixture: TerminalPerfFixture = {
        vault,
        signal: teardown.signal,
        coreStarted: false,
        async launch() {
          teardown.signal.throwIfAborted();
          launch = electron.launch({
            args: [root, "--no-sandbox", USER_DATA_ARG],
            env: { ...process.env, HUHU_VAULT: vault, HUHU_HOMECLI_HC_BIN: HERDR, XDG_RUNTIME_DIR: runtime },
            timeout: info.timeout,
          });
          const app = await launch;
          teardown.signal.throwIfAborted();
          if (collectDiagnostics) fixture.bridge = observeTerminalFloodBridge(app);
          return app;
        },
      };
      await withFixtureCleanup(async () => {
        mkdirSync(vault, { mode: 0o700 });
        mkdirSync(runtime, { mode: 0o700 });
        await use(fixture);
      }, [
        [
          `关闭终端性能夹具的 Electron（${directory}）`,
          async () => {
            teardown.abort();
            if (launch) await closeTerminalPerfDesktop(launch, vault, closeTiming, fixture.coreStarted);
            desktopClosed = true;
          },
        ],
        [
          `停止并核对终端性能夹具的 Core（${directory}）`,
          async () => {
            await stopTerminalPerfCore(vault, runtime, fixture.coreStarted);
            coreStopped = true;
          },
        ],
        [
          "删除已确认退出的终端性能夹具目录",
          () => {
            if (!desktopClosed || !coreStopped) return;
            rmTree(directory);
            directoryRemoved = true;
          },
        ],
        [
          "记录终端性能夹具清理结果",
          () =>
            withFixtureDeadline(2_000, () =>
              info.attach("terminal-flood-cleanup.json", {
                body: JSON.stringify({ directory, testStatus: info.status, desktopLaunchAttempted: launch !== undefined, desktopClosed, coreStarted: fixture.coreStarted, coreStopped, directoryRemoved, ...closeTiming }),
                contentType: "application/json",
              }),
            ),
        ],
        [
          "记录关停前后的终端桥统计",
          async () => {
            const bridge = fixture.bridge?.finish();
            if (!bridge) return;
            await withFixtureDeadline(2_000, () => info.attach("terminal-flood-bridge.json", { body: JSON.stringify(bridge), contentType: "application/json" })).catch(() =>
              console.error("[perf-diagnostics] terminal bridge attachment incomplete"),
            );
          },
        ],
      ]);
    },
    // Allow observer setup, 24 s close, 3 s exit verification, 8 s Core RPC, 8 s poll, and cleanup evidence after timeout.
    { timeout: 55_000 },
  ],
});

terminalPerfTest("终端吞吐：10 MiB 输出期间界面输入响应 p95 ≤ 100 ms", async ({ terminalPerf }) => {
  test.setTimeout(120_000);
  const { vault, signal } = terminalPerf;
  const app = await terminalPerf.launch();
  // The runner may stop waiting at the test timeout while an already issued Playwright call is still settling.
  signal.throwIfAborted();
  const page = await app.firstWindow();
  const diagnostics = process.env["HUHU_PERF_DIAGNOSTICS"] === "1";
  const tailOf = (round: number) => `FLOOD-DONE-42-10485760-R${round}`;
  const traffic = diagnostics ? observeTerminalFlood(page, tailOf(1)) : undefined;
  signal.throwIfAborted();
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  signal.throwIfAborted();
  await page.getByRole("button", { name: "homecli" }).first().click();
  signal.throwIfAborted();
  await page.getByRole("button", { name: "新终端", exact: true }).click();
  signal.throwIfAborted();
  await page.getByTestId("launch-shell").click();
  signal.throwIfAborted();
  const terminal = page.getByTestId("terminal-view");
  await expect(terminal).toHaveAttribute("data-state", "open", { timeout: 15_000 });
  terminalPerf.coreStarted = true;
  signal.throwIfAborted();
  await expectHomecliCoreConnected(page);
  const sessionId = diagnostics ? await terminal.evaluate((view) => view.closest("[data-session-id]")?.getAttribute("data-session-id") ?? null).catch(() => null) : null;
  terminalPerf.bridge?.select(sessionId);
  signal.throwIfAborted();
  await openAgentHistory(page);
  signal.throwIfAborted();
  const search = page.getByTestId("homecli-history").getByRole("searchbox", { name: "搜索会话历史", exact: true });
  await expect(search).toBeVisible();
  const gate = path.join(vault, ".huhu", "perf-flood-start");
  const quotedGate = `'${gate.replaceAll("'", "'\"'\"'")}'`;
  type KeySample = { round: number; key: string; at: number; phase: "before" | "during" | "after"; valueBefore: number; inputAt?: number; valueAfter?: number; firstFrameAt?: number; latency?: number };
  type RoundWindow = { round: number; releasedAt: number; deadline: number; signaledAt: number | null; firstOutputAt: number | null; tailAt: number | null; tailShown: boolean };
  type RowObservation = { originalDetachedAt: number | null; replacements: number; firstReplacementAt: number | null; originalRowsAtSnapshot: boolean; visibleTailAtSnapshot: boolean };
  type FloodWindow = Window & {
    __huhuFloodDone: () => Promise<void>;
    __huhuFloodRound: (round: number, pattern: string, tail: string) => void;
    __huhuFinishFloodRows?: () => void;
    __flood: { focusedAt: number; firstOutputAt: number | null; tailAt: number | null; pending: number; keys: KeySample[]; rows?: RowObservation };
  };
  let signaledAt: number | undefined;
  const resetSignal = () => {
    signaledAt = undefined;
  };
  signal.throwIfAborted();
  await page.exposeFunction("__huhuFloodDone", () => {
    signaledAt = Date.now();
  });
  signal.throwIfAborted();
  await page.locator(".xterm-helper-textarea").focus();
  // 等待只发生在生产者启动前。放行后仍使用原来的满速 10 MiB 管道。
  signal.throwIfAborted();
  await page.keyboard.type(
    `for r in 1 2 3 4; do while [ ! -f ${quotedGate}.$r ]; do [ ! -f ${quotedGate}.stop ] || break 2; sleep 0.01; done; count=$(yes R\${r}23456789abcdef | head -c 10485760 | tee /dev/tty | wc -c); echo FLOOD-DONE-$((6*7))-$count-R$r; done`,
  );
  signal.throwIfAborted();
  await page.keyboard.press("Enter");
  signal.throwIfAborted();
  await search.focus();
  signal.throwIfAborted();
  const focusedAt = await search.evaluate(
    (input, { diagnostics, sessionId }) => {
      if (!(input instanceof HTMLInputElement) || input.type !== "search" || document.activeElement !== input) throw new Error("真实会话搜索框未获得焦点");
      const w = window as unknown as FloodWindow;
      const now = () => performance.timeOrigin + performance.now();
      const probe: FloodWindow["__flood"] = { focusedAt: now(), firstOutputAt: null, tailAt: null, pending: 0, keys: [] };
      w.__flood = probe;
      let activeRound = 0;
      let outputObserver: MutationObserver | undefined;
      w.__huhuFloodRound = (round, pattern, tail) => {
        outputObserver?.disconnect();
        const rows = document.querySelector('[data-testid="terminal-view"] .xterm-rows');
        if (!rows) throw new Error("终端输出行未挂载");
        activeRound = round;
        probe.firstOutputAt = null;
        probe.tailAt = null;
        const observer = new MutationObserver(() => {
          const text = rows.textContent ?? "";
          if (probe.firstOutputAt === null && text.split(pattern, 4).length === 4) probe.firstOutputAt = now();
          if (!text.includes(tail)) return;
          probe.tailAt = now();
          observer.disconnect();
          void w.__huhuFloodDone();
        });
        observer.observe(rows, { subtree: true, childList: true, characterData: true });
        outputObserver = observer;
        if (round !== 1 || !diagnostics) return;
        const state: RowObservation = { originalDetachedAt: null, replacements: 0, firstReplacementAt: null, originalRowsAtSnapshot: false, visibleTailAtSnapshot: false };
        probe.rows = state;
        const scope = sessionId ? `[data-session-id="${CSS.escape(sessionId)}"] ` : "";
        const currentRows = () => document.querySelector(`${scope}[data-testid="terminal-view"] .xterm-rows`);
        let observedRows = rows;
        const watchRows = new MutationObserver(() => {
          if (observedRows.isConnected) return;
          state.originalDetachedAt ??= now();
          const next = currentRows();
          if (!next || next === observedRows) return;
          observedRows = next;
          state.replacements++;
          state.firstReplacementAt ??= now();
        });
        watchRows.observe(document.body, { childList: true, subtree: true });
        w.__huhuFinishFloodRows = () => {
          watchRows.disconnect();
          const current = currentRows();
          state.originalRowsAtSnapshot = current === rows;
          state.visibleTailAtSnapshot = current?.textContent?.includes(tail) ?? false;
        };
      };
      input.addEventListener(
        "keydown",
        (event) => {
          if (!event.isTrusted || event.target !== input || (event.key !== "a" && event.key !== "Backspace")) return;
          const start = performance.now();
          const phase = probe.tailAt !== null ? "after" : probe.firstOutputAt !== null ? "during" : "before";
          const sample: KeySample = { round: activeRound, key: event.key, at: performance.timeOrigin + start, phase, valueBefore: input.value.length };
          probe.keys.push(sample);
          if (phase !== "during") return;
          probe.pending++;
          requestAnimationFrame(() => {
            sample.firstFrameAt = now();
            requestAnimationFrame(() => {
              sample.latency = performance.now() - start;
              probe.pending--;
            });
          });
        },
        true,
      );
      input.addEventListener(
        "input",
        (event) => {
          const sample = probe.keys.at(-1);
          if (!sample || !event.isTrusted || event.target !== input) return;
          sample.inputAt = now();
          sample.valueAfter = input.value.length;
        },
        true,
      );
      return probe.focusedAt;
    },
    { diagnostics, sessionId },
  );
  const rows = terminal.locator(".xterm-rows");
  const windows: RoundWindow[] = [];
  const minimumSamples = 10;
  let keys: KeySample[] = [];
  let dispatched = 0;
  // A fast machine drains one 10 MiB flood in a few key round trips.
  for (let round = 1; round <= 4; round++) {
    signal.throwIfAborted();
    const tail = tailOf(round);
    await page.evaluate(({ round, pattern, tail }) => (window as unknown as FloodWindow).__huhuFloodRound(round, pattern, tail), { round, pattern: `R${round}23456789abcdef`, tail });
    signal.throwIfAborted();
    resetSignal();
    const releasedAt = Date.now();
    const deadline = releasedAt + 20_000;
    if (round === 1) {
      if (sessionId) traffic?.start(sessionId, deadline);
      terminalPerf.bridge?.start(releasedAt, deadline);
    }
    writeFileSync(`${gate}.${round}`, "");
    for (; signaledAt === undefined && Date.now() < deadline; dispatched++) {
      signal.throwIfAborted();
      await page.keyboard.press(dispatched % 2 === 0 ? "a" : "Backspace");
    }
    // 窗口结束后仍等待窗内按键的两帧回调，保留慢样本。
    signal.throwIfAborted();
    await page.waitForFunction(() => (window as unknown as FloodWindow).__flood.pending === 0, null, { timeout: 10_000 });
    signal.throwIfAborted();
    const probe = await page.evaluate((round) => {
      const w = window as unknown as FloodWindow;
      if (round === 1) w.__huhuFinishFloodRows?.();
      return w.__flood;
    }, round);
    signal.throwIfAborted();
    const tailShown = await expect(rows)
      .toContainText(tail)
      .then(
        () => true,
        () => false,
      );
    signal.throwIfAborted();
    const { firstOutputAt, tailAt } = probe;
    keys = probe.keys;
    windows.push({ round, releasedAt, deadline, signaledAt: signaledAt ?? null, firstOutputAt, tailAt, tailShown });
    if (round === 1 && traffic) {
      const webSocketSnapshotAt = Date.now();
      const sockets = traffic.finish(sessionId);
      const coreReadStartedAt = Date.now();
      const core = sessionId === null ? { status: "no-session" } : await withFixtureDeadline(4_000, () => readTerminalFloodTail(page, sessionId, tail)).catch(() => ({ status: "unavailable" }));
      signal.throwIfAborted();
      const coreReadFinishedAt = Date.now();
      await withFixtureDeadline(2_000, () =>
        test.info().attach("terminal-flood-stages.json", {
          body: JSON.stringify({ sessionId, releasedAt, deadline, webSocketSnapshotAt, sockets, dom: probe.rows, coreReadStartedAt, coreReadFinishedAt, core, bridge: terminalPerf.bridge?.snapshot() }),
          contentType: "application/json",
        }),
      ).catch(() => console.error("[perf-diagnostics] terminal stage attachment incomplete"));
      signal.throwIfAborted();
    }
    if (tailAt === null || tailAt > deadline || firstOutputAt === null || !tailShown) break;
    if (keys.filter(({ phase }) => phase === "during").length >= minimumSamples) break;
  }
  writeFileSync(`${gate}.stop`, "");
  const during = keys.filter(({ phase }) => phase === "during");
  const thirds = [0, 0, 0];
  for (const { round, at } of during) {
    const { firstOutputAt, tailAt } = windows[round - 1]!;
    if (firstOutputAt === null || tailAt === null || tailAt <= firstOutputAt) continue;
    const index = Math.min(2, Math.floor(((at - firstOutputAt) * 3) / (tailAt - firstOutputAt)));
    thirds[index] = thirds[index]! + 1;
  }
  const evidence = {
    windows,
    focusedAt,
    dispatched,
    before: keys.filter(({ phase }) => phase === "before").length,
    during: during.length,
    after: keys.filter(({ phase }) => phase === "after").length,
    thirds,
  };
  note("终端洪流采样窗口", JSON.stringify(evidence));
  await test.info().attach("terminal-flood-keys.json", {
    body: JSON.stringify({ ...evidence, keys }, null, 2),
    contentType: "application/json",
  });
  signal.throwIfAborted();
  // The browser records the tail before notifying Node. A tail seen during frame drain can be too late.
  for (const { round, tailAt, deadline, firstOutputAt, tailShown } of windows) {
    expect(tailAt !== null && tailAt <= deadline, `第 ${round} 轮必须在放行后 20 秒内观察到实际洪流尾标`).toBe(true);
    expect(firstOutputAt, `第 ${round} 轮必须观察到实际终端输出开始`).not.toBeNull();
    expect(tailShown, `第 ${round} 轮必须显示实际洪流尾标`).toBe(true);
  }
  expect(
    during.every(({ inputAt, valueBefore, valueAfter, key }) => typeof inputAt === "number" && valueAfter === (key === "a" ? valueBefore + 1 : Math.max(0, valueBefore - 1))),
    "窗内按键必须产生真实输入事件并修改搜索框内容",
  ).toBe(true);
  expect(during.length, `${windows.length} 轮洪流期间的按键样本仍太少`).toBeGreaterThanOrEqual(minimumSamples);
  const lat = during.map(({ latency }) => latency!);
  const v = p95(lat);
  note("终端 10 MiB 输出期间输入响应", `p95 ${v.toFixed(1)} ms，最大 ${Math.max(...lat).toFixed(1)} ms，样本 ${lat.length}（目标 ≤ 100）`);
  atMost(v, 100);
});

test("scale-vault（10,000 篇笔记 / 1,000 任务 / 1,000 档案）：打开到文件树可用 ≤ 6 s；索引在后台完成；Engine 内存 ≤ 600 MiB", async () => {
  test.skip(process.platform === "win32", "在 Windows 上生成 10,000 个文件要十几分钟；规模性能只在 Linux / macOS 与专门的性能任务里测");
  test.setTimeout(600_000);
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-scale-e2e-"));
  const tg = Date.now();
  const made = await createScaleVault(vault);
  note("scale-vault 生成", `${made.notes} 篇 / ${made.tasks} 任务 / ${made.archives} 档案，${Date.now() - tg} ms`);
  const t0 = Date.now();
  const app = await electron.launch({ args: [root, "--no-sandbox", USER_DATA_ARG], env: { ...process.env, HUHU_VAULT: vault } });
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 60_000 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    // 笔记都在文件夹里：展开第一个文件夹并看到其中的笔记，才算文件树可用
    await treeFolder(page, "文件夹0").first().click({ timeout: 60_000 });
    await expect(treeFileRows(page).first()).toBeVisible({ timeout: 60_000 }); // 展开后出现真实的文件行
    const tree = Date.now() - t0;
    note("打开 scale-vault 到文件树可用", `${tree} ms（目标 ≤ 6000）`);
    atMost(tree, 6000);

    const ep = await page.evaluate(() => window.huhuHost.engine());
    const call = (capability: string, input: unknown = {}) =>
      page.evaluate(
        async ([e, cap, inp]) => {
          const r = await fetch(`${e.baseUrl}/api/v1/call`, {
            method: "POST",
            headers: { authorization: `Bearer ${e.token}`, "content-type": "application/json" },
            body: JSON.stringify({ capability: cap, input: inp, requestId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() }),
          });
          return r.json();
        },
        [ep, capability, input] as const,
      );
    await expect.poll(async () => ((await call("vault.search", { query: "笔记9999" })) as any).data?.indexing, { timeout: 120_000 }).toBe(false);
    note("scale-vault 索引完成（自启动起）", `${Date.now() - t0} ms`);
    const tasks = ((await call("tasks.list", { category: "all" })) as any).data as unknown[];
    expect(tasks.length).toBe(1000);

    const runtime = path.join(vault, ".huhu", "runtime");
    const pid = Number(readFileSync(path.join(runtime, readdirSync(runtime).sort().at(-1) as string, "engine.json"), "utf8").match(/"pid":(\d+)/)?.[1]);
    if (process.platform !== "win32") {
      const rssKiB = Number(execFileSync("ps", ["-o", "rss=", "-p", String(pid)], { encoding: "utf8" }).trim());
      note("scale-vault Engine 常驻内存", `${(rssKiB / 1024).toFixed(0)} MiB（目标 ≤ 600）`);
      expect(rssKiB / 1024).toBeLessThanOrEqual(600);
    }
  } finally {
    await app.close();
    rmSync(vault, { recursive: true, force: true });
  }
});

// HUHU_NOTE_PERF=1 HUHU_NOTE_PERF_SAMPLES=20 pnpm e2e tests/e2e/perf.spec.ts -g "F09 笔记旅程" --workers=1 --retries=0
// 每样本独立启动 Renderer + Engine，OS 文件缓存不清除。冷开为首次打开目标，热切换为该目标从后台回到前台。
for (const scenario of noteScenarios) {
  test(`F09 笔记旅程 · ${scenario}`, async () => {
    test.skip(process.env["HUHU_NOTE_PERF"] !== "1", "按需运行三种笔记性能夹具");
    const count = Number(process.env["HUHU_NOTE_PERF_SAMPLES"] ?? 20);
    expect(Number.isSafeInteger(count) && count > 0).toBe(true);
    test.setTimeout(120_000 + count * 120_000);
    const workdir = mkdtempSync(path.join(tmpdir(), "huhu-note-journey-"));
    const vault = path.join(workdir, "vault");
    mkdirSync(vault);
    try {
      const fixture = prepareNotes(vault, scenario);
      if (fixture.threads) {
        const { app, page } = await launchJourney(vault, path.join(workdir, "seed-profile"));
        try {
          await seedComments(page, fixture.original);
        } finally {
          await app.close();
        }
      }
      const samples = [];
      for (let i = 0; i < count; i++) {
        const { app, page } = await launchJourney(vault, path.join(workdir, `profile-${i}`));
        try {
          const machine = await journeyMachine(app);
          samples.push({ machine, metrics: await measureNoteJourney(app, page, vault, fixture) });
        } finally {
          await app.close();
        }
        writeFileSync(fixture.file, fixture.original);
      }
      const { files, bytes, threads, repliesPerThread } = fixture;
      const evidence = { scenario, fixture: { files, bytes, threads, repliesPerThread }, sampleCount: count, samples, percentiles: journeyPercentiles(samples.map(({ metrics }) => metrics)) };
      const report = test.info().outputPath("note-journey.json");
      writeFileSync(report, JSON.stringify(evidence, null, 2));
      await test.info().attach("note-journey.json", { path: report, contentType: "application/json" });
      note(scenario, JSON.stringify({ sampleCount: count, ...evidence.percentiles }));
    } finally {
      rmTree(workdir);
    }
  });
}

test("F09 Agent 历史分页与原记录预览", async () => {
  test.skip(process.env.HUHU_AGENT_HISTORY_PERF !== "1", "按需采集历史分页");
  test.setTimeout(90_000);
  const directory = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-f09-history-")));
  const codex = path.join(directory, "codex");
  const rolls = path.join(codex, "sessions", "2026", "09", "01");
  const pi = path.join(directory, "pi");
  let fixture: Awaited<ReturnType<typeof openApp>> | undefined;
  await withFixtureCleanup(async () => {
    mkdirSync(rolls, { recursive: true });
    mkdirSync(pi);
    const jsonl = (...rows: object[]) => rows.map((row) => JSON.stringify(row) + "\n").join("");
    const writeCodex = (cwd: string, id: string, title: string) => {
      const file = path.join(rolls, `rollout-${id}.jsonl`);
      writeFileSync(file, jsonl({ type: "session_meta", payload: { id, cwd } }, { type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: title }] } }));
      return file;
    };
    const writePi = (cwd: string, id: string, title: string) => {
      const file = path.join(pi, `${id}.jsonl`);
      writeFileSync(file, jsonl({ type: "session", version: 3, id, cwd }, { type: "message", message: { role: "user", content: title } }));
      return file;
    };
    fixture = await openApp({ CODEX_HOME: codex, PI_CODING_AGENT_SESSION_DIR: pi, CLAUDE_CONFIG_DIR: path.join(directory, "empty") }, (vault) => {
      const cwd = realpathSync(vault);
      const old = new Date("2026-09-01T00:00:00Z");
      for (const file of [writeCodex(cwd, "f09-codex", "Codex 原有记录"), writePi(cwd, "f09-pi", "Pi 原有记录")]) utimesSync(file, old, old);
      for (let index = 0; index < 2_001; index++) {
        writeCodex(directory, `outside-${index}`, "异 Space");
        writePi(directory, `outside-${index}`, "异 Space");
      }
      for (let index = 0; index < 50; index++) writePi(cwd, `inside-${index}`, `较新记录 ${index}`);
    });
    const { page } = fixture;
    await engineReady(page);
    const [space] = await engineCall<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
    const samples: { stage: string; wallMs: number; responseBytes: number }[] = [];
    const measure = async <T>(stage: string, capability: string, input: object) => {
      const start = performance.now();
      const result = await engineCall<T>(page, capability, input);
      samples.push({ stage, wallMs: performance.now() - start, responseBytes: Buffer.byteLength(JSON.stringify(result)) });
      return result;
    };
    type Entry = { provider: string; nativeSessionId: string; historyId: string; revision: string; title: string };
    type History = { entries: Entry[]; total: number; nextOffset: number | null };
    const scope = { spaceId: space!.id };
    const first = await measure<History>("first-page", "homecli.history.local.list", { ...scope, limit: 50 });
    expect(first).toMatchObject({ total: 52, nextOffset: 50 });
    expect(first.entries.map(({ title }) => title).sort()).toEqual(Array.from({ length: 50 }, (_, index) => `较新记录 ${index}`).sort());
    const second = await measure<History>("second-page", "homecli.history.local.list", { ...scope, limit: 50, offset: 50 });
    expect(second).toMatchObject({ total: 52, nextOffset: null });
    expect(second.entries.map(({ title }) => title).sort()).toEqual(["Codex 原有记录", "Pi 原有记录"]);
    for (const { provider, nativeSessionId, historyId, revision, title } of second.entries) {
      const transcript = await measure(`${provider}-preview`, "homecli.history.local.read", { ...scope, provider, nativeSessionId, historyId, historyRevision: revision });
      expect(transcript).toMatchObject({ truncated: false, messages: [{ role: "user", text: title }] });
    }
    await test.info().attach("f09-homecli-history", { body: JSON.stringify({ outside: 4_002, visible: 52, samples }), contentType: "application/json" });
  }, [
    ["关闭历史测量桌面", () => fixture?.close()],
    ["清理独立历史目录", () => rmTree(directory)],
  ]);
});

test("F12 同一 MIME 邮件正文的首次读取和重复读取", async () => {
  test.skip(process.env.HUHU_MAIL_PERF !== "1", "按需采集本地 IMAP 正文成本");
  test.setTimeout(90_000);
  const title = "F12 MIME fixture";
  const body = "F12 known body " + "record data\r\n".repeat(8_192);
  const source = [
    "From: Sender <sender@example.test>",
    "To: fixture@example.test",
    `Subject: ${title}`,
    "MIME-Version: 1.0",
    'Content-Type: multipart/alternative; boundary="f12-fixture"',
    "",
    "--f12-fixture",
    'Content-Type: text/plain; charset="utf-8"',
    "",
    body,
    "--f12-fixture",
    'Content-Type: text/html; charset="utf-8"',
    "",
    "<p>F12 known HTML</p>",
    "--f12-fixture--",
    "",
  ].join("\r\n");
  const imap = await openImapFixture({ allowIdle: false, message: { uid: 1, uidValidity: 42, subject: title, source } });
  let fixture: Awaited<ReturnType<typeof openApp>> | undefined;
  await withFixtureCleanup(async () => {
    fixture = await openApp();
    const { page } = fixture;
    await engineReady(page);
    const endpoint = { host: "127.0.0.1", port: imap.port, security: "none" };
    const { setupId } = await engineCall<{ setupId: string }>(page, "mail.accounts.testConnection", {
      settings: { provider: "custom_imap", email: "fixture@example.test", label: title, auth: "password", imap: endpoint, smtpEnabled: false, smtp: endpoint },
      password: "f12-loopback-fixture",
    });
    const { accountId } = await engineCall<{ accountId: string }>(page, "mail.accounts.save", { setupId, folders: ["INBOX"] });
    const folder = { accountId, folder: "INBOX" };
    const { message } = await engineCall<{ message: { localMessageId: string } }>(page, "mail.sync.refresh", folder);
    const key = { ...folder, localMessageId: message.localMessageId };
    const fetches = imap.fetchRequests.length;
    const samples = [];
    let digest: string | undefined;
    for (let n = 0; n < 6; n++) {
      const start = performance.now();
      const result = await engineCall<{ state: string; sourceDigest: string; body: { text: string; untrustedHtml: string } }>(page, "mail.messages.loadBody", key);
      const wallMs = performance.now() - start;
      expect(result).toMatchObject({ state: "ready", body: { untrustedHtml: expect.stringContaining("F12 known HTML") } });
      expect(result.body.text.replaceAll("\r\n", "\n").trim()).toBe(body.replaceAll("\r\n", "\n").trim());
      expect(result.sourceDigest).toEqual(expect.any(String));
      digest ??= result.sourceDigest;
      expect(result.sourceDigest).toBe(digest);
      samples.push({ kind: n === 0 ? "first-body-read" : "repeat-body-read", wallMs, responseBytes: Buffer.byteLength(JSON.stringify(result)) });
    }
    expect(imap.fetchRequests).toHaveLength(fetches);
    await test.info().attach("f12-mime-journey", { body: JSON.stringify({ fixtureMessages: 1, mimeBytes: Buffer.byteLength(source), samples, extraImapFetches: 0 }), contentType: "application/json" });
  }, [
    ["关闭邮件测量桌面", () => fixture?.close()],
    ["关闭 IMAP 夹具", () => imap.close()],
  ]);
});

test("F23 大库正文保存记录路径树 RPC、字节和交互耗时", async () => {
  const testInfo = test.info();
  test.setTimeout(90_000);
  const name = "F23-measure.md";
  const note = "# 测量\n\n原始正文\n";
  const fixture = await openApp({}, (directory) => {
    writeFileSync(path.join(directory, name), note);
    for (let folder = 0; folder < 50; folder++) {
      const dir = path.join(directory, `批量${folder}`);
      mkdirSync(dir);
      for (let n = 0; n < 100; n++) writeFileSync(path.join(dir, `笔记${n}.md`), note);
    }
  });
  const { page, vault, close } = fixture;
  const requestCaps = new Set(["vault.indexEntries", "vault.indexSnapshot"]);
  let appearance: string | null | undefined;
  let initialAutosave: boolean | undefined;
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    await page.getByRole("button", { name: "设置", exact: true }).first().click();
    await page.getByTestId("settings-nav-editor").click();
    const autosave = page.getByRole("switch", { name: "自动保存" });
    appearance = await page.evaluate(() => localStorage.getItem("huhu.appearance"));
    initialAutosave = await autosave.isChecked();
    if (initialAutosave) await autosave.click();
    await expect(autosave).not.toBeChecked();
    const initialTree = page.waitForResponse((response) => {
      if (!response.url().endsWith("/api/v1/call")) return false;
      const sent = response.request().postDataJSON() as { capability?: string } | undefined;
      return !!sent?.capability && requestCaps.has(sent.capability);
    });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const index = await (await initialTree).json();
    const entries = Array.isArray(index.data) ? index.data : index.data?.entries;
    expect(entries).toEqual(expect.arrayContaining([expect.objectContaining({ path: name })]));
    await page.getByTestId("notes-section-all").click();
    // The file follows the 50 folders, outside the initial window of the virtualized tree.
    const treeScroll = page.getByTestId("notes-resource-tree").locator("[data-file-tree-virtualized-scroll]");
    await expect(treeScroll).toBeVisible();
    await treeScroll.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await treeItem(page, name).click();
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
    await expect(editor).toContainText("原始正文");
    const mainThread = await page.evaluateHandle(() => {
      const samples: number[] = [];
      const observer = PerformanceObserver.supportedEntryTypes.includes("longtask") ? new PerformanceObserver((entries) => samples.push(...entries.getEntries().map(({ duration }) => duration))) : null;
      observer?.observe({ type: "longtask" });
      return {
        read: () => {
          if (!observer) return null;
          samples.push(...observer.takeRecords().map(({ duration }) => duration));
          observer.disconnect();
          return samples;
        },
      };
    });
    let indexCalls = 0;
    const responses: Promise<number>[] = [];
    page.on("response", (response) => {
      if (!response.url().endsWith("/api/v1/call")) return;
      const sent = response.request().postDataJSON() as { capability?: string } | undefined;
      if (!sent?.capability || !requestCaps.has(sent.capability)) return;
      indexCalls++;
      responses.push(response.body().then((body) => body.byteLength));
    });
    const started = performance.now();
    await editor.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText("F23 保存证据");
    await page.getByTestId("note-save").click();
    await expect(page.getByTestId("save-state")).toHaveText("已保存");
    expect(readFileSync(path.join(vault, name), "utf8")).toContain("F23 保存证据");
    const journeyMs = performance.now() - started;
    // 固定观察窗保留事件补刷，交互耗时在保存确认时已经结算。
    await page.waitForTimeout(500);
    const bytes = (await Promise.all(responses)).reduce((sum, value) => sum + value, 0);
    const longTasksMs = await mainThread.evaluate((measure) => measure.read());
    await mainThread.dispose();
    await testInfo.attach("f23-save-journey", { body: JSON.stringify({ fixtureNotes: 5001, indexCalls, bytes, journeyMs, longTasksMs, observationMs: 500 }), contentType: "application/json" });
    if (process.env["HUHU_F23_BASELINE"] !== "1") expect(indexCalls).toBe(0);
  } finally {
    try {
      if (initialAutosave) await engineCall(page, "settings.update", { patch: { editor: { autosave: true } } });
    } finally {
      try {
        if (appearance !== undefined)
          await page.evaluate((previous) => {
            if (previous === null) localStorage.removeItem("huhu.appearance");
            else localStorage.setItem("huhu.appearance", previous);
          }, appearance);
      } finally {
        await close();
      }
    }
  }
});

const motionOutput = path.resolve(import.meta.dirname, "../../temp/dev/stage1-motion-perf");
const motionImage = "mo11-shared.png";
const motionPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const motionRepetitions = 20;
const motionBudgets = { firstFeedbackP95Ms: 100, slowFrameMs: 33.4, slowFramesPct: 5, longTaskMs: 50, longTasks: 0 };

function prepareMotionVault(vault: string, recordCount: number) {
  writeFileSync(path.join(vault, motionImage), motionPng);
  mkdirSync(path.join(vault, "Inbox"), { recursive: true });
  const files = new VaultFiles(vault);
  const repo = new SemanticRepository(files, new OperationLog(files, path.join(vault, ".huhu", "mo11-fixture-ops")));
  for (let index = 0; index < recordCount; index++) {
    const fields = { title: `动效采样收集 ${index}`, source: "quick", status: "pending", createdAt: new Date(Date.UTC(2026, 0, 1, 0, -index)).toISOString() };
    const { step } = repo.prepareCreate("capture", fields, `样本正文 ${index}，用于打开原记录并检查终态。`, `cap-motion${index.toString(36)}`);
    writeFileSync(path.join(vault, step.path), step.bytes);
  }
}

type MotionSample = Awaited<ReturnType<typeof sampleMotion>>;
type MotionAction = Parameters<typeof sampleMotion>[1];
type MotionJourney = ReturnType<typeof motionJourneys>[number];

function motionJourneys(page: Page, inboxLayout: "split" | "stack", resize: (width: number) => Promise<void>, recordCount: number) {
  const rail = page.getByRole("navigation", { name: "功能图标栏" });
  const enter = (name: string) => rail.getByRole("button", { name, exact: true }).click();
  const tabs = page.getByTestId("workbench-tabs");
  const tab = (name: string) => tabs.getByRole("tab", { name, exact: true });
  const inbox = page.getByTestId("inbox-pane");
  const inboxBody = ".inbox-knowledge-inbox-detail-title";
  const inboxAnimations = '[data-testid="inbox-pane"] > :is(.hu-master-detail-master, .hu-master-detail-detail)';
  const catalogTile = page.locator(`[data-image-tile][data-image-path="${motionImage}"]`);
  const image = page.getByTestId("file-image");
  const backToImages = page.getByRole("button", { name: "返回图片目录", exact: true });
  const imageAnimations = "[data-shared-image], .notes-image-pane, .notes-image-catalog-pane";
  const imageDetailSelector = `.notes-image-pane:not([hidden]) [data-image-path="${motionImage}"][data-image-cover]`;
  const board = page.getByTestId("home-dashboard");
  const catalog = page.getByRole("dialog", { name: "添加卡片", exact: true });
  const flip = catalog.getByRole("button", { name: "查看 专注 的参数", exact: true });
  const sortItems = board.locator(".hu-dashboard-tile[data-sortable-id]");
  const click = (probe: MotionAction, locator: Locator) => sampleMotion(page, probe, () => locator.click());
  const absent = (selector: string) => ({ selector, absent: true });
  const heading = (text: string) => ({ selector: `[data-testid="inbox-pane"] .hu-master-detail-detail:not([inert]) ${inboxBody}`, text });

  return [
    {
      name: "inbox-three-records",
      references: ["02", "16"],
      setup: async () => {
        await resize(inboxLayout === "split" ? 1100 : 640);
        await enter("收件箱");
        await expect(inbox).toHaveAttribute("data-layout", inboxLayout);
        await expect(inbox.getByRole("tabpanel").getByTestId("capture-item")).toHaveCount(recordCount);
        if (inboxLayout === "split") await expect(inbox.locator(inboxBody)).toHaveText("动效采样收集 0");
        else if ((await inbox.getAttribute("data-detail")) === "open") await inbox.getByTestId("inbox-pane-back").click();
      },
      run: async () => {
        const steps: MotionSample[] = [];
        for (const index of [1, 2, 0]) {
          const title = `动效采样收集 ${index}`;
          const record = inbox
            .getByTestId("capture-item")
            .filter({ hasText: title })
            .and(inbox.locator(`[data-record-id="cap-motion${index}"] [data-testid="capture-item"]`));
          const feedback = inboxLayout === "stack" ? { selector: '[data-testid="inbox-pane"][data-detail="open"] .hu-master-detail-back' } : heading(title);
          steps.push(await click({ label: `inbox-open-${index}`, feedback, settled: heading(title), animations: inboxAnimations }, record));
          await expect(inbox.locator(inboxBody)).toHaveText(title);
          if (inboxLayout === "stack") {
            const list = { selector: '[data-testid="inbox-pane"][data-detail="closed"] .hu-master-detail-master:not([inert])' };
            steps.push(await click({ label: `inbox-back-${index}`, feedback: list, animations: inboxAnimations }, inbox.getByTestId("inbox-pane-back")));
            await expect(record).toBeFocused();
          }
        }
        return steps;
      },
      terminal: () => inbox.getAttribute("data-detail").then((detail) => ({ layout: inboxLayout, detail, ...(inboxLayout === "split" && { selectedTitle: "动效采样收集 0" }) })),
    },
    {
      name: "shared-image-roundtrip",
      references: ["02", "16"],
      setup: async () => {
        await resize(640);
        await enter("知识库");
        if (!(await image.isVisible())) await treeItem(page, motionImage).click();
        await expect(image).toHaveAttribute("alt", motionImage);
        await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
      },
      run: async () => {
        const steps = [await click({ label: "image-back", feedback: { selector: `[data-image-tile][data-image-path="${motionImage}"]` }, settled: absent("[data-shared-image]"), animations: imageAnimations }, backToImages)];
        await expect(catalogTile).toBeFocused();
        steps.push(await click({ label: "image-open", feedback: { selector: imageDetailSelector }, settled: absent("[data-shared-image]"), animations: imageAnimations }, catalogTile));
        await expect(image).toHaveAttribute("alt", motionImage);
        await expect(image).toBeVisible();
        return steps;
      },
      terminal: async () => ({ path: await image.getAttribute("data-image-path"), overlayCount: await page.locator("[data-shared-image]").count() }),
    },
    {
      name: "three-workbench-tabs",
      references: ["03"],
      setup: async () => {
        await resize(1000);
        for (const name of ["任务", "收件箱", "工作台"]) await enter(name);
        await expect(tab("工作台")).toHaveAttribute("aria-selected", "true");
      },
      run: async () => {
        const steps: MotionSample[] = [];
        for (const [name, id] of [
          ["任务", "tasks"],
          ["收件箱", "inbox"],
          ["工作台", "home"],
        ] as const) {
          const destination = tab(name);
          const active = `.shell-page-surface > [data-layer="active"][data-pane="${id}"]`;
          steps.push(
            await click(
              {
                label: `tab-${id}`,
                feedback: { selector: `[id=${JSON.stringify(await destination.getAttribute("id"))}][aria-selected="true"]` },
                settled: absent('.shell-page-surface > [data-layer="leaving"]'),
                animations: ".shell-page-surface > .hu-crossfade-pane",
              },
              destination,
            ),
          );
          await expect(page.locator(active)).toBeVisible();
        }
        return steps;
      },
      terminal: async () => ({ tab: await tabs.getByRole("tab", { selected: true }).innerText(), leaving: await page.locator('.shell-page-surface > [data-layer="leaving"]').count() }),
    },
    {
      name: "home-flip-and-drag",
      references: ["12", "14"],
      setup: async () => {
        await resize(640);
        await enter("工作台");
        await expect(page.getByTestId("home-customize")).toBeEnabled();
      },
      run: async () => {
        await page.getByTestId("home-customize").click();
        const cancel = board.getByRole("button", { name: "取消编辑", exact: true });
        try {
          await board.getByRole("button", { name: "添加卡片", exact: true }).click();
          const face = ".hu-dashboard-catalog-card:has(.hu-dashboard-flip-trigger[aria-label='查看 专注 的参数'])";
          const animations = `${face} .hu-dashboard-flip-inner`;
          const steps = [await click({ label: "home-flip-open", feedback: { selector: `${face}[data-flipped] .hu-dashboard-flip-trigger` }, animations }, flip)];
          await expect(catalog.locator(`${face} .hu-dashboard-flip-back`)).not.toHaveAttribute("inert");
          steps.push(await click({ label: "home-flip-back", feedback: { selector: `${face}:not([data-flipped]) .hu-dashboard-flip-trigger` }, animations }, flip));
          await expect(flip).toHaveAttribute("aria-pressed", "false");
          await catalog.getByRole("button", { name: "关闭", exact: true }).click();
          await expect(catalog).toBeHidden();
          const first = sortItems.nth(0);
          const second = sortItems.nth(1);
          const firstId = await first.getAttribute("data-sortable-id");
          const secondId = await second.getAttribute("data-sortable-id");
          const handle = first.locator("[data-sortable-handle]");
          await handle.scrollIntoViewIfNeeded();
          const from = (await handle.boundingBox())!;
          const original = (await first.boundingBox())!;
          const target = (await second.boundingBox())!;
          const y = from.y + from.height / 2;
          const drop = y + target.y + target.height / 2 - original.y - original.height / 2 + 12;
          expect(drop, "目标排序行应在采样视口内").toBeLessThan(await page.evaluate(() => innerHeight - 20));
          steps.push(
            await sampleMotion(
              page,
              {
                label: "home-drag-one-row",
                feedback: { selector: `[data-sortable-id="${firstId}"][data-sortable-lifted]` },
                settled: absent("[data-sortable-lifted]"),
                animations: ".hu-dashboard-tile[data-sortable-id]",
              },
              async () => {
                const x = from.x + from.width / 2;
                await page.mouse.move(x, y);
                await page.mouse.down();
                try {
                  await page.mouse.move(x, y + 12);
                  await expect(board.locator("[data-sortable-lifted]")).toHaveCount(1);
                  await page.mouse.move(x, drop, { steps: 5 });
                } finally {
                  await page.mouse.up();
                }
              },
            ),
          );
          await expect(first).toHaveAttribute("data-sortable-id", secondId!);
          await expect(second).toHaveAttribute("data-sortable-id", firstId!);
          return steps;
        } finally {
          if (await catalog.isVisible()) await catalog.getByRole("button", { name: "关闭", exact: true }).click();
          if (await cancel.isVisible()) await cancel.click();
        }
      },
      terminal: async () => ({ catalogOpen: await catalog.isVisible(), sorting: await board.locator("[data-sortable-lifted]").count(), editing: await board.getByRole("button", { name: "取消编辑", exact: true }).isVisible() }),
    },
    {
      name: "navigation-and-notification-drawers",
      references: ["06"],
      setup: async () => {
        await expect(page.getByTestId("workbench-nav-button")).toBeVisible();
        await expect(page.getByTestId("bell")).toBeVisible();
      },
      run: async () => {
        const steps: MotionSample[] = [];
        for (const [trigger, id, closeName, side] of [
          ["workbench-nav-button", "workbench-drawer", "关闭", "left"],
          ["bell", "notification-panel", "关闭通知", "right"],
        ] as const) {
          const drawer = `[data-testid="${id}"]`;
          const animations = drawer;
          steps.push(await click({ label: `${id}-open`, feedback: { selector: `${drawer}[open]` }, animations }, page.getByTestId(trigger)));
          await expect(page.getByTestId(id)).toHaveAttribute("data-side", side);
          steps.push(
            await click(
              {
                label: `${id}-close`,
                feedback: { selector: `[data-testid="${trigger}"][aria-expanded="false"]` },
                settled: absent(`${drawer}[open]`),
                animations,
              },
              page.getByTestId(id).getByRole("button", { name: closeName, exact: true }),
            ),
          );
          await expect(page.getByTestId(trigger)).toBeFocused();
        }
        return steps;
      },
      terminal: async () => ({
        openDrawers: await page.locator("dialog.hu-slide-drawer[open]").count(),
        notificationExpanded: await page.getByTestId("bell").getAttribute("aria-expanded"),
        navigationExpanded: await page.getByTestId("workbench-nav-button").getAttribute("aria-expanded"),
      }),
    },
  ];
}

async function motionEnvironment(page: Page) {
  return page.evaluate(() => ({
    viewport: { width: innerWidth, height: innerHeight },
    dpr: devicePixelRatio,
    theme: document.documentElement.dataset.theme ?? null,
    mode: document.documentElement.dataset.mode ?? null,
    motionPreference: document.documentElement.dataset.motionPreference ?? null,
    effectiveMotion: document.documentElement.dataset.motion ?? null,
    prefersReducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    userAgent: navigator.userAgent,
    input: "mouse",
  }));
}

function summarizeMotion(trials: MotionSample[][], longTasks: Awaited<ReturnType<typeof traceMotion>>) {
  const steps = trials.flat();
  const feedback = trials.map((sample) => sample[0]!.feedbackMs).sort((left, right) => left - right);
  const frames = steps.flatMap(({ frameGapsMs }) => frameGapsMs);
  expect(feedback).toHaveLength(motionRepetitions);
  expect(frames.length).toBeGreaterThan(0);
  const slow = frames.filter((gap) => gap > motionBudgets.slowFrameMs).length;
  const samples = trials.map((trial) => trial.map((step) => ({ ...step, longTasks: longTasks(step) })));
  return {
    firstFeedbackP50Ms: feedback[Math.ceil(feedback.length / 2) - 1]!,
    firstFeedbackP95Ms: p95(feedback),
    frameCount: frames.length,
    slowFrameCount: slow,
    slowFramesPct: (100 * slow) / frames.length,
    longTaskCount: samples.flat().reduce((total, step) => total + step.longTasks.length, 0),
    samples,
  };
}

test.describe(() => {
  test.use({ trace: "off", screenshot: "off", video: "off" });
  test("mo11 交互动效首反馈 P95、慢帧占比与长任务预算", async ({ browserName: _browserName }, testInfo) => {
    test.setTimeout(900_000);
    mkdirSync(motionOutput, { recursive: true });
    const metricsFile = path.join(motionOutput, "metrics.json");
    const runs: { fixture: string; recordCount: number; host: string; platform: string; electron: string | null; chromium: string; zoom: number; journeys: unknown[] }[] = [];
    const metrics = {
      gitCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: motionOutput, encoding: "utf8" }).trim(),
      targetHz: 60,
      repetitions: motionRepetitions,
      budgets: motionBudgets,
      method: {
        firstFeedback: "可信 pointerdown 到旅程首步指定可见反馈的首个请求动画帧",
        frameWindow: "逐步记录输入至可见终态且相关动画停止，额外一帧确认终态",
        longTasks: "Chromium trace 中渲染主线程在采样窗内重叠的 RunTask，因果归属可查同路径 trace",
      },
      runs,
    };

    async function sampleHost(page: Page, journeys: MotionJourney[], info: (typeof runs)[number]) {
      runs.push(info);
      const prefix = `${info.fixture}-${info.host}`;
      await page.emulateMedia({ reducedMotion: "no-preference", colorScheme: "light" });
      await page.bringToFront();
      const warmTrace = path.join(motionOutput, `${prefix}-warmup.trace.json`);
      await traceMotion(page, warmTrace, true, async () => {
        for (const journey of journeys) {
          await journey.setup();
          await journey.run();
        }
      });
      for (const journey of journeys) {
        await journey.setup();
        const environment = await motionEnvironment(page);
        expect(environment).toMatchObject({ prefersReducedMotion: false, effectiveMotion: "full" });
        const trace = path.join(motionOutput, `${prefix}-${journey.name}.trace.json`);
        const trials: MotionSample[][] = [];
        const longTasks = await traceMotion(page, trace, false, async () => {
          for (let run = 0; run < motionRepetitions; run++) trials.push(await journey.run());
        });
        const summary = summarizeMotion(trials, longTasks);
        const normalTerminal = await journey.terminal();

        await page.emulateMedia({ reducedMotion: "reduce" });
        await journey.setup();
        const reducedSteps = await journey.run();
        const reduced = { environment: await motionEnvironment(page), terminal: await journey.terminal(), steps: reducedSteps };
        expect(reduced.environment).toMatchObject({ prefersReducedMotion: true, effectiveMotion: "reduced" });
        expect(reduced.terminal).toEqual(normalTerminal);
        const screenshot = path.join(motionOutput, `${prefix}-${journey.name}-reduced.png`);
        await page.screenshot({ path: screenshot });
        info.journeys.push({ name: journey.name, references: journey.references, environment, trace, warmTrace, ...summary, normalTerminal, reduced: { ...reduced, screenshot } });
        await page.emulateMedia({ reducedMotion: "no-preference" });

        const label = `${prefix}/${journey.name}`;
        expect.soft(summary.firstFeedbackP95Ms, `${label} 首次反馈 P95`).toBeLessThanOrEqual(motionBudgets.firstFeedbackP95Ms);
        expect.soft(summary.slowFramesPct, `${label} 慢帧占比`).toBeLessThan(motionBudgets.slowFramesPct);
        expect.soft(summary.longTaskCount, `${label} >50ms 主线程长任务`).toBe(motionBudgets.longTasks);
      }
    }

    try {
      for (const [fixture, recordCount] of [
        ["small", 3],
        ["large", 1_000],
      ] as const) {
        const desktop = await openApp({}, (vault) => prepareMotionVault(vault, recordCount));
        try {
          const { app, page } = desktop;
          await engineReady(page);
          await engineCall(page, "settings.update", { patch: { appearance: { mode: "light", motion: "system" } } });
          await engineCall(page, "web.share.start", { mode: "local", port: 0 });
          const { links } = await engineCall<{ links: string[] }>(page, "web.invitations.create", {});
          const versions = await app.evaluate(({ BrowserWindow }) => ({
            electron: process.versions.electron,
            chromium: process.versions.chrome,
            zoom: BrowserWindow.getAllWindows()[0]!.webContents.getZoomFactor(),
          }));
          const desktopResize = (width: number) =>
            app.evaluate(({ BrowserWindow }, value) => {
              const win = BrowserWindow.getAllWindows()[0]!;
              win.setMinimumSize(640, 720);
              win.setContentSize(value, 900);
            }, width);
          await sampleHost(page, motionJourneys(page, "split", desktopResize, recordCount), { fixture, recordCount, host: "electron", platform: process.platform, ...versions, journeys: [] });

          const browser = await chromium.launch();
          try {
            const web = await browser.newPage({ viewport: { width: 640, height: 900 } });
            await web.goto(links[0]!);
            await engineReady(web);
            const webResize = (width: number) => web.setViewportSize({ width, height: 900 });
            await sampleHost(web, motionJourneys(web, "stack", webResize, recordCount), { fixture, recordCount, host: "web", platform: process.platform, electron: null, chromium: browser.version(), zoom: 1, journeys: [] });
          } finally {
            await browser.close();
          }
        } finally {
          await desktop.close();
        }
      }
    } finally {
      const pending = `${metricsFile}.${process.pid}.tmp`;
      writeFileSync(pending, JSON.stringify(metrics, null, 2) + "\n");
      renameSync(pending, metricsFile);
      await testInfo.attach("stage1-motion-metrics", { path: metricsFile, contentType: "application/json" });
    }
  });
});
