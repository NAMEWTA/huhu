import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { runGraphGit } from "../../../packages/ui/test/commit-graph-fixture.js";
import { openRestartableOwnedApp, root as desktopRoot, withPluginChoices } from "../helpers/launch.js";
import { treeFolder } from "../helpers/tree.js";
import { percentile } from "../helpers/ux-motion-trace.js";
import { desktopProcessMemory } from "../helpers/desktop-process-memory.js";
import {
  changeRules,
  checkRows,
  directory,
  gitProjection,
  names,
  observePages,
  openTree,
  paths,
  readTreePages,
  rules,
  seedDirectory,
} from "./display-rule-scale-fixture.js";
import { readRuleState, watchCalls, watchTreePaint, type CallTiming } from "./display-rule-scale-probe.js";
import { call } from "./session-slow-bridge.js";

const warmRuns = 30;
const digest = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
type Session = Awaited<ReturnType<typeof openRestartableOwnedApp>>;
type Paint = Awaited<ReturnType<typeof watchTreePaint>>;
type Receipt = { displayIgnore: string; kind: "displayRules"; version: string };
type Sample = {
  operation: "save" | "clear";
  iteration: number;
  phase: "cold" | "warmup" | "warm";
  outcome: "pending" | "failed" | "timeout" | "ok";
  stage: string;
  calls: CallTiming[];
  engineCalls?: number;
  untimedCalls?: number;
  abortedCalls?: number;
  directoryBodyBytes?: number;
  timing?: Awaited<ReturnType<typeof readPaint>>;
  pages?: number[];
  projection?: Awaited<ReturnType<typeof checkRows>>;
  verificationMs?: number;
  memory?: Awaited<ReturnType<typeof desktopProcessMemory>>;
  receipt?: string;
  afterFailure?: Awaited<ReturnType<typeof readRuleState>>;
};

const readPaint = (probe: Paint) => probe.evaluate((p) => p.read());

function snapshot(vault: string) {
  const folder = join(vault, directory);
  const files = readdirSync(folder, { withFileTypes: true })
    .map((entry) => {
      if (!entry.isFile()) throw new Error("合成目录包含非普通文件");
      return entry.name;
    })
    .sort();
  expect(files).toEqual(names);
  const contents = createHash("sha256");
  for (const file of files) {
    const bytes = readFileSync(join(folder, file));
    if (!bytes.equals(Buffer.from(file))) throw new Error("合成文件内容变化 " + file);
    contents.update(file).update("\0").update(bytes).update("\0");
  }
  return { count: files.length, paths: digest(paths.join("\0")), contents: contents.digest("hex") };
}

async function preparedTree(session: Session) {
  const { page } = session;
  await openTree(page);
  const observed = observePages(page);
  try {
    const start = performance.now();
    await treeFolder(page, directory).click();
    const pages = await readTreePages(observed.requests);
    const rows = await checkRows(page, paths, start, false);
    expect(observed.requests.size).toBe(5);
    return { pages, rows };
  } finally {
    await observed.stop();
  }
}

async function submitRules(
  session: Session,
  item: Pick<Sample, "afterFailure">,
  previous: Receipt,
  text: string,
  submit: () => Promise<void>,
  stop: () => void,
) {
  try {
    await submit();
  } catch (error) {
    // Stop recording before the independent, bounded read. Never retry the write.
    stop();
    item.afterFailure = await readRuleState(session.page, session.vault, previous, text);
    throw error;
  }
}

async function measure(session: Session, item: Sample, expected: string[], previous: Receipt): Promise<Receipt> {
  const { page, app, vault } = session;
  const clear = item.operation === "clear";
  const text = clear ? "" : rules;
  const submit = await changeRules(page, clear);
  const probe = await watchTreePaint(page, expected);
  const observed = observePages(page);
  const calls = watchCalls(page, item.calls);
  try {
    item.stage = "submit";
    const start = performance.now();
    await submitRules(session, item, previous, text, submit, calls.stop);
    item.stage = "tree";
    const timing = await readPaint(probe);
    item.timing = timing;
    item.stage = "pages";
    item.pages = await readTreePages(observed.requests);
    item.stage = "projection";
    const verify = performance.now();
    item.projection = await checkRows(page, expected, start, false);
    item.verificationMs = performance.now() - verify;
    expect(timing.excessRows).toBe(0);
    const control = page.getByTestId("notes-hidden-manage");
    if (clear) await expect(control).toHaveCount(0);
    else await expect(control).toHaveText("显示规则 200 条");
    expect(observed.requests.size).toBe(5);
    calls.stop();
    item.stage = "receipt";
    const receipt = await calls.receipt(previous, text, timing.clickEpochMs, timing.readyEpochMs);
    item.engineCalls = item.calls.filter(
      (c) => c.startEpochMs >= timing.clickEpochMs - 1 && c.startEpochMs <= timing.readyEpochMs + 1,
    ).length;
    item.directoryBodyBytes = item.calls
      .filter((c) => c.directoryPage)
      .reduce((bytes, c) => bytes + (c.bodyBytes ?? 0), 0);
    expect(item.directoryBodyBytes).toBeGreaterThan(0);
    item.receipt = digest(receipt.version);
    expect(await call(page, "notes.hidden.get", {})).toEqual(receipt);
    const saved = readFileSync(join(vault, ".huhu/notes/ui-preferences.json"), "utf8");
    expect(JSON.parse(saved)).toEqual({ displayIgnore: text });
    item.stage = "memory";
    item.memory = await desktopProcessMemory(app, page, vault);
    return receipt;
  } finally {
    calls.stop();
    item.untimedCalls = item.calls.filter((c) => !(c.startEpochMs > 0)).length;
    item.abortedCalls = item.calls.filter((c) => c.outcome === "net::ERR_ABORTED").length;
    try {
      await probe.evaluate((p) => p.stop()).finally(() => probe.dispose());
    } finally {
      await observed.stop();
    }
  }
}

