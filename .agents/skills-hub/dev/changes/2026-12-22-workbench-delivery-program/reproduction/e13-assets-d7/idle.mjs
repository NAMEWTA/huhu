import { bounded, check, failure, now, sampleMemory, sleep, stats, tally } from "./common.mjs";
import { checkVault, navigate, ready, requestCapability, verifyPlugins } from "./hosts.mjs";
import { dashboard } from "./measure-e1.mjs";
import { observeStream, setupState } from "./states.mjs";

function category(name) {
  if (name==="bootstrap" || name==="session" || name.startsWith("access.")) return "session-or-revocation";
  if (/lease|renew/i.test(name)) return "lease";
  if (/heartbeat|ping/i.test(name)) return "heartbeat";
  if (/^mail[.]/.test(name)) return "mail";
  if (/oauth/i.test(name)) return "oauth";
  if (/reconnect|retry|recover|resync/i.test(name)) return "recovery";
  if (/^ssh[.]/.test(name)) return "ssh";
  if (/draft/i.test(name)) return "draft";
  return "unclassified";
}
function trackTraffic(ctx,start) {
  const {cdp,page,row,duration} = ctx;
  const data = row.traffic = {requests:[],sockets:[]};
  const pending = new Map(), connections = new Map();
  ctx.taskEvents=[];
  data.necessity="unassessed; group is descriptive only";
  data.unnecessaryPolls=null;
  data.requestScope="renderer API and fetch/xhr only; controller RPCs excluded";
  const elapsed = ()=>now()-start;
  function request(req) {
    const atMs = elapsed();
    if (atMs >= duration) return;
    const u = new URL(req.url());
    if (!u.pathname.startsWith("/api/") && !["fetch","xhr"].includes(req.resourceType())) return;
    const cap = requestCapability(req);
    const name = cap ?? ({"/api/v1/bootstrap":"bootstrap","/api/v1/session":"session","/api/v1/capabilities":"capabilities",
      "/api/v1/call":"unparsed-call","/api/v1/operations":"operations"}[u.pathname] ?? "other");
    const item = {atMs,name,method:req.method(),group:category(name),status:"running"};
    pending.set(req,item);
    data.requests.push(item);
  }
  function response(res) {
    const item=pending.get(res.request());
    if (item) Object.assign(item,{http:res.status(),headersMs:elapsed()});
  }
  async function finished(req) {
    const item=pending.get(req);
    if (!item || item.status!=="running") return;
    item.finishedMs=elapsed();
    try {
      const res=await req.response();
      const ok=res?.ok() && item.name!=="unparsed-call" && (!requestCapability(req) || (await res.json()).ok===true);
      if (item.status==="running") Object.assign(item,{status:ok?"success":"failed",endMs:elapsed()});
    } catch { if (item.status==="running") Object.assign(item,{status:"failed",endMs:elapsed()}); }
  }
  function failed(req) {
    const item=pending.get(req);
    if (item) Object.assign(item,{status:"failed",endMs:elapsed()});
  }
  function connection(e) {
    if (!connections.has(e.requestId)) connections.set(e.requestId,{connection:connections.size+1});
    return connections.get(e.requestId);
  }
  function socket(e,action) {
    const atMs=elapsed();
    if (atMs>=duration) return;
    const item={atMs,action,...connection(e)};
    data.sockets.push(item);
    return item;
  }
  const listeners = {
    webSocketCreated:e=>{
      const u=new URL(e.url);
      const eventStream=u.origin===ctx.eventOrigin && u.pathname==="/ws/events";
      Object.assign(connection(e),{eventStream,resumed:eventStream && /^\d+$/.test(u.searchParams.get("lastSeq")??"")});
      socket(e,"created");
    },
    webSocketHandshakeResponseReceived:e=>socket(e,e.response.status!==101?"handshake-error":
      connection(e).resumed?"resumed-101":"opened-101"),
    webSocketClosed:e=>socket(e,"closed"),
    webSocketFrameError:e=>socket(e,"frame-error"),
    webSocketFrameReceived:e=>{
      let taskId;
      let action = ({9:"ping",10:"pong",2:"binary-in"})[e.response.opcode] ?? "other-in";
      if (e.response.opcode===1) {
        try {
          const {type,vaultId,payload} = JSON.parse(e.response.payloadData);
          if (type==="entity.changed" && vaultId===ctx.vaultId && payload?.kind==="task" &&
            payload.op==="created" && connection(e).eventStream) taskId=payload.id;
          if (["hello","heartbeat","resync","ping","pong","entity.changed","vault.fileChanged","sync.statusChanged",
            "session.revoked","plugin.stateChanged","task.statusChanged"].includes(type)) action = type;
        } catch { /* non-JSON messages remain opaque */ }
      }
      const seen=socket(e,action);
      if (seen && taskId) ctx.taskEvents.push({id:taskId,connection:seen.connection,atMs:seen.atMs});
    },
    webSocketFrameSent:e=>socket(e,({9:"ping-out",10:"pong-out",2:"binary-out"})[e.response.opcode] ?? "other-out"),
  };
  for (const [name,fn] of Object.entries(listeners)) cdp.on("Network."+name,fn);
  page.on("request",request);
  page.on("response",response);
  page.on("requestfailed",failed);
  page.on("requestfinished",finished);
  return async()=>{
    page.off("request",request);
    for (const [name,fn] of Object.entries(listeners)) cdp.off("Network."+name,fn);
    try {
      const deadline=now()+5000;
      while (now()<deadline && data.requests.some(r=>r.status==="running")) await sleep(50);
      for (const item of data.requests) if (item.status==="running") item.status="unconfirmed";
    } finally {
      page.off("response",response);
      page.off("requestfailed",failed);
      page.off("requestfinished",finished);
      data.byName = tally(data.requests.map(r=>r.name));
      data.byGroup = tally(data.requests.map(r=>r.group));
      data.byResult = tally(data.requests.map(r=>r.status));
      data.byFrame = tally(data.sockets.map(r=>r.action));
      data.repeated = {};
      for (const [name,n] of Object.entries(data.byName)) {
        if (n<2) continue;
        const times = data.requests.filter(r=>r.name===name).map(r=>r.atMs);
        data.repeated[name] = {n,gapsMs:stats(times.slice(1).map((v,i)=>v-times[i]))};
      }
      row.metrics.requests = data.requests.length;
      row.metrics.socketEvents = data.sockets.length;
    }
  };
}

