#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, readdirSync, readlinkSync } from "node:fs";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { arch, cpus, release, totalmem } from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { isolatedCore, localCoreRelay, shellQuote } from "./homecli-isolated-core.mjs";

const workload = fileURLToPath(new URL("./homecli-perf-workload.mjs", import.meta.url));
const options = parseArgs({
  options: {
    smoke: { type: "boolean" },
    desktop: { type: "string", multiple: true },
    revision: { type: "string", multiple: true },
    hc: { type: "string" },
    out: { type: "string" },
    relay: { type: "boolean" },
  },
}).values;
if (
  process.platform !== "linux" ||
  !options.out ||
  (!options.smoke &&
    (!options.desktop?.length ||
      options.desktop.length !== options.revision?.length ||
      !options.revision.every((value) => /^[a-f0-9]{40}$/u.test(value))))
) {
  throw Error(
    "Usage: node scripts/measure-homecli-workbench.mjs --out FILE [--hc PATH] (--smoke | --desktop APP --revision SHA [--desktop BASELINE --revision SHA] [--relay])",
  );
}

const binary = await realpath(
  options.hc ?? process.env.HUHU_HOMECLI_HC_BIN ?? path.join(process.env.HOME, ".local/bin/hc"),
);
const settings = options.smoke
  ? {
      repetitions: 1,
      panes: [1],
      initial: 24,
      bytes: 128,
      rate: 100,
      warmMs: 100,
      idleMs: 500,
      pressureMs: 900,
      samples: 3,
      reclaims: 1,
      quietMs: 300,
      drags: 0,
    }
  : {
      repetitions: 5,
      panes: [1, 4, 8],
      initial: 10_000,
      bytes: 128,
      rate: 100,
      warmMs: 10_000,
      idleMs: 30_000,
      pressureMs: 60_000,
      samples: 100,
      reclaims: 20,
      quietMs: 30_000,
      drags: 10,
    };
const clockHz = Number(execFileSync("getconf", ["CLK_TCK"], { encoding: "utf8" }));
const env = {
  kernel: release(),
  arch: arch(),
  cpu: cpus()[0]?.model,
  cores: cpus().length,
  ramBytes: totalmem(),
  node: process.version,
  hc: execFileSync(binary, ["--version"], { encoding: "utf8" }).trim(),
  samplerHead: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
};
const network = options.relay
  ? { delay: 40, dropEvery: 100, seed: 17, disconnectAt: 20_000, reconnectAfter: 5000 }
  : null;
const evidence = {
  mode: options.smoke ? "loopback-hc-smoke" : "electron",
  environment: env,
  settings,
  network,
  runs: [],
};

function stats(values) {
  if (!values.length) return null;
  const sorted = values.toSorted((a, b) => a - b);
  const mid = sorted.length / 2;
  return {
    n: sorted.length,
    p50: sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
    min: sorted[0],
    max: sorted.at(-1),
  };
}

function summarize(runs) {
  const groups = new Map();
  for (const run of runs) {
    const key = run.revision + " | " + run.paneCount;
    const group = groups.get(key) ?? [];
    group.push(run);
    groups.set(key, group);
  }
  function latency(group, phase) {
    const trials = group
      .map((run) => run.phases.find((item) => item.name === phase)?.inputs?.p95)
      .filter(Number.isFinite);
    const spread = stats(trials);
    const mad = spread ? stats(trials.map((value) => Math.abs(value - spread.p50))).p50 : null;
    return { trials: spread, mad, budgetMs: spread && spread.p50 + 2 * mad };
  }
  return Object.fromEntries(
    [...groups].map(([key, group]) => [
      key,
      {
        coldReady: stats(group.map((run) => run.coldReadyMs)),
        coldPaint: stats(group.map((run) => run.coldPaintMs)),
        coldInput: stats(group.map((run) => run.coldInputMs)),
        warmReady: stats(group.map((run) => run.warmReadyMs)),
        warmPaint: stats(group.map((run) => run.warmPaintMs)),
        warmInput: stats(group.map((run) => run.warmInputMs)),
        switchPaint: stats(group.map((run) => run.switchMs)),
        quiet: latency(group, "quiet"),
        pressure: latency(group, "pressure"),
      },
    ]),
  );
}

