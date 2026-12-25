import { expect, test } from "vitest";
import type { BrowserContext, Page, Request } from "@playwright/test";
import type { RendererManifest } from "../../../packages/contracts/src/renderer-assets.js";
import { observeRendererNetwork } from "../../../tests/e2e/helpers/renderer-network-ledger.js";

const app = "huhu-app://workbench";
const css = "assets/shell-a1.css",
  js = "appearance-init.js",
  font = "assets/visible-glyph-a1.woff2";
const m = {
  format: 1,
  host: "desktop",
  entry: "desktop.html",
  files: Object.fromEntries(
    [css, js, font].map((n) => [n, { size: 1, sha256: "0".repeat(64), shared: false, required: true }]),
  ),
} satisfies RendererManifest;
function request(path: string, doc = false, status = 200, bodyError = false) {
  return {
    url: () => app + "/" + path,
    method: () => "GET",
    isNavigationRequest: () => doc,
    resourceType: () => (doc ? "document" : "other"),
    response: async () => ({ status: () => status, finished: async () => (bodyError ? new Error("fixture") : null) }),
  } as unknown as Request;
}
function harness() {
  let event: ((r: Request) => void) | undefined;
  const context = {
    on: (type: string, f: (r: Request) => void) => {
      if (type === "request") event = f;
    },
  } as unknown as BrowserContext;
  const ledger = observeRendererNetwork(context, "desktop", app, m);
  const seed = (rows: Request[], during?: () => void) =>
    ledger.seed({
      requests: async () => {
        during?.();
        return rows;
      },
    } as unknown as Page);
  return { ledger, seed, emit: (r: Request) => event!(r) };
}
test("custom protocol responses survive absent ResourceTiming without guessing them from CSSOM", async () => {
  const h = harness(),
    doc = request("desktop.html", true),
    sheet = request(css);
  await h.seed([doc, sheet], () => h.emit(sheet));
  h.emit(request(js));
  h.emit(request(font + "?private=not-exported"));
  const actual = await h.ledger.snapshot();
  expect(actual.documents).toBe(1);
  expect([...actual.responses]).toEqual([
    [css, 1],
    [js, 1],
    [font, 1],
  ]);
});
test("network receipt refuses truncated history, absent document, unknown URL or failed body", async () => {
  const doc = request("desktop.html", true);
  const cap = harness();
  await cap.seed(Array.from({ length: 100 }, () => doc));
  await expect(cap.ledger.snapshot()).rejects.toThrow("history");
  const absent = harness();
  await absent.seed([request(css)]);
  await expect(absent.ledger.snapshot()).rejects.toThrow("document");
  for (const bad of [request("assets/unknown.js"), request(css, false, 404), request(font, false, 200, true)]) {
    const h = harness();
    await h.seed([doc, bad]);
    await expect(h.ledger.snapshot()).rejects.toThrow("response");
  }
});