// Browser timeline events are observed wake-up proxies. Do not equate them with OS wakeups.
async function traceWakes(ctx) {
  const {cdp,page,row,duration} = ctx;
  const threads = new Set(), raw = [];
  let origin,stop,thread,endThread,sentinel;
  const collect = ({value})=>{
    for (const e of value) {
      const key = e.pid+":"+e.tid;
      if (e.name==="thread_name" && e.args?.name==="CrRendererMain") threads.add(key);
      if (e.name==="a01-idle-start") {origin=e.ts;thread=key;}
      if (e.name==="a01-idle-end") {stop=e.ts;endThread=key;}
      if (e.name==="a01-after-window-timer" && e.ph!=="E") sentinel=e.ts;
      if (["TimerFire","FireAnimationFrame","FireIdleCallback"].includes(e.name) && ["X","B"].includes(e.ph))
        raw.push({key,ts:e.ts,name:e.name,id:e.args?.data?.timerId});
    }
  };
  cdp.on("Tracing.dataCollected",collect);
  await cdp.send("Tracing.start",{categories:"devtools.timeline,blink.user_timing",transferMode:"ReportEvents"});
  const sent=now();
  await page.evaluate(()=>{performance.mark("a01-idle-start");});
  ctx.traceStartBounds=[sent,now()];
  return async()=>{
    // A timer outside the measurement interval distinguishes a truly quiet
    // renderer from an unavailable devtools.timeline stream.
    await bounded(page.evaluate(async()=>{
      performance.mark("a01-idle-end");
      await new Promise(resolve=>setTimeout(()=>{performance.mark("a01-after-window-timer");resolve();},10));
    }),5000,"wake-control");
    const end = new Promise(resolve=>cdp.once("Tracing.tracingComplete",resolve));
    await cdp.send("Tracing.end");
    const info = await bounded(end,30_000,"trace-complete");
    cdp.off("Tracing.dataCollected",collect);
    const samples = raw.filter(e=>e.key===thread && e.ts>=origin && e.ts<origin+duration*1000)
      .map(e=>({atMs:(e.ts-origin)/1000,kind:e.name,id:Number.isSafeInteger(e.id)?e.id:undefined})).sort((a,b)=>a.atMs-b.atMs);
    const traceSpanMs = (stop-origin)/1000;
    const timerControl=raw.some(e=>e.key===thread && e.name==="TimerFire" && e.ts>=stop && e.ts<=sentinel);
    row.wakes = {traceSpanMs,timerControl,mainThreads:threads.size,dataLoss:!!info.dataLossOccurred,
      counts:tally(samples.map(e=>e.kind)),timerFirings:tally(samples.filter(e=>e.kind==="TimerFire").map(e=>e.id??"unknown")),samples};
    check(timerControl && threads.has(thread) && thread===endThread && traceSpanMs>=duration && !info.dataLossOccurred, "incomplete-wake-trace");
    row.metrics.timerFires = row.wakes.counts.TimerFire ?? 0;
    row.metrics.frameCallbacks = row.wakes.counts.FireAnimationFrame ?? 0;
  };
}

