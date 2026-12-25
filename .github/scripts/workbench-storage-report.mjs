// Exact hosted storage witness; only static source identities and results are published.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { stripVTControlCharacters } from "node:util";
const hash=s=>createHash("sha256").update(s).digest("hex");
export const bound=JSON.parse(fs.readFileSync(new URL("./workbench-storage-scope.json",import.meta.url),"utf8"));
export const cohorts=bound.cohorts;
const ownFile=fileURLToPath(import.meta.url);
export const pattern=c=>"--testNamePattern=(?:^|[ >])(?:"+c.titles.map(t=>[...t].map(ch=>".*+?^${}()|[]\\".includes(ch)?"\\"+ch:ch).join("")).join("|")+")$";
const sameFile=(a,b)=>{
 try{return typeof a==="string"&&path.isAbsolute(a)&&fs.realpathSync.native(a)===fs.realpathSync.native(b);}catch{return false;}
};
const exact=(a,b)=>Array.isArray(a)&&a.length===b.length&&new Set(a).size===b.length&&[...a].sort().every((x,i)=>x===[...b].sort()[i]);
const host=()=>process.platform==="win32"?"win32":process.platform==="linux"?"linux":null;
const hostLabel=h=>h==="linux"?"ubuntu-22.04":h==="win32"?"windows-2022":null;
function exactContext(){
 const e=process.env,h=host(),product=e.HUHU_QA_PRODUCT_DIR,qa=e.GITHUB_WORKSPACE;
 if(!h||e.GITHUB_ACTIONS!=="true"||e.GITHUB_REPOSITORY?.toLowerCase()!=="namewta/huhu"||e.GITHUB_REF!=="refs/heads/"+bound.branch||e.GITHUB_EVENT_NAME!=="push"||
   e.RUNNER_ENVIRONMENT!=="github-hosted"||e.RUNNER_ARCH!=="X64"||e.RUNNER_OS!==(h==="win32"?"Windows":"Linux")||e.HUHU_ADMISSION_RUNNER_LABEL!==hostLabel(h)||
   e.HUHU_QA_CASE_SHA!==bound.productSource||!sameFile(process.cwd(),product)||
   !sameFile(ownFile,path.join(qa,".github/scripts/workbench-storage-report.mjs"))||
   e.HUHU_QA_REPORT_DIR!==path.join(fs.realpathSync.native(e.RUNNER_TEMP),"huhu-a12-storage-native-r6-"+e.GITHUB_RUN_ID+"-"+e.GITHUB_RUN_ATTEMPT)||
   product!==path.join(e.HUHU_QA_REPORT_DIR,"product"))throw Error("storage reporter hosted source/OS binding invalid");
}
export function testArgv(c,product,root){
 const stage="unit-"+c.key;
 return [path.join(product,"node_modules/vitest/vitest.mjs"),"run",c.file,"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json","--reporter="+ownFile,"--outputFile.json="+path.join(root,stage+".json"),...(c.mode==="selected"?[pattern(c)]:[])];
}
function runCli(){
 exactContext();
 const e=process.env,product=e.HUHU_QA_PRODUCT_DIR,root=e.HUHU_QA_REPORT_DIR;
 const installed=JSON.parse(fs.readFileSync(path.join(product,"node_modules/vitest/package.json"),"utf8")).version;
 if(installed!=="3.2.7")throw Error("actual installed Vitest version differs");
 let args;
 if(process.argv.length===3&&process.argv[2]==="--version")args=[path.join(product,"node_modules/vitest/vitest.mjs"),"--version"];
 else {
   const c=cohorts.find(x=>x.key===process.argv[3]),stage=c?"unit-"+c.key:null;
   if(process.argv.length!==4||process.argv[2]!=="--run"||!c||e.HUHU_QA_CASE_STAGE!==stage||e.HUHU_QA_CASE_FILE!==c.file||
     e.HUHU_QA_VITEST_RECEIPT!==path.join(root,stage+"-vitest-receipt.json")||
     [path.join(root,stage+".json"),e.HUHU_QA_VITEST_RECEIPT].some(x=>fs.existsSync(x))||
     hash(fs.readFileSync(path.join(product,c.file)))!==c.hash)throw Error("unverified exact selected storage entry");
   // Verify every process/physical fixture source again on the real detached product.
   if(!bound.fixtures.every(f=>hash(fs.readFileSync(path.join(product,f.file)))===f.sha256))throw Error("bound storage fixture source differs");
   args=testArgv(c,product,root);
 }
 const result=spawnSync(process.execPath,args,{cwd:product,stdio:"inherit",windowsHide:true,shell:false});
 process.exitCode=Number.isInteger(result.status)&&!result.signal&&!result.error?result.status:125;
}
export default class StorageUnhandledReporter{
 onInit(ctx){if(this.ctx)throw Error("duplicate receipt reporter");this.ctx=ctx;}
 onFinished(files,errors){
   if(this.finished||!Array.isArray(files)||!Array.isArray(errors))throw Error("unverified Vitest onFinished");
   const expected=path.join(process.cwd(),process.env.HUHU_QA_CASE_FILE);
   this.finished={fileCount:files.length,errors:errors.length,fileVerified:files.length===1&&sameFile(files[0].filepath,expected)};
   this.writeIfComplete();
 }
 onTestRunEnd(modules,errors,state){
   if(this.ended||!Array.isArray(modules)||!Array.isArray(errors)||!["passed","failed","interrupted"].includes(state))throw Error("unverified Vitest run end");
   this.ended={moduleCount:modules.length,errors:errors.length,state};this.writeIfComplete();
 }
 writeIfComplete(){
  if(!this.finished||!this.ended)return;
  exactContext();
  const e=process.env,c=cohorts.find(c=>c.file===e.HUHU_QA_CASE_FILE&&e.HUHU_QA_CASE_STAGE==="unit-"+c.key);
  const version=JSON.parse(fs.readFileSync(path.join(process.cwd(),"node_modules/vitest/package.json"),"utf8")).version;
  const errors=this.ctx?.state?.getUnhandledErrors(),dest=e.HUHU_QA_VITEST_RECEIPT;
  if(!c||version!=="3.2.7"||!Array.isArray(errors)||dest!==path.join(e.HUHU_QA_REPORT_DIR,e.HUHU_QA_CASE_STAGE+"-vitest-receipt.json"))
    throw Error("storage Vitest independent receipt binding failed");
  fs.writeFileSync(dest,JSON.stringify({protocol:1,version,platform:host(),label:hostLabel(host()),stage:e.HUHU_QA_CASE_STAGE,sha:e.HUHU_QA_CASE_SHA,file:e.HUHU_QA_CASE_FILE,finished:this.finished,ended:this.ended,stateErrors:errors.length})+"\n",{flag:"wx",mode:0o600});
 }
}
function privateJson(f){
 const st=fs.lstatSync(f);
 if(!st.isFile()||fs.realpathSync.native(f)!==f||st.size>24*1024*1024)throw Error("unverified private report");
 return JSON.parse(fs.readFileSync(f,"utf8"));
}
function classification(v,file,product){
 const raw=stripVTControlCharacters(JSON.stringify(v.failureMessages??[])).replaceAll("\\\\","/");
 const esc=file.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
 const m=new RegExp(esc+":(\\d+):(\\d+)").exec(raw);
 const max=fs.readFileSync(path.join(product,file),"utf8").split(/\r?\n/).length;
 const line=m?Number(m[1]):null;
 const kind=/TimeoutError|timed out|test timeout/i.test(raw)?"timeout":/Cannot find module|ERR_MODULE_NOT_FOUND|Failed to load url/i.test(raw)?"missing-module":/AssertionError|expect\(/i.test(raw)?"assertion":/\bEBUSY\b/.test(raw)?"busy":/\bENOSPC\b/.test(raw)?"no-space":"other";
 return {kind,sourceLine:Number.isSafeInteger(line)&&line>0&&line<=max?line:null};
}
export function summarizeStorage(stage,exit,log,product,sha,os){
 const c=stage.cohort,j=privateJson(stage.privateReport),r=privateJson(stage.receiptFile);
 const files=j.testResults??[],file=path.join(product,c.file);
 const exactFile=files.length===1&&sameFile(files[0].name,file);
 const entries=exactFile&&Array.isArray(files[0].assertionResults)?files[0].assertionResults:[];
 const skip=x=>["pending","skipped"].includes(x.status);
 const desired=entries.filter(x=>c.titles.includes(x.title)),outside=entries.filter(x=>!c.titles.includes(x.title));
 const exactInventory=exact(entries.map(x=>x.title),c.registeredTitles)&&exact(desired.map(x=>x.title),c.titles)&&entries.length===j.numTotalTests&&new Set(entries.map(x=>x.fullName)).size===entries.length;
 const platformSkip=os==="linux"&&c.kind==="windows-native-file-hold";
 const expectedPass=platformSkip?0:c.count, expectedSkip=platformSkip?c.count:0;
 const cases=desired.map(x=>({titleId:hash(x.title??""),status:["passed","failed","pending","skipped","todo","disabled"].includes(x.status)?x.status:"unknown",...(x.status==="failed"?{failure:classification(x,c.file,product)}:{})}));
 const counts={registered:entries.length,selected:desired.length,passed:desired.filter(x=>x.status==="passed").length,failed:desired.filter(x=>x.status==="failed").length,platformSkipped:platformSkip?desired.filter(skip).length:0,unexpectedSkipped:platformSkip?0:desired.filter(skip).length,notSelectedRegistered:outside.length,notSelectedSkipped:outside.filter(skip).length,otherSelected:desired.filter(x=>!["passed","failed","pending","skipped"].includes(x.status)).length};
 const independent=r.protocol===1&&r.version==="3.2.7"&&r.platform===os&&r.label===hostLabel(os)&&r.stage===stage.name&&r.sha===sha&&r.file===c.file&&r.finished?.fileCount===1&&r.finished.fileVerified===true&&r.ended?.moduleCount===1&&r.ended.state===(exit===0?"passed":"failed")&&[r.finished.errors,r.ended.errors,r.stateErrors].every(n=>n===0)&&! /Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(stripVTControlCharacters(fs.readFileSync(log,"utf8")));
 const hard=c.kind==="owned-hard-termination";
 const contract=bound.hardTerminationContract;
 let hardSourceVerified=false;
 if(hard)try{
   const f=path.join(product,contract.helper);
   hardSourceVerified=contract.helper==="tests/fixtures/owned-crash.ts"&&contract.requiredNativeSignal==="SIGKILL"&&
     contract.requiresOwnedChildAtActualBoundary===true&&contract.requiresStaleLeaseIdentityAndBytes===true&&
     contract.qualifiesFromExactPassedBoundCaseOnly===true&&bound.fixtures.some(x=>x.file===contract.helper&&x.sha256===contract.sha256)&&
     fs.lstatSync(f).isFile()&&fs.realpathSync.native(f)===f&&hash(fs.readFileSync(f))===contract.sha256;
 }catch{}
 const passed=(!hard||hardSourceVerified)&&["win32","linux"].includes(os)&&exit===0&&j.success===true&&exactFile&&exactInventory&&independent&&counts.selected===c.count&&counts.passed===expectedPass&&counts.failed===0&&counts.platformSkipped===expectedSkip&&counts.unexpectedSkipped===0&&counts.otherSelected===0&&counts.notSelectedRegistered===c.registeredCount-c.count&&counts.notSelectedSkipped===counts.notSelectedRegistered&&j.numPassedTests===expectedPass&&j.numFailedTests===0&&j.numPendingTests===expectedSkip+counts.notSelectedRegistered&&(j.numTodoTests??0)===0;
 return {verdict:passed?"passed":"incomplete",platform:os,selection:c.kind,file:c.file,exactFile,exactInventory,independentZeroUnhandled:independent,expectedPassed:expectedPass,expectedPlatformSkipped:expectedSkip,counts,cases,unselectedRegistered:outside.map(x=>({titleId:hash(x.title??""),status:skip(x)?"not-selected":x.status==="passed"?"unexpected-executed":"unexpected"})),platformSkipOnly:platformSkip&&passed,
  ...(hard?{hardTerminationEvidence:{helperSourceVerified:hardSourceVerified,helperSourceSha256:hardSourceVerified?contract.sha256:null,
   observedPassedCases:counts.passed,qualifiedCases:passed?counts.passed:0,requiredNativeSignal:"SIGKILL",
   verification:"exact source-bound independent test requires actual owned child boundary, native hard termination result and unchanged stale lease identity/bytes"}}:{}),
   ...(c.key==="plan-crash"?{planJournalBoundaries:desired.map(x=>({titleId:hash(x.title),boundary:bound.planJournalBoundaries[x.title],qualified:passed&&x.status==="passed"}))}:{})};
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(ownFile))try{runCli();}catch{console.error("bounded storage test runner admission failed");process.exitCode=125;}
