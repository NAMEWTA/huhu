// Exact-source CI receipts. All app/browser output, traces, paths and test data remain private.
import fs from "node:fs";
import path from "node:path";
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
  const complete=one&&exactInventory(wanted.map(({v})=>v.title),c.titles)&&wanted.length===c.count&&new Set(cases.map(v=>v.id)).size===cases.length&&json.numTotalTests===cases.length&&
    (selected?outside.every(({row})=>["pending","skipped","todo","disabled"].includes(row.status)):outside.length===0);
  const intended=wanted.map(({row})=>row);
  const counts={total:intended.length,passed:intended.filter(v=>v.status==="passed").length,failed:intended.filter(v=>v.status==="failed").length,skippedOrOther:intended.filter(v=>!["passed","failed"].includes(v.status)).length};
  const pass=complete&&unhandled&&exit===0&&json.success===true&&counts.passed===c.count&&json.numPassedTests===c.count&&json.numFailedTests===0&&(selected||json.numPendingTests===0&&(json.numTodoTests??0)===0);
  return {verdict:pass?"passed":"incomplete",reason:pass?null:"original bound intended suite missing or not fully passed",selection:c.mode,file:c.file,expectedCount:c.count,exactFile:one,exactInventory:complete,zeroUnhandled:unhandled,counts,expectedTitleHashes:c.titles.map(hash),cases:intended,outsideSelectionCases:outside.map(({row})=>({id:row.id,titleId:row.titleId,status:row.status})),outsideSelectionRegistered:outside.length,outsideSelectionNotRun:outside.filter(({row})=>["pending","skipped","todo","disabled"].includes(row.status)).length,outsideSelectionUnexpectedExecuted:outside.filter(({row})=>["passed","failed"].includes(row.status)).length,outsideSelectionActualStates:outside.reduce((v,{row})=>({...v,[row.status]:(v[row.status]??0)+1}),{})};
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
  if(w.key==="versioning-desktop"&&state!=="passed"){
   const found=(result?.attachments??[]).filter(a=>a.name==="git-stage-business-state"&&a.contentType==="application/json");
   row.fixtureState=found.length===1?gitStageFacts(found[0]):null;
  }
  if(w.key==="dashboard-native-web"){
   row.phaseObservation=summarizeB15Phases(stage.phaseReceipt,bound.productSource);
   if(!row.phaseObservation.complete)qualified=false;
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
export function typeDiagnosticLocation(text,product,tracked,packages) {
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
  const error=/\berror\s+(TS[0-9]{4,5})\s*:/.exec(tail);
  if(!error)return null;
  const identity=workspace?{workspacePackage:workspace.name,...(workspace.base?{workspace:workspace.base}:{})}:{};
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
  if(prefixSeen&&workspace){
    // Resolve before excluding parent segments, because tsc can legitimately
    // report ../another-package/src/file.ts from this known package directory.
    const file=canonical(workspace.base,raw);
    return file&&tracked.has(file)?resolved(file,"package-relative-path"):unresolved("unresolved-package-relative-path");
  }
  const value=canonical("",raw);
  if(!value||raw.split("/").includes(".."))return unresolved("unresolved-relative-path");
  const suffix=[...tracked].filter(f=>f===value||f.endsWith("/"+value));
  if(suffix.length!==1)return unresolved(suffix.length?"unresolved-ambiguous-path":"unresolved-relative-path");
  if(suffix[0]!==value&&!value.includes("/"))return unresolved("unresolved-insufficient-suffix");
  return resolved(suffix[0],suffix[0]===value?"root-tracked-path":"unique-tracked-suffix");
}

export function qualityDiagnostics(stage, log, product, trackedFiles) {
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
        packageNames.add(name);packages.push({base:p==="package.json"?"":path.posix.dirname(p),name});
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
    const typeLocation=stage==="typecheck"?typeDiagnosticLocation(text,product,tracked,packages):null;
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
        workspace:typeLocation?.workspace,workspacePackage:typeLocation?.workspacePackage,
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
  if(!result.length)add({kind:"tool-exited-with-no-safe-source-location"});
  const located=(v)=>Boolean(v&&(v.file||v.exportFile||v.missingRepoPath||v.requestedRepoPath||v.package||v.symbol));
  const byFirst=productErrors.filter(v=>v.occurrence===productErrors[0]?.occurrence);
  const first=byFirst.reduce((row,v)=>({...row,...v}),null);
  const firstLocated=productErrors.find(located)??null;
  return {logBytes:size,observedLogSha256:hash(bytes),scanTruncated:size>cap,limitedRows:omittedUnique>0,omittedUniqueDiagnostics:omittedUnique,diagnostics:result,
    ...(stage==="typecheck"?{typeErrorLines,detailedTypeErrors,omittedTypeRows,allObservedTypeErrorsRetained:size<=cap&&omittedTypeRows===0}:{}),
    ...(stage==="lint"?{lintChecks,detailedLint,omittedLintRows}:{}),...(building?{firstProductError:first,productErrorLocated:located(first),firstLocatedProductError:firstLocated,productErrors,wrapperErrors,layers:[...layers.values()]}:{})};
}
