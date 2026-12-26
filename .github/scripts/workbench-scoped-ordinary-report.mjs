// Exact-source CI receipts. All app/browser output, traces, paths and test data remain private.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import crypto from "node:crypto";
import { stripVTControlCharacters } from "node:util";
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const bound = JSON.parse(fs.readFileSync(new URL("./workbench-joint-scope.json",import.meta.url),"utf8"));
export const cohorts=bound.cohorts;
export const nodeCohorts=bound.nodeCohorts;
export const witnesses=bound.witnesses;
const b15Phases=Object.freeze(["B15-01-desktop-open","B15-02-desktop-journey","B15-03-web-host-access","B15-04-web-browser-open","B15-05-web-connect","B15-06-web-journey","B15-07-web-browser-close","B15-08-desktop-close"]);
export default class UnhandledReceiptReporter {
  // Playwright calls these hooks only on the B15 browser invocation. The
  // ordinary JSON and list reporters remain separate and unchanged.
  onBegin(_config,suite){
    const env=process.env, w=witnesses.find(x=>x.key==="dashboard-native-web");
    const tests=suite.allTests();
    const dest=env.HUHU_QA_B15_PHASE_RECEIPT;
    if(!w||tests.length!==1||tests[0].title!==w.titles[0]||
      tests[0].location.file!==path.join(env.HUHU_QA_PRODUCT_DIR,"tests/e2e",w.file)||tests[0].location.line!==w.line||
      process.cwd()!==env.HUHU_QA_PRODUCT_DIR||dest!==path.join(env.HUHU_QA_REPORT_DIR,"browser-dashboard-native-web-phases.jsonl")||
      fs.realpathSync.native(env.HUHU_QA_REPORT_DIR)!==env.HUHU_QA_REPORT_DIR)
      throw Error("unverified ordinary B15 phase reporter binding");
    this.b15={dest,id:tests[0].id};
    fs.writeFileSync(dest,JSON.stringify({protocol:1,source:bound.productSource,stage:"browser-dashboard-native-web"})+"\n",{flag:"wx",mode:0o600});
  }
  appendB15(test,result,step,event){
    if(!this.b15||test.id!==this.b15.id||result.retry!==0||step.category!=="test.step"||!b15Phases.includes(step.title))return;
    fs.appendFileSync(this.b15.dest,JSON.stringify({phase:step.title,event,...(event==="end"?{passed:!step.error}:{})})+"\n");
  }
  onStepBegin(test,result,step){this.appendB15(test,result,step,"begin");}
  onStepEnd(test,result,step){this.appendB15(test,result,step,"end");}
  onEnd(result){
    if(this.b15&&["passed","failed","timedout","interrupted"].includes(result.status))
      fs.appendFileSync(this.b15.dest,JSON.stringify({terminal:result.status})+"\n");
  }

  onInit(ctx) {
    if (this.ctx) throw new Error("duplicate integrated witness reporter initialization");
    this.ctx = ctx;
  }

  onFinished(files, errors) {
    if (this.finished || !Array.isArray(files) || !Array.isArray(errors))
      throw new Error("missing or duplicate integrated witness onFinished observations");
    const expected = path.join(process.cwd(), process.env.HUHU_QA_CASE_FILE);
    this.finished = {
      fileCount: files.length,
      errors: errors.length,
      fileVerified: files.length === 1 && files[0].filepath === expected,
    };
    this.writeIfComplete();
  }

  onTestRunEnd(modules, errors, state) {
    if (this.ended || !Array.isArray(modules) || !Array.isArray(errors) ||
        !["passed", "failed", "interrupted"].includes(state))
      throw new Error("missing or duplicate integrated witness onTestRunEnd observations");
    this.ended = { moduleCount: modules.length, errors: errors.length, state };
    this.writeIfComplete();
  }

  writeIfComplete() {
    if (!this.finished || !this.ended) return;
    const env = process.env;
    const version = JSON.parse(fs.readFileSync(path.resolve("node_modules/vitest/package.json"), "utf8")).version;
    const finalErrors = this.ctx?.state?.getUnhandledErrors();
    const destination = env.HUHU_QA_VITEST_RECEIPT;
    if (version !== "3.2.7" || !Array.isArray(finalErrors) ||
        !cohorts.some((cohort) => cohort.file === env.HUHU_QA_CASE_FILE) ||
        !/^unit-[a-z-]+$/.test(env.HUHU_QA_CASE_STAGE ?? "") ||
        !/^[a-f0-9]{40}$/.test(env.HUHU_QA_CASE_SHA ?? "") ||
        destination !== path.join(env.HUHU_QA_REPORT_DIR, env.HUHU_QA_CASE_STAGE + "-vitest-receipt.json"))
      throw new Error("unverified integrated witness reporter version, scope or unhandled-error state");
    fs.writeFileSync(destination, JSON.stringify({
      protocol: 1, version, stage: env.HUHU_QA_CASE_STAGE, sha: env.HUHU_QA_CASE_SHA,
      file: env.HUHU_QA_CASE_FILE, finished: this.finished, ended: this.ended,
      stateErrors: finalErrors.length,
    }) + "\n", { flag: "wx", mode: 0o600 });
  }
}


