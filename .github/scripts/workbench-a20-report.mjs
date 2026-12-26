// Exact-source CI receipts. All app/browser output, traces, paths and test data remain private.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { stripVTControlCharacters } from "node:util";
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const cohorts = [
  {key:"window",file:"plugins/ssh/test/file-table-virtual.test.tsx",count:3,titles:[
    "5000项窗口只产生实际所需行，包括两端、不同密度与可见范围",
    "5000个合成文件实际FileTable只挂窗口、键盘到两端、保留跨窗口勾选和单一上下文菜单",
    "同一窗口重新布局不重建无变化的实际行，更新当前操作仍命中新所有者"
  ],sha:"0b8127816d374d4b6e91aa1f56e0546853f3ff9e220d89184499523d92f68350"},
  {key:"menu-handoff",file:"plugins/ssh/test/file-table-menu-handoff.test.tsx",count:2,titles:[
    "A20共享行菜单普通命令在原激活事件立即且仅执行一次，待交接命令不可跨同名目录",
    "A20新提交文件范围重新显示首屏，同范围重读不抹去末行滚动位置"
  ],sha:"33632c2b9351e15d8ff8daa6be9ec9b896f11498de33e64f0f38b9fd9f027a5a"},
  {key:"files-panel",file:"plugins/ssh/test/files-panel.test.tsx",count:5,titles:[
    "抽屉默认态：地址栏与单行操作栏之下就是文件列表，没有裸 details 和按钮墙",
    "更多菜单按三组排列，勾选项以 aria-checked 呈现状态；桌面端才有 ZIP 与文件后端",
    "勾选文件后在列表原位出现批量栏，清除后收起；属性、重命名、删除在行末菜单",
    "搜索在工具栏下方展开一行：递归关闭时即时筛选当前目录，取消后恢复列表",
    "终端与目录跟随：已连接抽屉传入活动 Shell 后可用，单向偏好显示混合态，点击一起打开、再点一起关闭"
  ],sha:"a84f75206f20f1d03b7c5d99f4e61b2ab8da9ed79d6fa75fa3bec5664aabb1ba"},
  {key:"terminal-view",file:"packages/ui/test/terminal-view.test.tsx",count:5,titles:[
    "'SSH' retains a hidden terminal without accepting input or reconnecting its socket",
    "'HomeCLI' retains a hidden terminal without accepting input or reconnecting its socket",
    "pausing keeps the renderer and its output, then resumes only through a fresh control frame",
    "changing the committed input receiver hands over a fresh handle without rebuilding the terminal or socket",
    "ordinary terminal key notifications require a committed receiver for the currently granted input"
  ],sha:"aa3ca12a21a10e941dd910a146c10b6842f3a185775c35d7d676b21a070748df"}
];
export const witnesses = [{
  key:"native-sftp",file:"ssh/sftp-virtual-table.spec.ts",line:7,
  title:"A20 5000项本机回环合成SFTP：首屏、真实键盘跨窗口、唯一菜单和原选区",
  host:"real Electron, actual 127.0.0.1 synthetic SFTP",
  sha:"cefc97a9a7d2c147111ef7f193b3031e0a96413ddf91b7157b353d5f9a360328"
}];
export default class UnhandledReceiptReporter {
  onInit(ctx) {
    if (this.ctx) throw new Error("duplicate A20 reporter initialization");
    this.ctx = ctx;
  }

