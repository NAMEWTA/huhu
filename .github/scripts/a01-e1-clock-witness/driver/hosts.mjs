import { createCustody } from "./scoped-worker-custody.mjs";
import { randomUUID } from "node:crypto";
import { fork } from "node:child_process";
import { createRequire } from "node:module";
import { once } from "node:events";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { bounded, check, edited, failure, initial, marker, note, now, ProbeError, ps, sampleMemory, timeout, token, until, windowsTree } from "./common.mjs";

function createEnv(scratch) {
  const env = {};
  // Allowlist only. In particular, no real terminal socket, agent home, identity or OAuth flags.
  for (const k of ["SystemRoot","WINDIR","ComSpec","PATHEXT","PATH","ProgramFiles","ProgramFiles(x86)",
    "PROCESSOR_ARCHITECTURE","NUMBER_OF_PROCESSORS","LANG","LC_ALL","TZ"]) {
    if (process.env[k]) env[k] = process.env[k];
  }
  for (const [key,sub] of Object.entries({
    TMP:"tmp",TEMP:"tmp",TMPDIR:"tmp",HOME:"home",USERPROFILE:"home",APPDATA:"roaming",LOCALAPPDATA:"local",
    XDG_STATE_HOME:"state",XDG_CACHE_HOME:"cache",XDG_CONFIG_HOME:"config",XDG_DATA_HOME:"data",
    ANTIGRAVITY_CLI_HOME:"agy",CLAUDE_CONFIG_DIR:"claude",CODEX_HOME:"codex",PI_CODING_AGENT_DIR:"pi",
    PI_CODING_AGENT_SESSION_DIR:"pi/sessions",HUHU_STATE_DIR:"state/huhu",HUHU_DESKTOP_USER_DATA:"profile",
  })) {
    env[key] = path.join(scratch,sub);
    mkdirSync(env[key], {recursive:true});
  }
  env.HUHU_HOMECLI_ISOLATED_CORE = "1";
  env.HUHU_HOMECLI_HC_BIN = path.join(scratch, "no-hc");
  return env;
}
export function prepare(ctx) {
  const {root,row} = ctx;
  ctx.roots = [];
  ctx.members = new Map();
  ctx.ports = new Set();
  ctx.abort = new AbortController();
  row.processRoots = [];
  const tmp = path.join(import.meta.dirname,"scratch");
  mkdirSync(tmp,{recursive:true});
  check(!lstatSync(tmp).isSymbolicLink() && realpathSync.native(tmp)===path.join(realpathSync.native(import.meta.dirname),"scratch"),"scratch-base");
  const scratch = ctx.scratch = mkdtempSync(path.join(tmp,"case-"));
  ctx.scratchId = lstatSync(scratch,{bigint:true}).ino;
  row.fixtureId = path.basename(scratch);
  ctx.env = createEnv(scratch);
  ctx.pids = [];
  ctx.pw = createRequire(path.join(root,"package.json"))("@playwright/test");
  ctx.desktop = path.join(root,"apps/desktop");
  ctx.web = path.join(root,"apps/web/dist");
  ctx.env.HUHU_WEB_ASSETS_DIR = ctx.web;
  if (!row.notes) return;
  const vault = ctx.vault = path.join(scratch,"vault");
  const meta = path.join(vault,".huhu");
  mkdirSync(meta, {recursive:true});
  ctx.vaultId = "vault-" + randomUUID().replaceAll("-","").slice(0,12);
  const json = (file, value) => writeFileSync(file, JSON.stringify(value), {flag:"wx"});
  json(path.join(meta,"vault.json"),{kind:"huhu-vault",id:ctx.vaultId,name:"Calibration",description:"",
    formatVersion:1,createdAt:"2026-01-01T00:00:00.000Z"});
  if (ctx.host === "desktop") {
    json(path.join(ctx.env.HUHU_DESKTOP_USER_DATA,"last-vault.json"),{path:vault,vaultId:ctx.vaultId,readOnly:false});
  }
  const choices = row.plugins = {notes:true,tasks:true,automations:true,mcp:true,mail:false,homecli:false,
    safe:false,ledger:false,versioning:false,ssh:ctx.scenario === "active_terminal"};
  json(path.join(meta,"plugins.json"), {formatVersion:1,revision:1,
    overrides:Object.fromEntries(Object.entries(choices).map(([id,enabled]) => [id,{enabled}]))});
  json(path.join(meta,"settings.json"),{editor:{autosave:false}});
  writeFileSync(path.join(vault,note), initial,{flag:"wx"});
  const folders = Math.min(50,Math.ceil((row.notes-1)/50));
  row.folders = folders;
  for (let f=0, n=1; f<folders; f++) {
    const dir = path.join(vault,"目录"+String(f).padStart(2,"0"));
    mkdirSync(dir);
    for (; n<=Math.floor((row.notes-1)*(f+1)/folders); n++) {
      writeFileSync(path.join(dir,"笔记"+String(n).padStart(5,"0")+".md"),
        "---\ntags: [baseline, group-"+(f%5)+"]\n---\n# 笔记 "+n+"\n\n性能基线测试正文内容 alpha beta 知识库样本 "+n+"。\n",
        {flag:"wx"});
    }
  }
}

