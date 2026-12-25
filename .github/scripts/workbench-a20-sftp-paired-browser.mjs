import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const sides={
  "A": {
    "source": "dfb20e2daebadabe0df26011e07da2b1de31744d",
    "hookSha256": "774fda2d6ff7ea26fb31d7a4404401a3a525fabe62f07a42d69d1e4ddc7c8503"
  },
  "B": {
    "source": "595944e228a0abdfc7c0055566fc874cc748d103",
    "hookSha256": "bfbb42f39b53f91a94f9628953d088749953365fbc26f5abe6673542ee6953be"
  }
};
const hook="plugins/ssh/src/ui/file-table-window.ts";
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
  const target=path.join(root,hook);
  requireThat(fs.realpathSync.native(target)===target,'pair-hook-identity');
  const {source,hookSha256}=sides[side];
  const bytes=execFileSync('git',['show',source+':'+hook],{cwd:root,timeout:15000,maxBuffer:1048576,stdio:['ignore','pipe','pipe']});
  requireThat(hash(bytes)===hookSha256 && hash(fs.readFileSync(target))===sides.B.hookSha256,'pair-hook-digest');
  let hits=0;
  const virtual=path.resolve('apps/web/src/e2-file-table.mjs').replaceAll('\\','/');
  const entry=fs.readFileSync(path.join(import.meta.dirname,'sftp-entry.mjs'),'utf8');
  const app=await build({...options,root:path.resolve('apps/web'),configFile:false,publicDir:false,
    envDir:false,cacheDir:path.join(scratch,'vite-cache'),logLevel:'silent',
    plugins:[{name:'e2-pair-exact-hook',enforce:'pre',load(id){if(id!==target)return null;hits++;return bytes.toString('utf8');}},{name:'e2-table-entry',enforce:'pre',resolveId:id=>id==='e2-table'?virtual:null,
      load:id=>id===virtual?entry:null},...options.plugins],
    build:{write:false,outDir:path.join(scratch,'bundle'),emptyOutDir:false,copyPublicDir:false,
      cssCodeSplit:false,modulePreload:false,rolldownOptions:{input:'e2-table'}}});
  requireThat(hits===1,'pair-hook-load-count');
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
  return {files,sha:hash(files.get(js)),side,source,hookSha256,hits};
}

export async function sftp(scratch,binary) {
  const bundles={};
  for(const side of ['A','B']){
    const isolated=path.join(scratch,'pair-'+side);
    fs.mkdirSync(isolated,{mode:0o700});
    bundles[side]=await measure('sftp.prepareBundle',{side},()=>bundle(isolated,side),
      r=>({entrySha256:r.sha,assets:r.files.size,side:r.side,source:r.source,hookSha256:r.hookSha256,hits:r.hits}),{limit:300000});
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
      } finally { await cleanup('sftpContext',()=>context.close()); }
    }
  });
}
