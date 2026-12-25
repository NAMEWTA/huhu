// Diagnostics for the failed original A15 fixture; never a product-host qualification.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
const productSha="38fb1c345c992a14c21af01004625efceb208246";
const labels=["native","aria","swipe","more","swipe-count"];
const modes=["light","dark"];
const sourceFiles={
  "apps/web/test/fixtures/a15-controls/index.html":"7a0188554506bf13e4e1671b57e7f14a2a9b84b4d98dddef02245134987dcf17",
  "apps/web/test/fixtures/a15-controls/main.tsx":"a5b5c7f7a24077fe5a84ea0b675e2926a250c7130d306225cc1e38d9c0f556ea",
  "tests/e2e/workflows/a15-theme-controls.spec.ts":"b0022ccbe6cd2cadbbf129bf4fb60a0ec4d996b956c38397c983096ce5612b36",
  "packages/ui/src/styles/components/btn.css":"79609104039a585f3ee9697f3b37a6cd980e23e6d47c330564faeaf79f3ccb1c",
  "packages/ui/src/styles/components/swipe-categories.css":"ae7262dcac282d11997ddca76417f2adb832bd93e0cce95486f8a8d6f9704f31",
};
const digest=x=>createHash("sha256").update(x).digest("hex");
const safeColor=x=>typeof x==="string"&&x.length<=140&&/^(?:(?:rgba?|okla?b|oklch|lab|lch|color)\([\da-z0-9%+\-., /]+\)|transparent)$/i.test(x);
const check=(v)=>{if(!v)throw Error("palette fixture precondition not met");};
function source(product){
 for(const [n,sha] of Object.entries(sourceFiles))check(digest(fs.readFileSync(path.join(product,n)))===sha);
}
function same(a,b){return a.foreground===b.foreground&&a.background===b.background&&a.opacity===b.opacity;}
function expectRow(o){
 if(!o||!["auto","none","preserve-parent-color"].includes(o.adjust)||!["0","1"].includes(o.opacity)|| !["foreground","background","expectedForeground","expectedBackground"].every(k=>safeColor(o[k]))||typeof o.hovered!=="boolean")throw Error("invalid fixed CSS observation");
 return Object.fromEntries(["foreground","background","expectedForeground","expectedBackground","opacity","adjust","hovered"].map(k=>[k,o[k]]));
}
function mismatches(v){return ["foreground","background","opacity"].filter(k=>k==="opacity"?v[k]!=="1":v[k]!==v["expected"+k[0].toUpperCase()+k.slice(1)]);}
export function verifiedPalette(stage,exitCode,product){
 source(product);
 const stat=fs.lstatSync(stage.data);check(stat.isFile()&&fs.realpathSync.native(stage.data)===stage.data&&stat.size<200000);
 const raw=JSON.parse(fs.readFileSync(stage.data,"utf8"));
 check(raw.schema===1&&raw.source===productSha&&raw.complete===true&&raw.fixtureOnly===true&&raw.cleanup===true&&raw.pageErrors===0&&raw.external===0&&raw.selected===true&&raw.disabled===true&&raw.fontScale===true&&raw.modes===4&&Array.isArray(raw.rows)&&raw.rows.length===20);
 let i=0;const rows=[];
 for(const m of modes)for(const f of [false,true])for(const l of labels){
  const r=raw.rows[i++];check(r.mode===m&&r.forced===f&&r.control===l&&r.media===f);
  const immediate=expectRow(r.immediate),stable=expectRow(r.stable);
  const adjustOff=f?expectRow(r.adjustOff):null,restored=f?expectRow(r.restored):null;
  if(f)check(adjustOff.adjust==="none");
  rows.push({mode:m,forced:f,control:l,immediate,stable,adjustOff,restored,
    initialFailures:mismatches(immediate),settledFailures:mismatches(stable),
    adjustOffFailures:f?mismatches(adjustOff):null,restored:f?same(stable,restored):true});
 }
 const failures=rows.filter(r=>r.initialFailures.length||r.settledFailures.length);
 const repaired=rows.filter(r=>r.forced&&r.settledFailures.length&&!r.adjustOffFailures.length&&r.restored);
 const actualOK=failures.length===0;
 check(exitCode===(actualOK?0:1));
 check(rows.every(r=>r.restored));
 return {verdict:actualOK?"passed":"incomplete",reason:actualOK?null:"fixture palette mismatch confirmed",scope:"isolated original shared-component Chromium fixture only",
  cases:20,pageErrors:0,external:0,actualDisabledAndSelected:true,fontScale:true,fixtureAndCSS:sourceFiles,rawSha256:digest(fs.readFileSync(stage.data)),failedRows:failures.length,forcedAdjustRepairs:repaired.length,rows};
}
async function diagnostic(){
 const product=process.cwd(), data=process.argv[3];
 check(process.env.GITHUB_ACTIONS==="true"&&process.env.GITHUB_EVENT_NAME==="push"&&product===fs.realpathSync.native(process.env.HUHU_QA_PRODUCT_DIR)&&data===path.join(process.env.HUHU_QA_REPORT_DIR,"palette-private.json")&&!fs.existsSync(data));
 source(product);
 const local=createRequire(path.join(product,"package.json"));
 const {createServer}=await import(pathToFileURL(local.resolve("vite")).href);
 const {chromium,expect}=local("@playwright/test");let browser,server;
 const result={schema:1,source:productSha,fixtureOnly:true,pageErrors:0,external:0,selected:false,disabled:false,fontScale:false,modes:0,rows:[],complete:false,cleanup:false};
 try{
  server=await createServer({configFile:false,root:path.join(product,"apps/web"),resolve:{dedupe:["react","react-dom"]},server:{host:"127.0.0.1",port:0,fs:{allow:[product]}}});
  await server.listen();const address=server.httpServer?.address();check(address&&typeof address!=="string");
  const target="http://127.0.0.1:"+address.port;browser=await chromium.launch();const page=await browser.newPage();page.setDefaultTimeout(8000);
  const own=(s,ws=false)=>{try{const u=new URL(s);return u.hostname==="127.0.0.1"&&u.port===String(address.port)&&u.protocol===(ws?"ws:":"http:");}catch{return false;}};
  page.on("pageerror",()=>result.pageErrors++);
  page.on("websocket",s=>{if(!own(s.url(),true))result.external++;});
  await page.route("**/*",async(route)=>{if(!own(route.request().url())){result.external++;await route.abort();}else await route.continue();});
  await page.goto(target+"/test/fixtures/a15-controls/index.html");
  const native=page.getByRole("button",{name:"原生禁用预览"}), aria=page.getByRole("button",{name:"ARIA 禁用选项"}),
    swipe=page.getByRole("tab",{name:"已选且禁用"}),more=page.getByRole("button",{name:"加载 当前目录 的下一页"}), count=swipe.locator(".hu-swipe-count");
  const ts=[native,aria,swipe,more,count];await expect(more).toBeEnabled();await more.click();await expect(more).toBeDisabled();
  await page.evaluate(()=>{document.documentElement.style.fontSize="14px";document.documentElement.style.setProperty("--font-size","12px");});
  await expect(native).toHaveCSS("font-size","12px");await expect(count).toHaveCSS("font-size","11px");
  await page.evaluate(()=>{document.documentElement.style.fontSize="20px";});
  await expect(native).toHaveCSS("font-size","15px");await expect(count).toHaveCSS("font-size","13.75px");
  await page.evaluate(()=>{document.documentElement.style.removeProperty("font-size");document.documentElement.style.removeProperty("--font-size");});result.fontScale=true;
  const get=(locator,forced,toggle=false)=>locator.evaluate((el,{forced,toggle})=>{
   const read=()=>{
    const sty=getComputedStyle(el),p=document.createElement("span");p.style.forcedColorAdjust="none";p.style.color=forced?"GrayText":"var(--faint)";p.style.backgroundColor=forced?"Canvas":"var(--muted-bg)";document.body.append(p);
    try{const ref=getComputedStyle(p);return {foreground:sty.color,background:sty.backgroundColor,expectedForeground:ref.color,expectedBackground:ref.backgroundColor,opacity:sty.opacity,adjust:sty.forcedColorAdjust,hovered:el.matches(":hover")};}
    finally{p.remove();}
   };
   if(!toggle)return read();
   const bits=[el.style.getPropertyValue("forced-color-adjust"),el.style.getPropertyPriority("forced-color-adjust")];
   let adjustOff;try{el.style.setProperty("forced-color-adjust","none","important");adjustOff=read();}finally{if(bits[0])el.style.setProperty("forced-color-adjust",...bits);else el.style.removeProperty("forced-color-adjust");}
   return {adjustOff,restored:read()};
  },{forced,toggle});
  for(const mode of modes){await page.evaluate(m=>document.documentElement.dataset.mode=m,mode);
   for(const forced of [false,true]){await page.emulateMedia({forcedColors:forced?"active":"none"});
    const media=await page.evaluate(()=>matchMedia("(forced-colors: active)").matches);check(media===forced);
    for(const loc of ts.slice(0,4))await expect(loc).toBeDisabled();
    await expect(native).toHaveAttribute("aria-pressed","true");await expect(aria).toHaveAttribute("aria-pressed","true");await expect(swipe).toHaveAttribute("aria-selected","true");
    const batch=[];for(let i=0;i<ts.length;i++)batch.push({mode,forced,control:labels[i],media,immediate:await get(ts[i],forced)});
    // Retain both the original/no-wait path and the independent settled measurement.
    await page.waitForTimeout(420);for(let i=0;i<ts.length;i++)batch[i].stable=await get(ts[i],forced);
    if(forced)for(let i=0;i<ts.length;i++)Object.assign(batch[i],await get(ts[i],forced,true));
    result.rows.push(...batch);result.modes++;
   }
  }
  result.selected=true;result.disabled=true;
  await page.emulateMedia({forcedColors:"none"});
  await page.getByRole("button",{name:"结束测试分页"}).click();await expect(more).toHaveCount(0);
  result.complete=result.rows.length===20&&result.pageErrors===0&&result.external===0;
 }finally{
  try{await browser?.close();}finally{await server?.close();}
  result.cleanup=true;fs.writeFileSync(data,JSON.stringify(result),{flag:"wx",mode:0o600});
 }
 if(!result.complete||result.rows.some(r=>mismatches(r.immediate).length||mismatches(r.stable).length))process.exitCode=1;
}
if(process.argv[2]==="--diagnose")await diagnostic();
