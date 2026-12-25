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
# R11 source-only steps, to be inserted after #555's original extraction/guard.
# Exact original source already actually formatted in hosted #555; unchanged old
# bytes are checked from both Git side and the bound input. No native invocation.
try:
 _,p=run('node-version',[NODE,'--version'],BASE,[0]);assert (p/'stdout').read_text().strip()=='v24.24.0'
 for name,cmd,ver in [('fmt-version',FMT,'0.78.0'),('lint-version',LINT,'1.93.0')]:
  _,p=run(name,[cmd,'--version'],BASE,[0]);assert ver in (p/'stdout').read_text()
 roots={}
 for side in ['old','candidate']:
  r=OUT/('quality-'+side);r.mkdir();roots[side]=r
  for src in (BASE/'quality-config').rglob('*'):
   if src.is_file():
    f=r/src.relative_to(BASE/'quality-config');f.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,f)
  f=r/SPEC;f.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(BASE/('source-'+side)/SPEC,f)
  (r/'node_modules').symlink_to(LOCK/'node_modules',target_is_directory=True)
 old=roots['old'];new=roots['candidate']
 if run('metadata-original-format',[FMT,'--check','--threads=1',SPEC],new,[0,1])[0]!=0:
  run('metadata-format-write',[FMT,'--write','--threads=1',SPEC],new,[0])
 run('metadata-final-format',[FMT,'--check','--threads=1',SPEC],new,[0]);formatted=(new/SPEC).read_bytes()
 assert (old/SPEC).read_bytes()==old_src
 q=OUT/'qualified';q.mkdir();(q/'source-qualified.spec.ts').write_bytes(formatted)
 _,p=run('actual-locked-metadata-syntax-AST',[NODE,BASE/'verify-native-structure-r11.mjs',LOCK,BASE/'source-old'/SPEC,BASE/'source-candidate'/SPEC,new/SPEC],q,[0])
 structure=json.loads((p/'stdout').read_text());obs=structure['observation']
 assert structure['typescript']=='5.9.3' and structure['originalSHA256']==sha(old_src) and structure['rawSHA256']==sha(raw) and structure['formattedSHA256']==sha(formatted)
 assert structure['normalizedRawFormattedAst'] is True and structure['unchangedOriginalNativeContract'] is True and structure['negativeControls']==8 and structure['fixtureNegativeControls']==5 and structure['originalNativeDetailExpected']==10 and structure['originalLayoutLexicalExpect']==5 and structure['noNativeRun'] is True
 assert obs['originalDirectNamed']==46 and obs['originalNative42']==42 and obs['originalDirectDetail']==3 and obs['originalNativeAssertions']==40 and obs['originalDateTimeCalls']==3 and obs['historicalDynamicDetailHelperUnchanged'] is True and obs['originalLeadingLine']==1589 and structure['oldGateLine']==480
 assert structure['registrations']==[365,obs['registrationLine']]
 (q/'structure-receipt.json').write_text(json.dumps(structure,ensure_ascii=False,indent=2)+'\n')
 run('metadata-actual-oxlint',[LINT,'-c','oxlint.json',SPEC],new,[0])
 def exact_tap(stage,file,titles):
  _,p=run(stage,[NODE,'--test','--test-reporter=tap','--test-concurrency=1',BASE/file],BASE,[0]);tap=(p/'stdout').read_text()
  def count(k):
   matches=re.findall(r'^# '+k+r' (\d+)$',tap,re.M);assert len(matches)==1;return int(matches[0])
  rows=re.findall(r'^ok (\d+) - (.+)$',tap,re.M)
  assert rows==[(str(i),title) for i,title in enumerate(titles,1)] and re.findall(r'^1\.\.(\d+)$',tap,re.M)==[str(len(titles))]
  assert count('tests')==count('pass')==len(titles) and all(count(k)==0 for k in ['fail','cancelled','skipped','todo'])
  assert not re.search(r'^not ok\b|^ok .* # (?:SKIP|TODO)\b',tap,re.M)
  return {'caseCount':len(titles),'passed':len(titles),'titleHashes':[sha(t.encode()) for t in titles],'actualStdoutSHA256':sha((p/'stdout').read_bytes())}
 old_controls=exact_tap('actual-metadata-parser-six-controls','native-shortcut-readback-controls.test.mjs',bind['metadataTitles'])
 cleanup_controls=exact_tap('actual-owned-cleanup-parser-eight-controls','cleanup-readback-controls.test.mjs',bind['cleanupTitles'])
 samples=[s for r in receipts for s in r['samples']]
 assert all(qualified(s) for s in samples) and all(r['ownedGroupDrained'] for r in receipts)
 v=dict(previousQualifiedSHA256=sha(old_src),rawSHA256=sha(raw),sourceSHA256=sha(formatted),oldGateLine=480,registrations=structure['registrations'],
        actualLockedFormat=True,actualNormalizedAST=True,actualLockedOxlint=True,unchangedOriginalNativeContract=True,noNativeRun=True,
        actualParserCases=6,actualParserPassed=6,actualASTNegatives=8,fixtureASTNegatives=5,cleanupParserCases=8,cleanupParserPassed=8,
        parserControls={'metadata':old_controls,'cleanup':cleanup_controls},structure=structure,allOwnedDrained=True,stageCount=len(receipts),
        minEffectiveRAM=min(s['effectiveAvailableBytes'] for s in samples),minDisk=min(s['volumeFreeBytes'] for s in samples),maxRSS=max(r['maxRSSBytes'] for r in receipts))
 (OUT/'metadata-qualified-summary.json').write_text(json.dumps(v,indent=2)+'\n')
finally:
 (OUT/'all-stage-receipts.json').write_text(json.dumps(receipts,indent=2)+'\n')
 print('metadataQualificationDir',OUT,flush=True)
