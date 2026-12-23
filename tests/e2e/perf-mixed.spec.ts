import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, test, type Browser } from "@playwright/test";
import {
  attachmentPath,
  auditCoverage,
  buildDigests,
  deadlines,
  protocol,
  query,
  rejectRendererOverride,
  schedule,
  sha256,
  summarize,
  taskBody,
  taskId,
  verifyAuditWindow,
  verifyRenderer,
  verifyWebOrigin,
  type Action,
  type Sample,
} from "../perf/mixed-protocol.js";
import { openApp, root as desktopRoot, withPluginChoices } from "./helpers/launch.js";
import {
  attach,
  audit,
  desktopEvents,
  due,
  edit,
  reconcileReminders,
  registerReminders,
} from "./helpers/mixed-actions.js";
import { diagnoseReminder, observeMixedCalls } from "./helpers/mixed-diagnostics.js";
import { checkSeed, McpRejection, openSearch, seedMixedVault, type Task } from "./helpers/mixed-vault.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "./helpers/public-workbench.js";
import { engineReady } from "./knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

async function waitUntil(at: number) {
  while (performance.now() < at) await delay(Math.max(1, at - performance.now()));
}

async function run(calibration: boolean) {
  rejectRendererOverride(process.env);
  const p = protocol(process.env, calibration);
  test.setTimeout(p.leadMs + p.stop + 600_000);
  assert.equal(test.info().retry, 0, "禁止重试混合样本");
  const output = process.env.HUHU_MIXED_OUT;
  assert(output, "须指定独立的 HUHU_MIXED_OUT");
  const dir = path.resolve(output);
  mkdirSync(path.dirname(dir), { recursive: true });
  mkdirSync(dir, { mode: 0o700 });
  const save = (name: string, data: unknown) =>
    writeFileSync(path.join(dir, name + ".json"), JSON.stringify(data) + "\n", { flag: "wx" });
  const log = (name: string, data: unknown) =>
    appendFileSync(path.join(dir, name + ".ndjson"), JSON.stringify(data) + "\n");
  console.log("mixed", dir);
  const actions = schedule(p);
  const plugins = { notes: true, tasks: true, automations: true, mcp: true };
  const setupStart = performance.now();
  const step = (stage: string, data?: unknown) =>
    log("setup", { stage, at: performance.now() - setupStart, wall: Date.now(), data });
  const writes = Array.from({ length: p.groups }, (_, group) => ({
    group,
    taskId: taskId(group),
    body: taskBody(group),
    attachment: attachmentPath(group),
    repeatedAscii: sha256("mixed-v1/" + group),
    bytes: p.mib * 1_048_576,
  }));
  const inputs = {
    protocol: p,
    deadlines,
    plugins,
    actions,
    writes,
    queries: Array.from({ length: calibration ? 6 : 60 }, (_, i) => query(i)),
  };
  save("inputs", { digest: sha256(JSON.stringify(inputs)), ...inputs });
  const builds = buildDigests(desktopRoot);
  step("start", {
    pid: process.pid,
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    git: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    lock: sha256(readFileSync("pnpm-lock.yaml")),
    cwd: process.cwd(),
    desktopBuild: JSON.parse(readFileSync(path.join(desktopRoot, "out/build-info.json"), "utf8")),
    ...builds,
  });
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  let browser: Browser | undefined;
  let saveCalls: (() => void) | undefined;
  try {
    let tasks: Task[] = [];
    desktop = await openApp(
      {},
      withPluginChoices(plugins, (vault) => {
        step("seed-start");
        tasks = seedMixedVault(vault, save);
        step("seed-end");
      }),
    );
    const { page, vault, app } = desktop;
    const runtime = await app.evaluate(({ app }) => ({ appPath: app.getAppPath(), versions: process.versions }));
    assert.equal(path.resolve(runtime.appPath), desktopRoot, "Electron 启动目录不符");
    step("window", { pid: app.process().pid, ...runtime });
    await engineReady(page);
    verifyRenderer(page.url());
    step("engine-ready", { renderer: page.url() });
    await checkSeed(page, tasks);
    step("index-ready");
    const mcp = await openSearch(page, tasks, save);
    step("mcp-ready");
    const access = await createWebAccess(page, await startLocalHost(page), "mixed-web");
    browser = await chromium.launch();
    const web = await browser.newPage();
    await connectWebWorkbench(web, access.link);
    verifyWebOrigin(web.url(), access.origin);
    step("web-ready", { version: browser.version(), credentialId: access.id, origin: access.origin });
    let origin = performance.now();
    const elapsed = () => performance.now() - origin;
    const events = await desktopEvents(page, (data) => log("events", { at: elapsed(), data }));
    verifyRenderer(page.url());
    const before = await audit(page, vault, "before", save);
    if (calibration) {
      const desktopCalls = observeMixedCalls(page, elapsed);
      const webCalls = observeMixedCalls(web, elapsed);
      saveCalls = () =>
        save("calls", { clock: "driver ms relative to clock.origin", desktop: desktopCalls(), web: webCalls() });
    }
    step("armed");
    const epoch = Date.now() + p.leadMs;
    origin = performance.now() + p.leadMs;
    save("clock", {
      epoch,
      origin,
      timeOrigin: performance.timeOrigin,
      unit: "ms",
      source: "driver performance.now()",
      serviceStart: null,
      serverArrival: null,
    });
    const reminders = await registerReminders(page, actions, tasks, epoch, (data) => log("registration", data));
    step("registered", { remainingMs: -elapsed() });
    assert(elapsed() < 0, "预登记超出起点");

    const rows: Sample[] = [];
    const pending = new Set<Promise<void>>();
    async function dispatch(action: Action) {
      const { id, kind, group, ordinal } = action;
      const start = elapsed();
      const mark = (stage: string, data?: unknown) => log("stages", { id, stage, at: elapsed(), data });
      mark("start", { start, inFlight: pending.size + 1, wall: Date.now() });
      let error: string | undefined;
      let unresolved = false;
      let outcome = "completed";
      try {
        switch (kind) {
          case "search":
            await mcp.search(ordinal, id, mark);
            break;
          case "edit":
            await edit(web, page, vault, tasks[group]!, group, events, mark);
            break;
          case "attachment":
            await attach(page, vault, group, p.mib, events, mark);
            break;
          case "due":
            await due(page, vault, reminders[group]!, events, mark);
            break;
        }
      } catch (cause) {
        error = String(cause);
        // A disconnected/expired client cannot prove server-side completion.
        if (cause instanceof McpRejection) outcome = "rejected";
        else if (cause instanceof assert.AssertionError) outcome = "incorrect";
        else {
          unresolved = true;
          outcome = /Timeout|timed out/i.test(error)
            ? "timeout"
            : /Abort|cancel/i.test(error)
              ? "cancelled"
              : "unknown";
        }
      }
      const end = elapsed();
      const row: Sample = {
        ...action,
        start,
        end,
        ok: error === undefined,
        unresolved,
        ...(error !== undefined && { error }),
      };
      rows.push(row);
      log("samples", {
        ...row,
        outcome,
        retries: 0,
        overdue: end > action.deadline,
        latencyMs: end - action.at,
        dispatchLagMs: start - action.at,
      });
    }

    // Open loop. A slow response never moves the subsequent planned arrivals.
    const failures: unknown[] = [];
    for (const action of actions) {
      await waitUntil(origin + action.at);
      if (elapsed() >= p.stop) break;
      const work = dispatch(action).catch((error: unknown) => {
        failures.push(error);
      });
      pending.add(work);
      void work.then(() => pending.delete(work));
    }
    await waitUntil(origin + p.stop);
    step("stop", { elapsed: elapsed(), inFlight: pending.size });
    await Promise.all(pending);
    step("settled", { elapsed: elapsed(), driftMs: Date.now() - epoch - elapsed() });
    const summary = summarize(p, rows);
    step("observations", { errors: summary.errors, missing: summary.missing, unresolved: summary.unresolved });
    const verify = async (name: string, check: () => Promise<void>) => {
      try {
        await check();
        step(name);
      } catch (error) {
        failures.push(error);
        step(name, { error: String(error) });
      }
    };
    const searches = actions.filter((a) => a.kind === "search").length;
    let checkedSearches: number | null = null;
    await verify("audit-window", async () => {
      const after = await audit(page, vault, "after", save);
      checkedSearches = verifyAuditWindow(before, after, searches);
    });
    const coverage = auditCoverage(searches, checkedSearches);
    await verify("receipts", () => reconcileReminders(page, vault, reminders, save, step));
    await verify("visibility", () => mcp.inventory("after", p.groups));
    await verify("events", async () =>
      events.verify(reminders.flatMap(({ group, planId }) => [tasks[group]!.id, attachmentPath(group), planId])),
    );
    await verify("builds", async () => {
      const after = buildDigests(desktopRoot);
      step("builds-after", after);
      assert.deepEqual(after, builds, "采样期间桌面或 Web 制品发生变化");
      verifyRenderer(page.url());
      verifyWebOrigin(web.url(), access.origin);
    });
    if (summary.errors || summary.missing.length)
      failures.push(new Error(`错误 ${summary.errors}，缺失 ${summary.missing.length}`));
    const observationsValid = failures.length === 0 && coverage.visibleWindowVerified;
    save("summary", {
      ...summary,
      builds,
      audit: coverage,
      observationsValid,
      G: observationsValid ? summary.G : null,
      timingEligible: observationsValid && summary.timingEligible,
    });
    if (!calibration && !summary.timingEligible) failures.push(new Error("未达到按时比例、排空期限或积压要求"));
    save("verdict", {
      calibration,
      audit: coverage,
      failures: failures.map(String),
      resources: "external",
      sustained: null,
    });
    if (calibration && failures.length) {
      step("post-verdict-diagnostics", { elapsed: elapsed() });
      await diagnoseReminder(page, reminders[0]!, (data) => log("reminder-diagnostic", data));
    }
    if (failures.length) throw new AggregateError(failures, "混合负载未通过，见 " + dir);
  } catch (error) {
    step("failed", { error: String(error) });
    throw error;
  } finally {
    try {
      saveCalls?.();
    } finally {
      try {
        await browser?.close();
      } finally {
        await desktop?.close();
        step("closed");
      }
    }
  }
}

if (process.env.HUHU_MIXED !== undefined)
  assert(["measure", "calibrate"].includes(process.env.HUHU_MIXED), "HUHU_MIXED 只能为 measure 或 calibrate");

test("mixed calibration · 仅校准真实入口与四类动作", async () => {
  test.skip(process.env.HUHU_MIXED !== "calibrate", "显式启用校准");
  await run(true);
});

test("mixed workload · 预排双主体 MCP、Web 保存、外写和计划", async () => {
  test.skip(process.env.HUHU_MIXED !== "measure", "显式启用正式采样");
  await run(false);
});
