// A14 structural evidence for exact-source, non-release renderer builds only.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { execFileSync, spawnSync } from "node:child_process";
import {
  RENDERER_MANIFEST,
  loadRendererManifest,
  rendererAssetFile,
  rendererDigest,
  verifyRendererEntry,
} from "../../packages/contracts/src/renderer-assets.ts";
import { listRendererFiles } from "../../scripts/renderer-projection.mjs";

const product = "7821b8dbfef3d5f735413611d2f3c7940fcdb7ae";
const git = (...args) => execFileSync("git", args, { encoding: "utf8", timeout: 15_000 }).trim();
const candidate = process.env.GITHUB_SHA;
const qaRoot = fs.realpathSync.native(process.env.GITHUB_WORKSPACE);
const runRoot = path.join(
  fs.realpathSync.native(process.env.RUNNER_TEMP),
  "huhu-a14-quality-r7-" + process.env.GITHUB_RUN_ID + "-" + process.env.GITHUB_RUN_ATTEMPT,
);
assert.match(candidate ?? "", /^[a-f0-9]{40}$/);
assert.equal(process.env.GITHUB_REF, "refs/heads/qa/workbench-delivery-a14-quality-r7-20261225");
assert.equal(git("-C", qaRoot, "rev-parse", "HEAD"), candidate);
assert.equal(git("-C", qaRoot, "show", "-s", "--format=%P", "HEAD"), product);
assert.equal(fs.realpathSync.native(process.cwd()), path.join(runRoot, "product"));
assert.equal(git("rev-parse", "HEAD"), product);
assert.equal(git("show", "-s", "--format=%T", "HEAD"), "06f269207252732f7005a6f081f7e584a70371ec");
assert.equal(process.env.HUHU_QA_PUBLIC_DIR, path.join(runRoot, "public"));
const output = process.env.HUHU_QA_PUBLIC_DIR;
assert(output && path.isAbsolute(output), "missing absolute owned evidence directory");
assert.equal(fs.realpathSync.native(output), output);
assert(fs.lstatSync(output).isDirectory());

const json = (filename) => JSON.parse(fs.readFileSync(filename, "utf8"));
if (process.argv[2] === "--lint-set") {
  const cmds = [
    ["oxlint", ["oxlint", "-c", "oxlint.json", "."]],
    ["check-lint-rules", ["node", "scripts/check-lint-rules.mjs"]],
    ["stylelint", ["stylelint", "packages/*/src/**/*.css", "plugins/*/src/**/*.css", "apps/*/src/**/*.css"]],
    ...[
      "check-ui-colors",
      "check-css-layers",
      "check-css-classes",
      "check-css-ownership",
      "check-css-duplicates",
      "check-ui-authors",
      "check-homecli-terminal-boundary",
    ].map((id) => [id, ["node", "scripts/" + id + ".mjs"]]),
  ];
  const original = cmds
    .map(([, argv]) => argv.map((s) => (s.includes("*") ? JSON.stringify(s) : s)).join(" "))
    .join(" && ");
  assert.equal(
    json("package.json").scripts.lint,
    original,
    "unrecognized lint gates must never be replaced by an incomplete set",
  );
  const statuses = [];
  for (const [id, argv] of cmds) {
    console.log("HUHU-CHECK start " + id);
    const child = spawnSync("pnpm", ["exec", ...argv], {
      cwd: process.cwd(),
      env: { ...process.env, NO_COLOR: "1" },
      stdio: "inherit",
      timeout: 18 * 60 * 1000,
    });
    assert(
      !child.error && !child.signal && Number.isInteger(child.status),
      "diagnostic subprocess did not finish normally",
    );
    const ok = child.status === 0;
    statuses.push({ id, exit: child.status });
    console.log("HUHU-CHECK " + (ok ? "passed " : "failed ") + id);
  }
  fs.writeFileSync(
    path.join(output, "lint-set-status.json"),
    JSON.stringify({ source: product, candidate, checks: statuses }, null, 2) + "\n",
    { flag: "wx" },
  );
  process.exit(statuses.every((s) => s.exit === 0) ? 0 : 1);
}

