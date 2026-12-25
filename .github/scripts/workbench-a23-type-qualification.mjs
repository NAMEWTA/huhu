// Exact A23 hosted qualification helper. No release, external I/O, or alternate root acceptance.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
const scope = JSON.parse(fs.readFileSync(new URL("./workbench-joint-scope.json", import.meta.url), "utf8"));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const sorted = a => [...a].sort();
const rel = (root,p) => path.relative(root,p).split(path.sep).join("/");
const plain = (root,p) => {
  assert(!path.isAbsolute(p) && !p.split("/").includes(".."));
  const full = path.join(root,p);
  assert(fs.lstatSync(full).isFile() && !fs.lstatSync(full).isSymbolicLink() && fs.realpathSync.native(full)===full, "regular pinned source required");
  return full;
};
const git = (root,...args) => execFileSync("git",args,{cwd:root,stdio:["ignore","pipe","pipe"],maxBuffer:8*1024*1024,timeout:15000});
const status = root => git(root,"status","--porcelain","--untracked-files=normal").length===0;
const digestRows = rows => sha(sorted(Object.keys(rows)).map(p=>p+" "+rows[p]+"\n").join(""));
const writeReceipt = (directory,name,data) => fs.writeFileSync(path.join(directory,name+".json"),JSON.stringify(data,null,2)+"\n",{flag:"wx",mode:0o600});
function checked(root,p,record) {
  const bytes=fs.readFileSync(plain(root,p));
  assert.equal(bytes.length,record.bytes);
  assert.equal(sha(bytes),record.sha256,p);
  assert.equal(git(root,"rev-parse","HEAD:"+p).toString().trim(), record.blob,p);
  return bytes;
}
function physical(root) {
  assert(process.platform==="linux" && process.arch==="x64");
  assert(process.env.GITHUB_ACTIONS==="true" && process.env.GITHUB_EVENT_NAME==="push" && process.env.GITHUB_REF==="refs/heads/qa/workbench-delivery-a23-49-projects-r1-20261225" && process.env.RUNNER_ENVIRONMENT==="github-hosted");
  assert.equal(fs.realpathSync.native(root),root); assert.equal(process.cwd(),root);
  assert.equal(git(root,"rev-parse","HEAD").toString().trim(),scope.productSource);
  assert.equal(git(root,"show","-s","--format=%T","HEAD").toString().trim(),scope.productTree);
  assert(status(root),"dirty product before private control");
  for(const [p,v] of Object.entries(scope.support))checked(root,p,v);
  for(const [p,v] of Object.entries(scope.projectConfigs))checked(root,p,v);
  for(const [base,v] of Object.entries(scope.ordinaryCallers))checked(root,base+"/package.json",v.manifest);
  const require=createRequire(path.join(root,"package.json")),ts=require("typescript");
  assert.equal(ts.version,scope.versions.typescript);
  return {ts,require,typescript:{version:ts.version,entrySHA256:sha(fs.readFileSync(require.resolve("typescript")))}};
}
function gitCensus(root) {
  const all=git(root,"ls-tree","-r","--full-tree","-z","HEAD").toString("utf8").split("\0").filter(Boolean);
  const tracked=git(root,"ls-files","-z").toString("utf8").split("\0").filter(Boolean);
  const owned={},upstream={},paths=[];
  for(const raw of all) {
    const m=/^(?:100[67][45]4|120000|160000|100644|100755) (?:blob|commit) ([0-9a-f]{40})\t([\s\S]+)$/.exec(raw);
    assert(m,"unsupported tree record");
    const [,blob,f]=m; paths.push(f);
    if(!/\.[cm]?tsx?$/u.test(f) || !(!f.includes("/")||f.startsWith("tests/")||f.startsWith("scripts/")||/^((?:apps|packages|plugins|vendor)\/[^/]+|examples\/plugins\/[^/]+)\//u.test(f)))continue;
    const use=f.startsWith("packages/editor/src/vendor/open-knowledge/")&&/(?:\.test\.tsx?|\.test-helper\.ts|\.type-tests\.ts)$/u.test(f)?upstream:owned;
    use[f]=blob;
  }
  assert.equal(paths.length,scope.expected.tracked);
  assert.deepEqual(sorted(paths),sorted(tracked));
  assert.equal(Object.keys(owned).length,scope.expected.firstParty);
  assert.equal(Object.keys(upstream).length,scope.expected.upstream);
  assert.equal(digestRows(owned),scope.expected.firstPartyListSHA256);
  assert.equal(digestRows(upstream),scope.expected.upstreamListSHA256);
  return {tracked,owned,upstream};
}
function run(cwd,command,args) {
  const p=spawnSync(command,args,{cwd,shell:false,stdio:["ignore","pipe","pipe"],encoding:"utf8",maxBuffer:8*1024*1024});
  assert(!p.error&&!p.signal&&Number.isSafeInteger(p.status),"abnormal owned child");
  return {code:p.status,out:stripVTControlCharacters(p.stdout??""),err:stripVTControlCharacters(p.stderr??""),
    stdoutSHA256:sha(p.stdout??""),stderrSHA256:sha(p.stderr??"")};
}
export function tapFacts(text,titles,desired) {
  const lines=text.split(/\r?\n/);
  const rows=lines.flatMap(line=>{
    const m=/^(ok|not ok) ([0-9]+) - (.+)$/.exec(line);
    if(!m)return [];
    const name=m[3].replace(/ # (?:SKIP|TODO).*$/u,"");
    return [{ok:m[1]==="ok",name,skip:/ # (?:SKIP|TODO)(?:\s|$)/u.test(m[3])}];
  });
  const expected=new Set(titles);
  const selected=rows.filter(r=>expected.has(r.name)&&!r.skip);
  const meters=Object.fromEntries(["tests","pass","fail","cancelled","skipped","todo"].map(k=>[k,Number(lines.find(l=>new RegExp("^# "+k+" [0-9]+$").test(l))?.split(" ").at(-1))]));
  const qualified=selected.length===titles.length&&new Set(selected.map(r=>r.name)).size===titles.length&&selected.every(r=>r.ok===desired)
    && rows.filter(r=>!r.skip).length===titles.length && meters.pass===(desired?titles.length:0)&&meters.fail===(desired?0:titles.length)&&meters.cancelled===0&&meters.todo===0
    && rows.length===meters.tests && meters.skipped===rows.filter(r=>r.skip).length;
  return {qualified,selected:selected.map(({name,ok})=>({name,ok})),meters};
}
async function oldDeclaration(root,dir,ts) {
  const p=scope.old.config, file=plain(root,p), current=checked(root,p,scope.projectConfigs[p]);
  const old=git(root,"show",scope.old.source+":"+p);
  assert.equal(git(root,"show","-s","--format=%T",scope.old.source).toString().trim(),scope.old.tree);
  assert.equal(sha(old),scope.old.oldConfig.sha256); assert.equal(old.length,scope.old.oldConfig.bytes);
  const a=JSON.parse(old),b=JSON.parse(current);
  assert.deepEqual(b.files,["src/host/editor-find-shortcut.d.ts"]); delete b.files; assert.deepEqual(a,b);
  const checker=await import(pathToFileURL(path.join(root,"scripts/check-type-project-coverage.mjs")).href);
  const testFile="scripts/check-type-project-coverage.test.mjs";
  const paths=["packages/editor/src/host/editor-find-shortcut.d.ts","packages/editor/src/host/editor-find-shortcut.ts"];
  let receipt={phase:"old real precondition",source:scope.old.source,config:p,preconditionRestored:false};
  try {
    fs.writeFileSync(file,old);
    assert.equal(sha(fs.readFileSync(file)),scope.old.oldConfig.sha256);
    const actual=checker.verifyTypeProject(root,{config:p,sources:paths});
    receipt={...receipt,membership:actual,oldConfigSHA256:sha(old),testFileSHA256:scope.old.oldTest.sha256};
    assert.deepEqual(actual.invalid,[]); assert.deepEqual(actual.missing,[paths[0]]); assert.equal(actual.included,1);
    const args=["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+scope.old.target+"$",testFile];
    const trial=run(root,process.execPath,args);
    const facts=tapFacts(trial.out,[scope.old.target],false);
    const exactMissing=trial.out.includes(paths[0])&&trial.out.includes("ERR_ASSERTION");
    receipt={...receipt,trial:{code:trial.code,...facts,exactMissing,stdoutSHA256:trial.stdoutSHA256,stderrSHA256:trial.stderrSHA256}};
    assert.equal(trial.code,1); assert(facts.qualified&&exactMissing,"real old declaration test did not fail as required");
  } finally {
    fs.writeFileSync(file,current);
    receipt.preconditionRestored=sha(fs.readFileSync(file))===scope.projectConfigs[p].sha256&&status(root);
    writeReceipt(dir,"old-declaration-proof",receipt);
    assert(receipt.preconditionRestored,"old source not restored exactly");
  }
}
async function membership(root,dir,ts,typescript) {
  const {tracked,owned,upstream}=gitCensus(root);
  const checker=await import(pathToFileURL(path.join(root,"scripts/check-type-project-coverage.mjs")).href);
  const supplemental=await import(pathToFileURL(path.join(root,"scripts/typecheck-supplemental.mjs")).href);
  const output=checker.verifyTypeCoverage(root,tracked,{requireWorkspaceInventory:true});
  const own=output.workspaceMembership;
  const order=supplemental.supplementalProjects(tracked);
  const declared=sorted(new Set([...output.projects,...own.projects].map(p=>p.config)));
  assert.deepEqual(declared,sorted(Object.keys(scope.projectConfigs)));
  assert.deepEqual(sorted(order),sorted(Object.keys(scope.supplemental)));
  const projects=[];
  for(const p of declared) {
    const file=plain(root,p), config=ts.readConfigFile(file,ts.sys.readFile);
    assert.equal(config.error,undefined);
    const result=ts.parseJsonConfigFileContent(config.config,ts.sys,path.dirname(file),{},file);
    const files=sorted(new Set(result.fileNames.map(f=>rel(root,f))));
    assert(files.every(f=>!f.startsWith("../")&&!path.isAbsolute(f)),"not a product-owned direct root");
    projects.push({config:p,group:Object.hasOwn(scope.ordinary,p)?"ordinary":"supplemental",configSHA256:scope.projectConfigs[p].sha256,
      directRootCount:files.length,directRootInventorySHA256:sha(files.join("\n")),configErrors:result.errors.map(e=>"TS"+e.code),
      compilerOptions:{strict:result.options.strict===true,noCheck:result.options.noCheck===true,noEmit:result.options.noEmit===true,
        declaration:result.options.declaration===true,emitDeclarationOnly:result.options.emitDeclarationOnly===true,
        exactOptionalPropertyTypes:result.options.exactOptionalPropertyTypes===true,noUncheckedIndexedAccess:result.options.noUncheckedIndexedAccess===true}});
  }
  const qualification={typescript,census:{tracked:tracked.length,owned:Object.keys(owned).length,ownedDigest:digestRows(owned),upstream:Object.keys(upstream).length,upstreamDigest:digestRows(upstream)},membership:{
    firstPartyExpected:own.expected,firstPartyDirect:own.included,firstPartyMissing:own.missing,invalid:own.invalid,
    upstreamExpected:own.upstreamTests.expected,upstreamDirect:own.upstreamTests.directlyIncluded,upstreamNotDirect:own.upstreamTests.missing.length,
    projectRows:projects,historicalRows:output.projects.length,workspaceRows:own.projects.length,supplementalOrder:order,
    distinct:declared.length,ordinary:projects.filter(p=>p.group==="ordinary").length,supplemental:order.length},
    resultPassed:output.passed,semanticCompilerRun:false};
  writeReceipt(dir,"membership-proof",qualification);
  assert(output.passed && own.applicable && own.passed, "actual source coverage not qualified");
  assert.equal(own.expected,3469); assert.equal(own.included,3469);
  assert.deepEqual(own.missing,[]); assert.deepEqual(own.invalid,[]); assert.equal(own.upstreamTests.expected,545);
  assert.equal(output.projects.length,32); assert.equal(own.projects.length,29); assert.equal(projects.length,49);
  assert.equal(qualification.membership.ordinary,28); assert.equal(order.length,21);
  assert(projects.every(p=>p.configErrors.length===0&&!p.compilerOptions.noCheck));
}
function normalizedAst(ts,text,name) {
  const tree=ts.createSourceFile(name,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  assert.equal(tree.parseDiagnostics.length,0);
  function visit(n) {
    const out=[n.kind];
    if(ts.isIdentifier(n)||ts.isPrivateIdentifier(n)||ts.isStringLiteralLike(n)||ts.isNumericLiteral(n)||ts.isBigIntLiteral(n)||ts.isRegularExpressionLiteral(n)||[ts.SyntaxKind.NoSubstitutionTemplateLiteral,ts.SyntaxKind.TemplateHead,ts.SyntaxKind.TemplateMiddle,ts.SyntaxKind.TemplateTail].includes(n.kind))out.push(n.text);
    // TS's JS AST abstracts formatting punctuation, but not operators or statement boundaries.
    ts.forEachChild(n,child=>{out.push(visit(child));});
    return out;
  }
  return sha(JSON.stringify(visit(tree)));
}
function formatProof(root,dir,ts) {
  const files=scope.formatFiles, before=new Map(files.map(p=>[p,checked(root,p,scope.support[p])]));
  const record={qualification:"format-only candidate on exact two files; root format remains an independent gate",files:[],restored:false};
  const checkArgs=["exec","oxfmt","--check",...files];
  let patch=null;
  try {
    const version=run(root,"pnpm",["exec","oxfmt","--version"]);
    assert.equal(version.code,0); assert(new RegExp("(?:^|\\s)"+scope.versions.oxfmt.replaceAll(".","\\.")+"(?:\\s|$)").test(version.out));
    const first=run(root,"pnpm",checkArgs);
    const listed=first.out.split(/\r?\n/).flatMap(l=>files.filter(p=>l.trim().startsWith(p+" ")));
    record.before={status:first.code,observedFiles:listed,stdoutSHA256:first.stdoutSHA256,stderrSHA256:first.stderrSHA256,formatterVersion:scope.versions.oxfmt};
    assert.equal(first.code,1); assert.deepEqual(sorted(listed),sorted(files));
    const fixed=run(root,"pnpm",["exec","oxfmt",...files]); assert.equal(fixed.code,0);
    const changed=git(root,"diff","--name-only","--no-renames","HEAD").toString().trim().split("\n");
    assert.deepEqual(sorted(changed),sorted(files));
    for(const p of files) {
      const a=before.get(p).toString(), b=fs.readFileSync(plain(root,p),"utf8");
      const emit=x=>ts.transpileModule(x,{fileName:p,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext,removeComments:false}});
      const e1=emit(a),e2=emit(b);
      const astA=normalizedAst(ts,a,p),astB=normalizedAst(ts,b,p);
      const emitEqual=e1.outputText===e2.outputText;
      const row={file:p,beforeSHA256:sha(a),afterSHA256:sha(b),beforeBytes:Buffer.byteLength(a),afterBytes:Buffer.byteLength(b),
        astBeforeSHA256:astA,astAfterSHA256:astB,emitBeforeSHA256:sha(e1.outputText),emitAfterSHA256:sha(e2.outputText),emitEqual};
      record.files.push(row);
      assert.equal(astA,astB); assert.deepEqual(e1.diagnostics??[],[]); assert.deepEqual(e2.diagnostics??[],[]); assert(emitEqual,"format must retain exact TS JavaScript emit including comments");
    }
    git(root,"diff","--check","HEAD","--",...files);
    const after=run(root,"pnpm",checkArgs);
    record.after={status:after.code,stdoutSHA256:after.stdoutSHA256,stderrSHA256:after.stderrSHA256};
    assert.equal(after.code,0);
    patch=git(root,"diff","--binary","--full-index","--no-ext-diff","HEAD","--",...files);
    assert(patch.length>0&&patch.length<40*1024);
    record.patch={bytes:patch.length,sha256:sha(patch)};
  } finally {
    for(const [p,bytes] of before)fs.writeFileSync(plain(root,p),bytes);
    record.restored=files.every(p=>sha(fs.readFileSync(plain(root,p)))===scope.support[p].sha256)&&status(root);
    writeReceipt(dir,"format-proof-private",record);
    assert(record.restored,"unconfirmed two-file source restoration");
  }
  assert(patch); fs.writeFileSync(path.join(dir,"format-candidate.patch"),patch,{flag:"wx",mode:0o600});
}


function readBoundLog(dir,name) {
  const p=path.join(dir,name);
  assert(fs.realpathSync.native(p)===p&&fs.lstatSync(p).isFile());
  const size=fs.statSync(p).size, cap=12*1024*1024;
  let bytes;
  if(size<=cap)bytes=fs.readFileSync(p);
  else{
    const fd=fs.openSync(p,"r");
    try{
      const first=Buffer.alloc(cap/2),last=Buffer.alloc(cap/2);
      fs.readSync(fd,first,0,first.length,0);fs.readSync(fd,last,0,last.length,size-last.length);
      bytes=Buffer.concat([first,Buffer.from("\n"),last]);
    }finally{fs.closeSync(fd);}
  }
  return {bytes:size,sha256:sha(bytes),truncated:size>cap,lines:stripVTControlCharacters(bytes.toString("utf8")).split(/\r?\n/)};
}
export function semanticTrace(lines,order,exitCode) {
  const starts=t=>lines.flatMap((l,i)=>l==="$ "+t?[i]:[]);
  const root=starts(scope.rootCommand),source=starts(scope.sourceCommand);
  const vendor=Object.values(scope.ordinaryCallers).filter(p=>p.buildTypes).map(p=>p.buildTypes);
  const ordinary=Object.values(scope.ordinaryCallers).map(p=>p.script);
  const total=ordinary.length+1;
  const scopes=lines.flatMap((l,i)=>/^Scope: \d+ of \d+ workspace projects$/.test(l)?[{i,text:l}]:[]);
  const vscope=scopes.filter(v=>v.text==="Scope: "+vendor.length+" of "+total+" workspace projects");
  const oscope=scopes.filter(v=>v.text==="Scope: "+ordinary.length+" of "+total+" workspace projects");
  const typed=lines.flatMap((l,i)=>/^TypeScript: [A-Za-z0-9_./-]+\.json$/.test(l)?[{i,config:l.slice("TypeScript: ".length)}]:[]);
  const commands=(from,to)=>lines.slice(from,to).filter(l=>l.startsWith("$ ")).map(l=>l.slice(2));
  const vendorReached=root.length===1&&vscope.length===1&&vscope[0].i>root[0];
  const supplementalReached=vendorReached&&source.length===1&&source[0]>vscope[0].i;
  const vendorCompleted=supplementalReached&&same(sorted(commands(vscope[0].i+1,source[0])),sorted(vendor));
  const suppPrefix=supplementalReached&&typed.every((t,i)=>t.i>source[0]&&t.config===order[i]&&(!oscope.length||t.i<oscope[0].i))&&typed.length<=order.length;
  const ordinaryReached=vendorCompleted&&oscope.length===1&&oscope[0].i>source[0]&&suppPrefix&&typed.length===order.length;
  const ordinaryCommands=oscope.length===1?commands(oscope[0].i+1,lines.length):[];
  const ordinaryExact=same(sorted(ordinaryCommands),sorted(ordinary));
  const codes=lines.reduce((n,l)=>n+(/\berror\s+TS[0-9]{4,5}\s*:/.test(l)?1:0),0);
  const observedFailures=lines.some(l=>/^\[ELIFECYCLE\]|^Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL/.test(l));
  const qualified=exitCode===0&&root.length===1&&source.length===1&&scopes.length===2&&vendorCompleted&&ordinaryReached&&ordinaryExact&&codes===0&&!observedFailures;
  let phase="unresolved";
  if(vendorReached&&!supplementalReached)phase="vendor-declaration";
  if(vendorCompleted&&suppPrefix&&!oscope.length&&typed.length)phase="supplemental";
  if(ordinaryReached)phase="ordinary";
  const missingNext=exitCode!==0&&phase==="supplemental"&&typed.length<order.length?order[typed.length]:null;
  return {originalExitCode:exitCode,qualified,phase,rootCommandObserved:root.length===1,sourceCommandObserved:source.length===1,
    vendor:{reached:vendorReached,completed:vendorCompleted,expected:vendor.length},
    supplemental:{expected:order.length,observed:typed.map(t=>t.config),prefixVerified:suppPrefix,completed:ordinaryReached},
    ordinary:{reached:ordinaryReached,expected:ordinary.length,observedCommandCount:ordinaryCommands.length,commandMultisetExact:ordinaryExact,expectedDistinctConfigs:28},
    expectedUniqueSemanticProjects:49,qualifiedUniqueSemanticProjects:qualified?49:null,individualCompilerExitReceipts:false,qualificationBasis:"actual aggregate original exit, known serial callers and complete observed invocation transcript",scopeRows:scopes.length,diagnosticHeaders:codes,observedFailures,
    nextProvablyUnenteredSupplemental:missingNext};
}
function packagesBound() {
  return Object.entries(scope.ordinaryCallers).map(([base,row])=>({base,name:row.name,typecheckScript:row.script,buildTypesScript:row.buildTypes}));
}
function ordinaryFailedWorkspace(lines,root,trace) {
  if(trace.phase!=="ordinary"||trace.originalExitCode===0)return null;
  const wrappers=lines.flatMap((l,i)=>l==="Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL"?[i]:[]);
  const footers=lines.flatMap((l,i)=>/^\s*× "pnpm recursive run" failed in /.test(l)?[i]:[]);
  if(wrappers.length!==1||footers.length!==1||footers[0]<=wrappers[0])return null;
  const footer=footers[0],wrapper=wrappers[0];
  let cwd=/^\s*× "pnpm recursive run" failed in (.+)$/.exec(lines[footer])?.[1];
  let pos=footer+1;
  for(;pos<lines.length;pos++) {
    const more=/^\s*│ (.+)$/.exec(lines[pos]); if(!more)break; cwd+=more[1];
  }
  const after=lines.slice(pos).filter(l=>l.trim());
  // One or both pnpm nesting wrappers may report ELIFECYCLE; never parse their content.
  if(after.length<1||after.length>2||after.some(l=>!/^\[ELIFECYCLE\] Command failed with exit code [1-9][0-9]*\.$/.test(l)))return null;
  const candidates=packagesBound().filter(p=>root+"/"+p.base===cwd);
  if(candidates.length!==1)return null;
  const workspace=candidates[0], directory=path.join(root,workspace.base);
  if(fs.realpathSync.native(directory)!==directory||!fs.lstatSync(directory).isDirectory())return null;
  let end=wrapper-1; while(end>0&&!lines[end].trim())end--;
  if(!/^\[ELIFECYCLE\] Command failed with exit code [1-9][0-9]*\.$/.test(lines[end]))return null;
  let from=end-1; while(from>=0&&!lines[from].startsWith("$ "))from--;
  if(lines[from]!=="$ "+workspace.typecheckScript)return null;
  return {workspace,from:from+1,to:end};
}
function diagnosticRows(root,tracked,lines,trace) {
  const packageList=packagesBound(), bound=ordinaryFailedWorkspace(lines,root,trace);
  const result=[];
  let count=0, omitted=0, unresolved=0;
  const prefix=/^([A-Za-z0-9_@./-]+)\s+(?:typecheck|build:types|build|lint):\s*/;
  for(let i=0;i<lines.length;i++) {
    const text=lines[i]; if(!/\berror\s+TS[0-9]{4,5}\s*:/.test(text))continue;
    count++;
    let row=typeDiagnosticLocation(text,root,tracked,packageList,bound&&i>=bound.from&&i<bound.to?bound.workspace:null);
    // Supplemental compiler's pinned invocation runs with cwd=root. Only
    // its explicit root header may be resolved by this separate evidence.
    if(trace.phase==="supplemental"&&!prefix.test(text.trimStart())) {
      const m=/^([A-Za-z0-9_@./-]+)\((\d+),(\d+)\)\s*:\s*error (TS[0-9]{4,5}):/.exec(text);
      if(m&&tracked.has(m[1]))row={code:m[4],file:m[1],line:Number(m[2]),column:Number(m[3]),resolution:"supplemental-root-tracked"};
    }
    if(row?.file) {
      // Re-verify actual source location, returning only coordinates.
      try {
        const raw=fs.readFileSync(plain(root,row.file),"utf8").split(/\r?\n/);
        if(row.line<1||row.line>raw.length||row.column<1||row.column>raw[row.line-1].length+1)row={code:row.code,resolution:"coordinate-not-proven"};
      } catch {row={code:row.code,resolution:"product-source-not-proven"};}
    }
    if(!row?.file)unresolved++;
    if(!row)row={resolution:"compiler-header-unresolved"};
    if(result.length<8192)result.push(row); else omitted++;
  }
  return {count,omitted,unresolved,rows:result,ordinaryFailureWorkspace:bound?.workspace.base??null,ordinaryFailureConfigs:bound?scope.ordinaryCallers[bound.workspace.base].configs:null};
}
async function failureLocation(root,dir,ts) {
  const log=readBoundLog(dir,"typecheck.log");
  const receipt=JSON.parse(fs.readFileSync(path.join(dir,"public/summary.json"),"utf8"));
  const previous=receipt.stages.find(s=>s.name==="typecheck");
  assert(previous?.supervisor?.outcome==="child-exit"&&previous.supervisor.drained===true&&Number.isSafeInteger(previous.exit?.code)&&previous.exit.code>0&&previous.exit.code<124);
  const member=JSON.parse(fs.readFileSync(path.join(dir,"membership-proof.json"),"utf8"));
  const order=member.membership.supplementalOrder, trace=semanticTrace(log.lines,order,previous.exit.code);
  if(log.truncated){trace.qualified=false;trace.nextProvablyUnenteredSupplemental=null;trace.transcriptTruncated=true;}
  const census=gitCensus(root), tracked=new Set(census.tracked);
  const original=diagnosticRows(root,tracked,log.lines,trace);
  const configs=trace.phase==="supplemental"&&trace.supplemental.prefixVerified?[trace.supplemental.observed.at(-1)]:original.ordinaryFailureConfigs??[];
  const locations=[];
  for(const p of configs.filter(Boolean)) {
    const file=plain(root,p);
    const parsed=ts.readConfigFile(file,ts.sys.readFile);
    assert.equal(parsed.error,undefined);
    const result=ts.parseJsonConfigFileContent(parsed.config,ts.sys,path.dirname(file),{},file);
    const direct=new Set(result.fileNames.map(f=>rel(root,f)));
    locations.push({config:p,directRootCount:direct.size,diagnosticDirectMembers:original.rows.filter(r=>r.file&&direct.has(r.file)).map(r=>({file:r.file,line:r.line,column:r.column,code:r.code})),configErrors:result.errors.map(r=>"TS"+r.code)});
  }
  let independent={status:"not run",reason:"no exact provably-unentered next supplemental project; no ordinary recompile guessed"};
  const next=trace.nextProvablyUnenteredSupplemental;
  if(next) {
    assert(Object.hasOwn(scope.supplemental,next)&&!trace.supplemental.observed.includes(next));
    const {compileProject}=await import(pathToFileURL(path.join(root,"scripts/typecheck-supplemental.mjs")).href);
    let output="";
    // At most one genuinely unreached next supplemental compiler; exact original compiler function, no recompile of completed projects.
    const code=compileProject(root,next,text=>{output=text;});
    const independentTrace={phase:"supplemental",originalExitCode:code};
    independent={status:code===0?"passed independent diagnostic only":"failed independent diagnostic only",config:next,exitCode:code,
      logSHA256:sha(output),diagnostics:diagnosticRows(root,tracked,stripVTControlCharacters(output).split(/\r?\n/),independentTrace)};
  }
  writeReceipt(dir,"failure-location-proof",{originalRootStillFailed:true,originalTypecheckLog:{bytes:log.bytes,sha256:log.sha256},trace,original,locations,independent});
}
export function rootTrace(root,dir,exit) {
  const log=readBoundLog(dir,"typecheck.log");
  const membership=JSON.parse(fs.readFileSync(path.join(dir,"membership-proof.json"),"utf8"));
  const trace=semanticTrace(log.lines,membership.membership.supplementalOrder,exit);
  if(log.truncated){trace.qualified=false;trace.qualifiedUniqueSemanticProjects=null;trace.nextProvablyUnenteredSupplemental=null;}
  return {...trace,logBytes:log.bytes,observedLogSHA256:log.sha256,transcriptTruncated:log.truncated,...(exit!==0?{diagnostics:diagnosticRows(root,new Set(gitCensus(root).tracked),log.lines,trace)}:{})};
}
function instrumentControls(dir) {
  const order=Object.keys(scope.supplemental).sort(),ordinary=Object.values(scope.ordinaryCallers),vendor=ordinary.filter(p=>p.buildTypes);
  const synthetic=["$ "+scope.rootCommand,"Scope: "+vendor.length+" of "+(ordinary.length+1)+" workspace projects",...vendor.map(p=>"$ "+p.buildTypes),"$ "+scope.sourceCommand,...order.map(p=>"TypeScript: "+p),"Scope: "+ordinary.length+" of "+(ordinary.length+1)+" workspace projects",...ordinary.map(p=>"$ "+p.script)];
  const tests=[
    ["complete semantic transcript plus exit0",()=>semanticTrace(synthetic,order,0).qualified===true],
    ["same complete but real nonzero not green",()=>semanticTrace(synthetic,order,1).qualified===false],
    ["missing actual supplemental cannot green",()=>semanticTrace(synthetic.filter(l=>l!=="TypeScript: "+order[3]),order,0).qualified===false],
    ["missing one ordinary invocation cannot green",()=>semanticTrace(synthetic.slice(0,-1),order,0).qualified===false],
    ["duplicate supplemental cannot green",()=>semanticTrace([...synthetic,"TypeScript: "+order[0]],order,0).qualified===false],
    ["uncertified root command cannot green",()=>semanticTrace(synthetic.slice(1),order,0).qualified===false],
    ["supplemental failure next never-observed exact config",()=>semanticTrace(synthetic.slice(0,synthetic.indexOf("TypeScript: "+order[1])),order,1).nextProvablyUnenteredSupplemental===order[1]],
    ["actual 1 failing target allowed, extra test not allowed",()=>tapFacts("not ok 1 - fixed\n# tests 1\n# pass 0\n# fail 1\n# cancelled 0\n# skipped 0\n# todo 0",["fixed"],false).qualified],
    ["duplicate test cannot green",()=>!tapFacts("ok 1 - fixed\nok 2 - fixed\n# tests 2\n# pass 2\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0",["fixed"],true).qualified],
    ["skipped test cannot stand for new pass",()=>!tapFacts("ok 1 - fixed # SKIP\n# tests 1\n# pass 0\n# fail 0\n# cancelled 0\n# skipped 1\n# todo 0",["fixed"],true).qualified],
  ];
  const rows=tests.map(([name,fn])=>({name,passed:fn()===true}));
  writeReceipt(dir,"instrument-controls-proof",{diagnosticOnly:true,rows,passed:rows.filter(r=>r.passed).length});
  assert(rows.every(r=>r.passed),"controller negative controls not qualified");
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [mode,root,dir]=process.argv.slice(2);
  assert.equal(process.argv.length,5);
  assert.equal(root,process.env.HUHU_QA_PRODUCT_DIR);
  assert.equal(dir,process.env.HUHU_QA_REPORT_DIR);
  assert.equal(fs.realpathSync.native(dir),dir);
  const {ts,typescript}=physical(root);
  if(mode==="instrument-controls")instrumentControls(dir);
  else if(mode==="old-declaration")await oldDeclaration(root,dir,ts);
  else if(mode==="membership")await membership(root,dir,ts,typescript);
  else if(mode==="format-proof")formatProof(root,dir,ts);
  else if(mode==="failure-location")await failureLocation(root,dir,ts);
  else throw Error("unexpected qualification stage");
}

export function typeDiagnosticLocation(text,product,tracked,packages,serialWorkspace=null) {
  let tail=text.trimStart(), workspace=null, invalidWorkspace=false, prefixSeen=false;
  const canonical=(base,raw)=>{
    if(typeof raw!=="string"||raw.length>600||! /^[A-Za-z0-9_@./-]+$/.test(raw))return null;
    if(raw.startsWith("/")||/^[A-Za-z]:/.test(raw))return null;
    const value=path.posix.normalize(base?base+"/"+raw:raw);
    return value==="."?"":value===".."||value.startsWith("../")||value.startsWith("/")?null:value;
  };
  const packageAt=(base)=>packages.filter(p=>p.base===base);
  const prefixPattern=/^([A-Za-z0-9_@./-]+)\s+(?:typecheck|build|lint):\s*/;
  for(let n=0;n<8;n++){
    const prefix=prefixPattern.exec(tail);
    if(!prefix)break;
    prefixSeen=true;
    tail=tail.slice(prefix[0].length);
    if(invalidWorkspace)continue;
    const ref=prefix[1], candidates=new Map();
    // PNPM's first prefix is relative to the workspace root. A nested prefix
    // may be relative to its outer package or an actual root-relative package;
    // accept the unique manifest identity, never choose between two plausible CWDs.
    const bases=workspace?[canonical(workspace.base,ref),canonical("",ref)]:[canonical("",ref)];
    for(const base of new Set(bases))if(base!==null)for(const p of packageAt(base))candidates.set(p.base,p);
    for(const p of packages)if(p.name===ref)candidates.set(p.base,p);
    if(candidates.size!==1){invalidWorkspace=true;workspace=null;}else workspace=[...candidates.values()][0];
  }
  if(prefixPattern.test(tail)){invalidWorkspace=true;workspace=null;}
  const serialBound=!prefixSeen&&!invalidWorkspace&&Boolean(serialWorkspace);
  if(serialBound)workspace=serialWorkspace;
  const error=/\berror\s+(TS[0-9]{4,5})\s*:/.exec(tail);
  if(!error)return null;
  const identity=workspace?{workspacePackage:workspace.name,...(workspace.base?{workspace:workspace.base}:{}),
    ...(serialBound?{workspaceEvidence:"verified-serial-failure-footer",workspaceScopeCounts:workspace.scopeCounts}:{})}:{};
  const unresolved=(reason)=>({code:error[1],resolution:reason,...identity});
  const header=/^(.{1,600}?)\((\d+),(\d+)\)\s*:\s*error\s+(TS[0-9]{4,5})\s*:/.exec(tail)
      ?? /^(.{1,600}?):(\d+):(\d+)\s*(?:-\s*|:\s*)error\s+(TS[0-9]{4,5})\s*:/.exec(tail);
  if(!header)return unresolved("unresolved-diagnostic-header");
  if(invalidWorkspace)return unresolved("unresolved-package-prefix");
  const raw=header[1].replaceAll("\\","/"), root=product.replaceAll("\\","/").replace(/\/$/,"");
  const number=(v)=>{const n=Number(v);return Number.isSafeInteger(n)&&n>0&&n<=1000000?n:null;};
  const line=number(header[2]),column=number(header[3]);
  if(!line||!column)return unresolved("unresolved-coordinate");
  const resolved=(file,resolution)=>({code:header[4],file,line,column,resolution,...identity});
  if(raw.startsWith(root+"/")){
    const file=canonical("",raw.slice(root.length+1));
    return file&&tracked.has(file)?resolved(file,"absolute-product-path"):unresolved("unresolved-product-path");
  }
  if(raw.startsWith("/")||/^[A-Za-z]:/.test(raw))return unresolved("unresolved-outside-product");
  if((prefixSeen||serialBound)&&workspace){
    // Resolve before excluding parent segments, because tsc can legitimately
    // report ../another-package/src/file.ts from this known package directory.
    const file=canonical(workspace.base,raw);
    return file&&tracked.has(file)?resolved(file,serialBound?"serial-failed-workspace-relative-path":"package-relative-path"):unresolved("unresolved-package-relative-path");
  }
  const value=canonical("",raw);
  if(!value||raw.split("/").includes(".."))return unresolved("unresolved-relative-path");
  const suffix=[...tracked].filter(f=>f===value||f.endsWith("/"+value));
  if(suffix.length!==1)return unresolved(suffix.length?"unresolved-ambiguous-path":"unresolved-relative-path");
  if(suffix[0]!==value&&!value.includes("/"))return unresolved("unresolved-insufficient-suffix");
  return resolved(suffix[0],suffix[0]===value?"root-tracked-path":"unique-tracked-suffix");
}
