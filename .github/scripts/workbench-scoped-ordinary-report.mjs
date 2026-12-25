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
        !cohorts.some((cohort) => cohort.file === env.HUHU_QA_CASE_FILE &&
          ((env.HUHU_QA_CASE_STAGE === "old-"+cohort.key && env.HUHU_QA_CASE_SHA === bound.oldSource) ||
           (env.HUHU_QA_CASE_STAGE === "new-"+cohort.key && env.HUHU_QA_CASE_SHA === bound.productSource))) ||
        process.cwd()!==env.HUHU_QA_PRODUCT_DIR ||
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

const exactInventory=(actual,expected)=>Array.isArray(actual)&&Array.isArray(expected)&&actual.length===expected.length&&new Set(actual).size===actual.length&&JSON.stringify([...actual].sort())===JSON.stringify([...expected].sort());
function safeFailure(messages,file,product,rule){
  const text=Array.isArray(messages)?messages.filter(x=>typeof x==="string").map(stripVTControlCharacters):[];
  if(text.length!==1)return {kind:"unavailable",sourceLine:null,expectedAssertion:false};
  const target=path.join(product,file), names=[target,"file://"+target,file];
  const max=fs.readFileSync(target,"utf8").split(/\r?\n/).length;
  const lines=new Set();
  for(const row of text[0].split(/\r?\n/)){
    const frame=row.trim(); if(!frame.startsWith("at "))continue;
    const end=/:(\d+):\d+\)?$/.exec(frame); if(!end)continue;
    const origin=frame.slice(3,end.index),line=Number(end[1]);
    if(line>0&&line<=max&&names.some(n=>origin===n||origin==="async "+n||origin.endsWith(" ("+n)))lines.add(line);
  }
  const sourceLine=[...lines][0]??null;
  const first=text[0].split(/\r?\n/,1)[0];
  const assertion=/^AssertionError:\s*/.test(first);
  const expected=!!rule&&assertion&&sourceLine===rule.line&&
      fs.readFileSync(target,"utf8").split(/\r?\n/)[sourceLine-1]?.trim()===rule.assertion&&
      (rule.kind==="line-owner-limit"?
        first===("AssertionError: expected "+rule.actual+" to be less than or equal to "+rule.limit):
        rule.kind==="closed-dictionary-enumeration"&&/^AssertionError:\s*expected \[.+\] to deeply equal \[\]$/.test(first));
  return {kind:assertion?"assertion":/timeout|timed out/i.test(first)?"timeout":/Cannot find module|ERR_MODULE_NOT_FOUND/i.test(first)?"missing-module":"other",
    sourceLine,expectedAssertion:expected};
}
export function summarizeUnit(stage,exit,log,product,sha){
  const c=stage.cohort, json=readPrivate(stage.privateReport),receipt=readPrivate(stage.receiptFile);
  const expectedSide=stage.name==="old-"+c.key&&sha===bound.oldSource?"old":stage.name==="new-"+c.key&&sha===bound.productSource?"new":null;
  if(!expectedSide||!cohorts.some(x=>x.key===c.key&&x.file===c.file&&x.hash===c.hash))throw Error("unbound four-owner side");
  const files=json.testResults??[],one=Array.isArray(files)&&files.length===1&&files[0].name===path.join(product,c.file);
  const entries=one&&Array.isArray(files[0].assertionResults)?files[0].assertionResults:[];
  const expected=new Map(c.cases.map(x=>[x.title,x]));
  const states=["passed","failed","pending","skipped","todo","disabled"];
  const cases=entries.map(v=>{
    const row=expected.get(v.title),status=states.includes(v.status)?v.status:"unknown";
    const sameTitle=!!row&&hash(v.title)===row.titleId&&typeof v.fullName==="string"&&hash(v.fullName)===row.fullNameId&&Array.isArray(v.ancestorTitles)&&JSON.stringify(v.ancestorTitles)===JSON.stringify(row.ancestorTitles);
    return {titleId:hash(v.title??""),id:hash(v.fullName??""),status,sameTitle,
      ...(status==="failed"?{failure:safeFailure(v.failureMessages,c.file,product,expectedSide==="old"?row?.expectedOldAssertion:null)}:{})};
  });
  const intendedRed=expectedSide==="old"?c.cases.filter(x=>x.oldExpected==="failed").length:0;
  const intendedPass=c.count-intendedRed;
  const complete=one&&entries.length===c.count&&cases.every(x=>x.sameTitle)&&
    exactInventory(cases.map(x=>x.titleId),c.cases.map(x=>x.titleId))&&exactInventory(cases.map(x=>x.id),c.cases.map(x=>x.fullNameId))&&
    json.numTotalTests===c.count;
  const counts={total:entries.length,passed:cases.filter(v=>v.status==="passed").length,failed:cases.filter(v=>v.status==="failed").length,skippedOrOther:cases.filter(v=>!["passed","failed"].includes(v.status)).length};
  const expectedExit=intendedRed?1:0;
  const unhandled=receipt.protocol===1&&receipt.version==="3.2.7"&&receipt.stage===stage.name&&receipt.sha===sha&&receipt.file===c.file&&
    receipt.finished?.fileCount===1&&receipt.finished.fileVerified===true&&receipt.ended?.moduleCount===1&&receipt.ended.state===(intendedRed?"failed":"passed")&&
    [receipt.finished.errors,receipt.ended.errors,receipt.stateErrors].every(v=>v===0)&&
    !/Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(stripVTControlCharacters(fs.readFileSync(log,"utf8")));
  const statuses=cases.every((v,i)=>{
    const row=expected.get(entries[i].title);
    return row&&v.status=== (expectedSide==="old"?row.oldExpected:row.newExpected)&&
      (v.status!=="failed"||v.failure?.expectedAssertion===true);
  });
  const pass=complete&&unhandled&&statuses&&exit===expectedExit&&json.success===(expectedExit===0)&&files[0]?.status===(expectedExit===0?"passed":"failed")&&
    counts.passed===intendedPass&&counts.failed===intendedRed&&counts.skippedOrOther===0&&json.numPassedTests===intendedPass&&
    json.numFailedTests===intendedRed&&json.numPendingTests===0&&(json.numTodoTests??0)===0&&
    (json.numRuntimeErrorTestSuites??0)===0;
  return {verdict:pass?(intendedRed?"specified-old-red-confirmed":"passed"):"incomplete",
    reason:pass?null:"exact original side, registration, status, assertion or unhandled evidence incomplete",side:expectedSide,
    file:c.file,expectedCount:c.count,intendedPass,intendedRed,exactFile:one,exactInventory:complete,zeroUnhandled:unhandled,counts,cases};
}
// Only exact package-filter stage authorizes relative tsc path resolution.
// No raw compiler strings, paths outside the checkout, or fixture contents.
export function qualityDiagnostics(stage,log,product,trackedFiles,exitCode){
  const tracked=new Set(trackedFiles), expected=bound.qualityCommands.find(x=>x.name===stage);
  if(!expected)throw Error("unknown quality stage");
  const stat=fs.lstatSync(log); if(!stat.isFile()||fs.realpathSync.native(log)!==log||stat.size>12*1024*1024)return {diagnostics:[],truncated:true};
  const lines=stripVTControlCharacters(fs.readFileSync(log,"utf8")).split(/\r?\n/), diagnostics=[];
  for(const line of lines){
    const m=/^\s*([A-Za-z0-9_@./-]+)\((\d+),(\d+)\): error (TS\d{4,5}):/.exec(line);
    if(m&&expected.workspace){
      const f=path.posix.normalize(path.posix.join(expected.workspace,m[1]));
      if(tracked.has(f)&&/^(?:apps|packages|plugins|vendor)\/[A-Za-z0-9_@./-]+$/.test(f)&&!f.includes("..")&&
        fs.realpathSync.native(path.join(product,f))===path.join(product,f)){
        const max=fs.readFileSync(path.join(product,f),"utf8").split(/\r?\n/).length;
        const l=Number(m[2]),column=Number(m[3]);
        if(l>0&&l<=max&&column>0&&column<=100000)diagnostics.push({file:f,line:l,column,code:m[4],package:expected.package});
      }else diagnostics.push({code:m[4],package:expected.package,resolution:"unresolved"});
    }else if(stage==="format"&&tracked.has(line.trim())&&bound.testDelta.concat(bound.productDelta).includes(line.trim()))
      diagnostics.push({file:line.trim(),kind:"format"});
    else if(stage==="lint"){
      const code=/\b(?:eslint|typescript-eslint|oxc|react|jsx-a11y|import|unicorn|jsdoc|vitest|nextjs|huhu-scheduling|huhu-shared-layout|huhu-date-inputs|huhu-terminal|huhu-plugin-boundaries)\([a-z0-9-]{1,60}\)/.exec(line)?.[0];
      if(code)diagnostics.push({kind:"lint-rule",code});
    }
  }
  return {exitCode,package:expected.package??null,diagnostics:diagnostics.slice(0,512),truncated:diagnostics.length>512};
}

