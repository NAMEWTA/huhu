import { expect, type Page, type Request, type Response } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { CapabilityResult } from "../../../packages/contracts/src/index.js";
import { directory, listInput } from "./display-rule-scale-fixture.js";
import { call } from "./session-slow-bridge.js";

// The tree lives in an open shadow root. Observe actual rendered rows after
// returning from Settings, before any validation scroll or synthetic readback.
export async function watchTreePaint(page: Page, expected: string[]) {
  return page.getByTestId("notes-display-rules-save").evaluateHandle(
    (button, { folder, total, first, second }) => {
      const entries: PerformanceEntry[] = [];
      const observer = new PerformanceObserver((list) => entries.push(...list.getEntries()));
      const supported = PerformanceObserver.supportedEntryTypes;
      for (const type of ["longtask", "long-animation-frame"]) if (supported.includes(type)) observer.observe({ type });
      let down: number | undefined;
      let click: number | undefined;
      let previous = 0;
      let raf = 0;
      let peakRows = 0;
      let excessRows = 0;
      const gaps: number[] = [];
      const pressed = (event: Event) => {
        if (event.isTrusted) down = event.timeStamp;
      };
      let viewport: HTMLElement | null = null;
      function snapshot() {
        if (!viewport?.isConnected) {
          const tree = document.querySelector('[data-testid="notes-resource-tree"]');
          if (!tree) return;
          for (const element of tree.querySelectorAll("*")) {
            viewport = element.shadowRoot?.querySelector<HTMLElement>("[data-file-tree-virtualized-scroll]") ?? null;
            if (viewport) break;
          }
        }
        if (!viewport || !viewport.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
        const rows = viewport.querySelectorAll<HTMLElement>(
          '[role="treeitem"][data-item-path]:not([data-item-parked="true"])',
        );
        peakRows = Math.max(peakRows, rows.length);
        const rowHeight = rows[0]?.getBoundingClientRect().height;
        if (rowHeight && viewport.clientHeight) {
          const bound = Math.ceil(viewport.clientHeight / rowHeight) + 1 + 2 * 10;
          excessRows = Math.max(excessRows, rows.length - bound);
        }
        let branch: HTMLElement | undefined;
        let one: HTMLElement | undefined;
        let two: HTMLElement | undefined;
        for (const row of rows) {
          if (row.dataset.itemPath === folder) branch = row;
          if (row.dataset.itemPath === first) one = row;
          if (row.dataset.itemPath === second) two = row;
        }
        if (
          branch?.getAttribute("aria-expanded") !== "true" ||
          branch.getAttribute("aria-description") !== total + " 个文件（含子目录）" ||
          one?.getAttribute("aria-posinset") !== "1" ||
          two?.getAttribute("aria-posinset") !== "2" ||
          one.getAttribute("aria-setsize") !== String(total) ||
          two.getAttribute("aria-setsize") !== String(total)
        )
          return;
        const rect = one.getBoundingClientRect();
        if (!rect.height || !rect.width) return;
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const root = one.getRootNode();
        if (!(root instanceof ShadowRoot) || document.elementFromPoint(x, y) !== root.host) return;
        const hit = root.elementFromPoint(x, y);
        if (!hit || !one.contains(hit)) return;
        return {
          ready: performance.now(),
          rows: rows.length,
          peakRows,
          height: rect.height,
          viewport: viewport.clientHeight,
        };
      }
      const clicked = (event: Event) => {
        if (!event.isTrusted || down === undefined) return;
        click = event.timeStamp;
        previous = click;
        raf = requestAnimationFrame(frame);
      };
      const result = Promise.withResolvers<NonNullable<ReturnType<typeof snapshot>>>();
      let firstHit: ReturnType<typeof snapshot>;
      let consecutive = 0;
      function frame() {
        const now = performance.now();
        gaps.push(now - previous);
        previous = now;
        const observed = snapshot();
        // A transient correct projection followed by a rollback is not ready.
        // Keep the first hit time only when both subsequent frames confirm it.
        if (!observed) {
          firstHit = undefined;
          consecutive = 0;
        } else {
          firstHit ??= observed;
          if (++consecutive === 3) {
            result.resolve({ ...firstHit, peakRows });
            return;
          }
        }
        raf = requestAnimationFrame(frame);
      }
      button.addEventListener("pointerdown", pressed, true);
      button.addEventListener("click", clicked, true);
      return {
        stop() {
          observer.disconnect();
          cancelAnimationFrame(raf);
          button.removeEventListener("pointerdown", pressed, true);
          button.removeEventListener("click", clicked, true);
        },
        async read() {
          if (click === undefined || down === undefined) throw new Error("未观察到可信保存操作");
          const input = click;
          let timer: number | undefined;
          const timeout = new Promise<never>((_, reject) => {
            timer = window.setTimeout(() => reject(new Error("timeout: 展开目录、序号与计数未一致")), 60_000);
          });
          try {
            const painted = await Promise.race([result.promise, timeout]);
            entries.push(...observer.takeRecords());
            const overlap = entries.filter((e) => e.startTime < painted.ready && e.startTime + e.duration > input);
            const tasks = overlap.filter((e) => e.entryType === "longtask").map((e) => e.duration);
            const frames = overlap
              .filter((e) => e.entryType === "long-animation-frame")
              .map((e) => (e as PerformanceEntry & { blockingDuration: number }).blockingDuration);
            return {
              ...painted,
              excessRows,
              downEpochMs: performance.timeOrigin + down,
              clickEpochMs: performance.timeOrigin + input,
              readyEpochMs: performance.timeOrigin + painted.ready,
              elapsedMs: painted.ready - input,
              maxFrameGapMs: Math.max(0, ...gaps),
              maxLongTaskMs: supported.includes("longtask") ? Math.max(0, ...tasks) : null,
              maxFrameBlockingMs: supported.includes("long-animation-frame") ? Math.max(0, ...frames) : null,
              gaps,
              tasks,
              frames,
            };
          } finally {
            observer.disconnect();
            clearTimeout(timer);
          }
        },
      };
    },
    { folder: directory + "/", total: expected.length, first: expected[0]!, second: expected[1]! },
  );
}

type RuleReceipt = { kind: "displayRules"; version: string; displayIgnore: string };

export type CallTiming = {
  capability: string;
  directoryPage: boolean;
  rootPage: boolean;
  firstPage: boolean;
  observedEpochMs: number;
  headersEpochMs?: number;
  finishedEpochMs?: number;
  startEpochMs: number;
  responseStartMs: number;
  responseEndMs: number;
  outcome: string;
  status?: number;
  bodyBytes?: number;
};

// Compare the submitted version and text without repeating the write. A matching
// value is evidence of state only, not proof that this particular request succeeded.
export async function readRuleState(page: Page, vault: string, previous: RuleReceipt, text: string) {
  const observedEpochMs = Date.now();
  const classify = (value: unknown) =>
    value === text ? "submitted" : value === previous.displayIgnore ? "previous" : "other";
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), 2500);
    });
    const file = readFile(join(vault, ".huhu/notes/ui-preferences.json"), { encoding: "utf8", signal: abort.signal })
      .then((body) => classify(JSON.parse(body).displayIgnore))
      .catch((error: unknown) => ((error as NodeJS.ErrnoException).code === "ENOENT" ? "missing" : "unavailable"));
    const current = call<RuleReceipt>(page, "notes.hidden.get", {}, undefined, 2000).catch(() => null);
    const [disk, receipt] = await Promise.all([Promise.race([file, timeout]), Promise.race([current, timeout])]);
    const valid = receipt?.kind === "displayRules" && typeof receipt.version === "string";
    return {
      observedEpochMs,
      disk: disk ?? "unavailable",
      read: valid ? classify(receipt.displayIgnore) : "unavailable",
      versionChanged: valid ? receipt.version !== previous.version : null,
      finishedEpochMs: Date.now(),
    };
  } finally {
    clearTimeout(timer);
    abort.abort();
  }
}

