// Exact-source A12 watch correctness receipts; no log, stack, paths or fixture contents are published.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { stripVTControlCharacters } from "node:util";
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const cohorts = [
  {
    "key": "prepared-lane",
    "file": "packages/vault/test/watch-prepared-lane.test.ts",
    "count": 3,
    "titles": [
      "实际原生监听保留待处理批次顺序、后续文件和目录通知不得提前、close真实等待",
      "真实监听批次准备拒绝不会伪造文件通知或下一批确认，关闭回读原失败",
      "同一次真实原生待处理批次的并发关闭保留发布/退订双错，随后关闭不再次退订"
    ],
    "sha": "3d90c3a2037abb406a268bf504eeba836c8c779d8797523c72e0681c39482a1b"
  },
  {
    "key": "staged-creation",
    "file": "packages/vault/test/watch-staged-creation.test.ts",
    "count": 6,
    "titles": [
      "准备中的普通新文件没有半批树、笔记、持久索引或排名；一次确认后整批同代可见",
      "普通同名文件在准备读取后被新文件替换，即使监听尚未通知也不能提交旧正文",
      "下一批/自写/明确撤回使私有候选失效，原移除不被旧创建恢复",
      "真实FTS写入中途失败回滚磁盘词表、从不暴露半批树和反链、查询代次隔离",
      "已有千篇普通笔记的树和元数据私有复制先分片完成，最终文件确认不阻塞整库复制",
      "私有树复制途中真实普通自写使旧候选取消，既有新正文和完整新批均留在有效代次"
    ],
    "sha": "c5be5d6a2f2c5e4ddb71bcc053f6f037adfe9ecc20d804d956286c779fffa878"
  },
  {
    "key": "index-health",
    "file": "packages/kernel/test/index-health.test.ts",
    "count": 17,
    "titles": [
      "S8 取消候选后按在用语料的持久进度报告 refresh",
      "S8 取消候选后按在用语料的持久进度报告 watch",
      "S8 取消候选后按在用语料的持久进度报告 pair",
      "S8 取消候选后按在用语料的持久进度报告 idle",
      "S8 取消候选后按在用语料的持久进度报告 echo",
      "S8 取消候选后按在用语料的持久进度报告 commit",
      "S8 取消候选后按在用语料的持久进度报告 purge",
      "S8 取消候选后按在用语料的持久进度报告 withdraw",
      "S8 取消候选后按在用语料的持久进度报告 readonly",
      "S4 只读同名根的索引健康状态单列告警，原实例回归重建才恢复",
      "S4 首次恢复摘要缺项时索引健康保持告警 poll",
      "S4 首次恢复摘要缺项时索引健康保持告警 manual",
      "S4 恢复交接摘要缺项只告警监听，保留已完成首建 retry",
      "S4 恢复交接摘要缺项只告警监听，保留已完成首建 root-loss",
      "S4 正文缺项时索引健康保持告警 once",
      "S4 正文缺项时索引健康保持告警 persistent",
      "真实原生监听批次失败后健康入口报告未确认错误而不是原生或轮询正常"
    ],
    "sha": "be0994655fc7f60b3fb5c3de1de076be9a098269b8c38f01aa15e74b0bc984b4"
  },
  {
    "key": "creation-transaction",
    "file": "packages/vault/test/watcher-creation-transaction.test.ts",
    "count": 3,
    "titles": [
      "一组按原次序产生的普通新文件一次提交 FTS，重复通知不重复行或改变原有评分",
      "普通新文件批次无法确认内存提交 (before-commit)：不返回部分结果，完整重建后按原磁盘内容可查",
      "普通新文件批次无法确认内存提交 (after-commit)：不返回部分结果，完整重建后按原磁盘内容可查"
    ],
    "sha": "722f8d8986a481ad7937826cc602276b3831cadf01fd1df9b3f9c0a26cf14370"
  },
  {
    "key": "local-comparison",
    "file": "packages/vault/test/watcher-local-comparison.test.ts",
    "count": 1,
    "titles": [
      "普通新文件整批原子入索引时原物理目录及文件字节核验完全保留，等字符串不重复解析"
    ],
    "sha": "17016b67371f750e755a505b6d11ad3ae1ac37ea08798cb0d33d1d4725b82f14"
  },
  {
    "key": "watcher",
    "file": "packages/vault/test/watcher.test.ts",
    "count": 20,
    "titles": [
      "没有有效回执时不为判断回声读取大附件",
      "系统回收站立即还原同一文件会在 native 模式上报新建事件",
      "系统回收站立即还原同一文件会在 polling 模式上报新建事件",
      "目录删除事件补报该目录内仍在快照中的文件删除",
      "外部创建 / 删除空目录触发 onDirChanges，且不产生文件事件",
      "原生监听已被内核移除时仍能关闭，且重复关闭不会再次退订",
      "暂扣创建后轮询发现改名时，只用仍存在的新名配对删除记录",
      "补订阅期间新页消失后再次报告父目录",
      "移入完整目录后继续监听所有子目录里的文件",
      "外部创建/修改/删除在 1 秒内反映",
      "外部重命名按 inode 配对为 renamed",
      "自写不回声",
      "忽略 .huhu、.git 与 .DS_Store",
      "原生订阅先于单次枚举，首建中的同尺寸同时间写、删除和改名均补齐",
      "原生订阅失败后轮询检出恢复原时间的同尺寸改写",
      "无事件且所有修订字段不变时补扫可更新搜索正文，初始轮询 true",
      "无事件且所有修订字段不变时补扫可更新搜索正文，初始轮询 false",
      "只有路径修订被改动时必须拒绝与句柄不符的内容，恢复后一致才可索引",
      "首建和退订同时失败保留原始原因，关闭不二次退订",
      "强制轮询：通知 degraded，poll() 发现变化与重命名"
    ],
    "sha": "b46c2661603376c5c2f5a89a04406ac2161c8ea09b88fe92f04ab4a8b72a10ec"
  },
  {
    "key": "prepared-fanout",
    "file": "apps/engine/test/watch-prepared-fanout.test.ts",
    "count": 2,
    "titles": [
      "原生准备批次后通知真实让出事件循环，完整投影、WS风格水位接续与Notes同批折叠保持",
      "准备批次通知进行中真实关闭仍待本次已承诺的普通创建顺序排空"
    ],
    "sha": "4c6a956783cd135bc316b8c33ec7c31019cc96177553b9611a83373234686a0a"
  },
  {
    "key": "final-relative",
    "file": "packages/vault/test/watch-final-relative.test.ts",
    "count": 2,
    "titles": [
      "普通新建逐文件的最终真实路径读取保持两次，仅省去两端已经完全相同的相对路径格式化",
      "普通目录原始拼写与真实根不完全相同时保留最终实际相对路径运算"
    ],
    "sha": "a7321b913157772893cb3a6d8bffb4f54702e115cad25944d27cc3b7345d1301"
  },
  {
    "key": "engine-watch-index-health",
    "file": "apps/engine/test/watch-index-health.test.ts",
    "count": 1,
    "titles": [
      "真实 Engine 监听遇单文件读取失败时提示索引不完整，保留已知结果，重建后同源回读"
    ],
    "sha": "67d5d8beb9982f3a22844c3d193a2f1164f2974640550b21b68b2fd705a5e40e"
  },
  {
    "key": "native-fresh-snapshot",
    "file": "packages/vault/test/watch-native-fresh-snapshot.test.ts",
    "count": 3,
    "titles": [
      "真实原生普通新建批的首轮全字节观察每个有界片让出且仍按实际事件顺序恰一次发布",
      "首轮私有快照让出期间真实普通自写与取消回执令部分观察失效，原批不漏且自写不回声",
      "真实原生重复事件合流保留第一轮原同步顺序与实际最新字节"
    ],
    "sha": "efce0953c6e3439487035b9c5f9224c7ae5b65274c9a968710850f118b334ad1"
  },
  {
    "key": "fresh-byte-bound",
    "file": "packages/vault/test/watch-fresh-byte-bound.test.ts",
    "count": 2,
    "titles": [
      "正常65KiB文本超过私有单件预算，拒绝前无discarded hash，原整批同步回退仍完整",
      "正常257×64KiB新建超过私有总预算，最后一件同次lstat拒绝再走原完整回退"
    ],
    "sha": "ccd5a3e9b23901be5486177ef7cf2c0b36a00c0a541fa6fd240bf78abaaee14f"
  },
  {
    "key": "fresh-fts-multirow",
    "file": "packages/vault/test/watch-fresh-fts-multirow.test.ts",
    "count": 2,
    "titles": [
      "普通私有新建批原逐条回读与完整可见评分不变，SQLite实际按原rowid顺序有界合并插入",
      "第二段真实FTS插入失败时首段实际写入仍整体回滚，持久词表与旧代次安全隔离"
    ],
    "sha": "73e8d72943a388294d74ee2678f09a5846841ffd53badfb38eea19712866beff"
  },
  {
    "key": "fresh-search-syntax",
    "file": "packages/kernel/test/search-path-syntax-integration.test.ts",
    "count": 1,
    "titles": [
      "真实 Dispatcher 每个新检索只复用本次路径纯语法，不跨请求复用"
    ],
    "sha": "a9252e8fe2c9d5d0aa9ca1db5893e2a9396ccedda9418bc7048a40ac603dcfa2"
  }
];
export const redStages = [
  {
    "key": "staged-creation",
    "name": "red-private-projection",
    "expected": [
      {
        "title": "已有千篇普通笔记的树和元数据私有复制先分片完成，最终文件确认不阻塞整库复制",
        "classification": "direct-private-copy-in-final-window",
        "line": 310
      },
      {
        "title": "私有树复制途中真实普通自写使旧候选取消，既有新正文和完整新批均留在有效代次",
        "classification": "direct-private-copy-cannot-yield-to-current-write",
        "line": 351
      }
    ]
  },
  {
    "key": "final-relative",
    "name": "red-final-relative",
    "expected": [
      {
        "title": "普通新建逐文件的最终真实路径读取保持两次，仅省去两端已经完全相同的相对路径格式化",
        "classification": "direct-identical-native-path-reformats",
        "line": 59
      }
    ]
  }
];
export default class UnhandledReceiptReporter {
  onInit(ctx) {
    if (this.ctx) throw new Error("duplicate A12 reporter initialization");
    this.ctx = ctx;
  }