async function until(read, timeout = 30_000) {
  const deadline = performance.now() + timeout;
  do {
    const result = await read();
    if (result) return result;
    await wait(25);
  } while (performance.now() < deadline);
  throw Error("Timed out waiting for measured workload");
}

async function withFixture(run) {
  const directory = await mkdtemp("/tmp/hc19-perf-");
  const core = await isolatedCore(path.join(directory, "core"), binary);
  const data = path.join(directory, "workload");
  const vault = path.join(directory, "vault");
  await Promise.all([data, vault].map((p) => mkdir(p, { mode: 0o700 })));
  try {
    return await run({ directory, core, data, vault });
  } finally {
    await core.stop();
    await rm(directory, { recursive: true, force: true });
  }
}

function sampleProc(pid, previous, now) {
  if (!pid) return null;
  try {
    const base = "/proc/" + pid;
    const stat = readFileSync(base + "/stat", "utf8");
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    const ticks = Number(fields[11]) + Number(fields[12]);
    const rssBytes = Number(/^VmRSS:\s+(\d+)/m.exec(readFileSync(base + "/status", "utf8"))?.[1] ?? 0) * 1024;
    const links = readdirSync(base + "/fd").flatMap((fd) => {
      try {
        return [readlinkSync(base + "/fd/" + fd)];
      } catch (error) {
        if (error.code === "ENOENT") return [];
        throw error;
      }
    });
    const before = previous.get(pid);
    previous.set(pid, { ticks, now });
    const cpuPercent =
      before && now > before.now ? ((ticks - before.ticks) * 100_000) / (clockHz * (now - before.now)) : null;
    return { pid, rssBytes, cpuPercent, socketFds: links.filter((name) => name.startsWith("socket:[")).length };
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ESRCH") return null;
    throw error;
  }
}

function workArgs(data, pane) {
  return [
    process.execPath,
    workload,
    data,
    String(pane),
    String(settings.initial),
    String(settings.bytes),
    String(settings.rate),
  ];
}

async function written(data, pane, pressure) {
  const file = path.join(data, pane + ".json");
  return until(async () => {
    if (!existsSync(file)) return null;
    const state = JSON.parse(await readFile(file, "utf8"));
    return !pressure || state.pressureLines !== undefined ? state : null;
  });
}

async function smoke() {
  return withFixture(async ({ core, data }) => {
    const start = performance.now();
    await core.start();
    const status = await core.json("server", "status");
    const coldMs = performance.now() - start;
    const started = await core.json("run", "--bg", "--no-parent", "--", ...workArgs(data, 1));
    const address = started.address ?? started.terminal?.address ?? started.id;
    assert.equal(typeof address, "string", JSON.stringify(started));
    assert.equal((await written(data, 1, false)).seededLines, settings.initial);
    const previous = new Map();
    const resources = [sampleProc(status.pid, previous, performance.now())];
    const warm = performance.now();
    await core.json("server", "status");
    const warmMs = performance.now() - warm;
    const captured = [];
    async function input(index) {
      const sent = performance.now();
      await core.json("send", address, "I-" + index);
      await until(async () => (await core.call("read", address)).stdout.includes("R-1-I-" + index));
      captured.push(performance.now() - sent);
    }
    for (let n = 1; n <= settings.samples; n++) await input(n);
    await writeFile(
      path.join(data, "pressure.json"),
      JSON.stringify({ lines: (settings.pressureMs * settings.rate) / 1000 }),
    );
    for (let n = settings.samples + 1; n <= settings.samples * 2; n++) await input(n);
    const generated = await written(data, 1, true);
    assert.equal(generated.pressureLines, (settings.pressureMs * settings.rate) / 1000);
    assert.ok((await core.call("read", address)).stdout.includes("END-1"));
    assert.deepEqual(
      (await readFile(path.join(data, "1.inputs"), "utf8")).trim().split("\n"),
      Array.from({ length: settings.samples * 2 }, (_, index) => "I-" + (index + 1)),
    );
    resources.push(sampleProc(status.pid, previous, performance.now()));
    await core.json("kill", address);
    await core.stop();
    assert.equal(existsSync(core.endpoint), false);
    assert.equal(sampleProc(generated.pid, previous, performance.now())?.rssBytes || 0, 0);
    return {
      coldMs,
      warmMs,
      cliRoundTripMs: stats(captured),
      generated,
      resources,
      coreSocketRemoved: true,
      workerExited: true,
    };
  });
}

