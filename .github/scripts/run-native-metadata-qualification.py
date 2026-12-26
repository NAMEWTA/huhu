"""One explicitly authorized short source-only metadata qualification; no native/CI.
Input must be separately frozen from actual hosted R3 formatted source.
"""
from pathlib import Path
import ast,hashlib,json,os,re,resource,signal,subprocess,sys,time,zipfile,shutil
D=Path(__file__).resolve().parent
if sys.platform!="linux" or len(sys.argv)!=5 or sys.argv[1]!="--execute-owned-slot":raise SystemExit("explicit slot required")
LOCK=Path(sys.argv[2]);NODE=Path(sys.argv[3]);ZIP=D/"b13-native-metadata-qualification-input.zip"
G=1024**3;sha=lambda b:hashlib.sha256(b).hexdigest()
assert LOCK.resolve()==LOCK and NODE.resolve()==NODE and LOCK.is_dir() and NODE.is_file()
assert sha(ZIP.read_bytes())==sys.argv[4]
OUT=D/("native-metadata-actual-"+str(time.time_ns()));OUT.mkdir();BASE=OUT/"inputs";BASE.mkdir()
with zipfile.ZipFile(ZIP) as z:
 assert z.testzip() is None
 m=json.loads(z.read("manifest.json"));assert sorted(z.namelist())==sorted([*m,"manifest.json"])
 for f,v in m.items():
  p=Path(f);assert not p.is_absolute() and ".." not in p.parts and p.suffix.lower() not in [".png",".jpg",".jpeg",".webp"]
  raw=z.read(f);assert len(raw)==v["bytes"] and sha(raw)==v["sha256"]
  dst=BASE/p;dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(raw)
assert (BASE/"run-native-metadata-qualification.py").read_bytes()==Path(__file__).read_bytes()
oldguard=BASE/"original-r9-owned-slot-guard.py";assert sha(oldguard.read_bytes())=="4ea2cf28681ad7f9298832d6b3ff81fcf32558640da37d9064145efa5b555169"
defs=[n for n in ast.parse(oldguard.read_text()).body if isinstance(n,ast.FunctionDef) and n.name in {"sample","qualified","exists","rss","run","pkg","tool"}]
assert {n.name for n in defs}=={"sample","qualified","exists","rss","run","pkg","tool"}
receipts=[]
exec(compile(ast.Module(body=defs,type_ignores=[]),str(oldguard),"exec"))
FMT=tool("oxfmt","0.78.0");LINT=tool("oxlint","1.93.0");TS,_=pkg("typescript","5.9.3")
SPEC=Path("tests/e2e/workflows/tasks-motion-combo.spec.ts")
bind=json.loads((BASE/"binding.json").read_bytes());old_src=(BASE/"source-old"/SPEC).read_bytes();raw=(BASE/"source-candidate"/SPEC).read_bytes()
assert sha(old_src)==bind["previousQualifiedSHA256"] and sha(raw)==bind["newRawSHA256"]
def reverse(formatted):
 s=formatted.decode();old=old_src.decode()
 a='  const { page, close } = await test.step("B13-native-01-open-app", () => openApp());'
 b='  const { app, page, close } = await test.step("B13-native-01-open-app", () => openApp());'
 assert old.count(a)==s.count(b)==1;s=s.replace(b,a)
 start='    await test.step("B13-layout-native-shortcut-targets",';end='    await test.step("B13-native-15-keyboard-end",'
 assert s.count(start)==s.count(end)==old.count(start)==old.count(end)==1
 x,y=s.index(start),s.index(end)
 assert x<y and "nativeRuntime" not in s[x:y] and "app.evaluate" in s[x:y] and "b13ExpectReadableShortcutTargets" in s[x:y]
 s=s[:x]+old[old.index(start):old.index(end)]+s[y:]
 header='async function b13ExpectReadableShortcutTargets(';body='  await expect(card.locator(".hu-arc-shortcuts > button")).toHaveCount(3);'
 assert s.count(header)==old.count(header)==s.count(body)==old.count(body)==1
 x,y=s.index(header),s.index(body);assert x<y and "nativeRuntime" in s[x:y]
 s=s[:x]+old[old.index(header):old.index(body)]+s[y:]
 meta="  if (nativeRuntime) {"
 lead="  expect(observed.map((row) => row?.approvedCompactLeading ?? false)).toEqual([true, true, true]);"
 assert s.count(meta)==1 and s.count(lead)==old.count(lead)==1
 x,y=s.index(meta),s.index(lead);assert x<y and "B13-native-shortcut-layout-readback" in s[x:y]
 s=s[:x]+s[y:]
 assert s.encode()==old_src
 assert formatted.splitlines()[479]==old_src.splitlines()[479] and b"toEqual([320, 276])" in formatted.splitlines()[479]
 regs=[i for i,l in enumerate(formatted.decode().splitlines(),1) if l.startswith('test("B13 ')]
 assert len(regs)==2 and regs[0]==365
 return regs
