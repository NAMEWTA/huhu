"""One explicitly authorized short source-only metadata qualification; no native/CI.
Input must be separately frozen from actual hosted R3 formatted source.
"""
from pathlib import Path
import ast,hashlib,json,os,re,resource,signal,subprocess,sys,time,zipfile,shutil
D=Path(__file__).resolve().parent
if sys.platform!="linux" or len(sys.argv)!=5 or sys.argv[1]!="--execute-owned-slot":raise SystemExit("explicit slot required")
LOCK=Path(sys.argv[2]);NODE=Path(sys.argv[3]);ZIP=D/"b13-native-metadata-qualification-input.zip"
G=1024**3;sha=lambda b:hashlib.sha256(b).hexdigest()
# Diagnostic only. This stream is written within the already-bound private
# scratch, not stdout, and is never proof of product/source qualification.
_progress_file = (D / "source-only-progress.jsonl").open("x", encoding="utf-8")
_phase = None
_ALLOWED_EXIT = {"6GiB/volume/inode admission failed":"admission",
 "runtime 6GiB/volume/inode limit":"runtime-resource", "owned RSS >4GiB":"rss",
 "stage deadline":"deadline", "owned group nonempty after root exit":"owned-group",
 "final resource limit":"final-resource", "unexpected actual exit":"unexpected-exit",
 "owned process group RSS unavailable":"rss-unavailable"}
def _emit(row):
    _progress_file.write(json.dumps(row, separators=(",", ":")) + "\n")
    _progress_file.flush()
def _mark(name):
    global _phase
    _phase=name
    _emit({"kind":"phase","name":name})
def _exception(kind,value,tb):
    try:
        line=None
        while tb is not None:
            if Path(tb.tb_frame.f_code.co_filename)==Path(__file__):
                line=tb.tb_lineno
            tb=tb.tb_next
        category = kind.__name__ if kind.__name__ in {"AssertionError","OSError","FileNotFoundError","PermissionError","RuntimeError","ValueError","KeyError","TypeError","JSONDecodeError","BadZipFile","UnicodeDecodeError","SystemExit","AttributeError","IndexError","NameError"} else "other"
        _emit({"kind":"exception","category":category,"line":line})
    except Exception:
        pass
    # Keep ordinary exception exit; no raw error text, file path or payload on
    # the public diagnostic channel. Original stderr stays private.
    sys.__excepthook__(kind,value,tb)
sys.excepthook=_exception
_mark("startup")
_mark("args-canonical")
assert LOCK.resolve()==LOCK and NODE.resolve()==NODE and LOCK.is_dir() and NODE.is_file()
_mark("zip-bound")
assert sha(ZIP.read_bytes())==sys.argv[4]
OUT=D/("native-metadata-actual-"+str(time.time_ns()));OUT.mkdir();BASE=OUT/"inputs";BASE.mkdir()
with zipfile.ZipFile(ZIP) as z:
 assert z.testzip() is None
 m=json.loads(z.read("manifest.json"));assert sorted(z.namelist())==sorted([*m,"manifest.json"])
 for f,v in m.items():
  p=Path(f);assert not p.is_absolute() and ".." not in p.parts and p.suffix.lower() not in [".png",".jpg",".jpeg",".webp"]
  raw=z.read(f);assert len(raw)==v["bytes"] and sha(raw)==v["sha256"]
  dst=BASE/p;dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(raw)
