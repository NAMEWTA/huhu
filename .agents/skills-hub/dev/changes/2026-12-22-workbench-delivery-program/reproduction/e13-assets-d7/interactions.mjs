import { bounded, check, failure, note, now, sampleMemory, sleep, stats } from "./common.mjs";
import { checkVault, editorReady, navigate, ready, verifyPlugins } from "./hosts.mjs";
import { dashboard } from "./measure-e1.mjs";
import { startTrace, traceOK } from "./trace.mjs";

const sequence = ["rail-expand","rail-collapse","switch-tasks","switch-settings","switch-home",
  "palette-open","palette-search","palette-close","island-open","island-close","switch-notes",
  "open-editor","menu-open","menu-dispatch-open-dialog","dialog-close","return-home"];

export const actionPlan = ()=>sequence.map(label=>({label,status:"not-started",metrics:{}}));

// One fixed (<50 interactions) lab round per fresh document. Observe only browser
// interaction IDs. Durations below Event Timing's reporting threshold are censored.
async function observe(page) {
  return page.evaluateHandle(()=>{
    const entries = [], paints = [], observers = [];
    const supported = type => typeof PerformanceObserver!=="undefined" &&
      PerformanceObserver.supportedEntryTypes?.includes(type);
    const start = performance.now();
    const initialCount = performance.interactionCount;
    let trusted=0,hidden=document.hidden,dropped=0, eventActive=false;
    const capture=e=>{if(e.isTrusted && !e.repeat) trusted++;};
    const visibility=()=>{hidden ||= document.hidden;};
    for (const type of ["pointerdown","keydown"]) document.addEventListener(type,capture,true);
    document.addEventListener("visibilitychange",visibility);
    function register(type,store) {
      if (!supported(type) || (type==="event" && (typeof PerformanceEventTiming==="undefined" ||
        !("interactionId" in PerformanceEventTiming.prototype)))) return;
      const add = list=>{
        for (const e of list) {
          if (e.startTime < start || !e.interactionId) continue;
          store.push({id:e.interactionId,name:type==="event"?e.name:"contentful",startMs:e.startTime,durationMs:e.duration,
            processingStartMs:e.processingStart,processingEndMs:e.processingEnd});
        }
      };
      const observer = new PerformanceObserver((list,_,options)=>{
        if (type==="event") dropped+=options?.droppedEntriesCount ?? 0;
        add(list.getEntries());
      });
      try { observer.observe({type,buffered:true,...(type==="event"?{durationThreshold:16}:{})}); }
      catch { observer.disconnect(); return; }
      if (type==="event") eventActive=true;
      observers.push(()=>{add(observer.takeRecords());observer.disconnect();});
    }
    register("event",entries);
    register("interaction-contentful-paint",paints);
    return {finish(){
      for (const stop of observers) stop();
      for (const type of ["pointerdown","keydown"]) document.removeEventListener(type,capture,true);
      document.removeEventListener("visibilitychange",visibility);
      return {trusted,hidden,dropped,supported:eventActive,paintSupported:supported("interaction-contentful-paint")===true,
        interactionCount:Number.isFinite(initialCount)?performance.interactionCount-initialCount:null,
        startMs:start,endMs:performance.now(),events:entries,paints};
    }};
  });
}

