import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
const sides={
  "A": {
    "source": "a5cc6e01ec5bc1aaaccc99e72ac1e78602890491",
    "tree": "94545c3fed68ef0a54178c81b6442fbc268c514c",
    "files": {
      "plugins/ssh/src/ui/FileTable.tsx": "d55cb3a76c76ef0212cae6d48f5a6c2659ae66dbe7c8bbf841e0d20aedeb5ca8",
      "plugins/ssh/src/ui/FileTableColumnHeader.tsx": null
    },
    "hits": {
      "plugins/ssh/src/ui/FileTable.tsx": 1,
      "plugins/ssh/src/ui/FileTableColumnHeader.tsx": 0
    }
  },
  "B": {
    "source": "601b16f851603b842ecc65cd9b742a064592b2b5",
    "tree": "85103b0bb4bb39f3d408ad835aa84a0b704a5bf3",
    "files": {
      "plugins/ssh/src/ui/FileTable.tsx": "8acc3fce3ef36682e65ceaa3413a2194cec62c225e829f482fd8d5b9f540de75",
      "plugins/ssh/src/ui/FileTableColumnHeader.tsx": "1554381421fd1ca320cc654a20663e06c9c771f6e217e12a14f4fed7c33d5d75"
    },
    "hits": {
      "plugins/ssh/src/ui/FileTable.tsx": 1,
      "plugins/ssh/src/ui/FileTableColumnHeader.tsx": 1
    }
  }
};
const paths=["plugins/ssh/src/ui/FileTable.tsx", "plugins/ssh/src/ui/FileTableColumnHeader.tsx"];
import { load, hash, detail, measure, requireThat, bounded, cleanup } from './observations.mjs';

