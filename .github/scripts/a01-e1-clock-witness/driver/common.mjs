import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync, readdirSync, lstatSync, realpathSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

export { sleep };
export const now = () => performance.now();
export const hash = bytes => createHash("sha256").update(bytes).digest("hex");
export const timeout = 150_000;
export const note = "A01Probe.md", token = "huhucalibrationneedle", marker = "A01EDITCHECK";
export const initial = "# A01Probe\n\n" + token + " 初始内容。\n";
// The fixture is LF-only, including its final newline. Control+End appends inside the final paragraph.
export const edited = initial.slice(0,-1) + marker + "\n";
export const driverFiles = ["assets","common","hosts","idle","interactions","measure-e1","original-worker-clock","renderer-build","run","states","trace","worker-response"].map(s=>s+".mjs");
export class ProbeError extends Error {}
export function check(ok, code) {
  if (!ok) throw new ProbeError(code);
}
export function failure(error) {
  const timed = error?.name === "TimeoutError" || /timed out|timeout|deadline/i.test(error?.message);
  return { status: timed ? "timeout" : "failed", reason: error instanceof ProbeError ? error.message :
    timed ? "deadline" : ["ENOENT", "EACCES", "EPERM", "EBUSY", "ERR_MODULE_NOT_FOUND"].includes(error?.code) ? error.code : "unexpected" };
}
export async function bounded(promise, ms, code) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new ProbeError(code + "-timeout")), ms);
    })]);
  } finally { clearTimeout(timer); }
}
export async function until(read, ms = 15_000, label = "condition", interval = 100) {
  const end = now() + ms;
  do {
    const value = await read();
    if (value) return value;
    await sleep(interval);
  } while (now() < end);
  throw new ProbeError(label + "-timeout");
}
export function stats(values) {
  const a = values.filter(Number.isFinite).sort((a,b) => a - b);
  const q = p => a[Math.ceil(a.length * p) - 1] ?? null;
  return { n: a.length, min: a[0] ?? null, p50: q(.5), p95: q(.95), max: a.at(-1) ?? null };
}
export function counts(items) {
  return Object.fromEntries(["success","failed","timeout","not-applicable","not-started","prerequisite","running"].map(k => [k, items.filter(x => x.status === k).length]));
}
export function tally(values) {
  const result = new Map();
  for (const value of values) result.set(value, (result.get(value) ?? 0) + 1);
  return Object.fromEntries(result);
}
export function metrics(rows) {
  const ok = rows.filter(r => r.status === "success" && r.eligible);
  const keys = Array.from(new Set(ok.flatMap(r => Object.keys(r.metrics ?? {}))));
  return { planned:rows.length, counts:counts(rows), eligible:ok.length,
    invalidatedSuccess:rows.filter(r=>r.status==="success" && !r.eligible).length, distributions: Object.fromEntries(keys.map(k => [k, stats(ok.map(r => r.metrics[k]))])) };
}

export const ps = async command => (await promisify(execFile)("powershell.exe",
  ["-NoProfile", "-NonInteractive", "-Command", "$ErrorActionPreference='Stop';" + command],
  { windowsHide: true, timeout: 15_000, encoding: "utf8" })).stdout.trim();

// Check the inherited desktop in a child without opening or switching the input desktop.
export async function isolatedDesktop() {
  check(process.platform === "win32", "windows-isolation-required");
  const result = await ps(String.raw`
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class CheckDesktop {
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern IntPtr GetThreadDesktop(uint id);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool GetUserObjectInformation(IntPtr h,int i,System.Text.StringBuilder b,int len,out int used);
  public static bool Isolated() {
    int used; var b = new System.Text.StringBuilder(256);
    return GetUserObjectInformation(GetThreadDesktop(GetCurrentThreadId()),2,b,512,out used) && System.Text.RegularExpressions.Regex.IsMatch(b.ToString(),"^HuhuIso_[0-9a-f]{12}$");
  }
}
'@
[CheckDesktop]::Isolated()
`);
  check(result === "True", "expected-lead-isolated-desktop");
}