function split(panes, depth = 0, name = "root") {
  if (panes.length === 1) return { kind: "leaf", id: "pane-" + panes[0].index, sessionId: panes[0].id };
  const half = panes.length / 2;
  return {
    kind: "split",
    id: "split-" + name,
    axis: depth % 2 ? "rows" : "columns",
    ratio: 0.5,
    first: split(panes.slice(0, half), depth + 1, name + "-a"),
    second: split(panes.slice(half), depth + 1, name + "-b"),
  };
}

// Renderer-side clock starts on the trusted Enter event and ends on the first frame
// after the response marker becomes observable in the selected xterm's real DOM.
async function installProbe(page) {
  await page.evaluate(() => {
    let current;
    const samples = [];
    const frames = [];
    const longTasks = [];
    const output = new Map();
    let last = performance.now();
    const frame = (now) => {
      frames.push({ at: now, ms: now - last });
      last = now;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    if (PerformanceObserver.supportedEntryTypes.includes("longtask")) {
      new PerformanceObserver((list) => {
        for (const item of list.getEntries()) longTasks.push({ at: item.startTime, ms: item.duration });
      }).observe({ type: "longtask", buffered: true });
    }
    document.addEventListener(
      "keydown",
      (event) => {
        if (current && event.isTrusted && event.key === "Enter" && event.target?.closest?.(".xterm"))
          current.started = performance.now();
      },
      true,
    );
    const observer = new MutationObserver(() => {
      for (const pane of document.querySelectorAll("[data-session-id]")) {
        const text = pane.querySelector(".xterm-rows")?.textContent;
        if (!text) continue;
        const session = pane.getAttribute("data-session-id");
        for (const hit of text.matchAll(/O-(\d+)-(\d{6})/gu)) {
          const key = session + ":" + hit[1];
          const sequence = Number(hit[2]);
          const present = output.get(key) ?? { highest: 0, visibleGapCount: 0, newlyVisible: 0 };
          if (sequence > present.highest) {
            if (present.highest) present.visibleGapCount += sequence - present.highest - 1;
            present.highest = sequence;
            present.newlyVisible++;
            output.set(key, present);
          }
        }
        if (!current?.started) continue;
        const matches = [...text.matchAll(/R-(\d+)-I-(\d+)(?!\d)/gu)].filter((hit) => Number(hit[2]) === current.index);
        if (!matches.length) continue;
        const sample = {
          ...current,
          observedPane: Number(matches[0][1]),
          observedSession: session,
          duplicates: matches.length - 1,
        };
        current = undefined;
        requestAnimationFrame(() => samples.push({ ...sample, latencyMs: performance.now() - sample.started }));
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    const terminalStyle = () => {
      const rows = document.querySelector(".xterm-rows");
      const style = rows && getComputedStyle(rows);
      return style
        ? {
            font: style.fontFamily,
            fontSize: style.fontSize,
            foreground: style.color,
            background: style.backgroundColor,
          }
        : null;
    };
    Reflect.set(window, "__homecliPerf", {
      arm: (input) => {
        current = input;
      },
      seen: (index) => samples.some((sample) => sample.index === index),
      read: () => ({
        samples,
        frames,
        longTasks,
        output: Object.fromEntries(output),
        width: innerWidth,
        height: innerHeight,
        dpr: devicePixelRatio,
        terminalStyle: terminalStyle(),
        xterm: document.querySelectorAll(".xterm").length,
      }),
    });
  });
}

async function desktopRun(executable, paneCount) {
  const { _electron: electron } = await import("@playwright/test");
  return withFixture(async ({ directory, core, data, vault }) => {
    const relay = network ? await localCoreRelay(path.join(directory, "relay.sock"), core.endpoint, network) : null;
    const appEnv = {
      ...core.env,
      HUHU_HOMECLI_HC_BIN: binary,
      HUHU_HOMECLI_CORE_ENDPOINT: relay?.endpoint ?? core.endpoint,
      HUHU_HOMECLI_CORE_SESSION: core.session,
      HUHU_VAULT: vault,
    };
    let app;
    const snapshots = [];
    const prior = new Map();
    const sockets = new Set();
    let timer;
    try {
      app = await electron.launch({
        executablePath: executable,
        args: ["--no-sandbox", "--user-data-dir=" + path.join(directory, "desktop")],
        env: appEnv,
      });
      const page = await app.firstWindow();
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1280, 800));
      await page.getByTestId("engine-state").filter({ hasText: "引擎就绪" }).waitFor();
      const version = await app.evaluate(({ app: electronApp }) => ({
        app: electronApp.getVersion(),
        electron: process.versions.electron,
        chromium: process.versions.chrome,
      }));
      const appHc = async (capability, input = {}) =>
        page.evaluate(
          async ({ capability, input }) => {
            const host = await window.huhuHost.engine();
            const key = crypto.randomUUID();
            const response = await fetch(host.baseUrl + "/api/v1/call", {
              method: "POST",
              headers: { authorization: "Bearer " + host.token, "content-type": "application/json" },
              body: JSON.stringify({ capability, input, requestId: key, idempotencyKey: key }),
            });
            const result = await response.json();
            if (!result.ok) throw Error(capability + " " + JSON.stringify(result.error));
            return result.data;
          },
          { capability, input },
        );
      const entrance = page.getByRole("button", { name: "homecli", exact: true }).first();
      const cold = performance.now();
      await entrance.click();
      await core.start();
      await appHc("homecli.runtime.prepare");
      const coldReadyMs = performance.now() - cold;
      const hcFacts = await appHc("homecli.runtime.status");
      const coreStatus = await core.json("server", "status");
      const renderer = await page.context().newCDPSession(page);
      page.on("websocket", (socket) => {
        if (!new URL(socket.url()).pathname.startsWith("/ws/terminal/")) return;
        sockets.add(socket);
        socket.on("close", () => sockets.delete(socket));
      });
      const sample = async (stage) => {
        const now = performance.now();
        const pids = await app.evaluate(({ app: electronApp }) =>
          electronApp.getAppMetrics().map(({ pid, type }) => ({ pid, type })),
        );
        const engine = readdirSync(path.join(vault, ".huhu/runtime"), { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .flatMap((entry) => {
            try {
              return [
                JSON.parse(readFileSync(path.join(vault, ".huhu/runtime", entry.name, "engine.json"), "utf8")).pid,
              ];
            } catch (error) {
              if (error.code === "ENOENT") return [];
              throw error;
            }
          })[0];
        const counts = await renderer.send("Memory.getDOMCounters");
        const dom = await page.evaluate(() => ({
          mountedXterm: document.querySelectorAll(".xterm").length,
          visibleXterm: [...document.querySelectorAll(".xterm")].filter(
            (node) => node.getClientRects().length > 0 && !node.closest("[hidden]"),
          ).length,
          openAttach: document.querySelectorAll('[data-testid="terminal-view"][data-state="open"]').length,
          width: document.querySelector('[data-testid="homecli-module"]')?.getBoundingClientRect().width,
        }));
        snapshots.push({
          stage,
          at: now,
          ws: sockets.size,
          relay: relay?.connections ?? 0,
          listeners: counts.jsEventListeners,
          ...dom,
          engine: sampleProc(engine, prior, now),
          core: sampleProc(coreStatus.pid, prior, now),
          app: pids.map(({ pid, type }) => ({ type, ...sampleProc(pid, prior, now) })),
        });
      };
      await sample("idle-no-pane");
      const space = (await appHc("homecli.workspaces.local.list"))[0];
      const panes = [];
      for (let index = 1; index <= paneCount; index++) {
        const { id, terminalId } = await appHc("homecli.sessions.launch", {
          spaceId: space.id,
          spaceRevision: space.revision,
          provider: "shell",
          shell: "sh",
          command: workArgs(data, index).map(shellQuote).join(" "),
          requestId: randomUUID(),
        });
        panes.push({ index, id, terminalId });
      }
      const workspace = { spaceId: space.id };
      const getLayout = () => appHc("homecli.layout.local.get", workspace);
      const current = await getLayout();
      const installed = await appHc("homecli.layout.local.save", {
        ...workspace,
        baseVersion: current.version,
        layout: { tabs: [{ id: "perf-tab", pane: split(panes) }] },
      });
      const all = page.getByTestId("workspace-pane");
      const terminal = (pane) =>
        all.and(page.locator("[data-session-id='" + pane.id + "']")).getByTestId("terminal-view");
      const readMarker = (pane, text) =>
        until(() =>
          terminal(pane)
            .locator(".xterm-rows")
            .textContent({ timeout: 800 })
            .then(
              (body) => body?.includes(text),
              () => false,
            ),
        );
      const tabs = page.getByTestId("homecli-workspace-tabstrip").getByRole("tab");
      await tabs.first().click();
      await readMarker(panes[0], "READY-1");
      const coldPaintMs = performance.now() - cold;
      for (const pane of panes) await written(data, pane.index, false);
      await installProbe(page);
      let idx = 0;
      const input = async (pane, timeout = 1500) => {
        const view = terminal(pane);
        const index = ++idx;
        await view.locator(".xterm-helper-textarea").focus({ timeout: 1000 });
        await page.evaluate((marker) => Reflect.get(window, "__homecliPerf").arm(marker), {
          index,
          pane: pane.index,
          session: pane.id,
        });
        await page.keyboard.type("I-" + index);
        await page.keyboard.press("Enter");
        try {
          await page.waitForFunction((marker) => Reflect.get(window, "__homecliPerf").seen(marker), index, { timeout });
          return true;
        } catch (error) {
          if (error.name !== "TimeoutError") throw error;
          return false;
        }
      };
      assert.ok(await input(panes[0]), "Missing first cold input response");
      const coldInputMs = performance.now() - cold;
      const home = page.getByRole("button", { name: "工作台", exact: true }).first();
      await home.click();
      const warm = performance.now();
      await entrance.click();
      assert.ok((await appHc("homecli.runtime.status")).daemon, "Warm arrival has no running daemon");
      const warmReadyMs = performance.now() - warm;
      await readMarker(panes[0], "R-1-I-" + idx);
      const warmPaintMs = performance.now() - warm;
      assert.ok(await input(panes[0]), "Missing first warm input response");
      const warmInputMs = performance.now() - warm;
      const other = path.join(vault, "other");
      await mkdir(other);
      await appHc("homecli.workspaces.local.save", { name: "Perf Second Space", root: other });
      const spaces = page.getByTestId("homecli-space-item");
      await spaces.filter({ hasText: "Perf Second Space" }).click();
      const switching = performance.now();
      await page.locator("[data-space-id='" + space.id + "']").click();
      await readMarker(panes[0], "R-1-I-" + idx);
      const switchMs = performance.now() - switching;
      await sample("before-load");
      await wait(settings.warmMs);
      const browserNow = () => page.evaluate(() => performance.now());
      async function windowSamples(name, duration) {
        const start = performance.now();
        const rendererStart = await browserNow();
        const startId = idx;
        for (let n = 0; n < settings.samples; n++) {
          await wait(Math.max(0, start + (n * duration) / settings.samples - performance.now()));
          const budget = start + duration - performance.now();
          if (budget <= 0) break;
          try {
            await input(panes[n % paneCount], Math.min(1500, budget));
          } catch (error) {
            if (error.name !== "TimeoutError") throw error;
            snapshots.push({ stage: name + "-input-unavailable", index: idx, message: error.name });
          }
        }
        await wait(Math.max(0, start + duration - performance.now()));
        return {
          name,
          durationMs: performance.now() - start,
          rendererStart,
          rendererEnd: await browserNow(),
          first: startId + 1,
          last: idx,
        };
      }
      let background = Promise.resolve();
      timer = setInterval(() => {
        background = background
          .then(() => sample("active"))
          .catch((error) => {
            snapshots.push({ stage: "resource-sample-error", message: String(error) });
          });
      }, 1000);
      const quiet = await windowSamples("quiet", settings.idleMs);
      const pressureLines = (settings.pressureMs * settings.rate) / 1000;
      await writeFile(path.join(data, "pressure.json"), JSON.stringify({ lines: pressureLines }));
      let outage;
      let reconnect;
      if (relay)
        outage = wait(network.disconnectAt).then(async () => {
          const disconnected = performance.now();
          relay.disconnect();
          await wait(network.reconnectAfter);
          const restored = performance.now();
          relay.reconnect();
          reconnect = { disconnected, restored, allOpenMs: null };
          for (const pane of panes) {
            const retry = terminal(pane).getByRole("button", { name: /重试|重新连接/u });
            if (await retry.isVisible()) await retry.click();
          }
          await until(async () =>
            (await Promise.all(panes.map((pane) => terminal(pane).getAttribute("data-state")))).every(
              (state) => state === "open",
            ),
          );
          reconnect.allOpenMs = performance.now() - restored;
        });
      const pressure = await windowSamples("pressure", settings.pressureMs);
      await outage;
      clearInterval(timer);
      await background;
      const generated = await Promise.all(panes.map((pane) => written(data, pane.index, true)));
      for (const item of generated) assert.equal(item.pressureLines, pressureLines);
      for (const pane of panes) {
        if ((await terminal(pane).getAttribute("data-state")) !== "open") {
          const retry = terminal(pane).getByRole("button", { name: /重试|重新连接/u });
          if (await retry.isVisible()) await retry.click();
        }
        await readMarker(pane, "END-" + pane.index);
      }
      const drags = [];
      const divider =
        paneCount === 1
          ? page.getByRole("separator", { name: /辅助/u }).first()
          : page.getByTestId("workspace-divider").first();
      for (let n = 0; n < settings.drags; n++) {
        const box = await divider.boundingBox({ timeout: 1000 }).catch(() => null);
        if (!box) {
          drags.push({ unavailable: "visible requested divider" });
          break;
        }
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        const dx = (n % 2 ? -1 : 1) * 240;
        const before = (await getLayout()).version;
        const started = await browserNow();
        await page.mouse.move(x, y);
        await page.mouse.down();
        const drag = performance.now();
        for (let i = 1; i <= 30; i++) {
          await wait(Math.max(0, drag + (i * 1000) / 30 - performance.now()));
          await page.mouse.move(x + (dx * i) / 30, y);
        }
        if (n === settings.drags - 1) await page.keyboard.press("Escape");
        await page.mouse.up();
        if (paneCount > 1 && n < settings.drags - 1) await until(async () => (await getLayout()).version > before);
        drags.push({
          started,
          ended: await browserNow(),
          pixels: dx,
          revisions: (await getLayout()).version - before,
          cancelled: n === settings.drags - 1,
        });
        await wait(1000);
      }
      for (let round = 0; round < settings.reclaims; round++) {
        await home.click();
        await sample("hidden");
        await entrance.click();
        await terminal(panes[0]).locator(".xterm-rows").waitFor();
        await sample("shown");
      }
      const inputs = await Promise.all(
        panes.map(({ index }) =>
          readFile(path.join(data, index + ".inputs"), "utf8").then(
            (body) => body.trim().split("\n"),
            (error) => {
              if (error.code === "ENOENT") return [];
              throw error;
            },
          ),
        ),
      );
      const rendererData = await page.evaluate(() => Reflect.get(window, "__homecliPerf").read());
      await tabs.first().click({ button: "right" });
      await page.getByRole("menuitem", { name: "全部关闭" }).click();
      await page.getByTestId("workspace-close-dialog").getByRole("button", { name: "终止并关闭" }).click();
      await until(async () => (await getLayout()).layout.tabs.length === 0);
      const reclaim = performance.now();
      while (performance.now() < reclaim + settings.quietMs) {
        await sample("after-close");
        await wait(1000);
      }
      const phases = [quiet, pressure].map((phase) => {
        const samples = rendererData.samples.filter(({ index }) => index >= phase.first && index <= phase.last);
        const valid = samples.filter(
          (sample) =>
            sample.observedPane === sample.pane && sample.observedSession === sample.session && !sample.duplicates,
        );
        const events = inputs.flat().filter((marker) => {
          const index = Number(marker.slice(2));
          return index >= phase.first && index <= phase.last;
        });
        return {
          ...phase,
          inputs: stats(valid.map(({ latencyMs }) => latencyMs)),
          missing: settings.samples - samples.length,
          wrongOrDuplicate: samples.length - valid.length,
          replayedByProgram: events.length - new Set(events).size,
          longTasks: rendererData.longTasks.filter(({ at }) => at >= phase.rendererStart && at <= phase.rendererEnd),
          frameMs: stats(
            rendererData.frames
              .filter(({ at }) => at >= phase.rendererStart && at <= phase.rendererEnd)
              .map(({ ms }) => ms),
          ),
        };
      });
      for (const drag of drags) {
        if (drag.unavailable) continue;
        drag.frameMs = stats(
          rendererData.frames.filter(({ at }) => at >= drag.started && at <= drag.ended).map(({ ms }) => ms),
        );
        drag.longTasks = rendererData.longTasks.filter(({ at }) => at >= drag.started && at <= drag.ended);
      }
      const remainingWorkers = generated
        .filter(({ pid }) => (sampleProc(pid, prior, performance.now())?.rssBytes ?? 0) > 0)
        .map(({ pid }) => pid);
      return {
        executable,
        version,
        paneCount,
        core: hcFacts,
        coldReadyMs,
        coldPaintMs,
        coldInputMs,
        warmReadyMs,
        warmPaintMs,
        warmInputMs,
        switchMs,
        initialRevision: installed.version,
        phases,
        generated,
        drags,
        snapshots,
        rendererData,
        reconnect,
        remainingWorkers,
        relayTraffic: relay?.traffic ?? null,
      };
    } finally {
      clearInterval(timer);
      try {
        await app?.close();
      } finally {
        await relay?.close();
      }
    }
  });
}

try {
  if (options.smoke) evidence.runs.push(await smoke());
  else {
    const targets = options.desktop.map((executable, index) => ({ executable, revision: options.revision[index] }));
    for (const paneCount of settings.panes) {
      for (let trial = 0; trial < settings.repetitions; trial++) {
        const order = trial % 2 ? targets.toReversed() : targets;
        for (const { executable, revision } of order) {
          const run = await desktopRun(await realpath(executable), paneCount);
          evidence.runs.push({ trial: trial + 1, revision, ...run });
          await writeFile(options.out, JSON.stringify(evidence, null, 2) + "\n");
        }
      }
    }
  }
} catch (error) {
  evidence.error = String(error);
  throw error;
} finally {
  if (!options.smoke) evidence.summary = summarize(evidence.runs);
  await writeFile(options.out, JSON.stringify(evidence, null, 2) + "\n");
}
