// Proposed isolated Linux ordinary source qualification; no release/product writes.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {execFileSync,spawn} from "node:child_process";
import {createHash} from "node:crypto";
import {stripVTControlCharacters} from "node:util";
import {platformResources,reason as resourceReason,samplePlatformResources} from "./workbench-sync-owner-admission.mjs";
import {commandFor,compareCases,checkoutBlobMatches,constructExactCmdCheckout} from "./workbench-sync-owner-contract.mjs";
const e=process.env,qa=fs.realpathSync.native(process.cwd());
const ref="refs/heads/qa/workbench-delivery-a22-sync-owners-34-r5-20261225";
const scope=JSON.parse(fs.readFileSync(new URL("./workbench-sync-owner-scope.json",import.meta.url),"utf8"));
const inputs=JSON.parse(fs.readFileSync(new URL("./workbench-sync-owner-inputs.json",import.meta.url),"utf8"));
const base="061368e6183738c78df86cd93b538c768e399dfc",tree="35c2836f3824fb18b219a2b23dc479a1922b60ca";
const approved=[".github/workflows/ci.yml",...["scope.json","inputs.json","admission.mjs","guard.py","run.mjs","reporter.mjs","contract.mjs","controls.mjs","python-controls.py","python-command-controls.json"].map(x=>".github/scripts/workbench-sync-owner-"+x)].sort();
const hash=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const fail=message=>Object.assign(new Error(message),{admissionReason:message});
const git=(cwd,...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"],timeout:15000,maxBuffer:16*1024*1024});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const deep=v=>Array.isArray(v)?v.map(deep):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,deep(v[k])])):v;
const equal=(a,b)=>same(deep(a),deep(b));
const safeRelative=p=>typeof p==="string"&&/^plugins\/versioning\/(?:src\/engine|test)\/[a-z0-9.-]+\.tsx?$/.test(p)&&!p.includes("..");
const readJson=p=>{const s=fs.lstatSync(p);if(!s.isFile()||fs.realpathSync.native(p)!==p||s.size>24*1024*1024)throw fail("invalid private structured receipt");return JSON.parse(fs.readFileSync(p,"utf8"));};
const b3="actual-C-plus-push-head",b4="actual-C-plus-push-head-and-merge",test=scope.formatSelectionThirdOld[0],m3=scope.newProductPathsThird,m4=scope.newProductPathsFourth;
const targets=Object.keys(scope.rawStages[b4]).sort();
const report={productSource:base,productTree:tree,productParents:scope.productParents,candidate:e.GITHUB_SHA,run:e.GITHUB_RUN_ID,attempt:e.GITHUB_RUN_ATTEMPT,
  scope:"A22 owner extraction observation only; never R13/A24/native/release",thresholds:scope.sameResourceGateAsCurrentOfficial,stages:[]};
let own,product,scratch,publicDir,store,inventory,current={},hardStopped=false,interrupted=false,stopCurrent;
for(const sig of ["SIGINT","SIGTERM"])process.on(sig,()=>{hardStopped=true;interrupted=true;stopCurrent?.("runner interrupted");});
function checkQa(){
 if(git(qa,"rev-parse","HEAD").trim()!==e.GITHUB_SHA||git(qa,"status","--porcelain","--untracked-files=normal").trim())throw fail("changed QA checkout");
}
function validate(){
 if(scope.status!=="BOUND-REVIEWED-PRECONTROLS-REQUIRED"||scope.qualificationReviewed!==true||scope.preControlRequired!==true||scope.preControlActualPassed!==false||scope.doNotDispatch!==false||scope.productSource!==base||scope.productTree!==tree||
   e.GITHUB_ACTIONS!=="true"||e.GITHUB_EVENT_NAME!=="push"||e.GITHUB_REF!==ref||e.GITHUB_REPOSITORY?.toLowerCase()!=="namewta/huhu"||
   e.RUNNER_ENVIRONMENT!=="github-hosted"||process.platform!=="linux"||process.arch!=="x64"||e.RUNNER_OS!=="Linux"||e.RUNNER_ARCH!=="X64"||
   e.HUHU_ADMISSION_RUNNER_LABEL!=="ubuntu-22.04"||Object.hasOwn(e,"ELECTRON_RENDERER_URL")||!e.ImageOS||!e.ImageVersion||
   !/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??"")||!/^\d+$/.test(e.GITHUB_RUN_ID??"")||!/^\d+$/.test(e.GITHUB_RUN_ATTEMPT??"")||
   fs.realpathSync.native(e.GITHUB_WORKSPACE)!==qa)throw fail("unbound or wrong hosted context");
 checkQa();
 if(git(qa,"show","-s","--format=%P",e.GITHUB_SHA).trim()!==base||git(qa,"rev-parse",base+"^{tree}").trim()!==tree||
   !same(git(qa,"show","-s","--format=%P",base).trim().split(" "),scope.productParents)||
   !same(git(qa,"diff","--name-only","--no-renames",base,e.GITHUB_SHA).trim().split("\n").sort(),approved))throw fail("strict QA-only source ancestry mismatch");
 if(targets.length!==7||targets.some(p=>!safeRelative(p))||m3.length!==4||m4.length!==2||!targets.includes(test)||
    !same(scope.proposedTests.map(v=>[v.stage,v.expected]),[["third-old-32",32],["third-new-72",72],["fourth-old-34",34],["fourth-new-74",74]]))throw fail("invalid narrowed source scope");
 for(const [tag,files] of Object.entries(scope.rawStages)) {
   if(!same(Object.keys(files).sort(),Object.keys(inputs[tag]??{}).sort()))throw fail("input inventory mismatch");
   for(const [p,v] of Object.entries(files)){const s=inputs[tag][p],b=Buffer.from(s,"base64");if(b.toString("base64")!==s||hash(b)!==v.sha256||b.length!==v.bytes)throw fail("input byte identity mismatch");}
 }
 if(!same(Object.keys(inputs).sort(),Object.keys(scope.rawStages).sort()))throw fail("unknown input stage");
 const precise=Object.keys(scope.sourceFixture).sort();
 for(const row of scope.proposedTests){
  const expected=scope.caseSets[row.stage];
  if(expected.length!==row.expected||new Set(expected.map(r=>r.file+"\0"+r.title)).size!==row.expected||
     !same(row.files,row.mode==="sync-only"?[test]:precise)||!same([...new Set(expected.map(r=>r.file))].sort(),[...row.files].sort()))throw fail("case scope mismatch");
 }
 const pre=scope.preControlPlan;
 if(!same(pre.syntax,["workbench-sync-owner-admission.mjs","workbench-sync-owner-run.mjs","workbench-sync-owner-contract.mjs","workbench-sync-owner-reporter.mjs","workbench-sync-owner-controls.mjs"])||
    !same(pre.stages,["pre-node-version",...pre.syntax.map(p=>"pre-syntax-"+path.basename(p,".mjs")),"pre-python-contract","pre-js-contract"])||
    !equal(pre.expectedJS,{actualPureFunctionControls:true,commandCrossLanguageChecks:23,positive:4,negative:88,red:8,projectionPositive:2,projectionNegative:7,projectionConstructionPositive:1,projectionConstructionNegative:3,nonAsciiPreserved:57,productRan:false,nativeRan:false})||
    pre.expectedPython.positive!==23||pre.expectedPython.negative!==284||pre.expectedPython.preGatePositive!==1||pre.expectedPython.preGateNegative!==28||
    pre.expectedPython.phaseIdentityClosurePositive!==1||pre.expectedPython.previousPhaseIdentityClosureRed!==1||
    pre.expectedPython.noProcessLaunch!==true||pre.expectedPython.noHostedMimic!==true||
    !equal(pre.expectedPython,readJson(path.join(qa,".github/scripts/workbench-sync-owner-python-command-controls.json"))))throw fail("precontrol immutable policy differs");
 const lockNames=[".node-version","pnpm-lock.yaml","package.json","pnpm-workspace.yaml","oxlint.json"].sort();
 if(!same(Object.keys(scope.lock).sort(),lockNames))throw fail("pre-lock exact paths differ");
 for(const file of lockNames){
  const target=path.join(qa,file);if(!fs.lstatSync(target).isFile()||fs.realpathSync.native(target)!==target||
    hash(fs.readFileSync(target))!==scope.lock[file].sha256||blob(fs.readFileSync(target))!==scope.lock[file].gitBlob)throw fail("pre-lock source hash differs");
 }
 const projection=scope.checkoutProjection;
 if(projection.cmdPath!=="apps/desktop/resources/bin/huhu.cmd"||projection.cmdMode!=="100644"||
    projection.cmdBlob!=="75f8ba64d3d3fbcd6c2ef35301d21d9bca3de289"||projection.attributePath!==".gitattributes"||
    projection.attributeBlob!=="c3bb5bc8b93af8b911fd9fb511bdf3312f9be434"||
    projection.attributeSHA256!=="f2066bf1b543ab7338ce0b35410ceb00feca284e2626bb4fb919ffae92c61990"||
    projection.cmdRawSHA256!=="0278710499c7da8b85d27a37ebf532587e6c67965ceb4b97d5c8cee3bf3fb71a"||
    projection.cmdCheckoutSHA256!=="46b0e81011a3a557579f4a4e892254f84e3681f381aa7af206291b8511f4b69b"||
    projection.cmdRawBytes!==415||projection.cmdCheckoutBytes!==424||projection.realGitFixture!==true||projection.actualDetachedCheckout!==true||
    blob(fs.readFileSync(path.join(qa,projection.attributePath)))!==projection.attributeBlob||
    hash(fs.readFileSync(path.join(qa,projection.attributePath)))!==projection.attributeSHA256)throw fail("exact C checkout-attribute evidence differs");
 const raw=Buffer.from(projection.rawBase64,"base64"),checkout=Buffer.from(projection.checkoutBase64,"base64");
 if(raw.length!==415||hash(raw)!==projection.cmdRawSHA256||blob(raw)!==projection.cmdBlob||raw.includes(13)||
    checkout.length!==424||hash(checkout)!==projection.cmdCheckoutSHA256)throw fail("exact pinned .cmd raw and expected checkout input hashes differ");
 report.preLock={verified:true,files:scope.lock,precontrolPolicySha256:pre.expectedPython.policySHA256,soleCheckoutProjection:{file:projection.cmdPath,attributeBlob:projection.attributeBlob,rawBlob:projection.cmdBlob,expectedCheckoutSHA256:projection.cmdCheckoutSHA256,allOtherPathsRaw:true}};
 report.phase1={state:"not run",qualificationOnly:true,expectedStages:pre.stages};
 report.phase2={state:"not run",productSource:base,expectedCases:[32,72,34,74]};
 report.runner={release:os.release(),imageOS:e.ImageOS,imageVersion:e.ImageVersion,node:process.version};
}
function checkQaOnly(){
 checkQa();const r=git(qa,"worktree","list","--porcelain").trim().split(/\n\n/u);
 if(r.length!==1||!r[0].startsWith("worktree "+qa+"\n")||fs.existsSync(product))throw fail("precontrol must not materialize product");
}
function init(mode){
 const owner=fs.realpathSync.native(e.RUNNER_TEMP);own=path.join(owner,"u3-"+e.GITHUB_RUN_ID+"-"+e.GITHUB_RUN_ATTEMPT);
 product=path.join(own,"product");scratch=path.join(own,"s");publicDir=path.join(own,"public");store=path.join(own,"pnpm-store");
 if(mode==="--preflight"){fs.mkdirSync(own,{mode:0o700});fs.mkdirSync(publicDir,{mode:0o700});}
 for(const p of [own,publicDir])if(!fs.lstatSync(p).isDirectory()||fs.realpathSync.native(p)!==p)throw fail("noncanonical owned root");
 if(mode==="--run"){
   const prior=readJson(path.join(publicDir,"summary.json"));
   if(prior.candidate!==e.GITHUB_SHA||prior.run!==e.GITHUB_RUN_ID||prior.attempt!==e.GITHUB_RUN_ATTEMPT||prior.status!=="admitted-only"||
      !same(fs.readdirSync(own).sort(),["public"]))throw fail("preflight scope stale");
   for(const p of [scratch,store])fs.mkdirSync(p,{mode:0o700});
 }
 Object.assign(e,{HUHU_QA_REPORT_DIR:own,HUHU_QA_PUBLIC_DIR:publicDir,HUHU_QA_PRODUCT_DIR:product,HUHU_QA_SCRATCH_DIR:scratch,npm_config_store_dir:store,TMPDIR:scratch,TMP:scratch,TEMP:scratch});
 const records=git(qa,"worktree","list","--porcelain").trim().split(/\n\n/u);
 if(records.length!==1||!records[0].startsWith("worktree "+qa+"\n")||fs.existsSync(product))throw fail("unexpected pre-existing worktree");
}
const write=(name,v)=>fs.writeFileSync(path.join(publicDir,name),JSON.stringify(v,null,2)+"\n");
const persist=()=>write("summary.json",report);
function redactAdmission(sample){return {...sample,volumes:{...sample.volumes,observed:sample.volumes.observed.map(v=>({...v,paths:v.paths.map(({resolvedParent:_private,...r})=>r)}))}};}
function admission(name){const s=platformResources();write(name+"-admission.json",redactAdmission(s));if(!s.qualified)throw fail("initial resource floor not established");return s;}
const initialFloor=s=>s.availableGiB>=10&&s.diskQualified&&s.volumes.every(v=>v.freeGiB>=40);
const sameOom=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k]);
const safeToken=s=>typeof s==="string"&&/^[A-Za-z0-9_./:,@=+-]+$/.test(s);
function readInventory(){
 const rows={};for(const row of git(qa,"ls-tree","-r","-z",base).split("\0").filter(Boolean)){
  const [meta,p]=row.split("\t");const [mode,kind,oid]=meta.split(" ");
  if(!p||p.startsWith("/")||p.split("/").includes("..")||kind!=="blob"||!["100644","100755","120000"].includes(mode)||Object.hasOwn(rows,p))throw fail("invalid Git source inventory");
  rows[p]={mode,oid};
 }if(Object.keys(rows).length!==11635)throw fail("full C Git blob inventory differs");return rows;
}
function sourceBytes(p){
 const f=path.join(product,p),st=fs.lstatSync(f),record=inventory[p];
 if(st.isSymbolicLink()){
  if(record?.mode!=="120000")throw fail("unexpected source symlink");
  return {b:Buffer.from(fs.readlinkSync(f)),mode:"120000"};
 }
 if(!st.isFile()||fs.realpathSync.native(f)!==f)throw fail("invalid source regular file");
 return {b:fs.readFileSync(f),mode:st.mode&0o111?"100755":"100644"};
}
function digestOverlay(){return hash(Buffer.from(JSON.stringify(Object.fromEntries(Object.entries(current).sort()))));}
function verifySource(allowFormat=[]){
 checkQa();
 const records=git(qa,"worktree","list","--porcelain").trim().split(/\n\n/u);
 if(records.length!==2||!records.some(r=>r.startsWith("worktree "+product+"\nHEAD "+base+"\n")&&r.split("\n").includes("detached"))||
    fs.realpathSync.native(product)!==product||git(product,"rev-parse","HEAD").trim()!==base)throw fail("exact detached worktree changed");
 if(!inventory)inventory=readInventory();
 const all=[...new Set([...Object.keys(inventory),...Object.keys(current)])].sort();
 for(const p of all){
  const {b,mode}=sourceBytes(p),old=inventory[p],now=current[p];
  if(mode!==(old?.mode??"100644"))throw fail("source mode changed");
  if(allowFormat.includes(p)){if(!targets.includes(p)||!now)throw fail("unexpected formatter target");current[p]={sha256:hash(b),bytes:b.length};}
  else if(now?hash(b)!==now.sha256||b.length!==now.bytes:!checkoutBlobMatches(scope.checkoutProjection,p,old,b))throw fail("source bytes differ outside exact overlay");
 }
 // All untracked regular source entries must be our explicit additions; nothing
 // in ignored dependency/build directories is credited as product source.
 const untracked=git(product,"ls-files","--others","--exclude-standard","-z").split("\0").filter(Boolean).sort();
 if(!same(untracked,Object.keys(current).filter(p=>!inventory[p]).sort()))throw fail("unexpected untracked source");
 return digestOverlay();
}
function applyRaw(tag,files,label){
 const pre=admission(label),start=samplePlatformResources(pre);if(!initialFloor(start))throw fail("raw overlay preflight failed");
 verifySource();for(const p of files){
  if(!targets.includes(p)||!safeRelative(p))throw fail("invalid owned source path");
  const expected=scope.rawStages[tag][p],b=Buffer.from(inputs[tag][p],"base64"),f=path.join(product,p);
  if(!expected||hash(b)!==expected.sha256)throw fail("raw candidate input changed");
  const exists=fs.existsSync(f);if(exists&&(!fs.lstatSync(f).isFile()||fs.realpathSync.native(f)!==f))throw fail("unsafe source replacement");
  if(!exists&&fs.realpathSync.native(path.dirname(f))!==path.dirname(f))throw fail("unsafe source creation");
  fs.writeFileSync(f,b,{flag:exists?"w":"wx",mode:0o644});
  current[p]={sha256:hash(b),bytes:b.length};
 }const overlay=verifySource(),end=samplePlatformResources(pre);if(!initialFloor(end)||!sameOom(start.oomCounters,end.oomCounters))throw fail("raw overlay resource boundary changed");write(label+"-overlay.json",{overlay,before:start,after:end});return overlay;
}
function saveSource(tag){
 const overlay=verifySource(),folder=path.join(publicDir,"formatted-source",tag);fs.mkdirSync(folder,{recursive:true,mode:0o700});
 for(const p of Object.keys(current).sort()){
  const f=path.join(folder,p);fs.mkdirSync(path.dirname(f),{recursive:true,mode:0o700});fs.writeFileSync(f,sourceBytes(p).b,{flag:"wx",mode:0o600});
 }
 fs.writeFileSync(path.join(folder,"source.json"),JSON.stringify({base,tree,stage:tag,overlay,files:current},null,2)+"\n",{flag:"wx",mode:0o600});
 return overlay;
}
// Original R13 receipt projection and independent process supervisor validation.
const linuxOutcomes = new Set([
  "child-exit", "stop-requested", "cgroup-changed", "live-descendant", "drain-unconfirmed",
  "interrupted-before-launch", "setup-failed", "supervision-error", "late-descendant",
]);
const survivorKindKeys=["xvfb","dbus","electron","chromium","crashpad","node","pnpm","shell","core","python","other","unavailable"];
const survivorStateKeys=["running","sleeping","uninterruptible","stopped","zombie","dead","other","unavailable"];
const exactKeys=(value,keys)=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&JSON.stringify(Object.keys(value).sort())===JSON.stringify([...keys].sort());
function survivorFacts(value) {
  if(!exactKeys(value,["observedCount","classifiedCount","capped","byKind","byState"])||
    !Number.isSafeInteger(value.observedCount)||value.observedCount<0||value.observedCount>1000000||
    value.classifiedCount!==Math.min(256,value.observedCount)||value.capped!==(value.observedCount>256))return null;
  const counts=(v,keys)=>exactKeys(v,keys)&&Object.values(v).every(n=>Number.isSafeInteger(n)&&n>=0&&n<=256)&&
    Object.values(v).reduce((a,n)=>a+n,0)===value.classifiedCount;
  return counts(value.byKind,survivorKindKeys)&&counts(value.byState,survivorStateKeys)?value:null;
}
function readReceipt(file, exit) {
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  const survives=value.survivors===null?null:survivorFacts(value.survivors);
  const censusRequired=["live-descendant","late-descendant"].includes(value.outcome);
  const censusOptional=value.outcome==="drain-unconfirmed";
  if (!exactKeys(value,["protocol","outcome","exitCode","rootExitCode","reaped","drained","survivors"])||
      (censusRequired?!survives:censusOptional?(value.survivors!==null&&!survives):value.survivors!==null)||
      value.protocol !== 1 || !linuxOutcomes.has(value.outcome) || value.exitCode !== exit?.code ||
      !Number.isSafeInteger(value.reaped) || value.reaped < 0 ||
      typeof value.drained !== "boolean" ||
      (value.rootExitCode !== null && !Number.isSafeInteger(value.rootExitCode)) ||
      (value.outcome === "child-exit" &&
        (!value.drained || value.rootExitCode === null ||
          value.exitCode !== (value.rootExitCode < 0 ? 128 - value.rootExitCode : value.rootExitCode))) ||
      (value.outcome !== "child-exit" && value.exitCode !== 124 && value.exitCode !== 125))
    throw fail("owned Linux supervision and drain receipt unverified");
  return { outcome: value.outcome, rootExitCode: value.rootExitCode, exitCode: value.exitCode,
    reaped: value.reaped, drained: value.drained, survivors: survives };
}