function git(root, ...args) {
  return execFileSync("git", ["-C",root,...args], { windowsHide:true, timeout:30_000, encoding:"utf8", stdio:["ignore","pipe","pipe"] }).trim();
}
function treeHash(dir, files) {
  const entries = files ?? readdirSync(dir, {recursive:true, withFileTypes:true})
    .filter(d => d.isFile())
    .map(d => path.relative(dir, path.join(d.parentPath, d.name)).split(path.sep).join("/")).sort();
  const h = createHash("sha256");
  let bytes = 0;
  for (const key of entries) {
    const file = path.join(dir, key);
    const st = lstatSync(file);
    check(st.isFile() && !st.isSymbolicLink(),"identity-file-type");
    bytes += st.size;
    h.update(key + "\0" + hash(readFileSync(file)) + "\n");
  }
  return { files: entries.length, bytes, sha256: h.digest("hex") };
}
export function identity(root, host) {
  check(path.relative(root,git(root,"rev-parse","--show-toplevel")) === "", "root-not-checkout");
  const sha = git(root,"rev-parse","HEAD");
  const info = JSON.parse(readFileSync(path.join(root,"apps/desktop/out/build-info.json"),"utf8"));
  check(/^[a-f0-9]{40}$/.test(info.commit) && /^\d+\.\d+\.\d+([-+][\w.-]+)?$/.test(info.version) &&
    Number.isFinite(Date.parse(info.builtAt)), "missing-build-identity");
  const filter = ["--",".",":!.agents/"];
  const dirty = git(root,"status","--porcelain","--untracked-files=normal",...filter);
  const differs = git(root,"diff","--name-only",info.commit,sha,...filter);
  const out = path.join(root,"apps/desktop/out");
  return {
    rootHash:hash(realpathSync.native(root)), sha, build:{ commit:info.commit, version:info.version, builtAt:new Date(info.builtAt).toISOString() },
    productDirty:Boolean(dirty), buildProductDiff:Boolean(differs),
    desktop:treeHash(out), web:host === "web" ? treeHash(path.join(root,"apps/web/dist")) : undefined,
    driver:treeHash(import.meta.dirname, driverFiles),
    playwright:JSON.parse(readFileSync(path.join(root,"node_modules/@playwright/test/package.json"),"utf8")).version,
  };
}

// No command lines, paths or environment in process records. Never signal a PID from a snapshot.
// The root handles remain open until exit. Compare creation times as well as PID during postflight.
export async function windowsTree(pids, previous = []) {
  check(pids.length && pids.every(p=>Number.isSafeInteger(p) && p>0),"missing-tree-root");
  const known = previous.map(({pid,birth})=>{
    check(Number.isSafeInteger(pid) && /^\d+$/.test(birth),"invalid-tree-identity");
    return pid+"="+birth;
  });
  return JSON.parse(await ps("$roots=@("+pids.join(",")+");$known=@{"+known.join(";")+"};"+String.raw`
$rows = Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,CreationDate,WorkingSetSize,PrivatePageCount
$ids = @{}
foreach ($p in $rows) {
  $id = [int]$p.ProcessId
  if ($id -notin $roots -and !$known.ContainsKey($id)) { continue }
  $birth = $p.CreationDate.ToUniversalTime().Ticks
  if (!$known.Count -or $known[$id] -eq $birth) { $ids[$id] = $birth }
}
do {
  $changed = $false
  foreach ($p in $rows) {
    $parent = [int]$p.ParentProcessId
    $id = [int]$p.ProcessId
    if ($ids.ContainsKey($id)) { continue }
    $since = $ids[$parent]
    if (!$since) { $since = $known[$parent] }
    if ($since -and $p.CreationDate.ToUniversalTime().Ticks -ge $since) {
      $ids[$id] = $p.CreationDate.ToUniversalTime().Ticks
      $changed = $true
    }
  }
} while ($changed)
$tree = @($rows | Where-Object { $ids.ContainsKey([int]$_.ProcessId) })
$members = @($tree | ForEach-Object {
  @{pid=[int]$_.ProcessId; parent=[int]$_.ParentProcessId; birth=[string]$ids[[int]$_.ProcessId]}
})
if ($tree.Count -eq 0) { '{"processes":0,"members":[],"rssBytes":0,"privateBytes":0}'; return }
@{processes=$tree.Count; members=$members;
rssBytes=[long](($tree | Measure-Object WorkingSetSize -Sum).Sum);
privateBytes=[long](($tree | Measure-Object PrivatePageCount -Sum).Sum)} | ConvertTo-Json -Depth 4 -Compress
`));
}

