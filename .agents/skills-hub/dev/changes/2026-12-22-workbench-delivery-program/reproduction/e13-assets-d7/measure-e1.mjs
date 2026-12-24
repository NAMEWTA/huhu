import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { check, failure, now, note, sleep, token, until, timeout, edited } from "./common.mjs";
import { checkVault, editor, editorReady, openNote, ready, saveAndRead, typeEdit, verifyPlugins } from "./hosts.mjs";

export async function firstAction(ctx, route, mark) {
  const {page,row} = ctx;
  row.stage = route+"-ready";
  if (route === "blank") {
    await page.getByTestId("vault-open").waitFor({timeout});
    check(await page.getByTestId("vault-tour").isEnabled() &&
      await page.getByTestId("vault-recent").count() === 0,"not-blank");
  } else if (route === "login") {
    await page.locator("#web-key:enabled").waitFor();
  } else if (route === "notes") {
    await ready(ctx,"notes");
    await editorReady(page);
  } else await ready(ctx);
  const available = now();
  if (mark) await mark("ready");
  row.stage = route+"-action";
  if (route === "blank") {
    await page.getByTestId("vault-tour").click();
    await page.getByTestId("tour-next").waitFor();
  } else if (route === "login") {
    await page.locator("#web-key").fill(ctx.key);
    const [response] = await Promise.all([
      page.waitForResponse(r=>new URL(r.url()).pathname === "/api/v1/session" && r.request().method()==="POST"),
      page.getByRole("button",{name:"登录",exact:true}).click(),
    ]);
    check(response.status() === 204 && !await response.finished(),"login-rejected");
    await ready(ctx);
  } else if (route === "notes") {
    await editor(page).click();
    check(await editor(page).evaluate(node=>node.contains(document.activeElement)),"editor-focus");
  } else {
    await page.getByTestId("search-toggle").click();
    const combo = page.getByTestId("command-palette").getByRole("combobox");
    await combo.waitFor();
    await until(()=>combo.evaluate(node=>node === document.activeElement),10_000,"palette-focus",20);
  }
  const confirmed = now();
  if (mark) await mark("confirmed");
  return {available,confirmed};
}

async function closeSearch(page) {
  await page.keyboard.press("Escape");
  await page.getByTestId("command-palette").waitFor({state:"hidden"});
}

// Boot waits for bundled skills and the watcher/index. Assert their public, observable
// consequences too. Never infer success from quiet HTTP traffic or an arbitrary delay.
async function syncedFiles(ctx) {
  let n = 0;
  const source = path.join(ctx.root,"skills");
  for (const dir of await readdir(source,{withFileTypes:true})) {
    if (!dir.isDirectory()) continue;
    const sub = path.join(source,dir.name);
    const files = await readdir(sub,{recursive:true,withFileTypes:true});
    if (!files.some(f=>f.name==="SKILL.md" && path.relative(sub,f.parentPath)==="")) continue;
    for (const f of files) {
      check(!f.isSymbolicLink(),"unexpected-skill-link");
      if (!f.isFile()) continue;
      const file = path.join(f.parentPath,f.name);
      const installed = path.join(ctx.vault,".agents/skills",path.relative(source,file));
      check((await readFile(file)).equals(await readFile(installed)), "skill-byte-mismatch");
      n++;
    }
  }
  check(n > 0,"empty-skill-check");
  return n;
}
export async function dashboard(ctx) {
  await ctx.page.waitForFunction(n=>{
    const value = document.querySelector('[data-testid="home-module"] [data-testid="card-notes"] strong');
    return value?.getClientRects().length && Number(value.firstChild?.textContent?.trim()) === n;
  },ctx.row.notes,{timeout});
}

// These are independent observations from launch, not internal boot timestamps.
// Keep both ends of each controller request. A first positive observation is an
// upper bound even when we did not observe any earlier negative.
async function probe(ctx,phase,read,label) {
  phase.attempts = [];
  phase.lastNegativeMs = null;
  await until(async()=>{
    ctx.abort.signal.throwIfAborted();
    const a = {startMs:now()-ctx.start};
    phase.attempts.push(a);
    phase.firstProbeMs ??= a.startMs;
    try { Object.assign(a,await read()); }
    finally { a.endMs=now()-ctx.start; }
    if (!a.ready) { phase.lastNegativeMs=a.endMs; return false; }
    phase.metrics.upperBoundMs = a.endMs;
    return true;
  },timeout,label);
}

async function background(ctx,phase) {
  const n = ctx.row.notes;
  const home = dashboard(ctx).then(()=>{phase.dashboardMs=now()-ctx.start;phase.renderedNotes=n;});
  const engine = probe(ctx,phase,async()=>{
    const [summary,info] = await Promise.all([ctx.call("home.summary"),checkVault(ctx)]);
    check(summary.vault?.id===ctx.vaultId && summary.enabled?.notes,"home-summary-mismatch");
    ctx.generation = info.indexGeneration;
    return {ready:summary.notes===n && info.indexing===false,notes:summary.notes,indexing:info.indexing};
  },"background-ready");
  const checks = await Promise.allSettled([home,engine]);
  for (const item of checks) if (item.status==="rejected") throw item.reason;
  phase.metrics.engineConditionsMs = phase.metrics.upperBoundMs;
  phase.metrics.upperBoundMs = Math.max(phase.dashboardMs,phase.metrics.engineConditionsMs);
  phase.scope = "Home count, summary and non-indexing observed separately; bundled bytes verified afterwards";
  phase.globalSyncMs = null;
}
async function searchable(ctx,phase) {
  await probe(ctx,phase,async()=>{
    const match = await ctx.call("vault.search",{query:token,limit:5});
    const exact = match.hits.length===1 && match.hits[0].path===note;
    return {ready:exact && match.indexing===false,indexing:match.indexing,hits:match.hits.length,exact};
  },"index-searchable");
}