_mark("zip-extracted")
assert (BASE/"run-native-metadata-qualification.py").read_bytes()==Path(__file__).read_bytes()
_mark("self-bound")
oldguard=BASE/"original-r9-owned-slot-guard.py";assert sha(oldguard.read_bytes())=="4ea2cf28681ad7f9298832d6b3ff81fcf32558640da37d9064145efa5b555169"
defs=[n for n in ast.parse(oldguard.read_text()).body if isinstance(n,ast.FunctionDef) and n.name in {"sample","qualified","exists","rss","run","pkg","tool"}]
assert {n.name for n in defs}=={"sample","qualified","exists","rss","run","pkg","tool"}
_mark("guard-bound")
receipts=[]
exec(compile(ast.Module(body=defs,type_ignores=[]),str(oldguard),"exec"))
_guarded_run=run
def run(name,cmd,cwd,expected,seconds=120):
    _emit({"kind":"start","name":name})
    before=len(receipts)
    try:
        return _guarded_run(name,cmd,cwd,expected,seconds)
    finally:
        rec=receipts[-1] if len(receipts)==before+1 and receipts[-1].get("stage")==name else None
        if rec is None:
            _emit({"kind":"result","name":name,"exit":None,"drained":None,"reason":"receipt-unavailable","childError":None,"childLine":None,"childColumn":None})
        else:
            kind=None
            line=None
            column=None
            try:
                # Only read this exact owned stage's private stderr, bound to
                # source-only subprocess; never publish its content or path.
                p=OUT/name/"stderr"
                if p.is_file() and p.resolve()==p and p.stat().st_size<=262144:
                    text=p.read_text(errors="replace")
                    kind=next((k for k in ("ERR_MODULE_NOT_FOUND","MODULE_NOT_FOUND","ERR_REQUIRE_ESM","ERR_UNSUPPORTED_DIR_IMPORT","AssertionError","SyntaxError","TypeError","ReferenceError","ENOENT","ENOMEM","ENOSPC","EACCES","EPERM") if re.search(r"\b"+k+r"\b",text)),None)
                    # Trust only an exact known source helper path in argv; other frames are unavailable.
                    known=[Path(a) for a in cmd if isinstance(a,Path) and a.suffix==".mjs" and a.name in {"verify-native-structure-r11.mjs","native-shortcut-readback-controls.test.mjs","cleanup-readback-controls.test.mjs"} and OUT in a.parents and a.resolve()==a]
                    hits=sorted((m.start(),int(m.group(1)),int(m.group(2))) for a in known for m in re.finditer(r"(?m)^[ \t]*at[^\r\n]*?(?:file://)?"+re.escape(str(a))+r":([1-9][0-9]{0,5}):([1-9][0-9]{0,5})(?![0-9])",text))
                    if hits:_,line,column=hits[0]
            except (OSError,UnicodeError,ValueError):pass
            reason=rec.get("reason")
            _emit({"kind":"result","name":name,"exit":rec.get("exit"),
              "drained":rec.get("ownedGroupDrained"),"reason":None if reason is None else _ALLOWED_EXIT.get(reason,"other"),
              "childError":kind,"childLine":line,"childColumn":column})

