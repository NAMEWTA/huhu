import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {stripVTControlCharacters} from "node:util";
const hash=s=>crypto.createHash("sha256").update(s).digest("hex");
// Output is source identity and controlled categories only. No command text, message, fixture, log or absolute path.
const qualityKinds = new Set(["typecheck","lint","format","product-build","web-build"]);
const fixedErrorTypes = ["ERR_MODULE_NOT_FOUND","ERR_PACKAGE_PATH_NOT_EXPORTED","MODULE_NOT_FOUND","ERR_UNKNOWN_FILE_EXTENSION","ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL","ELIFECYCLE","TS6059"];
const fixedSymbols = ["open","close","dialog","expect","activeElement","querySelector","querySelectorAll","readFileSync","setDisplayRules","displayPreferences","rejects","toThrow","VERSION_CONFLICT","consume","canRead","length","value","undefined","null"];
// A tsc diagnostic's source is the anchored compiler header, not a path from
// its explanatory text. PNPM may prefix recursive/nested package-relative
// commands; resolve those against the actual tracked package manifests only.
// Never carry an implicit package between interleaved recursive output lines.
// pnpm 12 native recursive output with explicit workspace-concurrency=1 has
// no inline package prefix in a failing child. The first-fail footer names
// its actual cwd (possibly line-wrapped). Bind ONLY the last failed command's
// error block to one exact tracked manifest; never infer earlier or parallel
// output contexts and never publish the raw footer, cwd or command.
// The exact root manifest pins two serial commands. Scope counts are
// independently reconstructed from regular tracked workspace manifests and
// the explicit pnpm-workspace package globs; neither footer nor log invents
// a project, vendor script or workspace owner.
function serialWorkspaceInventory(product,tracked,packages) {
  const workspaceFile="pnpm-workspace.yaml";
  if(!tracked.has(workspaceFile)||!tracked.has("package.json"))return null;
  const anchor=path.join(product,workspaceFile);
  try{
    if(fs.realpathSync.native(product)!==product||fs.realpathSync.native(anchor)!==anchor||!fs.lstatSync(anchor).isFile())return null;
    const text=fs.readFileSync(anchor,"utf8");
    const lines=text.split(/\r?\n/);
    const rows=lines.flatMap((line,i)=>line==="packages:"?[i]:[]);
    if(rows.length!==1)return null;
    const globs=[];
    for(let i=rows[0]+1;i<lines.length;i++){
      const line=lines[i];
      if(!line.trim()||/^\s*#/.test(line))continue;
      if(/^[A-Za-z][A-Za-z0-9_-]*:/.test(line))break;
      const m=/^  - (apps|packages|plugins|vendor|examples\/plugins)\/\*$/.exec(line);
      if(!m)return null;
      globs.push(m[1]);
    }
    if(!globs.includes("packages")||!globs.includes("vendor")||new Set(globs).size!==globs.length)return null;
    const isWorkspace=(base)=>base===""||globs.some(g=>base.startsWith(g+"/")&&/^[A-Za-z0-9_-]+$/.test(base.slice(g.length+1)));
    const baseFor=p=>p==="package.json"?"":p.endsWith("/package.json")?path.posix.dirname(p):null;
    const bases=[...tracked].map(baseFor).filter(b=>b!==null&&isWorkspace(b));
    if(!bases.includes("")||new Set(bases).size!==bases.length||bases.length<3||bases.length>512)return null;
    const projectRows=[];
    for(const base of bases){
      const candidates=packages.filter(p=>p.base===base);
      if(candidates.length!==1)return null;
      const manifest=path.join(product,base,"package.json");
      if(fs.realpathSync.native(manifest)!==manifest||!fs.lstatSync(manifest).isFile())return null;
      projectRows.push(candidates[0]);
    }
    if(new Set(projectRows.map(p=>p.name)).size!==projectRows.length)return null;
    const root=projectRows.find(p=>p.base==="");
    if(root?.packageManager!=="pnpm@12.10.1")return null;
    const vendor=projectRows.filter(p=>p.base.startsWith("vendor/"));
    if(!vendor.length||vendor.some(p=>typeof p.buildTypesScript!=="string"||!p.buildTypesScript.trim()))return null;
    return {root,workspace:projectRows.filter(p=>p.base!==""),vendor,total:projectRows.length};
  }catch{return null;}
}

export function serialFailedTypecheckWorkspace(lines, product, tracked, packages) {
  const serial='pnpm --workspace-concurrency=1 --filter "./vendor/*" run build:types && pnpm -r --workspace-concurrency=1 run typecheck';
  const inventory=serialWorkspaceInventory(product,tracked,packages);
  if(!inventory||inventory.root.typecheckScript!==serial)return null;
  const indices=(match)=>lines.flatMap((line,i)=>match(line)?[i]:[]);
  const starts=indices(line=>line==="$ "+serial);
  const wrappers=indices(line=>line==="Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL");
  const footers=indices(line=>/^\s*× "pnpm recursive run" failed in /.test(line));
  if(starts.length!==1||wrappers.length!==1||footers.length!==1)return null;
  const footer=footers[0],wrapper=wrappers[0],rootStart=starts[0];
  if(footer<=wrapper||wrapper<=rootStart||lines.slice(wrapper+1,footer).some(l=>l.trim()))return null;
  let cwd=/^\s*× "pnpm recursive run" failed in (.+)$/.exec(lines[footer])?.[1];
  if(!cwd)return null;
  let afterFooter=footer+1;
  for(;afterFooter<lines.length;afterFooter++){
    const next=/^\s*│ (.+)$/.exec(lines[afterFooter]);
    if(!next)break;
    cwd+=next[1];
  }
  const after=lines.slice(afterFooter).filter(line=>line.trim());
  if(after.length!==1||!/^\[ELIFECYCLE\] Command failed with exit code [1-9][0-9]*\.$/.test(after[0]))return null;
  const root=product.replaceAll("\\","/").replace(/\/$/,"");
  const candidates=inventory.workspace.filter(p=>root+"/"+p.base===cwd.replaceAll("\\","/"));
  if(candidates.length!==1)return null;
  const workspace=candidates[0];
  // The actual emitting directory must also be the canonical regular project.
  try{
    const directory=path.join(product,workspace.base);
    if(fs.realpathSync.native(directory)!==directory||!fs.lstatSync(directory).isDirectory())return null;
  }catch{return null;}
  let end=wrapper-1;
  while(end>rootStart&&!lines[end].trim())end--;
  if(!/^\[ELIFECYCLE\] Command failed with exit code [1-9][0-9]*\.$/.test(lines[end]))return null;
  let command=end-1;
  while(command>rootStart&&!lines[command].startsWith("$ "))command--;
  if(command<=rootStart)return null;
  const scopes=indices(line=>/^Scope: [0-9]+ of [0-9]+ workspace projects$/.test(line));
  // The pinned pnpm emits no Scope for one selected vendor, and exactly
  // one additional preceding Scope when multiple vendors are selected.
  const vendorCount=inventory.vendor.length,typecheckCount=inventory.workspace.length,total=inventory.total;
  const scopeCount=(i,n)=>lines[i]==="Scope: "+n+" of "+total+" workspace projects";
  const count=vendorCount===1?1:2;
  if(scopes.length!==count||scopes[0]<=rootStart||scopes.at(-1)>=command||
    !scopeCount(scopes.at(-1),typecheckCount))return null;
  if(count===2&&(!scopeCount(scopes[0],vendorCount)||scopes[0]>=scopes[1]||
    lines.slice(rootStart+1,scopes[0]).some(line=>line.trim())))return null;
  const commands=(from,to)=>lines.slice(from,to).filter(line=>line.startsWith("$ ")).map(line=>line.slice(2));
  const vendorObserved=commands(count===2?scopes[0]+1:rootStart+1,scopes.at(-1));
  const vendorExpected=inventory.vendor.map(p=>p.buildTypesScript);
  if(JSON.stringify(vendorObserved.sort())!==JSON.stringify(vendorExpected.sort()))return null;
  const first=lines.slice(count===2?scopes[0]+1:rootStart+1,scopes.at(-1));
  if(first.some(line=>/^\[ELIFECYCLE\]|^Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL|^\s*× "pnpm recursive run" failed in /.test(line)))return null;
  // The first serial command reached its second Scope only after its
  // successful vendor phase; the last failed child must match one actual
  // workspace typecheck script. Earlier commands cannot consume that footer.
  if(typeof workspace.typecheckScript!=="string"||lines[command]!=="$ "+workspace.typecheckScript||
    lines.slice(command+1,end).some(line=>/^\[ELIFECYCLE\]/.test(line)))return null;
  const previous=commands(scopes.at(-1)+1,command), possible=inventory.workspace.filter(p=>p.base!==workspace.base&&typeof p.typecheckScript==="string").map(p=>p.typecheckScript);
  for(const observed of previous){const i=possible.indexOf(observed);if(i<0)return null;possible.splice(i,1);}
  if(lines.slice(scopes.at(-1)+1,command).some(line=>/^\[ELIFECYCLE\]|^Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL/.test(line)))return null;
  if(!lines.slice(command+1,end).some(line=>/\berror\s+TS[0-9]{4,5}\s*:/.test(line)))return null;
  return {workspace:{...workspace,scopeCounts:{vendor:vendorCount,typecheck:typecheckCount,total,observed:count}},from:command+1,to:end};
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

export function compilerHeaderCounts(detailed, derived) {
  const key=row=>typeof row.file==="string"&&Number.isSafeInteger(row.line)&&row.line>0&&Number.isSafeInteger(row.column)&&row.column>0&&/^TS[0-9]{4,5}$/.test(row.code??"")?
    JSON.stringify([row.file,row.line,row.column,row.code]):null;
  const headerKeys=detailed.map(key).filter(Boolean);
  const derivedRows=derived.filter(row=>row.kind==="typescript-error");
  const derivedKeys=derivedRows.map(key).filter(Boolean);
  const a=new Set(headerKeys), b=new Set(derivedKeys);
  return {headerRows:detailed.length,locatedHeaderRows:headerKeys.length,uniqueLocatedHeaders:a.size,duplicateLocatedHeaderRows:headerKeys.length-a.size,
    unlocatedHeaderRows:detailed.length-headerKeys.length,derivedRows:derivedRows.length,unlocatedDerivedRows:derivedRows.length-derivedKeys.length,locatedDerivedRows:derivedKeys.length,uniqueLocatedDerived:b.size,duplicateLocatedDerivedRows:derivedKeys.length-b.size,
    headerOnly:[...a].filter(k=>!b.has(k)).length,derivedOnly:[...b].filter(k=>!a.has(k)).length};
}
export function qualityDiagnostics(stage, log, product, trackedFiles, exitCode=null) {
  if (!qualityKinds.has(stage)) throw Error("unknown quality diagnostic stage");
  const tracked = new Set(trackedFiles);
  const byName=new Map();
  for(const f of tracked){const name=path.posix.basename(f);const rows=byName.get(name)??[];rows.push(f);byName.set(name,rows);}
  const size = fs.statSync(log).size;
  const cap = 12 * 1024 * 1024;
  let bytes;
  if (size <= cap) bytes=fs.readFileSync(log);
  else {
    const fd=fs.openSync(log,"r");
    try {
      const first=Buffer.alloc(cap/2),last=Buffer.alloc(cap/2);
      fs.readSync(fd,first,0,first.length,0);fs.readSync(fd,last,0,last.length,size-last.length);
      bytes=Buffer.concat([first,Buffer.from("\n"),last]);
    } finally { fs.closeSync(fd); }
  }
  const lines=stripVTControlCharacters(bytes.toString("utf8")).split(/\r?\n/);
  const packageNames=new Set();
  const packages=[];
  for(const p of tracked){
    if(p!=="package.json"&&!p.endsWith("/package.json"))continue;
    try {
      const data=JSON.parse(fs.readFileSync(path.join(product,p),"utf8"));
      const name=data.name;
      if(typeof name==="string"&&/^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(name)){
        packageNames.add(name);packages.push({base:p==="package.json"?"":path.posix.dirname(p),name,
          typecheckScript:data.scripts?.typecheck,buildTypesScript:data.scripts?.["build:types"],packageManager:data.packageManager});
      }
      for(const key of ["dependencies","devDependencies","peerDependencies","optionalDependencies"]){
        for(const n of Object.keys(data[key]??{}))if(/^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(n))packageNames.add(n);
      }
    }catch{}
  }
  const result=[],seen=new Set();
  const max=stage==="typecheck"?4096:stage==="lint"?1024:100;
  let omittedUnique=0;
  const detailedTypeErrors=[], lintChecks=[], detailedLint=[];
  let typeErrorLines=0, omittedTypeRows=0, omittedLintRows=0;
  const qualityLimit=8192;
  function addDetailed(list,row,kind){
    if(list.length>=qualityLimit){
      if(kind==="type")omittedTypeRows++;else omittedLintRows++;
      return;
    }
    list.push(Object.fromEntries(Object.entries(row).filter(([,v])=>v!==null&&v!==undefined&&v!=="")));
  }
  function noteLintCheck(name,state,extra={}){
    const row={name,state,...extra};
    if(!lintChecks.some(v=>JSON.stringify(v)===JSON.stringify(row)))lintChecks.push(row);
  }
  function add(row) {
    if(!row.file && !row.code && !row.package && !row.requestedRepoPath && !row.kind)return;
    const clean=Object.fromEntries(Object.entries(row).filter(([,v])=>v!==null&&v!==undefined&&v!==""));
    const key=JSON.stringify(clean);
    if(seen.has(key))return;
    seen.add(key);
    if(result.length>=max){omittedUnique++;return;}
    result.push(clean);
  }
  function trackedPath(raw,workspace) {
    if(typeof raw!=="string"||raw.length>600)return null;
    let value=raw.replaceAll("\\","/");
    if(value.startsWith(product.replaceAll("\\","/")+"/"))value=value.slice(product.length+1);
    else if(value.startsWith("/")||/^[A-Za-z]:/.test(value))return null;
    value=path.posix.normalize(value);
    if(!/^[A-Za-z0-9_@./-]+$/.test(value)||value.startsWith("../")||value.includes("/../"))return null;
    if(tracked.has(value))return value;
    if(workspace) {
      const candidate=path.posix.normalize(workspace+"/"+value);
      if(tracked.has(candidate))return candidate;
    }
    const suffix=(byName.get(path.posix.basename(value))??[]).filter(p=>p.endsWith("/"+value));
    return suffix.length===1?suffix[0]:null;
  }
  function owner(file){
    if(!file)return null;
    return packages.filter(p=>!p.base||file.startsWith(p.base+"/")).sort((a,b)=>b.base.length-a.base.length)[0]?.name??null;
  }
  function provenSpecifier(spec,file){
    if(typeof spec!=="string"||spec.length>240||!/^[A-Za-z0-9_@./-]+$/.test(spec)||!file||!tracked.has(file))return null;
    try {
      const importer=fs.readFileSync(path.join(product,file),"utf8");
      return importer.includes(JSON.stringify(spec))||importer.includes("'"+spec+"'")?spec:null;
    }catch{return null;}
  }
  function requestModule(spec,file){
    if(typeof spec!=="string"||spec.length>240||!/^[A-Za-z0-9_@./-]+$/.test(spec))return {};
    if(spec.startsWith("./")||spec.startsWith("../")){
      if(!file)return {};
      const resolved=path.posix.normalize(path.posix.dirname(file)+"/"+spec);
      if(resolved.startsWith("../")||resolved.startsWith("/")||resolved.includes("/../"))return {};
      // A missing target is reportable only when the exact legal relative import is in the pinned tracked importer.
      try {
        const importer=fs.readFileSync(path.join(product,file),"utf8");
        if(!importer.includes(JSON.stringify(spec))&&!importer.includes("'"+spec+"'"))return {};
        return {requestedRepoPath:resolved,package:owner(file)};
      }catch{return {};}
    }
    const parts=spec.split("/");
    const name=spec.startsWith("@")?parts.slice(0,2).join("/"):parts[0];
    return packageNames.has(name)?{package:name}:{};
  }
  const lineNumber=(n)=>{const v=Number(n);return Number.isSafeInteger(v)&&v>0&&v<=1000000?v:null;};
  const pathPattern=/(?:[A-Za-z]:)?\/?(?:[A-Za-z0-9_@.-]+\/)*[A-Za-z0-9_@.-]+\.(?:[cm]?[jt]sx?|css|json|md|mjs|cjs|yaml|yml)(?::(\d+)(?::(\d+))?|\((\d+),(\d+)\))?/g;
  // The two builds execute their original PNPM commands. Decode actual Vite/Rollup/esbuild product errors
  // separately from PNPM lifecycle wrappers, and only publish a legal source/module/symbol identity.
  const building=stage==="product-build"||stage==="web-build";
  const layers=new Map(), productErrors=[], wrapperErrors=[];
  let observedPackage=null, tool="pnpm", phase="original-command", pendingProduct=null, productOccurrence=0;
  function packageFromRef(raw){
    if(typeof raw!=="string")return null;
    const f=trackedPath(raw,null);
    if(f)return owner(f);
    const direct=requestModule(raw,null).package;
    if(direct)return direct;
    const matches=[...raw.replaceAll("\\","/").matchAll(/(?:^|\/)node_modules\/((?:@[A-Za-z0-9_.-]+\/)?[A-Za-z0-9_.-]+)/g)];
    for(const m of matches.reverse())if(packageNames.has(m[1]))return m[1];
    return null;
  }
  function realSymbol(raw,file){
    if(typeof raw!=="string"||!/^[A-Za-z_$][A-Za-z0-9_$]{0,100}$/.test(raw)||!file||!tracked.has(file))return null;
    try{
      const source=fs.readFileSync(path.join(product,file),"utf8");
      const escaped=[...raw].map(c=>c==="$"?"\\$":c).join("");
      return new RegExp("(^|[^A-Za-z0-9_$])"+escaped+"([^A-Za-z0-9_$]|$)").test(source)?raw:null;
    }catch{return null;}
  }
  function importForSymbol(raw,file){
    if(!realSymbol(raw,file))return {};
    try{
      const src=fs.readFileSync(path.join(product,file),"utf8");
      for(const m of src.matchAll(/(?:\bimport\s+|\bexport\s+)[^;]{0,3000}?\bfrom\s*["']([^"']+)["']/g)){
        const before=m[0].split(/\bfrom\s*["']/)[0];
        const safe=[...raw].map(c=>c==="$"?"\\$":c).join("");
        if(new RegExp("(^|[^A-Za-z0-9_$])"+safe+"([^A-Za-z0-9_$]|$)").test(before))return requestModule(m[1],file);
      }
    }catch{}
    return {};
  }
  function missingRepoPath(raw){
    if(typeof raw!=="string"||raw.length>600)return null;
    let p=raw.replaceAll("\\","/");
    if(p.startsWith("file://"))p=p.slice(7);
    if(p.startsWith(product.replaceAll("\\","/")+"/"))p=p.slice(product.length+1);
    else if(p.startsWith("/")||/^[A-Za-z]:/.test(p))return null;
    p=path.posix.normalize(p);
    if(!/^(?:apps|packages|plugins|scripts)\/[A-Za-z0-9_@./-]+$/.test(p)||p.includes("/../"))return null;
    // Only a canonical path in a known tracked workspace/source directory is publishable, even when the file is missing.
    const parent=path.posix.dirname(p);
    if(![...tracked].some(f=>f.startsWith(parent+"/"))&&!packages.some(v=>v.base&&p.startsWith(v.base+"/")))return null;
    return p;
  }
  function identifyLayer(){
    return {package:observedPackage,tool,phase};
  }
  function noteLayer(){
    const id=JSON.stringify(identifyLayer());
    if(!layers.has(id))layers.set(id,{...identifyLayer(),firstProductError:null,wrapperErrors:[]});
    return layers.get(id);
  }
  function recordProductError(row){
    if(!building)return;
    const layer=noteLayer();
    const safe=Object.fromEntries(Object.entries({...row,layer:identifyLayer()}).filter(([,v])=>v!==null&&v!==undefined&&v!==""));
    const key=JSON.stringify(safe);
    if(!productErrors.some(v=>JSON.stringify(v)===key)&&productErrors.length<64)productErrors.push(safe);
    if(!layer.firstProductError)layer.firstProductError=safe;
    else if(layer.firstProductError.occurrence===safe.occurrence&&(!layer.firstProductError.file||!layer.firstProductError.symbol)&&(safe.file||safe.symbol))
      layer.firstProductError={...layer.firstProductError,...safe};
    add(safe);
  }
  function recordWrapper(code){
    const layer=noteLayer();
    if(!layer.wrapperErrors.includes(code))layer.wrapperErrors.push(code);
    const row={kind:"lifecycle-wrapper",code,layer:identifyLayer()};
    if(!wrapperErrors.some(v=>JSON.stringify(v)===JSON.stringify(row)))wrapperErrors.push(row);
  }
  const serialFailure=stage==="typecheck"&&size<=cap?serialFailedTypecheckWorkspace(lines,product,tracked,packages):null;
  let previous=null, styleFile=null, activeLintChecker=null;
  for(let i=0;i<lines.length;i++){
    const text=lines[i];
    if(building){
      const named=/^\s*>\s+((?:@[a-z0-9._-]+\/)?[a-z0-9._-]+)@[0-9][^ ]*\s+build\b/i.exec(text)?.[1]??null;
      if(named&&packageNames.has(named)){observedPackage=named;tool="pnpm";phase="package-build";pendingProduct=null;noteLayer();}
      if(/^\s*>\s*(?:pnpm.*?&&\s*)?electron-vite build\b/.test(text)){tool="electron-vite";phase="desktop-wrapper";noteLayer();}
      if(/\bvite v[0-9].*building SSR bundle/i.test(text)){tool="vite";phase="ssr-bundle";noteLayer();}
      else if(/\bvite v[0-9].*building.*production/i.test(text)){tool="vite";phase="renderer-or-web-bundle";noteLayer();}
      if(/\besbuild\b.*\bbuild/i.test(text)){tool="esbuild";phase="bundle";noteLayer();}
    }
    const work=/^((?:apps|packages|plugins)\/[a-zA-Z0-9_.-]+)\s+(?:typecheck|build|lint):/.exec(text)?.[1]??null;
    const ts=/\bTS[0-9]{4,5}\b/.exec(text)?.[0]??null;
    const lint= /\b(eslint|typescript-eslint|oxc|react|jsx-a11y|import|unicorn|jsdoc|vitest|nextjs|huhu-scheduling|huhu-shared-layout|huhu-date-inputs|huhu-terminal|huhu-plugin-boundaries)\(([a-z0-9-]{1,60})\)/.exec(text);
    const explicit=fixedErrorTypes.find(code=>text.includes(code))??null;
    const unresolved=/Could not resolve\s+["']([^"']+)["']\s+from\s+["']([^"']+)["']|Failed to resolve import\s+["']([^"']+)["']\s+from\s+["']([^"']+)["']|Cannot find (?:module|package)\s+["']([^"']+)["']/i.exec(text);
    const kind=ts?"typescript-error":lint?"lint-rule":unresolved?"module-resolution":explicit?"tool-error-code":/\b(?:SyntaxError|RollupError|TransformError|ParseError)\b/.test(text)?"syntax-or-transform":/\b(?:error|failed)\b|[×✖]/i.test(text)?"tool-error":null;
    const code=ts??(lint?lint[1]+"("+lint[2]+")":explicit);
    if(kind)previous={kind,code,index:i,workspace:work};
    const current=(kind?{kind,code,index:i,workspace:work}:previous&&i-previous.index<=8?previous:null);
    const matches=[...text.matchAll(pathPattern)];
    const typeLocation=stage==="typecheck"?typeDiagnosticLocation(text,product,tracked,packages,
      serialFailure&&i>=serialFailure.from&&i<serialFailure.to?serialFailure.workspace:null):null;
    // Never attribute a TypeScript diagnostic to a path appearing only in its
    // type explanation or later interleaved package continuation lines.
    const paths=stage==="typecheck"?(typeLocation?.file?[{file:typeLocation.file,line:typeLocation.line,column:typeLocation.column}]:[]):matches.map(m=>{const loc=/(?:\:\d+(?:\:\d+)?|\(\d+,\d+\))$/.exec(m[0]);const file=trackedPath(loc?m[0].slice(0,loc.index):m[0],work??current?.workspace);return {file,line:lineNumber(m[1]??m[3]),column:lineNumber(m[2]??m[4])};}).filter(row=>row.file);
    if(stage==="typecheck"&&/\berror\s+TS[0-9]{4,5}\s*:/.test(text)){
      typeErrorLines++;
      const row=paths[0]??{};
      const rawSpecifier=unresolved?.[1]??unresolved?.[3]??unresolved?.[5];
      const requestedSpecifier=provenSpecifier(rawSpecifier,row.file);
      addDetailed(detailedTypeErrors,{kind:"typescript-error",errorOrdinal:typeErrorLines,code:typeLocation?.code??ts,...row,
        resolution:typeLocation?.resolution??"unresolved-diagnostic-header",
        workspace:typeLocation?.workspace,workspacePackage:typeLocation?.workspacePackage,workspaceEvidence:typeLocation?.workspaceEvidence,workspaceScopeCounts:typeLocation?.workspaceScopeCounts,
        package:owner(row.file)??typeLocation?.workspacePackage??null,
        ...(requestedSpecifier&&{requestedSpecifier}),...requestModule(rawSpecifier,row.file)},"type");
    }
    if(ts&&paths.length){
      const named=/Property ['"]([A-Za-z_$][A-Za-z0-9_$]*)['"] does not exist|Cannot find name ['"]([A-Za-z_$][A-Za-z0-9_$]*)['"]/.exec(text);
      const row=paths[0],symbol=realSymbol(named?.[1]??named?.[2],row.file);
      if(symbol)add({kind:"typescript-error",code:ts,...row,symbol,package:owner(row.file)});
    }
    if(building){
      const rollup=/["']([A-Za-z_$][A-Za-z0-9_$]*)["'] is not exported by ["']([^"']+)["'](?:,?\s*imported by ["']([^"']+)["'])?/i.exec(text);
      const esbuild=/No matching export in ["']([^"']+)["'] for import ["']([A-Za-z_$][A-Za-z0-9_$]*)["']/i.exec(text);
      const missing=/Could not load\s+["']?([^"'\s]+)["']?(?:\s*\(imported by\s+([^)]*)\))?|ENOENT: no such file or directory, (?:open|stat|lstat) ['"]([^"']+)["']/i.exec(text);
      if(rollup||esbuild){
        const rawSymbol=rollup?.[1]??esbuild?.[2], exporter=rollup?.[2]??esbuild?.[1], importer=rollup?.[3];
        const file=trackedPath(importer,work)??paths.find(p=>p.file!==trackedPath(exporter,work))?.file??null;
        const exportFile=trackedPath(exporter,work);
        const row={occurrence:++productOccurrence,kind:"missing-export",file,exportFile,exporterPackage:packageFromRef(exporter),importerPackage:owner(file),symbol:realSymbol(rawSymbol,file),...importForSymbol(rawSymbol,file),line:paths.find(p=>p.file===file)?.line??null};
        pendingProduct={row,rawSymbol,index:i};
        recordProductError(row);
      }else if(missing){
        const requested=missing[1]??missing[3], importer=missing[2];
        const file=trackedPath(importer,work)??paths.find(p=>p.file!==trackedPath(requested,work))?.file??null;
        const row={occurrence:++productOccurrence,kind:"missing-source",file,missingRepoPath:missingRepoPath(requested),...requestModule(requested,file),importerPackage:owner(file),line:paths.find(p=>p.file===file)?.line??null};
        pendingProduct={row,index:i};recordProductError(row);
      }else if(unresolved){
        const spec=unresolved[1]??unresolved[3]??unresolved[5],from=unresolved[2]??unresolved[4];
        const file=stage==="typecheck"?(typeLocation?.file??null):(trackedPath(from,work)??paths[0]?.file??null);
        const row={occurrence:++productOccurrence,kind:"module-resolution",file,...requestModule(spec,file),...(packageFromRef(spec)?{package:packageFromRef(spec)}:{}),importerPackage:owner(file),line:paths.find(p=>p.file===file)?.line??null};
        pendingProduct={row,index:i};recordProductError(row);
      }else if(pendingProduct&&i-pendingProduct.index<=8&&paths.length&&!pendingProduct.row.file){
        const row=paths.find(p=>p.file!==pendingProduct.row.exportFile);
        if(row){
          const enriched={...pendingProduct.row,...row,importerPackage:owner(row.file),symbol:realSymbol(pendingProduct.rawSymbol,row.file),...importForSymbol(pendingProduct.rawSymbol,row.file)};
          pendingProduct.row=enriched;recordProductError(enriched);
        }
      }else if(paths.length&&/\b(?:SyntaxError|RollupError|TransformError|ParseError|Unexpected token|Build failed|ERROR:)\b/i.test(text)){
        const row=paths[0];recordProductError({occurrence:++productOccurrence,kind:"syntax-or-transform",...row,package:owner(row.file)});
      }
      if(explicit&&["ELIFECYCLE","ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL"].includes(explicit))recordWrapper(explicit);
    }
    if(stage==="lint"){
      const bare=text.trim();
      const totals=/\bFound (\d+) warnings? and (\d+) errors?\.?/.exec(text);
      if(totals)noteLintCheck("oxlint",Number(totals[2])?"failed":"passed",{warnings:Number(totals[1]),errors:Number(totals[2])});
      if(/lint 样例.*反证通过/.test(text))noteLintCheck("lint-rules-fixtures","passed");
      if(/(?:与 lint 样例不符|lint 样例预期至少有一个违规|lint 只检查了)/.test(text))
        noteLintCheck("lint-rules-fixtures","failed");
      if(/界面颜色检查：OK/.test(text))noteLintCheck("check-ui-colors","passed");
      if(/界面代码里有 \d+ 处硬编码颜色/.test(text)){
        activeLintChecker="check-ui-colors";
        noteLintCheck(activeLintChecker,"failed",{errors:Number(/有 (\d+) 处/.exec(text)?.[1])});
      }
      const checker=/\b(check-css-(?:layers|classes|ownership|duplicates))：([^\r\n]*)/.exec(text);
      if(checker){
        const failure=/^(\d+) 处(?:新增重复|问题)/.exec(checker[2]);
        if(failure){activeLintChecker=checker[1];noteLintCheck(checker[1],"failed",{errors:Number(failure[1])});}
        else if(checker[2].includes("通过")){activeLintChecker=null;noteLintCheck(checker[1],"passed");}
      }
      const loc=paths.find(row=>row.line)??paths[0];
      if(loc&&activeLintChecker&&activeLintChecker!=="check-css-ownership"){
        let rule=activeLintChecker;
        if(activeLintChecker==="check-css-layers"){
          if(text.includes("@import 必须带 layer(...)"))rule="css-layer-import";
          else if(text.includes("规则不在 @layer 内"))rule="css-unlayered-rule";
          else if(text.includes("层序声明与规定不一致"))rule="css-layer-order";
          else if(text.includes("不分层白名单里只能有第三方选择器"))rule="css-unlayered-owner";
        }
        const quotedImport=/@import 必须带 layer\(\.\.\.\)：["']([^"']+)["']/.exec(text)?.[1];
        const requestedSpecifier=provenSpecifier(quotedImport,loc.file);
        addDetailed(detailedLint,{kind:"repo-lint-source",checker:activeLintChecker,rule,...loc,
          ...(requestedSpecifier&&{requestedSpecifier}),...requestModule(quotedImport,loc.file)},"lint");
      }
      const authorBoundary=/\[([a-z][a-z0-9-]{0,60})\]\s+请使用 /.exec(text);
      if(authorBoundary&&loc&&new Set(["plugin-id-in-core","plugin-class-in-core","page-title-in-core","theme-branch","token-redefinition","shared-control-override","private-motion","literal-color","private-visual-alias"]).has(authorBoundary[1])){
        noteLintCheck("check-ui-authors","failed");
        addDetailed(detailedLint,{kind:"repo-lint-source",checker:"check-ui-authors",rule:authorBoundary[1],...loc},"lint");
      }
      const ownership=/^\s*类 \.([A-Za-z_][\w-]{0,100}) 定义在 ([A-Za-z0-9_+.-]+) 的样式里，却被 ([A-Za-z0-9_、.-]+) 使用/.exec(text);
      if(ownership&&activeLintChecker==="check-css-ownership"){
        const allowedOwners=new Set(["ui","editor","workbench",...packages.map(p=>p.base.split("/")[1]).filter(Boolean)]);
        const owners=ownership[2].split("+"),users=ownership[3].split("、");
        if([...owners,...users].every(v=>allowedOwners.has(v))){
          const name=ownership[1];
          const pattern=new RegExp("\\."+name+"(?![A-Za-z0-9_-])");
          const sourceTracked=[...tracked].some(file=>{
            if(!file.endsWith(".css")||!owners.includes(file.split("/")[1]))return false;
            try{return pattern.test(fs.readFileSync(path.join(product,file),"utf8"));}catch{return false;}
          });
          addDetailed(detailedLint,{kind:"repo-lint-class",checker:activeLintChecker,rule:"css-ownership",...(sourceTracked&&{className:name}),owners,users},"lint");
        }
      }
      const annotation=/^\s*(?:::error|##\[error\])/.test(text);
      if(annotation&&loc){
        const annLine=/\bline=(\d+)/.exec(text)?.[1],annCol=/\bcol=(\d+)/.exec(text)?.[1];
        addDetailed(detailedLint,{kind:"lint-annotation",checker:"oxlint",rule:lint?lint[1]+"("+lint[2]+")":null,
          ...loc,line:loc.line??lineNumber(annLine),column:loc.column??lineNumber(annCol)},"lint");
      }
      if(paths.length===1&&(bare===paths[0].file||trackedPath(bare,work)===paths[0].file))styleFile=paths[0].file;
      const style=/^\s*(\d+):(\d+)\s+[✖×]\s+.*?\s+([a-z][a-z0-9/]*(?:-[a-z0-9]+)+)\s*$/.exec(text);
      if(style&&styleFile){
        const row={kind:"stylelint",code:style[3],file:styleFile,line:lineNumber(style[1]),column:lineNumber(style[2]),package:owner(styleFile)};
        add(row);addDetailed(detailedLint,row,"lint");noteLintCheck("stylelint","failed");
      }
      if(lint&&loc)addDetailed(detailedLint,{kind:"lint-rule",checker:"oxlint",rule:lint[1]+"("+lint[2]+")",...loc},"lint");
    }
    if(unresolved){
      const spec=unresolved[1]??unresolved[3]??unresolved[5],from=unresolved[2]??unresolved[4];
      const file=trackedPath(from,work)??paths[0]?.file??null;
      add({kind:"module-resolution",code,file,...requestModule(spec,file),line:paths.find(p=>p.file===file)?.line??null});
    }
    for(const row of paths){
      if(stage==="format")add({kind:"formatting",file:row.file});
      else if(current)add({kind:current.kind,code:current.code,...row,package:owner(row.file)});
    }
    if(code&&!paths.length)add({kind:kind??"tool-error-code",code});
  }
  if(!result.length&&exitCode!==0)add({kind:"tool-exited-with-no-safe-source-location"});
  const located=(v)=>Boolean(v&&(v.file||v.exportFile||v.missingRepoPath||v.requestedRepoPath||v.package||v.symbol));
  const byFirst=productErrors.filter(v=>v.occurrence===productErrors[0]?.occurrence);
  const first=byFirst.reduce((row,v)=>({...row,...v}),null);
  const firstLocated=productErrors.find(located)??null;
  return {...(Number.isSafeInteger(exitCode)&&exitCode>=0?{commandExitCode:exitCode,diagnosticOnly:true}:{}),logBytes:size,observedLogSha256:hash(bytes),scanTruncated:size>cap,limitedRows:omittedUnique>0,omittedUniqueDiagnostics:omittedUnique,diagnostics:result,
    ...(stage==="typecheck"?{typeErrorLines,detailedTypeErrors,omittedTypeRows,allObservedTypeErrorsRetained:size<=cap&&omittedTypeRows===0,headerInventory:compilerHeaderCounts(detailedTypeErrors,result)}:{}),
    ...(stage==="lint"?{lintChecks,detailedLint,omittedLintRows}:{}),...(building?{firstProductError:first,productErrorLocated:located(first),firstLocatedProductError:firstLocated,productErrors,wrapperErrors,layers:[...layers.values()]}:{})};
}
