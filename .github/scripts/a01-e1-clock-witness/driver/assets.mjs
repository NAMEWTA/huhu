import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { bounded, check, failure, hash, now, sampleMemory, sleep, stats, timeout } from "./common.mjs";
import { firstAction } from "./measure-e1.mjs";
import { checkVault, editorReady, navigate, ready, saveAndRead, typeEdit, verifyPlugins } from "./hosts.mjs";
import { rendererBuild } from "./renderer-build.mjs";
import { startTrace, traceOK } from "./trace.mjs";
import { retainedOriginalBody, workerFinish } from "./worker-response.mjs";
import { captureResourceTrace, originalClockWitness, requestClock } from "./original-worker-clock.mjs";

const ext = file => /\.m?js$/i.test(file) ? "js" : /\.css$/i.test(file) ? "css" :
  /\.(?:woff2?|ttf|otf)$/i.test(file) ? "font" : null;
function assetKey(url, ctx) {
  const u = new URL(url);
  if (ctx.host === "web" ? u.origin!==ctx.origin : u.protocol!=="huhu-app:" || u.host!=="workbench") return;
  const key = u.pathname.slice(1);
  if (/^(?:[\w.-]+\/)*[\w.-]+$/.test(key) && !key.split("/").includes("..")) return key;
}
function classify(type,mime,url) {
  const m = (mime ?? "").split(";")[0].toLowerCase();
  if (type==="Font" || /^font\/|^application\/(?:font-|x-font|vnd.ms-fontobject)/.test(m)) return "font";
  if (type==="Script" || /(?:java|ecma)script$/.test(m)) return "js";
  if (type==="Stylesheet" || m==="text/css") return "css";
  return ext(new URL(url).pathname);
}