function local(url) {
  const u = new URL(url);
  return u.protocol === "http:" && u.hostname === "127.0.0.1" && !!u.port && !u.username && !u.password;
}
function privateEndpoint(ctx,baseUrl,key) {
  check(local(baseUrl) && typeof key === "string" && key.length > 0, "unexpected-private-endpoint");
  ctx.ports.add(Number(new URL(baseUrl).port));
  return async (capability, input={}) => {
    ctx.abort.signal.throwIfAborted();
    const id = randomUUID();
    const result = await fetch(new URL("/api/v1/call",baseUrl), {
      method:"POST",redirect:"error",signal:AbortSignal.any([ctx.abort.signal,AbortSignal.timeout(60_000)]),
      headers:{authorization:"Bearer "+key,"content-type":"application/json"},
      body:JSON.stringify({capability,input,requestId:id,idempotencyKey:id}),
    });
    const data = await result.json();
    check(result.ok && data.ok === true, capability+"-rejected");
    return data.data;
  };
}

// Save the actual ChildProcess while the Playwright dispatcher still exists. Exit can
// precede resolution of close(), so attach the listener here and check both fields.
function remember(ctx,kind,proc) {
  check(proc && Number.isSafeInteger(proc.pid) && proc.pid>0,"no-"+kind+"-handle");
  const evidence = {kind,pid:proc.pid,exited:false};
  const root = {proc,evidence};
  ctx.roots.push(root);
  ctx.pids.push(proc.pid);
  ctx.row.processRoots.push(evidence);
  const record = ()=>{
    Object.assign(evidence,{exited:true,code:proc.exitCode,signal:proc.signalCode,
      premature:!root.shutdown});
  };
  root.exit = new Promise(resolve=>{
    if (proc.exitCode!==null || proc.signalCode) {record();resolve();}
    else proc.once("exit",()=>{record();resolve();});
  });
  proc.on("error",()=>{evidence.error=true;});
  check(!evidence.exited,kind+"-early-exit");
  return root;
}

function networkGuard(req) {
  const u = new URL(req);
  if (/^https?:$/.test(u.protocol)) return local(req);
  if (/^wss?:$/.test(u.protocol)) return u.protocol==="ws:" && u.hostname==="127.0.0.1" && !!u.port;
  return ["about:","data:","blob:","huhu-app:","devtools:"].includes(u.protocol);
}

