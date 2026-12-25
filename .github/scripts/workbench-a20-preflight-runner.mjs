import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {execFileSync,spawn} from "node:child_process";
import {platformResources,samplePlatformResources,reason} from "./workbench-admission.mjs";
import {a20Source,cohorts,witnesses} from "./workbench-a20-report.mjs";
const e=process.env, B=a20Source.product, tree=a20Source.tree;
const ref="refs/heads/qa/workbench-delivery-a20-sftp-r8-header-owner-20261225";
const qa=fs.realpathSync.native(process.cwd()), temp=fs.realpathSync.native(e.RUNNER_TEMP);
const own=path.join(temp,"s6-"+e.GITHUB_RUN_ID+"-"+e.GITHUB_RUN_ATTEMPT),pub=path.join(own,"public"),scratch=path.join(own,"s"),product=path.join(own,"product"),store=path.join(own,"pnpm-store");
const fixture=path.join(temp,"a8");
const stage="header-source-qualification",stop=path.join(own,stage+".stop"),supervisor=path.join(own,stage+"-supervisor.json");
const script=path.join(qa,".github/scripts/workbench-a20-preflight-runner.mjs");
const controller=path.join(qa,".github/scripts/workbench-platform-probes.mjs");
const hash=v=>crypto.createHash("sha256").update(v).digest("hex");
const check=(ok,msg)=>{if(!ok)throw Object.assign(new Error(msg),{admissionReason:msg});};
const git=(...args)=>execFileSync("git",args,{cwd:qa,timeout:15000,maxBuffer:10*1024*1024,stdio:["ignore","pipe","pipe"],env:{...e,GIT_OPTIONAL_LOCKS:"0",GIT_NO_LAZY_FETCH:"1"}});
const text=(...a)=>git(...a).toString("utf8").trim();
const put=(f,v)=>fs.writeFileSync(f,v,{flag:"wx",mode:0o600});
const json=(f,v)=>put(f,JSON.stringify(v)+"\n");
const exactFile=f=>fs.lstatSync(f).isFile()&&!fs.lstatSync(f).isSymbolicLink()&&fs.realpathSync.native(f)===f;
const from=(s,p)=>JSON.parse(s.match(p)[1]);
function validate(){
  check(e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="push"&&e.GITHUB_REF===ref&&e.GITHUB_REPOSITORY?.toLowerCase()==="namewta/huhu"&&
    e.RUNNER_ENVIRONMENT==="github-hosted"&&e.RUNNER_OS==="Linux"&&e.RUNNER_ARCH==="X64"&&process.platform==="linux"&&process.arch==="x64"&&
    e.HUHU_ADMISSION_RUNNER_LABEL==="ubuntu-22.04"&&e.HUHU_A20_QUALIFICATION_JOB==="source"&&process.versions.node.split(".")[0]==="24"&&
    /^[a-f0-9]{40}$/.test(e.GITHUB_SHA??"")&&/^\d+$/.test(e.GITHUB_RUN_ID??"")&&/^\d+$/.test(e.GITHUB_RUN_ATTEMPT??"")&&
    qa===fs.realpathSync.native(e.GITHUB_WORKSPACE)&&text("rev-parse","HEAD")===e.GITHUB_SHA&&text("show","-s","--format=%P","HEAD")===B&&
    text("show","-s","--format=%T",B)===tree&&text("status","--porcelain","--untracked-files=normal")===""&&text("rev-parse","--is-shallow-repository")==="false",
    "exact source-qualification hosted checkout unverified");
  const src=fs.readFileSync(controller,"utf8");
  const allowed=JSON.parse(src.match(/const approved = (\[[\s\S]*?\])\.sort\(\);/)[1].replace(/,\s*\]/,"]")).sort();
  check(JSON.stringify(text("diff","--name-only","--no-renames",B,e.GITHUB_SHA).split("\n").sort())===JSON.stringify(allowed),"source qualification QA path allowlist differs");
  return src;
}
function copy(f,data){fs.mkdirSync(path.dirname(f),{recursive:true,mode:0o700});put(f,data);}
function worker(){
  const ctrl=validate();
  check(e.HUHU_QA_STAGE===stage&&e.HUHU_QA_STAGE_BEFORE===B&&e.HUHU_QA_STAGE_AFTER===B&&!fs.existsSync(product)&&!fs.existsSync(fixture)&&fs.realpathSync.native(own)===own,
    "private source qualification worker context differs");
  const kit=path.join(scratch,"kit"),proof=path.join(kit,"proof"),overlay=path.join(kit,"overlay");
  const pb=from(ctrl,/const pairBinding=([\s\S]*?);\nconst diagnosticBinding/),db=from(ctrl,/const driverBinding = ([\s\S]*?);\nconst driverPath/),driverPath=ctrl.match(/const driverPath = "([^"]+)"/)[1];
  const allowed=JSON.parse(ctrl.match(/const approved = (\[[\s\S]*?\])\.sort\(\);/)[1].replace(/,\s*\]/,"]"));
  for(const n of allowed.filter(n=>n.startsWith(".github/scripts/")).map(n=>path.basename(n))){
    const f=path.join(qa,".github/scripts",n);check(exactFile(f),"noncanonical qualification source");copy(path.join(overlay,".github/scripts",n),fs.readFileSync(f));
  }
  copy(path.join(proof,"r8-actual-controls.mjs"),fs.readFileSync(path.join(qa,".github/scripts/workbench-a20-preflight-js.mjs")));
  copy(path.join(proof,"r8-actual-owner-controls.py"),fs.readFileSync(path.join(qa,".github/scripts/workbench-a20-preflight-py.py")));
  copy(path.join(kit,"manifest.json"),JSON.stringify({product:B,productTree:tree,r8ref:ref}));
  copy(path.join(kit,"pair-binding.json"),JSON.stringify(pb));
  for(const [name,pin] of Object.entries(db.original)){const bytes=git("show",db.source+":"+driverPath+"/"+name);check(hash(bytes)===pin,"original driver source differs");copy(path.join(kit,"control-inputs/original-driver",name),bytes);}
  for(const row of [...cohorts,...witnesses.map(w=>({...w,file:"tests/e2e/"+w.file}))]){
    const bytes=git("show",B+":"+row.file);check(hash(bytes)===row.sha,"bound ordinary source differs");copy(path.join(kit,"control-inputs/exact-source",row.file),bytes);
  }
  const child=(binary,args)=>execFileSync(binary,args,{cwd:kit,timeout:45000,stdio:["ignore","pipe","pipe"],maxBuffer:512*1024,env:{...e,PYTHONDONTWRITEBYTECODE:"1"}});
  const tap=child("node",["--test","--test-reporter=tap","--test-concurrency=1",path.join(overlay,".github/scripts/workbench-a20-header-pair-boundaries.test.mjs")]);
  const tapPath=path.join(proof,"actual-boundaries.tap");put(tapPath,tap);
  const jsRaw=child("node",[path.join(proof,"r8-actual-controls.mjs"),fixture,tapPath]);put(path.join(proof,"js-output.private"),jsRaw);
  const pyRaw=child("python3",["-B",path.join(proof,"r8-actual-owner-controls.py"),fixture]);put(path.join(proof,"py-output.private"),pyRaw);
  const jsR=JSON.parse(fs.readFileSync(path.join(proof,"r8-actual-controls.json"),"utf8")),pyR=JSON.parse(fs.readFileSync(path.join(proof,"r8-actual-owner-controls.json"),"utf8"));
  check(jsR.stages.length===27&&jsR.pairPositive===1&&jsR.pairNegative===27&&jsR.actualBoundaryTAP?.count===5&&jsR.actualBoundaryTAP.negatives===5&&
    jsR.originalLimit50Accepted===true&&jsR.above50Rejected===true&&jsR.oldRenderExpectedRedAccepted===true&&jsR.oldUnrelatedAssertionRejected===true&&jsR.oldWrongReceiptRejected===true&&jsR.oldWrongSourceRejected===true&&
    pyR.positiveCount===28&&Number.isInteger(pyR.negativeCount)&&pyR.negativeCount===179&&pyR.sourceQualificationActualPredicate===true&&pyR.actualBudget103Accepted104Rejected===true,
    "scoped actual short control counts or original limit not established");
  json(path.join(own,"worker-receipt.json"),{headerCases:5,actualTAPTitles:true,stageCount:27,pairPositive:1,pairNegative:27,tapNegatives:5,oldReporterControls:4,
    actualPythonPositive:pyR.positiveCount,actualPythonNegative:pyR.negativeCount,actualWorkerPredicate:true,limit50Accepted:true,limit50Point01Rejected:true,runtime103Accepted104Rejected:true,
    rawPrivateDigests:{tap:hash(tap),js:hash(fs.readFileSync(path.join(proof,"r8-actual-controls.json"))),py:hash(fs.readFileSync(path.join(proof,"r8-actual-owner-controls.json")))}});
}
function floor(v){return v.availableGiB>=10&&v.diskQualified&&v.volumes.every(x=>x.freeGiB>=40);}
function safeResources(v){return {availableGiB:v.availableGiB,minVolumeGiB:Math.min(...v.volumes.map(x=>x.freeGiB)),maximumUsedPercent:Math.max(...v.volumes.map(x=>x.usedPercent)),diskQualified:v.diskQualified};}
async function supervise(){
  validate();
  check(!fs.existsSync(own)&&!fs.existsSync(fixture)&&path.dirname(fixture)===temp,"prequalification scratch exists");
  for(const f of [own,pub,scratch,store]){fs.mkdirSync(f,{mode:0o700});check(fs.realpathSync.native(f)===f,"prequalification scratch noncanonical");}
  Object.assign(e,{HUHU_QA_REPORT_DIR:own,HUHU_QA_PUBLIC_DIR:pub,HUHU_QA_PRODUCT_DIR:product,HUHU_QA_SCRATCH_DIR:scratch,
    HUHU_QA_E2_DRIVER_DIR:path.join(scratch,"e2"),HUHU_QA_E2_DIAGNOSTIC_DIR:path.join(scratch,"segments"),HUHU_QA_E2_PAIRED_DIR:path.join(scratch,"paired"),
    npm_config_store_dir:store,TMPDIR:scratch,TMP:scratch,TEMP:scratch,HUHU_QA_STAGE:stage,HUHU_QA_STAGE_BEFORE:B,HUHU_QA_STAGE_AFTER:B,
    HUHU_QA_STOP_FILE:stop,HUHU_QA_SUPERVISOR_FILE:supervisor,HUHU_QA_SUPERVISOR_PARENT_PID:String(process.pid)});
  const pre=platformResources();check(pre.qualified,"source qualification initial resources below reviewed floor");
  const samples=[];
  function sample(){const v=samplePlatformResources(pre);samples.push({...safeResources(v),oomCounters:v.oomCounters});return v;}
  const initial=sample();check(floor(initial),"source qualification runtime resource floor unavailable");
  await new Promise(resolve=>setTimeout(resolve,1000));const second=sample();check(floor(second)&&JSON.stringify(second.oomCounters)===JSON.stringify(initial.oomCounters),"source qualification second initial sample fails");
  const log=fs.openSync(path.join(own,"worker.private.log"),"wx",0o600);
  let child;
  try{child=spawn("python3",[path.join(qa,".github/scripts/workbench-owned-command.py"),"node",script,"--worker"],{cwd:qa,env:e,detached:true,stdio:["ignore",log,log]});}
  finally{fs.closeSync(log);}
  const begun=performance.now();let error=null,done=false,result;
  const requestStop=(why)=>{if(error)return;error=why;try{put(stop,why);}catch{process.exit(1);}};
  for(const signal of ["SIGINT","SIGTERM"])process.on(signal,()=>requestStop("source qualification interrupted"));
  const ended=new Promise(resolve=>{child.once("error",()=>{done=true;resolve();});child.once("exit",(code,signal)=>{done=true;result={code,signal};resolve();});});
  let last=performance.now();
  const timer=setInterval(()=>{try{const now=performance.now();if(now-begun>90000||now-last>5000){requestStop("source qualification deadline or sample gap");return;}last=now;
    const v=sample();if(!floor(v)||JSON.stringify(v.oomCounters)!==JSON.stringify(initial.oomCounters))requestStop("source qualification effective resource stop");}
    catch{requestStop("source qualification resource observation unavailable");}},1000);
  const timeout=setTimeout(()=>requestStop("source qualification deadline"),90000);
  const failTimeout=setTimeout(()=>{if(!done)process.exit(1);},98000);
  await ended;clearInterval(timer);clearTimeout(timeout);clearTimeout(failTimeout);
  const final=sample(),sup=JSON.parse(fs.readFileSync(supervisor,"utf8"));
  check(!error&&result?.code===0&&!result.signal&&sup.protocol===1&&sup.outcome==="child-exit"&&sup.rootExitCode===0&&sup.exitCode===0&&sup.drained===true&&
    floor(final)&&JSON.stringify(final.oomCounters)===JSON.stringify(initial.oomCounters),"source qualification subprocess or natural-drain resource proof failed");
  const r=JSON.parse(fs.readFileSync(path.join(own,"worker-receipt.json"),"utf8"));
  check(r.headerCases===5&&r.actualTAPTitles===true&&r.stageCount===27,"source qualification worker evidence incomplete");
  const out={scope:"same workflow separate standard Ubuntu source-only qualification; no browser or product execution",candidate:e.GITHUB_SHA,product:B,tree,
    run:e.GITHUB_RUN_ID,attempt:e.GITHUB_RUN_ATTEMPT,worker:r,supervisor:sup,resources:samples.map(({oomCounters,...v})=>v),unchangedOom:true,qualified:true};
  const f=path.join(pub,"header-preflight.json");json(f,out);
  const digest=hash(fs.readFileSync(f));check(path.isAbsolute(e.GITHUB_OUTPUT??""),"missing hosted workflow output file");
  fs.appendFileSync(e.GITHUB_OUTPUT,"qualified_sha="+e.GITHUB_SHA+"\nqualified_product="+B+"\nqualified_tree="+tree+"\nqualified_cases=5\nqualified_digest="+digest+"\n");
}
try{
 if(process.argv.length===3&&process.argv[2]==="--worker")worker();
 else if(process.argv.length===2)await supervise();
 else throw new Error("unexpected preflight invocation");
}catch(err){
  const why=reason(err);
  // Never publish raw command output, paths, stack traces, or fixture content.
  if(process.argv.length===2&&fs.existsSync(pub)&&fs.realpathSync.native(pub)===pub){
    try{
      const r={scope:"source-only qualification",candidate:e.GITHUB_SHA,product:B,tree,qualified:false,reason:why,
        supervisorReceiptPresent:fs.existsSync(supervisor),workerReceiptPresent:fs.existsSync(path.join(own,"worker-receipt.json"))};
      if(fs.existsSync(supervisor)){const v=JSON.parse(fs.readFileSync(supervisor,"utf8"));
        if(v.protocol===1&&Number.isInteger(v.exitCode)&&typeof v.drained==="boolean")r.supervisor={exitCode:v.exitCode,rootExitCode:v.rootExitCode,drained:v.drained,outcome:v.outcome};}
      json(path.join(pub,"header-preflight-failure.json"),r);
    }catch{}
  }
  console.error(why);process.exitCode=1;
}