  onFinished(files, errors) {
    if (this.finished || !Array.isArray(files) || !Array.isArray(errors))
      throw new Error("missing or duplicate A20 onFinished observations");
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
      throw new Error("missing or duplicate A20 onTestRunEnd observations");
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
        !cohorts.some((cohort) => cohort.file === env.HUHU_QA_CASE_FILE && "unit-" + cohort.key === env.HUHU_QA_CASE_STAGE) ||
        !/^unit-[a-z-]+$/.test(env.HUHU_QA_CASE_STAGE ?? "") ||
        env.HUHU_QA_CASE_SHA !== "e4af7be0585c9a089521b8027ed5dfe9d8b50fd1" ||
        destination !== path.join(env.HUHU_QA_REPORT_DIR, env.HUHU_QA_CASE_STAGE + "-vitest-receipt.json"))
      throw new Error("unverified A20 reporter version, scope or unhandled-error state");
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
  const expectedTitles=new Set(c.titles), names=(Array.isArray(results)?results:[]).map(v=>v.title);
  const exactTitles=names.length===c.count && new Set(names).size===c.count && names.every(name=>expectedTitles.has(name));
  const complete=one && exactTitles && cases.length===c.count && new Set(cases.map(v=>v.id)).size===c.count && json.numTotalTests===c.count;
  const counts={total:cases.length,passed:cases.filter(v=>v.status==="passed").length,failed:cases.filter(v=>v.status==="failed").length,skippedOrOther:cases.filter(v=>!["passed","failed"].includes(v.status)).length};
  const pass=complete&&unhandled&&exit===0&&json.success===true&&counts.passed===c.count&&json.numPassedTests===c.count&&json.numFailedTests===0&&json.numPendingTests===0&&(json.numTodoTests??0)===0;
  return {verdict:pass?"passed":"incomplete",reason:pass?null:"original bound suite missing, not complete or not all passed",file:c.file,expectedCount:c.count,exactFile:one,exactTitles,zeroUnhandled:unhandled,counts,cases};
}
// One original native journey plus its actual response-to-double-frame timing.
const ms = v => Number.isFinite(v) && v >= 0 && v <= 120000;
const int = (v,min,max) => Number.isSafeInteger(v) && v>=min && v<=max;
function decodeNativeTiming(attachments) {
  const rows=(attachments??[]).filter(a=>a.name==="a20-sftp-5000-first-visible-frame");
  if(rows.length!==1||rows[0].contentType!=="application/json"||typeof rows[0].body!=="string"||rows[0].body.length>4096||!/^[A-Za-z0-9+/]*={0,2}$/.test(rows[0].body))return null;
  try {
    const v=JSON.parse(Buffer.from(rows[0].body,"base64").toString("utf8"));
    if(!v||!["ssh.sftp.list","ssh.fileSessions.prepareDirectory"].includes(v.capability) ||
       !int(v.requestCount,0,100)||!int(v.decoded,0,5000)||!int(v.mounted,0,5000)||!int(v.visible,0,5000)||
       !int(v.firstIndex,0,4999)||!int(v.lastIndex,0,4999)||typeof v.geometryVerified!=="boolean"||
       ![v.commitMs,v.firstFrameMs,v.elapsedMs].every(ms))return null;
    return {capability:v.capability,requestCount:v.requestCount,decoded:v.decoded,commitMs:v.commitMs,firstFrameMs:v.firstFrameMs,
      elapsedMs:v.elapsedMs,mounted:v.mounted,visible:v.visible,firstIndex:v.firstIndex,lastIndex:v.lastIndex,geometryVerified:v.geometryVerified};
  }catch{return null;}
}
export function nativeTimingGate(t){
  return !!t&&t.requestCount===1&&t.decoded===5000&&t.geometryVerified&&t.firstIndex===0&&t.lastIndex===t.visible-1&&t.visible>1&&t.mounted>=t.visible&&t.mounted<80&&
    t.commitMs<=t.firstFrameMs&&t.firstFrameMs<=t.elapsedMs&&t.elapsedMs<=50;
}
function decodeNativeWheel(attachments) {
  const rows=(attachments??[]).filter(a=>a.name==="a20-sftp-trusted-wheel");
  if(rows.length!==1||rows[0].contentType!=="application/json"||typeof rows[0].body!=="string"||rows[0].body.length>2048||!/^[A-Za-z0-9+/]*={0,2}$/.test(rows[0].body))return null;
  try {
    const v=JSON.parse(Buffer.from(rows[0].body,"base64").toString("utf8"));
    if(!v||![v.before,v.after].every(n=>Number.isFinite(n)&&n>=0&&n<=1000000)||
       ![v.trusted,v.targetInOwner,v.targetInInner,v.innerCanScrollY].every(n=>typeof n==="boolean")||
       ![v.innerOverscrollY,v.outerOverscrollY].every(n=>["auto","contain","none"].includes(n)))return null;
    return {before:v.before,after:v.after,trusted:v.trusted,targetInOwner:v.targetInOwner,targetInInner:v.targetInInner,
      innerCanScrollY:v.innerCanScrollY,innerOverscrollY:v.innerOverscrollY,outerOverscrollY:v.outerOverscrollY};
  } catch { return null; }
}
export function nativeWheelGate(v){
  return !!v&&v.before>0&&v.after===0&&v.trusted&&v.targetInOwner&&v.targetInInner&&v.innerOverscrollY==="auto"&&v.outerOverscrollY==="contain";
}
export function summarizeBrowser(stage,exit,product) {
  const w=stage.witness,raw=readPrivate(stage.privateReport),rows=[];
  function walk(group){for(const s of group.specs??[])rows.push(s);for(const sub of group.suites??[])walk(sub);}
  for(const suite of raw.suites??[])walk(suite);
  const s=rows.length===1?rows[0]:null,expected=s?.file===w.file&&s?.line===w.line&&s?.title===w.title;
  const t=expected&&s.tests?.length===1?s.tests[0]:null,result=t?.results?.length===1?t.results[0]:null;
  const acceptable=expected&&t.expectedStatus==="passed"&&t.status==="expected"&&result?.status==="passed"&&result.retry===0&&
    !result.errors?.length&&!(raw.errors??[]).length&&raw.stats?.expected===1&&raw.stats.unexpected===0&&raw.stats.flaky===0&&raw.stats.skipped===0&&exit===0;
  const timing=result&&decodeNativeTiming(result.attachments);
  const wheel=result&&decodeNativeWheel(result.attachments);
  const verified=!!acceptable&&nativeTimingGate(timing)&&nativeWheelGate(wheel);
  return {file:w.file,line:w.line,title:w.title,host:w.host,exactInventory:!!expected,tests:t?1:0,attempts:result?1:0,
    state:["passed","failed","timedOut","skipped","interrupted"].includes(result?.status)?result.status:null,
    ...(result?.errors?.length?{failure:failure(result.errors,w.file)}:{}),timing,wheel,
    verdict:verified?"passed":"incomplete",reason:verified?null:"original native journey or actual timing hard gate not verified"};
}
// Original A01 E2 driver is unchanged except the exact approved menu prop,
// size and production-font readiness adapter. The fixture runs all 5 original first-screen
// cases and all 5000 files, not just the first mounted slice.
const planned = {"sftp.prepareBundle":1,"sftp.context":5,"sftp.firstScreen":5};
const canonicalKeys=(a,b)=>a&&JSON.stringify(Object.keys(a).sort())===JSON.stringify(Object.keys(b).sort())&&
  Object.entries(b).every(([k,v])=>a[k]===v);
