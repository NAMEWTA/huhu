// Actual locked TypeScript parser/emit proof for two reviewed format-only files.
// Runs only inside the already owned, frozen Linux product worktree. Neither source
// file nor emitted code is executed, and neither contents nor private paths are reported.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { bound } from "./workbench-scoped-ordinary-report.mjs";
const H=(bytes)=>createHash("sha256").update(bytes).digest("hex");
const digest=(value)=>H(JSON.stringify(value));
const proof=bound.formatSourceProof;
const env=process.env;
const root=process.cwd();
const owned=env.HUHU_QA_REPORT_DIR;
const target=path.join(owned??"", "format-source-proof-result.json");
const id=(s)=>/^[a-f0-9]{64}$/.test(s??"");
const record={protocol:1,source:bound.productSource,previousSource:bound.priorProductSource,typescript:null,controls:[],files:[],qualified:false};
let failure="context";
function insist(condition, reason) { if (!condition) { failure=reason; throw Error(reason); } }
function fileBytes(name) {
  const full=path.join(root,name);const info=fs.lstatSync(full);
  insist(info.isFile()&&!info.isSymbolicLink()&&fs.realpathSync.native(full)===full&&info.size<1024*1024,"source-file-identity");
  return fs.readFileSync(full);
}
const g=(...args)=>execFileSync("git",args,{cwd:root,timeout:15000,maxBuffer:1024*1024,stdio:["ignore","pipe","pipe"]});
function tokenRows(ts,text) {
  let errors=0;
  const scanner=ts.createScanner(ts.ScriptTarget.Latest,false,ts.LanguageVariant.Standard,text,()=>{errors++});
  const tokens=[],comments=[];
  for (;;) {
    const kind=scanner.scan();
    if(kind===ts.SyntaxKind.EndOfFileToken) break;
    const raw=scanner.getTokenText();
    if(kind===ts.SyntaxKind.WhitespaceTrivia||kind===ts.SyntaxKind.NewLineTrivia)continue;
    if(kind===ts.SyntaxKind.SingleLineCommentTrivia||kind===ts.SyntaxKind.MultiLineCommentTrivia){comments.push([kind,raw]);continue;}
    tokens.push([kind,raw]);
  }
  return {errors,tokens,comments};
}
function tree(ts,text,kind,file) {
  const sf=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,kind);
  const parseErrors=sf.parseDiagnostics?.length??-1;
  const walk=(node)=>{
    const children=[];
    ts.forEachChild(node,(child)=>{children.push(walk(child));},(nodes)=>{
      // NodeArray hasTrailingComma is concrete punctuation, not an AST child.
      // Its only permitted change is proved separately with the actual scanner.
      children.push(["array",Array.from(nodes,walk)]);
    });
    return [node.kind,node.flags,children.length?children:node.getText(sf)];
  };
  return {parseErrors, ast:digest(walk(sf)),...tokenRows(ts,text)};
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function singleComma(ts,before,after,closing) {
  if(after.length!==before.length+1)return false;
  let at=0;
  while(at<before.length&&equal(before[at],after[at]))at++;
  return after[at]?.[0]===ts.SyntaxKind.CommaToken&&after[at]?.[1]===","&&
    after[at+1]?.[0]===closing&&equal(before.slice(at),after.slice(at+1));
}
function sourceCompare(ts,before,after,closing,file) {
  const a=tree(ts,before,ts.ScriptKind.TS,file),b=tree(ts,after,ts.ScriptKind.TS,file);
  const valid=a.parseErrors===0&&b.parseErrors===0&&a.errors===0&&b.errors===0;
  const astEqual=a.ast===b.ast, commentsEqual=equal(a.comments,b.comments);
  const exactComma=singleComma(ts,a.tokens,b.tokens,closing);
  return {valid,astEqual,commentsEqual,exactComma,pass:valid&&astEqual&&commentsEqual&&exactComma,
    beforeAstSha256:a.ast,afterAstSha256:b.ast,beforeTokenSha256:digest(a.tokens),afterTokenSha256:digest(b.tokens),
    beforeCommentsSha256:digest(a.comments),afterCommentsSha256:digest(b.comments),
    beforeParserDiagnostics:a.parseErrors,afterParserDiagnostics:b.parseErrors,beforeScannerDiagnostics:a.errors,afterScannerDiagnostics:b.errors};
}
function emittedCompare(ts,before,after,closing) {
  const a=tree(ts,before,ts.ScriptKind.JS,"fixture.js"),b=tree(ts,after,ts.ScriptKind.JS,"fixture.js");
  const valid=a.parseErrors===0&&b.parseErrors===0&&a.errors===0&&b.errors===0;
  const tokenEqual=equal(a.tokens,b.tokens),oneComma=singleComma(ts,a.tokens,b.tokens,closing);
  const astEqual=a.ast===b.ast,commentsEqual=equal(a.comments,b.comments);
  return {pass:valid&&astEqual&&commentsEqual&&(tokenEqual||oneComma),valid,astEqual,commentsEqual,tokenEqual,oneComma,
    beforeAstSha256:a.ast,afterAstSha256:b.ast,beforeTokenSha256:digest(a.tokens),afterTokenSha256:digest(b.tokens),
    beforeCommentsSha256:digest(a.comments),afterCommentsSha256:digest(b.comments),
    beforeParserDiagnostics:a.parseErrors,afterParserDiagnostics:b.parseErrors,beforeScannerDiagnostics:a.errors,afterScannerDiagnostics:b.errors};
}
function rawDifference(a,b) {
  let prefix=0,suffix=0;
  const shorter=Math.min(a.length,b.length);
  while(prefix<shorter&&a[prefix]===b[prefix])prefix++;
  while(suffix<shorter-prefix&&a[a.length-1-suffix]===b[b.length-1-suffix])suffix++;
  return {equal:a.equals(b),beforeBytes:a.length,afterBytes:b.length,prefixBytes:prefix,suffixBytes:suffix,
    beforeDifferenceBytes:a.length-prefix-suffix,afterDifferenceBytes:b.length-prefix-suffix,
    beforeDifferenceSha256:H(a.subarray(prefix,a.length-suffix)),afterDifferenceSha256:H(b.subarray(prefix,b.length-suffix))};
}
try {
  insist(env.GITHUB_ACTIONS==="true"&&env.GITHUB_EVENT_NAME==="push"&&env.GITHUB_REF==="refs/heads/"+bound.branch&&
    env.GITHUB_REPOSITORY?.toLowerCase()==="namewta/huhu"&&env.RUNNER_ENVIRONMENT==="github-hosted"&&process.platform==="linux"&&
    root===env.HUHU_QA_PRODUCT_DIR&&env.HUHU_QA_STAGE==="format-source-proof"&&env.HUHU_QA_STAGE_BEFORE===bound.productSource&&env.HUHU_QA_STAGE_AFTER===bound.productSource&&
    owned===path.dirname(root)&&fs.realpathSync.native(root)===root&&!fs.existsSync(target),"context");
  insist(g("rev-parse","HEAD").toString().trim()===bound.productSource&&g("rev-parse",bound.productSource+"^{tree}").toString().trim()===bound.productTree,"source-identity");
  insist(H(fileBytes("pnpm-lock.yaml"))===bound.fixedInputs["pnpm-lock.yaml"].sha256,"lock-identity");
  const req=createRequire(path.join(root,"package.json"));
  const tsPath=fs.realpathSync.native(req.resolve("typescript"));
  insist(tsPath.startsWith(root+"/node_modules/.pnpm/")&&tsPath.endsWith("/node_modules/typescript/lib/typescript.js"),"typescript-location");
  const tsRoot=path.dirname(path.dirname(tsPath));
  const pkg=fs.readFileSync(path.join(tsRoot,"package.json"));
  const tsHashes={packageSha256:H(pkg),jsSha256:H(fs.readFileSync(tsPath)),declarationsSha256:H(fs.readFileSync(path.join(tsRoot,"lib/typescript.d.ts")))};
  insist(JSON.parse(pkg).version===proof.typescript.version&&equal(tsHashes,proof.typescript.hashes),"typescript-fingerprint");
  const ts=req("typescript");insist(ts.version===proof.typescript.version,"typescript-version");
  record.typescript={version:ts.version,...tsHashes};
  const brace=ts.SyntaxKind.CloseBraceToken,paren=ts.SyntaxKind.CloseParenToken;
  const obj="const x = { count: 3 };", objAfter="const x = {\n count: 3,\n};";
  const fn="function f(a: number = 1) { return a; }", fnAfter="function f(\n a: number = 1,\n) { return a; }";
  const ctl=(name,actual,expected)=>{record.controls.push({name,passed:actual===expected});};
  ctl("object-single-trailing-comma",sourceCompare(ts,obj,objAfter,brace,"fixture.ts").pass,true);
  ctl("parameter-single-trailing-comma",sourceCompare(ts,fn,fnAfter,paren,"fixture.ts").pass,true);
  ctl("reject-object-value-change",sourceCompare(ts,obj,objAfter.replace("3,","4,"),brace,"fixture.ts").pass,false);
  ctl("reject-parameter-default-change",sourceCompare(ts,fn,fnAfter.replace("1,","2,"),paren,"fixture.ts").pass,false);
  ctl("reject-comment-change",sourceCompare(ts,obj+" // old",objAfter+" // new",brace,"fixture.ts").pass,false);
  ctl("reject-malformed-source",sourceCompare(ts,obj,"const x = { count: , };",brace,"fixture.ts").pass,false);
  ctl("reject-wrong-closing-kind",sourceCompare(ts,obj,objAfter,paren,"fixture.ts").pass,false);
  ctl("reject-emitted-value-change",emittedCompare(ts,"const value = 1;","const value = 2;",brace).pass,false);
  insist(record.controls.length===proof.controlNames.length&&equal(record.controls.map(x=>x.name),proof.controlNames)&&record.controls.every(x=>x.passed),"parser-controls");
  for(const p of proof.pairs){
    failure="pair-source";
    const before=g("show",bound.priorProductSource+":"+p.file),after=fileBytes(p.file);
    insist(H(before)===p.beforeSha256&&H(after)===p.afterSha256,"pair-source");
    const closing=p.closing==="brace"?brace:p.closing==="paren"?paren:null;insist(closing!==null,"pair-rule");
    const priorText=before.toString("utf8"),nextText=after.toString("utf8");
    insist(Buffer.from(priorText).equals(before)&&Buffer.from(nextText).equals(after),"pair-utf8");
    const semantic=sourceCompare(ts,priorText,nextText,closing,p.file);
    const row={file:p.file,beforeSha256:H(before),afterSha256:H(after),source:semantic};record.files.push(row);
    insist(semantic.pass,"source-ast-or-token-difference");
    const baseConfig=fileBytes("tsconfig.base.json"),projectConfig=fileBytes(p.config);
    insist(H(baseConfig)===proof.baseConfigSha256&&H(projectConfig)===p.configSha256&&
      H(g("show",bound.priorProductSource+":tsconfig.base.json"))===proof.baseConfigSha256&&
      H(g("show",bound.priorProductSource+":"+p.config))===p.configSha256,"tsconfig-identity");
    const baseParsed=ts.parseConfigFileTextToJson("tsconfig.base.json",baseConfig.toString("utf8"));
    const childParsed=ts.parseConfigFileTextToJson(p.config,projectConfig.toString("utf8"));
    insist(!baseParsed.error&&!childParsed.error&&childParsed.config.extends==="../../tsconfig.base.json","tsconfig-parse");
    const conversion=ts.convertCompilerOptionsFromJson({...baseParsed.config.compilerOptions,...childParsed.config.compilerOptions},path.dirname(path.join(root,p.config)));
    insist(conversion.errors.length===0,"tsconfig-conversion");
    // Explicit isolated emit probe only; the original noEmit project type checks
    // are separate mandatory stages, and this never writes/transpiles product files.
    const compilerOptions={...conversion.options,noEmit:false,declaration:false,declarationMap:false,sourceMap:false,inlineSourceMap:false,incremental:false,composite:false};
    const compile=(text)=>ts.transpileModule(text,{fileName:p.file,compilerOptions,reportDiagnostics:true});
    const a=compile(priorText),b=compile(nextText);
    const diagA=a.diagnostics?.length??0,diagB=b.diagnostics?.length??0;
    const aBytes=Buffer.from(a.outputText),bBytes=Buffer.from(b.outputText);
    const eq=emittedCompare(ts,a.outputText,b.outputText,closing);
    const optionsSha256=digest(compilerOptions);
    row.emit={compilerOptionsSha256:optionsSha256,baseConfigSha256:H(baseConfig),projectConfigSha256:H(projectConfig),beforeDiagnostics:diagA,afterDiagnostics:diagB,
      beforeSha256:H(aBytes),afterSha256:H(bBytes),difference:rawDifference(aBytes,bBytes),semantic:eq};
    insist(diagA===0&&diagB===0&&eq.pass,"emitted-ast-or-token-difference");
  }
  insist(record.files.length===2&&record.files.every(x=>id(x.beforeSha256)&&id(x.afterSha256)),"pair-completeness");
  record.qualified=true;
} catch { record.failure=failure;process.exitCode=1; }
// Even failures retain bounded classifications/hashes. Nothing that contains
// source text, emitted text, private paths or compiler messages is written.
if (owned&&root===env.HUHU_QA_PRODUCT_DIR&&owned===path.dirname(root)&&env.HUHU_QA_STAGE==="format-source-proof")
  fs.writeFileSync(target,JSON.stringify(record,null,2)+"\n",{flag:"wx",mode:0o600});
console.log(record.qualified?"two-file actual locked parser/emit proof passed":"two-file parser/emit proof incomplete");
