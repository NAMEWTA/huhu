// Independent diagnostic of the exact #553 format-only proof. Do not
// replace original root format gate or existing emit-equality requirement.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const [inputArg, toolsArg, outputArg] = process.argv.slice(2);
assert(inputArg && toolsArg && outputArg && process.argv.length === 5);
const input = fs.realpathSync(inputArg);
const tools = fs.realpathSync(toolsArg);
const output = path.resolve(outputArg);
assert.equal(path.dirname(output), path.dirname(input));
const binding = JSON.parse(fs.readFileSync(path.join(path.dirname(input), "input-binding.json"), "utf8"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
assert.equal(process.versions.node, binding.node);
assert.equal(sha(fs.readFileSync(path.join(tools, "pnpm-lock.yaml"))), binding.pnpmLockSHA256);
const require = createRequire(path.join(tools, "package.json"));
const ts = require("typescript");
assert.equal(ts.version, binding.typescript);
const formatterPackage = require.resolve("oxfmt/package.json");
assert.equal(JSON.parse(fs.readFileSync(formatterPackage, "utf8")).version, binding.oxfmt);
const formatter = path.join(path.dirname(formatterPackage), "bin", "oxfmt");
const files = Object.keys(binding.oldFormatInput).filter((p) => p.endsWith(".mjs"));
assert.deepEqual(files, ["scripts/check-type-project-coverage.test.mjs", "scripts/check-workspace-type-roots.mjs"]);
for (const [p, hash] of Object.entries(binding.oldFormatInput)) {
  const absolute = path.join(input, p);
  assert.equal(sha(fs.readFileSync(absolute)), hash);
}
fs.mkdirSync(output);
for (const p of Object.keys(binding.oldFormatInput)) {
  const f = path.join(output, p);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.copyFileSync(path.join(input, p), f, fs.constants.COPYFILE_EXCL);
}
const emitDir = path.join(output, "emit");
fs.mkdirSync(emitDir);
const report = {
  product: binding.product,
  qa: binding.qa,
  purpose: "complete two-file #553 diagnostic; exact old gate remains binding",
  tool: { node: process.versions.node, typescript: ts.version, oxfmt: binding.oxfmt },
  steps: [],
  files: [],
  qualified: false,
};
function run(args) {
  const r = spawnSync(process.execPath, [formatter, ...args], {
    cwd: output,
    encoding: "utf8",
    timeout: 20000,
    maxBuffer: 1024 * 1024,
  });
  const row = {
    args,
    status: r.status,
    signal: r.signal,
    stdoutSHA256: sha(r.stdout ?? ""),
    stderrSHA256: sha(r.stderr ?? ""),
    observedFiles: (r.stdout ?? "").split(/\r?\n/).flatMap((line) => files.filter((p) => line.trim().startsWith(p + " "))),
  };
  report.steps.push(row);
  assert(!r.error);
  return row;
}
// Keep the original controller's AST and emitter definition, including comments.
function normalizedAst(text, name) {
  const tree = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  assert.equal(tree.parseDiagnostics.length, 0);
  function visit(n) {
    const out = [n.kind];
    if (
      ts.isIdentifier(n) ||
      ts.isPrivateIdentifier(n) ||
      ts.isStringLiteralLike(n) ||
      ts.isNumericLiteral(n) ||
      ts.isBigIntLiteral(n) ||
      ts.isRegularExpressionLiteral(n) ||
      [ts.SyntaxKind.NoSubstitutionTemplateLiteral, ts.SyntaxKind.TemplateHead, ts.SyntaxKind.TemplateMiddle, ts.SyntaxKind.TemplateTail].includes(n.kind)
    )
      out.push(n.text);
    ts.forEachChild(n, (child) => {
      out.push(visit(child));
    });
    return out;
  }
  return sha(JSON.stringify(visit(tree)));
}
function emit(text, p) {
  return ts.transpileModule(text, {
    fileName: p,
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, removeComments: false },
  });
}
function difference(a, b) {
  if (a.equals(b)) return null;
  let first = 0;
  for (; first < Math.min(a.length, b.length) && a[first] === b[first]; first++) {}
  let suffix = 0;
  for (
    ;
    suffix < Math.min(a.length, b.length) - first &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix];
    suffix++
  ) {}
  const pos = (value, at) => {
    const prefix = value.subarray(0, at);
    const line = [...prefix].filter((v) => v === 10).length + 1;
    return { byte: at, line, byteColumn: at - prefix.lastIndexOf(10) };
  };
  return {
    beforeFirst: pos(a, first),
    afterFirst: pos(b, first),
    commonSuffixBytes: suffix,
    beforeChangedBytes: a.length - first - suffix,
    afterChangedBytes: b.length - first - suffix,
    // The actual emitted bytes are kept separately; no substitution by a
    // normalized scanner or by discarding line breaks.
  };
}