async function snapshot(ctx) {
  const {pids} = ctx;
  check(pids.length && pids.every(p => Number.isInteger(p) && p > 0), "missing-tree-root");
  if (process.platform === "win32") {
    const {members,...sample} = await windowsTree(pids);
    check(pids.every(id=>members.some(m=>m.pid===id)) && ctx.roots.every(r=>r.proc.exitCode===null && !r.proc.signalCode),"missing-live-root");
    for (const m of members) ctx.members.set(m.pid,m);
    return sample;
  }
  const {stdout} = await promisify(execFile)("ps",["-e","-o","pid=,ppid=,rss="],{timeout:5000});
  const rows = stdout.trim().split("\n").map(x => x.trim().split(/\s+/).map(Number));
  check(pids.every(id => rows.some(([p]) => p === id)), "missing-tree-root");
  const found = new Set(pids);
  for (let prev = 0; prev !== found.size;) {
    prev = found.size;
    for (const [id,parent] of rows) if (found.has(parent)) found.add(id);
  }
  return { processes:found.size, rssBytes:rows.reduce((s,[id,,rss]) => s + (found.has(id) ? rss*1024 : 0),0) };
}
export function sampleMemory(ctx, start, duration = Infinity) {
  const data = ctx.row.memory = {roots:ctx.pids.length,samples:[],cadenceMs:2000,windows:{},
    scope:ctx.suite==="cold"?"after launch handle through final dwell":ctx.suite==="idle"?"state window":"diagnostic only"};
  let pending, timer, stopped = false;
  const take = async () => {
    const t = now() - start;
    try {
      const sample = await snapshot(ctx);
      const end = now() - start;
      data.samples.push({startMs:t,endMs:end, ...sample, inWindow:end <= duration && !stopped});
    } catch { data.samples.push({startMs:t,error:true}); }
  };
  function tick() {
    if (stopped || now()-start >= duration) return;
    pending = take().then(() => {
      if (!stopped) timer = setTimeout(tick, Math.max(0, 2000 - (now() - start - data.samples.at(-1).startMs)));
    });
  }
  tick();
  return async () => {
    const stoppedAt = now();
    stopped = true;
    clearTimeout(timer);
    await pending;
    const valid = data.samples.filter(x => x.inWindow);
    const end = Number.isFinite(duration) ? duration : stoppedAt - start;
    data.firstSampleEndMs = valid[0]?.endMs ?? null;
    data.unobservedPrefixMs = valid[0]?.startMs ?? end;
    data.windowEndMs = end;
    for (const [name,range] of Object.entries(ctx.memoryRanges ?? {})) {
      const [a,b] = range.map(t=>t-start);
      const inside = valid.filter(x=>x.startMs>=a && x.endMs<=b);
      data.windows[name] = {startMs:a,endMs:b,rss:stats(inside.map(x=>x.rssBytes)),covered:inside.length>0};
    }
    const steady = valid.filter(x => x.startMs >= end - Math.min(10_000,end/2));
    data.errors = data.samples.filter(x => x.error).length;
    data.workingSet = stats(valid.map(x => x.rssBytes));
    data.samplingWallMs = stats(valid.map(x=>x.endMs-x.startMs));
    data.private = stats(valid.map(x => x.privateBytes));
    data.steady = stats(steady.map(x => x.rssBytes));
    data.steadyWindowMs = Math.min(10_000,end/2);
    check(data.workingSet.n && data.steady.n && !data.errors && valid.every(x => x.rssBytes > 0), "incomplete-rss");
    if (ctx.suite==="interactions") {
      const before = data.windows.before?.rss.p50, after = data.windows.after?.rss.p50;
      data.deltaRssBytes = Number.isFinite(before) && Number.isFinite(after) ? after-before : null;
    }
    if (duration === 60000) check(valid.length >= 20, "sparse-rss");
    ctx.row.metrics.peakRssBytes = data.workingSet.max;
    ctx.row.metrics.steadyRssBytes = data.steady.p50;
  };
}
