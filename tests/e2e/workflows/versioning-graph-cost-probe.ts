import {
  expect,
  type ElectronApplication,
  type Locator,
  type Page,
  type Request,
  type Response,
} from "@playwright/test";
import type { CapabilityResult } from "@huhu/contracts";
import type { GitHistoryRequest, GitHistoryResponse } from "../../../packages/contracts/src/git-history/read.js";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Same process identities as perf-note-journey. The peak is a lifetime high-water mark
// for each process, not a simultaneous sum or a peak attributed to the last click.
export async function graphMemory(app: ElectronApplication, page: Page, vault: string) {
  const runtime = join(vault, ".huhu", "runtime");
  const enginePids = readdirSync(runtime).map(
    (machine) => (JSON.parse(readFileSync(join(runtime, machine, "engine.json"), "utf8")) as { pid: number }).pid,
  );
  const window = await app.browserWindow(page);
  try {
    const rendererPid = await window.evaluate((win) => win.webContents.getOSProcessId());
    return await app.evaluate(
      ({ app }, { rendererPid, enginePids }) => {
        const metrics = app.getAppMetrics();
        const read = (ids: number[]) => {
          const metric = metrics.find((item) => ids.includes(item.pid));
          if (!metric) return null;
          const { workingSetSize, peakWorkingSetSize } = metric.memory;
          return { workingSetKiB: workingSetSize || null, peakWorkingSetKiB: peakWorkingSetSize || null };
        };
        return { renderer: read([rendererPid]), engine: read(enginePids) };
      },
      { rendererPid, enginePids },
    );
  } finally {
    await window.dispose();
  }
}

