import { bounded, check, stats } from "./common.mjs";

// CDP Network timestamps are monotonic seconds. Trace timestamps and User Timing
// marks are microseconds on the same Chromium clock. Never bucket by receipt time.
export async function startTrace(cdp,kind,resourceObserver) {
  const threads = new Set(), events = [], marks = new Map();
  const names = kind === "assets"
    ? /^(ParseHTML|ParseAuthorStyleSheet|CSSParserImpl::ParseStyleSheet|v8\.compile(?:Module)?|V8\.(?:Parse|Compile)[A-Za-z0-9_.:]*)$/i
    : /^(Layout|Paint|UpdateLayoutTree|PrePaint|CompositeLayers|FireAnimationFrame)$/;
  const onData = ({value})=>{
    for (const e of value) {
      // Observe events already in the same trace; never change the tracing
      // categories, navigation/action windows, clock or marker.
      if(kind==="assets"&&resourceObserver)resourceObserver(e);
      const thread = e.pid+":"+e.tid;
      if (e.name === "thread_name" && e.args?.name === "CrRendererMain") threads.add(thread);
      if (/^e13-(document|ready|confirmed|end|round|step-\d+)$/.test(e.name) && e.cat?.includes("blink.user_timing")) {
        const name = e.name.slice(4);
        if (!marks.has(name)) marks.set(name,{thread,ts:e.ts});
        else if (marks.get(name).ts!==e.ts || marks.get(name).thread!==thread) marks.get(name).ambiguous=true;
      }
      if (e.ph === "X" && Number.isFinite(e.dur) && names.test(e.name))
        events.push({name:e.name,thread,start:e.ts,end:e.ts+e.dur});
    }
  };
  cdp.on("Tracing.dataCollected",onData);
  await cdp.send("Tracing.start", {categories:"devtools.timeline,blink.user_timing"+(kind==="assets"?
    ",v8,disabled-by-default-v8.compile,disabled-by-default-devtools.timeline":""),
    transferMode:"ReportEvents"});
  return async ({navigationUs,loginUs}={})=>{
    const complete = new Promise(resolve=>cdp.once("Tracing.tracingComplete",resolve));
    await cdp.send("Tracing.end");
    const result = await bounded(complete,30_000,"trace-drain");
    cdp.off("Tracing.dataCollected",onData);
    const asset = kind==="assets";
    const first = marks.get(asset?"document":"round");
    const onTarget = name=>{
      const m=marks.get(name);
      return first && !m?.ambiguous && m?.thread===first.thread ? m.ts : undefined;
    };
    const start = asset ? navigationUs : first?.ts;
    const end = onTarget("end"), ready=onTarget("ready"), confirmed=onTarget("confirmed");
    const valid = !!first && !first.ambiguous && threads.has(first.thread) && start<=first.ts && first.ts<end &&
      (!asset || (first.ts<=ready && ready<=confirmed && confirmed<=end)) &&
      (loginUs===undefined || (ready<=loginUs && loginUs<=confirmed));
    const main = valid ? events.filter(e=>e.thread===first.thread && e.end>start && e.start<end)
      .sort((a,b)=>a.start-b.start) : [];
    function window(a,b) {
      function union(pattern) {
        let last=a, us=0, n=0;
        for (const e of main) {
          if (e.end<=a || e.start>=b || !pattern.test(e.name)) continue;
          us+=Math.max(0,Math.min(b,e.end)-Math.max(e.start,last));
          last=Math.max(last,e.end);
          n++;
        }
        return n ? us/1000 : null;
      }
      return {startMs:(a-start)/1000,endMs:(b-start)/1000,...(asset ? {
        jsParseMs:union(/^v8\.parse/i),jsParseOrCompileMs:union(/^v8\.(?:parse|compile)/i),
        htmlParseMs:union(/^ParseHTML$/),cssParseMs:union(/^ParseAuthorStyleSheet|^CSSParserImpl/),
      } : {layoutMs:union(/^Layout$/),paintMs:union(/^Paint$/)})};
    }
    const trace = {dataLoss:!!result.dataLossOccurred,rendererMainThreads:threads.size,targetAndMarksValid:valid,
      events:main.map(e=>({name:e.name,startMs:(e.start-start)/1000,durationMs:(e.end-e.start)/1000}))};
    if (!valid) return trace;
    trace.all = window(start,end);
    if (asset) {
      trace.entry = window(start,ready);
      trace.action = window(ready,confirmed);
      trace.tail = window(confirmed,end);
      if (loginUs!==undefined) {
        trace.beforeSubmit = window(start,loginUs);
        trace.fromSubmit = window(loginUs,end);
      }
    } else {
      const cuts = Array.from({length:16},(_,i)=>onTarget("step-"+i));
      trace.steps = cuts.map((a,i)=>{
        const b = i===cuts.length-1 ? end : cuts[i+1];
        return a>=start && a<b && b<=end ? window(a,b) : null;
      });
      trace.layoutPaintCovered = trace.all.layoutMs!==null && trace.all.paintMs!==null && trace.steps.every(Boolean);
      trace.frameCallbackMs = stats(trace.events.filter(e=>e.name==="FireAnimationFrame").map(e=>e.durationMs));
    }
    return trace;
  };
}

export function traceOK(result) {
  check(result.targetAndMarksValid && !result.dataLoss && result.events.length,"trace-incomplete");
}
