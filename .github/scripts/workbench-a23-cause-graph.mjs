// Diagnostic only, never a substitute for the original root typecheck.
// Each invocation runs exactly ONE locked tsc command under the existing
// externally supervised hosted memory/volume/process-group admission.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getHeapStatistics } from "node:v8";
import { createRequire } from "node:module";

const [rootArg, mode, bindingArg, receiptArg] = process.argv.slice(2);
assert(rootArg && mode && bindingArg && receiptArg && process.argv.length === 6);
const root = fs.realpathSync(rootArg);
const binding = JSON.parse(fs.readFileSync(bindingArg, "utf8"));
assert(Object.hasOwn(binding.modeDefinitions, mode));
assert.equal(process.versions.node, binding.node);
assert.equal(process.env.NODE_OPTIONS, binding.nodeOptions);
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
assert(Object.hasOwn(binding.sources, head));
const tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: root, encoding: "utf8" }).trim();
assert.equal(tree, binding.sources[head].tree);
const sha = (value) => createHash("sha256").update(value).digest("hex");
for (const [file, hash] of Object.entries(binding.sources[head].files)) {
  assert.equal(sha(fs.readFileSync(path.join(root, file))), hash);
}
const require = createRequire(path.join(root, "package.json"));
const ts = require("typescript/package.json");
assert.equal(ts.version, binding.typescript);
const tsc = require.resolve("typescript/lib/tsc.js");
const compilerDir = fs.realpathSync(path.dirname(tsc));
assert(path.relative(root, compilerDir).startsWith("node_modules" + path.sep));
const compilerFiles = Object.fromEntries(["tsc.js", "_tsc.js", "typescript.js"].map((name) =>
  [name, sha(fs.readFileSync(path.join(compilerDir, name)))]));
const reporterHeapLimitBytes = getHeapStatistics().heap_size_limit;
const ownerProject = mode === "owner" || mode === "owner-graph";
const isGraph = mode === "graph" || mode === "owner-graph";
const project = mode==="homecli-engine"?"plugins/homecli/tsconfig.engine.json":ownerProject?"packages/workbench-app/tsconfig.json":"tsconfig.json";
const compileCwd = ownerProject ? path.join(root,"packages/workbench-app") : root;
const args = ownerProject
  ? ["--noEmit", "--pretty", "false", "-p", "tsconfig.json", ...binding.modeDefinitions[mode]]
  : ["--noEmit", "--pretty", "false", "--project", path.join(root, project), ...binding.modeDefinitions[mode]];
