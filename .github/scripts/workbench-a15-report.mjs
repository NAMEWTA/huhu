// Exact-source CI receipts. All app/browser output, traces, paths and test data remain private.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { stripVTControlCharacters } from "node:util";
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const cohorts = [
  { key:"theme", file:"packages/ui/test/theme.test.ts", count:71 },
  { key:"density", file:"packages/workbench/test/appearance-density.test.tsx", count:12 },
  { key:"terminal-font", file:"plugins/homecli/test/terminal-font.test.ts", count:1 },
];
export const witnesses = [
  { key:"mono-glyph", file:"workflows/a15-mono-glyphs.spec.ts", line:208, title:"A15 原始双宿字形：代码块、JSON/TXT、mono 列三字号及无代码登录页字体字节", host:"real desktop and Web" },
  { key:"mono-ssh", file:"workflows/a15-mono-glyphs.spec.ts", line:292, title:"A15 原始 SSH 终端回环输出在三档 UI 字号使用真实等宽字形", host:"real desktop and isolated loopback SSH" },
  { key:"controls", file:"workflows/a15-theme-controls.spec.ts", line:7, title:"A15 共享按钮、分类栏、目录分页的真实禁用样式与独立链接色", host:"shared component + headless Chromium" },
  { key:"host-layout", file:"workflows/t3-ui-02-appearance.spec.ts", line:153, title:"T3 四主题设置组 12px 与 32rem 断点", host:"real desktop and Web" },
  { key:"host-materials", file:"workflows/t3-ui-02-appearance.spec.ts", line:382, title:"A15 真实双宿主题材料：聚焦、失焦、强制色与透明底衬", host:"real desktop and Web" },
];
export default class UnhandledReceiptReporter {
  onInit(ctx) {
    if (this.ctx) throw new Error("duplicate A15 reporter initialization");
    this.ctx = ctx;
  }

