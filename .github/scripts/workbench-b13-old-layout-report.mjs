import { cleanupJourney, ordinaryNativeLifecycle, primaryLayoutFailure, nativeJourneyPlacement, layoutErrorObservation } from "./owned-layout-journey.mjs";
import { nativeShortcutReadback } from "./native-shortcut-readback-fragment.mjs";
// Exact-source CI receipts. All app/browser output, traces, paths and test data remain private.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { inflateSync } from "node:zlib";
import { stripVTControlCharacters } from "node:util";
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const cohorts = [
  {
    "key": "date-fields",
    "file": "packages/ui/test/date-fields.test.tsx",
    "count": 24,
    "titles": [
      "F10：移除正在过渡的子树主动释放 React Aria 的监听器",
      "F10：React Aria 处理同一元素的全部属性取消",
      "日期、带精度的 UTC 时刻及带时区的壁钟时间往返",
      "夏令时重叠的两次时刻有不同偏移，缺口不能提交",
      "中文日期按年、月、日排列，键入与方向键更新 FormData",
      "提交时本地时刻缺口不会把上一次有效值当成当前输入",
      "先聚焦对话框的日期编辑段，取消时回到打开按钮",
      "排期缺少有效的库区时不能编辑，损坏的时刻可重新填写",
      "英文设备切换库区时重算分段和唯一摘要，保留原时刻",
      "区间组件保留两个日期，方向键编辑结束日期",
      "日记月历在六周网格内跨行移动焦点，翻月和今天留在滚动区外",
      "可清除的区间日历通过弹层清除值并关闭",
      "原生对话框内的月历通过键盘选日，Esc 恢复日期按钮焦点",
      "退出动画内键盘录入闰日后重开月历，显示已提交的二月并恢复焦点",
      "B2 实时时刻的空闲大读数保留两位小时，但仍使用原可编辑的无障碍段",
      "时刻滑尺支持吸附、逐分钟编辑和整天的边界，关闭后焦点返回",
      "日历滑尺通过已有时区校验处理夏令时缺口，修正后只写入有效时刻",
      "重复时刻在弹层选择较早或较晚，写回消歧选项且不暴露偏移",
      "日历合成加载失败后程序重试保留属性，随后可正常键盘选日和切换中英文按钮",
      "双月区间日历从 2026-12-16 起两个月网格各自日期完整且不重复",
      "双月区间日历从 2027-01-10 起两个月网格各自日期完整且不重复",
      "双月区间日历从 2026-02-03 起两个月网格各自日期完整且不重复",
      "date 日历从属性按钮打开并在 Esc 后回到该按钮",
      "instant 日历从属性按钮打开并在 Esc 后回到该按钮"
    ],
    "sha": "fa21579681f5637b8acbe0f5090c9e10ae7702340473332c90b0a78b2a36ec82"
  },
  {
    "key": "time-arc",
    "file": "packages/ui/test/time-arc.test.tsx",
    "count": 4,
    "titles": [
      "同一次真实全天滑尺手势越过四时段；松手才向原表单送入一次分钟",
      "取消手势、丢失捕获、外部值更新和禁用不提交中间分钟或把空值变成默认值",
      "强制颜色使用原 range 输入，过程仅预览且原生取消不会提交",
      "同屏两份全天时刻拥有各自的值、吸附、捕获和 SVG 资源"
    ],
    "sha": "2284001d673fa91b57c9b5255a089738eabc75f9202abda98cff3b288c30b70f"
  }
];
export const witnesses = [
  {
    "key": "web-clock",
    "file": "workflows/tasks-motion-combo.spec.ts",
    "line": 365,
    "title": "B13 全天拖动与夜间月亮：Web真实指针、四时段、准确输入和两端保存回读",
    "host": "headed Chromium and Electron",
    "sha": "29bcafaee2b6f1cbca1c1da5542230b7448dcb198bb72ca1d136102e7ce7bd1d",
    "images": [
      "B2-07-15-web-morning-idle",
      "B2-13-30-web-day-drag",
      "B2-18-00-web-evening-idle",
      "B2-19-00-web-night-idle",
      "B13-web-native-slider-forced-colors-reduced",
      "B13-desktop-19-03-reopen"
    ]
  },
  {
    "key": "native-dst",
    "file": "workflows/tasks-motion-combo.spec.ts",
    "line": 1119,
    "title": "B13 全天拖动与夜间月亮：原 ClockField 与 DST 日期的真实入口",
    "host": "real Electron",
    "sha": "29bcafaee2b6f1cbca1c1da5542230b7448dcb198bb72ca1d136102e7ce7bd1d",
    "images": []
  }
];
export default class UnhandledReceiptReporter {
  onInit(ctx) {
    if (this.ctx) throw new Error("duplicate B13 reporter initialization");
    this.ctx = ctx;
  }