function summarize(samples: Sample[]) {
  return (["save", "clear"] as const).map((operation) => {
    const warm = samples.filter((sample) => sample.phase === "warm" && sample.operation === operation);
    const elapsed = warm.flatMap((sample) =>
      sample.outcome === "ok" && sample.timing ? [sample.timing.elapsedMs] : [],
    );
    return {
      operation,
      success: elapsed.length,
      pending: warm.filter((sample) => sample.outcome === "pending").length,
      failed: warm.filter((sample) => sample.outcome === "failed").length,
      timeout: warm.filter((sample) => sample.outcome === "timeout").length,
      notRun: warmRuns - warm.length,
      p50Ms: percentile(elapsed, 0.5),
      p95Ms: percentile(elapsed, 0.95),
    };
  });
}

test("B07 规则保存等待期间区分未提交和响应未返回，不重复写入", async () => {
  const session = await openRestartableOwnedApp({}, withPluginChoices({ notes: true, homecli: false }));
  const { page, vault } = session;
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 40_000 });
    const previous = await call<Receipt>(page, "notes.hidden.get", {});
    await changeRules(page, false);
    const entered = Promise.withResolvers<void>();
    const committed = Promise.withResolvers<void>();
    const send = Promise.withResolvers<void>();
    const deliver = Promise.withResolvers<void>();
    const calls: CallTiming[] = [];
    const observer = watchCalls(page, calls);
    const original: CallTiming[] = [];
    const frozen = watchCalls(page, original);
    const writes = () => calls.filter((entry) => entry.capability === "notes.hidden.set");
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().postDataJSON().capability !== "notes.hidden.set") return route.continue();
      entered.resolve();
      await send.promise;
      const response = await route.fetch();
      committed.resolve();
      await deliver.promise;
      await route.fulfill({ response });
    });
    try {
      const interrupted = new Error("保存等待中断");
      const item: Pick<Sample, "afterFailure"> = {};
      const interrupt = async () => {
        await page.getByTestId("notes-display-rules-save").click();
        await entered.promise;
        throw interrupted;
      };
      await expect(submitRules(session, item, previous, rules, interrupt, frozen.stop)).rejects.toBe(interrupted);
      expect(writes()).toHaveLength(1);
      const write = writes()[0]!;
      expect(write.observedEpochMs).toBeGreaterThan(0);
      expect(write.headersEpochMs).toBeUndefined();
      expect(item.afterFailure).toMatchObject({
        read: "previous",
        versionChanged: false,
      });
      send.resolve();
      await committed.promise;
      expect(await readRuleState(page, vault, previous, rules)).toMatchObject({
        disk: "submitted",
        read: "submitted",
        versionChanged: true,
      });
      expect(write.outcome).toBe("pending");
      expect(write.headersEpochMs).toBeUndefined();
      deliver.resolve();
      await expect(page.getByTestId("notes-display-rules-status")).toHaveText("已保存");
      await expect.poll(() => write.outcome).toBe("finished");
      expect(write.headersEpochMs).toBeGreaterThanOrEqual(write.observedEpochMs);
      expect(write.finishedEpochMs).toBeGreaterThanOrEqual(write.headersEpochMs!);
      expect(writes()).toHaveLength(1);
      expect(original.filter((entry) => entry.capability.startsWith("notes.hidden."))).toMatchObject([
        { capability: "notes.hidden.set", outcome: "pending" },
      ]);
    } finally {
      send.resolve();
      deliver.resolve();
      frozen.stop();
      observer.stop();
      await page.unrouteAll({ behavior: "wait" });
    }
  } finally {
    await session.close();
  }
});