async function warm(ctx, phase) {
  const {page} = ctx;
  const before = await checkVault(ctx);
  check(!ctx.generation || ctx.generation === before.indexGeneration, "engine-changed");
  phase.hello = false;
  let stream;
  const listener = ws=>{
    const url=new URL(ws.url());
    if (url.origin!==ctx.eventOrigin || url.pathname!=="/ws/events") return;
    ws.on("framereceived",({payload})=>{
      try {
        const msg = JSON.parse(String(payload));
        if (msg.type === "hello" && Number.isSafeInteger(msg.seq)) {
          phase.hello=true;
          stream=ws;
        }
      } catch { /* unrelated frames */ }
    });
  };
  page.on("websocket",listener);
  try {
    const t = now();
    phase.reloadStartMs = t-ctx.start;
    await page.reload({waitUntil:"domcontentloaded"});
    await ready(ctx);
    phase.metrics.rendererReadyMs = now()-t;
    await until(()=>phase.hello,15_000,"ws-hello",20);
    phase.metrics.rendererAndHelloMs = now()-t;
    // Re-resolve via the new document. The pre-reload controller alone cannot prove this.
    await ctx.endpoint();
    const after = await checkVault(ctx);
    check(before.indexGeneration === after.indexGeneration,"not-warm");
    phase.sameEngine = true;
    const read = await ctx.call("notes.read",{path:note});
    check(read.path===note && read.text===edited && read.version === ctx.savedVersion, "warm-readback");
    check(stream && !stream.isClosed(),"warm-stream-closed");
    phase.metrics.reconnectMs = now()-t;
  } finally { page.off("websocket",listener); }
}

export function coldPlan(blank) {
  const names = blank ? ["blank"] : ["restore","searchable","background","editSaveRead","warm"];
  return Object.fromEntries(names.map(label=>[label,{status:"not-started",metrics:{}}]));
}

export async function cold(ctx) {
  const {page,row,start} = ctx;
  const phases = row.phases;
  const ranges = ctx.memoryRanges = {};
  const phase = async (name,fn) => {
    const p = phases[name];
    Object.assign(p,{status:"running",startMs:now()-start});
    try {
      await fn(p);
      p.status = "success";
    } catch (e) { Object.assign(p,failure(e)); }
    p.endMs = now()-start;
    p.probeMs = p.endMs-p.startMs;
    if (p.status==="success") ranges[name]=[start+p.startMs,start+p.endMs];
    return p.status==="success";
  };
  const blank = !row.notes;
  const name = blank ? "blank" : "restore";
  const first = phase(name,async p=>{
    const {available,confirmed} = await firstAction(ctx,blank?"blank":"home");
    p.metrics.readyMs = available-start;
    p.metrics.firstEffectiveActionMs = confirmed-start;
    p.metrics.actionMs = confirmed-available;
    ranges.launchToReady=[start,available];
    ranges.action=[available,confirmed];
    if (!blank) await closeSearch(page);
  });
  if (blank) await first;
  else {
    // Both polls are armed with the first attached page. Neither waits for palette
    // dismissal, dashboard rendering, or a controller-side recursive file comparison.
    const at = now();
    const endpoint = ctx.connecting = ctx.endpoint();
    row.engineObservation = {startMs:at-start,internalStages:null};
    const watch = (key,fn)=>phase(key,async p=>{
      await endpoint;
      p.endpointMs=row.endpointObservedMs;
      await fn(ctx,p);
    });
    await Promise.all([first,watch("searchable",searchable),watch("background",background)]);
    ctx.checkpoint();
    if (phases.restore.status==="success") {
      row.stage = "editSaveRead";
      await phase("editSaveRead",async p=>{
        const begin = now();
        await openNote(ctx);
        p.metrics.editorReadyMs = now()-begin;
        await typeEdit(ctx,p.metrics);
        const saveAt = now();
        await saveAndRead(ctx);
        p.metrics.saveToReadbackMs = now()-saveAt;
        p.metrics.openToReadbackMs = now()-begin;
        p.metrics.inputToReadbackMs = now()-start-p.metrics.inputFromLaunchMs;
        p.metrics.readbackFromLaunchMs = now()-start;
        check(ctx.savedVersion,"missing-save-version");
      });
      if (phases.editSaveRead.status==="success") {
        row.stage="warm";
        await phase("warm",p=>warm(ctx,p));
      }
    }
    row.stage="post-validation";
    const bg = phases.background;
    if (bg.status==="success") {
      const t=now();
      try {
        bg.skillFilesEqual=await syncedFiles(ctx);
        check(!(await checkVault(ctx)).indexing,"index-still-building");
      } catch (e) { Object.assign(bg,failure(e)); }
      bg.validationMs=now()-t;
      bg.validationEndMs=now()-start;
    }
    if (row.endpointObservedMs!==undefined && Object.values(phases).every(p=>p.status==="success")) await verifyPlugins(ctx);
  }
  const bad = Object.keys(phases).find(label=>phases[label].status!=="success");
  if (bad) {
    row.stage = bad;
    check(false,phases[bad].reason ?? "incomplete-cold");
  }
  row.stage = "steady-rss";
  const dwell = now();
  await sleep(6000);
  ranges.finalDwell=[dwell,now()];
}
