// Exact lock-bound Electron runtime for disposable hosted A19/B05 Linux QA.
// Resolving metadata never imports electron/index.js (which may download).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";

const VERSION = "44.9.1", PLAYWRIGHT = "1.65.0";
const ARCHIVE = "electron-v44.9.1-linux-x64.zip";
const CACHE_KEY = "7026fc0e9c42525aa693058e1c6bd07f20c05b97c0aa09df8baabeb3fdd1f7c8";
const ARCHIVE_SHA = "994bc3664cc3ac55b50c21a58d345cf8322003d37f5439a81801e3267e6145e2";
const SOURCE = {
  "package.json":"e0a1c5d47a5ceb706f6ba03c6a2a513bc7f4d113f87fac28d4618050eda6d3ee",
  "index.js":"331e1e14d5f00ccbc61af0df6af6767ebabd48cf2f05d38d3d3345b20f8ce3f9",
  "install.js":"3b9e0c3c9070edbdb732dc05ed23c6f1c6b7a404bd623033a2f0b71052534e93",
  "cli.js":"186a8ffa8cfea268bfef39569a145f8122d662db1ac4c022f3ef60bb4c894cc5",
  "checksums.json":"33a99288d18e64500fcecf3769520f89a68cdf63fdba63d09087d859718dd834",
};
const REF = "refs/heads/qa/workbench-delivery-a19-b05-native-linux-r5-20261225";
const digest = (value) => createHash("sha256").update(value).digest("hex");
const state = (kind, reason) => ({ kind, reason });
const reject = (reason) => Object.assign(new Error(reason), { runtimeReason: reason });
const under = (root, file) => file.startsWith(root + path.sep);
const missing = (error) => error?.code === "ENOENT" || error?.code === "MODULE_NOT_FOUND";
function canonDirectory(file) {
  if (fs.realpathSync.native(file) !== file || !fs.lstatSync(file).isDirectory()) throw reject("noncanonical-directory");
}
function exactFile(file) {
  const stat=fs.lstatSync(file,{bigint:true});
  if (!stat.isFile() || fs.realpathSync.native(file)!==file || stat.size<=0n) throw reject("noncanonical-or-empty-file");
  return stat;
}
const fingerprint = (s) => digest([s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].map(String).join(":"));
function metadata(product, owner, name, version, role) {
  const rootModules=path.join(product,"node_modules"), request=name+"/package.json";
  // Match direct installed dependency and resolution; never ancestor fallback.
  let direct,resolved;
  try {
    direct=fs.realpathSync.native(path.join(owner,"node_modules",request));
    resolved=fs.realpathSync.native(createRequire(path.join(owner,"package.json")).resolve(request));
  } catch(err) {
    throw reject((missing(err)?"missing-":"unreadable-")+role);
  }
  try {
    if(direct!==resolved||!under(rootModules,direct)||
      JSON.parse(fs.readFileSync(direct,"utf8")).version!==version)throw Error();
    exactFile(direct);
  } catch { throw reject("wrong-owner-or-version-"+role); }
  return path.dirname(direct);
}
function resolvePackages(product) {
  canonDirectory(product);
  try{canonDirectory(path.join(product,"node_modules"));}catch(error){if(missing(error))throw reject("missing-product-dependencies");throw error;}
  const electron=metadata(product,product,"electron",VERSION,"root-electron");
  if(metadata(product,path.join(product,"apps/desktop"),"electron",VERSION,"desktop-electron")!==electron)
    throw reject("different-electron-installations");
  metadata(product,product,"@playwright/test",PLAYWRIGHT,"playwright");
  for(const [file,sha] of Object.entries(SOURCE)){
    const target=path.join(electron,file);
    try{exactFile(target);if(digest(fs.readFileSync(target))!==sha)throw Error();}
    catch{throw reject("official-package-source-differs");}
  }
  const checksums=JSON.parse(fs.readFileSync(path.join(electron,"checksums.json"),"utf8"));
  if(checksums[ARCHIVE]!==ARCHIVE_SHA)throw reject("official-archive-checksum-differs");
  return electron;
}
function marker(file,expected,role) {
  try {
    exactFile(file);
    if(!expected.includes(fs.readFileSync(file,"utf8")))throw reject("wrong-"+role);
  }catch(error){if(missing(error))throw reject("missing-"+role);throw reject(error.runtimeReason??"unreadable-"+role);}
}
const installable = new Set(["missing-path-marker","missing-version-marker","missing-executable","missing-dist"]);
// No paths, error stacks, env values or installer output in public results.
// A positive read-only inspection is not a real install or GUI receipt.
export function inspectNativeRuntime(product) {
  try {
    const electron=resolvePackages(product),dest=path.join(electron,"dist");
    let stat;const absent=[];
    const check=(fn)=>{try{return fn();}catch(error){if(installable.has(error.runtimeReason)){absent.push(error.runtimeReason);return;}throw error;}};
    check(()=>marker(path.join(electron,"path.txt"),["electron"],"path-marker"));
    const directory=check(()=>{try{canonDirectory(dest);return true;}catch(error){if(missing(error))throw reject("missing-dist");throw error;}});
    if(directory){
      check(()=>marker(path.join(dest,"version"),[VERSION,"v"+VERSION],"version-marker"));
      stat=check(()=>{try{return exactFile(path.join(dest,"electron"));}catch(error){if(missing(error))throw reject("missing-executable");throw error;}});
      if(stat)try{fs.accessSync(path.join(dest,"electron"),fs.constants.X_OK);}catch{throw reject("not-executable");}
    }
    if(absent.length)throw reject(absent[0]);
    if(stat.size>BigInt(Number.MAX_SAFE_INTEGER))throw reject("invalid-executable-size");
    return {kind:"ready",electron:VERSION,playwright:PLAYWRIGHT,executableBytes:Number(stat.size),identity:fingerprint(stat)};
  }catch(error){
    const reason=error.runtimeReason??"runtime-inspection-unverified";
    return state(installable.has(reason)?"missing-runtime":reason.startsWith("missing-")?"missing-dependency":"invalid",reason);
  }
}
export function checkEnvironment(env) {
  const forbidden=new Set(["electronoverridedistpath","electroninstallplatform","electroninstallarch",
    "npmconfigplatform","npmconfigarch","electronuseremotechecksums","npmconfigelectronuseremotechecksums",
    "electronrunasnode","forcenocache"]);
  const mirrorNames=["mirror","nightlymirror","customdir","customfilename","customversion"];
  for(const [key,value] of Object.entries(env)){
    if(value===undefined||value==="")continue;
    const normal=key.toLowerCase().replaceAll("_","");
    if(forbidden.has(normal)||mirrorNames.some(n=>["electron","npmconfigelectron","npmpackageconfigelectron"].some(p=>normal===p+n)))
      throw reject("runtime-config-override");
  }
}
const equal = (a,b) => JSON.stringify(a)===JSON.stringify(b);
async function fileHash(file) {
  const before=exactFile(file), hash=createHash("sha256");
  for await(const bytes of fs.createReadStream(file))hash.update(bytes);
  if(fingerprint(before)!==fingerprint(exactFile(file)))throw reject("file-changed-during-hash");
  return hash.digest("hex");
}
async function runOwned(file,args,options) {
  const child=spawn(file,args,{cwd:options.cwd,env:options.env,stdio:options.stdio});
  const result=new Promise(resolve=>{
    child.once("error",()=>resolve({code:null,signal:"spawn-error"}));
    child.once("close",(code,signal)=>resolve({code,signal}));
  });
  const hash=createHash("sha256");let bytes=0,output="";
  if(options.capture)for await(const chunk of child.stdout){
    bytes+=chunk.length;
    if(options.capture==="hash")hash.update(chunk);
    else if(bytes<=256)output+=chunk.toString("utf8");
  }
  const status=await result;
  return {...status,bytes,...(options.capture==="hash"?{sha256:hash.digest("hex")}:{output})};
}
function exactContext(env) {
  if(process.platform!=="linux"||process.arch!=="x64"||env.GITHUB_ACTIONS!=="true"||
    env.GITHUB_EVENT_NAME!=="push"||env.GITHUB_REF!==REF||env.RUNNER_ENVIRONMENT!=="github-hosted"||
    env.RUNNER_OS!=="Linux"||env.RUNNER_ARCH!=="X64"||env.HUHU_ADMISSION_RUNNER_LABEL!=="ubuntu-22.04"||
    !/^\d+$/.test(env.GITHUB_RUN_ID??"")||!/^\d+$/.test(env.GITHUB_RUN_ATTEMPT??""))
    throw reject("unexpected-hosted-install-context");
  const base=fs.realpathSync.native(env.RUNNER_TEMP),own=path.join(base,"h9g-"+env.GITHUB_RUN_ID+"-"+env.GITHUB_RUN_ATTEMPT);
  const product=path.join(own,"product"),cache=path.join(own,"electron-cache"),home=path.join(own,"electron-home");
  const receipt=path.join(own,"electron-runtime.json");
  if(env.HUHU_QA_REPORT_DIR!==own||env.HUHU_QA_PRODUCT_DIR!==product||process.cwd()!==product||
    env.electron_config_cache!==cache||env.HUHU_QA_RUNTIME_RECEIPT!==receipt||
    env.HUHU_QA_RUNTIME_SHA!=="c0b86639ea701726839359caa319d809b90824a1"||
    env.HUHU_QA_SUPERVISOR_FILE!==path.join(own,"electron-runtime-supervisor.json")||fs.existsSync(receipt))
    throw reject("unexpected-runtime-owner");
  for(const dir of [own,product,cache,home])canonDirectory(dir);
  return {product,cache,home,receipt};
}
export async function verifyPreparedRuntime(product,cache,receipt) {
  const observed=inspectNativeRuntime(product);
  if(receipt?.protocol!==1||receipt.result!=="prepared"||!["installed-once","already-materialized-from-owned-cache"].includes(receipt.installAction)||
    observed.kind!=="ready"||!equal(observed,receipt.runtime)||receipt.archiveSha256!==ARCHIVE_SHA||
    !/^[a-f0-9]{64}$/.test(receipt.binarySha256??"")||receipt.binarySha256!==receipt.memberSha256||
    receipt.actualVersion!==VERSION||receipt.versionExit!==0)throw reject("owned-runtime-receipt-unverified");
  const electron=resolvePackages(product),binary=path.join(electron,"dist/electron");
  canonDirectory(cache);canonDirectory(path.join(cache,CACHE_KEY));
  if(await fileHash(path.join(cache,CACHE_KEY,ARCHIVE))!==ARCHIVE_SHA||
    await fileHash(binary)!==receipt.binarySha256||!equal(inspectNativeRuntime(product),observed))
    throw reject("owned-runtime-bytes-changed");
  return {electron:VERSION,playwright:PLAYWRIGHT,executableBytes:observed.executableBytes,
    executableSha256:receipt.binarySha256,archiveSha256:ARCHIVE_SHA,actualVersion:VERSION,
    headed:"Xvfb + D-Bus; original Electron launch helper"};
}
async function prepare(ctx,env) {
  const before=inspectNativeRuntime(ctx.product), receipt={protocol:1,result:"incomplete",before,installAction:"not-run"};
  try{
    checkEnvironment(env);
    if(before.kind!=="ready"&&before.kind!=="missing-runtime")throw reject(before.reason);
    const electron=resolvePackages(ctx.product);
    const safeEnv={...env,HOME:ctx.home,XDG_CONFIG_HOME:ctx.home,XDG_DATA_HOME:ctx.home,XDG_CACHE_HOME:ctx.home};
    if(before.kind==="missing-runtime"){
      receipt.installAction="installed-once";
      const r=await runOwned(process.execPath,[path.join(electron,"install.js")],{cwd:ctx.product,env:safeEnv,stdio:["ignore","inherit","inherit"]});
      receipt.installExit=r.code;
      if(r.code!==0||r.signal)throw reject("official-installer-failed");
    }else receipt.installAction="already-materialized-from-owned-cache";
    const observed=inspectNativeRuntime(ctx.product);
    receipt.after=observed;
    if(observed.kind!=="ready")throw reject(observed.reason);
    canonDirectory(path.join(ctx.cache,CACHE_KEY));
    const archive=path.join(ctx.cache,CACHE_KEY,ARCHIVE),binary=path.join(electron,"dist/electron");
    const archiveSha=await fileHash(archive);
    if(archiveSha!==ARCHIVE_SHA)throw reject("owned-archive-checksum-differs");
    const member=await runOwned("unzip",["-p",archive,"electron"],{cwd:ctx.product,env:safeEnv,stdio:["ignore","pipe","inherit"],capture:"hash"});
    const binarySha=await fileHash(binary);
    if(member.code!==0||member.signal||member.bytes!==observed.executableBytes||member.sha256!==binarySha)throw reject("installed-executable-differs-from-official-archive");
    const executable=await runOwned(binary,["--version"],{cwd:ctx.product,env:safeEnv,stdio:["ignore","pipe","inherit"],capture:"version"});
    if(executable.code!==0||executable.signal||executable.bytes>256||executable.output.trim().replace(/^v/,"")!==VERSION)
      throw reject("actual-electron-version-unverified");
    Object.assign(receipt,{runtime:observed,archiveSha256:archiveSha,memberSha256:member.sha256,binarySha256:binarySha,versionExit:executable.code,actualVersion:VERSION,result:"prepared"});
    await verifyPreparedRuntime(ctx.product,ctx.cache,receipt);
  }catch(error){
    receipt.result="incomplete";receipt.reason=error.runtimeReason??(missing(error)?"owned-runtime-proof-file-missing":"owned-runtime-preparation-failed");
  }
  fs.writeFileSync(ctx.receipt,JSON.stringify(receipt,null,2)+"\n",{flag:"wx",mode:0o600});
  if(receipt.result!=="prepared")process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv.length!==3||process.argv[2]!=="--prepare")throw reject("unexpected-runtime-entry");
    const ctx=exactContext(process.env);
    await prepare(ctx,process.env);
  }catch(error){
    console.error(error.runtimeReason??"runtime-context-unverified");
    process.exitCode=1;
  }
}
