"""Pure control for the actual A22 command and precontrol policy, no spawning."""
from pathlib import Path
import json,hashlib,runpy,copy
D=Path(__file__).resolve().parent
def h(b):return hashlib.sha256(b).hexdigest()
guardPath=D/"workbench-sync-owner-guard.py"
scopePath=D/"workbench-sync-owner-scope.json"
if not guardPath.is_file() and __file__.endswith(".proposed"):
 guardPath=D/"workbench-sync-owner-guard.py.proposed";scopePath=D/"prospective-source-guard-scope.json"
guard=runpy.run_path(str(guardPath));scope=json.loads(scopePath.read_bytes())
qa=Path("/synthetic/qa");root=Path("/synthetic/run")
s="--store-dir=/synthetic/run/pnpm-store";t=scope["formatSelectionThirdOld"][0];m3=scope["newProductPathsThird"];m4=scope["newProductPathsFourth"]
plans={
"create-product":["git","worktree","add","--detach","/synthetic/run/product",scope["productSource"]],
"pnpm-version":["pnpm","--version"],"pnpm-store":["pnpm","store","path",s],"frozen-install":["pnpm","install","--frozen-lockfile",s],"vitest-version":["pnpm","exec","vitest","--version"],
"third-old-format":["pnpm","exec","oxfmt",t],"third-new-format":["pnpm","exec","oxfmt",*m3],
"third-new-lint":["pnpm","exec","oxlint","-c","oxlint.json",*sorted(set([t,*m3]))],
"fourth-old-format":["pnpm","exec","oxfmt",t],"fourth-new-format":["pnpm","exec","oxfmt",*m4],
"fourth-new-lint":["pnpm","exec","oxlint","-c","oxlint.json",*sorted(set([t,*m3,*m4]))],
"pre-node-version":["node","--version"],
"pre-python-contract":["python3","/synthetic/qa/.github/scripts/workbench-sync-owner-python-controls.py"],
"pre-js-contract":["node","/synthetic/qa/.github/scripts/workbench-sync-owner-controls.mjs"]}
for f in scope["preControlPlan"]["syntax"]:plans["pre-syntax-"+Path(f).stem]=["node","--check","/synthetic/qa/.github/scripts/"+f]
for row in scope["proposedTests"]:
 key=row["stage"];plans[key]=["pnpm","exec","vitest","run",*row["files"],"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json","--reporter=/synthetic/qa/.github/scripts/workbench-sync-owner-reporter.mjs","--outputFile.json=/synthetic/run/"+key+".json"]
assert len(plans)==23
positive=negative=0
for stage,argv in plans.items():
 assert guard["command_allowed"](scope,stage,qa,root,argv) is True;positive+=1
 variants=[[],argv+["--fix"],argv+["--testNamePattern=ignored"],argv[:-1],["unexpected",*argv[1:]]]
 for i,x in enumerate(argv):variants.append([*argv[:i],x+"-changed",*argv[i+1:]])
 for wrong in variants:
  assert guard["command_allowed"](scope,stage,qa,root,wrong) is False;negative+=1
 assert guard["command_allowed"](scope,"unknown-"+stage,qa,root,argv) is False;negative+=1
# Actual data policy controlled without claiming a hosted launch. The independent
# fixture contains only bounded enum/identity/sha strings and fake zero exits.
shadow=copy.deepcopy(scope);shadow["preControlPlan"]["expectedPython"]={"synthetic-control":True}
identity={"source":scope["productSource"],"candidate":"d"*40,"run":"1","attempt":"1"}
def fixture():
 proof={"protocol":1,**identity,"node":"v24.24.0","actualPython":shadow["preControlPlan"]["expectedPython"],"actualJS":shadow["preControlPlan"]["expectedJS"],"allPassed":True,"stages":[]}
 actual={}
 for label in shadow["preControlPlan"]["stages"]:
  log=b""
  if label=="pre-node-version":log=b"v24.24.0\n"
  if label=="pre-python-contract":log=json.dumps(proof["actualPython"]).encode()
  if label=="pre-js-contract":log=json.dumps(proof["actualJS"]).encode()
  receipt=json.dumps({"protocol":1,"outcome":"child-exit","exitCode":0,"rootExitCode":0,"drained":True}).encode()
  samples=[{"kind":kind,"availableGiB":10,"volumes":[{"freeGiB":40}],"diskQualified":True,"oomCounters":{"host":"0"}} for kind in ["before","after"]]
  resources=("\n".join(json.dumps(x) for x in samples)+"\n").encode()
  actual[label]=(log,receipt,resources);proof["stages"].append({"stage":label,"logSha256":h(log),"supervisorSha256":h(receipt),"resourcesSha256":h(resources)})
 return proof,actual
def recompute(proof,a,label,log=None,receipt=None,resources=None):
 old=a[label]; log=old[0] if log is None else log; receipt=old[1] if receipt is None else receipt
 resources=old[2] if resources is None else resources
 a[label]=(log,receipt,resources)
 row=next(x for x in proof["stages"] if x["stage"]==label)
 row.update(logSha256=h(log),supervisorSha256=h(receipt),resourcesSha256=h(resources))
f,a=fixture();assert guard["precontrol_allowed"](shadow,identity,f,a) is True
bad=0
def refuse(f,a):
 global bad
 assert guard["precontrol_allowed"](shadow,identity,f,a) is False;bad+=1
for k in ["source","candidate","run","attempt","node","protocol","actualPython","actualJS","allPassed"]:
 f,a=fixture();f[k]="wrong";refuse(f,a)