  onFinished(files, errors) {
    if (this.finished || !Array.isArray(files) || !Array.isArray(errors))
      throw new Error("missing or duplicate B13 onFinished observations");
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
      throw new Error("missing or duplicate B13 onTestRunEnd observations");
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
        env.HUHU_QA_CASE_SHA !== "a3a6700fa9853df2d3dddf3126a87966e8d8d1f8" ||
        destination !== path.join(env.HUHU_QA_REPORT_DIR, env.HUHU_QA_CASE_STAGE + "-vitest-receipt.json"))
      throw new Error("unverified B13 reporter version, scope or unhandled-error state");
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
  const c=stage.cohort;
  if(sha!==b13ProductIdentity.source||!cohorts.some(v=>JSON.stringify(v)===JSON.stringify(c)))throw Error("old or unbound B13 unit identity");
  const json=readPrivate(stage.privateReport), receipt=readPrivate(stage.receiptFile), files=json.testResults??[];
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
// This is a conservative screen-specific raster witness, not a general WCAG claim.
// The masks are actual #502 320x276 PNG pixel observations. No DOM color substitutes.
const PHYSICAL_REFERENCE = {"referenceSha256":"80391115f7b2cc48df01374b04f437c5e7a44179483e813d8aa3e7acad53222b","originalArtifactSha256":"539da6301a5c97ae1198f07a07583560063e48b31351d223e0b73577fd07830b","referenceWidth":320,"referenceHeight":276,"labels":[{"label":"06","bounds":[85,196,101,205],"oldPixels":82,"oldDarkest":[196,217,223],"oldContrast":1.4646560926731684,"mask":"Hj4/fjNgM3wzfjNmM2Y/fh48"},{"label":"12","bounds":[152,196,168,205],"oldPixels":62,"oldDarkest":[196,217,223],"oldContrast":1.4646560926731684,"mask":"PPw8/AwMDAwMHAwYDHgM8D/+"},{"label":"18","bounds":[219,196,235,205],"oldPixels":69,"oldDarkest":[196,217,223],"oldContrast":1.4646560926731684,"mask":"OPg4/BjMGOwY+BjcGMwY3H78"}],"anchors":[{"name":"ruler-ticks","bounds":[20,174,300,192],"count":164,"mask":"GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGBgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYGAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAABgYAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAGBgAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAYGAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAABgYAAAEAIAQAgBACAEAAAAAAAAAAAAAAIAQAgBACAEAIAAAGBgAAAQAgBACAEAIAQAAAAAAAAAAAAAAgBACAEAIAQAgAAAYGAAABACAEAIAQAgBAAAAAAAAAAAAAACAEAIAQAgBACAAABgYAAAEAIAQAgBACAEAAAAAAAAAAAAAAIAQAgBACAEAIAAAGBgAAAQAgBACAEAIAQAAAAAAAAAAAAAAgBACAEAIAQAgAAAYGAAABACAEAIAQAgBAAAAAAAAAAAAAACAEAIAQAgBACAAABgYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGBgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGBgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAY"},{"name":"bottom-border","bounds":[10,207,310,222],"count":1452,"mask":"AAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAAAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAAAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAA//////////////////////////////////////////////////f////////////////////////////////////////////////+AAf////////////////////////////////////////////+AAAAf////////////////////////////////////////////+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH////////////////////////////////////////////////4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="},{"name":"left-frame","bounds":[19,109,27,194],"count":176,"mask":"/wwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDA=="},{"name":"right-frame","bounds":[293,109,301,194],"count":176,"mask":"/zAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMA=="}]};
const PNG_SIGNATURE=Buffer.from([137,80,78,71,13,10,26,10]);
const CRC_TABLE=Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?(0xedb88320^(c>>>1)):c>>>1;return c>>>0;});
export function pngCrc(bytes) {let crc=0xffffffff;for(const v of bytes)crc=CRC_TABLE[(crc^v)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
function paeth(a,b,c){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
export function decodeForcedPng(bytes){
  if(!Buffer.isBuffer(bytes)||bytes.length<45||bytes.length>4*1024*1024||!bytes.subarray(0,8).equals(PNG_SIGNATURE))throw Error("forced-png-signature");
  let p=8,header,ended=false,seenData=false,dataEnded=false;
  const parts=[];
  while(p+12<=bytes.length){
    const n=bytes.readUInt32BE(p),end=p+12+n;if(end>bytes.length)throw Error("forced-png-chunk-length");
    const kind=bytes.subarray(p+4,p+8).toString("ascii"),data=bytes.subarray(p+8,p+8+n);
    if(pngCrc(bytes.subarray(p+4,p+8+n))!==bytes.readUInt32BE(p+8+n))throw Error("forced-png-crc");
    if(!header&&kind!=="IHDR")throw Error("forced-png-header");
    if(seenData&&kind!=="IDAT")dataEnded=true;
    if(kind==="IHDR"){
      if(header||p!==8||n!==13)throw Error("forced-png-duplicate-header");
      const width=data.readUInt32BE(0),height=data.readUInt32BE(4),type=data[9],channels=type===2?3:type===6?4:0;
      if(width!==320||height!==276||data[8]!==8||!channels||data[10]||data[11]||data[12])throw Error("forced-png-layout-or-color-mode");
      header={width,height,channels};
    }else if(kind==="IDAT"){
      if(dataEnded||!header)throw Error("forced-png-split-data");
      parts.push(data);seenData=true;
    }else if(kind==="IEND"){
      if(!seenData||n!==0||end!==bytes.length)throw Error("forced-png-end");
      ended=true;
    }else if(kind==="sRGB"){
      if(seenData||n!==1||data[0]>3)throw Error("forced-png-color-profile");
    }else if(kind==="pHYs"){
      if(n!==9)throw Error("forced-png-density");
    }else throw Error("forced-png-unsupported-color-profile-or-chunk");
    p=end;if(ended)break;
  }
  if(!ended||!header)throw Error("forced-png-incomplete");
  const {width,height,channels}=header,stride=width*channels,expected=height*(stride+1);
  const raw=inflateSync(Buffer.concat(parts),{maxOutputLength:expected});
  if(raw.length!==expected)throw Error("forced-png-raster-length");
  const rgb=Buffer.alloc(width*height*3);let prior=Buffer.alloc(stride);
  for(let y=0;y<height;y++){
    const i=y*(stride+1),f=raw[i],row=Buffer.alloc(stride);
    if(f>4)throw Error("forced-png-filter");
    for(let x=0;x<stride;x++){
      const a=x>=channels?row[x-channels]:0,b=prior[x],c=x>=channels?prior[x-channels]:0;
      row[x]=(raw[i+1+x]+(f===0?0:f===1?a:f===2?b:f===3?Math.floor((a+b)/2):paeth(a,b,c)))&255;
    }
    for(let x=0;x<width;x++){
      if(channels===4&&row[x*4+3]!==255)throw Error("forced-png-nonopaque");
      rgb.set(row.subarray(x*channels,x*channels+3),(y*width+x)*3);
    }
    prior=row;
  }
  return {width,height,rgb};
}
const light=v=>v/255<=0.04045?v/255/12.92:((v/255+0.055)/1.055)**2.4;
const rasterContrast=(r,g,b)=>1.05/(0.2126*light(r)+0.7152*light(g)+0.0722*light(b)+0.05);
const maskHas=(mask,i)=>!!(mask[i>>3]&(1<<(7-(i&7))));
function pixelsIn(img,bounds,visit){
  const [x0,y0,x1,y1]=bounds;let i=0;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const j=(y*img.width+x)*3;visit(img.rgb[j],img.rgb[j+1],img.rgb[j+2],i++,x-x0,y-y0);
  }
}
function normalizedMask(img,reference,dark){
  const mask=Buffer.from(reference.mask,"base64");let inter=0,union=0,current=0,original=0;
  pixelsIn(img,reference.bounds,(r,g,b,i)=>{
    const a=maskHas(mask,i),now=dark?Math.max(r,g,b)<128:r!==255||g!==255||b!==255;
    original+=Number(a);current+=Number(now);inter+=Number(a&&now);union+=Number(a||now);
  });
  return {referencePixels:original,currentPixels:current,matched:inter,union,iou:union?inter/union:0};
}
function labelEvidence(img,ref){
  const shape=normalizedMask(img,ref,false),mask=Buffer.from(ref.mask,"base64");
  const [x0,y0,x1,y1]=ref.bounds,total=(x1-x0)*(y1-y0),digits=[0,1].map(()=>({reference:0,strong:0,rows:new Set(),columns:new Set()}));
  let white=0,whiteOutside=0,outside=0,strong=0,darkest=[255,255,255],maxContrast=1;
  const values=[];
  pixelsIn(img,ref.bounds,(r,g,b,i,x,y)=>{
    const expected=maskHas(mask,i),d=digits[x<8?0:1],whitePixel=r===255&&g===255&&b===255,contrast=rasterContrast(r,g,b);
    if(whitePixel)white++;
    if(!expected){outside++;if(whitePixel)whiteOutside++;}
    else {d.reference++;if(contrast>=4.5){strong++;d.strong++;d.rows.add(y);d.columns.add(x);}}
    if(!whitePixel)values.push(contrast);
    if(contrast>maxContrast){maxContrast=contrast;darkest=[r,g,b];}
  });
  const actualDigits=digits.map(d=>({referencePixels:d.reference,contrast45Pixels:d.strong,distinctRows:d.rows.size,distinctColumns:d.columns.size,
    enough:d.strong>=Math.max(10,Math.ceil(d.reference*.20))&&d.rows.size>=5&&d.columns.size>=2}));
  const geometry=shape.referencePixels===ref.oldPixels&&shape.iou>=.85&&shape.matched>=Math.ceil(ref.oldPixels*.85)&&
    white>=Math.ceil(total*.20)&&outside>0&&whiteOutside/outside>=.90;
  const sorted=values.sort((a,b)=>a-b),p50=sorted.length?sorted[Math.ceil(sorted.length*.5)-1]:null;
  return {label:ref.label,boundsExclusive:ref.bounds,geometry,background:[255,255,255],whitePixels:white,backgroundOutsideSupportFraction:outside?whiteOutside/outside:0,
    nonbackgroundPixels:shape.currentPixels,referenceShapeIoU:shape.iou,matchedShapePixels:shape.matched,
    darkest,maxRasterContrast:maxContrast,foregroundContrastP50:p50,contrast45Pixels:strong,digits:actualDigits,
    enoughInk:geometry&&strong>=Math.max(20,Math.ceil(ref.oldPixels*.35))&&actualDigits.every(x=>x.enough),
    historical:{nonbackgroundPixels:ref.oldPixels,darkest:ref.oldDarkest,maxRasterContrast:ref.oldContrast}};
}
export function verifyForcedAxisPixels(bytes){
  const source=PHYSICAL_REFERENCE,base={diagnosticOnly:true,screenSpecific:true,notGeneralWCAG:true,
    historicalPngSha256:source.referenceSha256,historicalArtifactSha256:source.originalArtifactSha256,
    actualPngSha256:Buffer.isBuffer(bytes)?hash(bytes):null,methods:{anchorIoU:.90,glyphIoU:.85,contrast:4.5,minimumDigitSupport:10,minimumDigitRows:5,minimumDigitColumns:2}};
  let img;
  try{img=decodeForcedPng(bytes);}catch{return {...base,status:"not-comparable",reason:"PNG geometry, CRC, color mode or raster unverified"};}
  const anchors=source.anchors.map(a=>{const v=normalizedMask(img,a,true);return {name:a.name,boundsExclusive:a.bounds,...v,
    geometry:v.referencePixels===a.count&&v.iou>=.90};});
  const labels=source.labels.map(r=>labelEvidence(img,r));
  const comparable=anchors.every(a=>a.geometry)&&labels.every(r=>r.geometry);
  const enough=comparable&&labels.every(r=>r.enoughInk);
  return {...base,width:img.width,height:img.height,anchors,labels,layoutVerified:comparable,
    status:!comparable?"not-comparable":enough?"verified":"ink-insufficient",
    reason:!comparable?"historical ruler/frame/glyph geometry or white canvas does not match; trusted DOM geometry needed for another method":enough?null:"original three real glyph shapes matched but multi-pixel contrast support was insufficient"};
}
export const b13ProductIdentity=Object.freeze({source:"e212521f96b4d3c8b8e545dd16c9161d5d6b115f",tree:"18bc5660c04d7cef2a4e72bf773869c3456c716c",
  directParent:"2f1409183b45b6411e9dec84bad411a2e711f687",lockSha256:"1af6ff021f9a7cc0d806a3e9c3fdfb2238ca1e66760c41997333a7221abe83a2"});
export const verifyB13Identity=actual=>!!actual&&Object.keys(b13ProductIdentity).every(k=>actual[k]===b13ProductIdentity[k]);

function publicImage(attachment, name, product, publicDir) {
  if (attachment.contentType !== "image/png" || !/^[A-Za-z0-9-]+$/.test(name)) throw Error("unexpected screenshot type");
  let bytes;
  const maximum = 4 * 1024 * 1024;
  if (typeof attachment.body === "string") {
    if (attachment.body.length > Math.ceil(maximum * 4 / 3) + 8 || !/^[A-Za-z0-9+/]*={0,2}$/.test(attachment.body))
      throw Error("unverified attachment size or encoding");
    bytes=Buffer.from(attachment.body,"base64");
  } else if (typeof attachment.path === "string") {
    const p=path.resolve(product,attachment.path), base=fs.realpathSync.native(path.join(product,"test-results"));
    if(!p.startsWith(base+path.sep)||fs.realpathSync.native(p)!==p) throw Error("attachment outside owned result directory");
    const stat=fs.lstatSync(p);
    if(!stat.isFile()||stat.size>maximum)throw Error("unverified attachment file");
    bytes=fs.readFileSync(p);
  }
  if(!bytes||bytes.length<45||bytes.length>maximum||
     !bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||
     bytes.readUInt32BE(8)!==13||bytes.subarray(12,16).toString("ascii")!=="IHDR") throw Error("invalid PNG");
  const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
  if(width<180||width>900||height<120||height>1000) throw Error("not the expected synthetic card crop");
  if(name==="B2-13-30-web-day-drag"&&(width!==320||height!==276)) throw Error("not the exact held synthetic card crop");
  let offset=8, hasIDAT=false, ended=false;
  while(offset+12<=bytes.length){
    const size=bytes.readUInt32BE(offset),kind=bytes.subarray(offset+4,offset+8).toString("ascii");
    if(offset+12+size>bytes.length||!["IHDR","IDAT","IEND","sRGB","pHYs","gAMA","cHRM","sBIT","PLTE","tRNS","iCCP"].includes(kind))
      throw Error("unexpected PNG chunk");
    if(kind==="IDAT")hasIDAT=true;
    offset+=12+size;
    if(kind==="IEND"){ended=size===0&&offset===bytes.length;break;}
  }
  if(!hasIDAT||!ended)throw Error("incomplete PNG");
  const file=name+".png";
  fs.writeFileSync(path.join(publicDir,file),bytes,{flag:"wx",mode:0o600});
  return {file,bytes:bytes.length,width,height,sha256:hash(bytes)};
}

// Optional failure diagnostics. No arbitrary attachment path, event target, raw id, stack,
// input, browser log, action detail or application content is accepted or returned.
const pointerSampleNames = [
  "before-press", "after-press", "after-move", "after-capture-check",
  "before-day-image", "after-day-image", "after-evening-move", "after-evening-assert",
  "after-night-move", "after-night-assert", "after-release", "after-release-commit"
];
const minute = value => value === null || (Number.isInteger(value) && value >= 0 && value <= 1439);
const pointerKinds = ["pointerdown", "gotpointercapture", "pointermove", "lostpointercapture", "pointercancel", "pointerup"];
const pointerHits = ["slider", "card", "calendar", "outside"];
const sampleBools = ["connected", "enabled", "boxStable", "captures", "previewing", "ariaChanged"];
const eventBools = ["trusted", "primary", "slider", "samePointer", "captures", "previewing", "disabled",
  "leftHeld", "mouse", "pressurePositive", "defaultPrevented", "bubbleObserved", "captureAfterBubble"];
const releaseBools = ["samePointer", "captures", "previewing", "disabled", "connected"];
function decodePointerSample(attachment) {
  if (attachment?.contentType !== "application/json" || typeof attachment.body !== "string" || attachment.body.length > 16384 || !/^[A-Za-z0-9+/]*={0,2}$/.test(attachment.body)) return null;
  try {
    const v = JSON.parse(Buffer.from(attachment.body, "base64").toString("utf8"));
    if (!v || !Array.isArray(v.hit) || v.hit.length !== 2 || !v.hit.every(h => pointerHits.includes(h)) || !sampleBools.every(k => typeof v[k] === "boolean") || !minute(v.ariaMinute) || !minute(v.lastRulerMinute) || !Array.isArray(v.events) || v.events.length > 24 || !v.events.every(e => e && pointerKinds.includes(e.kind) && eventBools.every(k => typeof e[k] === "boolean")) || !Array.isArray(v.explicitReleases) || v.explicitReleases.length > 8 || !v.explicitReleases.every(e => e && releaseBools.every(k => typeof e[k] === "boolean"))) return null;
    return { hit: v.hit, ...Object.fromEntries(sampleBools.map(k => [k, v[k]])), ariaMinute:v.ariaMinute, lastRulerMinute:v.lastRulerMinute, events: v.events.map(e => ({ kind: e.kind, ...Object.fromEntries(eventBools.map(k => [k, e[k]])) })), explicitReleases: v.explicitReleases.map(e => Object.fromEntries(releaseBools.map(k => [k, e[k]]))) };
  } catch { return null; }
}
const nativeStepNames = [
  "B13-native-01-open-app",
  "B13-native-02-engine-ready",
  "B13-native-03-workbench-zone",
  "B13-native-04-open-automations",
  "B13-native-05-plan-directory",
  "B13-native-06-open-create",
  "B13-native-07-action",
  "B13-native-08-input-text",
  "B13-native-09-trigger",
  "B13-native-10-frequency",
  "B13-native-11-start-on",
  "B13-native-12-fill-time",
  "B13-native-13-open-clock",
  "B13-native-14-clock-value",
  "B13-native-15-keyboard-end",
  "B13-native-16-close-return-focus",
  "B13-native-17-clock-reopen",
  "B13-native-18-exact-segments",
  "B13-native-19-uncommitted",
  "B13-native-20-preview",
  "B13-native-21-save",
  "B13-native-22-read-list",
  "B13-native-23-read-plan",
  "B13-native-24-dst-zone",
  "B13-native-25-create-task",
  "B13-native-26-open-reminders",
  "B13-native-27-add-reminder",
  "B13-native-28-gap-date",
  "B13-native-29-gap-open",
  "B13-native-30-gap-invalid",
  "B13-native-31-gap-save-block",
  "B13-native-32-overlap-date",
  "B13-native-33-overlap-open",
  "B13-native-34-overlap-block",
  "B13-native-35-overlap-resolve",
  "B13-native-36-save-reminder",
  "B13-native-37-read-reminder",
  "B13-native-38-edit-reminder",
  "B13-native-39-overlap-reopen",
  "B13-native-40-reopen-value",
  "B13-native-41-return-list",
  "B13-native-42-close-app"
];
function namedStepDiagnostics(result,names) {
  // JSON reporter may omit an unfinished step. A missing step is *not* a passed action;
  // only normalize observed fixed test.step records from this exact one-case report.
  const rows = [];
  const allowed = new Set(names);
  function walk(steps) {
    if (!Array.isArray(steps)) return;
    for (const step of steps) {
      if (allowed.has(step?.title)) rows.push({ title: step.title, completed: typeof step.duration === "number" && step.duration >= 0, error: !!step.error });
      walk(step?.steps);
    }
  }
  walk(result?.steps);
  const duplicate = new Set(rows.map(r => r.title)).size !== rows.length;
  return { available: rows.length > 0 && !duplicate, observed: duplicate ? [] : rows, firstError: duplicate ? null : rows.find(r => r.error)?.title ?? null, firstUnseen: duplicate ? null : names.find(n => !rows.some(r => r.title === n)) ?? null };
}
const webStepNames = [
  "B13-web-00-calibrate-actual-compositor",
  "B13-web-01-day-check","B13-web-02-day-image","B13-web-03-evening-move","B13-web-04-evening-check",
  "B13-web-05-night-move","B13-web-06-night-check","B13-web-07-release","B13-web-08-commit"
];
const nativeDetailStart=[
  "B13-native-detail-26-plan-closed","B13-native-detail-26-saved-plan-open","B13-native-detail-26-saved-plan-dismissed"
];
const nativeNav=["B13-native-detail-26-rail-button","B13-native-detail-26-drawer-button"];
const nativeDetailRest=[
  "B13-native-detail-26-task-module","B13-native-detail-26-task-row-visible","B13-native-detail-26-task-row-click",
  "B13-native-detail-26-task-detail","B13-native-detail-26-reminder-trigger","B13-native-detail-26-reminder-panel"
];
function orderedComplete(steps,names) {
  return steps.available && steps.observed.length === names.length && steps.observed.every((step,i)=>step.title===names[i] && step.completed && !step.error);
}
function compositorReference(result) {
  const found=(result?.attachments??[]).filter(x=>x?.name==="B13-compositor-reference");
  if(found.length!==1 || found[0].contentType!=="application/json" || typeof found[0].body!=="string" || found[0].body.length>4096 || !/^[A-Za-z0-9+/]*={0,2}$/.test(found[0].body))return null;
  try{
    const r=JSON.parse(Buffer.from(found[0].body,"base64").toString("utf8"));
    const exact=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
    const num=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
    const integer=(v,lo,hi)=>Number.isInteger(v)&&num(v,lo,hi);
    if(!exact(r,["physicalWidth","physicalHeight","viewport","scores"]) || !integer(r.physicalWidth,320,4096)||!integer(r.physicalHeight,276,4096)||!exact(r.viewport,["width","height","dpr"])||!integer(r.viewport.width,320,4096)||!integer(r.viewport.height,276,4096)||r.viewport.dpr!==2||!Array.isArray(r.scores)||r.scores.length!==2) return null;
    const scores=r.scores.map((s,i)=>{
      if(!exact(s,["factor","inside","samples","mean","close","distinct"])||s.factor!==i+1||typeof s.inside!=="boolean"||!integer(s.samples,0,20904)||!integer(s.distinct,0,4096)||!num(s.mean,0,255)||!num(s.close,0,1))throw Error("invalid score");
      if(s.inside?(s.samples!==20904||s.distinct<1):(s.samples!==0||s.mean!==255||s.close!==0||s.distinct!==0))throw Error("invalid sample shape");
      return {factor:s.factor,inside:s.inside,samples:s.samples,mean:s.mean,close:s.close,distinct:s.distinct};
    });
    const eligible=scores.filter(s=>s.inside&&s.samples>16000&&s.distinct>=24&&s.mean<=5&&s.close>=0.965);
    return {physicalWidth:r.physicalWidth,physicalHeight:r.physicalHeight,viewport:{width:r.viewport.width,height:r.viewport.height,dpr:r.viewport.dpr},scores,verifiedFactor:eligible.length===1?eligible[0].factor:null};
  }catch{return null;}
}
function initialCalibrationLayout(result,morning,steps,failure) {
  if (result?.status!=="failed" || result.retry!==0 || !morning || !steps?.available ||
      steps.firstError!=="B13-web-00-calibrate-actual-compositor" || steps.observed.length!==1 ||
      failure?.kind!=="assertion" || failure.sourceLine!==480) return null;
  const a=(result.attachments??[]).filter(x=>x?.name==="B13-initial-calibration-layout");
  if(a.length!==1 || a[0].contentType!=="application/json" || typeof a[0].body!=="string" ||
    a[0].body.length>32768 || !/^[A-Za-z0-9+/]*={0,2}$/.test(a[0].body))return null;
  try{
    const bytes=Buffer.from(a[0].body,"base64");if(bytes.toString("base64")!==a[0].body)return null;
    const x=JSON.parse(bytes.toString("utf8"));
    const exact=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
    const n=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
    const int=(v,lo,hi)=>Number.isInteger(v)&&n(v,lo,hi);
    const nums=(v,count,predicate)=>Array.isArray(v)&&v.length===count&&v.every(predicate);
    const px=(v)=>v===null||n(v,-8192,8192);
    const box=(v)=>Array.isArray(v)&&v.length===4&&n(v[0],-8192,8192)&&n(v[1],-8192,8192)&&n(v[2],0,8192)&&n(v[3],0,8192);
    const enums=(v,list)=>list.includes(v);
    const metric=(v)=>v===null||(exact(v,["rect","font","family","height","padding","margin","border","overflow","gap","display","flexDirection","gridRows","boxSizing"])&&box(v.rect)&&
      nums(v.font,4,px)&&v.font.every((x,i)=>x===null||(i===2?int(x,0,1000):i<2?n(x,0,512):n(x,-512,512)))&&
      enums(v.family,["noto-sc","jetbrains-mono","other"])&&px(v.height)&&nums(v.padding,2,px)&&nums(v.margin,2,px)&&nums(v.border,2,px)&&
      nums(v.overflow,3,x=>x===null||int(x,0,16384))&&nums(v.gap,2,px)&&
      enums(v.display,["block","flex","grid","inline","inline-flex","inline-grid","inline-block","contents","none","other"])&&
      enums(v.flexDirection,["row","row-reverse","column","column-reverse","other"])&&
      (v.gridRows===null||Array.isArray(v.gridRows)&&v.gridRows.length>=1&&v.gridRows.length<=8&&v.gridRows.every(x=>n(x,0,8192)))&&
      enums(v.boxSizing,["border-box","content-box","other"]));
    if(!exact(x,["protocol","gate","observed"])||x.protocol!==1)return null;
    const g=x.gate,o=x.observed;
    if(!exact(g,["rect","viewport","edges","size","pngSize"])||!box(g.rect)||!nums(g.viewport,6,v=>n(v,-8192,8192))||
      !int(g.viewport[2],320,4096)||!int(g.viewport[3],276,4096)||g.viewport[4]!==2||g.viewport[5]!==1||
      !nums(g.edges,4,v=>int(v,-8192,8192))||!nums(g.size,2,v=>int(v,1,4096))||!nums(g.pngSize,2,v=>int(v,1,4096)))return null;
    const [rx,ry,rw,rh]=g.rect,[sx,sy]=g.viewport,[l,t,r,b]=g.edges;
    if(l!==Math.floor(rx+sx+1e-3)||t!==Math.floor(ry+sy+1e-3)||r!==Math.ceil(rx+sx+rw-1e-3)||b!==Math.ceil(ry+sy+rh-1e-3)||
      g.size[0]!==r-l||g.size[1]!==b-t||(g.size[0]===320&&g.size[1]===276)||g.pngSize[0]!==morning.width||g.pngSize[1]!==morning.height)return null;
    const nodes=["card","heading","headingTitle","switch","readout","segments","dial","horizon","shortcuts","layout","popover"];
    if(!exact(o,["cardViewport","nodes","shortcutCount","shortcuts","svg","fonts"])||!box(o.cardViewport)||
      !exact(o.nodes,nodes)||!o.nodes.card||!nodes.every(k=>metric(o.nodes[k]))||!int(o.shortcutCount,0,16))return null;
    if(o.shortcutCount===3?(!Array.isArray(o.shortcuts)||o.shortcuts.length!==3||!o.shortcuts.every(z=>exact(z,["button","caption","target"])&&metric(z.button)&&metric(z.caption)&&metric(z.target))):o.shortcuts!==null)return null;
    if(!exact(o.svg,["viewBox","labelCount","labels"])||!(o.svg.viewBox===null||box(o.svg.viewBox))||!int(o.svg.labelCount,0,16)||
      (o.svg.labelCount===5?(!Array.isArray(o.svg.labels)||o.svg.labels.length!==5||!o.svg.labels.every(metric)):o.svg.labels!==null))return null;
    const faceStates=["unloaded","loading","loaded","error"];
    if(!exact(o.fonts,["status","notoFaces","rootSize","bodySize"])||!enums(o.fonts.status,["loaded","loading"])||
      !exact(o.fonts.notoFaces,faceStates)||!faceStates.every(k=>int(o.fonts.notoFaces[k],0,4096))||
      !px(o.fonts.rootSize)||!px(o.fonts.bodySize))return null;
    // Both gate sample and later renderer observation are distinct. No inferred
    // temporal equality, cause, actual glyph font or qualification result.
    return {status:"observed-bounded-geometry",diagnosticOnly:true,gate:g,observed:o};
  }catch{return null;}
}

export function browserDiagnostics(witness, result) {
  if (witness.key === "native-dst") {
    const steps = namedStepDiagnostics(result,nativeStepNames);
    const detail = namedStepDiagnostics(result,[...nativeDetailStart,...nativeNav,...nativeDetailRest]);
    const branches = nativeNav.filter(n=>detail.observed.some(s=>s.title===n));
    const expected = [...nativeDetailStart,branches[0]??"B13-native-detail-26-rail-or-drawer",...nativeDetailRest];
    detail.firstUnseen = expected.find(n=>!detail.observed.some(s=>s.title===n))??null;
    return { stepObservations: steps, entryDetail:detail, complete: orderedComplete(steps,nativeStepNames) && branches.length===1 && orderedComplete(detail,expected) };
  }
  const steps = namedStepDiagnostics(result,webStepNames);
  const samples = {};
  for (const name of pointerSampleNames) {
    const matches = (result?.attachments ?? []).filter(a => a.name === "B13-pointer-" + name);
    samples[name] = matches.length === 1 ? decodePointerSample(matches[0]) : null;
  }
  const before = samples["before-press"], pressed = samples["after-press"], moved = samples["after-move"], checked = samples["after-capture-check"];
  // This is stricter than the original final capture assertion. A true mouse
  // move while the same native pointer is held must have actually reached the
  // slider with capture, without a product release/lost-capture/cancel/up.
  const originalComplete = !!before && !!pressed && !!moved && !!checked &&
    before.hit.every(h => h === "slider") && [pressed,moved,checked].every(v => v.captures && v.connected && v.enabled && v.previewing && v.explicitReleases.length === 0) &&
    checked.events.some(e => e.kind === "pointerdown" && e.trusted && e.primary && e.slider && e.samePointer && e.mouse && e.leftHeld) &&
    checked.events.some(e => e.kind === "gotpointercapture" && e.trusted && e.primary && e.slider && e.samePointer && e.mouse && e.captures) &&
    checked.events.some(e => e.kind === "pointermove" && e.trusted && e.primary && e.slider && e.samePointer && e.mouse && e.leftHeld && e.captures) &&
    !checked.events.some(e => e.samePointer && ["lostpointercapture", "pointercancel", "pointerup"].includes(e.kind));
  const heldNames=["before-day-image","after-day-image","after-evening-move","after-evening-assert","after-night-move","after-night-assert"];
  const held = heldNames.every(name=>{
    const v=samples[name];
    return !!v && v.captures && v.connected && v.enabled && v.previewing && v.explicitReleases.length===0 &&
      !v.events.some(e=> e.samePointer && ["lostpointercapture","pointercancel","pointerup"].includes(e.kind));
  });
  const release=samples["after-release"], commit=samples["after-release-commit"];
  const exact = samples["before-day-image"]?.ariaMinute===810 && samples["after-day-image"]?.ariaMinute===810 &&
    samples["after-evening-assert"]?.ariaMinute===1080 && samples["after-night-assert"]?.ariaMinute===1140 &&
    commit?.ariaMinute===1140;
  // No extra move, release, state or geometry change during the actual frame.
  // The bounded normalization above prevents unrelated attachment fields from
  // entering the comparison or the public receipt.
  const frameBefore=samples["before-day-image"], frameAfter=samples["after-day-image"];
  const frameEvent=frameBefore?.events.at(-1);
  const unchangedFrame=!!frameBefore && !!frameAfter && frameBefore.boxStable &&
    frameBefore.lastRulerMinute===810 && frameBefore.hit.every(h=>h==="slider") &&
    frameEvent?.kind==="pointermove" && frameEvent.trusted && frameEvent.samePointer && frameEvent.leftHeld &&
    JSON.stringify(frameBefore)===JSON.stringify(frameAfter);
  const compositor = compositorReference(result);
  const complete = !!compositor?.verifiedFactor && originalComplete && held && exact && unchangedFrame && !!release && !!commit && commit.connected && commit.enabled &&
    !commit.captures && !commit.previewing &&
    commit.events.some(e=>e.kind==="pointerup" && e.trusted && e.samePointer && e.primary && e.mouse) &&
    orderedComplete(steps,webStepNames);
  return { pointerObservations: samples, phaseSteps:steps, compositor, complete };
}

export function summarizeBrowser(stage,exit,product,publicDir) {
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
  // Only the exact six names from the committed synthetic card test can be published.
  // No trace, HTML report, credentials, full desktop, log or other attachment is read.
  const screenshots=[];
  for(const name of w.images){
    const matches=(result?.attachments??[]).filter(a=>a.name===name);
    if(matches.length===1){
      try{screenshots.push(publicImage(matches[0],name,product,publicDir));}catch{/* do not certify missing or unreadable image */}
    }
  }
  evidence.syntheticScreenshots={expected:w.images,exported:screenshots,complete:screenshots.length===w.images.length};
  if (expected && result) evidence.diagnostics = browserDiagnostics(w, result);
  if (expected && result && w.key==="web-clock" && result.status==="failed" &&
      evidence.diagnostics?.phaseSteps?.firstError==="B13-web-00-calibrate-actual-compositor") {
    evidence.initialCalibrationLayout=initialCalibrationLayout(result,screenshots.find(x=>x.file==="B2-07-15-web-morning-idle.png"),
      evidence.diagnostics.phaseSteps,evidence.failure) ?? {status:"unavailable",diagnosticOnly:true};
  }
  const complete=!!acceptable&&evidence.syntheticScreenshots.complete&&evidence.diagnostics?.complete===true;
  evidence.boundJourneyVerdict=complete?"passed":"incomplete";
  if(w.key==="web-clock"){
    evidence.newFiveLabelDomAssertion={source:w.sha,labels:["00","06","12","18","24"],allMatchedActualSystemInk:complete?true:null,actualInkValueCaptured:false};
    const forced=screenshots.find(x=>x.file==="B13-web-native-slider-forced-colors-reduced.png");
    evidence.forcedAxisRaster={diagnosticOnly:true,status:"not-observed",reason:"exact current screenshot unavailable"};
    if(forced){
      try {
        const p=path.join(publicDir,forced.file);
        if(!fs.lstatSync(p).isFile()||fs.realpathSync.native(p)!==p||fs.lstatSync(p).size!==forced.bytes)throw Error("unverified raster file");
        const bytes=fs.readFileSync(p);
        if(hash(bytes)!==forced.sha256)throw Error("raster hash mismatch");
        evidence.forcedAxisRaster=verifyForcedAxisPixels(bytes);
      }catch{evidence.forcedAxisRaster={diagnosticOnly:true,status:"not-comparable",reason:"exact exported PNG bytes unverified"};}
    }
  }
  return {...evidence,verdict:complete?"passed":"incomplete",reason:complete?null:"original browser selection, observation or outcome not verified"};
}

export function summarizeOldLeading(stage,exit,product,publicDir) {
  const w=stage.witness, raw=readPrivate(stage.privateReport), rows=[];
  function walk(group){for(const s of group.specs??[])rows.push(s);for(const child of group.suites??[])walk(child)}
  for(const group of raw.suites??[])walk(group);
  const s=rows.length===1?rows[0]:null, exact=s?.file===w.file&&s?.line===w.line&&s?.title===w.title;
  const t=exact&&s.tests?.length===1?s.tests[0]:null,result=t?.results?.length===1?t.results[0]:null;
  const errors=result?.errors??[], f=errors.length===1?failure(errors,w.file):null;
  const original=namedStepDiagnostics(result,nativeStepNames);
  const layout=namedStepDiagnostics(result,["B13-layout-native-shortcut-targets"]);
  const actualLayoutReadback=nativeShortcutReadback(result,1.54);
  const required=[...nativeStepNames.slice(0,14),nativeStepNames[41]];
  const cleanup=cleanupJourney(result);
  const primary=errors.length===1&&primaryLayoutFailure(errors[0],f,1736);
  const placement=nativeJourneyPlacement(result,nativeStepNames,[...nativeDetailStart,...nativeNav,...nativeDetailRest],[],true);
  const exactLayoutError=layoutErrorObservation(result,w.file,product,1736);
  const observedOldRed=exit===1&&exact&&w.key==="native-dst"&&t?.expectedStatus==="passed"&&t.status==="unexpected"&&
    result?.status==="failed"&&result.retry===0&&!(raw.errors??[]).length&&raw.stats?.unexpected===1&&
    raw.stats.expected===0&&raw.stats.flaky===0&&raw.stats.skipped===0&&
    cleanup.complete&&primary&&placement.complete&&exactLayoutError.complete&&!!actualLayoutReadback&&orderedComplete(original,required)&&
    layout.available&&layout.observed.length===1&&layout.observed[0].title==="B13-layout-native-shortcut-targets"&&
    layout.observed[0].completed&&layout.observed[0].error;
  return {file:w.file,title:w.title,line:w.line,source:w.sha,actualExit:exit,exactInventory:!!exact,
    state:["passed","failed","timedOut","skipped","interrupted"].includes(result?.status)?result.status:null,actualFailure:f,primary,cleanup,placement,exactLayoutError,originalObserved:original,additionalLayoutObserved:layout,actualLayoutReadback,
    physicalAssertionsReachedBeforeLeading:observedOldRed,oldProductPassed:false,newProductVerified:false,
    verdict:observedOldRed?"expected-old-leading-red":"incomplete",
    reason:observedOldRed?null:"old Native failed to demonstrate exact later leading assertion after verified physical layout and original open/close"};
}
