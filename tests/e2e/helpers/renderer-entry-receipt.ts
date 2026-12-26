import { expect, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import postcss from "postcss";
import {
  loadRendererManifest,
  rendererAssetFile,
  rendererDigest,
} from "../../../packages/contracts/src/renderer-assets.js";

import { entryBuildRoot, type RendererNetwork } from "./renderer-network-ledger.js";

type ProbeWindow = Window & { huhuE1AssetProbe?: { overflow: boolean; late: boolean } };

// Install before Web navigation. Electron can only be observed once its real
// first window exists: reject a full initial buffer instead of guessing what was lost.
export function installAssetTiming() {
  const w = window as ProbeWindow;
  if (w.huhuE1AssetProbe) return;
  const probe = { overflow: false, late: performance.getEntriesByType("resource").length >= 240 };
  w.huhuE1AssetProbe = probe;
  performance.setResourceTimingBufferSize(4096);
  performance.addEventListener("resourcetimingbufferfull", () => {
    probe.overflow = true;
  });
}

export async function entryReceipt(
  page: Page,
  host: "desktop" | "web",
  scenario: string,
  info: TestInfo,
  network: RendererNetwork,
  group: "entry" | "transition" = "entry",
) {
  const root = entryBuildRoot(host);
  const manifest = loadRendererManifest(root, host);
  const known = Object.keys(manifest.files).filter((name) => /\.(?:m?js|css|woff2?)$/i.test(name));
  const obs = await page.evaluate(async (knownNames) => {
    // A visible, data-bearing destination is asserted by each caller first. Give
    // its actual glyphs and accumulated requests time to finish; do not trigger
    // any unused font, stylesheet, plugin renderer or background preload here.
    await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    await document.fonts.ready;
    const known = new Set(knownNames);
    const eligible = (raw: string) => {
      const url = new URL(raw, location.href);
      if (
        url.protocol !== location.protocol ||
        url.host !== location.host ||
        !/\.(?:m?js|css|woff2?)$/i.test(url.pathname)
      )
        return;
      const name = url.pathname.replace(/^\//, "");
      return known.has(name) ? name : false;
    };
    let unknown = 0;
    const entries = performance.getEntriesByType("resource").flatMap((entry) => {
      const name = eligible(entry.name);
      if (name === false) unknown++;
      if (!name) return [];
      const timing = entry as PerformanceResourceTiming;
      return [
        {
          name,
          decoded: timing.decodedBodySize,
          encoded: timing.encodedBodySize,
          wire: timing.transferSize,
          end: timing.responseEnd,
        },
      ];
    });
    const sheets = [...document.styleSheets].flatMap((s) => {
      if (!s.href || s.disabled) return [];
      const name = eligible(s.href);
      if (!name) {
        unknown++;
        return [];
      }
      return [name];
    });
    const inlineBytes = [...document.querySelectorAll("style")].reduce(
      (n, el) => n + new TextEncoder().encode(el.textContent ?? "").byteLength,
      0,
    );
    const p = (window as ProbeWindow).huhuE1AssetProbe;
    return {
      complete: !!p && !p.overflow && !p.late,
      unknown,
      entries,
      sheets,
      inlineBytes,
      visibleMs: performance.now(),
    };
  }, known);
  expect(obs.complete, scenario + " resource buffer availability").toBe(true);
  expect(obs.unknown, scenario + " eligible unregistered resources").toBe(0);
  const chromium = await network.snapshot();
  // CSSOM is strictly a cross-check: a stylesheet must have an independent
  // Network response or ResourceTiming entry. Never invent a request from DOM.
  const seen = new Set([...chromium.responses.keys(), ...obs.entries.map((e) => e.name)]);
  for (const name of obs.sheets)
    expect(seen.has(name), scenario + " applied stylesheet had no observed request").toBe(true);
  // Paths here are immutable manifest keys, never URLs, page content, tokens or private filesystem paths.
  const assets = [...seen].sort().map((name) => {
    const meta = manifest.files[name]!;
    const bytes = readFileSync(rendererAssetFile(root, name, meta));
    expect(rendererDigest(bytes), scenario + " asset digest").toBe(meta.sha256);
    const rows = obs.entries.filter((r) => r.name === name);
    for (const row of rows)
      if (row.decoded > 0) expect(row.decoded, scenario + " browser decoded/source disagreement").toBe(bytes.length);
    const css = name.endsWith(".css");
    const js = /\.m?js$/i.test(name);
    let dashboard = false;
    if (css)
      postcss.parse(bytes.toString("utf8")).walkRules((rule) => {
        if (rule.selectors.includes(".hu-dashboard")) dashboard = true;
      });
    return {
      name,
      kind: css ? "css" : js ? "js" : "font",
      raw: bytes.length,
      gzip9: js ? gzipSync(bytes, { level: 9 }).byteLength : null,
      required: meta.required,
      dashboard,
      editorScope: css && bytes.includes("vendor.ok-rules") && bytes.includes(".ProseMirror"),
      // Independent observers can overlap; max is only a lower bound, never an inferred wire count.
      requestCountLowerBound: Math.max(rows.length, chromium.responses.get(name) ?? 0),
      networkResponses: chromium.responses.get(name) ?? 0,
      resourceTimingEntries: rows.length,
      transferSize: rows.length ? rows.reduce((n, r) => n + r.wire, 0) : null,
      decodedBodySize: rows.length ? rows.reduce((n, r) => n + r.decoded, 0) : null,
    };
  });
  const size = (kind: string) => assets.filter((a) => a.kind === kind).reduce((n, a) => n + a.raw, 0);
  expect(size("js")).toBeGreaterThan(0);
  expect(size("css")).toBeGreaterThan(0);
  expect(size("font"), scenario + " no observed glyph asset").toBeGreaterThan(0);
  const result = {
    host,
    scenario,
    networkDocuments: chromium.documents,
    observedPages: chromium.observedPages,
    visibleMs: obs.visibleMs,
    cssRaw: size("css"),
    jsGzip9: assets.reduce((n, a) => n + (a.gzip9 ?? 0), 0),
    fontRaw: size("font"),
    injectedStyleTextBytes: obs.inlineBytes,
    assets,
  };
  await info.attach("a14-" + group + "-" + scenario, { contentType: "application/json", body: JSON.stringify(result) });
  return result;
}
