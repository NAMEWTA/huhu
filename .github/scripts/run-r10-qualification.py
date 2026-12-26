"""One explicit ordinary Dot slot, only source quality/AST. No app/browser/CI."""
from pathlib import Path
import ast,hashlib,json,os,re,resource,signal,subprocess,sys,time,zipfile,shutil
D=Path(__file__).resolve().parent
if sys.platform!="linux" or len(sys.argv)!=5 or sys.argv[1]!="--execute-owned-slot":raise SystemExit("explicit slot required")
LOCK=Path(sys.argv[2]);NODE=Path(sys.argv[3]);ZIP=D/"b13-r10-prototype-leading-qualification-input.zip"
G=1024**3;sha=lambda b:hashlib.sha256(b).hexdigest()
assert LOCK.resolve()==LOCK and NODE.resolve()==NODE and LOCK.is_dir() and NODE.is_file()
assert sha(ZIP.read_bytes())==sys.argv[4]
OUT=D/("r10-actual-"+str(time.time_ns()));OUT.mkdir();BASE=OUT/"inputs";BASE.mkdir()
with zipfile.ZipFile(ZIP) as z:
 assert z.testzip() is None
 manifest=json.loads(z.read("manifest.json"));assert sorted(z.namelist())==sorted([*manifest,"manifest.json"])
 for name,meta in manifest.items():
  p=Path(name);assert not p.is_absolute() and ".." not in p.parts and p.suffix.lower() not in [".png",".jpg",".jpeg",".webp"]
  b=z.read(name);assert len(b)==meta["bytes"] and sha(b)==meta["sha256"]
  f=BASE/p;f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(b)
assert (BASE/"run-r10-qualification.py").read_bytes()==Path(__file__).read_bytes()
# Exact R9 actual guard functions, including two 3 second admission samples,
# every runtime sample and terminal sample >=6GiB, RSS <=4GiB, 1s interval,
# bounded timeout, owned process-group cleanup and immutable receipts.
original=BASE/"original-r9-owned-slot-guard.py"
assert sha(original.read_bytes())=="4ea2cf28681ad7f9298832d6b3ff81fcf32558640da37d9064145efa5b555169"
defs=[n for n in ast.parse(original.read_text()).body if isinstance(n,ast.FunctionDef) and n.name in {"sample","qualified","exists","rss","run","pkg","tool"}]
assert {n.name for n in defs}=={"sample","qualified","exists","rss","run","pkg","tool"}
receipts=[]
exec(compile(ast.Module(body=defs,type_ignores=[]),str(original),"exec"))
FMT=tool("oxfmt","0.78.0");LINT=tool("oxlint","1.93.0");CSSLINT=tool("stylelint","16.26.1");TS,_=pkg("typescript","5.9.3")
assert all(p.is_file() for p in [FMT,LINT,CSSLINT])
P=Path("tests/e2e/workflows/tasks-motion-combo.spec.ts");C=Path("packages/ui/src/styles/components/time-arc.css")
bind=json.loads((BASE/"candidate-binding.json").read_bytes())
assert sha((BASE/"source-old"/P).read_bytes())==bind["originalSpecSha256"] and sha((BASE/"source-old"/C).read_bytes())==bind["originalCssSha256"]
assert sha((BASE/"source-candidate"/P).read_bytes())==bind["tests"]["sourceSha256"] and sha((BASE/"source-candidate"/C).read_bytes())==bind["product"]["cssSha256"]
def reverse_formatted(raw,old):
 helper=b"\n// S13's approved two-line shortcut typography";assert raw.count(helper)==1
 trimmed=raw[:raw.index(helper)]
 for line in [b"    await b13ExpectReadableShortcutTargets(card);\n",b"      await b13ExpectReadableShortcutTargets(card);\n",b"    await b13ExpectReadableShortcutTargets(narrow.card);\n",b"    await b13ExpectReadableShortcutTargets(desktopArc.card);\n"]:
  # Anchored full lines (not substring that overlaps extra indentation).
  matches=[i for i,x in enumerate(trimmed.splitlines(keepends=True)) if x==line];assert len(matches)==1
  rows=trimmed.splitlines(keepends=True);rows.pop(matches[0]);trimmed=b"".join(rows)
 start=b'    await test.step("B13-layout-native-shortcut-targets",'
 end=b'    await test.step("B13-native-15-keyboard-end",'
 assert trimmed.count(start)==1 and trimmed.count(end)==1
 a=trimmed.index(start);b=trimmed.index(end,a)
 assert b"b13ExpectReadableShortcutTargets" in trimmed[a:b]
 trimmed=trimmed[:a]+trimmed[b:]
 assert trimmed==old
 assert raw.splitlines()[479]==old.splitlines()[479] and b"toEqual([320, 276])" in raw.splitlines()[479]
 regs=[i for i,l in enumerate(raw.decode().splitlines(),1) if l.startswith('test("B13 ')]
 assert len(regs)==2 and regs[0]==365
 return regs