// Like sampleMotion, install the observer before actual pointer input. The graph
// also needs an unobstructed hit target and exact first-line content.
async function timeHit(trigger: Locator, selector: string, text?: string) {
  const probe = await trigger.evaluateHandle(
    (button, { selector, text }) => {
      const entries: PerformanceEntry[] = [];
      const observer = new PerformanceObserver((batch) => entries.push(...batch.getEntries()));
      const supported = PerformanceObserver.supportedEntryTypes;
      for (const type of ["longtask", "long-animation-frame"]) if (supported.includes(type)) observer.observe({ type });
      let input: number | undefined;
      const start = (event: Event) => {
        if (event.isTrusted) input = event.timeStamp;
      };
      button.addEventListener("pointerdown", start, { capture: true, once: true });
      const hit = () => {
        const el = document.querySelector<HTMLElement>(selector);
        if (
          !el ||
          el.matches(":disabled") ||
          el.closest("[inert],[hidden]") ||
          (text !== undefined && el.textContent !== text)
        )
          return false;
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
          return false;
        // The first appended row replaces a shorter button at the scrollport edge.
        // Measure the visible intersection before a subsequent click can scroll it.
        const clip = el.closest(".hu-graph-list")?.getBoundingClientRect();
        const top = Math.max(rect.top, clip?.top ?? 0);
        const bottom = Math.min(rect.bottom, clip?.bottom ?? innerHeight);
        if (bottom <= top) return false;
        const point = document.elementFromPoint(rect.left + rect.width / 2, (top + bottom) / 2);
        return !!point && el.contains(point);
      };
      let raf = 0;
      let prior = performance.now();
      const gaps: number[] = [];
      let peakMountedRows = 0;
      const sampleRows = () => {
        const body = document.querySelector<HTMLTableSectionElement>(
          '[data-testid="git-page"] [data-testid="commit-graph"] .hu-graph-table tbody',
        );
        if (!body) return;
        const worktree = body.rows[0]?.hasAttribute("data-commit") ? 0 : 1;
        peakMountedRows = Math.max(peakMountedRows, body.rows.length - worktree);
      };
      const cleanup = () => {
        button.removeEventListener("pointerdown", start, true);
        cancelAnimationFrame(raf);
        observer.disconnect();
      };
      const sample = new Promise<{ input: number; ready: number } | null>((resolve) => {
        function frame() {
          const now = performance.now();
          if (input !== undefined) {
            gaps.push(now - prior);
            sampleRows();
            if (hit()) {
              const timing = { input, ready: performance.now() };
              raf = requestAnimationFrame(() => {
                sampleRows();
                raf = requestAnimationFrame(() => {
                  sampleRows();
                  resolve(timing);
                });
              });
              return;
            }
          }
          prior = now;
          raf = requestAnimationFrame(frame);
        }
        raf = requestAnimationFrame(frame);
        if (hit()) resolve(null);
      });
      return {
        cleanup,
        async read() {
          let timeout: number | undefined;
          const deadline = new Promise<never>((_, reject) => {
            timeout = window.setTimeout(() => reject(new Error("timeout: 未观察到可信输入与可命中结果")), 20_000);
          });
          try {
            const t = await Promise.race([sample, deadline]);
            if (!t) throw new Error("目标在输入前已存在");
            entries.push(...observer.takeRecords());
            const overlapping = entries.filter(
              (entry) => entry.startTime < t.ready && entry.startTime + entry.duration > t.input,
            );
            const tasks = overlapping.filter((entry) => entry.entryType === "longtask").map(({ duration }) => duration);
            const frames = overlapping
              .filter((entry) => entry.entryType === "long-animation-frame")
              .map((entry) => (entry as PerformanceEntry & { blockingDuration: number }).blockingDuration);
            const graph = document.querySelector('[data-testid="git-page"] [data-testid="commit-graph"]')!;
            const list = graph.querySelector(".hu-graph-list")!;
            const box = list.getBoundingClientRect();
            const rows = Array.from(list.querySelectorAll("tr[data-commit]"));
            const rowHeight = rows[0]?.getBoundingClientRect().height;
            if (!rowHeight || !list.clientHeight) throw new Error("未取得图谱的行高和滚动视口");
            // One partial row, three buffered on either edge, first/last pairs
            // and neighbours for the selected and focused commits.
            const rowBudget = Math.ceil(list.clientHeight / rowHeight) + 1 + 6 + 4 + 6;
            const inViewport = rows.filter((row) => {
              const rect = row.getBoundingClientRect();
              return rect.top < box.bottom && rect.bottom > box.top;
            }).length;
            return {
              inputEpochMs: performance.timeOrigin + t.input,
              readyEpochMs: performance.timeOrigin + t.ready,
              inputToReadyMs: t.ready - t.input,
              maxFrameGapMs: Math.max(0, ...gaps),
              maxLongFrameBlockingMs: supported.includes("long-animation-frame") ? Math.max(0, ...frames) : null,
              maxLongTaskMs: supported.includes("longtask") ? Math.max(0, ...tasks) : null,
              mountedRows: rows.length,
              peakMountedRows: Math.max(peakMountedRows, rows.length),
              rowHeight,
              viewportHeight: list.clientHeight,
              rowBudget,
              intersectingRows: inViewport,
              graphElements: graph.querySelectorAll("*").length,
              scrollTop: list.scrollTop,
            };
          } finally {
            clearTimeout(timeout);
          }
        },
      };
    },
    { selector, text },
  );
  try {
    await trigger.click({ timeout: 20_000 });
    return await probe.evaluate((probe) => probe.read());
  } finally {
    await probe.evaluate((probe) => probe.cleanup()).finally(() => probe.dispose());
  }
}

export type Operation = "entry" | "nextPage" | "file";
type ProbeResult = Awaited<ReturnType<typeof timeHit>>;
export type Sample = {
  phase: "cold" | "warmup" | "warm";
  iteration: number;
  operation: Operation;
  outcome: "failed" | "timeout" | "ok";
  reads: string[];
  timing?: ProbeResult;
  requestEpochMs?: number;
  responseBodyBytes?: number;
  elapsedMs?: number;
};

function gitCall(request: Request) {
  if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
  const { capability, input } = request.postDataJSON() as { capability: string; input: { request: GitHistoryRequest } };
  if (!capability.startsWith("git.")) return;
  const history = capability === "git.history" ? input.request : undefined;
  return { name: history ? capability + "." + history.kind : capability, history };
}

export type GitCall = {
  name: string;
  startedMs: number;
  status?: number;
  outcome: "pending" | "finished" | "failed";
  endedMs?: number;
};