// Use the built engine IPC entry as a child, without a second hidden workbench renderer.
async function startWeb(ctx) {
  const {pw,desktop,env,vault,root} = ctx;
  ctx.row.stage = "engine-ipc";
  const child = fork(path.join(desktop,"out/main/engine.js"),["--vault",vault], {
    env,cwd:root,execArgv:[],windowsHide:true,stdio:["ignore","ignore","ignore","ipc"],
  });
  const engineExit = remember(ctx,"engine",child).exit;
  child.on("error", () => { ctx.row.engineProcessError = true; });
  const ready = await bounded(Promise.race([
    once(child,"message").then(([msg])=>msg),
    engineExit.then(()=>{throw new ProbeError("engine-exit-before-ready");}),
  ]),timeout,"engine-ready");
  check(ready?.type === "ready" && ready.vaultId === ctx.vaultId, "engine-identity");
  ctx.admin = privateEndpoint(ctx,"http://127.0.0.1:"+ready.port,ready.rendererToken);
  ctx.row.stage = "loopback-session";
  const host = await ctx.admin("host.configure",{enabled:true,bind:"127.0.0.1",port:0});
  check(host.state === "running" && host.bind === "127.0.0.1" && Number.isInteger(host.port),"listener");
  ctx.ports.add(host.port);
  ctx.origin = "http://127.0.0.1:"+host.port;
  ctx.eventOrigin=ctx.origin.replace(/^http/,"ws");
  check(host.addresses.some(a=>new URL(a.url).origin === ctx.origin) || host.publicOrigin === ctx.origin,"unexpected-public-origin");
  const {token:key} = await ctx.admin("access.keys.create",{name:"Calibration",purpose:"web"});
  check(key && local(ctx.origin), "no-web-key");
  ctx.row.stage = "headless-chromium";
  ctx.abort.signal.throwIfAborted();
  ctx.launchPending = true;
  if(ctx.suite==="assets"&&ctx.scenario==="notes"&&ctx.mode==="diagnostic"){
    if(process.env.DEBUG||process.env.PWDEBUG||process.env.DEBUG_FILE)throw new ProbeError("nonprivate-logger-boundary");
    ctx.nativeCustody=createCustody({origin:ctx.origin,webDir:ctx.web,documentName:note});
  }
  ctx.server = await pw.chromium.launchServer({headless:true,env,timeout,host:"127.0.0.1",...(ctx.nativeCustody?{logger:ctx.nativeCustody.logger}:{}),
    args:["--disable-background-networking","--disable-component-update","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost"]});
  remember(ctx,"chromium",ctx.server.process());
  ctx.launchPending = false;
  ctx.ports.add(Number(new URL(ctx.server.wsEndpoint()).port));
  ctx.abort.signal.throwIfAborted();
  const browser = ctx.browser = await pw.chromium.connect(ctx.server.wsEndpoint());
  const context = await browser.newContext({viewport:{width:1280,height:800},locale:"zh-CN",serviceWorkers:"block"});
  if (ctx.scenario === "login") ctx.key = key;
  else {
    const session = await context.request.post(ctx.origin+"/api/v1/session",
      {headers:{origin:ctx.origin,authorization:"Bearer "+key},maxRedirects:0,timeout:15_000});
    check(session.status() === 204, "session-cookie");
    await session.dispose();
  }
  ctx.page = await context.newPage();
  ctx.call = (name, input) => pageCall(ctx,name,input);
  ctx.row.runtime = {chromium:browser.version()};
}
export async function pageCall(ctx,capability,input={}) {
  const result = await ctx.page.evaluate(async ({capability,input,origin})=>{
    const id = crypto.randomUUID();
    const response = await fetch(origin+"/api/v1/call", {
      method:"POST",credentials:"same-origin",redirect:"error",headers:{"content-type":"application/json"},
      signal:AbortSignal.timeout(60_000),body:JSON.stringify({capability,input,requestId:id,idempotencyKey:id}),
    });
    return response.json();
  }, {capability,input,origin:ctx.origin});
  check(result?.ok === true,capability+"-rejected");
  return result.data;
}
export async function start(ctx) {
  const {pw,env,root,desktop,row} = ctx;
  if (ctx.host === "web") await startWeb(ctx);
  else {
    row.stage = "desktop-launch";
    const executablePath = createRequire(path.join(desktop,"package.json"))("electron");
    const args = [desktop,"--no-sandbox","--user-data-dir="+env.HUHU_DESKTOP_USER_DATA,
      "--disable-background-networking","--disable-component-update","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost"];
    ctx.launchPending = true;
    ctx.start = now();
    ctx.app = await pw._electron.launch({args,executablePath,env,cwd:root,timeout});
    remember(ctx,"desktop",ctx.app.process());
    ctx.launchPending = false;
    if (ctx.suite==="cold") ctx.stopMemory = sampleMemory(ctx,ctx.start);
    ctx.page = await ctx.app.firstWindow({timeout});
    ctx.endpoint = async ()=>{
      // Supervisor may not exist yet on a cold auto-restore. Do not wait for Home UI.
      await ctx.page.waitForFunction(async()=>window.huhuHost && (await window.huhuHost.engineState())==="ready",
        undefined,{polling:50,timeout});
      const ep = await ctx.page.evaluate(()=>window.huhuHost.engine());
      check(ep?.vaultId === ctx.vaultId && ep.host?.kind === "desktop","wrong-vault");
      ctx.admin = privateEndpoint(ctx,ep.baseUrl,ep.host.token);
      ctx.eventOrigin=new URL(ep.baseUrl).origin.replace(/^http/,"ws");
      row.endpointObservedMs ??= now()-ctx.start;
      return ctx.admin;
    };
    ctx.call = async (capability,input) => {
      const endpoint = ctx.admin ?? await (ctx.connecting ??= ctx.endpoint());
      return endpoint(capability,input);
    };
  }
  ctx.page.setDefaultTimeout(20_000);
  ctx.page.setDefaultNavigationTimeout(timeout);
  ctx.page.on("pageerror",()=>{ row.pageErrors++; });
  ctx.page.on("crash",()=>{ row.crash = true; });
  // DNS restrictions are launch arguments. Guard subsequent page HTTP and observe WS.
  // This cannot certify pre-attach navigation or an OS-wide egress policy.
  row.networkScope = "page after attachment; no whole-tree egress proof";
  ctx.page.on("websocket",ws=>{ if (!networkGuard(ws.url())) row.nonLoopbackRequests++; });
  ctx.page.on("request",req=>{ if (!networkGuard(req.url())) row.nonLoopbackRequests++; });
  await ctx.page.route(/^https?:\/\/(?!127\.0\.0\.1:\d+\/)/i,route=>{
    row.blockedExternal = true;
    return route.abort("blockedbyclient").catch(()=>{});
  });
}
export async function navigate(ctx) {
  const response = await ctx.page.goto(ctx.origin+(ctx.scenario==="notes" ? "/notes/"+note : "/"),{waitUntil:"domcontentloaded"});
  check(response?.ok() && new URL(ctx.page.url()).origin === ctx.origin,"entry-navigation");
  check(!await ctx.page.evaluate(()=>"huhuHost" in window),"desktop-bridge-in-web");
}
export async function ready(ctx, module="home") {
  const {page} = ctx;
  await page.waitForFunction(id=>{
    const el = document.querySelector('[data-testid="'+id+'-module"]');
    return el?.getClientRects().length && document.querySelector('[data-testid="engine-state"]')?.textContent === "引擎就绪" &&
      !!document.querySelector('[data-testid="rail-module-notes"]:enabled');
  }, module, {timeout});
}
export async function checkVault(ctx) {
  const info = await ctx.call("vault.info",{includeVersions:true});
  check(info.id === ctx.vaultId && info.readOnly === false && !!info.indexGeneration, "wrong-vault-or-index");
  return info;
}
export async function verifyPlugins(ctx) {
  const list = await ctx.call("plugins.list");
  const choices = ctx.row.plugins;
  ctx.row.pluginCheck = Object.keys(choices).map(id=>{
    const p = list.find(q=>q.id===id);
    return {id,desired:p?.desiredEnabled,runtime:p?.runtimeState};
  });
  check(ctx.row.pluginCheck.every(p=>p.desired === choices[p.id] &&
    (p.desired ? ["active","inactive"].includes(p.runtime) : p.runtime === "inactive")), "plugin-selection");
}
const targetDoc = page=>page.getByTestId("note-document").filter({
  has:page.locator('[data-testid="note-toolbar"] .notes-filename[title="'+note+'"]'),
});
const saveButton = page=>targetDoc(page).getByTestId("note-save");
const saveState = (page,state)=>targetDoc(page).locator('.notes-document-status [data-save-state="'+state+'"]');
export const editor = page => targetDoc(page).locator('[data-testid="markdown-editor"] .ProseMirror[contenteditable="true"]:visible');
export async function openNote(ctx) {
  const {page,row} = ctx;
  await page.getByTestId("rail-module-notes").click();
  await page.getByTestId("notes-section-all").click({timeout});
  const tree = page.getByTestId("notes-resource-tree");
  const file = tree.locator('[data-item-type="file"][data-item-path="'+note+'"]');
  // tests/e2e/perf.spec.ts uses the same 50-folder fixture. Keep the real tree
  // navigation even if the root note is outside the initial virtual viewport.
  const scroll = tree.locator("[data-file-tree-virtualized-scroll]");
  row.tree = {scrolls:0};
  await until(async()=>{
    if (await file.count()) return true;
    if (await scroll.count()) {
      await scroll.evaluate(el=>{el.scrollTop=el.scrollHeight;});
      row.tree.scrolls++;
    }
    return false;
  },timeout,"virtual-tree-note",200);
  await file.click({timeout});
  await editorReady(page);
  row.tree.targetOpened = true;
}
export async function editorReady(page) {
  await editor(page).filter({hasText:token}).waitFor({timeout});
  await saveButton(page).waitFor({timeout});
}
export async function verifyDraft(ctx) {
  const {page}=ctx;
  const matches = await editor(page).textContent()===ctx.originalView+marker;
  check(matches && await saveState(page,"dirty").count()===1 && await saveButton(page).isEnabled(),"wrong-draft");
}
export async function typeEdit(ctx,metrics={}) {
  const {page} = ctx;
  const before = await ctx.call("notes.read",{path:note});
  check(before.path === note && before.text === initial && before.version,"initial-read");
  const edit = editor(page);
  ctx.originalView = await edit.textContent();
  check(ctx.originalView && !ctx.originalView.includes(marker),"non-pristine-editor");
  await edit.click();
  await page.keyboard.press("Control+End");
  check(await edit.evaluate((el,tail)=>{
    const sel = document.getSelection();
    if (!sel?.isCollapsed || !el.contains(sel.anchorNode)) return false;
    const range = document.createRange();
    range.selectNodeContents(el);
    range.setEnd(sel.anchorNode,sel.anchorOffset);
    return range.toString().endsWith(tail) && el.textContent.endsWith(tail);
  },initial.split("\n").at(-2)),"caret-not-at-end");
  const start = now();
  if (ctx.start) metrics.inputFromLaunchMs = start-ctx.start;
  await page.keyboard.insertText(marker);
  await Promise.all([
    edit.filter({hasText:edited.split("\n").at(-2)}).waitFor().then(()=>{metrics.inputToTextMs=now()-start;}),
    saveState(page,"dirty").waitFor({state:"attached"}).then(()=>{metrics.inputToDirtyMs=now()-start;}),
  ]);
  await verifyDraft(ctx);
  ctx.before = before;
}
export function requestCapability(req) {
  try {
    if (new URL(req.url()).pathname !== "/api/v1/call") return;
    const name = req.postDataJSON()?.capability;
    if (/^[a-zA-Z][a-zA-Z0-9._-]{1,100}$/.test(name)) return name;
  } catch { /* a non-JSON request is counted separately */ }
}
export async function saveAndRead(ctx) {
  const {page,before} = ctx;
  const proof=ctx.row.saveProof={attempts:0};
  const track=req=>{
    if (requestCapability(req)!=="notes.save") return;
    proof.attempts++;
    const input=req.postDataJSON()?.input;
    proof.target=input?.path===note;
    proof.sameBase=input?.expectedVersion===before.version;
    proof.exactText=input?.text===edited;
  };
  page.on("request",track);
  let read;
  try {
    const [res] = await Promise.all([
      page.waitForResponse(r=>requestCapability(r.request())==="notes.save",{timeout}),
      saveButton(page).click(),
    ]);
    const saved=await res.json();
    check(proof.attempts===1 && proof.target && proof.sameBase && proof.exactText,"save-input");
    check(res.ok() && saved.ok===true && saved.data?.version && saved.data.version!==before.version,"save-result");
    proof.acknowledged=true;
    read=await ctx.call("notes.read",{path:note});
    check(read.path===note && read.text===edited && read.version===saved.data.version &&
      readFileSync(path.join(ctx.vault,note),"utf8")===edited,"save-readback");
    check(proof.attempts===1,"duplicate-save");
  } catch (error) {
    // Reconcile only by the original path and version. This never retries a write
    // or converts missing acknowledgement into a successful timed save.
    if (proof.attempts && !proof.acknowledged && !ctx.abort.signal.aborted) {
      try {
        const current=await ctx.call("notes.read",{path:note});
        proof.unconfirmedRead={samePath:current.path===note,changed:current.version!==before.version,
          exact:current.text===edited,diskMatches:readFileSync(path.join(ctx.vault,note),"utf8")===current.text};
      } catch { proof.unconfirmedRead=null; }
    }
    throw error;
  } finally { page.off("request",track); }
  ctx.savedVersion = read.version;
  ctx.row.saved = {versionChanged:true,requestReadDiskEqual:true};
  await saveState(page,"saved").waitFor({state:"attached"});
}

