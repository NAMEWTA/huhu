// Exact-source CI receipts. All app/browser output, traces, paths and test data remain private.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { stripVTControlCharacters } from "node:util";
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const a20Source = {
  "product": "595944e228a0abdfc7c0055566fc874cc748d103",
  "tree": "bc43546a927ab5a4bd2f5a5cd14a48588467da33",
  "version": "0.0.23",
  "supportInputs": [
    {
      "file": "apps/desktop/electron.vite.config.ts",
      "hash": "bbd1fc9947ee89a45edd6c4cc1dbc65035ce1412347edd68ecfef0ad6eafb6ba"
    },
    {
      "file": "scripts/check-asar-contents.mjs",
      "hash": "1a520c38f9af46aeed08ce5fb31441f791006182b0cd6b800d102a95bddb42dd"
    },
    {
      "file": "scripts/write-build-info.mjs",
      "hash": "a3eeecd3fef17c5bb2b0b1424c11b9c1bc5ee43ca67a43c4522b988e60fa3b39"
    },
    {
      "file": "tests/e2e/helpers/launch.ts",
      "hash": "2110efd8b1af988e38ff2f9728cdd59baa084de76462ba0c23d41f4a7aaacde4"
    },
    {
      "file": "tests/e2e/helpers/owned-desktop-close.ts",
      "hash": "3fb3cdde4fa861c7a63b83c7857ee07e15e0da5b450f9e3705391cae7aba08fe"
    },
    {
      "file": "tests/e2e/helpers/core-cleanup.ts",
      "hash": "e721bf963bcc6f9a57eb6b13b4264c597a582fe458585359fddf162984ba8a60"
    },
    {
      "file": "scripts/renderer-graph-plugin.ts",
      "hash": "aec7bb4359270d84a4482e42d4662c50171a22f8f9bc6f8122eb8f8a33cd28df"
    },
    {
      "file": "scripts/renderer-projection.mjs",
      "hash": "f056633dc5d355683d5b0b6e9a98f6e6a2702ac651c0f1c000b86dca6958984f"
    },
    {
      "file": "packages/contracts/src/renderer-assets.ts",
      "hash": "8b80d3aeaf3773ce8c894d9c059499a5a86eb22c72113ae0e11344d4d6d5d8dd"
    },
    {
      "file": "apps/desktop/src/main/index.ts",
      "hash": "dc062995a52223fe5244131f160f7bb802fc3a1cd3702490d8e161ecde1a31c4"
    },
    {
      "file": "apps/desktop/src/main/renderer-assets.ts",
      "hash": "07816a2e3a8fd96bd1dae81f9a725dca761e9c4dabac7c0666cd04e97e41f548"
    },
    {
      "file": "tests/e2e/ssh/workbench.ts",
      "hash": "d565238e6da72141fb731bef997e25a9d3ec515b7195122415c5336b9293ff9e"
    },
    {
      "file": "plugins/ssh/test/fake-server.ts",
      "hash": "6dbde238adbf09c4a3450510280c182945d3d9842de837a4a72ee8eba43aa8ce"
    },
    {
      "file": "playwright.config.ts",
      "hash": "ea646f6451889c82e2f3719d723d652191c0768e1e1a7b4cda158da77012ec62"
    },
    {
      "file": "plugins/ssh/src/ui/FileTable.tsx",
      "hash": "d55cb3a76c76ef0212cae6d48f5a6c2659ae66dbe7c8bbf841e0d20aedeb5ca8"
    },
    {
      "file": "plugins/ssh/src/ui/FileTableDataRow.tsx",
      "hash": "6b3a6a2f7ade816791fe5db0dd555ebd49927503deba7cfd7d17fdf3c13d4a53"
    },
    {
      "file": "plugins/ssh/src/ui/file-table-window.ts",
      "hash": "bfbb42f39b53f91a94f9628953d088749953365fbc26f5abe6673542ee6953be"
    },
    {
      "file": "plugins/ssh/src/ui/FilesPanel.tsx",
      "hash": "b6cb6e2ec04dd577b8a5e9e6e16469e778c801d3174916e3047d54ba234a07b0"
    },
    {
      "file": "plugins/ssh/src/ui/FileWorkspace.tsx",
      "hash": "147c2cf06f431e57623af9fd9d0a4d3aa6c4b06102e5e91ffe025b015fc0c182"
    },
    {
      "file": "plugins/ssh/src/ui/files.css",
      "hash": "04b06b343ed69fec4122129777f3ace4ac901751b36a2b0fc42b2f0f680e6142"
    },
    {
      "file": "plugins/ssh/src/ui/ssh.css",
      "hash": "1ea5f515d19aac32f1de796fcc7c9314d7bc2d7938c3db990c9d1965b80a847d"
    },
    {
      "file": "plugins/ssh/src/ui/workbench.css",
      "hash": "2c7a80fff60b48ce81662b6b9ef13fd0851e2659f733e0317904d08cfe0bbb94"
    },
    {
      "file": "plugins/ssh/src/shared/files.ts",
      "hash": "9ef5132cae6454337098849204c0ffa8dd2e678850027dab1372f138c441f9a3"
    },
    {
      "file": "packages/ui/src/fonts/workbench-fonts.ts",
      "hash": "0a1f15615d625018a4ac4cf297b591df9c0374cac05151484b6e26129a78567c"
    },
    {
      "file": "packages/ui/src/styles/index.css",
      "hash": "452a2e252842df1a3b44d362f076d67a5653ae68530152ae99c407c9d2bf042c"
    },
    {
      "file": "packages/ui/package.json",
      "hash": "04d979b899aad49a74db05f447871d2d7a94cae2e045926b77067e9926d23770"
    },
    {
      "file": "packages/workbench/src/shell/shell.css",
      "hash": "f59ff133fb4b2d2543f435b400b9aa9f0fc00bdd53965ef53d59149d8c9382c0"
    },
    {
      "file": "packages/workbench/package.json",
      "hash": "a815b081b97b11e09195d8ce3efc78b27f3492579f7991a55e4f83dd08ad56ad"
    },
    {
      "file": "pnpm-lock.yaml",
      "hash": "3fbd204f915191cbdf2ed06b8d973df70b3e3316ff6c241021f1c75264a6553c"
    },
    {
      "file": "packages/ui/src/components/ActionMenu.tsx",
      "hash": "930ce3b0081337f9e19a8201937d95583e8ceb27710551d79d28b98e912209b9"
    },
    {
      "file": "packages/ui/src/components/ContextMenu.tsx",
      "hash": "0df9b296f5face6121892b6be62db5cbd38ad4c8b79d098621636563987f3088"
    },
    {
      "file": "packages/ui/src/components/AnchoredPopover.tsx",
      "hash": "6a57a64ec08fd5a45f46dbca4a483e54435a031fc2290ff60ff5ad8e11125b08"
    },
    {
      "file": "packages/ui/src/components/host-ui.ts",
      "hash": "009f25d1dd69d5baafca08aa64a848b355da8a46047e9bec44d6b79e5919bd2e"
    }
  ],
  "oldR3": "611b32c5b0bef5431f46ec51aad2f62181526eb4",
  "historicalQa": "967b7d0f4378d9b907628af5525509a1b79964c1",
  "strictFixture": "openOwnedApp as openApp",
  "merge": "e383f07d9b390ead31b0a02f1c0a610bbe792ab5",
  "mergeParents": [
    "b43971ab4027ac455bc4074db0eef9a8a7a71f57",
    "60fe5305b408dc7ed85effd7a0e1fdee19281e38"
  ],
  "testsFirst": "535dcacae40dcea8f6a9bf25275e1f9ab12aafee",
  "testsParent": "534f15bd679a79d8c48915a1e65406e2a4286516",
  "productChange": "60fe5305b408dc7ed85effd7a0e1fdee19281e38",
  "historicalReceipt": {
    "commit": "396970cde18e7e6692a5e57e50da546809bae5c9",
    "receiptSha256": "2d84da6495212d34377adc9678b36818f7569006fc2d0dea6e22847468631991",
    "originalZipSha256": "435ff114ab7048e4ff49d45270d701470340ec74be01a2fea69db0a6a04ecb04",
    "originalRun": 51735361889,
    "scope": "historical only; four unit report groups incomplete; original native and frame observations not current"
  },
  "strictR4Source": "559dc7028f9fbd05fc045c7388ca51c2c7289417",
  "strictR4Tree": "a70c5de58f48714b056e6bd73871471ad7bf875d",
  "integration": "4cf46349553351d630df3f3aed0234b4c6b15ac7",
  "integrationTree": "aaad2cb857fa1bc0b4ccabfb5e9dc4b23f786730",
  "integrationParents": [
    "377dc72fc0404a553b208631b106f3d8853c4a50",
    "4d58ef1028f2256c278c7db68e734c1a56f8ae46"
  ],
  "windowOwnerTests": "8c9580e88176f7b9e31f578f2aed00e77b7b1ea3",
  "windowOwnerProduct": "dfb20e2daebadabe0df26011e07da2b1de31744d",
  "historical522": {
    "source": "559dc7028f9fbd05fc045c7388ca51c2c7289417",
    "qa": "7143cd01ca811f9038b4d1474c4990d606bfad67",
    "run": 51759489945,
    "zipSha256": "87ee4d43039ac0d2d937359bd8899e3f6e945d40244769feaf649f6c60903adf",
    "scope": "historical only: original 11 acceptance observations complete but frame threshold exceeded; separate five diagnostic samples and single native ordinary witness passed. Not evidence for R5."
  },
  "firstRowTests": "d3396c9af1399420f623b0ce20e4b79663489fae",
  "firstRowProduct": "595944e228a0abdfc7c0055566fc874cc748d103",
  "historical530": {
    "source": "dfb20e2daebadabe0df26011e07da2b1de31744d",
    "qa": "7414e893514b2f429b74f55100cfb31445e18844",
    "run": 51765888784,
    "zipSha256": "701b49f277ab33af49f329405ba66f7475305b17abefacf968358fd466b35d98",
    "scope": "historical 23/23; original 11 observations and 5 complete frames p95=115 ms failed; native root exit=0, outer live-descendant exit=124, never accepted; segments not run"
  }
};
export const cohorts = [
  {
    "key": "window",
    "file": "plugins/ssh/test/file-table-virtual.test.tsx",
    "count": 6,
    "titles": [
      "5000项窗口只产生实际所需行，包括两端、不同密度与可见范围",
      "5000个合成文件实际FileTable只挂窗口、键盘到两端、保留跨窗口勾选和单一上下文菜单",
      "同一窗口重新布局不重建无变化的实际行，更新当前操作仍命中新所有者",
      "A20 首次已提交窗口只读取一次真实表头和行尺寸，目录换代仍从第一行装配",
      "A20 同次可见文件行复用库区参考年，跨年重绘仍更新真实时间文案",
      "A20 数值排序的首个窗口不预读非可见文件名，全选保持输入顺序且排除链接和特殊项"
    ],
    "sha": "994a66455649d6ef2b47160d89c84248dc3af4740e9289ee49aeacd194e60f7a"
  },
  {
    "key": "window-lifecycle",
    "file": "plugins/ssh/test/file-table-window-lifecycle.test.tsx",
    "count": 10,
    "titles": [
      "A20 嵌套实际滚动宿主首次只读取一次完整几何，显式宽窄resize重新读取表头和当前首行",
      "A20 同范围同起点重新读取并换首行名称，旧实际行解绑且观察新真实行",
      "A20 同一真实滚动宿主跨多个窗口和两端保持唯一观察器及scroll绑定，卸载真实清理",
      "A20 没有ResizeObserver时同起点首行物理变化仍同步读取真实新行尺寸",
      "A20 未打开行菜单不执行实际浮层feature探测，键盘打开与原退场命令仍完整",
      "A20 首次真实几何只在一条真文件行上读，首次DOM通知已完整可用 (true/false)",
      "A20 首次真实几何只在一条真文件行上读，首次DOM通知已完整可用 (true/true)",
      "A20 首次真实几何只在一条真文件行上读，首次DOM通知已完整可用 (false/false)",
      "A20 首次真实几何只在一条真文件行上读，首次DOM通知已完整可用 (false/true)",
      "A20 SSR保留原估算可见窗口，实际hydration一致且在首次布局提交真实完整行"
    ],
    "sha": "0f9d0dfc624cde781d0534a176c00369e6d254eb3b1ac2d8e1c41c45ddf8396c"
  },
  {
    "key": "menu-handoff",
    "file": "plugins/ssh/test/file-table-menu-handoff.test.tsx",
    "count": 2,
    "titles": [
      "A20共享行菜单普通命令在原激活事件立即且仅执行一次，待交接命令不可跨同名目录",
      "A20新提交文件范围重新显示首屏，同范围重读不抹去末行滚动位置"
    ],
    "sha": "33632c2b9351e15d8ff8daa6be9ec9b896f11498de33e64f0f38b9fd9f027a5a"
  },
  {
    "key": "files-panel",
    "file": "plugins/ssh/test/files-panel.test.tsx",
    "count": 5,
    "titles": [
      "抽屉默认态：地址栏与单行操作栏之下就是文件列表，没有裸 details 和按钮墙",
      "更多菜单按三组排列，勾选项以 aria-checked 呈现状态；桌面端才有 ZIP 与文件后端",
      "勾选文件后在列表原位出现批量栏，清除后收起；属性、重命名、删除在行末菜单",
      "搜索在工具栏下方展开一行：递归关闭时即时筛选当前目录，取消后恢复列表",
      "终端与目录跟随：已连接抽屉传入活动 Shell 后可用，单向偏好显示混合态，点击一起打开、再点一起关闭"
    ],
    "sha": "650d029f7cc15c3ed324918b390390e1ffac7eca73b88be20944505be3c22ad1"
  },
  {
    "key": "terminal-view",
    "file": "packages/ui/test/terminal-view.test.tsx",
    "count": 5,
    "titles": [
      "'SSH' retains a hidden terminal without accepting input or reconnecting its socket",
      "'HomeCLI' retains a hidden terminal without accepting input or reconnecting its socket",
      "pausing keeps the renderer and its output, then resumes only through a fresh control frame",
      "changing the committed input receiver hands over a fresh handle without rebuilding the terminal or socket",
      "ordinary terminal key notifications require a committed receiver for the currently granted input"
    ],
    "sha": "aa3ca12a21a10e941dd910a146c10b6842f3a185775c35d7d676b21a070748df"
  }
];
export const witnesses = [
  {
    "key": "native-sftp",
    "file": "ssh/sftp-virtual-table.spec.ts",
    "line": 7,
    "title": "A20 5000项本机回环合成SFTP：首屏、真实键盘跨窗口、唯一菜单和原选区",
    "host": "real Electron, own launched process tree and actual 127.0.0.1 synthetic SFTP",
    "sha": "72bdd90d4e53949d8c6952a586338af0bacd563c42af780f9e5eac0925a9ba12"
  }
];
export function verifyA20ReporterIdentity(env=process.env,cwd=process.cwd(),
    readHead=where=>execFileSync("git",["rev-parse","HEAD"],{cwd:where,encoding:"utf8",timeout:15000,stdio:["ignore","pipe","pipe"]}).trim()) {
  const c=cohorts.find(cohort=>cohort.file===env.HUHU_QA_CASE_FILE && "unit-"+cohort.key===env.HUHU_QA_CASE_STAGE);
  if(!c || env.HUHU_QA_CASE_SHA!==a20Source.product || env.HUHU_QA_PRODUCT_DIR!==cwd ||
     fs.realpathSync.native(cwd)!==cwd || readHead(cwd)!==a20Source.product)
    throw Error("unverified independent A20 reporter product identity");
  const file=path.join(cwd,c.file);
  if(!fs.lstatSync(file).isFile()||fs.realpathSync.native(file)!==file||hash(fs.readFileSync(file))!==c.sha)
    throw Error("unverified independent A20 reporter ordinary source");
  return c;
}
export default class UnhandledReceiptReporter {
  onInit(ctx) {
    if (this.ctx) throw new Error("duplicate A20 reporter initialization");
    verifyA20ReporterIdentity();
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
    verifyA20ReporterIdentity();
    const version = JSON.parse(fs.readFileSync(path.resolve("node_modules/vitest/package.json"), "utf8")).version;
    const finalErrors = this.ctx?.state?.getUnhandledErrors();
    const destination = env.HUHU_QA_VITEST_RECEIPT;
    if (version !== "3.2.7" || !Array.isArray(finalErrors) ||
        !cohorts.some((cohort) => cohort.file === env.HUHU_QA_CASE_FILE && "unit-" + cohort.key === env.HUHU_QA_CASE_STAGE) ||
        !/^unit-[a-z-]+$/.test(env.HUHU_QA_CASE_STAGE ?? "") ||
        env.HUHU_QA_CASE_SHA !== a20Source.product ||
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
  if (sha!==a20Source.product || !cohorts.some(c=>JSON.stringify(c)===JSON.stringify(stage.cohort)))
    throw Error("unrecognized fixed A20 ordinary result source");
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
  if(!witnesses.some(item=>JSON.stringify(item)===JSON.stringify(w)))throw Error("unrecognized fixed A20 native result source");
  const conf=raw.config,root=path.join(product,"tests/e2e");
  const exactConfig=conf?.configFile===path.join(product,"playwright.config.ts")&&conf?.rootDir===root&&
    Array.isArray(conf.projects)&&conf.projects.length===1&&conf.projects[0].testDir===root&&
    conf.projects[0].id===""&&conf.projects[0].name===""&&conf.projects[0].repeatEach===1&&conf.projects[0].retries===0;
  function walk(group){for(const s of group.specs??[])rows.push(s);for(const sub of group.suites??[])walk(sub);}
  for(const suite of raw.suites??[])walk(suite);
  const s=rows.length===1?rows[0]:null,expected=s?.file===w.file&&s?.line===w.line&&s?.title===w.title;
  const t=expected&&s.tests?.length===1?s.tests[0]:null,result=t?.results?.length===1?t.results[0]:null;
  const acceptable=exactConfig&&expected&&s.ok===true&&t.projectName===""&&t.projectId===""&&t.expectedStatus==="passed"&&t.status==="expected"&&result?.status==="passed"&&result.retry===0&&
    !result.error&&Array.isArray(result.errors)&&!result.errors.length&&Array.isArray(raw.errors)&&!raw.errors.length&&raw.stats?.expected===1&&raw.stats.unexpected===0&&raw.stats.flaky===0&&raw.stats.skipped===0&&exit===0;
  const timing=result&&decodeNativeTiming(result.attachments);
  const wheel=result&&decodeNativeWheel(result.attachments);
  const verified=!!acceptable&&nativeTimingGate(timing)&&nativeWheelGate(wheel);
  return {file:w.file,line:w.line,title:w.title,host:w.host,exactInventory:!!(expected&&exactConfig),tests:t?1:0,attempts:result?1:0,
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
  if(productSha!==a20Source.product)throw Error("unrecognized fixed A20 E2 product");
  const stages=report?.stages;
  const stage=Array.isArray(stages)&&stages.length===1&&stages[0].name==="sftp"?stages[0]:null;
  const counts={ok:0,failed:0,timeout:0,skipped:0,other:0};
  const samples=Array.isArray(stage?.samples)?stage.samples:[];
  for(const s of samples)counts[Object.hasOwn(counts,s.status)?s.status:"other"]++;
  const start=stage?.start, end=stage?.end;
  const rootOk=exit===0&&report.schema===2&&report.experiment==="A01-E2-calibrated"&&report.sha===productSha&&
    report.endSha===productSha&&report.productClean===true&&report.driverUnchanged===true&&report.state==="complete"&&
    !report.stopped&&!report.retainedScratch&&!report.supervisorError&&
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
export function readOwnedE2(driver,label,product){
  if(!["a20sftp","a20segments","a20paired"].includes(label))throw Error("unrecognized A20 E2 label");
  const names=fs.readdirSync(driver).filter(n=>new RegExp("^"+label+"-[0-9TZ]+-[a-f0-9]{8}$").test(n));
  if(names.length!==1)throw Error("exact E2 owned run missing");
  const run=path.join(driver,names[0]);
  if(!fs.lstatSync(run).isDirectory()||fs.realpathSync.native(run)!==run)throw Error("noncanonical E2 output");
  const raw=readPrivate(path.join(run,"report.json"));
  if(raw.sha!==a20Source.product||raw.checkoutHash!==hash(product)||raw.id!==names[0]||
      raw.timeoutSecondsPerWorker!==1200||raw.host?.node!==process.version||raw.host?.sqlite!==process.versions.sqlite||
      raw.host?.platform!==process.platform||raw.host?.arch!==process.arch||raw.host?.release!==os.release())
    throw Error("original A20 E2 checkout or host identity differs");
  return raw;
}
export function summarizeE2(driver,exit,productSha,driverHashes,lockfile,product){
  return assessE2(readOwnedE2(driver,"a20sftp",product),exit,productSha,driverHashes,lockfile);
}
