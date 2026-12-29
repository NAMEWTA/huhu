import { expect, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import postcss from "postcss";
import {
  loadRendererManifest,
  rendererAssetFile,
  rendererDigest,
} from "../../../packages/contracts/src/renderer-assets.js";

import type { RendererGraphNode } from "../../../scripts/renderer-projection.mjs";
import { entryBuildRoot, type RendererNetwork } from "./renderer-network-ledger.js";

// A JS chunk is exclusive only if *every* bundled module belongs to the same plugin.
// A stylesheet may have several issuers. Retain its shared classification unless all agree.
function entryOwnership() {
  const path = "apps/desktop/out/renderer-graph";
  const { graph } = JSON.parse(readFileSync(path + "/renderer-graph.json", "utf8")) as {
    graph: Record<string, RendererGraphNode>;
  };
  const exclusive = new Map<string, string>();
  const issuers = new Map<string, string[]>();
  for (const [name, node] of Object.entries(graph)) {
    const plugin = node.modules[0]?.match(/^plugins\/([^/]+)\//)?.[1];
    if (plugin && node.modules.every((source) => source.startsWith("plugins/" + plugin + "/")))
      exclusive.set(name, plugin);
    for (const asset of node.assets) {
      const users = issuers.get(asset) ?? [];
      users.push(name);
      issuers.set(asset, users);
    }
  }
  for (const [asset, users] of issuers) {
    const owner = exclusive.get(users[0]!);
    if (asset.endsWith(".css") && owner && users.every((name) => exclusive.get(name) === owner))
      exclusive.set(asset, owner);
  }
  function chunkFor(source: string | RegExp) {
    const names = Object.keys(graph).filter((name) =>
      graph[name]!.modules.some((id) => (typeof source === "string" ? id === source : source.test(id))),
    );
    expect(names, String(source)).toHaveLength(1);
    return names[0]!;
  }
  const preferences = ["plugins/ssh/src/ui/startup-preferences.ts", "plugins/ssh/src/ui/device-preferences.ts"].map(
    chunkFor,
  );
  const ssh = chunkFor("plugins/ssh/src/ui/SshStartup.tsx");
  expect(loadRendererManifest(entryBuildRoot("desktop"), "desktop").files[ssh]?.required).toBe(false);
  expect(loadRendererManifest(entryBuildRoot("web"), "web").files[ssh]).toBeUndefined();
  return {
    ssh,
    preferences,
    chunkFor,
    owner(name: string, digest: string) {
      // The independent Web build must not supply a graph for the desktop build's web projection.
      expect(graph[name], name + " is missing from the measured build").toBeDefined();
      expect(rendererDigest(readFileSync(rendererAssetFile(path, name))), name + " graph digest").toBe(digest);
      return exclusive.get(name) ?? null;
    },
  };
}

// Match the served projection to the dual-entry graph, including the actual bytes.
export function webEntryAssets(sources: (string | RegExp)[]) {
  const graph = entryOwnership();
  const web = entryBuildRoot("web");
  const { files } = loadRendererManifest(web, "web");
  const names = new Set(sources.map(graph.chunkFor));
  for (const name of names) {
    const meta = files[name];
    if (!meta) throw new Error("Missing Web asset " + name);
    graph.owner(name, meta.sha256);
    expect(rendererDigest(readFileSync(rendererAssetFile(web, name, meta)))).toBe(meta.sha256);
  }
  return [...names];
}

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
    const encoder = new TextEncoder();
    const styleBytes = (root: Document | ShadowRoot) =>
      [...root.querySelectorAll("style")].reduce(
        (total, el) => total + encoder.encode(el.textContent ?? "").byteLength,
        0,
      );
    const inlineBytes = styleBytes(document);
    // Only the document's literal style text is comparable with earlier receipts.
    // A constructed stylesheet can be adopted by multiple roots. Count it once and
    // keep CSSOM serialization separate from both source bytes and transfer size.
    const adopted = new Set(document.adoptedStyleSheets);
    const roots: (Document | ShadowRoot)[] = [document];
    let shadowStyleTextBytes = 0;
    for (const root of roots) {
      for (const element of root.querySelectorAll("*")) {
        const shadow = element.shadowRoot;
        if (!shadow) continue;
        roots.push(shadow);
        shadowStyleTextBytes += styleBytes(shadow);
        for (const sheet of shadow.adoptedStyleSheets) adopted.add(sheet);
      }
    }
    let adoptedCssomBytes = 0;
    for (const sheet of adopted) {
      for (const rule of sheet.cssRules) adoptedCssomBytes += encoder.encode(rule.cssText).byteLength;
    }
    const embeddedStyles = {
      openShadowRoots: roots.length - 1,
      shadowStyleTextBytes,
      distinctAdoptedSheets: adopted.size,
      adoptedCssomBytes,
    };
    const policies = [...document.querySelectorAll<HTMLMetaElement>('meta[http-equiv="Content-Security-Policy" i]')];
    const directives = policies.flatMap((meta) => meta.content.split(";").map((part) => part.trim()));
    const scripts = [...document.scripts];
    const policy = {
      policies: policies.length,
      scripts: directives.filter((rule) => rule.startsWith("script-src ")),
      connect: directives.filter((rule) => rule.startsWith("connect-src ")),
      frame: directives.filter((rule) => rule.startsWith("frame-src ")),
      inline: scripts.filter((script) => !script.src || !!script.textContent.trim()).length,
      appearanceFirst: scripts[0]?.getAttribute("src") === "/appearance-init.js",
      sameHost: scripts.every((script) => {
        const u = new URL(script.src, location.href);
        return u.protocol === location.protocol && u.host === location.host;
      }),
    };
    const p = (window as ProbeWindow).huhuE1AssetProbe;
    return {
      policy,
      complete: !!p && !p.overflow && !p.late,
      unknown,
      entries,
      sheets,
      inlineBytes,
      embeddedStyles,
      visibleMs: performance.now(),
    };
  }, known);
  expect(obs.complete, scenario + " resource buffer availability").toBe(true);
  expect(obs.unknown, scenario + " eligible unregistered resources").toBe(0);
  // Check the actual document and its startup console without exporting any messages.
  const messages = await page.consoleMessages();
  expect(messages.length, scenario + " full Chromium console buffer").toBeLessThan(200);
  const violations = messages.filter(
    (m) => /content security policy|script-src/i.test(m.text()) && /inline|script-src/i.test(m.text()),
  ).length;
  expect(violations, scenario + " script CSP violations").toBe(0);
  expect(obs.policy).toEqual({
    policies: 1,
    scripts: ["script-src 'self' 'wasm-unsafe-eval'"],
    connect: [host === "desktop" ? "connect-src 'self' http://127.0.0.1:* ws://127.0.0.1:*" : "connect-src 'self'"],
    frame: [host === "desktop" ? "frame-src huhu-preview:" : "frame-src 'self'"],
    inline: 0,
    appearanceFirst: true,
    sameHost: true,
  });
  const chromium = await network.snapshot();
  // CSSOM is strictly a cross-check: a stylesheet must have an independent
  // Network response or ResourceTiming entry. Never invent a request from DOM.
  const seen = new Set([...chromium.responses.keys(), ...obs.entries.map((e) => e.name)]);
  for (const name of obs.sheets)
    expect(seen.has(name), scenario + " applied stylesheet had no observed request").toBe(true);
  // Paths here are immutable manifest keys, never URLs, page content, tokens or private filesystem paths.
  const ownership = entryOwnership();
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
      exclusivePlugin: css || js ? ownership.owner(name, meta.sha256) : null,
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
    sshStartup: ownership.ssh,
    sshPreferences: ownership.preferences,
    networkDocuments: chromium.documents,
    observedPages: chromium.observedPages,
    scriptPolicy: {
      inline: obs.policy.inline,
      violations,
      appearanceFirst: obs.policy.appearanceFirst,
      sameHost: obs.policy.sameHost,
    },
    visibleMs: obs.visibleMs,
    cssRaw: size("css"),
    jsGzip9: assets.reduce((n, a) => n + (a.gzip9 ?? 0), 0),
    fontRaw: size("font"),
    injectedStyleTextBytes: obs.inlineBytes,
    embeddedStyles: obs.embeddedStyles,
    assets,
  };
  await info.attach("a14-" + group + "-" + scenario, { contentType: "application/json", body: JSON.stringify(result) });
  return result;
}