// Collect every engine call within the user journey. Only measure the decoded
// bodies of directory and display-rule responses, outside the render interval.
export function watchCalls(page: Page, calls: CallTiming[]) {
  const seen = new Map<Request, CallTiming>();
  function start(request: Request) {
    if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
    const { capability, input: raw } = request.postDataJSON() as {
      capability: string;
      input?: { purpose?: string; dir?: string; cursor?: string };
    };
    const rootPage = capability === "vault.list" && raw?.purpose === "workbench-files" && raw.dir === "";
    const input = listInput(request);
    const entry = {
      capability,
      directoryPage: !!input,
      rootPage,
      firstPage: rootPage ? !raw?.cursor : !!input && !input.cursor,
      observedEpochMs: Date.now(),
      startEpochMs: request.timing().startTime,
      responseStartMs: -1,
      responseEndMs: -1,
      outcome: "pending",
    };
    seen.set(request, entry);
    calls.push(entry);
  }
  function headers(response: Response) {
    const request = response.request();
    const entry = seen.get(request);
    if (!entry) return;
    entry.headersEpochMs = Date.now();
    entry.status = response.status();
    const timing = request.timing();
    entry.startEpochMs = timing.startTime;
    entry.responseStartMs = timing.responseStart;
  }
  function finish(request: Request) {
    const entry = seen.get(request);
    if (!entry) return;
    entry.finishedEpochMs = Date.now();
    const timing = request.timing();
    entry.startEpochMs = timing.startTime;
    entry.responseStartMs = timing.responseStart;
    entry.responseEndMs = timing.responseEnd;
    entry.outcome = request.failure()?.errorText ?? "finished";
  }
  page.on("request", start);
  page.on("response", headers);
  page.on("requestfinished", finish);
  page.on("requestfailed", finish);
  return {
    stop() {
      page.off("request", start);
      page.off("response", headers);
      page.off("requestfinished", finish);
      page.off("requestfailed", finish);
    },
    async receipt(previous: RuleReceipt, text: string, clicked: number, ready: number) {
      const writes: RuleReceipt[] = [];
      for (const [request, timing] of seen) {
        if (!timing.capability.startsWith("notes.hidden.") && timing.capability !== "vault.list") continue;
        if (timing.outcome !== "finished") continue;
        const response = await request.response();
        if (!response) throw new Error("工作台请求缺少响应");
        timing.status = response.status();
        const body = await response.body();
        timing.bodyBytes = body.length;
        if (timing.rootPage) {
          expect(response.ok()).toBe(true);
          expect((JSON.parse(body.toString("utf8")) as CapabilityResult<unknown>).ok).toBe(true);
        }
        if (timing.capability !== "notes.hidden.set") continue;
        expect(response.ok()).toBe(true);
        expect(request.postDataJSON().input).toEqual({
          kind: "displayRules",
          displayIgnore: text,
          expectedVersion: previous.version,
        });
        const result = JSON.parse(body.toString("utf8")) as CapabilityResult<RuleReceipt>;
        if (!result.ok) throw new Error("保存规则未成功");
        expect(result.data).toMatchObject({ kind: "displayRules", displayIgnore: text, version: expect.any(String) });
        expect(result.data.version).not.toBe(previous.version);
        writes.push(result.data);
      }
      expect(calls.filter((c) => c.capability === "notes.hidden.set")).toHaveLength(1);
      expect(writes).toHaveLength(1);
      // The fixture root fits on one page, and is invalidated by projection changes.
      const roots = calls.filter((c) => c.rootPage);
      expect(roots).toHaveLength(1);
      expect(roots[0]).toMatchObject({ firstPage: true, outcome: "finished" });
      const measured = calls.filter((c) => c.directoryPage || c.capability === "notes.hidden.set");
      expect(measured).toHaveLength(6);
      expect(measured[0]?.capability).toBe("notes.hidden.set");
      for (const item of measured) {
        expect(item.outcome).toBe("finished");
        expect(item.startEpochMs).toBeGreaterThanOrEqual(clicked - 1);
        expect(item.responseEndMs).toBeGreaterThanOrEqual(0);
        expect(item.startEpochMs + item.responseEndMs).toBeLessThanOrEqual(ready + 1);
      }
      return writes[0]!;
    },
  };
}
