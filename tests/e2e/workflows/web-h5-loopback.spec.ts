import { chromium, expect, test, type Locator, type Page, type Response } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  formatWebLocation,
  type CapabilityResult,
  type TaskDto,
  type WebBootstrap,
} from "../../../packages/contracts/src/index.js";
import { lanMetrics } from "../helpers/lan-client-metrics.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { browserBinary } from "../ssh/workbench.js";

test.use({ trace: "off", screenshot: "off", video: "off" });
test.skip(process.env["HUHU_P06"] !== "1", "P06 由 Lead 显式启用本机回环采样");

const note = "P06.md";
const original = "回环样本";
const edited = "回环样本已修改";
const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");

type Resource = {
  phase: string;
  name: string;
  kind: string;
  startMs: number;
  status?: number;
  headersMs?: number;
  durationMs?: number;
  cached?: boolean;
  receivedHttpBytes?: number;
  completedIn?: string;
  failed?: boolean;
};

// Keep only public asset names and fixed route labels. No HAR headers, bodies, query strings or fragments.
async function sampler(web: Page, origin: string) {
  const { cdp, phases, measure, rpc } = await lanMetrics(web);
  const resources: Resource[] = [];
  const breakdown: Record<string, Record<string, { count: number; receivedHttpBytes: number }>> = {};
  const pending = new Map<string, Resource>();
  const documents: object[] = [];
  const cpuSeconds: Record<string, Record<string, number>> = {};
  const milestonesMs: Record<string, number> = {};
  let phase = "setup";
  let firstRequest = 0;
  cdp.on("Network.requestWillBeSent", ({ requestId, request, type, timestamp }) => {
    const url = new URL(request.url);
    if (url.origin !== origin || url.protocol !== "http:") return;
    firstRequest ||= timestamp;
    const name = /^\/(assets\/[\w./-]+|api\/v1\/(bootstrap|session|call))$/.test(url.pathname)
      ? url.pathname
      : type === "Document"
        ? "document"
        : "other";
    const item = { phase, name, kind: type ?? "Other", startMs: (timestamp - firstRequest) * 1000 };
    resources.push(item);
    pending.set(requestId, item);
  });
  cdp.on("Network.requestServedFromCache", ({ requestId }) => {
    const item = pending.get(requestId);
    if (item) item.cached = true;
  });
  cdp.on("Network.responseReceived", ({ requestId, response, type, timestamp }) => {
    const item = pending.get(requestId);
    if (!item) return;
    item.kind = type;
    item.status = response.status;
    item.cached = !!(item.cached || response.fromDiskCache || response.fromServiceWorker);
    item.headersMs = (timestamp - firstRequest) * 1000 - item.startMs;
  });
  cdp.on("Network.loadingFinished", ({ requestId, timestamp, encodedDataLength }) => {
    const item = pending.get(requestId);
    if (!item) return;
    item.durationMs = (timestamp - firstRequest) * 1000 - item.startMs;
    item.receivedHttpBytes = encodedDataLength;
    item.completedIn = phase;
    const phaseBreakdown = (breakdown[phase] ??= {});
    const group = (phaseBreakdown[item.kind] ??= { count: 0, receivedHttpBytes: 0 });
    group.count++;
    group.receivedHttpBytes += encodedDataLength;
    pending.delete(requestId);
  });
  cdp.on("Network.loadingFailed", ({ requestId }) => {
    const item = pending.get(requestId);
    if (item) item.failed = true;
    pending.delete(requestId);
  });

  await cdp.send("Performance.enable");
  await web.addInitScript(() => {
    const supported = PerformanceObserver.supportedEntryTypes ?? [];
    const entries: object[] = [];
    Reflect.set(window, "p06Timing", { supported, entries });
    for (const type of ["paint", "event", "long-animation-frame", "interaction-contentful-paint"]) {
      if (!supported.includes(type)) continue;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const { startTime, duration } = entry;
          const timing = entry as PerformanceEventTiming;
          const interactionId = "interactionId" in timing && typeof timing.interactionId === "number"
            ? timing.interactionId
            : undefined;
          if (type === "event") {
            const { processingStart, processingEnd } = timing;
            entries.push({
              type,
              interactionId,
              name: entry.name,
              startTime,
              duration,
              inputDelay: processingStart - startTime,
              processing: processingEnd - processingStart,
              presentation: Math.max(0, startTime + duration - processingEnd),
            });
          } else
            entries.push({ type, interactionId, startTime, duration, name: type === "paint" ? entry.name : undefined });
        }
      }).observe({ type, buffered: true, ...(type === "event" && { durationThreshold: 16 }) });
    }
  });
  async function snapshot(document: string) {
    documents.push({ document, timing: await web.evaluate(() => Reflect.get(window, "p06Timing")) });
  }
  const start = performance.now();
  async function sample<T>(name: string, action: () => Promise<T>) {
    phase = name;
    milestonesMs[name + "Start"] = performance.now() - start;
    try {
      const result = await measure(name, async () => {
        const value = await action();
        milestonesMs[name + "End"] = performance.now() - start;
        return value;
      });
      const { metrics } = await cdp.send("Performance.getMetrics");
      cpuSeconds[name] = Object.fromEntries(
        metrics
          .filter(({ name }) =>
            ["ScriptDuration", "TaskDuration", "LayoutDuration", "RecalcStyleDuration"].includes(name),
          )
          .map(({ name, value }) => [name, value]),
      );
      return result;
    } finally {
      phase = "between";
    }
  }
  return { cdp, sample, snapshot, data: { phases, milestonesMs, resources, breakdown, rpc, cpuSeconds, documents } };
}

