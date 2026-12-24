import { randomUUID } from "node:crypto";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { arch, cpus, freemem, platform, release, totalmem } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { bounded, check, failure, identity, isolatedDesktop, metrics, now } from "./common.mjs";
import { dispose, prepare, start } from "./hosts.mjs";
import { cold, coldPlan } from "./measure-e1.mjs";
import { assets } from "./assets.mjs";
import { actionPlan, interactions, roundSummary } from "./interactions.mjs";
import { idle } from "./idle.mjs";

const suites = {
  cold:["blank","restore"],
  assets:["blank","login","home","notes"],
  interactions:["round"],
  idle:["idle_clean","dirty_draft","active_terminal","oauth_pending","plan_due","disconnect_reconnect"],
};
const handlers = {cold,assets,interactions,idle};
const tiers = {L1:200,L2:2001,L3:10000};
const iso = ()=>new Date().toISOString();
function options() {
  const args = parseArgs({options:Object.fromEntries(
    ["root","suite","case","host","tier","mode","runs","idle-ms","power","load","hz"].map(k=>[k,{type:"string"}])
  )}).values;
  const {suite,host,mode,tier="L1",power="unknown",load="unknown",hz="unknown"} = args;
  check(args.root && path.isAbsolute(args.root),"absolute-checkout-required");
  check(Object.hasOwn(suites,suite) && ["desktop","web"].includes(host),"suite-or-host");
  check(["diagnostic","formal"].includes(mode),"explicit-mode-required");
  check(Object.hasOwn(tiers,tier) && (!args.tier || ["cold","assets"].includes(suite)),"tier");
  check(["ac","battery","unknown"].includes(power) && ["quiet","busy","unknown"].includes(load) &&
    (hz==="unknown" || (/^\d+(?:\.\d+)?$/.test(hz) && Number.isFinite(Number(hz)) && Number(hz)>0)),"environment");
  const runs = Number(args.runs ?? 1);
  check(Number.isInteger(runs) && runs>0 && runs<=100,"runs");
  const selected = args.case==="all"?suites[suite]:[args.case];
  check(selected.every(name=>suites[suite].includes(name)),"explicit-case-required");
  const duration = suite==="idle" ? Number(args["idle-ms"] ?? (mode==="formal"?60000:12000)) : null;
  check(!args["idle-ms"] || suite==="idle","idle-option");
  if (duration!==null) check(Number.isInteger(duration) && (mode==="formal"?duration===60000:duration>=8000 && duration<60000),"window-length");
  return {root:path.resolve(args.root),suite,host,mode,tier,runs,selected,duration,power,load,hz};
}
function na(config,scenario) {
  if (config.suite==="cold" && config.host==="web") return "desktop-startup-record-only";
  if (config.suite!=="assets") return;
  if (config.host==="desktop" && scenario==="login") return "no-desktop-web-login";
  if (config.host==="desktop" && scenario==="notes") return "no-desktop-notes-start-route";
  if (config.host==="web" && scenario==="blank") return "web-listener-requires-vault";
}
function summarize(rows) {
  const out = {};
  for (const name of new Set(rows.map(r=>r.scenario))) {
    const group = rows.filter(r=>r.scenario===name);
    const entry = out[name] = metrics(group);
    if (group.some(r=>r.actions)) entry.roundInp=roundSummary(group);
    for (const field of ["phases","actions"]) {
      const parts = group.flatMap(r=>(field==="actions" ? r.actions ?? [] :
        Object.entries(r.phases ?? {}).map(([label,p])=>({label,...p}))).map(p=>({...p,eligible:r.eligible})));
      if (parts.length) entry[field] = Object.fromEntries([...new Set(parts.map(p=>p.label))]
        .map(label=>[label,metrics(parts.filter(p=>p.label===label))]));
    }
  }
  return out;
}
const boundaries = {
  cold:"monotonic before electron.launch; blank=vault-tour opens, restore=ready Home + working search. Readiness and confirmation separated. Search and background armed independently at first attached window. First positive observations are upper bounds. Separate post-validation. Edit after Home and observations. Warm=reload through resumed ready UI, new WS hello, same index generation and saved version. Includes driver overhead.",
  assets:"uncached navigation to actionable route, action confirmation, then 3 s tail and font readiness. Split by CDP request start and trace marks on the target thread. Additional split at login POST. JS gzip level 9 per loaded file, raw CSS/fonts, CDP encoded and Resource Timing separate. Parser main-thread trace intervals union per category; no sum across categories.",
  interactions:"one fresh-document fixed round per sample. Trusted input timestamp to first target-state rAF (pre-paint proxy), target settled and action wall separated. Event Timing >=16 ms grouped by nonzero interactionId, maximum group latency per round (<50 interactions), rank over measured and left-censored rounds. Missing coverage blocks the percentile.",
  idle:"after verified fixture setup. Renderer HTTP starts and observed WS events in half-open monotonic window. TimerFire, FireAnimationFrame, FireIdleCallback on renderer main, clipped from tracing mark. Counts are proxies, not OS wakeups. Repetition does not imply unnecessary work.",
};
let data,dir;
function checkpoint() {
  data.updatedAt = iso();
  for (const r of data.samples) {
    r.eligible = data.stable===true && r.status==="success" && r.healthChecked===true &&
      r.cleanup?.removed===true && !r.cleanupFailed && !r.nonLoopbackRequests && !r.blockedExternal;
  }
  data.summary = summarize(data.samples);
  const file = path.join(dir,"result.json");
  const temp = path.join(dir,"next-"+randomUUID()+".json");
  writeFileSync(temp,JSON.stringify(data,null,2)+"\n",{flag:"wx",mode:0o600});
  renameSync(temp,file); // only the snapshot inside this invocation's exclusive directory
}
function recordFailure(row,e) {
  if (row.status!=="running") return;
  Object.assign(row,failure(e),{failedStage:row.stage});
}
async function run() {
  // Avoid Playwright API debug logs containing fixture call parameters.
  for (const k of ["DEBUG","PWDEBUG","NODE_DEBUG"]) delete process.env[k];
  const {root,...config} = options();
  const {mode,suite,host,selected,tier,runs} = config;
  const base = path.join(import.meta.dirname,"results",mode);
  mkdirSync(base,{recursive:true});
  const id = [iso().replaceAll(/[:.]/g,"-"),suite,host,randomUUID()].join("-");
  dir = path.join(base,id);
  mkdirSync(dir);
  const cpu = cpus();
  data = {id,status:"running",startedAt:iso(),config,environment:{
    platform:platform(),release:release(),arch:arch(),cpu:cpu[0]?.model,logicalCpus:cpu.length,
    totalBytes:totalmem(),freeStartBytes:freemem(),node:process.version,
    deviceHz:config.hz==="unknown"?null:Number(config.hz),renderHost:host==="web"?"headless":"isolated-desktop",
    powerLoadHz:"operator-reported device only; no display changes; rAF intervals are separate",cache:"new isolated profile and exact fixture every sample, OS cache not flushed",
    memory:"sampled process-tree sum; Windows WorkingSetSize counts shared pages per process; PrivatePageCount separate. Other platforms ps RSS. Steady is final min(10 s, half window); sampler and driver excluded.",
  },boundary:boundaries[suite],quantiles:"eligible finite samples only, nearest rank ceil(p*n)-1. Substep counts retain invalidated rounds. Pairing and environment matching remain external.",
    exploratory:mode==="diagnostic" || runs<=5,roundTimeoutMs:600_000,samples:[]};
  for (let run=1;run<=runs;run++) for (const scenario of selected) {
    const reason = na(config,scenario);
    const row={run,scenario,notes:scenario==="blank"?0:["cold","assets"].includes(suite)?tiers[tier]:1,
      status:reason?"not-applicable":"not-started",reason:reason ?? "not-started",metrics:{},pageErrors:0,nonLoopbackRequests:0};
    if (!reason && suite==="cold") row.phases=coldPlan(scenario==="blank");
    if (!reason && suite==="interactions") row.actions=actionPlan();
    data.samples.push(row);
  }
  console.log("E13 "+mode+"/"+id+"/result.json");
  checkpoint();
  data.stage = "identity";
  data.identity = identity(root,host);
  check(!data.identity.productDirty && !data.identity.buildProductDiff,"dirty-or-stale-build");
  if (host==="desktop" && data.samples.some(r=>r.reason==="not-started")) {
    data.stage = "isolation";
    await isolatedDesktop();
    data.environment.isolatedDesktop = true;
  }
  data.stage = "sampling";
  for (const row of data.samples) {
    if (row.reason!=="not-started") continue;
    delete row.reason;
    Object.assign(row,{status:"running",startedAt:iso(),freeStartBytes:freemem(),stage:"fixture"});
    const ctx = {...config,root,row,scenario:row.scenario,checkpoint};
    checkpoint();
    const begin = now();
    let work;
    try {
      prepare(ctx);
      work=(async()=>{
        await start(ctx);
        ctx.abort.signal.throwIfAborted();
        row.stage = "begin-"+suite;
        await handlers[suite](ctx);
        ctx.abort.signal.throwIfAborted();
        if (ctx.stopMemory) {
          row.stage="memory";
          const finish=ctx.stopMemory;
          ctx.stopMemory=null;
          await finish();
        }
        row.stage = "postconditions";
        if (ctx.app) {
          row.runtime = await ctx.app.evaluate(()=>({electron:process.versions.electron,chromium:process.versions.chrome}));
        }
        row.viewport = await ctx.page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,visible:document.visibilityState==="visible"}));
        check(row.viewport.visible && !row.pageErrors && !row.nonLoopbackRequests && !row.blockedExternal &&
          !row.crash && !row.engineProcessError && ctx.roots.every(r=>!r.evidence.exited && !r.evidence.error),"runtime-health");
        row.healthChecked=true;
      })();
      await bounded(work,data.roundTimeoutMs,"round-deadline");
    } catch (e) {
      recordFailure(row,e);
      if (row.reason==="round-deadline-timeout") {
        ctx.abort.abort();
        row.deadlineExceeded=true;
        ctx.checkpoint=()=>{};
      }
    } finally {
      row.stage="cleanup";
      try { checkpoint(); }
      finally {
        try { await bounded(dispose(ctx),180_000,"cleanup-deadline"); }
        catch (e) {
          recordFailure(row,e);
          row.cleanupFailed=true;
          row.cleanupFailure=failure(e);
          if (!row.cleanupErrors?.length) row.cleanupErrors=[{step:"dispose",...failure(e)}];
        }
      }
      for (const p of [...Object.values(row.phases??{}),...(row.actions??[])]) {
        if (p.status==="not-started") Object.assign(p,{status:"prerequisite",reason:row.failedStage ?? "earlier-step"});
        if (p.status==="running") Object.assign(p,{status:row.status==="timeout"?"timeout":"failed",reason:"interrupted"});
      }
      if (row.status==="running" && (row.pageErrors || row.crash || row.engineProcessError || row.nonLoopbackRequests || row.blockedExternal))
        Object.assign(row,{status:"failed",failedStage:"cleanup",reason:"late-runtime-error"});
      if (row.status==="running") row.status="success";
      row.stage="finished";
      row.elapsedWithSetupMs=now()-begin;
      row.finishedAt=iso();
      row.freeEndBytes=freemem();
      checkpoint();
      console.log(row.scenario,row.run,row.status,row.failedStage ?? "-",row.reason ?? "-");
    }
    check(!row.deadlineExceeded && !row.cleanupFailed && !row.nonLoopbackRequests && !row.blockedExternal,"deadline-cleanup-or-network-boundary");
  }
  data.stage = "identity-recheck";
  data.finalIdentity=identity(root,host);
  data.stable = JSON.stringify(data.finalIdentity) === JSON.stringify(data.identity);
  check(data.stable,"checkout-or-build-changed");
  data.status = data.samples.some(r=>["failed","timeout"].includes(r.status)) ? "failed" :
    data.samples.some(r=>r.status==="success")?"completed":"not-applicable";
  data.finishedAt = iso();
  checkpoint();
  if (data.status==="failed") process.exitCode=1;
}
try { await run(); }
catch (error) {
  const fail = failure(error);
  if (data) {
    Object.assign(data,fail,{finishedAt:iso()});
    for (const r of data.samples) if (r.status==="running") recordFailure(r,error);
    checkpoint();
  }
  // Do not let a lost Playwright connection keep a failed controller alive forever.
  // No new round is started after an unconfirmed shutdown.
  setTimeout(()=>process.exit(1),5000).unref();
  console.error("E13",data?.stage ?? "options",fail.status,fail.reason);
  process.exitCode=1;
}