export async function withChromium(executablePath,run,viewport={width:1280,height:800}) {
  const {chromium}=await load('node_modules/@playwright/test/index.mjs');
  const browser=await chromium.launch({headless:true,...(executablePath ? {executablePath}:{}),
    args:['--disable-background-networking','--no-proxy-server','--disable-component-update','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  try {
    detail('browser',{version:browser.version(),customBinary:!!executablePath,viewport:[viewport.width,viewport.height],deviceScaleFactor:1});
    await run(browser,viewport);
  } finally { await cleanup('chromium',()=>browser.close()); }
}
export async function isolatedPage(browser,origin,fixture,viewport={width:1440,height:900}) {
  requireThat(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin),'loopback-required');
  const context=await browser.newContext({viewport,locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:false});
  let external=0, errors=0;
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if (url.origin!==origin) { external++; return route.abort(); }
    if (fixture) return fixture(route,url.pathname);
    return route.continue();
  });
  await context.routeWebSocket('**/*',ws=>{
    const url=new URL(ws.url());
    if (url.origin!==origin.replace('http:','ws:') || url.pathname!=='/ws/events') { external++; return ws.close(); }
    if (fixture) ws.send(JSON.stringify({type:'hello',epoch:'table',seq:0}));
    else ws.connectToServer();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(90000);
  page.on('pageerror',()=>{ errors++; });
  return {page,context,check(){
    requireThat(!external && !errors,'page-error-or-blocked-egress');
    return {external,errors};
  }};
}

async function bundle(scratch,side) {
  const root=process.cwd();
  const {build}=await load('apps/web/node_modules/vite/dist/node/index.js');
  const {workbenchViteOptions}=await load('scripts/workbench-vite-options.ts');
  const options=workbenchViteOptions(root);
  requireThat(execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8",timeout:15000}).trim()===sides.B.source,"pair-root-source");
  requireThat(execFileSync("git",["show","-s","--format=%T","HEAD"],{cwd:root,encoding:"utf8",timeout:15000}).trim()===sides.B.tree,"pair-root-tree");
  const {source,files:sourceFiles}=sides[side];
  const targets=new Map(), hits=Object.fromEntries(paths.map(name=>[name,0]));
  for(const name of paths){
    const target=path.join(root,name);
    requireThat(fs.realpathSync.native(target)===target && hash(fs.readFileSync(target))===sides.B.files[name],"pair-current-file-identity");
    if(sourceFiles[name]===null){
      requireThat(side==="A" && name===paths[1],"pair-absent-file-scope");
      targets.set(target,{name,bytes:null});
      continue;
    }
    const bytes=execFileSync("git",["show",source+":"+name],{cwd:root,timeout:15000,maxBuffer:1048576,stdio:["ignore","pipe","pipe"]});
    requireThat(hash(bytes)===sourceFiles[name],"pair-source-file-digest");
    targets.set(target,{name,bytes});
  }
  const virtual=path.resolve('apps/web/src/e2-file-table.mjs').replaceAll('\\','/');
  const entry=fs.readFileSync(path.join(import.meta.dirname,'sftp-entry.mjs'),'utf8');
  const app=await build({...options,root:path.resolve('apps/web'),configFile:false,publicDir:false,
    envDir:false,cacheDir:path.join(scratch,'vite-cache'),logLevel:'silent',
    plugins:[{name:'e2-pair-exact-column-owners',enforce:'pre',load(id){
      const target=targets.get(id);
      if(!target)return null;
      requireThat(target.bytes!==null,"pair-old-absent-file-imported");
      hits[target.name]++;
      return target.bytes.toString("utf8");
    }},{name:'e2-table-entry',enforce:'pre',resolveId:id=>id==='e2-table'?virtual:null,
      load:id=>id===virtual?entry:null},...options.plugins],
    build:{write:false,outDir:path.join(scratch,'bundle'),emptyOutDir:false,copyPublicDir:false,
      cssCodeSplit:false,modulePreload:false,rolldownOptions:{input:'e2-table'}}});
  requireThat(paths.every(name=>hits[name]===sides[side].hits[name]),'pair-exact-file-load-count');
  const files=new Map();
  let js;
  const styles=[];
  for (const asset of [app].flat().flatMap(item=>item.output)) {
    const name='/'+asset.fileName;
    if (asset.type==='chunk' && asset.isEntry) js=name;
    if (name.endsWith('.css')) styles.push(name);
    files.set(name,Buffer.from(asset.type==='chunk'?asset.code:asset.source));
  }
  requireThat(js && styles.length,'fixture-bundle');
  const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'+
    styles.map(url=>'<link rel="stylesheet" href="'+url+'">').join('')+
    '</head><body><div id="root"></div><script type="module" src="'+js+'"></script></body></html>';
  files.set('/',Buffer.from(html));
  return {files,sha:hash(files.get(js)),side,source,projectionFiles:sides[side].files,hits};
}

// The negative control runs only after the full timed fixture and its actual
// 5000-row walk have finished. No event/input/extra layout read or browser
// polling during the measured window. These samples are context, not a
// counterfactual estimate of external CPU scheduling in that earlier window.
function loadSnapshot(){
  const load1=os.loadavg()[0],parallelism=os.availableParallelism();
  requireThat(Number.isFinite(load1)&&load1>=0&&Number.isSafeInteger(parallelism)&&parallelism>0,"pair-host-load-unavailable");
  return {load1,parallelism};
}
async function idleAnimationControl(page){
  try{
    return await bounded(4000,()=>page.evaluate(()=>new Promise(resolve=>{
      const root=document.getElementById("root");
      if(!root){resolve({state:"unavailable",reason:"root-unavailable"});return;}
      let mutations=0;
      const observer=new MutationObserver(rows=>{mutations+=rows.length;});
      observer.observe(root,{childList:true,subtree:true,attributes:true,characterData:true});
      const start=performance.now();
      requestAnimationFrame(()=>{
        const firstRafMs=performance.now()-start;
        requestAnimationFrame(()=>{
          const secondRafMs=performance.now()-start;
          mutations+=observer.takeRecords().length;
          observer.disconnect();
          resolve({state:"measured",firstRafMs,secondRafMs,mutations});
        });
      });
    })),"pair-idle-animation-control");
  }catch{return {state:"unavailable",reason:"bounded-control-unavailable"};}
}
export async function sftp(scratch,binary) {
  const bundles={};
  for(const side of ['A','B']){
    const isolated=path.join(scratch,'pair-'+side);
    fs.mkdirSync(isolated,{mode:0o700});
    bundles[side]=await measure('sftp.prepareBundle',{side},()=>bundle(isolated,side),
      r=>({entrySha256:r.sha,assets:r.files.size,side:r.side,source:r.source,projectionFiles:r.projectionFiles,hits:r.hits}),{limit:300000});
  }
  requireThat(bundles.A.sha!==bundles.B.sha,'pair-identical-entry');
  // All requests are fulfilled from memory. No socket or remote SFTP session is opened.
  const origin='http://127.0.0.1:18441';
  const serve=files=>(route,p)=>{
    if (p==='/api/v1/call' && route.request().postDataJSON()?.capability==='settings.get')
      return route.fulfill({json:{ok:true,data:{dateTime:{zone:'UTC'}}}});
    const body=files.get(p);
    if (!body) return route.fulfill({status:404,body:''});
    const contentType=p==='/'?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?
      'text/css':p.endsWith('.woff2')?'font/woff2':'application/octet-stream';
    return route.fulfill({contentType,body});
  };
  await withChromium(binary,async (browser,viewport)=>{
    // Same actual browser, same isolated context setup and independent bundle caches.
    // Common warm-up uses both real sides; neither warm-up is a timing sample.
    for(const side of ['A','B']){
      const {page,context,check}=await isolatedPage(browser,origin,serve(bundles[side].files),viewport);
      try{
        await bounded(45000,async()=>{
          await page.goto(origin,{waitUntil:'domcontentloaded',timeout:20000});
          await page.waitForFunction(()=>typeof window.showDirectory==='function',null,{timeout:20000});
          await page.evaluate(()=>document.fonts.ready.then(()=>true));
        },'sftp-setup');
        await page.evaluate(()=>window.showDirectory());
        await page.waitForFunction(()=>!!window.firstDirectoryFrame,null,{timeout:30000});
        const r=await page.evaluate(()=>window.firstDirectoryFrame);
        requireThat(r.count===5000&&r.visible&&r.firstIndex===0&&r.lastIndex===r.visibleRows-1,'first-screen-invalid');
        detail('pair.warmup',{side,ready:true,...check()});
      }finally{await cleanup('sftpContext',()=>context.close());}
    }
    let seq=0;
    for (let i=0;i<5;i++) for(const side of (i%2===0?['A','B']:['B','A'])) {
      const order=seq++;
      const {page,context,check}=await isolatedPage(browser,origin,serve(bundles[side].files),viewport);
      try {
        await measure('sftp.context',{i,side,order},()=>bounded(45000,async()=>{
          await page.goto(origin,{waitUntil:'domcontentloaded',timeout:20000});
          await page.waitForFunction(()=>typeof window.showDirectory==='function',null,{timeout:20000});
          await page.evaluate(()=>document.fonts.ready.then(()=>true));
        },'sftp-setup'),check);
        const hostBefore=loadSnapshot(),controllerBefore=process.cpuUsage();
        await measure('sftp.firstScreen',{i,side,order,entries:5000,columns:6,fixture:'remote-standard'},()=>bounded(35000,async()=>{
          await page.evaluate(()=>window.showDirectory());
          await page.waitForFunction(()=>!!window.firstDirectoryFrame,null,{timeout:30000});
          return page.evaluate(()=>window.firstDirectoryFrame);
        },'first-frame'),async r=>{
          detail('sftp.frame',{i,side,order,...r});
          requireThat(r.count===5000 && r.zone==='UTC' && r.visible && r.rows>0 && r.rows<=5000 &&
            r.firstIndex===0 && r.lastIndex===r.visibleRows-1 && r.frameMs>=r.commitMs,'first-screen-invalid');
          const result=await bounded(90000,()=>page.evaluate(()=>window.verifyDirectory()),'directory-verification');
          const {ranges,...summary}=result;
          detail('sftp.ranges',{i,side,order,...summary,ranges});
          requireThat(result.mounted>0 && result.mounted<=5000 && result.coverage===5000 && result.ordered &&
            result.firstVerified && result.middleVerified && result.lastVerified && result.backVerified &&
            ranges.every(r=>r.visible),'directory-incomplete');
          return {...r,...summary,...check()};
        },{metric:r=>r.frameMs,fatal:false,limit:35000});
        const hostAfter=loadSnapshot(),controllerCpu=process.cpuUsage(controllerBefore);
        const control=await idleAnimationControl(page);
        detail("pair.schedule-control",{i,side,order,hostBefore,hostAfter,controllerCpu,control});
      } finally { await cleanup('sftpContext',()=>context.close()); }
    }
  });
}