async function saveResult<T>(reply: Response) {
  expect(reply.status()).toBe(200);
  const result = (await reply.json()) as CapabilityResult<T>;
  if (!result.ok) throw new Error("保存未成功");
  return result.data;
}

async function session(response: Response) {
  expect(response.status()).toBe(200);
  const { sessionId, generation, vaultInstance, hostVersion, webVersion } = (await response.json()) as WebBootstrap;
  expect(Boolean(sessionId && generation && vaultInstance)).toBe(true);
  return { digest: sha256(JSON.stringify([sessionId, generation, vaultInstance])), hostVersion, webVersion };
}

for (const [name, width, height, touch] of [
  ["Web 1280", 1280, 800, false],
  ["H5 390", 390, 844, true],
] as const) {
  test(`P06 ${name} · loopback login, edit, save and revisit`, async () => {
    test.setTimeout(150_000);
    if (!browserBinary) throw new Error("需要 Playwright Chromium 或 Microsoft Edge");
    const viewport = { width, height };
    const evidence: Record<string, unknown> = {
      candidate: process.env["HUHU_CANDIDATE_GIT_SHA"],
      network: "127.0.0.1 loopback, no shaping, warm Host and browser, fresh context",
      viewport,
      touchEmulation: touch,
      platform: process.platform,
      node: process.version,
      completed: false,
      timing:
        "Driver milestones from sampler start. CDP resource times relative to first request. Phase HTTP bytes by completion. CPU counters are cumulative snapshots. One sample per phase.",
    };
    const desktop = await openApp(
      {},
      withPluginChoices({ tasks: true, notes: true }, (vault) =>
        writeFileSync(path.join(vault, note), original + "\n"),
      ),
    );
    try {
      await engineReady(desktop.page);
      const task = await call<TaskDto>(desktop.page, "tasks.create", { title: "P06 初始任务", type: "human" });
      const listener = await startLocalHost(desktop.page);
      const access = await createWebAccess(desktop.page, listener, "P06 回环采样");
      const { origin } = access;
      expect(origin).toBe(`http://127.0.0.1:${listener.port}`);
      const browser = await chromium.launch({ executablePath: browserBinary, headless: true });
      try {
        evidence.browser = browser.version();
        const web = await browser.newPage({
          viewport,
          isMobile: touch,
          hasTouch: touch,
          deviceScaleFactor: touch ? 2 : 1,
          locale: "zh-CN",
        });
        web.setDefaultTimeout(20_000);
        const errors: string[] = [];
        web.on("pageerror", (error) => errors.push(error.name));
        const { sample, snapshot, data, cdp } = await sampler(web, origin);
        Object.assign(evidence, data, { errors });
        const activate = (target: Locator) => (touch ? target.tap() : target.click());
        const bootstrap = () => web.waitForResponse(origin + "/api/v1/bootstrap");
        const saving = (capability: string) =>
          web.waitForResponse(
            (r) =>
              r.url() === origin + "/api/v1/call" &&
              r.request().method() === "POST" &&
              r.request().postDataJSON()?.capability === capability,
          );
        const keyField = web.getByLabel("网页访问密钥", { exact: true });
        await sample("anonymous", async () => {
          const [reply, document] = await Promise.all([bootstrap(), web.goto(origin)]);
          expect(document?.status()).toBe(200);
          expect(await document?.serverAddr()).toEqual({ ipAddress: "127.0.0.1", port: listener.port });
          expect(reply.status()).toBe(401);
          await expect(keyField).toBeVisible();
          await expect(keyField).toBeEditable();
        });
        // A Windows laptop can report a touch screen alongside a primary mouse.
        const input = await web.evaluate(() => ({
          width: innerWidth,
          maxTouchPoints: navigator.maxTouchPoints,
          native: "huhuHost" in window,
          coarse: matchMedia("(pointer: coarse)").matches,
          hover: matchMedia("(hover: hover)").matches,
        }));
        evidence.input = input;
        expect(input).toMatchObject({ width, coarse: touch, hover: !touch, native: false });
        if (touch) expect(input.maxTouchPoints).toBeGreaterThan(0);
        const key = new URLSearchParams(new URL(access.link).hash.slice(1)).get("key");
        if (!key) throw new Error("缺少合成 Web Key");
        await activate(keyField);
        // Avoid putting the Key in a Playwright fill step, navigation URL or failure message.
        await cdp.send("Input.insertText", { text: key });
        const initial = await sample("loginToHome", async () => {
          const [login, reply] = await Promise.all([
            web.waitForResponse(origin + "/api/v1/session"),
            bootstrap(),
            activate(web.getByRole("button", { name: "登录", exact: true })),
          ]);
          expect(login.status()).toBe(204);
          await expect(web.getByTestId("home-dashboard")).toBeVisible({ timeout: 20_000 });
          return session(reply);
        });
        evidence.session = initial;

        const row = web.getByTestId("task-row").and(web.locator(`[data-task-id="${task.id}"]`));
        const detail = web.getByTestId("task-detail");
        const title = detail.getByTestId("task-detail-editor").getByRole("textbox", { name: "任务名称" });
        const updated = "P06 保存后的任务";
        async function editable(expected: string) {
          await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
          await expect(title).toBeVisible();
          await expect(title).toHaveValue(expected);
          await expect(title).toBeEditable();
        }
        await sample("firstTaskList", async () => {
          if (touch) {
            await web.getByTestId("workbench-nav-button").tap();
            await web.getByTestId("rail-module-tasks").tap();
            await expect(web.getByTestId("workbench-drawer")).toBeHidden();
          } else await web.locator('[data-region="rail"] [data-module-id="tasks"]').click();
          await expect(row).toBeVisible();
          await expect(row).toContainText(task.title);
        });
        await sample("firstTaskEditable", async () => {
          await activate(row.getByTestId("task-open"));
          await editable(task.title);
        });
        await sample("firstInput", async () => {
          await activate(title);
          await expect(title).toBeFocused();
          await title.fill(updated);
          await expect(title).toHaveValue(updated);
        });
        const saved = await sample("saveToConfirmation", async () => {
          const [reply] = await Promise.all([saving("tasks.update"), title.blur()]);
          const result = await saveResult<TaskDto>(reply);
          expect(result).toMatchObject({ id: task.id, title: updated });
          expect(result.version).not.toBe(task.version);
          await expect(detail.getByTestId("detail-title")).toHaveValue(updated);
          return result;
        });
        evidence.task = await sample("desktopReadback", async () => {
          const read = await call<TaskDto>(desktop.page, "tasks.read", { id: task.id });
          expect(read).toMatchObject({ id: task.id, title: updated, version: saved.version, problems: [] });
          const bytes = readFileSync(path.join(desktop.vault, read.path));
          expect(bytes.toString("utf8")).toContain(updated);
          expect(sha256(bytes).slice(0, 16)).toBe(read.version);
          return { id: read.id, initialVersion: task.version, savedVersion: read.version, sha256: sha256(bytes) };
        });
        await snapshot("loginAndFirstTask");

        async function revisit(module: "tasks" | "notes", target: string) {
          const route = formatWebLocation({ module, target });
          const [reply, document] = await Promise.all([bootstrap(), web.goto(origin + route)]);
          expect(document?.status()).toBe(200);
          expect(await session(reply)).toEqual(initial);
          await expect(keyField).toHaveCount(0);
          expect(new URL(web.url()).pathname).toBe(route);
        }
        await sample("sameSessionTaskEditable", async () => {
          await revisit("tasks", task.id);
          await editable(updated);
        });
        await snapshot("taskRevisit");
        const prose = web.getByTestId("markdown-editor").locator(".ProseMirror");
        await sample("firstNoteEditable", async () => {
          await revisit("notes", note);
          await expect(prose).toBeVisible({ timeout: 20_000 });
          await expect(prose).toHaveText(original);
          await expect(prose).toBeEditable();
          await activate(prose);
          await expect(prose).toBeFocused();
        });
        const noteSave = await sample("noteInputToConfirmation", async () => {
          await web.keyboard.press("ControlOrMeta+End");
          const [reply] = await Promise.all([
            saving("notes.save"),
            web.keyboard.insertText(edited.slice(original.length)),
          ]);
          await expect(prose).toHaveText(edited);
          return saveResult<{ version: string }>(reply);
        });
        evidence.note = await sample("noteReadback", async () => {
          const disk = () => readFileSync(path.join(desktop.vault, note), "utf8");
          expect(disk().trimEnd()).toBe(edited);
          const read = await call<{ text: string; version: string }>(desktop.page, "notes.read", { path: note });
          expect(read.text).toBe(disk());
          expect(read.version).toBe(noteSave.version);
          expect(read.version).toBe(sha256(read.text).slice(0, 16));
          return { version: read.version, sha256: sha256(read.text) };
        });
        await snapshot("firstNote");
        await sample("sameSessionNoteEditable", async () => {
          await revisit("notes", note);
          await expect(prose).toHaveText(edited, { timeout: 20_000 });
          await expect(prose).toBeEditable();
        });
        await snapshot("noteRevisit");
        expect(data.resources.filter((item) => item.name === "/api/v1/session")).toHaveLength(1);
        expect(
          data.resources.some(
            (item) => item.phase === "anonymous" && item.kind === "Script" && (item.receivedHttpBytes ?? 0) > 0,
          ),
        ).toBe(true);
        expect(data.rpc.filter((name) => name === "tasks.update")).toHaveLength(1);
        expect(data.rpc.filter((name) => name === "notes.save")).toHaveLength(1);
        expect(errors).toEqual([]);
        evidence.completed = true;
      } finally {
        await browser.close();
        await call(desktop.page, "access.keys.revoke", { id: access.id });
        await stopLocalHost(desktop.page);
      }
    } finally {
      try {
        writeFileSync(test.info().outputPath("p06-loopback.json"), JSON.stringify(evidence, null, 2) + "\n");
      } finally {
        await desktop.close();
      }
    }
  });
}