const homecliMembership=mode==="homecli-engine"?(()=>{
  const compiler=require("typescript");
  const config=path.join(root,project);
  const raw=compiler.readConfigFile(config,compiler.sys.readFile);
  if(raw.error)return {configurationReadable:false,errorCount:1,required:{},strict:{}};
  const parsed=compiler.parseJsonConfigFileContent(raw.config,compiler.sys,path.dirname(config),{},config);
  const listed=new Set(parsed.fileNames.map(f=>path.relative(root,f).split(path.sep).join("/")));
  const strict=Object.fromEntries(["strict","noUncheckedIndexedAccess","exactOptionalPropertyTypes","noImplicitOverride","noEmit","allowJs","checkJs"].map(k=>[k,parsed.options[k]===true]));
  strict.noCheckForbidden=parsed.options.noCheck!==true;
  return {configurationReadable:true,errorCount:parsed.errors.length,rootFiles:listed.size,required:Object.fromEntries(binding.homecliRequiredPaths.map(f=>[f,listed.has(f)])),strict};
})():null;
const tracked = new Set(
  execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
    .split("\0").filter(Boolean),
);
const rows = new Set();
const diagnostics = new Map();
const diagnosticRows=[];
let diagnosticRow=null;
function closeDiagnostic(){if(diagnosticRow){if(diagnosticRows.length<1024)diagnosticRows.push(diagnosticRow);else counters.diagnosticRowsOmitted++;diagnosticRow=null;}}
function recordDiagnostic(line,code){
  closeDiagnostic();
  const match=/^(.*)\((\d+),(\d+)\): error TS\d+:/.exec(line);
  const candidate=match?path.relative(root,path.resolve(compileCwd,match[1])).split(path.sep).join("/"):null;
  diagnosticRow={file:candidate&&tracked.has(candidate)?candidate:null,line:match?Number(match[2]):null,column:match?Number(match[3]):null,code,
    registryMention:false,contractRegistryMention:false};
}
function addDiagnosticText(line){
  if(!diagnosticRow)return;
  diagnosticRow.registryMention ||= /\bBuiltinUiRegistry\b/.test(line);
  diagnosticRow.contractRegistryMention ||= /\bBuiltinUiManifestRegistry\b/.test(line);
}
const counters = {
  heapFatal: 0,
  workerOutOfMemory: 0,
  signalTextAbort: 0,
  signalTextKill: 0,
  killedText: 0,
  externalGraphFiles: 0,
  graphGeneratedOrDependencyFiles: 0,
  graphUnexpectedLines: 0,
  cappedLineCount: 0,
  diagnosticRowsOmitted: 0,
};
const extended = {};
const numericStat = /^(Files|Lines of Library|Lines of Definitions|Lines of TypeScript|Lines of JavaScript|Lines of JSON|Lines of Other|Identifiers|Symbols|Types|Instantiations|Memory used|Assignability cache size|Identity cache size|Subtype cache size|Strict subtype cache size|I\/O Read time|Parse time|ResolveModule time|ResolveTypeReference time|ResolveLibrary time|Program time|Bind time|Check time|Emit time|Total time|printTime):\s*([0-9]+(?:\.[0-9]+)?(?:K|s)?)\s*$/;
function inspectLine(line, stream) {
  // Fixed taxonomy; do not emit raw text even when a compiler frame
  // mentions a private runner path or a user-provided path.
  if (stream === "stderr") {
    if (/FATAL ERROR:.*(?:heap out of memory|Reached heap limit|Ineffective mark-compacts)/i.test(line)) counters.heapFatal++;
    if (/\bERR_WORKER_OUT_OF_MEMORY\b/.test(line)) counters.workerOutOfMemory++;
    if (/\bSIGABRT\b/.test(line)) counters.signalTextAbort++;
    if (/\bSIGKILL\b/.test(line)) counters.signalTextKill++;
    if (/\bKilled\b/.test(line)) counters.killedText++;
  }
  const diagnostic = /\berror TS([0-9]+):/.exec(line);
  if (diagnostic) {
    const tag = "TS" + diagnostic[1];
    diagnostics.set(tag, (diagnostics.get(tag) ?? 0) + 1);
    recordDiagnostic(line,tag);
  }
  addDiagnosticText(line);
  if (mode === "extended") {
    const stat = numericStat.exec(line.trim());
    if (stat) extended[stat[1]] = stat[2];
  }
  if (!isGraph || stream !== "stdout" || diagnostic) return;
  const filename = line.trim();
  if (!filename) return;
  if (!path.isAbsolute(filename)) {
    counters.graphUnexpectedLines++;
    return;
  }
  const relative = path.relative(root, filename).split(path.sep).join("/");
  if (tracked.has(relative)) rows.add(relative);
  else if (relative === ".." || relative.startsWith("../") || path.isAbsolute(relative)) counters.externalGraphFiles++;
  else counters.graphGeneratedOrDependencyFiles++;
}
function observer(stream, name) {
  const hash = createHash("sha256");
  let bytes = 0;
  let line = Buffer.alloc(0);
  let skip = false;
  stream.on("data", (chunk) => {
    hash.update(chunk);
    bytes += chunk.length;
    let from = 0;
    while (from < chunk.length) {
      const end = chunk.indexOf(10, from);
      const limit = end < 0 ? chunk.length : end;
      const piece = chunk.subarray(from, limit);
      if (!skip && line.length + piece.length <= 65536) line = Buffer.concat([line, piece]);
      else if (!skip) {
        skip = true;
        line = Buffer.alloc(0);
        counters.cappedLineCount++;
      }
      if (end < 0) break;
      if (!skip) inspectLine(line.toString("utf8"), name);
      line = Buffer.alloc(0);
      skip = false;
      from = end + 1;
    }
  });
  stream.on("end", () => {
    if (!skip && line.length) inspectLine(line.toString("utf8"), name);
  });
  return () => ({ bytes, SHA256: hash.digest("hex") });
}
const now = performance.now();
const child = spawn(process.execPath, [tsc, ...args], {
  cwd: compileCwd,
  shell: false,
  stdio: ["ignore", "pipe", "pipe"],
});
const stdout = observer(child.stdout, "stdout");
const stderr = observer(child.stderr, "stderr");
let launchError = null;
child.once("error", (error) => {
  launchError = { name: error.name, code: typeof error.code === "string" ? error.code : null };
});
const exit = await new Promise((resolve) => {
  child.once("close", (code, signal) => resolve({ code, signal }));
});
const elapsedMs = performance.now() - now;
const streams = { stdout: stdout(), stderr: stderr() };
closeDiagnostic();
const byOwner = {};
for (const file of rows) {
  const m = /^((?:apps|packages|plugins|vendor)\/[^/]+)\//.exec(file);
  const owner = m?.[1] ?? "root-tests-and-scripts";
  byOwner[owner] = (byOwner[owner] ?? 0) + 1;
}
const undefinedCause = exit.code !== 0 || exit.signal !== null;
const actualCause = launchError
  ? "compiler-launch-error"
  : !undefinedCause
    ? "completed-exit-zero"
    : counters.heapFatal > 0
      ? "actual-v8-heap-fatal-marker-observed"
      : counters.workerOutOfMemory > 0
        ? "actual-node-worker-memory-error-marker-observed"
        : exit.signal !== null
          ? "actual-child-signal-cause-unattributed"
          : diagnostics.size
            ? "nonzero-with-compiler-diagnostics"
            : "nonzero-unattributed";
