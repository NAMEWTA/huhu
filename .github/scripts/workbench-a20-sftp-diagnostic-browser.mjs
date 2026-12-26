import path from 'node:path';
import fs from 'node:fs';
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

async function bundle(scratch) {
  const root=process.cwd();
  const {build}=await load('apps/web/node_modules/vite/dist/node/index.js');
  const {workbenchViteOptions}=await load('scripts/workbench-vite-options.ts');
  const options=workbenchViteOptions(root);
  const virtual=path.resolve('apps/web/src/e2-file-table.mjs').replaceAll('\\','/');
  const entry=fs.readFileSync(path.join(import.meta.dirname,'sftp-entry.mjs'),'utf8');
  const app=await build({...options,root:path.resolve('apps/web'),configFile:false,publicDir:false,
    envDir:false,cacheDir:path.join(scratch,'vite-cache'),logLevel:'silent',
    plugins:[{name:'e2-table-entry',enforce:'pre',resolveId:id=>id==='e2-table'?virtual:null,
      load:id=>id===virtual?entry:null},...options.plugins],
    build:{write:false,outDir:path.join(scratch,'bundle'),emptyOutDir:false,copyPublicDir:false,
      cssCodeSplit:false,modulePreload:false,rolldownOptions:{input:'e2-table'}}});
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
  return {files,sha:hash(files.get(js))};
}

export async function sftp(scratch,binary) {
  const {files}=await measure('sftp.prepareBundle',{},()=>bundle(scratch),
    r=>({entrySha256:r.sha,assets:r.files.size}),{limit:300000});
  // All requests are fulfilled from memory. No socket or remote SFTP session is opened.
  const origin='http://127.0.0.1:18441';
  const serve=(route,p)=>{
    if (p==='/api/v1/call' && route.request().postDataJSON()?.capability==='settings.get')
      return route.fulfill({json:{ok:true,data:{dateTime:{zone:'UTC'}}}});
    const body=files.get(p);
    if (!body) return route.fulfill({status:404,body:''});
    const contentType=p==='/'?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?
      'text/css':p.endsWith('.woff2')?'font/woff2':'application/octet-stream';
    return route.fulfill({contentType,body});
  };
  await withChromium(binary,async (browser,viewport)=>{
    for (let i=0;i<5;i++) {
      const {page,context,check}=await isolatedPage(browser,origin,serve,viewport);
      try {
        await measure('sftp.context',{i},()=>bounded(45000,async()=>{
          await page.goto(origin,{waitUntil:'domcontentloaded',timeout:20000});
          await page.waitForFunction(()=>typeof window.showDirectory==='function',null,{timeout:20000});
          await page.evaluate(()=>document.fonts.ready.then(()=>true));
        },'sftp-setup'),check);
        await measure('sftp.firstScreen',{i,entries:5000,columns:6,fixture:'remote-standard'},()=>bounded(35000,async()=>{
          await page.evaluate(()=>window.showDirectory());
          await page.waitForFunction(()=>!!window.firstDirectoryFrame,null,{timeout:30000});
          return page.evaluate(()=>window.firstDirectoryFrame);
        },'first-frame'),async r=>{
          detail('sftp.frame',{i,...r});
          requireThat(r.count===5000 && r.zone==='UTC' && r.visible && r.rows>0 && r.rows<=5000 &&
            r.firstIndex===0 && r.lastIndex===r.visibleRows-1 && r.frameMs>=r.commitMs,'first-screen-invalid');
          const result=await bounded(90000,()=>page.evaluate(()=>window.verifyDirectory()),'directory-verification');
          const {ranges,...summary}=result;
          detail('sftp.ranges',{i,...summary,ranges});
          requireThat(result.mounted>0 && result.mounted<=5000 && result.coverage===5000 && result.ordered &&
            result.firstVerified && result.middleVerified && result.lastVerified && result.backVerified &&
            ranges.every(r=>r.visible),'directory-incomplete');
          // This diagnostic is deliberately separate from the original threshold evidence.
          // Missing observations never turn an original failure into a success.
          const observation=await page.evaluate(()=>window.a20DirectoryObservation??null);
          if(observation?.protocol===1) detail('sftp.segment-observation',{i,observation});
          return {...r,...summary,...check()};
        },{metric:r=>r.frameMs,fatal:false,limit:35000});
      } finally { await cleanup('sftpContext',()=>context.close()); }
    }
  });
}
