// Isolated hosted Linux ordinary SSH. Raw test reports and test output stay private.
import fs from "node:fs";
import path from "node:path";
import { spawnSync, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { stripVTControlCharacters } from "node:util";
import { compareSizes, fileLimit, a11Baseline } from "./workbench-four-size-authority.mjs";
export const bound=JSON.parse(fs.readFileSync(new URL("./workbench-joint-scope.json",import.meta.url),"utf8"));
const self=fileURLToPath(import.meta.url);
const hash=v=>createHash("sha256").update(v).digest("hex");
const same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
const stageKey=c=>c.side+"-"+c.key;
export const groups=[...bound.old,...bound.new];
const validFile=(p,product,allowed)=>{
 if(typeof p!=="string")throw Error("invalid ordinary report file");
 const f=path.isAbsolute(p)?path.relative(product,p):p.replace(/^\.\//,"");
 if(!allowed.includes(f))throw Error("ordinary report outside its exact group");
 return f;
};
const key=(file,title)=>JSON.stringify([file,title]);
const expectedFiles=c=>Object.keys(c.files).sort();
const receiptPath=(root,name)=>path.join(root,name+"-vitest-receipt.json");
const paths=(root,name)=>({collection:path.join(root,name+"-collection.json"),raw:path.join(root,name+".json"),receipt:receiptPath(root,name),execution:path.join(root,name+"-execution.json")});
function readJson(f){
 const stat=fs.lstatSync(f);
 if(!stat.isFile()||fs.realpathSync.native(f)!==f||stat.size>64*1024*1024)throw Error("invalid private report");
 return JSON.parse(fs.readFileSync(f,"utf8"));
}
const bytes=(f)=>{const s=fs.lstatSync(f);if(!s.isFile()||fs.realpathSync.native(f)!==f||s.size>16*1024*1024)throw Error("invalid bound source file");return fs.readFileSync(f);};
function source(c,product){
 for(const [p,v] of Object.entries(c.files)){const raw=bytes(path.join(product,p));if(raw.length!==v.bytes||hash(raw)!==v.sha256)throw Error("loaded exact test source differs");}
}
function context(){
 const e=process.env,root=e.HUHU_QA_REPORT_DIR,product=e.HUHU_QA_PRODUCT_DIR;
 if(process.platform!=="linux"||process.arch!=="x64"||e.GITHUB_ACTIONS!=="true"||e.GITHUB_EVENT_NAME!=="push"||
 e.GITHUB_REPOSITORY?.toLowerCase()!=="namewta/huhu"||e.GITHUB_REF!=="refs/heads/"+bound.branch||e.RUNNER_ENVIRONMENT!=="github-hosted"||
 e.RUNNER_OS!=="Linux"||e.RUNNER_ARCH!=="X64"||e.HUHU_ADMISSION_RUNNER_LABEL!=="ubuntu-22.04"||
 !/^\d+$/.test(e.GITHUB_RUN_ID??"")||!/^\d+$/.test(e.GITHUB_RUN_ATTEMPT??"")||
 root!==path.join(fs.realpathSync.native(e.RUNNER_TEMP),"f4-"+e.GITHUB_RUN_ID+"-"+e.GITHUB_RUN_ATTEMPT)||
 product!==path.join(root,"product")||fs.realpathSync.native(product)!==product||process.cwd()!==product||
 self!==path.join(fs.realpathSync.native(e.GITHUB_WORKSPACE),".github/scripts/workbench-four-owner-qualification.mjs")||
 e.HUHU_QA_SCRATCH_DIR!==path.join(root,"s")||e.HUHU_QA_PUBLIC_DIR!==path.join(root,"public")||
 ["TMPDIR","TMP","TEMP"].some(k=>e[k]!==e.HUHU_QA_SCRATCH_DIR))throw Error("invalid exact hosted ordinary context");
 const git=(...a)=>execFileSync("git",a,{cwd:product,encoding:"utf8",timeout:15000,stdio:["ignore","pipe","pipe"]}).trim();
 return {e,product,root,git};
}
function actualVersion(product){
 const pkg=JSON.parse(fs.readFileSync(path.join(product,"node_modules/vitest/package.json"),"utf8"));
 if(pkg.version!=="3.2.7")throw Error("wrong current Vitest version");
 return path.join(product,"node_modules/vitest/vitest.mjs");
}
function runCmd(cmd,args,env,product){
 const r=spawnSync(cmd,args,{cwd:product,env,stdio:["ignore","inherit","inherit"]});
 if(r.error||r.signal||!Number.isInteger(r.status))throw Error("ordinary child execution unavailable");
 return r.status;
}
function ordinary(name){
 const {e,root,product,git}=context(),c=groups.find(c=>stageKey(c)===name);
 if(!c||e.HUHU_QA_STAGE!==name||e.HUHU_QA_CASE_STAGE!==name||e.HUHU_QA_CASE_SHA!==c.sha||
 e.HUHU_QA_CASE_GROUP!==name||git("rev-parse","HEAD")!==c.sha||git("rev-parse","HEAD^{tree}")!==c.tree)
 throw Error("unbound ordinary group");
 source(c,product);
 const files=paths(root,name);
 if(e.HUHU_QA_VITEST_RECEIPT!==files.receipt||Object.values(files).some(p=>fs.existsSync(p)||fs.lstatSync(p,{throwIfNoEntry:false})))throw Error("stale private group record");
 const program=actualVersion(product),args=expectedFiles(c);
 const child={...e,HOME:path.join(root,"home"),XDG_CONFIG_HOME:path.join(root,"home","config"),XDG_STATE_HOME:path.join(root,"home","state"),XDG_DATA_HOME:path.join(root,"home","data"),XDG_CACHE_HOME:path.join(root,"home","cache")};
 for(const k of ["SSH_AUTH_SOCK","SSH_AGENT_PID","GIT_SSH_COMMAND","GIT_SSH","ELECTRON_RENDERER_URL","HUHU_HOMECLI_HC_BIN","HUHU_TEST_HOMECLI_HC","HUHU_TEST_OFFICIAL_HC_INSTALL","HUHU_AGENT_LAUNCH_TEST_BIN"])delete child[k];
 child.GIT_CONFIG_NOSYSTEM="1"; child.GIT_CONFIG_GLOBAL="/dev/null";
 const collect=runCmd(process.execPath,[program,"list",...args,"--maxWorkers=1","--minWorkers=1","--json="+files.collection],child,product);
 let result=null;
 if(collect===0)result=runCmd(process.execPath,[program,"run",...args,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json","--reporter="+self,"--outputFile.json="+files.raw],child,product);
 fs.writeFileSync(files.execution,JSON.stringify({name,sha:c.sha,collectionExit:collect,runExit:result,collectionSha:fs.existsSync(files.collection)?hash(fs.readFileSync(files.collection)):null,rawSha:fs.existsSync(files.raw)?hash(fs.readFileSync(files.raw)):null,receiptSha:fs.existsSync(files.receipt)?hash(fs.readFileSync(files.receipt)):null})+"\n",{flag:"wx",mode:0o600});
 process.exitCode=collect||result||0;
}
export default class OrdinaryReporter{
 onInit(ctx){if(this.ctx)throw Error("duplicate reporter initialization");this.ctx=ctx;}
 onFinished(files,errors){
  if(this.finished||!Array.isArray(files)||!Array.isArray(errors))throw Error("invalid final reporter files");
  const c=groups.find(c=>stageKey(c)===process.env.HUHU_QA_CASE_STAGE),product=process.cwd();
  this.finished={fileCount:files.length,errors:errors.length,fileVerified:!!c&&same(files.map(f=>f.filepath),expectedFiles(c).map(f=>path.join(product,f)))};
  this.write();
 }
 onTestRunEnd(modules,errors,state){
  if(this.ended||!Array.isArray(modules)||!Array.isArray(errors)||!["passed","failed","interrupted"].includes(state))throw Error("invalid final reporter modules");
  this.ended={moduleCount:modules.length,errors:errors.length,state};this.write();
 }
 write(){
  if(!this.finished||!this.ended)return;
  const {e,root,product}=context(),c=groups.find(c=>stageKey(c)===e.HUHU_QA_CASE_STAGE),errors=this.ctx?.state?.getUnhandledErrors();
  if(!c||e.HUHU_QA_CASE_SHA!==c.sha||e.HUHU_QA_CASE_GROUP!==stageKey(c)||e.HUHU_QA_VITEST_RECEIPT!==receiptPath(root,stageKey(c))||!Array.isArray(errors))throw Error("invalid independent reporter context");
  actualVersion(product);
  fs.writeFileSync(e.HUHU_QA_VITEST_RECEIPT,JSON.stringify({protocol:1,version:"3.2.7",stage:stageKey(c),sha:c.sha,finished:this.finished,ended:this.ended,stateErrors:errors.length})+"\n",{flag:"wx",mode:0o600});
 }
}
function failure(messages,p,product,rules){
 const texts=Array.isArray(messages)?messages.filter(x=>typeof x==="string").map(stripVTControlCharacters):[];
 if(texts.length!==1)return {kind:"unavailable",line:null,expected:false};
 const names=[path.join(product,p),"file://"+path.join(product,p),p],lines=bytes(path.join(product,p)).toString().split(/\r?\n/);
 const frames=[];
 for(const row of texts[0].split(/\r?\n/)){
  const frame=row.trim();if(!frame.startsWith("at "))continue;
  const m=/:(\d+):\d+\)?$/.exec(frame);if(!m)continue;
  const location=frame.slice(3,m.index),n=Number(m[1]);
  if(n>0&&n<=lines.length&&names.some(x=>location===x||location==="async "+x||location.endsWith(" ("+x)))frames.push(n);
 }
 const line=frames[0]??null,first=texts[0].split(/\r?\n/,1)[0];
 const kind=/^AssertionError:/.test(first)?"assertion":/^TypeError:/.test(first)&&/promise/i.test(first)?"nonpromise":/^SyntaxError:/.test(first)?"syntax":/timeout|timed out/i.test(first)?"timeout":/Cannot find module|ERR_MODULE_NOT_FOUND/i.test(first)?"missing-module":"other";
 const expected=Array.isArray(rules)&&rules.some(r=>r.line===line&&r.kind===kind&&lines[line-1]?.trim()===r.source);
 // Some Vitest versions report the invalid receives-Promise assertion as AssertionError,
 // never infer it from an arbitrary TypeError or broad message.
 return {kind,line,expected};
}
export function verify(c,product,inventory,raw,independent,execution,exit,log){
 const files=expectedFiles(c),ids=new Set(),listed=[],cases=[],seen=[];
 if(!Array.isArray(inventory)||!Array.isArray(raw.testResults))throw Error("missing real ordinary inventory");
 const expectedSkipped=new Set(Object.entries(c.allowedSkips??{}).flatMap(([f,t])=>t.map(n=>key(f,n))));
 const expectedRed=new Set(Object.entries(c.redExpectations).flatMap(([f,m])=>Object.keys(m).map(n=>key(f,n))));
 for(const v of inventory){
  const p=validFile(v.file,product,files);if(typeof v.name!=="string")throw Error("invalid collected name");
  listed.push(key(p,v.name));
 }
 const skippedIds=[],actualNotSkipped=[];
 for(const f of raw.testResults){
  const p=validFile(f.name,product,files);
  if(seen.includes(p)||!Array.isArray(f.assertionResults)||!f.assertionResults.length)throw Error("duplicate or missing ordinary file");
  seen.push(p);
  for(const v of f.assertionResults){
   if(typeof v.title!=="string"||!Array.isArray(v.ancestorTitles)||!v.ancestorTitles.every(t=>typeof t==="string"))throw Error("invalid actual ordinary name");
   const full=[...v.ancestorTitles,v.title].join(" > "),identity=key(p,full);
   if(ids.has(identity))throw Error("duplicate ordinary case");
   ids.add(identity);
   const state=["passed","failed","pending","skipped","todo"].includes(v.status)?v.status:"unknown";
   const skipped=state==="pending"||state==="skipped",red=expectedRed.has(identity);
   const rules=c.redExpectations[p]?.[full],f0=state==="failed"?failure(v.failureMessages,p,product,rules):null;
   if(skipped)skippedIds.push(identity);else actualNotSkipped.push(identity);
   const correct=expectedSkipped.has(identity)?skipped&&!v.failureMessages?.length:
     red?state==="failed"&&f0?.expected===true:state==="passed"&&!v.failureMessages?.length;
   cases.push({file:p,titleId:hash(full),id:hash(identity),state,red,correct,...(f0?{failure:f0}:{})});
  }
 }
 const count={registered:cases.length,passed:cases.filter(x=>x.state==="passed").length,failed:cases.filter(x=>x.state==="failed").length,skipped:skippedIds.length,todo:cases.filter(x=>x.state==="todo").length,other:cases.filter(x=>!["passed","failed","pending","skipped","todo"].includes(x.state)).length};
 const intendedRed=expectedRed.size;
 const exact=same(seen,files)&&new Set(listed).size===listed.length&&(same(listed,ids)||(expectedSkipped.size>0&&same(listed,actualNotSkipped)))&&same(skippedIds,expectedSkipped)&&cases.length===c.count&&
 files.every(f=>{const rows=cases.filter(x=>x.file===f),binding=c.files[f];return rows.length===binding.count&&(!binding.tests||same(rows.map(x=>x.titleId),binding.tests.map(x=>hash(x.title))));});
 const clean=independent.protocol===1&&independent.version==="3.2.7"&&independent.stage===stageKey(c)&&independent.sha===c.sha&&independent.finished?.fileCount===files.length&&independent.finished.fileVerified===true&&independent.ended?.moduleCount===files.length&&independent.ended.state===(intendedRed?"failed":"passed")&&
 [independent.finished.errors,independent.ended.errors,independent.stateErrors].every(x=>x===0)&&!/Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(stripVTControlCharacters(log));
 const passed=exact&&clean&&execution.collectionExit===0&&execution.runExit===exit&&execution.name===stageKey(c)&&execution.sha===c.sha&&exit===(intendedRed?1:0)&&raw.success===(intendedRed===0)&&
 raw.numTotalTests===c.count&&raw.numPassedTests===c.count-intendedRed-expectedSkipped.size&&raw.numFailedTests===intendedRed&&raw.numPendingTests===expectedSkipped.size&&(raw.numTodoTests??0)===0&&(raw.numRuntimeErrorTestSuites??0)===0&&
 count.failed===intendedRed&&count.passed===c.count-intendedRed-expectedSkipped.size&&count.skipped===expectedSkipped.size&&count.todo===0&&count.other===0&&cases.every(x=>x.correct)&&
 raw.testResults.every(f=>f.status===(cases.some(x=>x.file===validFile(f.name,product,files)&&x.state==="failed")?"failed":"passed"));
 return {verdict:passed?(intendedRed?"specified-old-red-confirmed":"passed"):"incomplete",reason:passed?null:"ordinary exact group, assertion, skip or independent receipt unqualified",side:c.side,expectedCount:c.count,intendedRed,expectedSkipped:expectedSkipped.size,exactInventory:exact,zeroUnhandled:clean,counts:count,cases,caseMultisetSha256:hash(JSON.stringify([...ids].sort())),collectionMultisetSha256:hash(JSON.stringify(listed.sort()))};
}
export function summarizeUnit(stage,exit,log,product,sha){
 const c=stage.cohort,r=paths(path.dirname(log),stage.name);
 if(sha!==c.sha||stage.name!==stageKey(c))throw Error("unbound source stage");
 source(c,product);
 const execution=readJson(r.execution);
 if(execution.collectionSha!==hash(bytes(r.collection))||execution.rawSha!==hash(bytes(r.raw))||execution.receiptSha!==hash(bytes(r.receipt)))throw Error("private stage output digests differ");
 const stat=fs.lstatSync(log);if(stat.size>64*1024*1024||!stat.isFile())throw Error("private group log bound exceeded");
 return verify(c,product,readJson(r.collection),readJson(r.raw),readJson(r.receipt),execution,exit,fs.readFileSync(log,"utf8"));
}
function formatProposals(){
 const {e,root,product,git}=context();
 if(e.HUHU_QA_STAGE!=="format-proposals"||git("rev-parse","HEAD")!==bound.productSource||git("rev-parse","HEAD^{tree}")!==bound.productTree)throw Error("unbound format proposal stage");
 const destination=path.join(root,"public","format-proposals");fs.mkdirSync(destination,{mode:0o700});
 const rows=[];
 const formatter=path.join(product,"node_modules/oxfmt/bin/oxfmt");
 for(const p of bound.formatPaths){
  const original=bytes(path.join(product,p)),expected=bound.changed[p];if(hash(original)!==expected.sha256||original.length!==expected.bytes)throw Error("unbound original format source");
  const format=input=>{const r=spawnSync(process.execPath,[formatter,"--stdin-filepath",p],{cwd:product,input,maxBuffer:4*1024*1024});if(r.error||r.signal||r.status!==0||!Buffer.isBuffer(r.stdout))throw Error("locked format projection unavailable");return r.stdout;};
  const canonical=format(original),again=format(canonical);if(!canonical.equals(again))throw Error("canonical output not idempotent");
  const changed=!original.equals(canonical);
  if(changed){
   const f=path.join(destination,p);fs.mkdirSync(path.dirname(f),{recursive:true,mode:0o700});fs.writeFileSync(f,canonical,{flag:"wx",mode:0o600});
  }
  rows.push({file:p,before:hash(original),after:hash(canonical),beforeBytes:original.length,afterBytes:canonical.length,changed});
 }
 fs.writeFileSync(path.join(destination,"index.json"),JSON.stringify({source:bound.productSource,onlyAllowlisted:true,applied:false,formatGateIndependent:true,files:rows},null,2)+"\n",{flag:"wx",mode:0o600});
}
function proofContext(stage){
 const ctx=context(),{e,git}=ctx;
 if(e.HUHU_QA_STAGE!==stage||git("rev-parse","HEAD")!==bound.productSource||git("rev-parse","HEAD^{tree}")!==bound.productTree)throw Error("unbound source proof");
 return ctx;
}
function emitProof(root,name,proof){fs.writeFileSync(path.join(root,"public",name+".json"),JSON.stringify(proof,null,2)+"\n",{flag:"wx",mode:0o600});}
function ownerSize(){
 const {root,product,git}=proofContext("owner-size-proof"), s=bound.size;
 if(a11Baseline!==s.baseline)throw Error("fixed A11 differs");
 const read=(revision,file)=>execFileSync("git",["show",revision+":"+file],{cwd:product,timeout:15000,maxBuffer:4*1024*1024,stdio:["ignore","pipe","pipe"]});
 const maps=new Map();
 for(const revision of [...new Set([s.baseline,...s.prior,bound.productSource])]){
  const entries=new Map();
  for(const file of s.paths){
   if(fileLimit(file)===null)throw Error("non-source size projection");
   const listing=git("ls-tree",revision,"--",file);
   if(!listing){if(Object.hasOwn(s.values[revision],file))throw Error("missing fixed size path");continue;}
   if(!Object.hasOwn(s.values[revision],file))throw Error("unexpected fixed size path");
   const lines=read(revision,file).reduce((n,v)=>n+(v===10),0);
   if(lines!==s.values[revision][file])throw Error("exact Git size differs");
   entries.set(file,lines);
  }
  maps.set(revision,entries);
 }
 const initial=maps.get(s.baseline),before=maps.get(bound.origin.source),after=maps.get(bound.productSource);
 const old=compareSizes(before,initial,[before]),next=compareSizes(after,initial,s.prior.map(p=>maps.get(p)));
 if(JSON.stringify(old)!==JSON.stringify(s.expectedOld)||JSON.stringify(next)!==JSON.stringify(s.expectedNew)||next.length!==0)throw Error("fixed original source-size projection differs");
 emitProof(root,"owner-size-proof",{source:bound.productSource,baseline:s.baseline,prior:s.prior,changedPaths:s.paths,old,next,scope:"only changed production paths, not full repository"});
}
function taskCssAst(){
 const {root,product}=proofContext("task-css-ast");
 const p=path.join(root,"old-tasks.css"),raw=execFileSync("git",["show",bound.origin.source+":plugins/tasks/src/ui/tasks.css"],{cwd:product,timeout:15000,maxBuffer:4*1024*1024,stdio:["ignore","pipe","pipe"]});
 if(hash(raw)!=="599e20cd5db39c13f7d05c2004dda05b74c2d1f314c512eccefb0c5ecfaf74e2")throw Error("fixed old CSS differs");
 fs.writeFileSync(p,raw,{flag:"wx",mode:0o600});
 const result=spawnSync(process.execPath,[path.join(path.dirname(self),"workbench-four-task-css-ast.mjs"),p,product],{cwd:product,maxBuffer:256*1024,stdio:["ignore","pipe","pipe"]});
 if(result.error||result.signal||result.status!==0)throw Error("actual locked PostCSS AST equivalence failed");
 const v=JSON.parse(result.stdout.toString());
 if(v.schema!==1||v.source!==hash(raw)||v.oldPhysicalBytes!==raw.length||v.equalOrderedSyntax!==true||v.noUrlDeclarations!==true||!/^[a-f0-9]{64}$/.test(v.orderedAstSha256)||v.resolvedEntries.length!==10||!Object.values(v.count).every(x=>Number.isSafeInteger(x)&&x>0))throw Error("unqualified ordered CSS AST receipt");
 emitProof(root,"task-css-ast",{product:bound.productSource,parser:"postcss@8.5.32",oldSha256:v.source,oldPhysicalBytes:v.oldPhysicalBytes,orderedAstSha256:v.orderedAstSha256,count:v.count,resolvedEntries:v.resolvedEntries,equalOrderedSyntax:true,noUrlDeclarations:true,stock:false});
}
if(process.argv[1]&&path.resolve(process.argv[1])===self){
 try{
  const a=process.argv.slice(2);
  if(a.length===2&&a[0]==="--run")ordinary(a[1]);
  else if(a.length===1&&a[0]==="--format-proposals")formatProposals();
  else if(a.length===1&&a[0]==="--owner-size")ownerSize();
  else if(a.length===1&&a[0]==="--task-css-ast")taskCssAst();
  else throw Error("unknown ordinary entry");
 }catch{console.error("exact ordinary qualification entry failed");process.exitCode=1;}
}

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
    }else if(stage==="format"&&tracked.has(line.trim())&&bound.formatPaths.includes(line.trim()))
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
