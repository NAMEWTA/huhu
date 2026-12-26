import type { BrowserContext, Page, Request } from "@playwright/test";
import { loadRendererManifest, type RendererHost } from "../../../packages/contracts/src/renderer-assets.js";

export const entryBuildRoot = (host: RendererHost) =>
  host === "desktop" ? "apps/desktop/out/renderer" : "apps/web/dist";

// Chromium's network agent opens before the first Electron window; the custom
// huhu-app: protocol need not create PerformanceResourceTiming for every response.
// Observe the real navigation, without routing, reloading, disabling cache, or
// manufacturing a request. Never export URLs, query strings, headers, or bodies.
export function observeRendererNetwork(
  context: BrowserContext,
  host: RendererHost,
  site: string,
  manifest = loadRendererManifest(entryBuildRoot(host), host),
) {
  const origin = new URL(site);
  const names = new Set(Object.keys(manifest.files).filter((n) => /\.(?:m?js|css|woff2?)$/i.test(n)));
  const pages = new Set(context.pages());
  context.on("page", (page) => {
    pages.add(page);
  });
  let target: Page | undefined;
  const requests = new Set<Request>();
  const receipts: Promise<{ document: boolean; name: string | null; ok: boolean }>[] = [];
  let unknown = 0;
  let seeded = false;
  let lostPrefix = false;
  const capture = (request: Request) => {
    const u = new URL(request.url());
    if (u.protocol !== origin.protocol || u.host !== origin.host || request.method() !== "GET") return;
    const p = u.pathname.slice(1);
    const document =
      request.isNavigationRequest() &&
      request.resourceType() === "document" &&
      (host !== "desktop" || p === manifest.entry);
    if (!document && !/\.(?:m?js|css|woff2?)$/i.test(p)) return;
    if (requests.has(request)) return;
    requests.add(request);
    if (!document && !names.has(p)) {
      unknown++;
      return;
    }
    const name = document ? null : p;
    // Read status only. A response from the browser cache still proves use of
    // that manifest asset, but is not proof any specific bytes crossed a wire.
    receipts.push(
      request
        .response()
        .then(async (r) => {
          const status = r?.status() ?? 0;
          const redirect = document && status >= 300 && status < 400 && status !== 304;
          const ok = redirect || (!!r && ((status >= 200 && status < 300) || status === 304) && !(await r.finished()));
          return { document: document && !redirect, name, ok };
        })
        .catch(() => ({ document, name, ok: false })),
    );
  };
  context.on("request", capture);
  return {
    async seed(page: Page) {
      // Subscribe first so requests arriving during the historical lookup are
      // not lost. Playwright 1.65 documents its retained tail as 100 requests.
      target = page;
      pages.add(page);
      const history = await page.requests();
      lostPrefix = history.length >= 100;
      for (const r of history) capture(r);
      seeded = true;
    },
    async snapshot() {
      if (!seeded || lostPrefix) throw new Error("A14 initial request history is not provably complete");
      // Include eligible requests starting while the already-visible route's
      // responses settle. Reject continuous churn rather than truncating it.
      for (let pass = 0; pass < 5; pass++) {
        const n = receipts.length;
        const resolved = await Promise.all(receipts.slice());
        if (n !== receipts.length) continue;
        if (
          !target ||
          pages.size !== 1 ||
          !pages.has(target) ||
          context.pages().length !== 1 ||
          context.pages()[0] !== target
        )
          throw new Error("A14 ambiguous renderer page ownership");
        if (unknown || resolved.some((r) => !r.ok)) throw new Error("A14 unknown or unsuccessful renderer response");
        const documents = resolved.filter((r) => r.document).length;
        if (!documents) throw new Error("A14 initial renderer document was not observed");
        const responses = new Map<string, number>();
        for (const r of resolved) if (r.name) responses.set(r.name, (responses.get(r.name) ?? 0) + 1);
        return { documents, responses, observedPages: pages.size };
      }
      throw new Error("A14 renderer response set did not settle");
    },
  };
}

export type RendererNetwork = ReturnType<typeof observeRendererNetwork>;
