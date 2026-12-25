// Exact-source CI receipts. All app/browser output, traces, paths and test data remain private.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import crypto from "node:crypto";
import { stripVTControlCharacters } from "node:util";
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const bound = JSON.parse(fs.readFileSync(new URL("./workbench-joint-scope.json",import.meta.url),"utf8"));
export const cohorts=bound.cohorts;
const exactCohorts=[...cohorts,bound.projectionCohort];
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
        !exactCohorts.some((cohort) => cohort.file === env.HUHU_QA_CASE_FILE &&
          ((cohort.key===bound.projectionCohort.key && env.HUHU_QA_CASE_STAGE === "old-"+cohort.key && env.HUHU_QA_CASE_SHA === bound.oldSource) ||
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
  const expectedSide=c.key===bound.projectionCohort.key&&stage.name==="old-"+c.key&&sha===bound.oldSource?"old":stage.name==="new-"+c.key&&sha===bound.productSource?"new":null;
  if(!expectedSide||!exactCohorts.some(x=>x.key===c.key&&x.file===c.file&&x.hash===c.hash))throw Error("unbound four-owner side");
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

// The original full-pass TAP parser remains the only success parser. A single
// old CSS case is intentionally selected; only actual original assertion at the
// fixed source line can confirm that old negative. All other declarations are
// explicitly unselected, never counted green.
export function verifyOldCssTap(raw,product,code){
 const spec=bound.nodeCohorts.find(x=>x.key==="old-css-duplicate"),title=spec.selected[0];
 const lines=stripVTControlCharacters(raw).split(/\r?\n/),top=lines.filter(x=>x&&!/^\s/.test(x));
 const results=top.filter(x=>/^(?:not )?ok\s/.test(x));
 const summary=Object.fromEntries(["tests","suites","pass","fail","cancelled","skipped","todo"].map(k=>{const a=top.filter(x=>new RegExp("^# "+k+" \\d+$").test(x));return [k,a.length===1?Number(a[0].split(" ").at(-1)):null];}));
 const target=path.join(product,spec.file);const text=lines.join("\n");
 const line=spec.oldExpectedAssertionLine;
 const located=lines.some(x=>x.trim().startsWith("TestContext.")&&x.includes("("+"file://"+target+":"+line+":"))||lines.some(x=>x.trim().startsWith("TestContext.")&&x.includes("("+target+":"+line+":"));
 const codeOk=/^\s+code: ['"]?ERR_ASSERTION['"]?\s*$/m.test(text),expectOk=/^\s+expected: 1\s*$/m.test(text)&&/^\s+actual: 0\s*$/m.test(text)&&/^\s+operator: ['"]?strictEqual['"]?\s*$/m.test(text);
 const exactLine=fs.readFileSync(target,"utf8").split(/\r?\n/)[line-1]?.trim()===spec.oldExpectedAssertion;
 const ok=code===1&&results.length===1&&results[0]==="not ok 1 - "+title&&top.filter(x=>x==="# Subtest: "+title).length===1&&top.filter(x=>x==="TAP version 13").length===1&&top.filter(x=>x==="1..1").length===1&&summary.tests===1&&summary.suites===0&&summary.pass===0&&summary.fail===1&&summary.cancelled===0&&summary.skipped===0&&summary.todo===0&&located&&codeOk&&expectOk&&exactLine;
 return {ok,selected:1,unselected:13,titleId:hash(title),sourceLine:located?line:null,expectedAssertion:codeOk&&expectOk&&exactLine&&located,counts:summary};
}
