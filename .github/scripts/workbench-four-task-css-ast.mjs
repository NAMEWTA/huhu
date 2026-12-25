// One-time qualification, not a product fixture or a budget verdict.
// Run from an immutable candidate checkout with its frozen-lock install:
// node <owned-proof-path>/compare-task-css-family.mjs <actual-old-Git-file> <product-checkout>
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, lstatSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const [oldArg, productArg] = process.argv.slice(2);
assert(oldArg && productArg && process.argv.length === 4);
const root = realpathSync.native(productArg);
const expectedOld = "599e20cd5db39c13f7d05c2004dda05b74c2d1f314c512eccefb0c5ecfaf74e2";
const ownerDirectory = path.join(root, "plugins/tasks/src/ui");
const source = path.join(ownerDirectory, "tasks.css");
const require = createRequire(path.join(root, "package.json"));
assert.equal(require("postcss/package.json").version, "8.5.32");
const postcss = require("postcss");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const order = "theme, tokens, base, vendor, components, shell, modules";
const owners = [
  "task-editor-execution.css",
  "task-reminder-panel.css",
  "task-calendar.css",
  "task-badges-and-timeline.css",
  "task-workspace-nav.css",
  "task-lists-and-quick-add.css",
  "task-filter-dialog.css",
  "task-detail.css",
  "task-list-tracks.css",
];
function read(file) {
  const stat = lstatSync(file);
  assert(stat.isFile() && !stat.isSymbolicLink() && realpathSync.native(file) === file);
  return readFileSync(file, "utf8");
}
function nodeShape(node) {
  if (node.type === "comment") return null;
  if (node.type === "rule")
    return ["rule", node.selector, node.nodes.map(nodeShape).filter((value) => value !== null)];
  if (node.type === "decl") {
    // Their values, including all URL text, have to be unchanged. This
    // particular source had no url() references, and all files stay in one directory.
    assert(!/\burl\s*\(/i.test(node.value));
    return ["decl", node.prop, node.value, Boolean(node.important)];
  }
  assert.equal(node.type, "atrule");
  assert.notEqual(node.name, "import");
  return ["atrule", node.name, node.params, node.nodes?.map(nodeShape).filter((value) => value !== null) ?? null];
}
function expand(file, bytes, imported = [], result = []) {
  const nodes = postcss.parse(bytes, { from: file }).nodes;
  let preamble = false;
  for (const node of nodes) {
    if (node.type === "comment") continue;
    assert.equal(node.type, "atrule");
    if (node.name === "layer" && !node.nodes) {
      assert.equal(node.params, order);
      assert(!preamble);
      preamble = true;
      continue;
    }
    assert(preamble);
    if (node.name === "import") {
      assert.equal(file, source);
      const local = /^"\.\/([a-z0-9-]+\.css)"$/.exec(node.params)?.[1];
      assert(local && owners.includes(local) && !imported.includes(local));
      imported.push(local);
      const nested = path.join(ownerDirectory, local);
      expand(nested, read(nested), imported, result);
    } else {
      assert.equal(node.name, "layer");
      assert(node.nodes && ["modules", "vendor.ok-host"].includes(node.params));
      for (const child of node.nodes) {
        const shape = nodeShape(child);
        if (shape !== null) result.push([node.params, shape]);
      }
    }
  }
  assert(preamble);
  return { imported, result };
}
const oldPath = realpathSync.native(oldArg);
const before = read(oldPath);
assert.equal(hash(before), expectedOld);
const old = expand(oldPath, before);
assert.equal(old.imported.length, 0);
const next = expand(source, read(source));
assert.deepEqual(next.imported, owners);
assert.deepEqual(next.result, old.result, "first changed ordered CSS AST");
const counts = (rows) => {
  const recursive = (node) => {
    if (!node) return { rules: 0, declarations: 0, atRules: 0 };
    if (node[0] === "decl") return { rules: 0, declarations: 1, atRules: 0 };
    const total = { rules: +(node[0] === "rule"), declarations: 0, atRules: +(node[0] === "atrule") };
    for (const child of (node[0] === "rule" ? node[2] : node[3]) ?? []) {
      const counts = recursive(child);
      for (const key of Object.keys(total)) total[key] += counts[key];
    }
    return total;
  };
  const total = { rules: 0, declarations: 0, atRules: 0 };
  for (const [, node] of rows) {
    const counts = recursive(node);
    for (const key of Object.keys(total)) total[key] += counts[key];
  }
  return total;
};
console.log(JSON.stringify({
  schema: 1,
  source: expectedOld,
  oldPhysicalBytes: Buffer.byteLength(before),
  orderedAstSha256: hash(JSON.stringify(next.result)),
  count: counts(next.result),
  resolvedEntries: ["tasks.css", ...next.imported],
  noUrlDeclarations: true,
  equalOrderedSyntax: true,
  note: "Static source AST only; neither browser cascade nor emitted renderer/first-load metrics",
}, null, 2));