try:
 _,p=run("node-version",[NODE,"--version"],BASE,[0]);assert (p/"stdout").read_text().strip()=="v24.24.0"
 for name,cmd,version in [("fmt-version",FMT,"0.78.0"),("lint-version",LINT,"1.93.0"),("style-version",CSSLINT,"16.26.1")]:
  _,p=run(name,[cmd,"--version"],BASE,[0]);assert version in (p/"stdout").read_text()
 quality={}
 for side in ["old","candidate"]:
  r=OUT/("quality-"+side);r.mkdir();quality[side]=r
  for src in (BASE/"quality-config").rglob("*"):
   if src.is_file():
    f=r/src.relative_to(BASE/"quality-config");f.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,f)
  for f in [P,C]:
   target=r/f;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(BASE/("source-"+side)/f,target)
  (r/"node_modules").symlink_to(LOCK/"node_modules",target_is_directory=True)
 old=quality["old"];new=quality["candidate"]
 run("old-original-format",[FMT,"--check","--threads=1",P,C],old,[0])
 if run("candidate-original-format",[FMT,"--check","--threads=1",P,C],new,[0,1])[0]!=0:
  run("candidate-actual-format-write",[FMT,"--write","--threads=1",P,C],new,[0])
 run("candidate-final-format",[FMT,"--check","--threads=1",P,C],new,[0])
 assert (old/P).read_bytes()==(BASE/"source-old"/P).read_bytes()
 assert (old/C).read_bytes()==(BASE/"source-old"/C).read_bytes()
 assert (new/C).read_bytes()==(BASE/"source-candidate"/C).read_bytes()
 actual=(new/P).read_bytes();regs=reverse_formatted(actual,(old/P).read_bytes())
 assert actual.count(b"bounds.width >= 44 && bounds.height >= 44")==1
 assert actual.count(b"ratio(element) - 1.45")==1
 q=OUT/"qualified";q.mkdir()
 (q/"source-qualified.spec.ts").write_bytes(actual);(q/"time-arc-qualified.css").write_bytes((new/C).read_bytes())
 # Ordinary AST negatives only in private synthetic test source; no app run.
 (q/"negative-operator.spec.ts").write_bytes(actual.replace(b"bounds.width >= 44",b"bounds.width > 44",1))
 (q/"negative-number.spec.ts").write_bytes(actual.replace(b"ratio(element) - 1.45",b"ratio(element) - 1.54",1))
 script=q/"verify-source-ast.cjs"
 script.write_text(r'''const fs=require("node:fs"),assert=require("node:assert/strict");const eq=require("node:util").isDeepStrictEqual;
const ts=require(process.argv[2]);assert.equal(ts.version,"5.9.3");
function parse(f){const s=ts.createSourceFile("tasks-motion-combo.spec.ts",fs.readFileSync(f,"utf8"),ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);assert.deepEqual(s.parseDiagnostics,[]);return s;}
function digest(n,s){if(ts.isParenthesizedExpression(n))return digest(n.expression,s);const children=[];ts.forEachChild(n,c=>{children.push(digest(c,s));});let raw;if(!children.length)raw=typeof n.text==="string"?n.text:n.getText(s);return [n.kind,raw,children];}
const a=parse(process.argv[3]),b=parse(process.argv[4]);assert.deepEqual(digest(a,a),digest(b,b));
for(const f of process.argv.slice(5)){const n=parse(f);assert.equal(eq(digest(a,a),digest(n,n)),false)}
console.log(JSON.stringify({version:ts.version,positive:true,ordinaryOperatorAndNumberNegatives:2}));''')
 run("locked-TS-syntax-format-AST",[NODE,script,TS,BASE/"source-candidate"/P,new/P,q/"negative-operator.spec.ts",q/"negative-number.spec.ts"],q,[0])
 for side,root in quality.items():
  run(side+"-actual-oxlint",[LINT,"-c","oxlint.json",P],root,[0])
  run(side+"-actual-stylelint",[CSSLINT,"--config",".stylelintrc.json",C],root,[0])
 samples=[s for v in receipts for s in v["samples"]]
 assert all(qualified(s) for s in samples) and all(v["ownedGroupDrained"] for v in receipts)
 (OUT/"qualified-summary.json").write_text(json.dumps(dict(status="ordinary source-only qualification",actualInputSHA256=sha(ZIP.read_bytes()),sourceSHA256=sha(actual),cssSHA256=sha((new/C).read_bytes()),registrations=regs,gateLine=480,oldSourceReverseIdentical=True,
  actualPositiveAST=True,actualNegativeAST=2,format=True,oxlint=True,stylelint=True,stageCount=len(receipts),minEffectiveRAM=min(s["effectiveAvailableBytes"] for s in samples),minDisk=min(s["volumeFreeBytes"] for s in samples),maxRSS=max(v["maxRSSBytes"] for v in receipts),allOwnedDrained=True,noBrowserOrCI=True),indent=2)+"\n")
finally:
 (OUT/"all-stage-receipts.json").write_text(json.dumps(receipts,indent=2)+"\n")
 print("receiptDir",OUT,flush=True)
