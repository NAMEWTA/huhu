// Exact two-file formatter generation only. No source checkout mutation.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { execFileSync, spawnSync } from "node:child_process";

const [rootArg, scopeArg, destinationArg] = process.argv.slice(2);
assert.equal(process.argv.length, 5);
const root=fs.realpathSync.native(rootArg),scopePath=fs.realpathSync.native(scopeArg);
const scopeRaw=fs.readFileSync(scopePath),scope=JSON.parse(scopeRaw);
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",timeout:15000,stdio:["ignore","pipe","pipe"]}).trim();
assert(root===rootArg&&scopePath===scopeArg&&process.cwd()===root&&process.versions.node===scope.node);
assert(scope.product==="888e12f33a56f058bb3d4955b417f1ab4529685e"&&git("rev-parse","HEAD")===scope.product&&
  git("rev-parse","HEAD^{tree}")===scope.trees[scope.product]&&!git("status","--porcelain","--untracked-files=normal"));
assert(process.env.GITHUB_ACTIONS==="true"&&process.env.GITHUB_REF===scope.qaRef&&process.env.RUNNER_ENVIRONMENT==="github-hosted"&&
  process.env.HUHU_QA_PRODUCT_DIR===root&&destinationArg===path.join(process.env.HUHU_QA_REPORT_DIR,"format-supplier"));