const result = {
  mode,
  product: head,
  tree,
  project,
  exactOriginalFlags: mode === "plain" || mode === "homecli-engine",
  homecliMembership,
  additionalFlags: binding.modeDefinitions[mode],
  node: process.versions.node,
  compiler: ts.version,
  nodeOptions: binding.nodeOptions,
  compilerFiles,
  reporterHeapLimitBytes, // Same executable/Node flags; not child measured heap.
  compilerHeapMeasurement: mode === "extended" ? "TS Memory used (if emitted), not peak live heap" : "not measured",
  elapsedMs,
  exit,
  launchError,
  streams,
  cause: actualCause,
  markers: counters,
  diagnosticsByCode: Object.fromEntries([...diagnostics].sort()),
  diagnosticRows,
  extended,
  graph: isGraph ? {
    complete: exit.code === 0 && exit.signal === null && !launchError && diagnostics.size === 0 &&
      counters.cappedLineCount === 0 && counters.graphUnexpectedLines === 0 &&
      binding.requiredTrackedGraphMembers[mode].every((name) => rows.has(name)),
    requiredTrackedMembersObserved: Object.fromEntries(binding.requiredTrackedGraphMembers[mode].map((name) => [name, rows.has(name)])),
    trackedListed: rows.size,
    byOwner,
    trackedRepoRelative: [...rows].sort(),
    trackedSHA256: sha(JSON.stringify([...rows].sort())),
  } : null,
  qualification: "Independent diagnostic only; original aggregate 49-project typecheck remains mandatory.",
};
fs.writeFileSync(path.resolve(receiptArg), JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
if (launchError || exit.code !== 0 || exit.signal !== null) process.exitCode = 1; // Classification transport only; actual compiler code/signal is retained above.