try:
 _,p=run("node-version",[NODE,"--version"],BASE,[0]);assert (p/"stdout").read_text().strip()=="v24.24.0"
 for name,cmd,ver in [("fmt-version",FMT,"0.78.0"),("lint-version",LINT,"1.93.0")]:
  _,p=run(name,[cmd,"--version"],BASE,[0]);assert ver in (p/"stdout").read_text()
 roots={}
 for side in ["old","candidate"]:
  r=OUT/("quality-"+side);r.mkdir();roots[side]=r
  for src in (BASE/"quality-config").rglob("*"):
   if src.is_file():
    f=r/src.relative_to(BASE/"quality-config");f.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,f)
  f=r/SPEC;f.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(BASE/("source-"+side)/SPEC,f)
  (r/"node_modules").symlink_to(LOCK/"node_modules",target_is_directory=True)
 old=roots["old"];new=roots["candidate"]
 # Exact prior SHA and bytes were verified in actual hosted #552; no redundant rerun.
 if run("metadata-original-format",[FMT,"--check","--threads=1",SPEC],new,[0,1])[0]!=0:
  run("metadata-format-write",[FMT,"--write","--threads=1",SPEC],new,[0])
 run("metadata-final-format",[FMT,"--check","--threads=1",SPEC],new,[0])
 formatted=(new/SPEC).read_bytes();assert (old/SPEC).read_bytes()==old_src;regs=reverse(formatted)
 q=OUT/"qualified";q.mkdir();(q/"source-qualified.spec.ts").write_bytes(formatted)
 a=b'afterPhysicalAssertions: true';b=b'electron: process.versions.electron ?? ""'
 assert formatted.count(a)==1 and formatted.count(b)==1
 (q/"negative-physical.spec.ts").write_bytes(formatted.replace(a,b"afterPhysicalAssertions: false"))
 (q/"negative-version.spec.ts").write_bytes(formatted.replace(b,b'electron: process.versions.chrome ?? ""'))
 astp=q/"verify-ast.cjs";astp.write_text(r'''const fs=require("node:fs"),assert=require("node:assert/strict"),eq=require("node:util").isDeepStrictEqual;
const ts=require(process.argv[2]);assert.equal(ts.version,"5.9.3");
function parse(f){const s=ts.createSourceFile("tasks-motion-combo.spec.ts",fs.readFileSync(f,"utf8"),ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);assert.deepEqual(s.parseDiagnostics,[]);return s;}
function digest(n,s){if(ts.isParenthesizedExpression(n))return digest(n.expression,s);const c=[];ts.forEachChild(n,k=>{c.push(digest(k,s));});let raw;if(!c.length)raw=typeof n.text==="string"?n.text:n.getText(s);return [n.kind,raw,c];}
const a=parse(process.argv[3]),b=parse(process.argv[4]);assert.deepEqual(digest(a,a),digest(b,b));
for(const f of process.argv.slice(5)){const n=parse(f);assert.equal(eq(digest(a,a),digest(n,n)),false);}
console.log(JSON.stringify({version:ts.version,positive:true,negative:2}));''')
 run("actual-locked-metadata-syntax-AST",[NODE,astp,TS,BASE/"source-candidate"/SPEC,new/SPEC,q/"negative-physical.spec.ts",q/"negative-version.spec.ts"],q,[0])
 run("metadata-actual-oxlint",[LINT,"-c","oxlint.json",SPEC],new,[0])
 # Exact QA parser controls also permanently kept with actual inputs (no app).
 _,p=run("actual-metadata-parser-six-controls",[NODE,"--test","--test-reporter=tap","--test-concurrency=1",BASE/"native-shortcut-readback-controls.test.mjs"],BASE,[0])
 tap=(p/"stdout").read_text()
 def count(k):return int(re.search(r"^# "+k+r" (\d+)$",tap,re.M).group(1))
 assert count("tests")==count("pass")==6 and all(count(k)==0 for k in ["fail","cancelled","skipped","todo"])
 samples=[s for r in receipts for s in r["samples"]]
 assert all(qualified(s) for s in samples) and all(r["ownedGroupDrained"] for r in receipts)
 v=dict(previousQualifiedSHA256=sha(old_src),sourceSHA256=sha(formatted),oldGateLine=480,registrations=regs,
        actualLockedFormat=True,actualNormalizedAST=True,actualLockedOxlint=True,oldOriginalSourceRecovered=True,noNativeRun=True,
        actualParserCases=6,actualParserPassed=6,actualASTNegatives=2,allOwnedDrained=True,stageCount=len(receipts),
        minEffectiveRAM=min(s["effectiveAvailableBytes"] for s in samples),minDisk=min(s["volumeFreeBytes"] for s in samples),maxRSS=max(r["maxRSSBytes"] for r in receipts))
 (OUT/"metadata-qualified-summary.json").write_text(json.dumps(v,indent=2)+"\n")
finally:
 (OUT/"all-stage-receipts.json").write_text(json.dumps(receipts,indent=2)+"\n")
 print("metadataQualificationDir",OUT,flush=True)