_mark("resolve-tools")
FMT=tool("oxfmt","0.78.0");LINT=tool("oxlint","1.93.0");TS,_=pkg("typescript","5.9.3")
_mark("bind-original-source")
SPEC=Path("tests/e2e/workflows/tasks-motion-combo.spec.ts")
bind=json.loads((BASE/"binding.json").read_bytes());old_src=(BASE/"source-old"/SPEC).read_bytes();raw=(BASE/"source-candidate"/SPEC).read_bytes()
assert sha(old_src)==bind["previousQualifiedSHA256"] and sha(raw)==bind["newRawSHA256"]
# R11 source-only steps, to be inserted after #555's original extraction/guard.
# Exact original source already actually formatted in hosted #555; unchanged old
# bytes are checked from both Git side and the bound input. No native invocation.
_mark("check-versions")
try:
 _,p=run('node-version',[NODE,'--version'],BASE,[0]);assert (p/'stdout').read_text().strip()=='v24.24.0'
 for name,cmd,ver in [('fmt-version',FMT,'0.78.0'),('lint-version',LINT,'1.93.0')]:
  _,p=run(name,[cmd,'--version'],BASE,[0]);assert ver in (p/'stdout').read_text()
 _mark("prepare-source-copies")
 roots={}
 for side in ['old','candidate']:
  r=OUT/('quality-'+side);r.mkdir();roots[side]=r
  for src in (BASE/'quality-config').rglob('*'):
   if src.is_file():
    f=r/src.relative_to(BASE/'quality-config');f.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,f)
  f=r/SPEC;f.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(BASE/('source-'+side)/SPEC,f)
  (r/'node_modules').symlink_to(LOCK/'node_modules',target_is_directory=True)
 old=roots['old'];new=roots['candidate']
 _mark("check-format")
 if run('metadata-original-format',[FMT,'--check','--threads=1',SPEC],new,[0,1])[0]!=0:
  run('metadata-format-write',[FMT,'--write','--threads=1',SPEC],new,[0])
 run('metadata-final-format',[FMT,'--check','--threads=1',SPEC],new,[0]);formatted=(new/SPEC).read_bytes()
 assert (old/SPEC).read_bytes()==old_src
 _mark("check-formatted-source")
 q=OUT/'qualified';q.mkdir();(q/'source-qualified.spec.ts').write_bytes(formatted)
 _,p=run('actual-locked-metadata-syntax-AST',[NODE,BASE/'verify-native-structure-r11.mjs',LOCK,BASE/'source-old'/SPEC,BASE/'source-candidate'/SPEC,new/SPEC],q,[0])
 structure=json.loads((p/'stdout').read_text());obs=structure['observation']
 _mark("check-actual-AST")
 assert structure['typescript']=='5.9.3' and structure['originalSHA256']==sha(old_src) and structure['rawSHA256']==sha(raw) and structure['formattedSHA256']==sha(formatted)
 assert structure['normalizedRawFormattedAst'] is True and structure['unchangedOriginalNativeContract'] is True and structure['negativeControls']==8 and structure['fixtureNegativeControls']==5 and structure['assertionClassNegativeControls']==4 and structure['originalNativeDetailExpected']==10 and structure['originalLayoutLexicalExpect']==6 and structure['originalLayoutDirectExpectations']==5 and structure['originalLayoutPollExpectations']==1 and structure['leadingAssertionNegativeControls']==3 and structure['leadingAssertionInventory']=={'original':{'direct':5,'poll':1,'total':6},'candidate':{'direct':5,'poll':1,'total':6}} and structure['noNativeRun'] is True
 assert obs['originalDirectNamed']==46 and obs['originalNative42']==42 and obs['originalDirectDetail']==3 and obs['originalNativeAssertions']==41 and obs['originalNativeDirectExpectations']==39 and obs['originalNativePollExpectations']==2 and obs['assertionInventory']=={'original':{'direct':39,'poll':2,'total':41},'candidate':{'direct':39,'poll':2,'total':41}} and obs['originalDateTimeCalls']==3 and obs['historicalDynamicDetailHelperUnchanged'] is True and obs['originalLeadingLine']==1589 and structure['oldGateLine']==480
 assert structure['registrations']==[365,obs['registrationLine']]
 (q/'structure-receipt.json').write_text(json.dumps(structure,ensure_ascii=False,indent=2)+'\n')
 _mark("lint-source")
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
 _mark("check-metadata-controls")
 old_controls=exact_tap('actual-metadata-parser-six-controls','native-shortcut-readback-controls.test.mjs',bind['metadataTitles'])
 _mark("check-cleanup-controls")
 cleanup_controls=exact_tap('actual-owned-cleanup-parser-eight-controls','cleanup-readback-controls.test.mjs',bind['cleanupTitles'])
 _mark("check-final-resources")
 samples=[s for r in receipts for s in r['samples']]
 assert all(qualified(s) for s in samples) and all(r['ownedGroupDrained'] for r in receipts)
 _mark("write-qualified-summary")
 v=dict(previousQualifiedSHA256=sha(old_src),rawSHA256=sha(raw),sourceSHA256=sha(formatted),oldGateLine=480,registrations=structure['registrations'],
        actualLockedFormat=True,actualNormalizedAST=True,actualLockedOxlint=True,unchangedOriginalNativeContract=True,noNativeRun=True,
        actualParserCases=6,actualParserPassed=6,actualASTNegatives=8,fixtureASTNegatives=5,assertionClassASTNegatives=4,leadingAssertionASTNegatives=3,cleanupParserCases=8,cleanupParserPassed=8,
        parserControls={'metadata':old_controls,'cleanup':cleanup_controls},structure=structure,allOwnedDrained=True,stageCount=len(receipts),
        minEffectiveRAM=min(s['effectiveAvailableBytes'] for s in samples),minDisk=min(s['volumeFreeBytes'] for s in samples),maxRSS=max(r['maxRSSBytes'] for r in receipts))
 (OUT/'metadata-qualified-summary.json').write_text(json.dumps(v,indent=2)+'\n')
 _mark('qualified-summary-written')
finally:
 (OUT/'all-stage-receipts.json').write_text(json.dumps(receipts,indent=2)+'\n')
 print('metadataQualificationDir',OUT,flush=True)