export function verifyControlTapText(raw,names,code){
 const lines=raw.split(/\r?\n/);
const expectedCounts={tests:names.length,suites:0,pass:names.length,fail:0,cancelled:0,skipped:0,todo:0};
const counts=Object.fromEntries(Object.keys(expectedCounts).map(k=>[k,[]]));
const seen=names.map(()=>false);
let version=0, cursor=0, pending=null, plan=0, duration=0, valid=true;
for(const line of lines){
  if(line==="")continue;
  // Node 24's nested YAML timing/details are indented; they do not create a
  // top-level case/result or summary. The fixed stages are flat test files.
  if(/^[ \t]/.test(line)){
    if(/^[ \t]+(?:# Subtest:|(?:not )?ok \d+ - |\d+\.\.\d+)/.test(line))valid=false;
    continue;
  }
  if(line==="TAP version 13"){
    if(version!==0||cursor!==0||pending!==null||plan!==0)valid=false;
    version++;continue;
  }
  const header=/^# Subtest: (.+)$/.exec(line);
  if(header){
    if(version!==1||plan!==0||pending!==null||cursor>=names.length||header[1]!==names[cursor])valid=false;
    pending=header[1];continue;
  }
  const result=/^ok ([1-9]\d*) - (.+)$/.exec(line);
  if(result){
    if(version!==1||plan!==0||cursor>=names.length||pending===null||
       Number(result[1])!==cursor+1||result[2]!==names[cursor]||pending!==result[2]||seen[cursor])valid=false;
    else seen[cursor]=true;
    cursor++;pending=null;continue;
  }
  const planLine=/^1\.\.([1-9]\d*)$/.exec(line);
  if(planLine){
    if(version!==1||plan!==0||cursor!==names.length||pending!==null||Number(planLine[1])!==names.length)valid=false;
    plan++;continue;
  }
  const total=/^# (tests|suites|pass|fail|cancelled|skipped|todo) (0|[1-9]\d*)$/.exec(line);
  if(total){
    if(plan!==1||duration!==0||counts[total[1]].length!==0)valid=false;
    counts[total[1]].push(Number(total[2]));continue;
  }
  const elapsed=/^# duration_ms (\d+(?:\.\d+)?)$/.exec(line);
  if(elapsed){
    if(plan!==1||duration!==0||!Number.isFinite(Number(elapsed[1]))||
       Object.values(counts).some(list=>list.length!==1))valid=false;
    duration++;continue;
  }
  // Unexpected top-level registration/outcome/directive or malformed total.
  valid=false;
}
const count=k=>counts[k].length===1?counts[k][0]:null;
const ok=code===0&&valid&&version===1&&plan===1&&duration===1&&cursor===names.length&&pending===null&&
  seen.every(Boolean)&&Object.entries(expectedCounts).every(([key,value])=>count(key)===value);
 return {ok,count:count("tests"),passed:count("pass"),failed:count("fail"),skipped:count("skipped"),scope:"synthetic QA reporter controls; never product evidence"};
}

// Historical official evidence only. A historical old classification is never
// a this-run stage or a substitute for the fourteen actual current cohorts.
export function qualifyHistoricalOld(value, observedHashes) {
  try {
    if(value.run!=="51817434152"||value.attempt!=="1"||value.qa!=="03691318925d490d56265275a70305ef6f1d056e"||
      value.artifactId!=="17861360969"||value.archiveSha256!=="9b94f752d6e61638005bc22c085b6cc4282f55a127eae920668bc6d265338b61"||
      value.priorScopeSha256!=="67817a417e6fd99575272da308b1dbe62028891cd6dd85f9c65ed8e7037d75f1"||
      !/^[a-f0-9]{64}$/.test(value.summarySha256)||value.source!==bound.oldSource||value.tree!==bound.oldTree||
      value.priorProduct!==bound.priorProductSource||value.overall!=="incomplete"||
      !exactInventory(value.stages.map(x=>x.key),cohorts.map(x=>x.key))||
      !exactInventory(Object.keys(observedHashes),cohorts.map(x=>x.key)))return null;
    const totals={registered:0,passed:0,failed:0,skipped:0};
    const stages=[];
    for(const c of cohorts){
      const v=value.stages.find(row=>row.key===c.key);
      const reds=c.cases.filter(x=>x.oldExpected==="failed").length,code=reds?1:0;
      if(v.file!==c.file||v.testSourceSha256!==c.oldHash||observedHashes[c.key]!==c.oldHash||
        !/^[a-f0-9]{64}$/.test(v.caseReportSha256)||v.observedAfter!==bound.oldSource||
        v.status!==(reds?"specified-old-red-confirmed":"passed")||v.exitCode!==code||
        v.supervisor?.outcome!=="child-exit"||v.supervisor.rootExitCode!==code||v.supervisor.exitCode!==code||
        v.supervisor.drained!==true||v.supervisor.survivors!==null||!Number.isSafeInteger(v.supervisor.reaped)||v.supervisor.reaped<0||
        v.exactFile!==true||v.exactInventory!==true||v.zeroUnhandled!==true||
        v.counts?.total!==c.count||v.counts.passed!==c.count-reds||v.counts.failed!==reds||v.counts.skippedOrOther!==0||
        !exactInventory(v.cases.map(x=>x.titleId),c.cases.map(x=>x.titleId))||
        !exactInventory(v.cases.map(x=>x.id),c.cases.map(x=>x.fullNameId)))return null;
      for(const r of v.cases){
        const e=c.cases.find(x=>x.titleId===r.titleId);
        if(!e||r.id!==e.fullNameId||r.sameTitle!==true||r.status!==e.oldExpected||
          (r.status==="failed"?(r.failure?.kind!=="assertion"||r.failure.expectedAssertion!==true||
             r.failure.sourceLine!==e.expectedOldAssertion.line):("failure" in r)))return null;
      }
      totals.registered+=c.count;totals.passed+=c.count-reds;totals.failed+=reds;
      stages.push({key:c.key,file:c.file,testSourceSha256:c.oldHash,caseReportSha256:v.caseReportSha256,
        historicalStatus:v.status,counts:v.counts,actualExecutedThisRun:0});
    }
    if(totals.registered!==298||totals.passed!==295||totals.failed!==3||totals.skipped!==0||
      Object.keys(totals).some(k=>value.counts[k]!==totals[k]||bound.expectedCounts.old[k]!==totals[k]))return null;
    return {qualified:true,classification:"official historical custody; overall run incomplete; no old process executed here",
      source:value.source,tree:value.tree,priorProduct:value.priorProduct,run:value.run,attempt:value.attempt,qa:value.qa,
      artifactId:value.artifactId,archiveSha256:value.archiveSha256,summarySha256:value.summarySha256,
      priorScopeSha256:value.priorScopeSha256,counts:totals,actualExecutedThisRun:0,stages};
  } catch {return null;}
}