// Adapt the trusted-input + target-state frame sampler in tests/e2e/helpers/motion-perf.ts.
// No feedback metric is inferred from the duration of a Playwright command.
async function sample(ctx,label,action,selector,{key,closing=false,mode="normal",moduleId}={}) {
  const {page,row} = ctx;
  row.stage = label;
  const rec = row.actions.find(a=>a.label===label);
  check(rec?.status==="not-started" && !ctx.abort.signal.aborted,"unexpected-action");
  rec.status="running";
  let handle;
  try {
    handle = await page.evaluateHandle(({selector,key,closing,mode,moduleId,note,index,trace})=>{
      if (trace) performance.mark("e13-step-"+index);
      const target = ()=>mode==="dispatch" || mode==="move-close" ?
        [...document.querySelectorAll("dialog[open]")].find(d=>d.querySelector("h2")?.textContent==="移动文件") :
        document.querySelector(selector);
      const visible = el=>{
        if (!el?.getClientRects().length || getComputedStyle(el).visibility==="hidden") return false;
        if (el.checkVisibility && !el.checkVisibility({opacityProperty:true,visibilityProperty:true})) return false;
        const b = el.getBoundingClientRect();
        return b.width>0 && b.height>0 && b.right>0 && b.left<innerWidth && b.bottom>0 && b.top<innerHeight;
      };
      const menu = document.querySelector('[role="menu"][aria-label="文件操作菜单"]');
      const rail = document.querySelector('[data-region="rail"]');
      const width = rail?.getBoundingClientRect().width;
      const matches = ()=>{
        const el = target();
        if (closing) return !visible(el);
        if (moduleId) return !!el && visible(document.querySelector('[data-testid="'+moduleId+'-module"]'));
        if (mode==="editor") return visible(el) && el.isContentEditable && el.textContent.includes("huhucalibrationneedle") &&
          el.closest('[data-testid="note-document"]')?.querySelector(".notes-filename")?.title===note;
        if (mode==="dispatch") return visible(el) && visible(el.querySelector('select:enabled')) &&
          el.getAttribute("aria-busy")!=="true";
        if (mode==="query") {
          const results=document.getElementById(el?.getAttribute("aria-controls"));
          const hit=results?.querySelectorAll('[data-testid="palette-item"][data-group="result"]:not([aria-disabled="true"]) small');
          return el?.value==="a01probe" && results?.getAttribute("aria-busy")!=="true" &&
            [...(hit??[])].some(item=>item.textContent===note && visible(item));
        }
        if (mode==="grow" || mode==="shrink")
          return !!el && !!rail && (rail.getBoundingClientRect().width-width)*(mode==="grow"?1:-1)>0.1;
        return visible(el) && Number(getComputedStyle(el).opacity)>0;
      };
      if (matches() || (closing && !visible(target()))) throw new Error("already satisfied");
      let raf,at,feedback,prev,finish,click,dispatch,disappeared,closeFeedback,previousWidth;
      let stableFrames=0;
      const gaps = [];
      const done = new Promise(resolve=>finish=resolve);
      const eventType = key?"keydown":"pointerdown";
      const input = e=>{
        if (!e.isTrusted || (key && e.key.toLowerCase() !== key.toLowerCase()) || at!==undefined) return;
        at = e.timeStamp;
        request();
      };
      const pressed = e=>{if (e.isTrusted && click===undefined) click=e.timeStamp;};
      const changes = new MutationObserver(()=>{
        if (at===undefined || mode!=="dispatch") return;
        if (target() && dispatch===undefined) dispatch=performance.now();
        if (menu && !menu.isConnected && disappeared===undefined) disappeared=performance.now();
      });
      if (mode==="dispatch") changes.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["open"]});
      document.addEventListener(eventType,input,true);
      document.addEventListener("click",pressed,true);
      function cleanup() {
        changes.disconnect();
        document.removeEventListener(eventType,input,true);
        document.removeEventListener("click",pressed,true);
        cancelAnimationFrame(raf);
      }
      function request(){raf=requestAnimationFrame(frame);}
      function frame(t) {
        if (prev!==undefined) gaps.push(t-prev);
        prev=t;
        const settled = matches();
        const exiting = closing && (target()?.hasAttribute("data-closing") || target()?.getAttribute("aria-hidden")==="true");
        const choosing = mode==="dispatch" && (menu?.closest("[data-closing]") || !menu?.isConnected);
        if (choosing && closeFeedback===undefined) closeFeedback=performance.now();
        const typed = mode==="query" && !!target()?.value;
        const selected=moduleId && !!target();
        if (feedback===undefined && (settled || exiting || typed || selected ||
          (mode==="dispatch" && visible(target())))) feedback = performance.now();
        if (!settled) return request();
        if (mode==="grow" || mode==="shrink") {
          const end = rail.getBoundingClientRect().width;
          const active = [...target().getAnimations(),...rail.getAnimations()].some(a=>
            a.playState==="running" && a.effect?.getTiming().iterations!==Infinity);
          stableFrames=!active && Math.abs(end-previousWidth)<0.1 ? stableFrames+1 : 0;
          previousWidth=end;
          if (stableFrames<2) return request();
        }
        cleanup();
        finish({inputMs:at,feedbackMs:feedback-at,settledMs:performance.now()-at,frameGapsMs:gaps,
          railWidthPx:previousWidth,menuCloseFeedbackMs:closeFeedback!==undefined ? closeFeedback-at : null,
          clickToActionableMs:mode==="dispatch" && click!==undefined ? performance.now()-click : null,
          clickToDialogMs:dispatch!==undefined && click!==undefined?dispatch-click:null,
          dialogBeforeMenuRemoved:dispatch!==undefined && menu ? menu.isConnected || dispatch<disappeared : null});
      }
      return {done,cleanup};
    },{selector,key,closing,mode,moduleId,note,index:row.actions.indexOf(rec),trace:ctx.mode==="diagnostic"});
    const wall = now();
    await action();
    const result = await bounded(handle.evaluate(p=>p.done),10_000,label);
    const {inputMs,feedbackMs,settledMs,clickToDialogMs,dialogBeforeMenuRemoved,frameGapsMs} = result;
    check(Number.isFinite(feedbackMs) && feedbackMs>=0,"feedback-missing");
    if (mode==="dispatch") check(Number.isFinite(clickToDialogMs) && clickToDialogMs>=0 &&
      Number.isFinite(result.clickToActionableMs),"dialog-dispatch-missing");
    Object.assign(rec,{status:"success",inputMs,frameGapsMs,dialogBeforeMenuRemoved,railWidthPx:result.railWidthPx,
      metrics:{firstFeedbackMs:feedbackMs,settledMs,wallMs:now()-wall,...(mode==="dispatch"?{clickToDialogMs,clickToActionableMs:result.clickToActionableMs,menuCloseFeedbackMs:result.menuCloseFeedbackMs}:{}),
        ...(moduleId?{moduleVisibleMs:settledMs}:{}),...(mode==="query"?{hitVisibleMs:settledMs}:{})}});
  } catch (e) {
    Object.assign(rec,failure(e));
    throw e;
  } finally {
    if (handle) {
      await handle.evaluate(p=>p.cleanup()).catch(()=>{});
      await handle.dispose();
    }
  }
}