const safeHash=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const boundedRange=r=>r&&r.visible===true&&int(r.mounted,1,79)&&int(r.firstIndex,0,4999)&&int(r.lastIndex,r.firstIndex,4999)&&
  int(r.visibleRows,2,79)&&r.visibleRows===r.lastIndex-r.firstIndex+1&&r.visibleRows<=r.mounted&&
  r.height===600&&Number.isFinite(r.scrollTop)&&r.scrollTop>=0&&Number.isFinite(r.scrollHeight)&&r.scrollHeight>r.height;
function rangeProof(ranges){
  if(!Array.isArray(ranges)||ranges.length<4||ranges.length>1504||!ranges.every(boundedRange))return null;
  const first=ranges[0],last=ranges.at(-2),back=ranges.at(-1);
  let covered=0,middle=false;
  for(const range of ranges.slice(0,-1)){
    if(range.firstIndex>covered)return null;
    covered=Math.max(covered,range.lastIndex+1);
    middle ||= range.firstIndex<=2500&&range.lastIndex>=2500;
  }
  if(first.firstIndex!==0||last.lastIndex!==4999||back.firstIndex!==0||covered!==5000||!middle)return null;
  return {coverage:covered,first:true,middle,last:true,back:true,ranges:ranges.length,
    maxMounted:Math.max(...ranges.map(r=>r.mounted)),minVisible:Math.min(...ranges.map(r=>r.visibleRows)),height:600};
}
const budget={kind:"explicit-per-run",ramStartGiB:10,ramStopGiB:3,diskStartGiB:40,diskStopGiB:10,diskUsedMax:0.85,inodeUsedMax:0.9};
const GiB=1024**3;
export function assessE2(report,exit,productSha,driverHashes,lockfile){
  const stages=report?.stages;
  const stage=Array.isArray(stages)&&stages.length===1&&stages[0].name==="sftp"?stages[0]:null;
  const counts={ok:0,failed:0,timeout:0,skipped:0,other:0};
  const samples=Array.isArray(stage?.samples)?stage.samples:[];
  for(const s of samples)counts[Object.hasOwn(counts,s.status)?s.status:"other"]++;
  const start=stage?.start, end=stage?.end;
  const rootOk=exit===0&&report.schema===2&&report.experiment==="A01-E2-calibrated"&&report.sha===productSha&&
    report.endSha===productSha&&report.productClean===true&&report.driverUnchanged===true&&report.state==="complete"&&
    report.baseline==="f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5"&&safeHash(report.lockfile)&&report.lockfile===lockfile&&
    JSON.stringify(report.phases)===JSON.stringify(["sftp"])&&canonicalKeys(report.driver,driverHashes)&&canonicalKeys(report.resourceBudget,budget)&&
    report.host?.platform==="linux"&&report.host.arch==="x64"&&report.host.idleReported==="shared"&&report.host.powerReported==="unknown"&&
    stage?.done===true&&stage.exit?.code===0&&!stage.exit.signal&&!stage.abort&&canonicalKeys(stage.planned,planned)&&
    samples.length===11&&counts.ok===11&&Object.values(planned).reduce((a,b)=>a+b,0)===11&&
    Object.entries(planned).every(([k,v])=>samples.filter(s=>s.name===k).length===v)&&
    typeof stage.minAvailable==="number"&&stage.minAvailable>=3*GiB&&typeof stage.minVolumeFree==="number"&&stage.minVolumeFree>=10*GiB&&
    start?.available>=10*GiB&&Array.isArray(start.volumes)&&start.volumes.length>0&&start.volumes.every(v=>v.free>=40*GiB)&&
    typeof end?.available==="number";
  const bundle=samples.find(s=>s.name==="sftp.prepareBundle");
  const bundleOk=bundle?.status==="ok"&&safeHash(bundle.evidence?.entrySha256)&&int(bundle.evidence.assets,1,100000)&&Number.isFinite(bundle.ms)&&bundle.ms>=0&&bundle.ms<=300000;
  const details=Array.isArray(stage?.details)?stage.details:[];
  const browser=details.filter(row=>row.name==="browser");
  const browserOk=browser.length===1&&browser[0].data?.customBinary===false&&
    JSON.stringify(browser[0].data.viewport)===JSON.stringify([1280,800])&&browser[0].data.deviceScaleFactor===1&&
    typeof browser[0].data.version==="string"&&/^\d+(?:\.\d+){3}$/.test(browser[0].data.version);
  const cases=[];
  for(let i=0;i<5;i++){
    const context=samples.filter(s=>s.name==="sftp.context"&&s.meta?.i===i);
    const frames=samples.filter(s=>s.name==="sftp.firstScreen"&&s.meta?.i===i);
    const ds=details.filter(v=>v.name==="sftp.ranges"&&v.data?.i===i);
    const fs=details.filter(v=>v.name==="sftp.frame"&&v.data?.i===i);
    const sample=frames.length===1?frames[0]:null, frame=fs.length===1?fs[0].data:null, data=sample?.evidence, range=ds.length===1?rangeProof(ds[0].data?.ranges):null;
    const shape=sample?.status==="ok"&&sample.meta.entries===5000&&sample.meta.columns===6&&sample.meta.fixture==="remote-standard"&&
      !!data&&data.count===5000&&data.zone==="UTC"&&data.visible===true&&data.firstIndex===0&&data.lastIndex===data.visibleRows-1&&
      data.height===600&&int(data.rows,1,79)&&int(data.mounted,1,79)&&data.rows===data.mounted&&int(data.visibleRows,2,79)&&data.visibleRows<=data.rows&&
      data.fullMount===false&&data.coverage===5000&&data.ordered===true&&data.firstVerified===true&&data.middleVerified===true&&data.lastVerified===true&&data.backVerified===true&&
      data.external===0&&data.errors===0&&ms(data.commitMs)&&ms(data.frameMs)&&data.frameMs>=data.commitMs&&data.frameMs===sample.ms&&
      !!frame&&frame.commitMs===data.commitMs&&frame.frameMs===data.frameMs&&frame.mounted===data.mounted&&frame.rows===data.rows&&
      !!range&&ds[0].data.coverage===5000&&ds[0].data.ordered===true&&ds[0].data.fullMount===false;
    const contextOk=context.length===1&&context[0].status==="ok"&&context[0].evidence?.external===0&&context[0].evidence?.errors===0;
    cases.push({i,status:sample?.status??"unseen",valid:!!shape&&!!contextOk,met50ms:!!shape&&data.frameMs<=50,
      ...(ms(data?.frameMs)?{frameMs:data.frameMs}:{}),...(ms(data?.commitMs)?{commitMs:data.commitMs}:{}),
      ...(range?{range}:{}),...(int(data?.mounted,1,5000)?{mounted:data.mounted}:{}),...(int(data?.visibleRows,2,5000)?{visibleRows:data.visibleRows}:{})});
  }
  const qualified=!!rootOk&&!!bundleOk&&!!browserOk&&cases.every(c=>c.valid);
  const raw=cases.every(c=>c.valid)?cases.map(c=>c.frameMs):[];
  const distribution=raw.length===5?{n:5,min:Math.min(...raw),p50:[...raw].sort((a,b)=>a-b)[2],p95:Math.max(...raw),max:Math.max(...raw)}:null;
  const pass=qualified&&cases.every(c=>c.met50ms);
  const firstFailure=samples.find(v=>["failed","timeout"].includes(v.status));
  const reasons=new Set(["PLUGIN_ERROR","UNRESOLVED_IMPORT","ERR_MODULE_NOT_FOUND","MODULE_NOT_FOUND","unexpected-error","fixture-bundle","sftp-setup","first-frame","first-screen-invalid","directory-verification","directory-incomplete","page-error-or-blocked-egress","operation-over-budget","timeout","invalid-timing"]);
  const firstFailedStage=firstFailure?{
    name:Object.hasOwn(planned,firstFailure.name)?firstFailure.name:"other",
    step:["operation","verification","cleanup"].includes(firstFailure.step)?firstFailure.step:"other",
    reason:reasons.has(firstFailure.reason)?firstFailure.reason:"other",
    status:firstFailure.status,
    ...(int(firstFailure.meta?.i,0,4)?{i:firstFailure.meta.i}:{}),
  }:null;
  return {verdict:pass?"passed":"incomplete",reason:pass?null:qualified?"original 5-sample frame threshold exceeded":"original 5-sample sequence/receipt incomplete",
    driverScope:"original frozen 11-file A01 E2 browser driver, only SFTP menu/600px/production-font adapter",productSha,counts,firstFailedStage,qualified,cases,distribution,browser:browserOk?{version:browser[0].data.version,viewport:[1280,800],deviceScaleFactor:1}:null,
    resource:{startAvailableGiB:Number.isFinite(start?.available)?start.available/GiB:null,minimumAvailableGiB:Number.isFinite(stage?.minAvailable)?stage.minAvailable/GiB:null,
      minimumVolumeGiB:Number.isFinite(stage?.minVolumeFree)?stage.minVolumeFree/GiB:null}};
}
export function summarizeE2(driver,exit,productSha,driverHashes,lockfile){
  const names=fs.readdirSync(driver).filter(n=>/^a20sftp-[0-9TZ]+-[a-f0-9]{8}$/.test(n));
  if(names.length!==1)throw Error("exact E2 owned run missing");
  const run=path.join(driver,names[0]);
  if(!fs.lstatSync(run).isDirectory()||fs.realpathSync.native(run)!==run)throw Error("noncanonical E2 output");
  return assessE2(readPrivate(path.join(run,"report.json")),exit,productSha,driverHashes,lockfile);
}