// Only infer ownership from the optional build graph, never from a chunk's spelling.
// Unattributed bytes remain unknown, including plugins in the former monolithic entry.
function graph(dir,choices) {
  const f = path.join(dir,".vite/manifest.json");
  const owners = new Map();
  if (existsSync(f)) {
    const manifest = JSON.parse(readFileSync(f,"utf8"));
    for (const [key,node] of Object.entries(manifest)) {
      const id = (node.src ?? key).match(/(?:^|\/)plugins\/([\w-]+)\//)?.[1];
      if (!(node.isEntry || node.isDynamicEntry)) continue;
      const visited = new Set();
      function visit(k) {
        if (visited.has(k) || !manifest[k]) return;
        visited.add(k);
        const n = manifest[k];
        for (const file of [n.file,...(n.css ?? [])]) {
          if (!owners.has(file)) owners.set(file,new Set());
          owners.get(file).add(id ?? "shell");
        }
        for (const imp of n.imports ?? []) visit(imp);
      }
      visit(key);
    }
  }
  return key=>{
    const group = owners.get(key);
    if (group?.size > 1) return "shared";
    const owner = group?.values().next().value;
    if (owner && Object.hasOwn(choices,owner)) return choices[owner] ? "enabledOnly" : "disabledOnly";
    return "unattributed";
  };
}
const sum = (rows,key)=>rows.reduce((s,row)=>s+row[key],0);
function totals(rows) {
  const js = rows.filter(r=>r.kind==="js");
  const css = rows.filter(r=>r.kind==="css");
  const fonts = rows.filter(r=>r.kind==="font");
  const ownership = {};
  const unknown = [...js,...css].some(r=>r.group==="unattributed");
  for (const group of ["disabledOnly","enabledOnly","shared","unattributed"]) {
    const files = [...js,...css].filter(r=>r.group===group);
    ownership[group] = unknown && !files.length ? null :
      {files:files.length,rawBytes:sum(files,"rawBytes"),jsGzipBytes:sum(files.filter(r=>r.kind==="js"),"gzipBytes")};
  }
  const amount = read=>rows.every(r=>Number.isFinite(read(r)))?rows.reduce((n,r)=>n+read(r),0):null;
  return {
    cdpEncodedBytes:amount(r=>r.cdpEncodedBytes),transferBytes:amount(r=>r.timing?.transfer),
    encodedBodyBytes:amount(r=>r.timing?.encoded),decodedBodyBytes:amount(r=>r.timing?.decoded),
    requests:rows.length, jsRawBytes:sum(js,"rawBytes"),jsGzipBytes:sum(js,"gzipBytes"),cssRawBytes:sum(css,"rawBytes"),
    fontBytes:sum(fonts,"rawBytes"),fontRequests:fonts.length,fontLoadMs:stats(fonts.map(r=>r.durationMs)),
    ownership,ownershipComplete:!unknown,
  };
}
// Read only retained bytes of the exact observed page request after sealing the
// measurement window. No second network request, interception or source fallback.
async function sealedWorkerResponse(cdp,requestId,expected) {
  const audit={status:"unavailable",attempts:[],rawBytes:null,sha256:null};
  for(const method of ["Network.getResponseBody","Network.streamResourceContent"]){
    const attempt={method,status:"unavailable"};
    audit.attempts.push(attempt);
    try {
      const r=await bounded(cdp.send(method,{requestId}),2500,"sealed-worker-response");
      const streamed=method==="Network.streamResourceContent";
      const value=streamed?r.bufferedData:r.body;
      if(typeof value!=="string" || !value.length){attempt.status="empty";continue;}
      const body=Buffer.from(value,(streamed || r.base64Encoded)?"base64":"utf8");
      audit.rawBytes=body.length;
      audit.sha256=hash(body);
      audit.status=body.equals(expected)?"matched":"mismatch";
      attempt.status=audit.status==="matched"?"matched":body.length===expected.length?"content-mismatch":"size-mismatch";
      break;
    }catch(error){
      const message=String(error?.message ?? "");
      attempt.status=message.includes("sealed-worker-response-timeout")?"timeout":
        /no (resource|data)|evicted|not found for resource/i.test(message)?"not-retained":
        /method not found|wasn't found|not supported/i.test(message)?"method-unavailable":"protocol-error";
    }
  }
  return audit;
}

export async function assets(ctx) {
  const {page,row,scenario,host} = ctx;
  const dir = host==="web" ? ctx.web : path.join(ctx.desktop,"out/renderer");
  const owner = graph(dir,row.plugins ?? {});
  const build = rendererBuild(dir,host,existsSync(path.join(ctx.root,"packages/contracts/src/renderer-assets.ts")));
  if (host==="desktop") {
    // Playwright attaches to the first BrowserWindow after navigation has already begun.
    // Arm CDP before a separate measured navigation on this warm engine.
    if (scenario === "home") await ready(ctx);
    else await page.getByTestId("vault-open").waitFor({timeout});
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable",{maxTotalBufferSize:128*1024*1024,maxResourceBufferSize:32*1024*1024});
  await cdp.send("Network.setCacheDisabled",{cacheDisabled:true});
  const assets = row.assets = {requests:[],cacheDisabled:true,
    navigation:host==="web"?"fresh-headless-context":"renderer-reload-warm-main",tailMs:3000};
  const requests = new Map();
  const resourceTrace=captureResourceTrace();
  // A worker bootstrap can leave the page loader before its response. Only admit
  // a one-to-one same-origin match with a live dedicated worker and Resource Timing.
  const workers = new Map();
  const onWorker = worker => {
    if (!recording) return;
    const url = worker.url();
    if (!url || !assetKey(url,ctx)) return;
    const list = workers.get(url) ?? [];
    worker.on("close",()=>closed.add(worker)); list.push(worker);
    workers.set(url,list);
  };
  page.on("worker",onWorker);
  let recording=false, start, navigationUs, loginUs, doc, documentId, timing;
  // D5. Observe only the existing request. Never pause a worker or replay a URL.
  const childCDP=await page.context().newCDPSession(page);
  const targets=new Map(), pending=new Map(), seen=new Map(), closed=new Set();
  const detail=assets.workerObservation={attached:0,errors:0,bodyUnavailable:0,protocolErrors:[],workerTrace:"unmeasured"};
  let seq=0;
  const observe=(sessionId,method,params,accept)=>{
    const id=++seq;
    pending.set(id,{sessionId,method,accept});
    childCDP.send("Target.sendMessageToTarget",{sessionId,message:JSON.stringify({id,method,params})})
      .catch(()=>{pending.delete(id);detail.errors++});
  };
  childCDP.on("Target.attachedToTarget",({sessionId,targetInfo:t})=>{
    if(t.type!=="worker" || !recording) return;
    const data={id:t.targetId,url:t.url,sessionId,events:[],cached:false};
    targets.set(sessionId,data);
    detail.attached++;
    observe(sessionId,"Network.enable",{maxTotalBufferSize:4194304,maxResourceBufferSize:1048576},()=>data.enabled=true);
  });
  childCDP.on("Target.detachedFromTarget",({sessionId})=>{
    const item=targets.get(sessionId); if(item) item.closed=true;
  });
  childCDP.on("Target.receivedMessageFromTarget",({sessionId,message})=>{
    const data=targets.get(sessionId);
    if(!data) return;
    const {method,params:p,id,result,error}=JSON.parse(message);
    if(id){
      const call=pending.get(id);
      pending.delete(id);
      if(error || !call || call.sessionId!==sessionId){
        detail.errors++;
        // Only a paired CDP resource-unavailable error can be separate from the
        // observation channel. Never equate missing bytes with matching bytes.
        const paired=call?.sessionId===sessionId;
        const unavailable=paired && call.method==="Network.getResponseBody" && error?.code===-32000 &&
          /No resource with given identifier found|No data found for resource|Request content was evicted/i.test(error.message);
        detail.protocolErrors.push({paired,method:call?.method,code:error?.code,bodyUnavailable:!!unavailable});
        if(unavailable){
          detail.bodyUnavailable++;
          data.bodyUnavailable=(data.bodyUnavailable ?? 0)+1;
        }
      }
      else call.accept(result);
      return;
    }
    if(!recording || !method.startsWith("Network.") || !p.requestId) return;
    data.events.push({method:method.slice(8),bootstrap:p.requestId===data.id});
    if(p.requestId!==data.id) return;
    if(method==="Network.requestWillBeSent") {
      data.start=p.timestamp*1e6;
      data.startURL=p.request.url;
      if(p.redirectResponse) data.redirected=true;
    }
    if(method==="Network.requestServedFromCache") data.cached=true;
    if(method==="Network.responseReceived"){
      data.status=p.response.status;data.responseURL=p.response.url;
      if(p.response.fromDiskCache || p.response.fromServiceWorker || p.response.fromPrefetchCache) data.cached=true;
    }
    if(method==="Network.loadingFailed") data.failed=true;
    if(method==="Network.loadingFinished"){
      data.end=p.timestamp*1e6;
      data.encoded=p.encodedDataLength;
      observe(sessionId,"Network.getResponseBody",{requestId:p.requestId},r=>{
        const bytes=Buffer.from(r.body,r.base64Encoded?"base64":"utf8");
        data.bytes=bytes.length;
        data.bootstrapBytes=bytes;
      });
    }
  });
  const sourceAfterWindow=async (target,file,fullURL)=>{
    const audit={scope:"parsed-source-after-window",execution:null,networkBody:null,networkMs:null,dependencyCoverage:null,
      sourceMatch:false,unique:false,external:false};
    const scripts=[],contexts=new Set();
    let resets=0;
    const receive=({sessionId,message})=>{
      if(sessionId!==target.sessionId)return;
      const {method,params:p}=JSON.parse(message);
      if(method==="Runtime.executionContextCreated")contexts.add(p.context.id);
      if(method==="Runtime.executionContextsCleared"||method==="Runtime.executionContextDestroyed")resets++;
      if((method==="Debugger.scriptParsed"||method==="Debugger.scriptFailedToParse") && p.url===fullURL)
        scripts.push({...p,success:method==="Debugger.scriptParsed"});
    };
    childCDP.on("Target.receivedMessageFromTarget",receive);
    const call=(method,params={})=>bounded(new Promise(resolve=>observe(target.sessionId,method,params,resolve)),2500,"post-window-debugger");
    try{
      await call("Runtime.enable");
      await call("Debugger.enable");
      const first=scripts[0];
      audit.scripts=scripts.length;
      audit.contexts=contexts.size;
      if(scripts.length!==1 || !first?.scriptId || !first.success)return audit;
      audit.external=first.startLine===0 && first.startColumn===0 && first.isModule===true && !first.hasSourceURL &&
        !first.isLiveEdit && !first.isWasm && first.scriptLanguage==="JavaScript";
      audit.isModule=first.isModule;
      audit.context=contexts.has(first.executionContextId);
      const {scriptSource}=await call("Debugger.getScriptSource",{scriptId:first.scriptId});
      const data=Buffer.from(scriptSource,"utf8");
      audit.sourceBytes=data.length;
      audit.sourceHash=hash(data);
      audit.unique=scripts.length===1 && contexts.size===1 && !resets && !target.closed;
      audit.sourceMatch=data.equals(file);
      if(audit.context && audit.external && audit.unique && audit.sourceMatch)audit.gzipBytes=gzipSync(data,{level:9}).length;
    } catch{audit.readError=true;}
    finally{childCDP.off("Target.receivedMessageFromTarget",receive);}
    return audit;
  };

  const requestRedirects=new Set(); let sealed=false;
  const pw=(request)=>{
    if(!recording) return;
    if(!seen.has(request))seen.set(request,{url:request.url(),type:request.resourceType(),redirected:!!request.redirectedFrom()});
    return seen.get(request);
  };
  page.on("request",r=>{const e=pw(r); if(e){if(e.started)e.duplicate=true;e.started=true}});
  page.on("response",response=>{
    const e=pw(response.request()); if(!e)return;
    if(e.status!==undefined)e.duplicate=true;
    e.status=response.status();
    e.fromSW=response.fromServiceWorker();
  });
  page.on("requestfinished",r=>{const e=pw(r); if(e){
    if(e.finished)e.duplicate=true;
    else e.originalAtFinish=requestClock(r); // Browser request timing, NOT callback arrival.
    e.finished=true;e.successor=!!r.redirectedTo();e.finishedBeforeWindowSeal=!sealed;
  }});
  page.on("requestfailed",r=>{const e=pw(r); if(e)e.failed=true});
  if(host==="web")await childCDP.send("Target.setAutoAttach",{autoAttach:true,waitForDebuggerOnStart:false,flatten:false,filter:[{type:"worker",exclude:false},{exclude:true}]});

  cdp.on("Network.requestWillBeSent",e=>{
    if (!recording) return;
    if(e.redirectResponse || requests.has(e.requestId))requestRedirects.add(e.requestId);
    const url = e.request.url;
    const q = {url,frame:e.frameId,loader:e.loaderId,type:e.type,t:e.timestamp*1e6,
      redirected:!!e.redirectResponse,method:e.request.method};
    requests.set(e.requestId,q);
  });
  cdp.on("Network.responseReceived",e=>{
    const q=requests.get(e.requestId);
    if (q) Object.assign(q,{type:e.type,mime:e.response.mimeType,statusCode:e.response.status,
      cached:q.cached || !!(e.response.fromDiskCache || e.response.fromServiceWorker || e.response.fromPrefetchCache)});
  });
  cdp.on("Network.requestServedFromCache",e=>{
    const q=requests.get(e.requestId);
    if (q) q.cached=true;
  });
  cdp.on("Network.loadingFinished",e=>{
    const q=requests.get(e.requestId);
    if (q) Object.assign(q,{end:e.timestamp*1e6,cdpEncodedBytes:e.encodedDataLength});
  });
  cdp.on("Network.loadingFailed",e=>{
    const q=requests.get(e.requestId);
    if (q) q.failed=true;
  });
  await page.addInitScript(()=>{
    if (window!==window.top) return;
    performance.mark("e13-document");
    performance.setResourceTimingBufferSize(5000);
    const witness={available:false,overflow:false,rows:[],observer:null};
    const keep=entries=>{
      for(const x of entries){
        try{
          const u=new URL(x.name);
          if(u.origin!==location.origin||!u.pathname.endsWith(".js"))continue;
          if(witness.rows.length>=5000){witness.overflow=true;continue;}
          witness.rows.push({url:x.name,start:x.startTime,responseStart:x.responseStart,responseEnd:x.responseEnd,
            duration:x.duration,transfer:x.transferSize,decoded:x.decodedBodySize,encoded:x.encodedBodySize,rtStatus:x.responseStatus});
        }catch{/* not a resource for the ordinary same-origin fixture */}
      }
    };
    try{
      witness.observer=new PerformanceObserver(list=>keep(list.getEntries()));
      witness.observer.observe({type:"resource",buffered:true});witness.available=true;
    }catch{/* unavailable is explicit */}
    witness.drain=()=>{if(witness.observer){keep(witness.observer.takeRecords());witness.observer.disconnect();}};
    Object.defineProperty(window,Symbol.for("huhu.e1.original-worker-clock.v1"),{value:witness,configurable:true});
    performance.addEventListener("resourcetimingbufferfull",()=>performance.mark("e13-rt-full"));
    for (const event of ["loading","loadingdone","loadingerror"])
      document.fonts.addEventListener(event,loaded=>{
        performance.mark("e13-font-"+event);
        if (event==="loadingdone") {
          const count=(loaded.fontfaces??[]).filter(f=>f.family.replace(/^['"]|['"]$/g,"").trim()==="Noto Sans SC Variable" &&
            f.status==="loaded").length;
          if (count) performance.mark("e13-noto-loaded",{detail:{count}});
        }
      });
    window.addEventListener("load",()=>{
      void document.fonts.ready.then(()=>performance.mark("e13-font-ready-after-load"));
    },{once:true});
  });
  const mark = name=>page.evaluate(n=>{performance.mark("e13-"+n);},name);
  const stop = await startTrace(cdp,"assets",e=>resourceTrace.observe(e));
  if (ctx.mode==="diagnostic") ctx.stopMemory=sampleMemory(ctx,now());
  try {
    row.stage="asset-navigation";
    ctx.nativeCustody?.arm();
    recording=true;
    start=now();
    if (host==="web") await navigate(ctx);
    else await page.reload({waitUntil:"domcontentloaded"});
    const {frameTree:{frame}} = await cdp.send("Page.getFrameTree");
    const target = q=>q.frame===frame.id && q.loader===frame.loaderId;
    const docs=[...requests.entries()].filter(([,q])=>q.type==="Document" && target(q));
    check(docs.length===1 && !!frame.loaderId,"ambiguous-navigation");
    [documentId,doc]=docs[0];
    navigationUs=doc.t;
    const {available,confirmed} = await firstAction(ctx,scenario,mark);
    row.metrics.readyMs = available-start;
    row.metrics.firstEffectiveActionMs = confirmed-start;
    row.metrics.actionMs = confirmed-available;
    if (scenario==="login") {
      const posts = [...requests.values()].filter(q=>target(q) && q.method==="POST" &&
        new URL(q.url).pathname==="/api/v1/session");
      check(posts.length===1 && posts[0].statusCode===204,"login-boundary");
      loginUs=posts[0].t;
    }
    row.stage="asset-tail";
    await sleep(assets.tailMs);
    await page.waitForLoadState("load",{timeout:20_000});
    sealed=true;
    ctx.nativeCustody?.seal();
    timing = await bounded(page.evaluate(async()=>{
      await document.fonts.ready;
      performance.mark("e13-end");
      const witness=window[Symbol.for("huhu.e1.original-worker-clock.v1")];
      witness?.drain();
      return {
        clockResourceObserver:witness?{available:witness.available,overflow:witness.overflow,rows:witness.rows}:null,
        origin:performance.timeOrigin,end:performance.getEntriesByName("e13-end")[0].startTime,entries:performance.getEntriesByType("resource").map(e=>({url:e.name,initiator:e.initiatorType,
          mime:e.contentType,responseStart:e.responseStart,responseEnd:e.responseEnd,delivery:e.deliveryType??null,rtStatus:e.responseStatus,start:e.startTime,duration:e.duration,transfer:e.transferSize,
          decoded:e.decodedBodySize,encoded:e.encodedBodySize})),
        overflow:!!performance.getEntriesByName("e13-rt-full").length,
        fonts:[...document.fonts].reduce((c,f)=>{c[f.status]=(c[f.status]??0)+1;return c;},{}),
        notoFaces:[...document.fonts].filter(f=>f.family.replace(/^['"]|['"]$/g,"").trim()==="Noto Sans SC Variable")
          .reduce((c,f)=>{c[f.status]=(c[f.status]??0)+1;return c;},{}),
        fontTimeline:performance.getEntriesByType("mark").filter(e=>e.name.startsWith("e13-font-"))
          .map(e=>({kind:e.name.slice(9),navMs:e.startTime})),
        notoLoadedEvents:performance.getEntriesByName("e13-noto-loaded").map(m=>({navMs:m.startTime,count:m.detail.count})),
        notesReadyMarkMs:performance.getEntriesByName("e13-ready")[0]?.startTime??null,
        domInteractive:performance.getEntriesByType("navigation")[0]?.domInteractive,
        fontReadyCheckMs:performance.now(),
      };
    }),20_000,"fonts-ready");
    ctx.memoryRanges={entry:[start,available],action:[available,confirmed],tail:[confirmed,now()]};
  } finally {
    recording=false;
    page.off('worker',onWorker);
    // Retain sanitized observations even on navigation/action failure.
    assets.network=[...requests.values()].map(q=>({
      type:q.type,kind:classify(q.type,q.mime,q.url),sameDocument:!!doc && q.frame===doc.frame && q.loader===doc.loader,
      startMs:doc?(q.t-doc.t)/1000:null,status:q.statusCode,finished:Number.isFinite(q.end),failed:!!q.failed,
    }));
    assets.trace=await stop({navigationUs,loginUs});
  }
  if(ctx.stopMemory){const stopRSS=ctx.stopMemory; ctx.stopMemory=null; await stopRSS();}
  row.stage="asset-accounting";
  const trace=assets.trace;
  assets.fontFaces=timing.fonts;
  assets.notoFaces=timing.notoFaces; // Actual FontFace status, not a promise of glyph selection.
  assets.notoLoadedEvents=timing.notoLoadedEvents;
  assets.readyMarkNavMs=timing.notesReadyMarkMs;
  assets.rendererBuild={layout:build.layout,entry:build.entry,manifestSha256:build.manifestSha256};
  assets.fontTimeline=timing.fontTimeline;
  assets.fontReadyCheckMs=timing.fontReadyCheckMs;
  assets.domInteractiveMs=timing.domInteractive;
  const matched = new Set();
  const coverage=assets.coverage={unmatchedTiming:0,missingTiming:0,unscoped:0,overflow:timing.overflow,
    unknownFonts:0,redirects:0,weakBodies:0,resourceTimingEntries:timing.entries.length};
  coverage.offDocument=[];
  coverage.workerBootstraps=0;
  traceOK(trace);
  for (const [requestId,q] of requests) {
    const kind=classify(q.type,q.mime,q.url);
    const startMs=(q.t-navigationUs)/1000;
    if (!kind || startMs<0 || startMs>=trace.all.endMs) continue;
    const key=assetKey(q.url,ctx);
    if (q.frame!==doc.frame || q.loader!==doc.loader) {
      const associated=workers.get(q.url) ?? [];
      const entries=timing.entries.filter(e=>e.url===q.url && !matched.has(e));
      const only=entries.length===1 && entries[0];
      const expected=key ? build.asset(key) : null;
      const observation={kind,sameFrame:q.frame===doc.frame,noLoader:!q.loader,method:q.method,
        key:key?hash(key).slice(0,16):null,workerEvents:associated.length,entries:entries.length,
        initiator:only?.initiator,status:only?.rtStatus,decoded:only?.decoded,cdpStatus:q.statusCode,
        buildBytes:expected?.bytes.length,projection:expected?.projection??null};
      coverage.offDocument.push(observation);
      const raw=timing.entries.filter(e=>e.url===q.url);
      const times=raw.map(({url,mime,...r})=>r);
      const byUrl=[...requests.values()].filter(v=>v.url===q.url);
      const sameRequests=[...seen].filter(([,e])=>e.url===q.url);
      const clients=sameRequests.map(([, {url,...x}])=>x);
      const children=[...targets.values()].filter(v=>v.url===q.url || v.id===requestId || v.responseURL===q.url);
      const child=children.length===1 && children[0];
      const facts={web:host==="web",js:kind==="js",file:!!key,uniqueWorker:associated.length===1,uniqueTiming:!!only,
        get:q.method==="GET",ok:!q.failed,network:!q.cached,direct:!q.redirected,noEnd:!q.end,
        parentStatus:!q.statusCode || q.statusCode===200,rtStatus:only?.rtStatus===200,transferred:only?.transfer>0,
        sameLength:!!only && only.decoded===observation.buildBytes,nonEmpty:only?.decoded>0,
        positiveDuration:only?.duration>0,d4Window:startMs+only?.duration<=trace.all.endMs,unique:byUrl.length===1};
      Object.assign(observation,{startMs,d4:facts,d4Failed:Object.keys(facts).filter(k=>!facts[k]),times,clients,
        cdpStartCount:byUrl.length,rtEndMark:timing.end,traceEnd:trace.all.endMs,parentEnd:q.end?(q.end-navigationUs)/1000:null,
        childCount:children.length,child:child?{enabled:!!child.enabled,id:child.id===requestId,targetURL:child.url===q.url,responseURL:child.responseURL===q.url,
          cached:child.cached,redirected:!!child.redirected,closed:!!child.closed,failed:!!child.failed,status:child.status,
          events:child.events,endMs:(child.end-navigationUs)/1000,bytes:child.bytes,encoded:child.encoded}:null});
      observation.liveState=associated.length!==1?"ambiguous":closed.has(associated[0])?"closed":"evaluate";
      if(observation.liveState==="evaluate"){
        try {
          const live=await bounded(associated[0].evaluate(()=>({url:self.location.href,
            entries:performance.getEntriesByType("resource").length,timeOrigin:performance.timeOrigin})),1800,"worker-live");
          observation.liveState=live.url===q.url?"matched":"different";
          observation.workerTimingEntries=live.entries;
          observation.workerOriginOffset=live.timeOrigin-timing.origin;
        }catch{observation.liveState=closed.has(associated[0])?"closed":"evaluation-failed";}
      }
      observation.liveAtEnd=observation.liveState==="matched";
      const bytes=expected?.bytes.length ? expected.bytes:null;
      observation.bodyMatch=bytes && child?.bootstrapBytes?child.bootstrapBytes.equals(bytes):null; if(child)delete child.bootstrapBytes;
      const observed=clients.length===1 && clients[0];
      const sufficient=Object.entries(facts).every(([k,v])=>["noEnd","positiveDuration","d4Window"].includes(k)||v) &&
        observation.sameFrame && observation.noLoader && observation.liveAtEnd && observation.bodyMatch &&
        child.id===requestId && child.url===q.url && child.responseURL===q.url && child.enabled && !child.closed &&
        child.status===200 && !child.failed && !child.redirected && !child.cached && child.end>=q.t &&
        (child.end-navigationUs)/1000<=trace.all.endMs && only.responseEnd>=0 && only.responseEnd<=timing.end &&
        observation.workerTimingEntries===0 && !child.events.some(e=>!e.bootstrap) &&
        !detail.errors && !pending.size && observed?.finished && observed.started && observed.status===200 && !observed.failed && !observed.redirected && !observed.fromSW;
      const exact=Object.entries(facts).every(([k,v])=>["noEnd","positiveDuration","d4Window"].includes(k)||v);
      const sourceChannel=()=>!detail.errors || (detail.errors===1 && detail.bodyUnavailable===1);
      observation.sourceChannel=sourceChannel();
      observation.pending=pending.size;
      let browserBodyMatch=false;
      if (exact && observation.sameFrame && observation.noLoader && observation.liveAtEnd && raw.length===1 &&
          children.length===1 && child.id===requestId && child.url===q.url && !child.failed && !child.redirected &&
          !child.closed && child.enabled && !child.cached && !requestRedirects.has(requestId) &&
          !child.events.some(x=>!x.bootstrap) && sourceChannel() && !pending.size && clients.length===1 &&
          observed.started && observed.finished && observed.finishedBeforeWindowSeal && observed.status===200 &&
          !observed.redirected && !observed.failed && !observed.fromSW && !observed.duplicate &&
          !observed.successor && only.encoded>0 && Number.isFinite(only.responseEnd) &&
          only.responseEnd>0 && only.responseEnd<=timing.end && only.delivery==="" && !timing.overflow &&
          observation.workerTimingEntries===0 && bytes && observation.bodyMatch===null){
        const request=sameRequests[0][0], url=new URL(q.url);
        const localWorker=host==="web" && scenario==="notes" && request.method()==="GET" &&
          url.protocol==="http:" && url.hostname==="127.0.0.1" && !!url.port && url.origin===ctx.origin &&
          !url.username && !url.password && !url.search && !url.hash && ext(key)==="js";
        const response=localWorker
          ? await bounded(request.response(),2500,"original-worker-response").catch(()=>null) : null;
        // Do not replay, intercept or add headers. Capture alternate clocks and
        // the retained, previously observed response only after all windows are sealed.
        const finish=workerFinish({childEnd:child.end,parentEnd:q.end,requestStartUs:q.t,navigationUs,
          traceEnd:trace.all.endMs,resource:only,documentOrigin:timing.origin,documentEnd:timing.end,
          requestTiming:request.timing(),finishedBeforeSeal:observed.finishedBeforeWindowSeal});
        const identifiesResponse=response && response.request()===request && response.url()===q.url &&
          !response.fromServiceWorker() && response.status()===200 && !request.failure() &&
          !request.redirectedFrom() && !request.redirectedTo() && !requestRedirects.has(requestId);
        const childConsistent=(child.status===undefined || child.status===200) &&
          (child.responseURL===undefined || child.responseURL===q.url) &&
          (child.startURL===undefined || child.startURL===q.url) &&
          (!detail.errors || child.bodyUnavailable===1);
        observation.responseGates={uniqueOriginal:!!identifiesResponse,localWorker,childConsistent,
          hasChildEnd:Number.isFinite(child.end),hasPageEnd:Number.isFinite(q.end),boundedClock:finish?.source??null};
        // If explicit clocks disagree, exact retained bytes remain diagnostic only.
        // No replay or source substitution may turn that into an eligible sample.
        // The original child completion clock remains the eligibility gate.
        // Independent clocks and original bytes only calibrate a missing clock here.
        const originalFinish = finish?.source==="child-loading-finished";
        if(!originalFinish && identifiesResponse && childConsistent){
          const diagnostic=await retainedOriginalBody(request,response,bytes,p=>bounded(p,2500,"clock-diagnostic-worker-body"));
          observation.responseGates.diagnosticResponseStatus=diagnostic.status;
          observation.responseGates.diagnosticResponseBytes=diagnostic.rawBytes;
          observation.responseGates.diagnosticResponseSha256=diagnostic.status==="matched"?hash(bytes):null;
        }
        if(originalFinish && identifiesResponse && childConsistent){
          const audit=await sealedWorkerResponse(cdp,requestId,bytes);
          if(audit.status==="unavailable"){
            // Playwright's retained Response is tied to its original browser session;
            // child vs page CDP custody can differ. A conflicting byte proof vetoes fallback.
            const original=await retainedOriginalBody(request,response,bytes,p=>bounded(p,2500,"original-worker-response-body"));
            audit.attempts.push({method:"original-response-body",status:original.status});
            if(original.status!=="unavailable"){
              audit.status=original.status;audit.rawBytes=original.rawBytes;
              audit.sha256=original.status==="matched"?hash(bytes):null;
            }
          }
          observation.browserBody={...audit,finishMs:finish.ms,finishSource:finish.source,finishedInEntry:finish.ms<=trace.entry.endMs};
          browserBodyMatch=audit.status==="matched" && sourceChannel() && !pending.size &&
            !closed.has(associated[0]) && !child.closed;
        }
        if(!browserBodyMatch && observation.browserBody?.status!=="mismatch")
          observation.post=await sourceAfterWindow(child,bytes,q.url);
        if(observation.post?.gzipBytes && sourceChannel() && !pending.size && !closed.has(associated[0]) && !child.closed){
          observation.stage=startMs<trace.entry.endMs?"entry":startMs<trace.action.endMs?"action":"tail";
          observation.loadConfirmed=true;
        }
      }

      // Post-window diagnostics never qualify the original gate below.
      const retained=sameRequests.length===1?sameRequests[0][0]:null;
      const body=observation.browserBody, g=observation.responseGates;
      const bodyStatus=observation.bodyMatch===true?"matched":body?.status??g?.diagnosticResponseStatus??null;
      const bodyBytes=observation.bodyMatch===true?child?.bytes:body?.rawBytes??g?.diagnosticResponseBytes;
      const bodySha=observation.bodyMatch===true&&bytes?hash(bytes):body?.sha256??g?.diagnosticResponseSha256;
      observation.originalClockWitness=originalClockWitness({
        trace:resourceTrace,requestId,url:q.url,requestStartUs:q.t,navigationUs,traceEndMs:trace.all.endMs,traceDataLoss:trace.dataLoss,
        expectedBytes:observation.buildBytes,observed,after:retained?requestClock(retained):null,windowResource:only,
        resourceObserver:timing.clockResourceObserver,documentOrigin:timing.origin,documentEnd:timing.end,parentEndUs:q.end,childEndUs:child?.end,
        bodyStatus,bodyBytes,bodySha256:bodySha,originalIdentity:sufficient||g?.uniqueOriginal===true&&g?.localWorker===true&&g?.childConsistent===true
      });

      if(ctx.nativeCustody && key && bytes?.length===179 && hash(bytes)==="c6a21aece922562d3c3b25fc652be0056862cfc04c5de92cda4f45629f16cbd6"){
        observation.nativeCustody=ctx.nativeCustody.summarize({
          requestIdHash:hash(requestId), expectedBodySha256:hash(bytes), expectedBodyBytes:bytes.length,
          navigationUs, requestStartUs:q.t, traceEndMs:trace.all.endMs,
          originalIdentity:sufficient||g?.uniqueOriginal===true&&g?.localWorker===true&&g?.childConsistent===true,
          finishedBeforeSeal:observed?.finishedBeforeWindowSeal===true,workerAliveAtSeal:observation.liveAtEnd===true,
          sourceObserved:observation.post?.sourceMatch===true&&observation.post?.unique===true,
          retainedAfterSeal:bodyStatus==="matched"&&bodyBytes===bytes.length&&bodySha===hash(bytes)
        });
      }

      if (sufficient || browserBodyMatch) {
        matched.add(only);
        assets.requests.push({kind,id:observation.key,group:owner(key),projection:expected?.projection??null,stage:startMs<trace.entry.endMs?"entry":
          startMs<trace.action.endMs?"action":"tail",startMs,statusCode:child.status ?? observed.status,failed:false,
          durationMs:browserBodyMatch?observation.browserBody.finishMs-startMs:(child.end-q.t)/1000,
          endMs:browserBodyMatch?observation.browserBody.finishMs:(child.end-navigationUs)/1000,
          clock:browserBodyMatch?observation.browserBody.finishSource:"CDP parent to child",timing:times[0],
          cdpEncodedBytes:child.encoded ?? null,
          proof:browserBodyMatch?"worker-original-page-body-equals-build":"worker-body-equals-build",
          rawBytes:bytes.length,sha256:hash(bytes),
          gzipBytes:gzipSync(bytes,{level:9}).length});
        coverage.workerBootstraps++;
        continue;
      }

      coverage.unscoped++;
      continue;
    }
    const r={kind,id:key?hash(key).slice(0,16):null,group:key?owner(key):"unattributed",
      stage:startMs<trace.entry.endMs?"entry":startMs<trace.action.endMs?"action":"tail",
      startMs,statusCode:q.statusCode,cached:!!q.cached,failed:!!q.failed,cdpEncodedBytes:q.cdpEncodedBytes};
    assets.requests.push(r);
    if (q.redirected) coverage.redirects++;
    if (q.end) Object.assign(r,{durationMs:(q.end-q.t)/1000,endMs:(q.end-navigationUs)/1000});
    const match=timing.entries.find(e=>e.url===q.url && !matched.has(e));
    if (match) {
      matched.add(match);
      const {url,mime,...numbers}=match;
      r.timing=numbers;
    } else coverage.missingTiming++;
    if (!key || !Number.isFinite(r.endMs) || r.endMs>trace.all.endMs || r.statusCode!==200 ||
        r.failed || r.cached || q.redirected) continue;
    const expected=build.asset(key);
    if (!expected) continue;
    const file=expected.bytes;
    r.projection=expected.projection;
    let payload;
    try {
      const body=await cdp.send("Network.getResponseBody",{requestId});
      payload=Buffer.from(body.body,body.base64Encoded?"base64":"utf8");
    } catch { /* custom protocols may not retain response bodies */ }
    if (payload?.equals(file)) r.proof="body-equals-build";
    else if (!payload?.length && r.timing?.decoded===file.length && file.length) {
      r.proof="loaded-decoded-size-equals-build";
      coverage.weakBodies++;
    } else {r.mismatch=true;continue;}
    r.rawBytes=file.length;
    r.sha256=hash(file);
    if (kind==="js") r.gzipBytes=gzipSync(file,{level:9}).length;
  }
  for (const e of timing.entries) {
    if (matched.has(e)) continue;
    const kind=classify(({script:"Script",font:"Font"})[e.initiator],e.mime,e.url);
    if (kind || (["link","css"].includes(e.initiator) && ![...requests.values()].some(q=>q.url===e.url)))
      coverage.unmatchedTiming++;
  }
  coverage.matchedTiming=matched.size;
  const valid=assets.requests.filter(r=>r.proof);
  if ((timing.fonts.loaded && !valid.some(r=>r.kind==="font")) || timing.fonts.loading ||
      timing.fonts.error || timing.fontTimeline.some(m=>m.kind==="loadingerror")) coverage.unknownFonts++;
  // The packaged Electron protocol may omit *every* huhu-app Resource Timing
  // entry. Require the full sequence of scoped CDP events plus exact body bytes
  // for every request in that case. Leave Resource Timing fields null.
  coverage.cdpOnly=host==="desktop" && coverage.matchedTiming===0 &&
    coverage.missingTiming===assets.requests.length && assets.requests.length>0 &&
    assets.requests.every(r=>r.proof==="body-equals-build" && r.id && r.durationMs>=0 &&
        Number.isFinite(r.cdpEncodedBytes) && Number.isFinite(r.endMs));
  coverage.resourceTimingComplete=coverage.missingTiming===0 && coverage.unmatchedTiming===0;
  // A length match is not an exact byte proof.
  coverage.complete=!coverage.weakBodies && !coverage.overflow && !coverage.unmatchedTiming && (!coverage.missingTiming || coverage.cdpOnly) && !coverage.unscoped &&
    !coverage.redirects && !coverage.unknownFonts && valid.length===assets.requests.length;
  for (const stage of ["entry","action","tail"]) assets[stage]=totals(valid.filter(r=>r.stage===stage));
  assets.throughAction=totals(valid.filter(r=>r.stage!=="tail"));
  assets.all=totals(valid);
  if (scenario==="login") {
    assets.beforeSubmit=totals(valid.filter(r=>r.startMs<trace.beforeSubmit.endMs));
    assets.fromSubmit=totals(valid.filter(r=>r.startMs>=trace.beforeSubmit.endMs));
  }
  // Scope is separate from general coverage and response-body proof. Do not
  // change eligible or count this script twice when a child body is present.
  const supplements=coverage.offDocument.filter(obs=>obs.loadConfirmed && obs.stage==="entry");
  if(supplements.length===1 && coverage.unscoped===1 && coverage.unmatchedTiming===1 &&
     !coverage.overflow && !coverage.redirects && !coverage.missingTiming && !coverage.unknownFonts &&
     !coverage.weakBodies && valid.length===assets.requests.length){
    const only=supplements[0].post;
    assets.entryWithParsedWorker={entryJsGzipBytes:assets.entry.jsGzipBytes+only.gzipBytes,
      entryJsRawBytes:assets.entry.jsRawBytes+only.sourceBytes,workerGzipBytes:only.gzipBytes,workerRawBytes:only.sourceBytes,
      networkBody:null,execution:null,workerMs:null,workerDependencies:null};
  }
  // Separate exact document-body proof, not another request and not part of JS/CSS/font totals.
  if (host==="web") {
    const expected=build.asset(build.entry);
    const endMs=(doc.end-navigationUs)/1000;
    const address=new URL(doc.url);
    const scoped=address.origin===ctx.origin && !address.username && !address.password && !address.search &&
      !address.hash && doc.method==="GET" && doc.statusCode===200 && !doc.failed && !doc.cached &&
      !doc.redirected && !requestRedirects.has(documentId) && Number.isFinite(endMs) && endMs>=0 &&
      endMs<=trace.all.endMs;
    const audit=assets.document={scoped,complete:false,cdpEncodedBytes:doc.cdpEncodedBytes??null,endMs,
      expectedBytes:expected?.bytes.length??null,expectedSha256:expected?hash(expected.bytes):null,
      rawBytes:null,sha256:null,bodyProof:"unavailable"};
    if (scoped && expected) {
      try {
        const response=await bounded(cdp.send("Network.getResponseBody",{requestId:documentId}),2500,"document-body");
        const payload=Buffer.from(response.body,response.base64Encoded?"base64":"utf8");
        audit.complete=payload.equals(expected.bytes);
        audit.rawBytes=payload.length;
        audit.sha256=hash(payload);
        audit.bodyProof=audit.complete?"body-equals-build":"mismatch";
      } catch { /* Neither a second request nor a static-file byte count supplies an actual document body. */ }
    }
  }
  let notesPostCheckFailed=false;
  if (row.notes) {
    await checkVault(ctx);
    if (scenario==="notes") {
      check(new URL(page.url()).pathname==="/notes/A01Probe.md","notes-route");
      await editorReady(page);
      assets.pathVerified=true;
      // Verify the visible editor can actually type, submit the original version once, and
      // read the save back, after the measured asset/first-action/trace window is sealed.
      const post=assets.notesPostCheck={status:"running",scope:"after-asset-window"};
      try {
        await typeEdit(ctx,post);
        const saveStart=now();
        await saveAndRead(ctx);
        post.saveAndReadMs=now()-saveStart;
        post.status="success";
      } catch (error) {
        notesPostCheckFailed=true;
        Object.assign(post,failure(error));
      }
    }
    await verifyPlugins(ctx);
    assets.vaultVerified=true;
  }
  check(coverage.complete && assets.entry.jsRawBytes>0 && assets.entry.cssRawBytes>0,"incomplete-loaded-assets");
  if (host==="web") check(assets.document.complete,"document-body-unproven");
  if (host==="web" && scenario==="notes") {
    check((timing.notoFaces.loaded??0)>0 && valid.some(r=>r.kind==="font"),"noto-loaded-face-unproven");
    check(!notesPostCheckFailed,"notes-postcheck-failed");
  }
  check(trace.entry.jsParseOrCompileMs!==null && trace.entry.htmlParseMs!==null,"missing-entry-parse-trace");
  Object.assign(row.metrics,{jsGzipBytes:assets.entry.jsGzipBytes,cssRawBytes:assets.entry.cssRawBytes,
    fontBytes:assets.entry.fontBytes,jsParseOrCompileMs:trace.entry.jsParseOrCompileMs,htmlParseMs:trace.entry.htmlParseMs,
    tailJsGzipBytes:assets.tail.jsGzipBytes,tailFontBytes:assets.tail.fontBytes});
}
