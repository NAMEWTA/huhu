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
export default class UnhandledReceiptReporter {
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
function failure(data, file) {
  const raw=stripVTControlCharacters(typeof data==="string"?data:JSON.stringify(data??[]));
  const esc=file.replace(/[.*+?^\${}()|[\]\\]/g,"\\$&");
  const match=new RegExp(esc+":(\\d+):(\\d+)").exec(raw.replaceAll("\\\\","/"));
  const kind=/TimeoutError|timed out|test timeout/i.test(raw)?"timeout":/Cannot find module|ERR_MODULE_NOT_FOUND|Failed to load url/i.test(raw)?"missing-module":/AssertionError|expect\(/i.test(raw)?"assertion":/Error: executable doesn't exist|Executable doesn't exist/i.test(raw)?"missing-browser":"other";
  return {kind, sourceLine:match?Number(match[1]):null};
}
export function summarizeUnit(stage,exit,log,product,sha) {
  const c=stage.cohort, json=readPrivate(stage.privateReport), receipt=readPrivate(stage.receiptFile), files=json.testResults??[];
  const one=files.length===1 && files[0].name===path.join(product,c.file);
  const results=one?files[0].assertionResults:null;
  const states=["passed","failed","pending","skipped","todo","disabled"];
  const cases=(Array.isArray(results)?results:[]).map((v)=>({
    id:hash(v.fullName??v.title??""), status:states.includes(v.status)?v.status:"unknown",
    ...(v.status==="failed"?{failure:failure(v.failureMessages,c.file)}:{}),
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
  return {verdict:pass?"passed":"incomplete",reason:pass?null:"original bound intended suite missing or not fully passed",selection:c.mode,file:c.file,expectedCount:c.count,exactFile:one,exactInventory:complete,zeroUnhandled:unhandled,counts,cases:intended,outsideSelectionRegistered:outside.length,outsideSelectionNotRun:outside.filter(({row})=>["pending","skipped","todo","disabled"].includes(row.status)).length,outsideSelectionUnexpectedExecuted:outside.filter(({row})=>["passed","failed"].includes(row.status)).length,outsideSelectionActualStates:outside.reduce((v,{row})=>({...v,[row.status]:(v[row.status]??0)+1}),{})};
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
 return {verdict:passed?"passed":"incomplete",reason:passed?null:"original Node manifest, status or zero-skip condition not verified",file:c.file,exactInventory:binding,counts:vals,cases:cases.map(x=>({id:hash(x.title),status:x.state}))};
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
  const row={title:w.titles.includes(s.title)?s.title:null,tests:t?1:0,attempts:t?.results?.length??0,state,...(result?.errors?.length?{failure:failure(result.errors,w.file)}:{})};
  if(w.key==="reminders-narrow"){
   const names=["B12-empty-right-narrow","B12-form-narrow","B12-long-list-bottom"];
   const shots=names.map(n=>{const found=(result?.attachments??[]).filter(a=>a.name===n&&a.contentType==="image/png");return {name:n,receipt:found.length===1?checkPng(product,found[0]):null};});
   row.originalScreenshots=shots;
   if(shots.some(s=>!s.receipt))qualified=false;
  }
  return row;
 });
 return {verdict:qualified?"passed":"incomplete",reason:qualified?null:"original ordinary browser entry or zero-skip inventory not fully verified",file:w.file,line:w.line,host:w.host,exactInventory:exact,expectedCount,observed:specs.length,cases};
}
