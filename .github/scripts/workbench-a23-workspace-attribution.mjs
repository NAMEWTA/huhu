// Diagnostic-only tail of the stock recursive typecheck. No product write, no raw log export.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync,execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { stripVTControlCharacters } from "node:util";
export const bound=JSON.parse(fs.readFileSync(new URL("./workbench-workspace-scope.json",import.meta.url),"utf8"));
const self=fileURLToPath(import.meta.url),hash=v=>createHash("sha256").update(v).digest("hex");
const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const multiset=(a,b)=>exact(a.map(x=>JSON.stringify(x)).sort(),b.map(x=>JSON.stringify(x)).sort());
const reporterArgs=mode=>["--reporter="+mode,"-r","--workspace-concurrency=1","run","typecheck"];
const code=v=>Number.isSafeInteger(v)&&v>=0&&v<=255;
const limit=12*1024*1024;
const record=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2)+"\n",{flag:"wx",mode:0o600});
function regular(file,max=16*1024*1024){
 const s=fs.lstatSync(file);
 if(!s.isFile()||s.isSymbolicLink()||fs.realpathSync.native(file)!==file||s.size>max)throw Error("unqualified owned regular file");
 return fs.readFileSync(file);
}
function safeTypeDiagnostic(line,root,owner,tracked){
 const text=stripVTControlCharacters(line).trim();
 const tag=/\berror (TS\d{4,5}):/u.exec(text);
 if(!tag)return null;
 const plain=/^([^\r\n\0]+)\((\d+),(\d+)\): error TS\d{4,5}:/u.exec(text);
 const pretty=/^([^\r\n\0]+):(\d+):(\d+)\s+-\s+error TS\d{4,5}:/u.exec(text);
 const pos=plain??pretty;
 const fail={code:tag[1],file:null,line:null,column:null,sourceBlob:null};
 if(!pos||!owner)return fail;
 const cwd=path.join(root,owner),file=path.resolve(cwd,pos[1]),relative=path.relative(root,file);
 // No filesystem access for an unknown path. Tracked source inventory is independently pinned.
 if(relative.startsWith("../")||path.isAbsolute(relative)||!tracked.has(relative)||
 !/^(?:apps|packages|plugins|vendor)\/[A-Za-z0-9_@.+%() /-]+\.(?:tsx?|mts|cts|[cm]?js|json)$/u.test(relative))return fail;
 let raw;try{raw=regular(file);}catch{return fail;}
 const bytes=Buffer.from(raw.toString("utf8"));if(!bytes.equals(raw))return fail;
 const sourceBlob=createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex"),declared=tracked.get(relative);
 if(declared!==null&&sourceBlob!==declared)return fail;
 const lines=raw.toString("utf8").split(/\r?\n/u),l=Number(pos[2]),c=Number(pos[3]);
 if(!Number.isSafeInteger(l)||!Number.isSafeInteger(c)||l<1||l>lines.length||c<1||c>lines[l-1].length+1)return fail;
 return {code:tag[1],file:relative,line:l,column:c,sourceBlob};
}
function observer(root,commands,tracked){
 const started=[],completed=[],diagnostics=[];let active=null,malformed=0,overflow=false,firstFail=null;
 const bad=()=>{malformed++;};
 const start=(owner,cmd)=>{
  if(!Object.hasOwn(commands,owner)||cmd!==commands[owner]||active!==null||started.includes(owner)||firstFail!==null){bad();return;}
  active=owner;started.push(owner);
 };
 const line=(owner,value,stream)=>{
  if(owner!==active||typeof value!=="string"||!["stdout","stderr","named"].includes(stream)){bad();return;}
  const got=safeTypeDiagnostic(value,root,owner,tracked);
  if(got){
   if(diagnostics.length>=128){overflow=true;return;}
   diagnostics.push({ordinal:diagnostics.length+1,owner,stream,emitterEvidence:"exact-active-lifecycle-owner",...got});
  }
 };
 const end=(owner,exit)=>{
  if(active!==owner||!code(exit)){bad();return;}
  if(exit===0)completed.push(owner);else firstFail={owner,childExit:exit};
  active=null;
 };
 const finish=(actualExit,mode)=>{
  const qualified=malformed===0&&!overflow&&started.length>0&&
    (actualExit===0?active===null&&firstFail===null&&completed.length===Object.keys(commands).length:
      firstFail!==null&&active===null&&started.length===completed.length+1)&&
    diagnostics.every(d=>d.file&&d.line&&d.column&&d.sourceBlob);
  return {mode,actualExit,qualified,started,completed,firstFail,active,malformed,overflow,diagnostics};
 };
 return {bad,start,line,end,finish,active:()=>active};
}
export function parseNdjson(text,root,commands,tracked,exit){
 const o=observer(root,commands,tracked);
 for(const row of text.split(/\r?\n/u)){
  if(row==="")continue;
  let v;try{v=JSON.parse(row);}catch{o.bad();continue;}
  if(!v||typeof v!=="object"||Array.isArray(v)){o.bad();continue;}
  if(v.name!=="pnpm:lifecycle")continue;
  if(v.stage!=="typecheck"){o.bad();continue;}
  // These two known lifecycle fields are accepted only if present values
  // all exactly identify the same predeclared actual workspace cwd.
  const cwd=[v.wd,v.prefix].filter(x=>x!==undefined);
  if(!cwd.length||cwd.some(x=>typeof x!=="string"||x!==cwd[0])){o.bad();continue;}
  const owner=Object.keys(commands).find(p=>path.join(root,p)===cwd[0]);
  if(!owner){o.bad();continue;}
  const hasLine=typeof v.line==="string",hasExit=Object.hasOwn(v,"exitCode"),hasScript=typeof v.script==="string";
  // Some reporters repeat the exact script on output/exit events. Cwd,
  // stage and that optional script must still agree with the frozen owner.
  if((hasLine&&hasExit)||(!hasLine&&!hasExit&&!hasScript)||(hasScript&&v.script!==commands[owner])){o.bad();continue;}
  if(hasLine)for(const l of v.line.split(/\r?\n/u))o.line(owner,l,v.stdio);
  else if(hasExit)o.end(owner,v.exitCode);
  else o.start(owner,v.script);
 }
 return o.finish(exit,"ndjson");
}
export function parseAppend(text,root,commands,tracked,exit){
 const o=observer(root,commands,tracked);
 let footer=null,footerCount=0,continuation=false,childCodes=[];
 for(const raw of text.split(/\r?\n/u)){
  const l=stripVTControlCharacters(raw).trim();
  if(l.startsWith('× "pnpm recursive run" failed in ')){footer=l.slice('× "pnpm recursive run" failed in '.length);footerCount++;continuation=true;continue;}
  if(continuation&&l.startsWith("│ ")){footer+=l.slice(2);continue;}continuation=false;
  const start=/^([^ ]+) typecheck\$ (.+)$/u.exec(l);
  if(start){childCodes=[];o.start(start[1],start[2]);continue;}
  const childExit=/^\[ELIFECYCLE\] Command failed with exit code (\d+)\.$/u.exec(l);
  if(childExit&&o.active()&&footerCount===0){childCodes.push(Number(childExit[1]));continue;}
  const output=/^([^ ]+) typecheck: (.*)$/u.exec(l);
  if(output){
   const [_,owner,value]=output;
   if(value==="Done")o.end(owner,0);
   else if(value==="Failed"){ /* Exact failure footer must establish the same active owner. */ }
   else o.line(owner,value,"named");
  }else if(/\berror TS\d{4,5}:/u.test(l))o.bad();
 }
 if(exit!==0){
  const owner=o.active();
  // The diagnostic command is fail-fast and only uses one active script.
  // A named prefix alone never substitutes for an exact final footer.
  if(footerCount===1&&owner&&footer===path.join(root,owner)&&childCodes.length===1&&code(childCodes[0])&&childCodes[0]!==0)o.end(owner,childCodes[0]);
  else o.bad();
 }
 return o.finish(exit,"append-only");
}
const parsers={"ndjson":parseNdjson,"append-only":parseAppend};
function run(mode,cwd,env,seconds){
 const result=spawnSync("pnpm",reporterArgs(mode),{cwd,env,stdio:["ignore","pipe","pipe"],maxBuffer:limit,timeout:seconds*1000});
 const stdout=Buffer.isBuffer(result.stdout)?result.stdout:Buffer.alloc(0),stderr=Buffer.isBuffer(result.stderr)?result.stderr:Buffer.alloc(0);
 // pnpm's machine reporter puts events in one stream. If both nonempty,
 // do not fake ordering by concatenation or let stale streams qualify.
 const raw=stdout.length?stdout:stderr;
 return {raw,exit:result.error||result.signal||!code(result.status)?125:result.status,otherBytes:stdout.length?stderr.length:stdout.length,other:stdout.length?stderr:stdout};
}
function fixture(root,failed){
 fs.mkdirSync(root,{mode:0o700});
 const write=(f,data)=>{const target=path.join(root,f);fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700});fs.writeFileSync(target,data,{flag:"wx",mode:0o600});};
 write("package.json",JSON.stringify({name:"fixture-root",private:true,packageManager:"pnpm@12.10.1"}));
 write("pnpm-workspace.yaml","packages:\n  - packages/*\n");
 for(const name of ["a","b"]){
  const p="packages/"+name;
  write(p+"/package.json",JSON.stringify({name:"@fixture/"+name,version:"1.0.0",private:true,scripts:{typecheck:"node fixture.cjs"},...(name==="b"&&{dependencies:{"@fixture/a":"workspace:*"}})}));
  write(p+"/src/example.ts","export {};\nexport {};\n");
  write(p+"/test/example.ts","export {};\n");
  write(p+"/fixture.cjs",name==="b"&&failed?
   'console.log("src/example.ts(1,1): error TS2339: fixture"); console.error("../a/src/example.ts(2,2): error TS2769: fixture"); console.log("test/example.ts(1,1): error TS2341: fixture"); process.exitCode=2;':
   'console.log("fixture complete");');
 }
 const tracked=new Map(["packages/a/src/example.ts","packages/b/src/example.ts","packages/b/test/example.ts"].map(p=>[p,null]));
 return {root,commands:{"packages/a":"node fixture.cjs","packages/b":"node fixture.cjs"},tracked};
}
function pureControls(f){
 const one="packages/a",two="packages/b",cwd=owner=>path.join(f.root,owner),event=(owner,fields)=>({name:"pnpm:lifecycle",stage:"typecheck",wd:cwd(owner),...fields});
 const make=(line)=>[event(one,{script:f.commands[one]}),event(one,{exitCode:0}),event(two,{script:f.commands[two]}),event(two,{line,stdio:"stdout"}),event(two,{exitCode:2})];
 const parse=rows=>parseNdjson(rows.map(x=>JSON.stringify(x)).join("\n"),f.root,f.commands,f.tracked,1);
 const good=make("../a/src/example.ts(2,2): error TS2769: synthetic");
 if(!parse(good).qualified||parse(good).diagnostics[0]?.file!=="packages/a/src/example.ts")throw Error("positive synthetic attribution failed");
 const negatives=[
 make("../../outside/private.ts(1,1): error TS2769: synthetic"),
 make("src/untracked.ts(1,1): error TS2769: synthetic"),
 make("src/example.ts(999,1): error TS2769: synthetic"),
 make("src/example.ts(1,999): error TS2769: synthetic"),
 good.map((x,i)=>i===3?{...x,wd:cwd(one)}:x),
 good.map((x,i)=>i===2?{...x,script:"node wrong.cjs"}:x),
 good.map((x,i)=>i===3?{...x,prefix:cwd(one)}:x),
 good.slice(0,-1),[...good.slice(0,3),good[2],...good.slice(3)],
 good.map((x,i)=>i===3?{...x,stdio:"unknown"}:x),
 ];
 if(negatives.some(x=>parse(x).qualified))throw Error("unsafe synthetic attribution accepted");
 const append=[
 one+" typecheck$ "+f.commands[one],one+" typecheck: Done",
 two+" typecheck$ "+f.commands[two],two+" typecheck: ../a/src/example.ts(2,2): error TS2769: fixture",
 "[ELIFECYCLE] Command failed with exit code 2.",'× "pnpm recursive run" failed in '+cwd(two)
 ];
 const a=rows=>parseAppend(rows.join("\n"),f.root,f.commands,f.tracked,1);
 if(!a(append).qualified||a(append).firstFail?.childExit!==2)throw Error("positive named synthetic attribution failed");
 const alt=[append.slice(0,-1),append.map((x,i)=>i===3?one+" typecheck: src/example.ts(1,1): error TS2769: synthetic":x),
  append.map((x,i)=>i===4?"[ELIFECYCLE] Command failed with exit code 0.":x),
  append.map((x,i)=>i===5?'× "pnpm recursive run" failed in '+cwd(one):x)];
 if(alt.some(x=>a(x).qualified))throw Error("unsafe named synthetic attribution accepted");
 return {positive:2,negative:negatives.length+alt.length};
}
function environment(root){
 const e={...process.env,HOME:path.join(root,"home"),XDG_CONFIG_HOME:path.join(root,"home","config"),XDG_STATE_HOME:path.join(root,"home","state"),XDG_CACHE_HOME:path.join(root,"home","cache"),XDG_DATA_HOME:path.join(root,"home","data"),GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:"/dev/null",CI:"true"};
 for(const k of ["SSH_AUTH_SOCK","SSH_AGENT_PID","GIT_SSH_COMMAND","GIT_SSH","GITHUB_TOKEN","GH_TOKEN","NODE_AUTH_TOKEN","NPM_TOKEN","ELECTRON_RENDERER_URL","HUHU_TEST_HOMECLI_HC","HUHU_HOMECLI_HC_BIN","HUHU_TEST_OFFICIAL_HC_INSTALL"])delete e[k];
 return e;
}
function context(stage,productRequired){
 const e=process.env,qa=fs.realpathSync.native(e.GITHUB_WORKSPACE),root=e.HUHU_QA_REPORT_DIR,product=e.HUHU_QA_PRODUCT_DIR;
 if(process.platform!=="linux"||process.arch!=="x64"||e.GITHUB_ACTIONS!=="true"||e.GITHUB_EVENT_NAME!=="push"||e.GITHUB_REPOSITORY?.toLowerCase()!=="namewta/huhu"||e.GITHUB_REF!=="refs/heads/"+bound.branch||e.RUNNER_ENVIRONMENT!=="github-hosted"||e.RUNNER_ARCH!=="X64"||e.RUNNER_OS!=="Linux"||e.HUHU_ADMISSION_RUNNER_LABEL!=="ubuntu-22.04"||e.HUHU_QA_STAGE!==stage||
 !/^[0-9]+$/.test(e.GITHUB_RUN_ID??"")||!/^[0-9]+$/.test(e.GITHUB_RUN_ATTEMPT??"")||root!==path.join(fs.realpathSync.native(e.RUNNER_TEMP),"w6-"+e.GITHUB_RUN_ID+"-"+e.GITHUB_RUN_ATTEMPT)||product!==path.join(root,"product")||
 self!==path.join(qa,".github/scripts/workbench-a23-workspace-attribution.mjs")||process.cwd()!==(productRequired?product:qa)||e.HUHU_QA_SCRATCH_DIR!==path.join(root,"s")||e.HUHU_QA_PUBLIC_DIR!==path.join(root,"public")||["TMPDIR","TMP","TEMP"].some(k=>e[k]!==e.HUHU_QA_SCRATCH_DIR))throw Error("exact workspace diagnosis context differs");
 return {e,root,qa,product,scratch:e.HUHU_QA_SCRATCH_DIR};
}
function controls(){
 const {root,scratch}=context("reporter-controls",false),env=environment(root),attempts=[];
 // Actual pinned pnpm two-package commands, not a simulated package manager.
 const version=spawnSync("pnpm",["--version"],{env,encoding:"utf8",timeout:10000});
 if(version.error||version.signal||version.status!==0||version.stdout.trim()!=="12.10.1")throw Error("actual pnpm version differs");
 let selected=null,pure=null;
 env.npm_config_offline="true";env.COREPACK_ENABLE_NETWORK="0";
 for(const mode of ["ndjson","append-only"]){
  const a=fixture(path.join(scratch,mode+"-good"),false),b=fixture(path.join(scratch,mode+"-bad"),true);
  if(pure===null)pure=pureControls(b);
  const proofs=[a,b].map((f,i)=>{
   const r=run(mode,f.root,env,20);
   fs.writeFileSync(path.join(root,mode+"-control-"+i+".raw"),r.raw,{flag:"wx",mode:0o600});
   fs.writeFileSync(path.join(root,mode+"-control-"+i+".other"),r.other,{flag:"wx",mode:0o600});
   const v=parsers[mode](r.raw.toString("utf8"),f.root,f.commands,f.tracked,r.exit);
   return {v,rawSha256:hash(r.raw),bytes:r.raw.length,otherBytes:r.otherBytes};
  });
  const good=proofs[0].v,bad=proofs[1].v;
  // Require actual complete scripts, actual nonzero first failure, two streams
  // of known source positions, and repo-relative cross-owner attribution.
  const expected=[["packages/b/src/example.ts",1,1,"TS2339"],["packages/a/src/example.ts",2,2,"TS2769"],["packages/b/test/example.ts",1,1,"TS2341"]];
  const qualified=proofs.every(x=>x.otherBytes===0&&x.v.qualified)&&good.actualExit===0&&good.completed.length===2&&good.diagnostics.length===0&&bad.actualExit!==0&&
   bad.firstFail?.owner==="packages/b"&&exact(bad.completed,["packages/a"])&&bad.diagnostics.every(d=>d.owner==="packages/b")&&
   multiset(bad.diagnostics.map(d=>[d.file,d.line,d.column,d.code]),expected);
  attempts.push({mode,qualified,proofs});
  if(qualified){selected=mode;break;}
 }
 const result={protocol:1,source:bound.productSource,pnpm:"12.10.1",selected,attempts,pureControls:pure,actualSyntheticReporterOnly:true};
 record(path.join(root,"reporter-control.json"),result);
 record(path.join(root,"public","reporter-controls.json"),result);
 if(!selected)process.exitCode=1;
}
function diagnose(){
 const {root,product}=context("workspace-tail",true), env=environment(root);
 const git=(...a)=>execFileSync("git",a,{cwd:product,stdio:["ignore","pipe","pipe"],maxBuffer:16*1024*1024,timeout:20000});
 if(git("rev-parse","HEAD").toString().trim()!==bound.productSource||git("rev-parse","HEAD^{tree}").toString().trim()!==bound.productTree||git("status","--porcelain","--untracked-files=normal").length)throw Error("exact diagnosis checkout differs");
 for(const [owner,cmd] of Object.entries(bound.commands)){
  if(JSON.parse(regular(path.join(product,owner,"package.json")).toString()).scripts?.typecheck!==cmd)throw Error("exact original owner script differs");
 }
 const proof=JSON.parse(regular(path.join(root,"reporter-control.json"),1024*1024).toString());
 if(proof.source!==bound.productSource||proof.pnpm!=="12.10.1"||!Object.hasOwn(parsers,proof.selected)||proof.attempts.filter(x=>x.qualified&&x.mode===proof.selected).length!==1)throw Error("actual reporter control unverified");
 const entries=git("ls-tree","-rz",bound.productSource,"--","apps","packages","plugins","vendor").toString().split("\0").filter(Boolean);
 const tracked=new Map();
 for(const row of entries){
  const i=row.indexOf("\t"),m=/^100(?:644|755) blob ([a-f0-9]{40})$/.exec(row.slice(0,i));
  if(m)tracked.set(row.slice(i+1),m[1]);
 }
 const r=run(proof.selected,product,env,60*60);
 fs.writeFileSync(path.join(root,"workspace-tail.raw"),r.raw,{flag:"wx",mode:0o600});
 fs.writeFileSync(path.join(root,"workspace-tail.other"),r.other,{flag:"wx",mode:0o600});
 const v=parsers[proof.selected](r.raw.toString("utf8"),product,bound.commands,tracked,r.exit);
 const expected=bound.originalFailure.codes;
 const located=r.otherBytes===0&&v.qualified&&r.exit===1&&v.started.length===bound.originalFailure.started&&v.completed.length===bound.originalFailure.completedAtLeast&&
  multiset(v.diagnostics.map(d=>d.code),expected)&&v.firstFail&&v.diagnostics.every(d=>d.owner===v.firstFail.owner&&d.file&&d.sourceBlob);
 record(path.join(root,"public","workspace-tail-attribution.json"),{protocol:1,source:bound.productSource,tree:bound.productTree,originalRun:bound.originalFailure.run,mode:proof.selected,originalLogicalArgv:["pnpm","-r","--workspace-concurrency=1","run","typecheck"],reporterOnlyOption:"--reporter="+proof.selected,rawSha256:hash(r.raw),rawBytes:r.raw.length,otherBytes:r.otherBytes,located,diagnosticOnly:true,aggregate49Qualified:false,...v});
 // The actual stock recursive result is still the exit of this stage, never
 // changed to zero merely because the six diagnostics could be located.
 process.exitCode=r.exit;
}
if(process.argv[1]&&path.resolve(process.argv[1])===self){
 try{const arg=process.argv.slice(2);if(exact(arg,["--controls"]))controls();else if(exact(arg,["--diagnose"]))diagnose();else throw Error("unknown diagnostic entry");}
 catch{console.error("exact workspace diagnosis entry unavailable");process.exitCode=125;}
}