if (process.argv[2] === "--budgets") {
  const structure = json(path.join(output, "renderer-structure.json"));
  assert.equal(structure.product, product);
  assert.equal(structure.candidate, candidate);
  const map = structure.projections.map((p) => ({
    kind: p.kind,
    css: p.requiredCssRawBytes,
    js: p.requiredJsGzipLevel9Bytes,
    within: p.requiredCssRawBytes <= 120000 && p.requiredJsGzipLevel9Bytes <= 600000,
  }));
  assert.deepEqual(
    map.map((p) => p.kind),
    ["desktop", "dual-web", "standalone-web"],
  );
  const receipt = path.join(output, "home-entry-observed-budgets.json");
  const live = fs.existsSync(receipt) ? json(receipt) : null;
  if (live) {
    assert.equal(live.source, product);
    assert.equal(live.candidate, candidate);
  }
  const expectedEntries = [
    "no-vault",
    "restored-home",
    "login",
    "direct-notes",
    "notes-to-home",
    "vault-to-home",
    "login-to-home",
  ];
  const explicitReveals = [
    ["no-vault", "vault-to-home"],
    ["login", "login-to-home"],
  ];
  // Reference is an observed older failed artifact, never a source of current measurements.
  const frozen = {
    run: "51716219977",
    number: 478,
    candidate: "2e75db3a564880f91cbaab7bd0357a8efe07463a",
    product: "49546ae8b10ca59adc036430969816720fa42e2f",
    archiveSha256: "71c45c744366c58d79fd73527dc7c890ed8f49c370233dc9a680567876fd9b88",
    met: false,
    projections: {
      desktop: {
        css: 166523,
        js: 362860,
      },
      "dual-web": {
        css: 167968,
        js: 361990,
      },
      "standalone-web": {
        css: 167953,
        js: 353036,
      },
    },
    entries: {
      "no-vault": {
        css: 181439,
        js: 362860,
        inline: 14916,
      },
      "restored-home": {
        css: 250923,
        js: 415946,
        inline: 14916,
      },
      login: {
        css: 182884,
        js: 361990,
        inline: 14916,
      },
      "direct-notes": {
        css: 604404,
        js: 2188901,
        inline: 16245,
      },
      "notes-to-home": {
        css: 638465,
        js: 2235132,
        inline: 16245,
      },
    },
    notesHomeIncrement: {
      cssRaw: 34061,
      jsGzip9: 46231,
      positiveInlineDelta: 0,
    },
  };
  const delta = (css, js, orig) => (orig ? { css: css - orig.css, js: js - orig.js } : null);
  const comparison = {
    baseline: frozen,
    graph: map.map((x) => ({
      kind: x.kind,
      css: x.css,
      js: x.js,
      delta: delta(x.css, x.js, frozen.projections[x.kind]),
    })),
    entries: live
      ? live.cases.map((x) => ({
          scenario: x.scenario,
          css: x.cssIncludingInjected,
          js: x.jsGzip9,
          inline: x.injectedStyleTextBytes,
          delta: delta(x.cssIncludingInjected, x.jsGzip9, frozen.entries[x.scenario]),
        }))
      : null,
    notesHome: live?.homeReveal
      ? {
          cssRaw: live.homeReveal.cssRaw - frozen.notesHomeIncrement.cssRaw,
          jsGzip9: live.homeReveal.jsGzip9 - frozen.notesHomeIncrement.jsGzip9,
          positiveInlineDelta: live.homeReveal.positiveInlineDelta - frozen.notesHomeIncrement.positiveInlineDelta,
        }
      : null,
  };
  const complete =
    !!live &&
    live.schema === 3 &&
    live.missing.length === 0 &&
    live.cases.length === 7 &&
    expectedEntries.every(
      (name) =>
        live.cases.filter((x) => x.scenario === name && x.observedPages === 1 && x.networkDocuments === 1).length === 1,
    ) &&
    live.homeReveal?.from === "direct-notes" &&
    live.homeReveal?.to === "notes-to-home" &&
    Array.isArray(live.gateReveals) &&
    live.gateReveals.length === 2 &&
    explicitReveals.every(
      ([from, to]) => live.gateReveals.filter((r) => r?.from === from && r?.to === to).length === 1,
    );
  const met = complete && live.met && map.every((x) => x.within);
  fs.writeFileSync(
    path.join(output, "entry-and-graph-budget-verdict.json"),
    JSON.stringify(
      {
        source: product,
        candidate,
        projections: map,
        actualComplete: complete,
        actualMet: live?.met ?? false,
        missing: live?.missing ?? expectedEntries,
        gateToHomeReveals: live?.gateReveals ?? null,
        comparisonTo478: comparison,
        actualExceeded: live?.primaryExceeded ?? null,
        cumulativeHomeReturn: live?.homeReveal ?? null,
        met,
        scope: "byte gates only; not A14 or A24 acceptance",
      },
      null,
      2,
    ) + "\n",
    { flag: "wx" },
  );
  process.exit(met ? 0 : 1);
}
const buildInfo = json("apps/desktop/out/build-info.json");
assert.equal(buildInfo.commit, product);
assert.equal(buildInfo.version, json("package.json").version);
assert(Number.isFinite(Date.parse(buildInfo.builtAt)));

