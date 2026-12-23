import type { Page, Request, Response } from "@playwright/test";
import { readFileSync } from "node:fs";
import { folder, target } from "../../perf/scale-baseline.js";

const watched = ["notes.list", "vault.indexSnapshot", "vault.list", "vault.search"];
interface Rpc {
  capability: string;
  requestId: string | null;
  dir: string | null;
  startMs: number;
  headersMs: number | null;
  endMs: number | null;
  requestBytes: number | null;
  responseBytes: number | null;
  status: number | string | null;
}

function linux(file: string) {
  try {
    return readFileSync("/proc/" + file, "utf8").trim();
  } catch {
    return null;
  }
}

function pressure() {
  return {
    cpuTicks: linux("stat")?.split("\n")[0] ?? null,
    cpu: linux("pressure/cpu"),
    memory: linux("pressure/memory"),
    io: linux("pressure/io"),
    disks:
      linux("diskstats")
        ?.split("\n")
        .flatMap((line) => {
          const fields = line.trim().split(/\s+/);
          return fields[2]?.startsWith("loop")
            ? []
            : [{ device: fields[2], inFlight: Number(fields[11]), weightedIoMs: Number(fields[13]) }];
        }) ?? null,
  };
}

// Only in diagnostic replays. No routing, injected responses, or comparisons
// between renderer performance.now() and Node's monotonic clock.
export function observeScale(page: Page, elapsed: () => number) {
  const requests = new Map<Request, Rpc>();
  const system: { atMs: number; pressure: ReturnType<typeof pressure> }[] = [];
  const sample = () => system.push({ atMs: elapsed(), pressure: pressure() });
  const interval = process.platform === "linux" ? setInterval(sample, 250) : undefined;

  function onRequest(request: Request) {
    if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
    const body = request.postDataJSON() as { capability: string; requestId?: string; input?: { dir?: string } };
    if (!watched.includes(body.capability)) return;
    requests.set(request, {
      capability: body.capability,
      requestId: body.requestId ?? null,
      dir: body.input?.dir ?? null,
      startMs: elapsed(),
      headersMs: null,
      endMs: null,
      status: null,
      requestBytes: request.postDataBuffer()?.length ?? null,
      responseBytes: null,
    });
  }
  function headers(response: Response) {
    const rpc = requests.get(response.request());
    if (rpc) {
      rpc.headersMs = elapsed();
      rpc.status = response.status();
    }
  }
  function finish(request: Request) {
    const rpc = requests.get(request);
    if (!rpc) return;
    rpc.endMs = elapsed();
    if (request.failure()) rpc.status = request.failure()!.errorText;
  }
  page.on("request", onRequest);
  page.on("response", headers);
  page.on("requestfinished", finish);
  page.on("requestfailed", finish);

  const renderer = page.evaluateHandle(
    ({ folder, target }) => {
      // rAF timestamps are DOM observations, not compositor presentation times.
      const visible = { module: null as number | null, folder: null as number | null, target: null as number | null };
      let frame = 0;
      function tick() {
        const tree = document.querySelector('[data-testid="notes-resource-tree"] file-tree-container')?.shadowRoot;
        if (visible.module === null && document.querySelector('[data-testid="notes-module"]')?.getClientRects().length)
          visible.module = performance.now();
        if (visible.folder === null && tree?.querySelector(`[data-item-path="${folder}/"]`)?.getClientRects().length)
          visible.folder = performance.now();
        if (tree?.querySelector(`[data-item-path="${target}"]`)?.getClientRects().length)
          visible.target = performance.now();
        else frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
      const clicks: { type: string; path: string | null; atMs: number }[] = [];
      function capture(event: Event) {
        if (!event.isTrusted) return;
        const row = event
          .composedPath()
          .find((el): el is HTMLElement => el instanceof HTMLElement && !!el.dataset.itemPath);
        clicks.push({ type: event.type, path: row?.dataset.itemPath ?? null, atMs: performance.now() });
      }
      document.addEventListener("pointerdown", capture, true);
      document.addEventListener("click", capture, true);
      const entries: Record<string, { startMs: number; durationMs: number }[] | null> = {};
      const observers: PerformanceObserver[] = [];
      for (const type of ["longtask", "long-animation-frame", "interaction-contentful-paint"]) {
        entries[type] = null;
        if (typeof PerformanceObserver === "undefined" || !PerformanceObserver.supportedEntryTypes?.includes(type))
          continue;
        const values: { startMs: number; durationMs: number }[] = [];
        entries[type] = values;
        const observer = new PerformanceObserver((batch) => {
          for (const item of batch.getEntries()) values.push({ startMs: item.startTime, durationMs: item.duration });
        });
        observer.observe({ type, buffered: true });
        observers.push(observer);
      }
      return () => {
        cancelAnimationFrame(frame);
        document.removeEventListener("pointerdown", capture, true);
        document.removeEventListener("click", capture, true);
        for (const observer of observers) observer.disconnect();
        const editorResources = performance
          .getEntriesByType("resource")
          .filter((item) => item.name.includes("NoteEditorSurface"))
          .map((item) => ({ startMs: item.startTime, durationMs: item.duration }));
        return { visible, clicks, entries, editorResources };
      };
    },
    { folder, target },
  );
  return {
    ready: renderer,
    async stop() {
      clearInterval(interval);
      page.off("request", onRequest);
      page.off("response", headers);
      page.off("requestfinished", finish);
      page.off("requestfailed", finish);
      const handle = await renderer.catch(() => null);
      const browser = await handle?.evaluate((read) => read()).catch(() => null);
      await handle?.dispose().catch(() => {});
      await Promise.allSettled(
        [...requests].map(async ([request, rpc]) => {
          if (typeof rpc.status === "number" && rpc.endMs !== null)
            rpc.responseBytes = (await request.sizes()).responseBodySize;
        }),
      );
      const calls = [...requests.values()];
      const counts = Object.fromEntries(watched.map((cap) => [cap, calls.filter((r) => r.capability === cap).length]));
      const firstList = (dir: string) =>
        calls.find((call) => call.capability === "vault.list" && call.dir === dir) ?? null;
      return {
        root: firstList(""),
        child: firstList(folder),
        calls,
        counts,
        system,
        rendererNavigationClock: browser ?? null,
      };
    },
  };
}