async function verifyStopped(ctx) {
  const evidence = ctx.row.cleanup;
  if (process.platform==="win32" && ctx.members.size) {
    const observed = [...ctx.members.values()];
    evidence.observed = observed;
    await until(async()=>{
      const remaining = await windowsTree(ctx.pids,observed);
      evidence.remaining = remaining.members;
      return !remaining.processes;
    },10_000,"descendants",250);
  }
  if (ctx.ports.size) {
    const ports = [...ctx.ports];
    check(ports.every(v=>Number.isSafeInteger(v) && v>0 && v<=65535),"listener-port");
    evidence.listenersChecked = ports.length;
    if (process.platform==="win32") {
      const listeners = await ps("$ports=@("+ports.join(",")+");"+
        "@([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object { $_.Port -in $ports }).Count");
      check(listeners==="0","listener-still-open");
    } else {
      const {createServer} = await import("node:net");
      for (const port of ports) {
        const probe = createServer();
        await new Promise((resolve,reject)=>probe.once("error",reject).listen(port,"127.0.0.1",()=>probe.close(resolve)));
      }
    }
  }
}

export async function dispose(ctx) {
  ctx.nativeCustody?.close();
  ctx.abort?.abort();
  const errors = ctx.row.cleanupErrors = [];
  const cleanup = ctx.row.cleanup = {treeCoverage:process.platform==="win32"?"observed PID and creation time":"root handles only"};
  async function attempt(step,fn,ms=25_000) {
    try { await bounded(Promise.resolve().then(fn),ms,step); }
    catch (e) { errors.push({step,...failure(e)}); }
  }
  if (ctx.row.deadlineExceeded) errors.push({step:"deadline",reason:"in-flight-work-unconfirmed"});
  if (ctx.launchPending) errors.push({step:"launch",reason:"unverified-root"});
  if (ctx.stopMemory) await attempt("memory-stop",ctx.stopMemory);
  if (process.platform==="win32" && ctx.pids?.length) await attempt("tree-before-close",async()=>{
    const tree = await windowsTree(ctx.pids);
    check(ctx.roots.every(r=>!r.evidence.exited && tree.members.some(m=>m.pid===r.proc.pid)),"root-missing-before-close");
    for (const m of tree.members) ctx.members.set(m.pid,m);
  });
  if (ctx.browser) await attempt("web-disconnect",()=>ctx.browser.close());
  for (const root of [...(ctx.roots ?? [])].reverse()) {
    const {proc,exit,evidence} = root;
    const name = evidence.kind;
    root.shutdown = true;
    if (!evidence.exited) await attempt(name+"-close",async()=>{
      if (name==="desktop") await ctx.app.close();
      else if (name==="chromium") await ctx.server.close();
      else {
        check(proc.connected,"engine-ipc-disconnected");
        await new Promise((resolve,reject)=>proc.send({type:"shutdown"},e=>e?reject(e):resolve()));
      }
      await exit;
    });
    if (!evidence.exited && proc.exitCode===null && !proc.signalCode && !proc.killed) {
      evidence.forced = true;
      await attempt(name+"-terminate",async()=>{
        // Only the original, still-live ChildProcess handle. No taskkill or PID lookup.
        check(proc.kill(),"kill-rejected");
        await exit;
      },8000);
    }
    if (!evidence.exited || evidence.code!==0 || evidence.signal || evidence.error || evidence.premature || evidence.forced)
      errors.push({step:name+"-exit",reason:"abnormal-or-unconfirmed"});
  }
  if (ctx.fixtureStop) await attempt("fixture-close",ctx.fixtureStop);
  if (ctx.ports) await attempt("tree-and-listeners",()=>verifyStopped(ctx),35_000);
  if (ctx.scratch && !errors.length) await attempt("scratch-remove",async()=>{
    const base = path.join(import.meta.dirname,"scratch");
    const stat = lstatSync(ctx.scratch,{bigint:true});
    check(path.dirname(ctx.scratch)===base && /^case-[\w-]{6}$/.test(path.basename(ctx.scratch)) &&
      stat.isDirectory() && !stat.isSymbolicLink() && stat.ino===ctx.scratchId &&
      realpathSync.native(ctx.scratch)===path.join(realpathSync.native(import.meta.dirname),"scratch",ctx.row.fixtureId),
      "scratch-boundary");
    rmSync(ctx.scratch,{recursive:true,maxRetries:6,retryDelay:300});
    cleanup.removed = true;
  });
  check(!errors.length,"cleanup-incomplete");
}