function loadGraph(root, entries) {
  const bytes = fs.readFileSync(path.join(root, "renderer-graph.json"));
  const value = JSON.parse(bytes.toString("utf8"));
  assert.deepEqual(value.entries, entries);
  assert(value.graph && typeof value.graph === "object" && Array.isArray(value.runtimeAssets));
  const nodes = Object.keys(value.graph).length;
  assert(nodes > 0, "missing emitted graph nodes");
  return { root, value, sha256: rendererDigest(bytes), nodes, entries: Object.keys(entries).length };
}
const dual = loadGraph("apps/desktop/out/renderer-graph", {
  desktop: "desktop/src/renderer/desktop.html",
  web: "web/web.html",
});
const standalone = loadGraph("apps/web/out/renderer-graph", { web: "web.html" });
const projections = [
  { kind: "desktop", host: "desktop", root: "apps/desktop/out/renderer", graph: dual },
  { kind: "dual-web", host: "web", root: "apps/web/dist", graph: dual },
  { kind: "standalone-web", host: "web", root: "apps/web/out/standalone", graph: standalone },
];

function inspect({ kind, host, root, graph }) {
  const manifest = loadRendererManifest(root, host);
  verifyRendererEntry(root, manifest);
  const files = Object.entries(manifest.files);
  assert.deepEqual(listRendererFiles(root), [RENDERER_MANIFEST, ...Object.keys(manifest.files)].sort());
  const counts = {
    kind,
    host,
    manifestSha256: rendererDigest(fs.readFileSync(path.join(root, RENDERER_MANIFEST))),
    files: files.length,
    required: 0,
    shared: 0,
    graphNodes: 0,
    requiredCssFiles: 0,
    requiredCssRawBytes: 0,
    requiredJsFiles: 0,
    requiredJsRawBytes: 0,
    requiredJsGzipLevel9Bytes: 0,
    bytes: 0,
  };
  for (const runtime of graph.value.runtimeAssets) assert(manifest.files[runtime], "runtime asset missing");
  for (const [name, meta] of files) {
    const bytes = fs.readFileSync(rendererAssetFile(root, name, meta));
    assert.equal(rendererDigest(bytes), meta.sha256, "projected file digest mismatch");
    counts.bytes += bytes.byteLength;
    if (meta.shared) counts.shared++;
    if (meta.required) {
      counts.required++;
      if (name.endsWith(".css")) {
        counts.requiredCssFiles++;
        counts.requiredCssRawBytes += bytes.byteLength;
      }
      if (name.endsWith(".js")) {
        counts.requiredJsFiles++;
        counts.requiredJsRawBytes += bytes.byteLength;
        counts.requiredJsGzipLevel9Bytes += gzipSync(bytes, { level: 9 }).byteLength;
      }
    }
    // The product projector already enforces source provenance (including CSS
    // url dependencies and native adapter isolation) while deriving these
    // manifests. Independently check emitted chunk edges and inherited flags.
    const node = graph.value.graph[name];
    if (!node) continue;
    counts.graphNodes++;
    assert(
      Array.isArray(node.modules) &&
        Array.isArray(node.imports) &&
        Array.isArray(node.assets) &&
        Array.isArray(node.dynamicImports),
      "malformed emitted chunk graph",
    );
    for (const next of [...node.imports, ...node.assets]) {
      assert(manifest.files[next], "missing static graph dependency");
      if (meta.required) assert(manifest.files[next].required, "required graph edge became optional");
    }
    for (const next of node.dynamicImports) assert(manifest.files[next], "missing dynamic graph dependency");
  }
  assert(counts.graphNodes > 0 && counts.requiredCssFiles > 0 && counts.requiredJsFiles > 0);
  return { manifest, counts };
}
const inspected = projections.map(inspect);
const desktop = inspected[0].manifest;
const web = inspected[1].manifest;
for (const [left, right] of [
  [desktop, web],
  [web, desktop],
]) {
  for (const [name, meta] of Object.entries(left.files)) {
    const other = right.files[name];
    assert.equal(meta.shared, Boolean(other), "dual projection shared relation mismatch");
    if (other) {
      assert.equal(other.shared, true);
      assert.equal(meta.sha256, other.sha256, "dual projection shared digest mismatch");
      assert.equal(meta.size, other.size);
    }
  }
}
assert.equal(inspected[2].counts.shared, 0);
assert(inspected[0].counts.shared > 0, "dual projection unexpectedly has no shared assets");