  onFinished(files, errors) {
    if (this.finished || !Array.isArray(files) || !Array.isArray(errors))
      throw new Error("missing or duplicate A12 onFinished observations");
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
      throw new Error("missing or duplicate A12 onTestRunEnd observations");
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
          ("unit-" + cohort.key === env.HUHU_QA_CASE_STAGE && env.HUHU_QA_CASE_SHA === "4d58ef1028f2256c278c7db68e734c1a56f8ae46" ||
            redStages.some(row=>row.key===cohort.key&&row.name===env.HUHU_QA_CASE_STAGE)&&env.HUHU_QA_CASE_SHA==="6da29d82ff9dd4402257a2eaa775e2484cdaaf93")) ||
        destination !== path.join(env.HUHU_QA_REPORT_DIR, env.HUHU_QA_CASE_STAGE + "-vitest-receipt.json"))
      throw new Error("unverified A12 reporter version, scope or unhandled-error state");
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
  const logText=stripVTControlCharacters(fs.readFileSync(log,"utf8"));
  const unhandled=receipt.protocol===1&&receipt.version==="3.2.7"&&receipt.stage===stage.name&&receipt.sha===sha&&
    receipt.file===c.file&&receipt.finished?.fileCount===1&&receipt.finished.fileVerified===true&&receipt.ended?.moduleCount===1&&
    receipt.ended.state===(exit===0?"passed":"failed")&&[receipt.finished.errors,receipt.ended.errors,receipt.stateErrors].every(v=>v===0)&&
    !/Unhandled Errors|Unhandled Rejection|Uncaught Exception|Unhandled Reporter Error|Vitest caught \d+ unhandled error/i.test(logText);
  const expectedTitles=new Set(c.titles), names=(Array.isArray(results)?results:[]).map(v=>v.title);
  const exactTitles=names.length===c.count && new Set(names).size===c.count && names.every(name=>expectedTitles.has(name));
  const complete=one && exactTitles && cases.length===c.count && new Set(cases.map(v=>v.id)).size===c.count && json.numTotalTests===c.count;
  const counts={total:cases.length,passed:cases.filter(v=>v.status==="passed").length,failed:cases.filter(v=>v.status==="failed").length,skippedOrOther:cases.filter(v=>!["passed","failed"].includes(v.status)).length};
  const pass=complete&&unhandled&&exit===0&&json.success===true&&counts.passed===c.count&&json.numPassedTests===c.count&&json.numFailedTests===0&&json.numPendingTests===0&&(json.numTodoTests??0)===0;
  const actualFailure=complete&&unhandled&&exit===1&&json.success===false&&counts.failed>0&&
    counts.skippedOrOther===0&&counts.passed+counts.failed===c.count&&json.numPassedTests===counts.passed&&json.numFailedTests===counts.failed&&json.numPendingTests===0&&(json.numTodoTests??0)===0;
  const expectedRed=redStages.find(row=>row.name===stage.name&&row.key===c.key);
  // Vitest 3.2.7 JSON stores the stack and assertion headline, but the
  // default reporter's exact-title section contains the actual/expected diff.
  // Both are required, as confirmed against the actual Dot Linux red reports.
  const logLines=logText.split(/\r?\n/u);
  const sectionFor=title=>{
    const starts=logLines.flatMap((line,i)=>/^\s*FAIL\s+/u.test(line)&&line.endsWith(" > "+title)?[i]:[]);
    if(starts.length!==1)return "";
    const start=starts[0],later=logLines.findIndex((line,i)=>i>start&&/^\s*FAIL\s+/u.test(line));
    return logLines.slice(start,later<0?undefined:later).join("\n");
  };
  const redProof=expectedRed?.expected.map(expected=>{
    const matched=results?.filter(row=>row.title===expected.title&&row.status==="failed")??[];
    const raw=stripVTControlCharacters(JSON.stringify(matched[0]?.failureMessages??[]));
    const line=failure(matched[0]?.failureMessages,c.file).sourceLine;
    const section=sectionFor(expected.title);
    const reasonVerified=matched.length===1&&line===expected.line&&!!section&&(
      expected.classification==="direct-private-copy-in-final-window"?
        raw.includes("AssertionError: expected +0 to be 1025")&&section.includes("AssertionError: expected +0 to be 1025")&&section.includes("expect(atApply).toBe(treeSize)"):
      expected.classification==="direct-private-copy-cannot-yield-to-current-write"?
        raw.includes("AssertionError: expected false to be true")&&section.includes("AssertionError: expected false to be true")&&section.includes("expect(changedDuringCopy).toBe(true)"):
      expected.classification==="direct-identical-native-path-reformats"?
        /AssertionError: expected .*to have a length of \+0 but got 64/.test(raw)&&section.includes("to have a length of +0 but got 64")&&section.includes("expect(pureCalls).toHaveLength("):false);
    return {caseId:hash(expected.title),classification:expected.classification,sourceLine:line,reasonVerified};
  });
  const redQualified=!!(expectedRed&&actualFailure&&counts.failed===expectedRed.expected.length&&
    counts.passed===c.count-expectedRed.expected.length&&redProof.every(row=>row.reasonVerified));
  const verdict=expectedRed?(redQualified?"expected-red":"incomplete"):pass?"passed":actualFailure?"failed":"incomplete";
  return {verdict,reason:redQualified?"exact known old failures reproduced; not product pass":expectedRed?
    "specific old failure, exact inventory, or failure category not established":pass?null:actualFailure?
    "exact original bound suite has real failed assertions":"original bound suite missing, not complete or not all passed",
    file:c.file,expectedCount:c.count,exactFile:one,exactTitles,zeroUnhandled:unhandled,counts,cases,...(redProof&&{redProof})};
}