f,a=fixture();f["stages"].pop();refuse(f,a)
f,a=fixture();f["stages"].reverse();refuse(f,a)
f,a=fixture();a.pop("pre-js-contract");refuse(f,a)
f,a=fixture();f["stages"][0]["logSha256"]="0"*64;refuse(f,a)
f,a=fixture();f["stages"][0]["supervisorSha256"]="0"*64;refuse(f,a)
f,a=fixture();recompute(f,a,"pre-node-version",log=b"v23.1.0");refuse(f,a)
f,a=fixture();recompute(f,a,"pre-js-contract",log=b"{}");refuse(f,a)
f,a=fixture();recompute(f,a,"pre-python-contract",log=b"{}");refuse(f,a)
f,a=fixture();recompute(f,a,shadow["preControlPlan"]["stages"][1],log=b"unexpected syntax output");refuse(f,a)
for key,value in [("outcome","supervision-error"),("exitCode",125),("rootExitCode",1),("drained",False)]:
 f,a=fixture();name="pre-js-contract";v=json.loads(a[name][1]);v[key]=value;recompute(f,a,name,receipt=json.dumps(v).encode());refuse(f,a)
f,a=fixture();f["stages"][0]["resourcesSha256"]="0"*64;refuse(f,a)
for key,value in [("availableGiB",9.999),("volumes",[{"freeGiB":39.999}]),("diskQualified",False)]:
 f,a=fixture();label="pre-js-contract";v=[json.loads(x) for x in a[label][2].splitlines()];v[0][key]=value;recompute(f,a,label,resources=("\n".join(json.dumps(x) for x in v)+"\n").encode());refuse(f,a)
f,a=fixture();label="pre-js-contract";v=[json.loads(x) for x in a[label][2].splitlines()];v[-1]["oomCounters"]={"host":"1"};recompute(f,a,label,resources=("\n".join(json.dumps(x) for x in v)+"\n").encode());refuse(f,a)
f,a=fixture();label="pre-js-contract";v=[json.loads(x) for x in a[label][2].splitlines()];middle=dict(v[0],kind="running",availableGiB=2.9);v[-1]["availableGiB"]=2.9;v.insert(1,middle);recompute(f,a,label,resources=("\n".join(json.dumps(x) for x in v)+"\n").encode());refuse(f,a)
import ast,types
class FixturePath:
 def __init__(self,s):self.s=s
 def iterdir(self):
  if self.s in ('/proc/130/task','/proc/131/task'):return [FixturePath(self.s+'/t')]
  raise FileNotFoundError(self.s)
 def __truediv__(self,v):return FixturePath(self.s+'/'+v)
 def read_text(self):
  if self.s=='/proc/130/task/t/children':return '131'
  if self.s=='/proc/131/task/t/children':return ''
  if self.s=='/proc/131/stat':return '131 (fixture) '+' '.join(['S','130']+['0']*17+['700']+['0']*4)
  raise FileNotFoundError(self.s)
def probe(text):
 t=ast.parse(text);m=next(i for i in t.body if isinstance(i,ast.FunctionDef) and i.name=='main');sub=[next(i for i in m.body if isinstance(i,ast.FunctionDef) and i.name==n) for n in ['identity','descendants']]
 assign=[i for i in ast.walk(m) if isinstance(i,ast.Assign) and isinstance(i.value,ast.Dict) and [k.value for k in i.value.keys if isinstance(k,ast.Constant)]==['source','candidate','run','attempt']];assert len(assign)==1
 fn=ast.parse('def test():\n    pass').body[0];fn.body=[ast.parse('own=130').body[0],*sub,assign[0],ast.parse('def dummy():\n    return descendants()').body[0].body[0]]
 n={'Path':FixturePath,'os':types.SimpleNamespace(environ={'GITHUB_SHA':'d'*40,'GITHUB_RUN_ID':'1','GITHUB_RUN_ATTEMPT':'1'}),'revision':scope['productSource']};exec(compile(ast.fix_missing_locations(ast.Module(body=[fn],type_ignores=[])),'<actual bound phase + descendant traversal>','exec'),n);return n['test']()
# Positive executes the actual nested process functions and the actual phase binding.
# Negative derives exactly the previous binding, which must fail, without processes or signals.
source_text=guardPath.read_text()
assert probe(source_text)=={131:(130,700)}
past_assignment='            phase_identity={"source":revision,'
past_argument='precontrol_allowed(scope,phase_identity,proof,actual)'
assert source_text.count(past_assignment)==source_text.count(past_argument)==1
previous=source_text.replace(past_assignment,'            identity={"source":revision,').replace(past_argument,'precontrol_allowed(scope,identity,proof,actual)')
try: probe(previous)
except TypeError as error: assert str(error)=="'dict' object is not callable"
else: raise AssertionError("previous phase binding unexpectedly retained its process identity function")
policy={k:scope[k] for k in ["productSource","productTree","productParents","newProductPathsThird","newProductPathsFourth","formatSelectionThirdOld","formatSelectionThirdNew","formatSelectionFourthOld","formatSelectionFourthNew","proposedTests","caseSets","checkoutProjection","characterizationCases","realRawTodoEvidence"]}
policy["stages"]=scope["preControlPlan"]["stages"];policy["syntax"]=scope["preControlPlan"]["syntax"];policy["expectedJS"]=scope["preControlPlan"]["expectedJS"]
out={"actualPureFunction":True,"guardSHA256":h(guardPath.read_bytes()),"policySHA256":h(json.dumps(policy,sort_keys=True,separators=(",",":"),ensure_ascii=False).encode()),"positive":positive,"negative":negative,"preGatePositive":1,"preGateNegative":bad,"noProcessLaunch":True,"noHostedMimic":True,"phaseIdentityClosurePositive":1,"previousPhaseIdentityClosureRed":1,"commands":plans}
print(json.dumps(out,ensure_ascii=False,sort_keys=True,separators=(",",":")))