assert(process.platform==="linux"&&process.arch==="x64"&&process.env.NODE_OPTIONS==="--max-old-space-size=4096");
const files=scope.formatFiles,order=[scope.testFile,scope.productFile];
assert.equal(JSON.stringify(order),JSON.stringify(files.filter(row=>row.file!==".oxfmtrc.json").map(row=>row.file)));
const originals=new Map();
for(const row of files){
 const p=path.join(root,row.file);
 assert(fs.realpathSync.native(p)===p&&fs.lstatSync(p).isFile());
 const bytes=fs.readFileSync(p);assert.equal(sha(bytes),row.hash);assert.equal(bytes.length,row.bytes);
 originals.set(row.file,bytes);
}
assert.equal(sha(fs.readFileSync(path.join(root,"pnpm-lock.yaml"))),scope.dependencyInputs.find(row=>row.file==="pnpm-lock.yaml").hash);
const require=createRequire(path.join(root,"package.json"));
const ts=require("typescript");
assert.equal(ts.version,scope.typescript);
const npm=path.join(root,"node_modules");
const inside=p=>fs.realpathSync.native(p).startsWith(npm+path.sep);
const tsPackage=fs.realpathSync.native(require.resolve("typescript/package.json"));
assert(inside(tsPackage));
const oxfmt=fs.realpathSync.native(path.join(npm,"oxfmt"));
assert(inside(oxfmt));
const cli=path.join(oxfmt,"bin/oxfmt");
const oxpkg=JSON.parse(fs.readFileSync(path.join(oxfmt,"package.json")));
assert(oxpkg.name==="oxfmt"&&oxpkg.version===scope.oxfmt&&fs.lstatSync(cli).isFile());
const platformPackage=fs.realpathSync.native(path.join(path.dirname(oxfmt),"@oxfmt/binding-linux-x64-gnu"));
assert(inside(platformPackage));
const bp=JSON.parse(fs.readFileSync(path.join(platformPackage,"package.json")));
assert(bp.name==="@oxfmt/binding-linux-x64-gnu"&&bp.version===scope.oxfmt&&bp.main==="oxfmt.linux-x64-gnu.node");
const binary=path.join(platformPackage,bp.main);
assert(fs.lstatSync(binary).isFile()&&inside(binary));
const destination=destinationArg;
assert.equal(fs.realpathSync.native(path.dirname(destination)),path.dirname(destination));
fs.mkdirSync(destination,{mode:0o700});
const work=path.join(destination,"source"),logs=path.join(destination,"logs"),ready=path.join(destination,"ready");
for(const dir of [work,logs,ready])fs.mkdirSync(dir,{mode:0o700});
for(const [file,bytes] of originals){const p=path.join(work,file);fs.mkdirSync(path.dirname(p),{recursive:true,mode:0o700});fs.writeFileSync(p,bytes,{flag:"wx",mode:0o600});}
const stages=[];
function invoke(name,args,accepted){
 const result=spawnSync(process.execPath,[cli,...args],{cwd:work,stdio:["ignore","pipe","pipe"],timeout:30000,maxBuffer:65536});
 assert(!result.error&&result.signal===null&&accepted.includes(result.status));
 const row={name,exit:result.status,stdoutSHA256:sha(result.stdout),stderrSHA256:sha(result.stderr),stdoutBytes:result.stdout.length,stderrBytes:result.stderr.length};
 fs.writeFileSync(path.join(logs,name+".stdout"),result.stdout,{flag:"wx",mode:0o600});
 fs.writeFileSync(path.join(logs,name+".stderr"),result.stderr,{flag:"wx",mode:0o600});
 stages.push(row);return {row,stdout:result.stdout.toString("utf8")};
}
const v=invoke("tool-version",["--version"],[0]).stdout.trim();
assert(/^(?:oxfmt\s+|Version:\s*)?0\.78\.0$/u.test(v),"exact formatter version output unverified");
const oldChecks={};
for(const [i,file] of order.entries())oldChecks[file]=invoke("before-file-"+(i+1),["--check",file],[0,1]).row.exit;
assert(Object.values(oldChecks).includes(1),"original old format failure not reproduced");
invoke("before-original-pair",["--check",...order],[1]);
invoke("format-only",order,[0]);
invoke("after-original-pair",["--check",...order],[0]);
const formatted=new Map(order.map(file=>[file,fs.readFileSync(path.join(work,file))]));
invoke("format-idempotence",order,[0]);
invoke("after-idempotent-pair",["--check",...order],[0]);
for(const file of order)assert.deepEqual(fs.readFileSync(path.join(work,file)),formatted.get(file));
assert.deepEqual(fs.readFileSync(path.join(work,".oxfmtrc.json")),originals.get(".oxfmtrc.json"));
// Actual strict TS parser over the two exact sources, not a compare of whitespace-only bytes.
// Capture semantic leaf text, numeric operator slots and ordered AST tree. Formatting-only
// trivia positions, line wrapping and multiLine printing flags are deliberately not considered.
const flagsMask=(ts.NodeFlags.Let|ts.NodeFlags.Const|ts.NodeFlags.Using|ts.NodeFlags.AwaitUsing|ts.NodeFlags.OptionalChain);
function astFingerprint(file,content,kind){
 const sf=ts.createSourceFile(file,content,ts.ScriptTarget.ES2023,true,kind);
 assert.equal(sf.parseDiagnostics.length,0,"source parse diagnostics");
 const visit=node=>{
  const data=[node.kind,node.flags&flagsMask];
  for(const key of ["text","rawText","escapedText","operator","token","isTypeOnly"]){
   if(node.kind===ts.SyntaxKind.SourceFile&&key==="text")continue;
   if(typeof node[key]==="string"||typeof node[key]==="number"||typeof node[key]==="boolean")data.push([key,node[key]]);
  }
  const children=[];ts.forEachChild(node,child=>{children.push(visit(child));});
  data.push(children);return data;
 };
 const directives=(sf.commentDirectives??[]).map(d=>[d.type,content.slice(d.range.pos,d.range.end)]);
 return sha(JSON.stringify([visit(sf),directives,sf.checkJsDirective?.enabled??null]));
}
function commentFingerprint(source){
 const scanner=ts.createScanner(ts.ScriptTarget.ES2023,false,ts.LanguageVariant.Standard,source),comments=[];
 for(let kind=scanner.scan();kind!==ts.SyntaxKind.EndOfFileToken;kind=scanner.scan())
  if([ts.SyntaxKind.SingleLineCommentTrivia,ts.SyntaxKind.MultiLineCommentTrivia,ts.SyntaxKind.ShebangTrivia,ts.SyntaxKind.ConflictMarkerTrivia].includes(kind))comments.push([kind,scanner.getTokenText()]);
 return sha(JSON.stringify(comments));
}
function emission(file,source){
 const result=ts.transpileModule(source,{fileName:file,reportDiagnostics:true,
  compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.ESNext,removeComments:true}});
 assert(!result.diagnostics?.length,"actual locked transpilation diagnostics");
 return {bytes:sha(result.outputText),ast:astFingerprint(file+".js",result.outputText,ts.ScriptKind.JS)};
}
function walk(dir,relative=""){
 return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
  const p=path.join(dir,entry.name),rel=relative?relative+"/"+entry.name:entry.name;
  assert(!entry.isSymbolicLink());
  if(entry.isDirectory())return walk(p,rel);
  assert(entry.isFile());return [rel];
 }).sort();
}
// Actual locked compiler controls. Ordinary synthetic inputs only.
const astProbeA="const amount: number = 3; // ordinary\n";
const astProbeB="const amount: number =\n  3; // ordinary\n";
const astProbeType="const amount: string = 3; // ordinary\n";
const astProbeValue="const amount: number = 4; // ordinary\n";
const probe=s=>astFingerprint("ordinary.ts",s,ts.ScriptKind.TS);
assert.equal(probe(astProbeA),probe(astProbeB));
assert.notEqual(probe(astProbeA),probe(astProbeType));
assert.notEqual(probe(astProbeA),probe(astProbeValue));
assert.notEqual(commentFingerprint(astProbeA),commentFingerprint(astProbeA.replace("// ordinary","// @ts-ignore")));
assert.equal(emission("ordinary.ts",astProbeA).ast,emission("ordinary.ts",astProbeB).ast);
const parserControls=5;
assert.deepEqual(walk(work),[...originals.keys()].sort());
const resultRows={};
const changed=[];
for(const file of order){
 const old=originals.get(file),next=formatted.get(file),a=old.toString("utf8"),b=next.toString("utf8");
 assert(Buffer.from(a).equals(old)&&Buffer.from(b).equals(next)&&next.length<=old.length+65536);
 const oldAST=astFingerprint(file,a,ts.ScriptKind.TS),newAST=astFingerprint(file,b,ts.ScriptKind.TS);
 const oldComments=commentFingerprint(a),newComments=commentFingerprint(b),oldEmit=emission(file,a),newEmit=emission(file,b);
 assert.equal(oldAST,newAST,"TypeScript syntax tree changed");
 assert.equal(oldComments,newComments,"source comment/directive text changed");
 assert.equal(oldEmit.ast,newEmit.ast,"emitted JavaScript syntax tree changed");
 const different=!old.equals(next);
 assert.equal(different,oldChecks[file]===1,"individual old check/result bytes disagree");
 if(different)changed.push(file);
 const blob=createHash("sha1").update(Buffer.from("blob "+next.length+"\0")).update(next).digest("hex");
 resultRows[file]={oldSHA256:sha(old),newSHA256:sha(next),newBytes:next.length,oldCheck:oldChecks[file],blob,
  oldAST,newAST,oldComments,newComments,oldEmitAST:oldEmit.ast,newEmitAST:newEmit.ast,oldEmitBytes:oldEmit.bytes,newEmitBytes:newEmit.bytes};
 const p=path.join(ready,"formatted",file);fs.mkdirSync(path.dirname(p),{recursive:true,mode:0o700});fs.writeFileSync(p,next,{flag:"wx",mode:0o600});
}
assert(changed.length>=1);
assert(git("rev-parse","HEAD")===scope.product&&!git("status","--porcelain","--untracked-files=normal"));
for(const [file,bytes] of originals)assert.deepEqual(fs.readFileSync(path.join(root,file)),bytes);
const receipt={protocol:1,product:scope.product,tree:scope.trees[scope.product],scopeSHA256:sha(scopeRaw),
 versions:{node:process.versions.node,oxfmt:scope.oxfmt,binding:bp.version,typescript:ts.version},
 tools:{cliSHA256:sha(fs.readFileSync(cli)),platformBindingSHA256:sha(fs.readFileSync(binary)),typescriptPackageSHA256:sha(fs.readFileSync(tsPackage)),
 oxfmtPackageSHA256:sha(fs.readFileSync(path.join(oxfmt,"package.json"))),bindingPackageSHA256:sha(fs.readFileSync(path.join(platformPackage,"package.json")))},
 stages,changed,files:resultRows,parserControls,idempotent:true,sourceCheckoutUnchanged:true,qualifying:false};
fs.writeFileSync(path.join(ready,"receipt.json"),JSON.stringify(receipt,null,2)+"\n",{flag:"wx",mode:0o600});