test("B07 一万项显示规则保存与清空成本", async () => {
  test.skip(process.env["HUHU_DISPLAY_RULE_PERF"] !== "1", "按需采集真实工作台显示规则成本");
  test.setTimeout(180_000 + (warmRuns + 2) * 2 * 90_000);
  const samples: Sample[] = [];
  const report = test.info().outputPath("display-rule-cost.json");
  let session: Session | undefined;
  let machine: Record<string, unknown> = {};
  let initial: Awaited<ReturnType<typeof preparedTree>> | undefined;
  let before: ReturnType<typeof snapshot> | undefined;
  let after: typeof before;
  let gitBefore: string | undefined;
  let gitAfter: string | undefined;
  let stage = "launch";
  const save = () => {
    writeFileSync(
      report,
      JSON.stringify(
        {
          machine,
          stage,
          fixture: { before, after, gitBefore, gitAfter, rules: digest(rules), initial },
          boundaries: {
            fixture: "独立临时资料库与 Git 镜像，Git 摘要为 check-ignore 后的可见路径，资料库本身不建仓",
            phase: "冷进程首次展开后成对保存清空，另一次预热后同进程热测 30 对，未含启动与输入",
            elapsedMs: "真实保存 click 至返回前台已展开目录计数、前两项序号与路径一致且首项可命中，含切回知识库",
            projection: "计时后再遍历全部窗口，countObservedMs 为驱动侧观测，verificationMs 为核对开销",
            calls: "提交前到五页核对完的请求，响应起止相对请求，解码字节只计 vault.list 与显示规则",
            observedEpochMs: "驱动收到请求、响应头和结束事件的系统时间，独立于浏览器网络计时。尚未收到的事件不填",
            afterFailure: "提交阶段失败后冻结请求，再核对磁盘及原版本。相同值不能证明该次写入成功",
            engineCalls: "点击到树就绪间有起始时间的能力请求数，跨时钟允许 1ms 误差",
            untimedCalls: "全观测期间无有效起始时间的请求，不能归入点击至就绪窗口",
            abortedCalls: "全观测期间被取消的请求，可能与起始时间缺失的请求重合",
            frames: "click 至树就绪的帧间隔及重叠长任务和长帧阻塞，缺少观测能力记 null",
            memory: "每次逐窗核对后按进程采集工作集和进程生命期峰值 KiB，缺失记 null",
          },
          samples,
          warm: summarize(samples),
        },
        null,
        2,
      ),
    );
  };
  try {
    expect(rules.split("\n")).toHaveLength(200);
    const visible = gitProjection();
    gitBefore = digest(visible.join("\0"));
    session = await openRestartableOwnedApp({}, withPluginChoices({ notes: true, homecli: false }, seedDirectory));
    const { app, page, vault } = session;
    const build = join(desktopRoot, "out/build-info.json");
    const buildBytes = readFileSync(build);
    expect(resolve(await app.evaluate(({ app }) => app.getAppPath()))).toBe(resolve(desktopRoot));
    const repository = resolve(import.meta.dirname, "../../..");
    const head = runGraphGit(repository, ["rev-parse", "HEAD"]);
    machine = {
      gitHead: head,
      gitVersion: runGraphGit(repository, ["version"]),
      desktopBuild: JSON.parse(buildBytes.toString("utf8")),
      platform: process.platform,
      arch: process.arch,
      electron: await app.evaluate(() => process.versions.electron),
      chromium: await app.evaluate(() => process.versions.chrome),
    };
    stage = "initial";
    before = snapshot(vault);
    initial = await preparedTree(session);
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }));
    machine = { ...machine, viewport };
    let previous = await call<Receipt>(page, "notes.hidden.get", {});
    expect(previous).toMatchObject({ kind: "displayRules", displayIgnore: "" });
    save();
    for (let iteration = 0; iteration < warmRuns + 2; iteration++) {
      for (const operation of ["save", "clear"] as const) {
        stage = operation + " " + iteration;
        const item: Sample = {
          operation,
          iteration,
          phase: iteration === 0 ? "cold" : iteration === 1 ? "warmup" : "warm",
          outcome: "pending",
          stage: "prepare",
          calls: [],
        };
        samples.push(item);
        save();
        try {
          previous = await measure(session, item, operation === "save" ? visible : paths, previous);
          item.stage = "complete";
          item.outcome = "ok";
        } catch (error) {
          item.outcome = error instanceof Error && /timeout|timed out/iu.test(error.message) ? "timeout" : "failed";
          throw error;
        } finally {
          save();
        }
      }
    }
    stage = "readback";
    expect(await call(page, "notes.hidden.get", {})).toEqual(previous);
    expect(previous.displayIgnore).toBe("");
    after = snapshot(vault);
    expect(after).toEqual(before);
    gitAfter = digest(gitProjection().join("\0"));
    expect(gitAfter).toBe(gitBefore);
    expect(readFileSync(build).equals(buildBytes)).toBe(true);
    expect(runGraphGit(repository, ["rev-parse", "HEAD"])).toBe(head);
    for (const result of summarize(samples)) expect(result.success).toBe(warmRuns);
    stage = "complete";
  } finally {
    try {
      if (session && before && !after) after = snapshot(session.vault);
    } finally {
      try {
        save();
        await test.info().attach("display-rule-cost.json", { path: report, contentType: "application/json" });
      } finally {
        await session?.close();
      }
    }
  }
});