// Packed desktop is sparse, not a fourth runnable renderer projection.
const sparseRoot = "apps/desktop/dist/renderer";
assert.equal(
  rendererDigest(fs.readFileSync(path.join(sparseRoot, RENDERER_MANIFEST))),
  inspected[0].counts.manifestSha256,
);
assert.deepEqual(
  listRendererFiles(sparseRoot),
  [
    RENDERER_MANIFEST,
    ...Object.entries(desktop.files)
      .filter(([, meta]) => !meta.shared)
      .map(([name]) => name),
  ].sort(),
);
for (const [name, meta] of Object.entries(desktop.files)) {
  if (!meta.shared)
    assert.equal(rendererDigest(fs.readFileSync(rendererAssetFile(sparseRoot, name, meta))), meta.sha256);
}
const evidence = {
  purpose: "A14 same-source renderer structure, not E1 transfer/timing or final acceptance",
  product,
  candidate,
  buildInfo,
  os: process.platform,
  arch: process.arch,
  node: process.version,
  graphs: {
    dual: { sha256: dual.sha256, nodes: dual.nodes, entries: dual.entries },
    standalone: { sha256: standalone.sha256, nodes: standalone.nodes, entries: standalone.entries },
  },
  projections: inspected.map(({ counts }) => counts),
  sparseDesktopVerified: true,
};
if (process.argv[2] === "--source-inventory") {
  // Inventory only: emitted source IDs (filtered against the immutable Git tree)
  // and exact bytes of served CSS. A containing JS chunk is not a claim that a
  // module owns a particular CSS rule. No source text, selectors, URLs or logs.
  const trackedEditor = new Set(
    execFileSync("git", ["ls-tree", "-rz", "--name-only", "HEAD", "--", "packages/editor/src"], {
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
    })
      .split("\0")
      .filter(Boolean),
  );
  function emittedEditorModules(bundle) {
    const modules = new Set();
    for (const chunk of Object.values(bundle.value.graph))
      for (const id of chunk.modules ?? []) if (trackedEditor.has(id)) modules.add(id);
    return [...modules].sort();
  }
  const layerFamilies = new Set(["theme", "tokens", "base", "vendor", "components", "shell", "modules", "properties"]);
  const postcss = createRequire(path.resolve("package.json"))("postcss");
  const fingerprints = new Map();
  function cssStructure(root, name, meta) {
    let result = fingerprints.get(meta.sha256);
    if (!result) {
      const bytes = fs.readFileSync(rendererAssetFile(root, name, meta));
      const layers = {};
      const add = (label, n) => {
        layers[label] = (layers[label] ?? 0) + n;
      };
      // Keep container-free CSS bytes apart: report top-level syntactic-node
      // spans by first @layer, with all separators/BOM accounted explicitly.
      const css = postcss.parse(bytes.toString("utf8"));
      let nodes = 0;
      for (const n of css.nodes) {
        const size = Buffer.byteLength(n.toString());
        nodes += size;
        if (n.type === "atrule" && n.name === "layer" && n.nodes) {
          const key = n.params.trim().split(".")[0];
          add(layerFamilies.has(key) ? key : "other-layer", size);
        } else add(n.type === "atrule" && n.name === "layer" ? "layer-order-or-import" : "unlayered-or-other", size);
      }
      const palettes = new Set(),
        modes = new Set();
      let groupedPaletteRules = 0,
        fallback = false,
        darkFallback = false;
      css.walkAtRules("layer", (layer) => {
        if (layer.params !== "theme" || !layer.nodes) return;
        layer.walkRules((rule) => {
          const present = new Set();
          for (const sel of rule.selectors) {
            for (const v of sel.matchAll(/\[data-theme=["']?(claude|apple|notion|vercel)["']?\]/g)) {
              palettes.add(v[1]);
              present.add(v[1]);
            }
            for (const v of sel.matchAll(/\[data-mode=["']?(light|dark)["']?\]/g)) modes.add(v[1]);
            if (sel.includes(":root:not([data-theme])")) {
              let ancestor = rule.parent;
              fallback = true;
              while (ancestor) {
                if (
                  ancestor.type === "atrule" &&
                  ancestor.name === "media" &&
                  /prefers-color-scheme\s*:\s*dark/.test(ancestor.params)
                )
                  darkFallback = true;
                ancestor = ancestor.parent;
              }
            }
          }
          if (present.size > 1) groupedPaletteRules++;
        });
      });
      result = {
        layers,
        separators: bytes.length - nodes,
        themeStructure: {
          palettes: [...palettes].sort(),
          modes: [...modes].sort(),
          groupedPaletteRules,
          fallback,
          darkFallback,
        },
      };
      assert(result.separators >= 0);
      fingerprints.set(meta.sha256, result);
    }
    return result;
  }
  const trackedSources = new Set(
    execFileSync("git", ["ls-tree", "-rz", "--name-only", "HEAD"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
      .split("\0")
      .filter(Boolean),
  );
  const inventory = {
    purpose: "shipping source-file reachability and emitted bytes, not CSS usage or per-feature byte attribution",
    product,
    candidate,
    editorModules: { dual: emittedEditorModules(dual), standalone: emittedEditorModules(standalone) },
    projections: projections.map(({ kind, root, graph }, index) => {
      const manifest = inspected[index].manifest;
      return {
        kind,
        js: Object.entries(manifest.files)
          .filter(([name]) => /\.m?js$/.test(name))
          .map(([name, m]) => {
            const buf = fs.readFileSync(rendererAssetFile(root, name, m));
            const node = graph.value.graph[name];
            const sources = node?.modules ?? [];
            const tracked = sources.filter((id) => trackedSources.has(id)).sort();
            return {
              name,
              sha256: m.sha256,
              required: m.required,
              raw: m.size,
              gzip9: gzipSync(buf, { level: 9 }).byteLength,
              graphNode: !!node,
              trackedSources: tracked,
              otherSourceCount: sources.length - tracked.length,
              staticImports: node?.imports ?? null,
              dynamicImports: node?.dynamicImports ?? null,
              assets: node?.assets ?? null,
            };
          }),
        css: Object.entries(manifest.files)
          .filter(([name]) => name.endsWith(".css"))
          .map(([name, m]) => ({
            name,
            raw: m.size,
            sha256: m.sha256,
            required: m.required,
            ...cssStructure(root, name, m),
            directAssetReferrers: Object.entries(graph.value.graph)
              .filter(([, node]) => node.assets?.includes(name))
              .map(([key]) => key)
              .sort(),
          })),
      };
    }),
  };
  inventory.requiredTheme = inventory.projections.map(({ kind, css }) => {
    const entries = css.filter((c) => c.required && c.layers.theme);
    const bytes = entries.reduce((n, c) => n + c.layers.theme, 0),
      palettes = [...new Set(entries.flatMap((c) => c.themeStructure.palettes))].sort(),
      modes = [...new Set(entries.flatMap((c) => c.themeStructure.modes))].sort();
    return {
      kind,
      bytes,
      referenceRun470Bytes: 25944,
      changeFrom470: bytes - 25944,
      palettes,
      modes,
      groupedPaletteRules: entries.reduce((n, c) => n + c.themeStructure.groupedPaletteRules, 0),
      fallback: entries.some((c) => c.themeStructure.fallback),
      darkFallback: entries.some((c) => c.themeStructure.darkFallback),
    };
  });
  inventory.editorCoverage = Object.fromEntries(
    Object.entries(inventory.editorModules).map(([key, ids]) => [
      key,
      {
        explorer: ids.includes("packages/editor/src/host/explorer.tsx"),
        vendor: ids.some((id) => id.startsWith("packages/editor/src/vendor/open-knowledge/")),
      },
    ]),
  );
  fs.writeFileSync(
    path.join(output, "emitted-css-and-editor-source-inventory.json"),
    JSON.stringify(inventory, null, 2) + "\n",
    { flag: "wx" },
  );

  for (const t of inventory.requiredTheme) {
    assert.deepEqual(t.palettes, ["apple", "claude", "notion", "vercel"], "shipped palette coverage");
    assert.deepEqual(t.modes, ["dark", "light"], "shipped explicit mode coverage");
    assert(t.fallback && t.darkFallback, "shipped no-JS theme fallback coverage");
    assert(
      t.groupedPaletteRules > 0 && t.bytes > 0 && t.changeFrom470 < 0,
      "shipped grouped theme and byte reduction unavailable",
    );
  }
  process.exit(0);
}
fs.writeFileSync(path.join(output, "renderer-structure.json"), JSON.stringify(evidence, null, 2) + "\n", {
  flag: "wx",
});
console.log("A14 structural source and digest checks passed", evidence.projections.length);