async function journey(ctx) {
  const {page} = ctx;
  const press = key=>()=>page.keyboard.press(key);
  const close = (label,sel)=>sample(ctx,label,press("Escape"),sel,{key:"Escape",closing:true});
  const click = testId=>()=>page.getByTestId(testId).click();
  const go = async (id,label="switch-"+id)=>{
    await sample(ctx,label,async()=>{
      await click("rail-module-"+id)();
      await page.getByTestId(id+"-module").waitFor();
    },'[data-testid="rail-module-'+id+'"][aria-current="page"]',{moduleId:id});
  };
  await sample(ctx,"rail-expand",click("workbench-nav-button"),'[data-rail="expanded"]',{mode:"grow"});
  await sample(ctx,"rail-collapse",click("workbench-nav-button"),'[data-rail="icons"]',{mode:"shrink"});
  await go("tasks");
  await go("settings");
  await go("home");
  const palette = '[data-testid="command-palette"]';
  await sample(ctx,"palette-open",click("search-toggle"),palette+' [role="combobox"]');
  const combo = page.getByRole("combobox",{name:"搜索模块、命令和内容"});
  await combo.waitFor();
  await sample(ctx,"palette-search",async()=>{
    await combo.pressSequentially("a01probe");
    await page.locator('[data-testid="palette-item"][data-group="result"] small').filter({hasText:/^A01Probe\.md$/}).first().waitFor();
  },palette+' [role="combobox"]',{key:"a",mode:"query"});
  await close("palette-close",palette);
  const panel = '[data-testid="notification-panel"]';
  await sample(ctx,"island-open",click("bell"),panel);
  await close("island-close",panel);
  await go("notes");
  // In a fresh profile "all" is already selected. Do not time a no-op.
  await page.getByTestId("notes-resource-tree").waitFor();
  const file = page.locator('[data-testid="notes-resource-tree"] [data-item-path="'+note+'"]');
  await sample(ctx,"open-editor",()=>file.click(),'[data-testid="markdown-editor"] .ProseMirror[contenteditable="true"]',{mode:"editor"});
  await editorReady(page);
  const menu = page.getByRole("menu",{name:"文件操作菜单",exact:true});
  const more = page.getByTestId("note-toolbar").getByRole("button",{name:"笔记操作",exact:true});
  await sample(ctx,"menu-open",()=>more.click(),'[role="menu"][aria-label="文件操作菜单"]');
  const move = page.getByRole("dialog",{name:"移动文件",exact:true});
  await sample(ctx,"menu-dispatch-open-dialog",async()=>{
    await menu.getByRole("menuitem",{name:"移动到文件夹",exact:true}).click();
    await move.getByRole("combobox",{name:"文件夹",exact:true}).waitFor();
  },"dialog[open]",{mode:"dispatch"});
  await sample(ctx,"dialog-close",press("Escape"),"dialog[open]",{key:"Escape",closing:true,mode:"move-close"});
  await move.waitFor({state:"hidden"});
  await go("home","return-home");
}