  onFinished(files, errors) {
    if (this.finished || !Array.isArray(files) || !Array.isArray(errors))
      throw new Error("missing or duplicate A15 onFinished observations");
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
      throw new Error("missing or duplicate A15 onTestRunEnd observations");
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
      throw new Error("unverified A15 reporter version, scope or unhandled-error state");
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
  const complete=one && cases.length===c.count && new Set(cases.map(v=>v.id)).size===c.count && json.numTotalTests===c.count;
  const counts={total:cases.length,passed:cases.filter(v=>v.status==="passed").length,failed:cases.filter(v=>v.status==="failed").length,skippedOrOther:cases.filter(v=>!["passed","failed"].includes(v.status)).length};
  const pass=complete&&unhandled&&exit===0&&json.success===true&&counts.passed===c.count&&json.numPassedTests===c.count&&json.numFailedTests===0&&json.numPendingTests===0&&(json.numTodoTests??0)===0;
  return {verdict:pass?"passed":"incomplete",reason:pass?null:"original bound suite missing, not complete or not all passed",file:c.file,expectedCount:c.count,exactFile:one,zeroUnhandled:unhandled,counts,cases};
}
export function summarizeBrowser(stage,exit,product) {
  const w=stage.witness,raw=readPrivate(stage.privateReport), rows=[];
  function walk(group) {for(const s of group.specs??[])rows.push(s); for(const sub of group.suites??[])walk(sub);}
  for(const suite of raw.suites??[])walk(suite);
  const s=rows.length===1?rows[0]:null, expected = s?.file===w.file && s?.line===w.line && s?.title===w.title;
  const t=expected&&s.tests?.length===1?s.tests[0]:null, result=t?.results?.length===1?t.results[0]:null;
  const acceptable=expected&&t.expectedStatus==="passed"&&t.status==="expected"&&result?.status==="passed"&&result.retry===0&&
    !result.errors?.length && !(raw.errors??[]).length && raw.stats?.expected===1 && raw.stats.unexpected===0 && raw.stats.flaky===0 && raw.stats.skipped===0 && exit===0;
  const evidence={file:w.file,line:w.line,title:w.title,host:w.host,exactInventory:!!expected,tests:t?1:0,attempts:t?.results?.length??0,
    state:["passed","failed","timedOut","skipped","interrupted"].includes(result?.status)?result.status:null,
    ...(result?.errors?.length?{failure:failure(result.errors,w.file)}:{})};
  let complete=!!acceptable;
  if(w.key==="host-materials" && result) {
    // This exact product test attaches fixed computed-style fields in deterministic
    // desktop-then-Web order; certify coverage, including two native unfocused transitions.
    const as=(result.attachments??[]).filter(a=>a.name==="a15-computed-materials"&&a.contentType==="application/json");
    let rows=null;
    if(as.length===1){
      const a=as[0];
      if(typeof a.body==="string"&&a.body.length<131072&&/^[A-Za-z0-9+/]*={0,2}$/.test(a.body)) rows=JSON.parse(Buffer.from(a.body,"base64"));
      else if(typeof a.path==="string"){
        const p=path.resolve(product,a.path), base=fs.realpathSync.native(path.join(product,"test-results"));
        if(p.startsWith(base+path.sep)&&fs.realpathSync.native(p)===p&&fs.statSync(p).size<98304) rows=readPrivate(p);
      }
    }
    const expectedRows=[];
    for(const host of ["desktop","web"])for(const theme of ["claude","apple","notion","vercel"])for(const mode of ["light","dark"]){
      const add=(forced,focused)=>expectedRows.push({host,theme,mode,forced,focused});
      add(false,true);add(true,true);
      if(host==="desktop"&&theme==="apple"){add(false,false);add(true,false);add(false,true);}
    }
    const observed=Array.isArray(rows)?rows:[];
    const covered=observed.length===expectedRows.length&&expectedRows.every((x,i)=>{
      const row=observed[i];
      if(!row || row.theme!==x.theme||row.mode!==x.mode||row.forced!==x.forced||row.expectedForced!==x.forced||row.focused!==x.focused||
         typeof row.supportsBlur!=="boolean"||![row.backdrop,row.background,row.border,row.opaque,row.glass,row.canvas].every(v=>typeof v==="string"&&v.length<256))return false;
      return x.forced?(row.backdrop||"none")==="none"&&row.background===row.canvas&&row.border==="solid":
        x.theme==="apple"&&x.focused&&row.supportsBlur?row.backdrop.includes("blur(20px)")&&row.background===row.glass&&row.glass!==row.opaque:
        (row.backdrop||"none")==="none"&&row.background===row.opaque;
    });
    evidence.materials={count:observed.length,expected:expectedRows.length,complete:covered,possibleNativeBlurUnsupported:observed.some(x=>x.supportsBlur===false)};
    complete=complete&&covered;
  }
  if(w.key==="mono-glyph"||w.key==="mono-ssh"){
    const name=w.key==="mono-glyph"?"a15-mono-glyph-evidence":"a15-mono-ssh-evidence";
    const matches=(result?.attachments??[]).filter(a=>a.name===name&&a.contentType==="application/json");
    let report=null;if(matches.length===1){const a=matches[0];
      if(typeof a.body==="string"&&a.body.length<131072&&/^[A-Za-z0-9+/]*={0,2}$/.test(a.body))report=JSON.parse(Buffer.from(a.body,"base64"));
      else if(typeof a.path==="string"){const p=path.resolve(product,a.path),base=fs.realpathSync.native(path.join(product,"test-results"));if(p.startsWith(base+path.sep)&&fs.realpathSync.native(p)===p&&fs.statSync(p).size<98304)report=readPrivate(p);}
    }
    const xyz=w.key==="mono-glyph"?["web","desktop"].flatMap(host=>[12,14,18].flatMap(ui=>["vault-id","markdown-code","json","txt"].map(kind=>({host,ui,kind})))):[12,14,18].map(ui=>({host:"desktop",ui,kind:"ssh"}));
    const observed=Array.isArray(report?.rows)?report.rows:[];
    const binding=report?.schema===1&&observed.length<=xyz.length&&observed.every((r,i)=>{
      const e=xyz[i];return r.host===e.host&&r.ui===e.ui&&r.kind===e.kind&&["cssIsJetBrains","actualJetBrains","unclipped"].every(k=>typeof r[k]==="boolean")&&["fontPx","width","height","glyphs"].every(k=>Number.isFinite(r[k])&&r[k]>=0&&r[k]<20000)&&Number.isInteger(r.glyphs)&&
        (e.kind!=="ssh"||typeof r.serverReceived==="boolean");
    });
    const rows=binding?observed.map(r=>Object.fromEntries(["host","ui","kind","fontPx","width","height","glyphs","cssIsJetBrains","actualJetBrains","unclipped",...(r.kind==="ssh"?["serverReceived"]:[])].map(k=>[k,r[k]]))):[];
    let qualified=!!binding&&rows.length===xyz.length&&rows.every(r=>r.cssIsJetBrains&&r.actualJetBrains&&r.unclipped&&r.glyphs>0&&r.fontPx>0&&r.width>0&&r.height>0&&(r.kind!=="ssh"||r.serverReceived));
    const data={expected:xyz.length,received:rows.length,realCustomMonoRows:rows.filter(r=>r.actualJetBrains).length,rows};
    if(w.key==="mono-glyph"){
      const l=report?.login;const ints=l&&["observed","unknown","jetbrains"].every(k=>Number.isInteger(l[k])&&l[k]>=0&&l[k]<5000);
      const validBytes=Array.isArray(report?.fontBytes)&&report.fontBytes.length<100&&report.fontBytes.every(x=>Number.isSafeInteger(x.bytes)&&x.bytes>4&&x.bytes<5000000&&typeof x.sha256==="string"&&/^[0-9a-f]{64}$/.test(x.sha256));
      data.noCodeLogin=ints?{observed:l.observed,unknown:l.unknown,jetbrains:l.jetbrains}:null;
      data.ownedWoff2=validBytes?report.fontBytes.map(v=>({bytes:v.bytes,sha256:v.sha256})):[];
      data.fixtureUnchanged=report?.untouched===true;
      qualified=qualified&&ints&&l.observed>0&&l.unknown===0&&l.jetbrains===0&&validBytes&&data.ownedWoff2.length>0&&data.fixtureUnchanged;
      for(const host of ["desktop","web"])for(const kind of ["vault-id","markdown-code","json","txt"]){
        const sizes=rows.filter(r=>r.host===host&&r.kind===kind).map(r=>r.fontPx);qualified=qualified&&sizes.length===3&&sizes[0]<=sizes[1]&&sizes[1]<sizes[2];
      }
    }
    evidence.mono=data;complete=complete&&!!qualified;
  }
  return {...evidence,verdict:complete?"passed":"incomplete",reason:complete?null:"original browser selection, observation or outcome not verified"};
}
