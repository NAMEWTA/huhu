// Exact-source CI receipts. All app/browser output, traces, paths and test data remain private.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { stripVTControlCharacters } from "node:util";
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const cohorts = [
  {
    "key": "git-parent",
    "file": "packages/ui/test/commit-history-parent-comparison.test.ts",
    "hash": "5a92b82f400b73799b3831cafd5320e94bd6f60af1915b64cc10e91cbe1bc9f3",
    "titles": [
      "同一双父提交分别读取真实第一父和第二父的文件清单与正文，浏览不改变仓库"
    ],
    "count": 1
  },
  {
    "key": "graph-model",
    "file": "packages/ui/test/commit-graph.test.ts",
    "hash": "4b370c7f680ddfa70dee591ccf3acfcf2e86dcceda74c85c435954b6712177bf",
    "titles": [
      "空仓库的当前分支有名称而没有提交",
      "浅检出保留真实父 ID，并报告不可用的比较基线",
      "完整引用、父边、首父比较、改名、二进制和来源只读",
      "工作树补丁保留 Git 的增删行、不同 hunk 的原始行号和仅文件末尾换行的变化"
    ],
    "count": 4
  },
  {
    "key": "graph-selection",
    "file": "packages/ui/test/commit-graph-selection.test.tsx",
    "hash": "7eef02202ff0c7b9b80eb497e9e2f2f07581389ab5e0c79b5a2ae1b6225ff00f",
    "titles": [
      "首文件自动读取，改名切换使用比较记录的旧路径，迟到的成功结果不能覆盖当前文件",
      "切换双父提交的比较基线时使用同一父版本请求文件，迟到的第一父正文不覆盖第二父",
      "切换提交和同路径不同机器时取消旧读取，刷新不沿用上次结果",
      "删除前正文与二进制、截断、受保护和不可用提示互不混用",
      "选择默认预览的第二个文件后，刷新不能跟着新 HEAD 跳走",
      "跳到下一页父提交后返回图谱，焦点落在新加载的父节点",
      "重开图谱在异步载入后只滚动一次，焦点留在返回入口"
    ],
    "count": 7
  },
  {
    "key": "saved-timeline",
    "file": "plugins/notes/test/note-saved-timeline.test.tsx",
    "hash": "eab2c12b03b237b15514538a9267a1636764a40db87628e410e4dca6ef3fb085",
    "titles": [
      "Notes 只在当前文档历史分区打开时读取版本元数据，查看不提交编辑且显式转交选中版本",
      "切换当前文件、关闭详情或停放 Notes 后不保留其他文件的版本元数据",
      "无法读取与确实无保存版本不混同；读错显示重试而不是过期列表",
      "版本历史状态 版本历史插件已停用。 时不列出或读取保存版本",
      "版本历史状态 版本历史插件不可用。 时不列出或读取保存版本",
      "版本历史状态 正在读取版本历史状态… 时不列出或读取保存版本",
      "版本历史状态 无法确认版本历史是否可用。 时不列出或读取保存版本"
    ],
    "count": 7
  },
  {
    "key": "versioning-motion",
    "file": "plugins/versioning/test/workbench-motion.test.tsx",
    "hash": "528a47b5b52429d02f12a4e23c4b941c9f94446b060950dcaf621be93bbdf113",
    "titles": [
      "文件历史把含井号的确切路径交给 Notes 并在返回时保留所选修订",
      "从 Notes 导航到当前文件的确切保存版本，旧路径记录仍保留当前文件选择",
      "桌面取消恢复后把焦点还给所选历史修订",
      "从无历史保存命名版本，首版没有前版，比较保留代码区位置，确认不覆盖外部修改",
      "Git 提交列出筛选外的暂存文件，取消保留草稿，分支变化需重新核对",
      "Git 图谱切提交中止旧路径的请求，迟到的旧内容不能替换选中提交",
      "只读资料库仍能浏览 Git 和同步图谱，不开放快照、索引、同步或冲突写入",
      "Git 全部暂存作用于搜索前的工作区，取消暂存覆盖重命名两侧",
      "一次保存远端及认证，认证失败后只重试原远端的认证",
      "版本历史与 Git、同步切换即时落位，历史草稿和冲突手工编辑保持同一节点",
      "同步对比按方向显示领先数和待同步文件，为受保护文件展示状态",
      "远端离线且未配置认证时显示服务状态，打开设置不会启动同步",
      "未配置同步时聚焦设置入口，配置后只有当前操作显示加载",
      "离开版本管理后恢复同步子页、原预览与非首个文件，另一 Vault 不使用该预览",
      "重开仍在预览中的同步页时共用原请求，旧配置的响应无法替换新配置的预览",
      "冲突选择删除文件时应用前先确认，取消保留选择且不提交",
      "文件历史同一真实正文只计算一次排序行，忽略空白与头部计数共用，读取失败不恢复旧缓存",
      "超原有双版本字数门槛时不计算也不提供恢复批准，即使切忽略空白",
      "正文差异计算超出精确预算后，空白视图的成功不得授予恢复权限",
      "Git 清除认证因查询刷新失效，只有重新确认才可提交最新修订",
      "Git 清除认证因远端切换失效，只有重新确认才可提交最新修订",
      "Git 清除认证因写入冲突失效，只有重新确认才可提交最新修订",
      "会话 A 的晚到 VERSION_CONFLICT 不影响会话 B 的删除确认",
      "会话 A 的晚到 INTERNAL 不影响会话 B 的删除确认",
      "会话 A 的 resolve 写入成功后，迟到的刷新回执保留 B 的文件与决策",
      "会话 A 的 cancel 写入成功后，迟到的刷新回执保留 B 的文件与决策",
      "只读资料库 仍可阅读和忽略空白，但不会提供恢复审批入口",
      "未确认权限 仍可阅读和忽略空白，但不会提供恢复审批入口",
      "权限读取失败 仍可阅读和忽略空白，但不会提供恢复审批入口"
    ],
    "count": 29
  },
  {
    "key": "task-reminders",
    "file": "plugins/tasks/test/task-reminder-plans.test.tsx",
    "hash": "aab1c12991a59044b8d97fbaeb32f03a1ed5ff03c0d00492e1a8b24d1f0673a2",
    "titles": [
      "0 和 21 项提醒含暂停项，删除须确认，取消回到列表",
      "暂停和删除使用列表修订，删除最后一条后仍能添加",
      "每周提醒按资料库日期决定星期，每日不附带星期",
      "2099 年新建成功返回同一浮层，可再次添加",
      "创建时间按全局时区解释，响应丢失用原意图核对，多条提醒共享中心的 planId 与 revision",
      "自动化缺失时显示原因；读取现有计划可用但写入受限时仍提供中心入口",
      "详情在原请求尚未结算时重挂，结算前不能从待核对入口重复创建",
      "已过和恰好到达的绝对时间不可保存启用提醒",
      "未知提醒到时后按同一意图核对原计划",
      "引擎确认到期提醒未创建后退出核对，可重新填写有效时间",
      "自动化中心复用同一意图核对，明确以暂停状态创建",
      "跟进面板在只读时仅允许返回原计划，改期与取消使用打开时的原修订",
      "提醒真实浮层以同一正文区展示加载、失败重试和空态，保留外层头部",
      "提醒删除取消回原删除键、成功回相邻可用键，正文滚动保持而计划操作仅执行一次",
      "断续显示的已知长排期可查看完整文字，关闭提醒恢复原触发者",
      "未知提醒经 cancel 离场并重开，仍能核对原计划",
      "未知提醒经 escape 离场并重开，仍能核对原计划",
      "未知提醒经 close 离场并重开，仍能核对原计划",
      "详情 close 后重开，仍使用同一任务的未知提醒意图",
      "详情 switch 后重开，仍使用同一任务的未知提醒意图"
    ],
    "count": 20
  }
];
export const nodeCohort = {
  "key": "report-manifest",
  "file": "scripts/check-candidate-report.test.mjs",
  "hash": "1486b0c98006c41e88d602677dc92dadf94da9da68fa5d38c6a6275b7637fdb7",
  "titles": [
    "accepts the real seven declared case names independent of order",
    "credentials: requires its own original test, not any one passing test",
    "ssh: requires its own original test, not any one passing test",
    "rejects report stats claim seven but one original is absent",
    "rejects an extra case is present",
    "rejects duplicate replaces the missing case",
    "rejects unrelated passing title replaces the missing case",
    "rejects same basename from another directory",
    "rejects same relative filename with a different report root",
    "rejects different Playwright config selected",
    "rejects cases attributed to another project",
    "rejects a second project contributes results",
    "rejects report contains a duplicate Playwright case ID",
    "rejects two project results replace a single case",
    "rejects expected-to-fail is not a passing case",
    "rejects a skipped result hidden by summary",
    "rejects a missing result",
    "rejects retry index without an initial successful attempt",
    "rejects failed then passed cannot become a green case",
    "rejects a per-result error hidden by summary",
    "rejects a top-level reporter error",
    "rejects a flaky total",
    "rejects the historical six passed plus one skipped shape",
    "cannot accept an intentionally truncated six-case package selector",
    "retains count, skip, flaky, unexpected and top-level error checks for non-packaged modes",
    "actual command-line entry accepts only the exact package report and rejects misspelled modes"
  ],
  "count": 26
};
export const witnesses = [
  {
    "key": "versioning-desktop",
    "file": "workflows/versioning-ux11.spec.ts",
    "line": 34,
    "host": "real Electron native",
    "title": "桌面版本历史打开原名笔记，Git 全部暂存、取消与提交后换色保留选择",
    "titles": [
      "桌面版本历史打开原名笔记，Git 全部暂存、取消与提交后换色保留选择"
    ],
    "hash": "39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17"
  },
  {
    "key": "versioning-web",
    "file": "workflows/versioning-ux11.spec.ts",
    "line": 134,
    "host": "independent Chromium Web",
    "title": "独立手机 Web 全宽读提交差异，返回、浏览器后退和宽窄切换保留选择",
    "titles": [
      "独立手机 Web 全宽读提交差异，返回、浏览器后退和宽窄切换保留选择"
    ],
    "hash": "39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17"
  },
  {
    "key": "versioning-saved",
    "file": "workflows/versioning-ux11.spec.ts",
    "line": 204,
    "host": "real Electron ordinary saved versions",
    "title": "U14 无历史文件保存两版，切换比较、取消恢复后打开当前正文",
    "titles": [
      "U14 无历史文件保存两版，切换比较、取消恢复后打开当前正文"
    ],
    "hash": "39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17"
  },
  {
    "key": "versioning-graph",
    "file": "workflows/versioning-ux11.spec.ts",
    "line": 263,
    "host": "real Electron Git/Sync ordinary graph",
    "title": "U14 资料库 Git 与同步共用只读图谱，沿双父切文件和快速返回均不改引用、索引或工作树",
    "titles": [
      "U14 资料库 Git 与同步共用只读图谱，沿双父切文件和快速返回均不改引用、索引或工作树"
    ],
    "hash": "39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17"
  },
  {
    "key": "workbench-graph",
    "file": "agents/u01-commit-graph.spec.ts",
    "line": 54,
    "host": "real Electron two independent ordinary entry cases",
    "titles": [
      "U01 工作区提交图谱在 560px 分栏，窄栏按键返回同一节点",
      "U01 同步提交图谱在 560px 分栏，窄栏按键返回同一节点"
    ],
    "hash": "1a513e8f8d60a3daf9e03a84751ae2326f517ed70a3d5531d1bd5bf9d6c16dec"
  },
  {
    "key": "reminders-narrow",
    "file": "workflows/tasks-layout.spec.ts",
    "line": 1531,
    "host": "real Electron two widths 390 and 320; no Web assertion",
    "title": "B12 贴边提醒无横滚且可保存：原生窄屏空态、读盘失败、长列表、嵌套日期回焦",
    "titles": [
      "B12 贴边提醒无横滚且可保存：原生窄屏空态、读盘失败、长列表、嵌套日期回焦"
    ],
    "hash": "19729a1f9d619d523f8281158ecafb7b019e40944c1bac280786481494fe92f1"
  }
];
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
  const names=Array.isArray(results)?results.map(v=>v.title):[];
  const complete=one && exactInventory(names,c.titles) && cases.length===c.count && new Set(cases.map(v=>v.id)).size===c.count && json.numTotalTests===c.count;
  const counts={total:cases.length,passed:cases.filter(v=>v.status==="passed").length,failed:cases.filter(v=>v.status==="failed").length,skippedOrOther:cases.filter(v=>!["passed","failed"].includes(v.status)).length};
  const pass=complete&&unhandled&&exit===0&&json.success===true&&counts.passed===c.count&&json.numPassedTests===c.count&&json.numFailedTests===0&&json.numPendingTests===0&&(json.numTodoTests??0)===0;
  return {verdict:pass?"passed":"incomplete",reason:pass?null:"original bound suite missing, not complete or not all passed",file:c.file,expectedCount:c.count,exactFile:one,exactInventory:complete,zeroUnhandled:unhandled,counts,cases};
}

// File digests are separately checked on the detached product by the controller.
function exactInventory(actual,expected){
 return Array.isArray(actual)&&actual.length===expected.length&&new Set(actual).size===expected.length&&
   [...actual].sort().every((x,i)=>x===[...expected].sort()[i]);
}
export function summarizeNode(stage,exit,log){
 const c=nodeCohort;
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