function validateCases(stage,exit,overlay){
 const actual=path.join(own,stage+".json"),receipt=path.join(own,stage+"-vitest-receipt.json");
 const json=readJson(actual);
 if(/Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(stripVTControlCharacters(fs.readFileSync(path.join(own,stage+".log"),"utf8"))))throw fail("unhandled error report; no qualification");
 const outcome=compareCases(scope,stage,product,json,readJson(receipt),overlay,exit);

 const failureRows=[];
 for(const f of json.testResults)for(const a of f.assertionResults)if(a.status==="failed"){
  const rel=path.relative(product,f.name).split(path.sep).join("/");
  const raw=stripVTControlCharacters(JSON.stringify(a.failureMessages??[]));
  const escaped=rel.split("").map(c=>".*+?^$\x7b\x7d()|[]\\".includes(c)?"\\"+c:c).join("");
  const match=new RegExp(escaped+":(\\d+):(\\d+)").exec(raw);
  failureRows.push({file:rel,titleSHA256:hash(Buffer.from(a.fullName)),kind:/TimeoutError|timed out|test timeout/i.test(raw)?"timeout":/Cannot find module|ERR_MODULE_NOT_FOUND|Failed to load url/i.test(raw)?"missing-module":/AssertionError|expect\(/i.test(raw)?"assertion":"other",sourceLine:match?Number(match[1]):null});
 }
 const result={failureRows,registered:outcome.registered,passed:outcome.passed,failed:outcome.failed,skip:0,todo:0,
   identities:outcome.cases.map(x=>({file:x.file,titleSHA256:hash(Buffer.from(x.title)),status:x.status})),
   source:base,overlay,actualJSONSha:hash(fs.readFileSync(actual)),independentReporterSha:hash(fs.readFileSync(receipt))};
 write(stage+"-cases.json",result);
 if(!outcome.qualified)throw fail("actual characterized test failure; no qualification");
 return result;
}
async function runStage(stage,seconds,formatTargets=[]){
 if(hardStopped||interrupted)throw fail("prior hard stop");
 const isCreate=stage==="create-product",isPre=scope.preControlPlan.stages.includes(stage),isTest=scope.proposedTests.some(x=>x.stage===stage);if(isPre||isCreate)checkQaOnly();const before=isCreate||isPre?null:verifySource();
 const rec={name:stage,status:"not run",beforeOverlay:before};report.stages.push(rec);persist();
 const argv=commandFor(scope,qa,own,stage);if(!Array.isArray(argv)||!argv.every(safeToken))throw fail("invalid exact command token");
 const log=path.join(own,stage+".log"),stopFile=path.join(own,stage+".stop"),supervisorFile=path.join(own,stage+"-supervisor.json");
 const samples=path.join(publicDir,stage+"-resources.jsonl"),sampleRecord=(v,kind)=>fs.appendFileSync(samples,JSON.stringify({kind,at:new Date().toISOString(),...v})+"\n");
 let child,reason,exited=false,exit,childError,killTimer,timer,low=0,previous;
 const stop=why=>{
  if(reason)return;reason=why;hardStopped=true;sampleRecord({reason:why},"hard-stop");
  if(child?.pid&&!exited){
   try{fs.writeFileSync(stopFile,why,{flag:"wx"});}catch{process.exit(1);}
   killTimer=setTimeout(()=>{if(exited)return;rec.status="failed";rec.reason=why;rec.cleanup="owned drain unconfirmed";persist();process.exit(1);},7000);
  }
 };
 try{
  const admissionSample=admission(stage);previous=samplePlatformResources(admissionSample);sampleRecord(previous,"before");
  if(!initialFloor(previous))throw fail("immediate 10GiB/40GiB stage floor not established");
  const fd=fs.openSync(log,"wx",0o600);
  try{child=spawn("python3",[path.join(qa,".github/scripts/workbench-sync-owner-guard.py"),...argv],{cwd:isCreate||isPre?qa:product,detached:true,stdio:["ignore",fd,fd],env:{...e,HUHU_SYNC_OWNER_STAGE:stage,HUHU_QA_STOP_FILE:stopFile,HUHU_QA_SUPERVISOR_FILE:supervisorFile,HUHU_QA_SUPERVISOR_PARENT_PID:String(process.pid),...(isTest&&{HUHU_SYNC_OWNER_SOURCE_RECEIPT:before,HUHU_SYNC_OWNER_VITEST_RECEIPT:path.join(own,stage+"-vitest-receipt.json")})}});}finally{fs.closeSync(fd);}
  const done=new Promise(resolve=>{child.once("error",err=>{childError=err;exited=true;resolve();});child.once("close",(code,signal)=>{exit={code,signal};exited=true;resolve();});});
  stopCurrent=stop;const start=performance.now();let last=start;
  rec.status="running";persist();
  const tick=()=>{
   if(exited||reason)return;const now=performance.now();
   try{
    if(now-start>=seconds*1000)return stop("owned stage deadline");
    if(now-last>5000)return stop("resource sample scheduling gap exceeded 5 s");last=now;
    const cur=samplePlatformResources(admissionSample);sampleRecord(cur,"running");
    if(performance.now()-now>5000)return stop("resource sample missed hard-stop interval");
    if(!cur.diskQualified)return stop("relevant volume crossed hard limit");
    if(!sameOom(previous.oomCounters,cur.oomCounters))return stop("native OOM counter changed");
    previous=cur;low=cur.availableGiB<3?low+1:0;if(low>=2)return stop("two consecutive effective memory samples below 3 GiB");
    timer=setTimeout(tick,Math.max(0,4000-(performance.now()-now)));
   }catch{stop("runtime resource observation unverified");}
  };timer=setTimeout(tick,4000);
  await done;clearTimeout(timer);clearTimeout(killTimer);rec.elapsedSeconds=(performance.now()-start)/1000;rec.exit=exit??null;
  if(childError||exit?.signal||!Number.isInteger(exit?.code)||!fs.existsSync(supervisorFile))throw fail("supervisor receipt or actual exit missing");
  rec.supervisor=readReceipt(supervisorFile,exit);
  const final=samplePlatformResources(admissionSample);sampleRecord(final,"after");
  if(rec.elapsedSeconds>seconds||reason||!final.diskQualified||!sameOom(previous.oomCounters,final.oomCounters)||(low>=1&&final.availableGiB<3)||exit.code>=124||rec.supervisor.outcome!=="child-exit"||!rec.supervisor.drained)throw fail(reason??"final resource or owned shutdown failure");
  const after=isPre?(checkQaOnly(),null):verifySource(formatTargets);rec.afterOverlay=after;
  if(!isCreate&&!isPre&&!formatTargets.length&&after!==before)throw fail("unexpected overlay changed after command");
  if(isTest)rec.tests=validateCases(stage,exit.code,before);
  else if(exit.code!==0)throw fail("ordinary setup, formatting or lint exited nonzero");
  if(stage==="pnpm-version"&&fs.readFileSync(log,"utf8").trim()!=="12.10.1")throw fail("pinned pnpm mismatch");
  if(stage==="pnpm-store"){
   const actual=fs.readFileSync(log,"utf8").trim();if(!path.isAbsolute(actual)||/[\r\n]/.test(actual)||path.relative(store,actual)===".."||path.relative(store,actual).startsWith("../")||path.isAbsolute(path.relative(store,actual))||fs.realpathSync.native(store)!==store)throw fail("unowned actual pnpm store");
   e.HUHU_QA_PNPM_STORE_PATH=actual;
  }
  if(stage==="vitest-version"&&(!/^vitest\/3\.2\.7(?: +[^\r\n]+)?$/.test(fs.readFileSync(log,"utf8").trim())||JSON.parse(fs.readFileSync(path.join(product,"node_modules/vitest/package.json"),"utf8")).version!=="3.2.7"))throw fail("pinned Vitest mismatch");
  if(isPre){
   const raw=fs.readFileSync(log,"utf8").trim();
   if(stage==="pre-node-version"){if(raw!==process.version||!/^v24\.\d+\.\d+$/.test(raw))throw fail("official locked Node major differs");rec.node=raw;}
   else if(stage==="pre-python-contract"){const x=JSON.parse(raw);if(!equal(x,scope.preControlPlan.expectedPython))throw fail("actual Python policy differs");rec.actualPython=x;}
   else if(stage==="pre-js-contract"){const x=JSON.parse(raw);if(!equal(x,scope.preControlPlan.expectedJS))throw fail("actual JS policy differs");rec.actualJS=x;}
   else if(raw)throw fail("unexpected actual Node syntax output");
   rec.preControlFilePins={stage,logSha256:hash(fs.readFileSync(log)),supervisorSha256:hash(fs.readFileSync(supervisorFile)),resourcesSha256:hash(fs.readFileSync(samples))};
  }
  rec.status="passed";
 }catch(err){
  rec.status=child?"failed":"blocked";rec.reason=resourceReason(err);hardStopped=true;
  if(child&&!exited){stop(rec.reason);const limit=Date.now()+9000;while(!exited&&Date.now()<limit)await new Promise(r=>setTimeout(r,100));if(!exited){rec.cleanup="owned subreaper did not confirm exit";persist();process.exit(1);}}
  throw err;
 }finally{clearTimeout(timer);clearTimeout(killTimer);stopCurrent=undefined;persist();console.log(stage,rec.status,rec.reason??"");}
}
function ensureTransport(){
 const src="plugins/versioning/src/engine/",a=src+"sync-transport.ts",b=src+"sync-preview-reader.ts";
 const original=Buffer.from(inputs["actual-C"][a],"base64"),now=sourceBytes(a).b,marker=Buffer.from("export class SyncTransport");
 if(original.indexOf(marker)<0||now.indexOf(marker)<0||!original.subarray(original.indexOf(marker)).equals(now.subarray(now.indexOf(marker)))||
    hash(sourceBytes(b).b)!==scope.rawStages["actual-C"][b].sha256)throw fail("transport or preview owner behavior source changed");
}
try{
 validate();const mode=process.argv[2];if(!["--preflight","--run"].includes(mode))throw fail("unknown entry");init(mode);
 if(mode==="--preflight"){
  const pre=admission("runner"),at=performance.now(),s=samplePlatformResources(pre);write("runner-periodic-probe.json",s);
  if(performance.now()-at>5000||!initialFloor(s))throw fail("initial periodic resource guard failed");report.status="admitted-only";
 }else{
  if(process.versions.node.split(".")[0]!=="24")throw fail("wrong Node");
  report.phase1.state="running";persist();
  for(const name of scope.preControlPlan.stages)await runStage(name,120);
  checkQaOnly();
  const projection=scope.checkoutProjection,rawCmd=Buffer.from(projection.rawBase64,"base64"),expectedCmd=Buffer.from(projection.checkoutBase64,"base64");
  if(!constructExactCmdCheckout(projection,rawCmd).equals(expectedCmd))throw fail("actual precontrol fixed .cmd projection differs");
  const pre=report.stages.filter(x=>scope.preControlPlan.stages.includes(x.name));
  if(!same(pre.map(x=>x.name),scope.preControlPlan.stages)||!pre.every(x=>x.status==="passed"&&x.preControlFilePins))throw fail("actual precontrol not complete");
  const proof={protocol:1,source:base,candidate:e.GITHUB_SHA,run:e.GITHUB_RUN_ID,attempt:e.GITHUB_RUN_ATTEMPT,node:pre.find(x=>x.name==="pre-node-version").node,
    actualPython:pre.find(x=>x.name==="pre-python-contract").actualPython,actualJS:pre.find(x=>x.name==="pre-js-contract").actualJS,
    stages:pre.map(x=>x.preControlFilePins),allPassed:true};
  fs.writeFileSync(path.join(own,"precontrol.json"),JSON.stringify(proof,null,2)+"\n",{flag:"wx",mode:0o600});write("precontrol.json",proof);
  report.phase1={state:"passed",qualificationOnly:true,receiptSha256:hash(fs.readFileSync(path.join(own,"precontrol.json"))),actualControls:proof.actualJS,actualPython:{positive:proof.actualPython.positive,negative:proof.actualPython.negative,preGatePositive:proof.actualPython.preGatePositive,preGateNegative:proof.actualPython.preGateNegative}};
  report.phase2.state="running";persist();
  await runStage("create-product",120);await runStage("pnpm-version",60);await runStage("pnpm-store",60);await runStage("frozen-install",40*60);await runStage("vitest-version",60);
  applyRaw(b3,[test],"third-old-overlay");await runStage("third-old-format",120,[test]);saveSource("third-old");const t3=hash(sourceBytes(test).b);await runStage("third-old-32",12*60);
  applyRaw(b3,m3,"third-new-overlay");await runStage("third-new-format",120,m3);if(hash(sourceBytes(test).b)!==t3)throw fail("third old/new test bytes differ");ensureTransport();saveSource("third-new");await runStage("third-new-lint",120);await runStage("third-new-72",12*60);
  const prior=sourceBytes(test).b.toString("utf8").split("\n");
  applyRaw(b4,[test],"fourth-old-overlay");await runStage("fourth-old-format",120,[test]);const next=sourceBytes(test).b.toString("utf8").split("\n");let i=0;for(const s of next)if(s===prior[i])i++;if(i!==prior.length)throw fail("fourth test changes prior original lines");
  saveSource("fourth-old");const t4=hash(sourceBytes(test).b);await runStage("fourth-old-34",12*60);
  applyRaw(b4,m4,"fourth-new-overlay");await runStage("fourth-new-format",120,m4);if(hash(sourceBytes(test).b)!==t4)throw fail("fourth old/new test bytes differ");ensureTransport();
  const lf=sourceBytes("plugins/versioning/src/engine/sync.ts").b.reduce((n,b)=>n+(b===10?1:0),0);if(lf>950)throw fail("actual formatted sync size exceeds 950 LF");report.finalSyncLF=lf;
  saveSource("fourth-new");await runStage("fourth-new-lint",120);await runStage("fourth-new-74",12*60);
  report.phase2.state="passed";report.status="actual isolated A22 ordinary owner characterization passed; not R13, native or final product acceptance";
 }
}catch(error){if(report.phase1?.state==="running")report.phase1.state="failed";if(report.phase2?.state==="running")report.phase2.state="failed";report.status="blocked-or-failed";report.reason=resourceReason(error);console.error(report.reason);process.exitCode=1;}
finally{if(publicDir)try{if(process.argv[2]==="--run"){for(const name of [...scope.preControlPlan.stages,"create-product","pnpm-version","pnpm-store","frozen-install","vitest-version","third-old-format","third-old-32","third-new-format","third-new-lint","third-new-72","fourth-old-format","fourth-old-34","fourth-new-format","fourth-new-lint","fourth-new-74"])if(!report.stages.some(v=>v.name===name))report.stages.push({name,status:"not run"});}persist();}catch{process.exitCode=1;}}