export async function idle(ctx) {
  const {row,page,duration} = ctx;
  row.stage = "observe-network";
  ctx.cdp = await page.context().newCDPSession(page);
  await ctx.cdp.send("Network.enable");
  if (ctx.host==="web") await navigate(ctx);
  await ready(ctx);
  await checkVault(ctx);
  await verifyPlugins(ctx);
  await dashboard(ctx);
  await sleep(2000);
  row.stage = "prepare-"+ctx.scenario;
  const state = await setupState(ctx);
  if (ctx.scenario !== "plan_due") await sleep(1200);
  ctx.stream=await observeStream(ctx);
  const visibility=await page.evaluateHandle(()=>{
    let hidden=document.hidden;
    const record=()=>{hidden ||= document.hidden;};
    document.addEventListener("visibilitychange",record);
    return {finish(){
      document.removeEventListener("visibilitychange",record);
      return !hidden && !document.hidden;
    }};
  });
  const origin = await page.evaluate(()=>performance.timeOrigin);
  ctx.checkpoint();
  row.stage = "wake-trace";
  const stopTrace = await traceWakes(ctx);
  const start = {mono:now(),wall:Date.now()};
  row.stage = "sampling";
  row.window = {requestedMs:duration,startedAt:new Date(start.wall).toISOString(),
    traceStartRelativeBoundsMs:ctx.traceStartBounds.map(t=>t-start.mono)};
  const stopNetwork = trackTraffic(ctx,start.mono);
  const stopMemory = ctx.stopMemory = sampleMemory(ctx,start.mono,duration);
  // Even a failed transition yields a bounded raw window; never turn the rest into idle success.
  const transition = Promise.resolve().then(()=>state.during?.(start)).catch(e=>{row.transitionError=failure(e);});
  while (now()-start.mono < duration) await sleep(Math.ceil(duration-(now()-start.mono)));
  row.window.observedMs = now()-start.mono;
  row.stage = "drain";
  const drains = await Promise.allSettled([stopNetwork(),stopMemory(),stopTrace(),transition]);
  ctx.stopMemory=null;
  row.drainErrors = drains.flatMap((r,i)=>r.status==="rejected"?[{part:["traffic","memory","trace","transition"][i],...failure(r.reason)}]:[]);
  ctx.checkpoint();
  row.stage = "verify-"+ctx.scenario;
  check(origin === await page.evaluate(()=>performance.timeOrigin),"document-changed");
  row.window.visibleThroughout=await visibility.evaluate(v=>v.finish());
  await visibility.dispose();
  check(row.window.visibleThroughout,"hidden-window");
  await ctx.stream.verify();
  await checkVault(ctx);
  if (row.transitionError) check(false,row.transitionError.reason);
  await state.after(start);
  check(!row.drainErrors.length,row.drainErrors[0]?.reason ?? "drain-error");
  check(row.window.observedMs>=duration && row.window.observedMs<duration+1000,"window-overrun");
  const frames=row.traffic.byFrame;
  if (ctx.scenario!=="disconnect_reconnect") check(!frames.closed && !row.traffic.sockets.some(e=>
    e.eventStream && e.action==="created"),"unexpected-stream-interruption");
  else check((frames.closed??0)<=1 && !row.traffic.sockets.some(e=>
    e.action==="closed" && e.atMs<row.proof.closeRequestMs),"unrelated-close");
  check(!row.traffic.byResult.unconfirmed,"response-drain-timeout");
  check(!row.traffic.byResult.failed && !row.traffic.byResult.running && !frames["handshake-error"] &&
    !frames["frame-error"],"network-error-or-unconfirmed");
}