// These timestamps use the test driver's clock. Keep transport observations
// separate from renderer timings and never persist request bodies or cursors.
export function watchGitCalls(page: Page, calls: GitCall[]) {
  const active = new Map<Request, GitCall>();
  const capture = (request: Request) => {
    const call = gitCall(request);
    if (!call) return;
    const item: GitCall = { name: call.name, startedMs: performance.now(), outcome: "pending" };
    active.set(request, item);
    calls.push(item);
  };
  const response = (res: Response) => {
    const item = active.get(res.request());
    if (item) item.status = res.status();
  };
  const finish = (request: Request) => {
    const item = active.get(request);
    if (!item) return;
    item.endedMs = performance.now();
    item.outcome = request.failure() ? "failed" : "finished";
    active.delete(request);
  };
  page.on("request", capture);
  page.on("response", response);
  page.on("requestfinished", finish);
  page.on("requestfailed", finish);
  return () => {
    page.off("request", capture);
    page.off("response", response);
    page.off("requestfinished", finish);
    page.off("requestfailed", finish);
  };
}

async function historyResponse(request: Request) {
  const response = await request.response();
  if (!response?.ok()) throw new Error("图谱请求未成功返回");
  const body = await response.body();
  const result = JSON.parse(body.toString("utf8")) as CapabilityResult<GitHistoryResponse>;
  if (!result.ok) throw new Error("图谱读取失败");
  return { data: result.data, bytes: body.length };
}

// The two scopes have the same HEAD. A matching list and diff alone cannot
// distinguish a real scope change from a stale result or an ignored select.
export async function verifyScopeReset(
  page: Page,
  ref: string,
  head: string,
  path: string,
  restore: () => Promise<void>,
) {
  const reads: { request: Request; input: GitHistoryRequest }[] = [];
  const capture = (request: Request) => {
    const input = gitCall(request)?.history;
    if (input?.kind === "history" || input?.kind === "file") reads.push({ request, input });
  };
  page.on("request", capture);
  try {
    await restore();
  } finally {
    page.off("request", capture);
  }
  expect(reads).toHaveLength(2);
  const [history, file] = reads;
  expect(history!.input).toEqual({ kind: "history", ref, limit: 100 });
  expect(file!.input).toMatchObject({ kind: "file", id: head, path });
  expect((await historyResponse(history!.request)).data).toMatchObject({ kind: "history", head });
  expect((await historyResponse(file!.request)).data).toMatchObject({
    kind: "file",
    id: head,
    path,
    after: { kind: "text", text: "对照文件\n" },
  });
}

export async function observeGraphAction(
  sample: Sample,
  trigger: Locator,
  selector: string,
  verify: (input: GitHistoryRequest, data: GitHistoryResponse) => Promise<void>,
  text?: string,
) {
  const page = trigger.page();
  const matches: { request: Request; input: GitHistoryRequest }[] = [];
  const capture = (request: Request) => {
    const call = gitCall(request);
    if (!call) return;
    sample.reads.push(call.name);
    if (call.history?.kind === (sample.operation === "file" ? "file" : "history"))
      matches.push({ request, input: call.history });
  };
  page.on("request", capture);
  try {
    const timing = await timeHit(trigger, selector, text);
    page.off("request", capture);
    sample.timing = timing;
    expect(matches.length).toBe(1);
    const { request, input } = matches[0]!;
    const result = await historyResponse(request);
    sample.responseBodyBytes = result.bytes;
    // Playwright reports Chromium's real request start in epoch milliseconds.
    const start = request.timing().startTime;
    sample.requestEpochMs = start;
    if (sample.operation === "nextPage") {
      expect(start).toBeGreaterThanOrEqual(timing.inputEpochMs - 1);
      expect(start).toBeLessThanOrEqual(timing.readyEpochMs);
    }
    sample.elapsedMs = sample.operation === "nextPage" ? timing.readyEpochMs - start : timing.inputToReadyMs;
    await verify(input, result.data);
    sample.outcome = "ok";
  } catch (error) {
    if (error instanceof Error && /timeout/iu.test(error.message)) sample.outcome = "timeout";
    throw error;
  } finally {
    page.off("request", capture);
  }
}