export async function interactions(ctx) {
  const {page,row} = ctx;
  row.stage = "interaction-setup";
  if (ctx.host==="web") await navigate(ctx);
  await ready(ctx);
  await checkVault(ctx);
  await verifyPlugins(ctx);
  await dashboard(ctx);
  await sleep(1500);
  check(await page.evaluate(()=>!document.hidden),"hidden-renderer");
  const {gaps,visible} = await bounded(page.evaluate(async()=>{
    const gaps = [];
    let prev;
    for (let i=0;i<16;i++) {
      const current = await new Promise(resolve=>requestAnimationFrame(resolve));
      if (i) gaps.push(current-prev);
      prev = current;
    }
    return {gaps,visible:document.visibilityState==="visible"};
  }),10_000,"frame-preflight");
  row.frames = {visible,rawMs:gaps,observedFrameMs:stats(gaps),deviceHz:ctx.hz,host:ctx.host};
  check(visible && gaps.length===15 && gaps.every(n=>n>0),"frame-coverage");
  let stopTrace,baseline;
  const mark=name=>page.evaluate(n=>{performance.mark("e13-"+n);},name);
  if (ctx.mode==="diagnostic") {
    baseline=now();
    ctx.stopMemory=sampleMemory(ctx,baseline);
    await sleep(4100);
    const cdp = await page.context().newCDPSession(page);
    stopTrace=await startTrace(cdp,"interaction");
    await mark("round");
  }
  const observer = await observe(page);
  const start = now();
  try {
    await journey(ctx);
    check(row.actions.every(a=>a.status==="success"),"incomplete-journey");
    row.metrics.roundWallMs = now()-start;
  } finally {
    const end=now();
    if (stopTrace) await mark("end");
    // Let the last trusted input reach presentation, then drain pending entries.
    await bounded(page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))),
      5000,"event-presentation");
    await sleep(500);
    row.round = await observer.evaluate(o=>o.finish());
    await observer.dispose();
    classifyRound(row);
    if (stopTrace) {
      row.trace=await stopTrace();
      await sleep(4100);
      ctx.memoryRanges={before:[baseline,start],actions:[start,end],after:[end,now()]};
    }
  }
  row.stage = "round-validation";
  if (row.trace) {
    traceOK(row.trace);
    check(row.trace.layoutPaintCovered,"layout-paint-coverage");
  }
  check(["measured","below-threshold"].includes(row.round.classification),"event-timing-"+row.round.classification);
}

function classifyRound(row) {
  const r=row.round, groups=new Map();
  for (const e of r.events) groups.set(e.id,Math.max(e.durationMs,groups.get(e.id)??0));
  r.byId=Object.fromEntries(groups);
  r.thresholdMs=16;
  r.feedback=stats(row.actions.map(a=>a.metrics.firstFeedbackMs));
  r.inpMs=null;
  // One activation per step except the eight separate letters typed in the palette.
  r.expectedInputs=sequence.length-1+"a01probe".length;
  if (!row.actions.every(a=>a.status==="success")) r.classification="operation-failed";
  else if (!r.supported) r.classification="unsupported";
  else if (!Number.isSafeInteger(r.interactionCount)) r.classification="count-unknown";
  else if (r.hidden || r.dropped || r.trusted!==r.expectedInputs || r.interactionCount!==r.trusted ||
      groups.size>r.interactionCount || r.interactionCount>=50 || r.events.some(e=>!Number.isFinite(e.durationMs)))
    r.classification="coverage-unknown";
  else if (!groups.size) {
    r.classification="below-threshold";
    r.upperExclusiveMs=r.thresholdMs;
  } else {
    r.classification="measured";
    r.inpMs=Math.max(...groups.values());
  }
}

// Nearest rank among all covered rounds. Never substitute zero or compute a
// percentile only over the uncensored tail. Unknown coverage blocks inference.
export function roundSummary(rows) {
  const values = rows.filter(r=>r.eligible && r.round?.classification==="measured").map(r=>r.round.inpMs).sort((a,b)=>a-b);
  const censored=rows.filter(r=>r.eligible && r.round?.classification==="below-threshold").length;
  const breakdown={};
  for (const row of rows) {
    const label=row.round?.classification ?? (row.actions?.some(a=>["failed","timeout"].includes(a.status))?"operation-failed":row.status);
    breakdown[label]=(breakdown[label]??0)+1;
  }
  const covered=values.length+censored;
  function quantile(p) {
    const rank=Math.ceil(covered*p);
    if (!rank || covered!==rows.length) return {ms:null,reason:"incomplete-rounds"};
    return rank<=censored ? {rank,ms:null,upperExclusiveMs:16} : {rank,ms:values[rank-censored-1]};
  }
  return {planned:rows.length,covered,censored,measured:values.length,excluded:rows.length-covered,breakdown,
    p50:quantile(.5),p95:quantile(.95)};
}
