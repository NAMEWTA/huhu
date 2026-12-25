// A14 structural evidence for exact-source, non-release renderer builds only.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import {
  RENDERER_MANIFEST,
  loadRendererManifest,
  rendererAssetFile,
  rendererDigest,
  verifyRendererEntry,
} from "../../packages/contracts/src/renderer-assets.ts";
import { listRendererFiles } from "../../scripts/renderer-projection.mjs";

const product = "4f86d2e146bf63c513ad229fbd73a044c1d0ee75";
const git = (...args) => execFileSync("git", args, { encoding: "utf8", timeout: 15_000 }).trim();
const candidate = git("rev-parse", "HEAD");
assert(
  candidate === product ||
    (git("show", "-s", "--format=%P", "HEAD") === product && process.env.GITHUB_SHA === candidate),
  "A14 structural evidence requires exact product or its guarded workflow-only child",
);
const output = process.env.HUHU_QA_PUBLIC_DIR;
assert(output && path.isAbsolute(output), "missing absolute owned evidence directory");
assert.equal(fs.realpathSync.native(output), output);
assert(fs.lstatSync(output).isDirectory());

const json = (filename) => JSON.parse(fs.readFileSync(filename, "utf8"));
const buildInfo = json("apps/desktop/out/build-info.json");
assert.equal(buildInfo.commit, candidate);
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
fs.writeFileSync(path.join(output, "renderer-structure.json"), JSON.stringify(evidence, null, 2) + "\n", {
  flag: "wx",
});
console.log("A14 structural source and digest checks passed", evidence.projections.length);