try {
  const pre = run(["--check", ...files]);
  assert.equal(pre.status, 1);
  assert.deepEqual([...pre.observedFiles].sort(), [...files].sort());
  assert.equal(run(files).status, 0);
  for (const p of files) {
    const a = fs.readFileSync(path.join(input, p), "utf8");
    const b = fs.readFileSync(path.join(output, p), "utf8");
    const before = emit(a, p);
    const after = emit(b, p);
    const e1 = Buffer.from(before.outputText);
    const e2 = Buffer.from(after.outputText);
    const basename = path.basename(p);
    fs.writeFileSync(path.join(emitDir, basename + ".before.js"), e1, { flag: "wx" });
    fs.writeFileSync(path.join(emitDir, basename + ".after.js"), e2, { flag: "wx" });
    report.files.push({
      file: p,
      beforeSHA256: sha(a),
      afterSHA256: sha(b),
      astBeforeSHA256: normalizedAst(a, p),
      astAfterSHA256: normalizedAst(b, p),
      emitBeforeSHA256: sha(e1),
      emitAfterSHA256: sha(e2),
      emitBeforeBytes: e1.length,
      emitAfterBytes: e2.length,
      emitEqual: e1.equals(e2),
      emitDifference: difference(e1, e2),
      diagnosticsBefore: (before.diagnostics ?? []).map((d) => d.code),
      diagnosticsAfter: (after.diagnostics ?? []).map((d) => d.code),
    });
  }
  const post = run(["--check", ...files]);
  const first = report.files[0];
  report.officialFirstExact = [
    "beforeSHA256", "afterSHA256", "astBeforeSHA256", "astAfterSHA256", "emitBeforeSHA256", "emitAfterSHA256", "emitEqual",
  ].every((key) => first[key] === binding.officialFirst[key]);
  report.officialBaselineExact = ["beforeSHA256", "astBeforeSHA256", "emitBeforeSHA256"].every(
    (key) => first[key] === binding.officialFirst[key],
  );
  report.qualified =
    report.officialBaselineExact &&
    post.status === 0 &&
    report.files.length === 2 &&
    report.files.every((row) =>
      row.astBeforeSHA256 === row.astAfterSHA256 &&
      row.emitEqual &&
      row.diagnosticsBefore.length === 0 &&
      row.diagnosticsAfter.length === 0
    );
  // Unlike old proof, retain both rows and actual emitted files before
  // declaring failure. No assertion is weakened: distinct bytes remain red.
  if (!report.qualified) process.exitCode = 1;
} catch (error) {
  report.failure = { type: error instanceof Error ? error.name : "unknown" };
  process.exitCode = 1;
} finally {
  report.untouchedInput = Object.entries(binding.oldFormatInput).every(
    ([p, hash]) => sha(fs.readFileSync(path.join(input, p))) === hash,
  );
  if (!report.untouchedInput) {
    report.qualified = false;
    process.exitCode = 1;
  }
  fs.writeFileSync(path.join(output, "format-pair-proof.json"), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
}