function readPrivate(name) {
  const s=fs.lstatSync(name);
  if(!s.isFile() || fs.realpathSync.native(name)!==name || s.size>24*1024*1024) throw Error("owned structured report unavailable");
  return JSON.parse(fs.readFileSync(name,"utf8"));
}
// Publish only a normalized category and matching source lines, never log/stack/input text.
function failure(data, file, product) {
  const raw=stripVTControlCharacters(typeof data==="string"?data:JSON.stringify(data??[]));
  const esc=file.replace(/[.*+?^\${}()|[\]\\]/g,"\\$&");
  const match=new RegExp(esc+":(\\d+):(\\d+)").exec(raw.replaceAll("\\\\","/"));
  const kind=/TimeoutError|timed out|test timeout/i.test(raw)?"timeout":/Cannot find module|ERR_MODULE_NOT_FOUND|Failed to load url/i.test(raw)?"missing-module":/AssertionError|expect\(/i.test(raw)?"assertion":/Error: executable doesn't exist|Executable doesn't exist/i.test(raw)?"missing-browser":"other";
  const category=/Cannot read properties of (?:null|undefined)|Cannot convert undefined or null/i.test(raw)?"null-or-undefined-access":/\bReferenceError\b/.test(raw)?"reference-error":/\bTypeError\b/.test(raw)?"type-error":/\bRangeError\b/.test(raw)?"range-error":/expected.*reject|promise.*resolved instead of rejecting/i.test(raw)?"expected-rejection-mismatch":kind;
  const symbol=/\(reading ['"]([A-Za-z_$][A-Za-z0-9_$]*)['"]\)/.exec(raw)?.[1]??null;
  const sourceLine=match?Number(match[1]):null;
  let sourceSymbols=[];
  if(product&&sourceLine&&/^[A-Za-z0-9_@./-]+$/.test(file)&&!file.includes("..")){
    try {
      const f=path.join(product,file);
      if(fs.realpathSync.native(f)===f){
        const line=fs.readFileSync(f,"utf8").split(/\r?\n/)[sourceLine-1]??"";
        sourceSymbols=fixedSymbols.filter(token=>new RegExp("(^|[^A-Za-z0-9_$])"+token+"([^A-Za-z0-9_$]|$)").test(line));
      }
    }catch{}
  }
  return {kind,category,sourceLine,...(symbol&&fixedSymbols.includes(symbol)?{symbol}:{}),...(sourceSymbols.length?{sourceSymbols}:{})};
}
export function summarizeUnit(stage,exit,log,product,sha) {
  const c=stage.cohort, json=readPrivate(stage.privateReport), receipt=readPrivate(stage.receiptFile), files=json.testResults??[];
  const one=files.length===1 && files[0].name===path.join(product,c.file);
  const results=one?files[0].assertionResults:null;
  const states=["passed","failed","pending","skipped","todo","disabled"];
  const cases=(Array.isArray(results)?results:[]).map((v)=>({
    id:hash(v.fullName??v.title??""), titleId:hash(v.title??""), status:states.includes(v.status)?v.status:"unknown",
    ...(v.status==="failed"?{failure:failure(v.failureMessages,c.file,product)}:{}),
  }));
  const unhandled=receipt.protocol===1&&receipt.version==="3.2.7"&&receipt.stage===stage.name&&receipt.sha===sha&&
    receipt.file===c.file&&receipt.finished?.fileCount===1&&receipt.finished.fileVerified===true&&receipt.ended?.moduleCount===1&&
    receipt.ended.state===(exit===0?"passed":"failed")&&[receipt.finished.errors,receipt.ended.errors,receipt.stateErrors].every(v=>v===0)&&
    !/Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(stripVTControlCharacters(fs.readFileSync(log,"utf8")));
  const entries=Array.isArray(results)?results:[];
  const wanted=entries.map((v,i)=>({v, row:cases[i]})).filter(({v})=>c.titles.includes(v.title));
  const outside=entries.map((v,i)=>({v,row:cases[i]})).filter(({v})=>!c.titles.includes(v.title));
  const selected=c.mode==="selected";
  const exactOutside=selected?Array.isArray(c.outsideTitleHashes)&&exactInventory(outside.map(({row})=>row.titleId),c.outsideTitleHashes):outside.length===0;
  const complete=one&&exactOutside&&exactInventory(wanted.map(({v})=>v.title),c.titles)&&wanted.length===c.count&&new Set(cases.map(v=>v.id)).size===cases.length&&json.numTotalTests===cases.length&&
    (selected?outside.every(({row})=>["pending","skipped"].includes(row.status)):outside.length===0);
  const intended=wanted.map(({row})=>row);
  const counts={total:intended.length,passed:intended.filter(v=>v.status==="passed").length,failed:intended.filter(v=>v.status==="failed").length,skippedOrOther:intended.filter(v=>!["passed","failed"].includes(v.status)).length};
  const pass=complete&&unhandled&&exit===0&&json.success===true&&counts.passed===c.count&&json.numPassedTests===c.count&&json.numFailedTests===0&&json.numPendingTests===outside.length&&(json.numTodoTests??0)===0;
  return {verdict:pass?"passed":"incomplete",reason:pass?null:"original bound intended suite missing or not fully passed",selection:c.mode,file:c.file,expectedCount:c.count,exactFile:one,exactInventory:complete,exactOutsideInventory:exactOutside,zeroUnhandled:unhandled,counts,expectedTitleHashes:c.titles.map(hash),cases:intended,outsideSelectionCases:outside.map(({row})=>({id:row.id,titleId:row.titleId,status:row.status})),outsideSelectionRegistered:outside.length,outsideSelectionNotRun:outside.filter(({row})=>["pending","skipped"].includes(row.status)).length,outsideSelectionUnexpectedExecuted:outside.filter(({row})=>["passed","failed"].includes(row.status)).length,outsideSelectionActualStates:outside.reduce((v,{row})=>({...v,[row.status]:(v[row.status]??0)+1}),{})};
}

// File digests are separately checked on the detached product by the controller.
function exactInventory(actual,expected){
 return Array.isArray(actual)&&actual.length===expected.length&&new Set(actual).size===expected.length&&
   [...actual].sort().every((x,i)=>x===[...expected].sort()[i]);
}
export function summarizeNode(stage,exit,log){
 const c=stage.node;
 const data=stripVTControlCharacters(fs.readFileSync(log,"utf8")),lines=data.split(/\r?\n/);
 const cases=lines.map(l=>/^(ok|not ok) (\d+) - (.+)$/.exec(l)).filter(Boolean).map(m=>({
    n:Number(m[2]),title:m[3],state:m[1]==="ok"?"passed":"failed",
 }));
 const vals={};for(const name of ["tests","pass","fail","cancelled","skipped","todo"]){const found=lines.filter(l=>l.startsWith("# "+name+" "));vals[name]=found.length===1?Number(found[0].slice(name.length+3)):null;}
 const binding=cases.every((row,i)=>row.n===i+1)&&exactInventory(cases.map(x=>x.title),c.titles);
 const passed=exit===0&&binding&&vals.tests===c.count&&vals.pass===c.count&&["fail","cancelled","skipped","todo"].every(k=>vals[k]===0)&&cases.every(v=>v.state==="passed");
 return {verdict:passed?"passed":"incomplete",reason:passed?null:"original Node manifest, status or zero-skip condition not verified",file:c.file,exactInventory:binding,counts:vals,expectedTitleHashes:c.titles.map(hash),cases:cases.map(x=>({id:hash(x.title),status:x.state}))};
}
function checkPng(product,a){
 let bytes;
 if(typeof a.body==="string"&&a.body.length<8*1024*1024&&/^[A-Za-z0-9+/]*={0,2}$/.test(a.body)) bytes=Buffer.from(a.body,"base64");
 else if(typeof a.path==="string"){
   const root=fs.realpathSync.native(path.join(product,"test-results")),file=path.resolve(product,a.path);
   if(!file.startsWith(root+path.sep)||fs.realpathSync.native(file)!==file||!fs.lstatSync(file).isFile()||fs.statSync(file).size>6*1024*1024)return null;
   bytes=fs.readFileSync(file);
 }
 if(!bytes || bytes.length<40||bytes.length>6*1024*1024||bytes.subarray(0,8).toString("hex")!=="89504e470d0a1a0a"||bytes.subarray(12,16).toString("ascii")!=="IHDR")return null;
 const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
 if(width<1||width>1440||height<1||height>900)return null;
 return {bytes:bytes.length,sha256:hash(bytes),width,height};
}
const exactKeys=(value,keys)=>!!value&&typeof value==="object"&&!Array.isArray(value)&&exactInventory(Object.keys(value),keys);
const boundedCount=(v)=>Number.isSafeInteger(v)&&v>=0&&v<=1000000;
const boolPair=(v)=>Array.isArray(v)&&v.length===2&&v.every(x=>typeof x==="boolean");
export function summarizeB15Phases(file,source){
 const unavailable=()=>({verified:false,complete:false,terminal:null,phases:b15Phases.map(phase=>({phase,state:"unobserved"}))});
 try{
   const st=fs.lstatSync(file);
   if(!st.isFile()||fs.realpathSync.native(file)!==file||st.size>16384)return unavailable();
   const lines=fs.readFileSync(file,"utf8").trimEnd().split("\n").map(line=>JSON.parse(line));
   const header=lines.shift();
   if(!exactKeys(header,["protocol","source","stage"])||header.protocol!==1||header.source!==source||header.stage!=="browser-dashboard-native-web"||lines.length>17)return unavailable();
   const phases=b15Phases.map(phase=>({phase,state:"unobserved"}));let terminal=null,previous=-1,open=-1;
   for(const row of lines){
     if(exactKeys(row,["terminal"])&&terminal===null&&["passed","failed","timedout","interrupted"].includes(row.terminal)){terminal=row.terminal;continue;}
     if(terminal!==null)return unavailable();
     const i=b15Phases.indexOf(row?.phase);
     if(i<0)return unavailable();
     if(row.event==="begin"&&exactKeys(row,["phase","event"])&&open<0&&i>previous){
       phases[i].state="started";open=i;previous=i;
     }else if(row.event==="end"&&exactKeys(row,["phase","event","passed"])&&typeof row.passed==="boolean"&&open===i){
       phases[i].state=row.passed?"passed":"failed";open=-1;
     }else return unavailable();
   }
   return {verified:true,complete:terminal==="passed"&&phases.every(p=>p.state==="passed"),terminal,phases};
 }catch{return unavailable();}
}
// The original B03 case only emits two fixed fixture identities as booleans;
// independently rebuild the bounded schema and accept no log-origin strings.
export function gitStageFacts(attachment){
 try{
  if(typeof attachment?.body!=="string"||attachment.body.length>8192||! /^[A-Za-z0-9+/]*={0,2}$/.test(attachment.body))return null;
  const x=JSON.parse(Buffer.from(attachment.body,"base64").toString("utf8"));
  if(!exactKeys(x,["protocol","phase","backend","dom"])||x.protocol!==1||!["initial-working-list","stage-confirmation"].includes(x.phase))return null;
  const b=x.backend, q=x.dom;
  const backendOk=exactKeys(b,["status","count","present","staged","changed"])&&b.status==="returned"&&boundedCount(b.count)&&[b.present,b.staged,b.changed].every(boolPair);
  const backendError=(exactKeys(b,["status"])&&b.status==="invalid-response")||(exactKeys(b,["status","classification"])&&b.status==="failed"&&["PERMISSION_DENIED","VERSION_CONFLICT","TIMEOUT","INTERNAL","NOT_FOUND","unclassified"].includes(b.classification));
  const listOk=(v)=>exactKeys(v,["rows","buttons","present"])&&boundedCount(v.rows)&&boundedCount(v.buttons)&&boolPair(v.present);
  const domOk=q===null||(exactKeys(q,["area","worktree","staged","alerts"])&&["graph","worktree","staged","other"].includes(q.area)&&listOk(q.worktree)&&listOk(q.staged)&&boundedCount(q.alerts));
  if(!(backendOk||backendError)||!domOk)return null;
  return x;
 }catch{return null;}
}
// Only bounded private JSON from the exact synthetic witness is eligible.
function readBoundedObservation(attachment,product,maxBytes=6144){
 try{
  if(attachment?.contentType!=="application/json")return null;
  let bytes;
  if(typeof attachment.body==="string"&&attachment.path===undefined&&attachment.body.length<=Math.ceil(maxBytes/3)*4&&/^[A-Za-z0-9+/]*={0,2}$/.test(attachment.body)){
    bytes=Buffer.from(attachment.body,"base64");
    if(bytes.toString("base64")!==attachment.body)return null;
  }else if(typeof attachment.path==="string"&&attachment.body===undefined){
    const root=fs.realpathSync.native(path.join(product,"test-results")),file=path.resolve(product,attachment.path);
    if(!file.startsWith(root+path.sep)||fs.realpathSync.native(file)!==file||!fs.lstatSync(file).isFile()||fs.statSync(file).size>maxBytes)return null;
    bytes=fs.readFileSync(file);
  }
  if(!bytes||bytes.length>maxBytes)return null;
  return JSON.parse(bytes.toString("utf8"));
 }catch{return null;}
}
const nullableCount=value=>value===null||boundedCount(value);
const allBooleans=(x)=>Object.values(x).every(v=>typeof v==="boolean");
const exactBool=x=>typeof x==="boolean";
const countAtMost=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
// The committed #506 continuation emits only bounded synthetic commit categories.
// An empty hint array is an unobserved receipt, never a success.
export function b03CommitTerminalFacts(attachment,product){
 const x=readBoundedObservation(attachment,product);
 if(!exactKeys(x,["phase","hints","didHeadMove","exactSubject","includes","externalFilter","customHooks"])||x.phase!=="confirm-commit"||
   ![x.didHeadMove,x.exactSubject,x.includes,x.externalFilter,x.customHooks].every(exactBool)||!Array.isArray(x.hints)||x.hints.length>2)return null;
 const keys=["visible","completed","review","notAccepted","unsupported","changed","other"];
 if(!x.hints.every(v=>exactKeys(v,keys)&&allBooleans(v)&&(!v.other||![v.completed,v.review,v.notAccepted,v.unsupported,v.changed].some(Boolean))))return null;
 return x;
}
// Exact B03 ordinary discard receipt from the real synthetic fixture, not a
// derived result. An interrupted prefix is useful diagnosis; only all three
// real index digests and a consistent physical byte count can qualify a pass.
export function b03DiscardIndexWaypoints(attachment,product){
 const x=readBoundedObservation(attachment,product,4096);
 const digest=value=>typeof value==="string"&&/^[a-f0-9]{64}$/.test(value);
 const order=["cancel","late-save","confirmed"];
 if(!exactKeys(x,["version","baseline","waypoints"])||x.version!==1||!digest(x.baseline)||
   !Array.isArray(x.waypoints)||x.waypoints.length>order.length)return null;
 if(!x.waypoints.every((v,i)=>exactKeys(v,["phase","indexBytes","indexSha256"])&&v.phase===order[i]&&
   Number.isSafeInteger(v.indexBytes)&&v.indexBytes>0&&v.indexBytes<=16*1024*1024&&digest(v.indexSha256)))return null;
 const rows=x.waypoints.map(v=>({phase:v.phase,indexBytes:v.indexBytes,indexSha256:v.indexSha256,matchesBaseline:v.indexSha256===x.baseline}));
 const complete=rows.length===order.length;
 const sizeConsistent=rows.length<2?null:rows.every(v=>v.indexBytes===rows[0].indexBytes);
 return {version:1,baseline:x.baseline,waypoints:rows,complete,sizeConsistent,
  allObservedMatchBaseline:rows.length===0?null:rows.every(v=>v.matchesBaseline)};
}
// Long synthetic note: at most two mounted slots; decoded dimensions are
// measured rather than inferred. Absence or a zero dimension remains evidence
// of absence/unfinished decode only, never a passed assertion.
export function b10LongNoteFacts(attachment,product){
 const x=readBoundedObservation(attachment,product);
 if(!exactKeys(x,["host","startup"])||!["desktop","web"].includes(x.host)||!Array.isArray(x.startup)||x.startup.length>2)return null;
 const slot=v=>{
  if(!exactKeys(v,["slotArea","viewport","img","area","hidden","lazy","complete","width","height","source","errorKind"])||
    ![v.slotArea,v.viewport,v.img,v.area,v.lazy].every(exactBool)||!["blob","root-relative","other","absent"].includes(v.source)||
    !["not-found","undisplayable","other","none"].includes(v.errorKind))return false;
  if(!v.img)return !v.area&&!v.lazy&&v.hidden===null&&v.complete===null&&v.width===null&&v.height===null&&v.source==="absent";
  return [v.hidden,v.complete].every(exactBool)&&[v.width,v.height].every(boundedCount);
 };
 return x.startup.every(slot)?x:null;
}
// B10 observes only the fixed synthetic note image and bounded ancestor
// geometry. A partial prefix is useful diagnosis, never success.
export function b10InlineScrollFacts(attachment,product){
 const x=readBoundedObservation(attachment,product,32768);
 const order=["before-right-click","after-right-click","viewer-requested","viewer-visible","escape-sent","viewer-closed"];
 const coordinate=n=>n===null||(typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=1000000);
 const size=n=>coordinate(n)&&(n===null||n>=0);
 if(!exactKeys(x,["host","savedY","reopenedY","originalConnected","positions"])||!["desktop","web"].includes(x.host)||
   ![x.savedY,x.reopenedY].every(coordinate)||!(x.originalConnected===null||exactBool(x.originalConnected))||
   !Array.isArray(x.positions)||x.positions.length<1||x.positions.length>order.length)return null;
 const owner=v=>exactKeys(v,["depth","owner","top","y","height","scrollHeight"])&&Number.isSafeInteger(v.depth)&&v.depth>=0&&v.depth<24&&
   ["root","body","rich","editor-scope","markdown","document-area","declared-editor-scroll","other"].includes(v.owner)&&[v.top,v.y].every(coordinate)&&[v.height,v.scrollHeight].every(size);
 const handoff=v=>exactKeys(v,["matchesDocument","declaredOwnerTop","originExplicitlyCovered","viewerOpen","viewerClosing"])&&
   [v.matchesDocument,v.originExplicitlyCovered,v.viewerOpen,v.viewerClosing].every(exactBool)&&coordinate(v.declaredOwnerTop);
 const state=v=>v===null||(exactKeys(v,["connected","imageY","imageWidth","imageHeight","focus","ownerHandoff","scrollOwners"])&&exactBool(v.connected)&&coordinate(v.imageY)&&handoff(v.ownerHandoff)&&
   [v.imageWidth,v.imageHeight].every(size)&&["none","rich","inside-rich","menu","viewer","other"].includes(v.focus)&&
   Array.isArray(v.scrollOwners)&&v.scrollOwners.length<=24&&v.scrollOwners.every((r,i,a)=>owner(r)&&(i===0||a[i-1].depth<r.depth)));
 if(!x.positions.every((v,i)=>exactKeys(v,["phase","state"])&&v.phase===order[i]&&state(v.state)))return null;
 if(x.positions.length===order.length&&x.originalConnected!==true)return null;
 if(x.positions.length<order.length&&x.reopenedY!==null)return null;
 return x;
}
// B09 observes the one original modifier gesture, without replay or raw paths.
// Preserve only five fixed fixture labels, integer geometry, bounded state
// counts and event flags. No raw event targets, paths, key values or coordinates.
export function b09MiddleSelectionFacts(attachment,product){
 const x=readBoundedObservation(attachment,product);
 const labels=["folder","child","first","middle","last"];
 if(!exactKeys(x,["protocol","phase","before","after","events","overflow"])||x.protocol!==1||x.phase!=="middle-modifier-selection"||
   !exactBool(x.overflow)||!Array.isArray(x.events)||x.events.length>16||(x.overflow&&x.events.length!==16))return null;
 const row=(v,treeFound)=>{
  if(!exactKeys(v,["mounted","selected","ariaSelected","focused","parked","inScrollViewport"])||!countAtMost(v.mounted,16)||
    ![v.selected,v.ariaSelected,v.focused,v.parked].every(n=>countAtMost(n,v.mounted)))return false;
  return treeFound?countAtMost(v.inScrollViewport,v.mounted):v.inScrollViewport===null;
 };
 const snapshot=v=>{
  if(!exactKeys(v,["treeFound","scrollTop","scrollHeight","selectedFixtureRows","flowSyntheticRows","rows"])||!exactBool(v.treeFound)||
    !countAtMost(v.selectedFixtureRows,80)||!countAtMost(v.flowSyntheticRows,512)||!exactKeys(v.rows,labels)||
    !labels.every(k=>row(v.rows[k],v.treeFound)))return false;
  if(!v.treeFound&&(v.scrollTop!==null||v.scrollHeight!==null))return false;
  if(v.treeFound&&![v.scrollTop,v.scrollHeight].every(n=>n===null||countAtMost(n,10000000)))return false;
  return v.selectedFixtureRows===labels.reduce((sum,k)=>sum+v.rows[k].selected,0);
 };
 const event=v=>{
  if(!exactKeys(v,["event","target","ctrl","meta","shift","alt","button","defaultPrevented","selected","ariaSelected","focused","parked"])||
    !["pointerdown","mousedown","pointerup","mouseup","click"].includes(v.event)||![...labels,"other","none"].includes(v.target)||
    ![v.ctrl,v.meta,v.shift,v.alt,v.defaultPrevented].every(exactBool)||
    !(v.button===null||(Number.isSafeInteger(v.button)&&v.button>=-1&&v.button<=4)))return false;
  const flags=[v.selected,v.ariaSelected,v.focused,v.parked];
  return v.target==="none"?flags.every(n=>n===null):flags.every(exactBool);
 };
 return snapshot(x.before)&&snapshot(x.after)&&x.events.every(event)?x:null;
}
// B09 physical gesture ordering; a separate optional, exact-schema receipt
// for the same user click. It never repairs a verdict or leaks coordinates.
export function b09MiddleFocusTimelineFacts(attachment,product){
 const x=readBoundedObservation(attachment,product);
 const labels=["folder","child","first","middle","last","other","none"];
 const eventNames=["pointerdown","mousedown","focusin","scroll","pointerup","mouseup","click"];
 const maybeBool=v=>v===null||exactBool(v);
 const snapshot=v=>exactKeys(v,["sameViewport","scrollTop","listScrolling","rootScrolling","active","middleSelected","middleVisible"])&&
   exactBool(v.sameViewport)&&(v.scrollTop===null||countAtMost(v.scrollTop,10000000))&&
   [v.listScrolling,v.rootScrolling,v.middleSelected,v.middleVisible].every(maybeBool)&&labels.includes(v.active);
 if(!exactKeys(x,["protocol","phase","before","after","events","overflow"])||x.protocol!==1||x.phase!=="middle-focus-timeline"||
   !exactBool(x.overflow)||!Array.isArray(x.events)||x.events.length>24||(x.overflow&&x.events.length!==24))return null;
 const event=v=>exactKeys(v,["event","target","state"])&&eventNames.includes(v.event)&&labels.includes(v.target)&&
   (v.event!=="scroll"||v.target==="none")&&snapshot(v.state)&&v.state.middleVisible===null;
 return snapshot(x.before)&&snapshot(x.after)&&x.events.every(event)?x:null;
}
// B09 observed renderer projection and physical node identity; separate from verdict.
export function b09MiddleWindowIdentityFacts(attachment,product){
 const x=readBoundedObservation(attachment,product,32768);
 const labels=["folder","child","first","middle","last","other","none"];
 const names=["pointerdown","mousedown","pointerup","mouseup","click","scroll","shadow-focusin","shadow-focusout","projection-delivery"];
 const maybeBool=v=>v===null||exactBool(v);
 const signed=v=>v===null||(Number.isSafeInteger(v)&&Math.abs(v)<=10000000);
 const ordinal=v=>v===null||countAtMost(v,164);
 const snapshot=v=>{
  if(!exactKeys(v,["sameViewport","sameList","scrollTop","offsetHeight","windowHeight","stickyTop","stickyBottom","firstOrdinal","lastOrdinal","flowCount","initialMiddleConnected","middleSameInitial","listScrolling","rootScrolling","active","middleSelected"])||
    ![v.sameViewport,v.sameList,v.initialMiddleConnected].every(exactBool)||!(v.scrollTop===null||countAtMost(v.scrollTop,10000000))||
    ![v.offsetHeight,v.windowHeight,v.stickyTop,v.stickyBottom].every(signed)||![v.firstOrdinal,v.lastOrdinal].every(ordinal)||
    !countAtMost(v.flowCount,165)||![v.middleSameInitial,v.listScrolling,v.rootScrolling,v.middleSelected].every(maybeBool)||!labels.includes(v.active))return false;
  return v.flowCount===0?v.firstOrdinal===null&&v.lastOrdinal===null:
    v.firstOrdinal!==null&&v.lastOrdinal!==null&&v.firstOrdinal<=v.lastOrdinal&&v.flowCount<=v.lastOrdinal-v.firstOrdinal+1;
 };
 if(!exactKeys(x,["protocol","phase","before","after","events","overflow"])||x.protocol!==1||x.phase!=="middle-window-identity"||
   !exactBool(x.overflow)||!Array.isArray(x.events)||x.events.length>32||(x.overflow&&x.events.length!==32))return null;
 let downSeen=false,downHadRow=false;
 const event=v=>{
  if(!exactKeys(v,["event","target","related","sameAsPointerDown","state"])||!names.includes(v.event)||!labels.includes(v.target)||
    !labels.includes(v.related)||!maybeBool(v.sameAsPointerDown)||!snapshot(v.state))return false;
  if(!["shadow-focusin","shadow-focusout"].includes(v.event)&&v.related!=="none")return false;
  if(["scroll","projection-delivery"].includes(v.event)&&(v.target!=="none"||v.sameAsPointerDown!==null))return false;
  if(v.event==="pointerdown"&&!downSeen){
   downSeen=true;
   downHadRow=v.target!=="none";
   return v.sameAsPointerDown===(downHadRow?true:null);
  }
  return downHadRow&&v.target!=="none"?exactBool(v.sameAsPointerDown):v.sameAsPointerDown===null;
 };
 return snapshot(x.before)&&snapshot(x.after)&&x.events.every(event)?x:null;
}
export function b09StableHitControlFacts(attachment,product){
 const x=readBoundedObservation(attachment,product);
 const keys=["stableHitObserved","mouseGestureIssued","middleSelected","scrollUnchanged","fiveCopied"];
 if(!exactKeys(x,["protocol",...keys])||x.protocol!==1||!keys.every(k=>exactBool(x[k])))return null;
 return keys.every((k,i)=>i===0||!x[k]||x[keys[i-1]])?x:null;
}
// Exact name across all MIME variants; a duplicate or missing observation
// stays null. Never return raw attachment contents or repair the verdict.
function uniqueFailureAttachment(result,name){
 const items=result?.attachments;
 if(!Array.isArray(items))return null;
 const found=items.filter(a=>a?.name===name);
 return found.length===1&&found[0].contentType==="application/json"?found[0]:null;
}
export function b10FirstFailureFacts(attachment,product,witnessKey){
 const x=readBoundedObservation(attachment,product);
 const phases=witnessKey==="attachment-native-web"?["tree-reopen"]:witnessKey==="attachment-in-flight"?["inline-first-identity","inline-second-identity"]:[];
 if(!exactKeys(x,["protocol","host","phase","rowMatches","rowState","imageCount","identities","viewerCount"])||
   x.protocol!==1||!["desktop","web"].includes(x.host)||!phases.includes(x.phase)||
   ![x.rowMatches,x.imageCount,x.viewerCount].every(nullableCount))return null;
 const r=x.rowState;
 if(r!==null&&(x.rowMatches!==1||!exactKeys(r,["isFile","selected","focused"])||!Object.values(r).every(v=>typeof v==="boolean")))return null;
 const identity=v=>v===null||(exactKeys(v,["sourceKind","matches","width","height"])&&["blob","root-relative","other","missing"].includes(v.sourceKind)&&typeof v.matches==="boolean"&&boundedCount(v.width)&&boundedCount(v.height));
 if(x.identities!==null&&(x.imageCount!==2||!Array.isArray(x.identities)||x.identities.length!==2||!x.identities.every(identity)))return null;
 return x;
}
export function b11ReferenceOpenFacts(attachment,product){
 const x=readBoundedObservation(attachment,product);
 if(!exactKeys(x,["step","activeTab","visibleBody","taskVisible","choicesVisible"])||
   !["choose","selected-tab","visible-body"].includes(x.step)||
   !["multiple","none","chosen","sibling","previous","other"].includes(x.activeTab)||
   !["none","mixed","chosen","sibling","previous","other"].includes(x.visibleBody)||
   typeof x.taskVisible!=="boolean"||typeof x.choicesVisible!=="boolean")return null;
 return x;
}
// A wrapper test.step frame is not the first failed B15 assertion. Use only
// the one known helper's actual stack/location frame, never message-like text.
export function dashboardHelperFailure(errors,product,helper){
 const relative="tests/e2e/helpers/dashboard-card-settings.ts";
 try{
  if(helper?.file!==relative||! /^[a-f0-9]{64}$/.test(helper.hash)||!Array.isArray(errors))return null;
  const f=path.join(product,relative);
  if(fs.realpathSync.native(f)!==f||!fs.lstatSync(f).isFile())return null;
  const raw=fs.readFileSync(f);
  if(hash(raw)!==helper.hash)return null;
  const normalize=x=>x.replaceAll(String.fromCharCode(92),"/");
  const split=x=>x.replaceAll(String.fromCharCode(13),"").split(String.fromCharCode(10));
  const lines=split(raw.toString("utf8"));
  const known=[f,relative,pathToFileURL(f).href].map(normalize);
  const accepted=(line,column)=>{
   if(!Number.isSafeInteger(line)||line<1||line>lines.length||!Number.isSafeInteger(column)||column<1||column>lines[line-1].length+1)return null;
   const source=lines[line-1];
   const has=(values)=>values.some(v=>source.includes(v));
   const category=has(["measured.","const measured"])?"geometry":has(["groups()"])?"groups":has(["Focused","activeElement","focus"])?"focus":has(["fetchBoard","byId(","place("])?"board-persistence":has(["remove","Remove"])?"remove-instance":has(["size()","widthAction","bigger","smaller"])?"size":has(["title()","卡片标题"])?"title":has(["dialog"])?"dialog":has(["tile(","ids("])?"board-instance":"journey";
   return {sourceFile:relative,sourceLine:line,sourceColumn:column,sourceLineSha256:hash(source),context:"B15-card-settings-journey",assertionContext:category};
  };
  for(const error of errors.slice(0,1)){
   const stack=typeof error?.stack==="string"?normalize(stripVTControlCharacters(error.stack)):"";
   for(const rawLine of split(stack)){
    const line=rawLine.trim();
    if(!line.startsWith("at "))continue;
    for(const ident of known){
     const index=line.lastIndexOf(ident+":");
     if(index<=0||![" ","("].includes(line[index-1]))continue;
     const m=/^:([0-9]+):([0-9]+)[)]?$/.exec(line.slice(index+ident.length));
     if(m){const value=accepted(Number(m[1]),Number(m[2]));if(value)return value;}
    }
   }
   const loc=error?.location;
   if(typeof loc?.file==="string"&&known.includes(normalize(loc.file))){
    const value=accepted(loc.line,loc.column);if(value)return value;
   }
  }
  return null;
 }catch{return null;}
}
export function summarizeBrowser(stage,exit,product){
 const w=stage.witness,raw=readPrivate(stage.privateReport), specs=[];
 function walk(group){for(const s of group.specs??[])specs.push(s);for(const sub of group.suites??[])walk(sub);}
 for(const group of raw.suites??[])walk(group);
 const expectedCount=w.titles.length, conf=raw.config,projects=conf?.projects??[];
 const root=path.join(product,"tests/e2e"),exactConfig=conf?.configFile===path.join(product,"playwright.config.ts")&&conf?.rootDir===root&&
  projects.length===1&&projects[0].testDir===root&&projects[0].id===""&&projects[0].name===""&&projects[0].repeatEach===1&&projects[0].retries===0;
 const exact=exactConfig&&exactInventory(specs.map(s=>s.title),w.titles)&&specs.every(s=>s.file===w.file&&s.line===w.line&&s.tests?.length===1&&typeof s.id==="string"&&s.id.length>0)&&new Set(specs.map(s=>s.id)).size===expectedCount;
 let qualified=exact && exit===0&&raw.stats?.expected===expectedCount&&raw.stats.unexpected===0&&raw.stats.skipped===0&&raw.stats.flaky===0&&Array.isArray(raw.errors)&&raw.errors.length===0;
 const cases=specs.map(s=>{
  const t=s.tests?.length===1?s.tests[0]:null,result=t?.results?.length===1?t.results[0]:null;
  const state=["passed","failed","timedOut","skipped","interrupted"].includes(result?.status)?result.status:null;
  if(!t||!result||t.projectName!==""||t.projectId!==""||t.expectedStatus!=="passed"||t.status!=="expected"||state!=="passed"||result.retry!==0||result.error||!Array.isArray(result.errors)||result.errors.length||s.ok!==true)qualified=false;
  const row={title:w.titles.includes(s.title)?s.title:null,titleId:hash(s.title??""),tests:t?1:0,attempts:t?.results?.length??0,state,...(result?.errors?.length?{failure:failure(result.errors,"tests/e2e/"+w.file,product)}:{})};
  const ownedDiagnostic=exactConfig&&w.titles.includes(s.title)&&s.file===w.file&&s.line===w.line&&Boolean(t&&result)&&t.projectName===""&&t.projectId===""&&result.retry===0;
  if(w.key==="versioning-desktop"&&state!=="passed"&&ownedDiagnostic){
   row.fixtureState=gitStageFacts(uniqueFailureAttachment(result,"git-stage-business-state"));
   row.commitTerminalObservation=b03CommitTerminalFacts(uniqueFailureAttachment(result,"B03-ordinary-commit-terminal"),product);
  }
  if(w.key==="discard-native"){
   row.indexWaypoints=ownedDiagnostic?b03DiscardIndexWaypoints(uniqueFailureAttachment(result,"ordinary-discard-index-waypoints"),product):null;
   if(state==="passed"&&(!row.indexWaypoints?.complete||row.indexWaypoints.sizeConsistent!==true||
     row.indexWaypoints.allObservedMatchBaseline!==true))qualified=false;
  }
  if(["attachment-native-web","attachment-in-flight"].includes(w.key)&&state!=="passed"&&ownedDiagnostic){
   row.attachmentObservation=b10FirstFailureFacts(uniqueFailureAttachment(result,"b10-first-failure"),product,w.key);
  }
  if(w.key==="attachment-native-web"&&state!=="passed"&&ownedDiagnostic){
   row.longNoteObservation=b10LongNoteFacts(uniqueFailureAttachment(result,"B10-long-note-inline-image"),product);
   row.inlineScrollObservation=b10InlineScrollFacts(uniqueFailureAttachment(result,"B10-inline-image-scroll-return"),product);
  }
  if(w.key==="tree-desktop-paths"&&state!=="passed"&&ownedDiagnostic){
   row.middleSelectionObservation=b09MiddleSelectionFacts(uniqueFailureAttachment(result,"B09-middle-selection"),product);
  }
  if(w.key==="tree-desktop-paths"&&ownedDiagnostic){
   row.middleFocusTimeline=b09MiddleFocusTimelineFacts(uniqueFailureAttachment(result,"B09-middle-focus-timeline"),product);
   if(s.title==="B09 五项路径复制和锚点定位：真实跨虚拟视口父子选区、右键键盘一次写及拒绝")
    row.middleWindowIdentity=b09MiddleWindowIdentityFacts(uniqueFailureAttachment(result,"B09-middle-window-identity"),product);
  }
  if(w.key==="tree-desktop-stable-hit-control"&&ownedDiagnostic&&s.title==="B09 配对诊断：已稳定可命中的真实中段控制键点击与五项路径复制")
   row.stableHitControl=b09StableHitControlFacts(uniqueFailureAttachment(result,"B09-stable-hit-control"),product);
  if(w.key==="task-links-narrow"&&state!=="passed"&&ownedDiagnostic){
   row.referenceOpenObservation=b11ReferenceOpenFacts(uniqueFailureAttachment(result,"B11-reference-open"),product);
   const close=readBoundedObservation(uniqueFailureAttachment(result,"B11-owned-close"),product);
   row.ownedCloseObservation=exactKeys(close,["closed"])&&close.closed===false?{closed:false}:null;
  }
  if(w.key==="dashboard-native-web"){
   row.phaseObservation=summarizeB15Phases(stage.phaseReceipt,bound.productSource);
   if(!row.phaseObservation.complete)qualified=false;
   const failedPhase=row.phaseObservation.phases.find(p=>p.state==="failed")?.phase;
   if(row.failure&&["B15-02-desktop-journey","B15-06-web-journey"].includes(failedPhase)){
    const helper=dashboardHelperFailure(result.errors,product,bound.dashboardHelper);
    const outerSpecLine=row.failure.sourceLine;
    row.failure={kind:row.failure.kind,category:row.failure.category,outerSpecLine,
      sourceLine:helper?.sourceLine??null,sourceFile:helper?.sourceFile??null,context:helper?.context??"B15-helper-frame-unobserved",
      phase:failedPhase,...(helper&&{sourceColumn:helper.sourceColumn,sourceLineSha256:helper.sourceLineSha256,assertionContext:helper.assertionContext})};
   }
  }
  if(w.key==="reminders-narrow"){
   const names=["B12-empty-right-narrow","B12-form-narrow","B12-long-list-bottom"];
   const shots=names.map(n=>{const found=(result?.attachments??[]).filter(a=>a.name===n&&a.contentType==="image/png");return {name:n,receipt:found.length===1?checkPng(product,found[0]):null};});
   row.originalScreenshots=shots;
   if(shots.some(s=>!s.receipt))qualified=false;
  }
  return row;
 });
 return {verdict:qualified?"passed":"incomplete",reason:qualified?null:"original ordinary browser entry or zero-skip inventory not fully verified",file:w.file,line:w.line,host:w.host,exactInventory:exact,expectedCount,expectedTitleHashes:w.titles.map(hash),observed:specs.length,cases};
}

// Output is source identity and controlled categories only. No command text, message, fixture, log or absolute path.
const qualityKinds = new Set(["typecheck","lint","format","product-build","web-build"]);
const fixedErrorTypes = ["ERR_MODULE_NOT_FOUND","ERR_PACKAGE_PATH_NOT_EXPORTED","MODULE_NOT_FOUND","ERR_UNKNOWN_FILE_EXTENSION","ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL","ELIFECYCLE","TS6059"];
const fixedSymbols = ["open","close","dialog","expect","activeElement","querySelector","querySelectorAll","readFileSync","setDisplayRules","displayPreferences","rejects","toThrow","VERSION_CONFLICT","consume","canRead","length","value","undefined","null"];
// A tsc diagnostic's source is the anchored compiler header, not a path from
// its explanatory text. PNPM may prefix recursive/nested package-relative
// commands; resolve those against the actual tracked package manifests only.
// Never carry an implicit package between interleaved recursive output lines.
// pnpm 12 native recursive output with explicit workspace-concurrency=1 has
// no inline package prefix in a failing child. The first-fail footer names
// its actual cwd (possibly line-wrapped). Bind ONLY the last failed command's
// error block to one exact tracked manifest; never infer earlier or parallel
// output contexts and never publish the raw footer, cwd or command.
// The exact root manifest pins two serial commands. Scope counts are
// independently reconstructed from regular tracked workspace manifests and
// the explicit pnpm-workspace package globs; neither footer nor log invents
// a project, vendor script or workspace owner.
function serialWorkspaceInventory(product,tracked,packages) {
  const workspaceFile="pnpm-workspace.yaml";
  if(!tracked.has(workspaceFile)||!tracked.has("package.json"))return null;
  const anchor=path.join(product,workspaceFile);
  try{
    if(fs.realpathSync.native(product)!==product||fs.realpathSync.native(anchor)!==anchor||!fs.lstatSync(anchor).isFile())return null;
    const text=fs.readFileSync(anchor,"utf8");
    const lines=text.split(/\r?\n/);
    const rows=lines.flatMap((line,i)=>line==="packages:"?[i]:[]);
    if(rows.length!==1)return null;
    const globs=[];
    for(let i=rows[0]+1;i<lines.length;i++){
      const line=lines[i];
      if(!line.trim()||/^\s*#/.test(line))continue;
      if(/^[A-Za-z][A-Za-z0-9_-]*:/.test(line))break;
      const m=/^  - (apps|packages|plugins|vendor|examples\/plugins)\/\*$/.exec(line);
      if(!m)return null;
      globs.push(m[1]);
    }
    if(!globs.includes("packages")||!globs.includes("vendor")||new Set(globs).size!==globs.length)return null;
    const isWorkspace=(base)=>base===""||globs.some(g=>base.startsWith(g+"/")&&/^[A-Za-z0-9_-]+$/.test(base.slice(g.length+1)));
    const baseFor=p=>p==="package.json"?"":p.endsWith("/package.json")?path.posix.dirname(p):null;
    const bases=[...tracked].map(baseFor).filter(b=>b!==null&&isWorkspace(b));
    if(!bases.includes("")||new Set(bases).size!==bases.length||bases.length<3||bases.length>512)return null;
    const projectRows=[];
    for(const base of bases){
      const candidates=packages.filter(p=>p.base===base);
      if(candidates.length!==1)return null;
      const manifest=path.join(product,base,"package.json");
      if(fs.realpathSync.native(manifest)!==manifest||!fs.lstatSync(manifest).isFile())return null;
      projectRows.push(candidates[0]);
    }
    if(new Set(projectRows.map(p=>p.name)).size!==projectRows.length)return null;
    const root=projectRows.find(p=>p.base==="");
    if(root?.packageManager!=="pnpm@12.10.1")return null;
    const vendor=projectRows.filter(p=>p.base.startsWith("vendor/"));
    if(!vendor.length||vendor.some(p=>typeof p.buildTypesScript!=="string"||!p.buildTypesScript.trim()))return null;
    return {root,workspace:projectRows.filter(p=>p.base!==""),vendor,total:projectRows.length};
  }catch{return null;}
}

export function serialFailedTypecheckWorkspace(lines, product, tracked, packages) {
  const serial='pnpm --workspace-concurrency=1 --filter "./vendor/*" run build:types && pnpm -r --workspace-concurrency=1 run typecheck';
  const inventory=serialWorkspaceInventory(product,tracked,packages);
  if(!inventory||inventory.root.typecheckScript!==serial)return null;
  const indices=(match)=>lines.flatMap((line,i)=>match(line)?[i]:[]);
  const starts=indices(line=>line==="$ "+serial);
  const wrappers=indices(line=>line==="Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL");
  const footers=indices(line=>/^\s*× "pnpm recursive run" failed in /.test(line));
  if(starts.length!==1||wrappers.length!==1||footers.length!==1)return null;
  const footer=footers[0],wrapper=wrappers[0],rootStart=starts[0];
  if(footer<=wrapper||wrapper<=rootStart||lines.slice(wrapper+1,footer).some(l=>l.trim()))return null;
  let cwd=/^\s*× "pnpm recursive run" failed in (.+)$/.exec(lines[footer])?.[1];
  if(!cwd)return null;
  let afterFooter=footer+1;
  for(;afterFooter<lines.length;afterFooter++){
    const next=/^\s*│ (.+)$/.exec(lines[afterFooter]);
    if(!next)break;
    cwd+=next[1];
  }
  const after=lines.slice(afterFooter).filter(line=>line.trim());
  if(after.length!==1||!/^\[ELIFECYCLE\] Command failed with exit code [1-9][0-9]*\.$/.test(after[0]))return null;
  const root=product.replaceAll("\\","/").replace(/\/$/,"");
  const candidates=inventory.workspace.filter(p=>root+"/"+p.base===cwd.replaceAll("\\","/"));
  if(candidates.length!==1)return null;
  const workspace=candidates[0];
  // The actual emitting directory must also be the canonical regular project.
  try{
    const directory=path.join(product,workspace.base);
    if(fs.realpathSync.native(directory)!==directory||!fs.lstatSync(directory).isDirectory())return null;
  }catch{return null;}
  let end=wrapper-1;
  while(end>rootStart&&!lines[end].trim())end--;
  if(!/^\[ELIFECYCLE\] Command failed with exit code [1-9][0-9]*\.$/.test(lines[end]))return null;
  let command=end-1;
  while(command>rootStart&&!lines[command].startsWith("$ "))command--;
  if(command<=rootStart)return null;
  const scopes=indices(line=>/^Scope: [0-9]+ of [0-9]+ workspace projects$/.test(line));
  // The pinned pnpm emits no Scope for one selected vendor, and exactly
  // one additional preceding Scope when multiple vendors are selected.
  const vendorCount=inventory.vendor.length,typecheckCount=inventory.workspace.length,total=inventory.total;
  const scopeCount=(i,n)=>lines[i]==="Scope: "+n+" of "+total+" workspace projects";
  const count=vendorCount===1?1:2;
  if(scopes.length!==count||scopes[0]<=rootStart||scopes.at(-1)>=command||
    !scopeCount(scopes.at(-1),typecheckCount))return null;
  if(count===2&&(!scopeCount(scopes[0],vendorCount)||scopes[0]>=scopes[1]||
    lines.slice(rootStart+1,scopes[0]).some(line=>line.trim())))return null;
  const commands=(from,to)=>lines.slice(from,to).filter(line=>line.startsWith("$ ")).map(line=>line.slice(2));
  const vendorObserved=commands(count===2?scopes[0]+1:rootStart+1,scopes.at(-1));
  const vendorExpected=inventory.vendor.map(p=>p.buildTypesScript);
  if(JSON.stringify(vendorObserved.sort())!==JSON.stringify(vendorExpected.sort()))return null;
  const first=lines.slice(count===2?scopes[0]+1:rootStart+1,scopes.at(-1));
  if(first.some(line=>/^\[ELIFECYCLE\]|^Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL|^\s*× "pnpm recursive run" failed in /.test(line)))return null;
  // The first serial command reached its second Scope only after its
  // successful vendor phase; the last failed child must match one actual
  // workspace typecheck script. Earlier commands cannot consume that footer.
  if(typeof workspace.typecheckScript!=="string"||lines[command]!=="$ "+workspace.typecheckScript||
    lines.slice(command+1,end).some(line=>/^\[ELIFECYCLE\]/.test(line)))return null;
  const previous=commands(scopes.at(-1)+1,command), possible=inventory.workspace.filter(p=>p.base!==workspace.base&&typeof p.typecheckScript==="string").map(p=>p.typecheckScript);
  for(const observed of previous){const i=possible.indexOf(observed);if(i<0)return null;possible.splice(i,1);}
  if(lines.slice(scopes.at(-1)+1,command).some(line=>/^\[ELIFECYCLE\]|^Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL/.test(line)))return null;
  if(!lines.slice(command+1,end).some(line=>/\berror\s+TS[0-9]{4,5}\s*:/.test(line)))return null;
  return {workspace:{...workspace,scopeCounts:{vendor:vendorCount,typecheck:typecheckCount,total,observed:count}},from:command+1,to:end};
}

export function typeDiagnosticLocation(text,product,tracked,packages,serialWorkspace=null) {
  let tail=text.trimStart(), workspace=null, invalidWorkspace=false, prefixSeen=false;
  const canonical=(base,raw)=>{
    if(typeof raw!=="string"||raw.length>600||! /^[A-Za-z0-9_@./-]+$/.test(raw))return null;
    if(raw.startsWith("/")||/^[A-Za-z]:/.test(raw))return null;
    const value=path.posix.normalize(base?base+"/"+raw:raw);
    return value==="."?"":value===".."||value.startsWith("../")||value.startsWith("/")?null:value;
  };
  const packageAt=(base)=>packages.filter(p=>p.base===base);
  const prefixPattern=/^([A-Za-z0-9_@./-]+)\s+(?:typecheck|build|lint):\s*/;
  for(let n=0;n<8;n++){
    const prefix=prefixPattern.exec(tail);
    if(!prefix)break;
    prefixSeen=true;
    tail=tail.slice(prefix[0].length);
    if(invalidWorkspace)continue;
    const ref=prefix[1], candidates=new Map();
    // PNPM's first prefix is relative to the workspace root. A nested prefix
    // may be relative to its outer package or an actual root-relative package;
    // accept the unique manifest identity, never choose between two plausible CWDs.
    const bases=workspace?[canonical(workspace.base,ref),canonical("",ref)]:[canonical("",ref)];
    for(const base of new Set(bases))if(base!==null)for(const p of packageAt(base))candidates.set(p.base,p);
    for(const p of packages)if(p.name===ref)candidates.set(p.base,p);
    if(candidates.size!==1){invalidWorkspace=true;workspace=null;}else workspace=[...candidates.values()][0];
  }
  if(prefixPattern.test(tail)){invalidWorkspace=true;workspace=null;}
  const serialBound=!prefixSeen&&!invalidWorkspace&&Boolean(serialWorkspace);
  if(serialBound)workspace=serialWorkspace;
  const error=/\berror\s+(TS[0-9]{4,5})\s*:/.exec(tail);
  if(!error)return null;
  const identity=workspace?{workspacePackage:workspace.name,...(workspace.base?{workspace:workspace.base}:{}),
    ...(serialBound?{workspaceEvidence:"verified-serial-failure-footer",workspaceScopeCounts:workspace.scopeCounts}:{})}:{};
  const unresolved=(reason)=>({code:error[1],resolution:reason,...identity});
  const header=/^(.{1,600}?)\((\d+),(\d+)\)\s*:\s*error\s+(TS[0-9]{4,5})\s*:/.exec(tail)
      ?? /^(.{1,600}?):(\d+):(\d+)\s*(?:-\s*|:\s*)error\s+(TS[0-9]{4,5})\s*:/.exec(tail);
  if(!header)return unresolved("unresolved-diagnostic-header");
  if(invalidWorkspace)return unresolved("unresolved-package-prefix");
  const raw=header[1].replaceAll("\\","/"), root=product.replaceAll("\\","/").replace(/\/$/,"");
  const number=(v)=>{const n=Number(v);return Number.isSafeInteger(n)&&n>0&&n<=1000000?n:null;};
  const line=number(header[2]),column=number(header[3]);
  if(!line||!column)return unresolved("unresolved-coordinate");
  const resolved=(file,resolution)=>({code:header[4],file,line,column,resolution,...identity});
  if(raw.startsWith(root+"/")){
    const file=canonical("",raw.slice(root.length+1));
    return file&&tracked.has(file)?resolved(file,"absolute-product-path"):unresolved("unresolved-product-path");
  }
  if(raw.startsWith("/")||/^[A-Za-z]:/.test(raw))return unresolved("unresolved-outside-product");
  if((prefixSeen||serialBound)&&workspace){
    // Resolve before excluding parent segments, because tsc can legitimately
    // report ../another-package/src/file.ts from this known package directory.
    const file=canonical(workspace.base,raw);
    return file&&tracked.has(file)?resolved(file,serialBound?"serial-failed-workspace-relative-path":"package-relative-path"):unresolved("unresolved-package-relative-path");
  }
  const value=canonical("",raw);
  if(!value||raw.split("/").includes(".."))return unresolved("unresolved-relative-path");
  const suffix=[...tracked].filter(f=>f===value||f.endsWith("/"+value));
  if(suffix.length!==1)return unresolved(suffix.length?"unresolved-ambiguous-path":"unresolved-relative-path");
  if(suffix[0]!==value&&!value.includes("/"))return unresolved("unresolved-insufficient-suffix");
  return resolved(suffix[0],suffix[0]===value?"root-tracked-path":"unique-tracked-suffix");
}

export function compilerHeaderCounts(detailed, derived) {
  const key=row=>typeof row.file==="string"&&Number.isSafeInteger(row.line)&&row.line>0&&Number.isSafeInteger(row.column)&&row.column>0&&/^TS[0-9]{4,5}$/.test(row.code??"")?
    JSON.stringify([row.file,row.line,row.column,row.code]):null;
  const headerKeys=detailed.map(key).filter(Boolean);
  const derivedRows=derived.filter(row=>row.kind==="typescript-error");
  const derivedKeys=derivedRows.map(key).filter(Boolean);
  const a=new Set(headerKeys), b=new Set(derivedKeys);
  return {headerRows:detailed.length,locatedHeaderRows:headerKeys.length,uniqueLocatedHeaders:a.size,duplicateLocatedHeaderRows:headerKeys.length-a.size,
    unlocatedHeaderRows:detailed.length-headerKeys.length,derivedRows:derivedRows.length,unlocatedDerivedRows:derivedRows.length-derivedKeys.length,locatedDerivedRows:derivedKeys.length,uniqueLocatedDerived:b.size,duplicateLocatedDerivedRows:derivedKeys.length-b.size,
    headerOnly:[...a].filter(k=>!b.has(k)).length,derivedOnly:[...b].filter(k=>!a.has(k)).length};
}
export function qualityDiagnostics(stage, log, product, trackedFiles, exitCode=null) {
  if (!qualityKinds.has(stage)) throw Error("unknown quality diagnostic stage");
  const tracked = new Set(trackedFiles);
  const byName=new Map();
  for(const f of tracked){const name=path.posix.basename(f);const rows=byName.get(name)??[];rows.push(f);byName.set(name,rows);}
  const size = fs.statSync(log).size;
  const cap = 12 * 1024 * 1024;
  let bytes;
  if (size <= cap) bytes=fs.readFileSync(log);
  else {
    const fd=fs.openSync(log,"r");
    try {
      const first=Buffer.alloc(cap/2),last=Buffer.alloc(cap/2);
      fs.readSync(fd,first,0,first.length,0);fs.readSync(fd,last,0,last.length,size-last.length);
      bytes=Buffer.concat([first,Buffer.from("\n"),last]);
    } finally { fs.closeSync(fd); }
  }
  const lines=stripVTControlCharacters(bytes.toString("utf8")).split(/\r?\n/);
  const packageNames=new Set();
  const packages=[];
  for(const p of tracked){
    if(p!=="package.json"&&!p.endsWith("/package.json"))continue;
    try {
      const data=JSON.parse(fs.readFileSync(path.join(product,p),"utf8"));
      const name=data.name;
      if(typeof name==="string"&&/^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(name)){
        packageNames.add(name);packages.push({base:p==="package.json"?"":path.posix.dirname(p),name,
          typecheckScript:data.scripts?.typecheck,buildTypesScript:data.scripts?.["build:types"],packageManager:data.packageManager});
      }
      for(const key of ["dependencies","devDependencies","peerDependencies","optionalDependencies"]){
        for(const n of Object.keys(data[key]??{}))if(/^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(n))packageNames.add(n);
      }
    }catch{}
  }
  const result=[],seen=new Set();
  const max=stage==="typecheck"?4096:stage==="lint"?1024:100;
  let omittedUnique=0;
  const detailedTypeErrors=[], lintChecks=[], detailedLint=[];
  let typeErrorLines=0, omittedTypeRows=0, omittedLintRows=0;
  const qualityLimit=8192;
  function addDetailed(list,row,kind){
    if(list.length>=qualityLimit){
      if(kind==="type")omittedTypeRows++;else omittedLintRows++;
      return;
    }
    list.push(Object.fromEntries(Object.entries(row).filter(([,v])=>v!==null&&v!==undefined&&v!=="")));
  }
  function noteLintCheck(name,state,extra={}){
    const row={name,state,...extra};
    if(!lintChecks.some(v=>JSON.stringify(v)===JSON.stringify(row)))lintChecks.push(row);
  }
  function add(row) {
    if(!row.file && !row.code && !row.package && !row.requestedRepoPath && !row.kind)return;
    const clean=Object.fromEntries(Object.entries(row).filter(([,v])=>v!==null&&v!==undefined&&v!==""));
    const key=JSON.stringify(clean);
    if(seen.has(key))return;
    seen.add(key);
    if(result.length>=max){omittedUnique++;return;}
    result.push(clean);
  }
  function trackedPath(raw,workspace) {
    if(typeof raw!=="string"||raw.length>600)return null;
    let value=raw.replaceAll("\\","/");
    if(value.startsWith(product.replaceAll("\\","/")+"/"))value=value.slice(product.length+1);
    else if(value.startsWith("/")||/^[A-Za-z]:/.test(value))return null;
    value=path.posix.normalize(value);
    if(!/^[A-Za-z0-9_@./-]+$/.test(value)||value.startsWith("../")||value.includes("/../"))return null;
    if(tracked.has(value))return value;
    if(workspace) {
      const candidate=path.posix.normalize(workspace+"/"+value);
      if(tracked.has(candidate))return candidate;
    }
    const suffix=(byName.get(path.posix.basename(value))??[]).filter(p=>p.endsWith("/"+value));
    return suffix.length===1?suffix[0]:null;
  }
  function owner(file){
    if(!file)return null;
    return packages.filter(p=>!p.base||file.startsWith(p.base+"/")).sort((a,b)=>b.base.length-a.base.length)[0]?.name??null;
  }
  function provenSpecifier(spec,file){
    if(typeof spec!=="string"||spec.length>240||!/^[A-Za-z0-9_@./-]+$/.test(spec)||!file||!tracked.has(file))return null;
    try {
      const importer=fs.readFileSync(path.join(product,file),"utf8");
      return importer.includes(JSON.stringify(spec))||importer.includes("'"+spec+"'")?spec:null;
    }catch{return null;}
  }
  function requestModule(spec,file){
    if(typeof spec!=="string"||spec.length>240||!/^[A-Za-z0-9_@./-]+$/.test(spec))return {};
    if(spec.startsWith("./")||spec.startsWith("../")){
      if(!file)return {};
      const resolved=path.posix.normalize(path.posix.dirname(file)+"/"+spec);
      if(resolved.startsWith("../")||resolved.startsWith("/")||resolved.includes("/../"))return {};
      // A missing target is reportable only when the exact legal relative import is in the pinned tracked importer.
      try {
        const importer=fs.readFileSync(path.join(product,file),"utf8");
        if(!importer.includes(JSON.stringify(spec))&&!importer.includes("'"+spec+"'"))return {};
        return {requestedRepoPath:resolved,package:owner(file)};
      }catch{return {};}
    }
    const parts=spec.split("/");
    const name=spec.startsWith("@")?parts.slice(0,2).join("/"):parts[0];
    return packageNames.has(name)?{package:name}:{};
  }
  const lineNumber=(n)=>{const v=Number(n);return Number.isSafeInteger(v)&&v>0&&v<=1000000?v:null;};
  const pathPattern=/(?:[A-Za-z]:)?\/?(?:[A-Za-z0-9_@.-]+\/)*[A-Za-z0-9_@.-]+\.(?:[cm]?[jt]sx?|css|json|md|mjs|cjs|yaml|yml)(?::(\d+)(?::(\d+))?|\((\d+),(\d+)\))?/g;
  // The two builds execute their original PNPM commands. Decode actual Vite/Rollup/esbuild product errors
  // separately from PNPM lifecycle wrappers, and only publish a legal source/module/symbol identity.
  const building=stage==="product-build"||stage==="web-build";
  const layers=new Map(), productErrors=[], wrapperErrors=[];
  let observedPackage=null, tool="pnpm", phase="original-command", pendingProduct=null, productOccurrence=0;
  function packageFromRef(raw){
    if(typeof raw!=="string")return null;
    const f=trackedPath(raw,null);
    if(f)return owner(f);
    const direct=requestModule(raw,null).package;
    if(direct)return direct;
    const matches=[...raw.replaceAll("\\","/").matchAll(/(?:^|\/)node_modules\/((?:@[A-Za-z0-9_.-]+\/)?[A-Za-z0-9_.-]+)/g)];
    for(const m of matches.reverse())if(packageNames.has(m[1]))return m[1];
    return null;
  }
  function realSymbol(raw,file){
    if(typeof raw!=="string"||!/^[A-Za-z_$][A-Za-z0-9_$]{0,100}$/.test(raw)||!file||!tracked.has(file))return null;
    try{
      const source=fs.readFileSync(path.join(product,file),"utf8");
      const escaped=[...raw].map(c=>c==="$"?"\\$":c).join("");
      return new RegExp("(^|[^A-Za-z0-9_$])"+escaped+"([^A-Za-z0-9_$]|$)").test(source)?raw:null;
    }catch{return null;}
  }
  function importForSymbol(raw,file){
    if(!realSymbol(raw,file))return {};
    try{
      const src=fs.readFileSync(path.join(product,file),"utf8");
      for(const m of src.matchAll(/(?:\bimport\s+|\bexport\s+)[^;]{0,3000}?\bfrom\s*["']([^"']+)["']/g)){
        const before=m[0].split(/\bfrom\s*["']/)[0];
        const safe=[...raw].map(c=>c==="$"?"\\$":c).join("");
        if(new RegExp("(^|[^A-Za-z0-9_$])"+safe+"([^A-Za-z0-9_$]|$)").test(before))return requestModule(m[1],file);
      }
    }catch{}
    return {};
  }
  function missingRepoPath(raw){
    if(typeof raw!=="string"||raw.length>600)return null;
    let p=raw.replaceAll("\\","/");
    if(p.startsWith("file://"))p=p.slice(7);
    if(p.startsWith(product.replaceAll("\\","/")+"/"))p=p.slice(product.length+1);
    else if(p.startsWith("/")||/^[A-Za-z]:/.test(p))return null;
    p=path.posix.normalize(p);
    if(!/^(?:apps|packages|plugins|scripts)\/[A-Za-z0-9_@./-]+$/.test(p)||p.includes("/../"))return null;
    // Only a canonical path in a known tracked workspace/source directory is publishable, even when the file is missing.
    const parent=path.posix.dirname(p);
    if(![...tracked].some(f=>f.startsWith(parent+"/"))&&!packages.some(v=>v.base&&p.startsWith(v.base+"/")))return null;
    return p;
  }
  function identifyLayer(){
    return {package:observedPackage,tool,phase};
  }
  function noteLayer(){
    const id=JSON.stringify(identifyLayer());
    if(!layers.has(id))layers.set(id,{...identifyLayer(),firstProductError:null,wrapperErrors:[]});
    return layers.get(id);
  }
  function recordProductError(row){
    if(!building)return;
    const layer=noteLayer();
    const safe=Object.fromEntries(Object.entries({...row,layer:identifyLayer()}).filter(([,v])=>v!==null&&v!==undefined&&v!==""));
    const key=JSON.stringify(safe);
    if(!productErrors.some(v=>JSON.stringify(v)===key)&&productErrors.length<64)productErrors.push(safe);
    if(!layer.firstProductError)layer.firstProductError=safe;
    else if(layer.firstProductError.occurrence===safe.occurrence&&(!layer.firstProductError.file||!layer.firstProductError.symbol)&&(safe.file||safe.symbol))
      layer.firstProductError={...layer.firstProductError,...safe};
    add(safe);
  }
  function recordWrapper(code){
    const layer=noteLayer();
    if(!layer.wrapperErrors.includes(code))layer.wrapperErrors.push(code);
    const row={kind:"lifecycle-wrapper",code,layer:identifyLayer()};
    if(!wrapperErrors.some(v=>JSON.stringify(v)===JSON.stringify(row)))wrapperErrors.push(row);
  }
  const serialFailure=stage==="typecheck"&&size<=cap?serialFailedTypecheckWorkspace(lines,product,tracked,packages):null;
  let previous=null, styleFile=null, activeLintChecker=null;
  for(let i=0;i<lines.length;i++){
    const text=lines[i];
    if(building){
      const named=/^\s*>\s+((?:@[a-z0-9._-]+\/)?[a-z0-9._-]+)@[0-9][^ ]*\s+build\b/i.exec(text)?.[1]??null;
      if(named&&packageNames.has(named)){observedPackage=named;tool="pnpm";phase="package-build";pendingProduct=null;noteLayer();}
      if(/^\s*>\s*(?:pnpm.*?&&\s*)?electron-vite build\b/.test(text)){tool="electron-vite";phase="desktop-wrapper";noteLayer();}
      if(/\bvite v[0-9].*building SSR bundle/i.test(text)){tool="vite";phase="ssr-bundle";noteLayer();}
      else if(/\bvite v[0-9].*building.*production/i.test(text)){tool="vite";phase="renderer-or-web-bundle";noteLayer();}
      if(/\besbuild\b.*\bbuild/i.test(text)){tool="esbuild";phase="bundle";noteLayer();}
    }
    const work=/^((?:apps|packages|plugins)\/[a-zA-Z0-9_.-]+)\s+(?:typecheck|build|lint):/.exec(text)?.[1]??null;
    const ts=/\bTS[0-9]{4,5}\b/.exec(text)?.[0]??null;
    const lint= /\b(eslint|typescript-eslint|oxc|react|jsx-a11y|import|unicorn|jsdoc|vitest|nextjs|huhu-scheduling|huhu-shared-layout|huhu-date-inputs|huhu-terminal|huhu-plugin-boundaries)\(([a-z0-9-]{1,60})\)/.exec(text);
    const explicit=fixedErrorTypes.find(code=>text.includes(code))??null;
    const unresolved=/Could not resolve\s+["']([^"']+)["']\s+from\s+["']([^"']+)["']|Failed to resolve import\s+["']([^"']+)["']\s+from\s+["']([^"']+)["']|Cannot find (?:module|package)\s+["']([^"']+)["']/i.exec(text);
    const kind=ts?"typescript-error":lint?"lint-rule":unresolved?"module-resolution":explicit?"tool-error-code":/\b(?:SyntaxError|RollupError|TransformError|ParseError)\b/.test(text)?"syntax-or-transform":/\b(?:error|failed)\b|[×✖]/i.test(text)?"tool-error":null;
    const code=ts??(lint?lint[1]+"("+lint[2]+")":explicit);
    if(kind)previous={kind,code,index:i,workspace:work};
    const current=(kind?{kind,code,index:i,workspace:work}:previous&&i-previous.index<=8?previous:null);
    const matches=[...text.matchAll(pathPattern)];
    const typeLocation=stage==="typecheck"?typeDiagnosticLocation(text,product,tracked,packages,
      serialFailure&&i>=serialFailure.from&&i<serialFailure.to?serialFailure.workspace:null):null;
    // Never attribute a TypeScript diagnostic to a path appearing only in its
    // type explanation or later interleaved package continuation lines.
    const paths=stage==="typecheck"?(typeLocation?.file?[{file:typeLocation.file,line:typeLocation.line,column:typeLocation.column}]:[]):matches.map(m=>{const loc=/(?:\:\d+(?:\:\d+)?|\(\d+,\d+\))$/.exec(m[0]);const file=trackedPath(loc?m[0].slice(0,loc.index):m[0],work??current?.workspace);return {file,line:lineNumber(m[1]??m[3]),column:lineNumber(m[2]??m[4])};}).filter(row=>row.file);
    if(stage==="typecheck"&&/\berror\s+TS[0-9]{4,5}\s*:/.test(text)){
      typeErrorLines++;
      const row=paths[0]??{};
      const rawSpecifier=unresolved?.[1]??unresolved?.[3]??unresolved?.[5];
      const requestedSpecifier=provenSpecifier(rawSpecifier,row.file);
      addDetailed(detailedTypeErrors,{kind:"typescript-error",errorOrdinal:typeErrorLines,code:typeLocation?.code??ts,...row,
        resolution:typeLocation?.resolution??"unresolved-diagnostic-header",
        workspace:typeLocation?.workspace,workspacePackage:typeLocation?.workspacePackage,workspaceEvidence:typeLocation?.workspaceEvidence,workspaceScopeCounts:typeLocation?.workspaceScopeCounts,
        package:owner(row.file)??typeLocation?.workspacePackage??null,
        ...(requestedSpecifier&&{requestedSpecifier}),...requestModule(rawSpecifier,row.file)},"type");
    }
    if(ts&&paths.length){
      const named=/Property ['"]([A-Za-z_$][A-Za-z0-9_$]*)['"] does not exist|Cannot find name ['"]([A-Za-z_$][A-Za-z0-9_$]*)['"]/.exec(text);
      const row=paths[0],symbol=realSymbol(named?.[1]??named?.[2],row.file);
      if(symbol)add({kind:"typescript-error",code:ts,...row,symbol,package:owner(row.file)});
    }
    if(building){
      const rollup=/["']([A-Za-z_$][A-Za-z0-9_$]*)["'] is not exported by ["']([^"']+)["'](?:,?\s*imported by ["']([^"']+)["'])?/i.exec(text);
      const esbuild=/No matching export in ["']([^"']+)["'] for import ["']([A-Za-z_$][A-Za-z0-9_$]*)["']/i.exec(text);
      const missing=/Could not load\s+["']?([^"'\s]+)["']?(?:\s*\(imported by\s+([^)]*)\))?|ENOENT: no such file or directory, (?:open|stat|lstat) ['"]([^"']+)["']/i.exec(text);
      if(rollup||esbuild){
        const rawSymbol=rollup?.[1]??esbuild?.[2], exporter=rollup?.[2]??esbuild?.[1], importer=rollup?.[3];
        const file=trackedPath(importer,work)??paths.find(p=>p.file!==trackedPath(exporter,work))?.file??null;
        const exportFile=trackedPath(exporter,work);
        const row={occurrence:++productOccurrence,kind:"missing-export",file,exportFile,exporterPackage:packageFromRef(exporter),importerPackage:owner(file),symbol:realSymbol(rawSymbol,file),...importForSymbol(rawSymbol,file),line:paths.find(p=>p.file===file)?.line??null};
        pendingProduct={row,rawSymbol,index:i};
        recordProductError(row);
      }else if(missing){
        const requested=missing[1]??missing[3], importer=missing[2];
        const file=trackedPath(importer,work)??paths.find(p=>p.file!==trackedPath(requested,work))?.file??null;
        const row={occurrence:++productOccurrence,kind:"missing-source",file,missingRepoPath:missingRepoPath(requested),...requestModule(requested,file),importerPackage:owner(file),line:paths.find(p=>p.file===file)?.line??null};
        pendingProduct={row,index:i};recordProductError(row);
      }else if(unresolved){
        const spec=unresolved[1]??unresolved[3]??unresolved[5],from=unresolved[2]??unresolved[4];
        const file=stage==="typecheck"?(typeLocation?.file??null):(trackedPath(from,work)??paths[0]?.file??null);
        const row={occurrence:++productOccurrence,kind:"module-resolution",file,...requestModule(spec,file),...(packageFromRef(spec)?{package:packageFromRef(spec)}:{}),importerPackage:owner(file),line:paths.find(p=>p.file===file)?.line??null};
        pendingProduct={row,index:i};recordProductError(row);
      }else if(pendingProduct&&i-pendingProduct.index<=8&&paths.length&&!pendingProduct.row.file){
        const row=paths.find(p=>p.file!==pendingProduct.row.exportFile);
        if(row){
          const enriched={...pendingProduct.row,...row,importerPackage:owner(row.file),symbol:realSymbol(pendingProduct.rawSymbol,row.file),...importForSymbol(pendingProduct.rawSymbol,row.file)};
          pendingProduct.row=enriched;recordProductError(enriched);
        }
      }else if(paths.length&&/\b(?:SyntaxError|RollupError|TransformError|ParseError|Unexpected token|Build failed|ERROR:)\b/i.test(text)){
        const row=paths[0];recordProductError({occurrence:++productOccurrence,kind:"syntax-or-transform",...row,package:owner(row.file)});
      }
      if(explicit&&["ELIFECYCLE","ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL"].includes(explicit))recordWrapper(explicit);
    }
    if(stage==="lint"){
      const bare=text.trim();
      const totals=/\bFound (\d+) warnings? and (\d+) errors?\.?/.exec(text);
      if(totals)noteLintCheck("oxlint",Number(totals[2])?"failed":"passed",{warnings:Number(totals[1]),errors:Number(totals[2])});
      if(/lint 样例.*反证通过/.test(text))noteLintCheck("lint-rules-fixtures","passed");
      if(/(?:与 lint 样例不符|lint 样例预期至少有一个违规|lint 只检查了)/.test(text))
        noteLintCheck("lint-rules-fixtures","failed");
      if(/界面颜色检查：OK/.test(text))noteLintCheck("check-ui-colors","passed");
      if(/界面代码里有 \d+ 处硬编码颜色/.test(text)){
        activeLintChecker="check-ui-colors";
        noteLintCheck(activeLintChecker,"failed",{errors:Number(/有 (\d+) 处/.exec(text)?.[1])});
      }
      const checker=/\b(check-css-(?:layers|classes|ownership|duplicates))：([^\r\n]*)/.exec(text);
      if(checker){
        const failure=/^(\d+) 处(?:新增重复|问题)/.exec(checker[2]);
        if(failure){activeLintChecker=checker[1];noteLintCheck(checker[1],"failed",{errors:Number(failure[1])});}
        else if(checker[2].includes("通过")){activeLintChecker=null;noteLintCheck(checker[1],"passed");}
      }
      const loc=paths.find(row=>row.line)??paths[0];
      if(loc&&activeLintChecker&&activeLintChecker!=="check-css-ownership"){
        let rule=activeLintChecker;
        if(activeLintChecker==="check-css-layers"){
          if(text.includes("@import 必须带 layer(...)"))rule="css-layer-import";
          else if(text.includes("规则不在 @layer 内"))rule="css-unlayered-rule";
          else if(text.includes("层序声明与规定不一致"))rule="css-layer-order";
          else if(text.includes("不分层白名单里只能有第三方选择器"))rule="css-unlayered-owner";
        }
        const quotedImport=/@import 必须带 layer\(\.\.\.\)：["']([^"']+)["']/.exec(text)?.[1];
        const requestedSpecifier=provenSpecifier(quotedImport,loc.file);
        addDetailed(detailedLint,{kind:"repo-lint-source",checker:activeLintChecker,rule,...loc,
          ...(requestedSpecifier&&{requestedSpecifier}),...requestModule(quotedImport,loc.file)},"lint");
      }
      const authorBoundary=/\[([a-z][a-z0-9-]{0,60})\]\s+请使用 /.exec(text);
      if(authorBoundary&&loc&&new Set(["plugin-id-in-core","plugin-class-in-core","page-title-in-core","theme-branch","token-redefinition","shared-control-override","private-motion","literal-color","private-visual-alias"]).has(authorBoundary[1])){
        noteLintCheck("check-ui-authors","failed");
        addDetailed(detailedLint,{kind:"repo-lint-source",checker:"check-ui-authors",rule:authorBoundary[1],...loc},"lint");
      }
      const ownership=/^\s*类 \.([A-Za-z_][\w-]{0,100}) 定义在 ([A-Za-z0-9_+.-]+) 的样式里，却被 ([A-Za-z0-9_、.-]+) 使用/.exec(text);
      if(ownership&&activeLintChecker==="check-css-ownership"){
        const allowedOwners=new Set(["ui","editor","workbench",...packages.map(p=>p.base.split("/")[1]).filter(Boolean)]);
        const owners=ownership[2].split("+"),users=ownership[3].split("、");
        if([...owners,...users].every(v=>allowedOwners.has(v))){
          const name=ownership[1];
          const pattern=new RegExp("\\."+name+"(?![A-Za-z0-9_-])");
          const sourceTracked=[...tracked].some(file=>{
            if(!file.endsWith(".css")||!owners.includes(file.split("/")[1]))return false;
            try{return pattern.test(fs.readFileSync(path.join(product,file),"utf8"));}catch{return false;}
          });
          addDetailed(detailedLint,{kind:"repo-lint-class",checker:activeLintChecker,rule:"css-ownership",...(sourceTracked&&{className:name}),owners,users},"lint");
        }
      }
      const annotation=/^\s*(?:::error|##\[error\])/.test(text);
      if(annotation&&loc){
        const annLine=/\bline=(\d+)/.exec(text)?.[1],annCol=/\bcol=(\d+)/.exec(text)?.[1];
        addDetailed(detailedLint,{kind:"lint-annotation",checker:"oxlint",rule:lint?lint[1]+"("+lint[2]+")":null,
          ...loc,line:loc.line??lineNumber(annLine),column:loc.column??lineNumber(annCol)},"lint");
      }
      if(paths.length===1&&(bare===paths[0].file||trackedPath(bare,work)===paths[0].file))styleFile=paths[0].file;
      const style=/^\s*(\d+):(\d+)\s+[✖×]\s+.*?\s+([a-z][a-z0-9/]*(?:-[a-z0-9]+)+)\s*$/.exec(text);
      if(style&&styleFile){
        const row={kind:"stylelint",code:style[3],file:styleFile,line:lineNumber(style[1]),column:lineNumber(style[2]),package:owner(styleFile)};
        add(row);addDetailed(detailedLint,row,"lint");noteLintCheck("stylelint","failed");
      }
      if(lint&&loc)addDetailed(detailedLint,{kind:"lint-rule",checker:"oxlint",rule:lint[1]+"("+lint[2]+")",...loc},"lint");
    }
    if(unresolved){
      const spec=unresolved[1]??unresolved[3]??unresolved[5],from=unresolved[2]??unresolved[4];
      const file=trackedPath(from,work)??paths[0]?.file??null;
      add({kind:"module-resolution",code,file,...requestModule(spec,file),line:paths.find(p=>p.file===file)?.line??null});
    }
    for(const row of paths){
      if(stage==="format")add({kind:"formatting",file:row.file});
      else if(current)add({kind:current.kind,code:current.code,...row,package:owner(row.file)});
    }
    if(code&&!paths.length)add({kind:kind??"tool-error-code",code});
  }
  if(!result.length&&exitCode!==0)add({kind:"tool-exited-with-no-safe-source-location"});
  const located=(v)=>Boolean(v&&(v.file||v.exportFile||v.missingRepoPath||v.requestedRepoPath||v.package||v.symbol));
  const byFirst=productErrors.filter(v=>v.occurrence===productErrors[0]?.occurrence);
  const first=byFirst.reduce((row,v)=>({...row,...v}),null);
  const firstLocated=productErrors.find(located)??null;
  return {...(Number.isSafeInteger(exitCode)&&exitCode>=0?{commandExitCode:exitCode,diagnosticOnly:true}:{}),logBytes:size,observedLogSha256:hash(bytes),scanTruncated:size>cap,limitedRows:omittedUnique>0,omittedUniqueDiagnostics:omittedUnique,diagnostics:result,
    ...(stage==="typecheck"?{typeErrorLines,detailedTypeErrors,omittedTypeRows,allObservedTypeErrorsRetained:size<=cap&&omittedTypeRows===0,headerInventory:compilerHeaderCounts(detailedTypeErrors,result)}:{}),
    ...(stage==="lint"?{lintChecks,detailedLint,omittedLintRows}:{}),...(building?{firstProductError:first,productErrorLocated:located(first),firstLocatedProductError:firstLocated,productErrors,wrapperErrors,layers:[...layers.values()]}:{})};
}
