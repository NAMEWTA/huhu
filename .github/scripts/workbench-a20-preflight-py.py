"""Only actual scoped Python command predicate, not main, children, tests, or CI.
Input stage argv is the independently executed real JS stages() control.
All fake fixture receipts are labeled synthetic in the output.
"""
from pathlib import Path
import sys,os,runpy,json,hashlib,shutil
O=Path(__file__).resolve().parent.parent;QA=(O/'overlay').resolve(strict=True)
manifest=json.loads((O/'manifest.json').read_text())
B=manifest['product']
guard=runpy.run_path(str(QA/'.github/scripts/workbench-owned-command.py'),run_name='a20_r7_owner_control')
allow=guard['command_allowed'];budget=guard['fixture_runtime_budget']
proof=json.loads((O/'proof/r8-actual-controls.json').read_text());assert len(proof['stages'])==27
host=Path(sys.argv[1]);assert host.is_absolute() and host.resolve()==host and not host.exists()
assert host.parent.is_dir() and not host.is_symlink()
host.mkdir(mode=0o700)
owned=host/'s6-1-1';scratch=owned/'s';product=owned/'product';public=owned/'public';store=owned/'pnpm-store';browsers=owned/'browsers'
native=scratch/'native-home';prefs=scratch/'prefs-home'
for x in [owned,scratch,public,store,browsers,native,prefs]:
 x.mkdir(mode=0o700)
for root in [native,prefs]:
 for n in ['config','cache','data','state','runtime']:(root/n).mkdir(mode=0o700)
assert budget(scratch),str(scratch)
for n,a in [('e2','A20_DRIVER'),('segments','A20_DIAGNOSTIC_DRIVER'),('paired','A20_PAIRED_DRIVER')]:
 d=scratch/n;d.mkdir()
 for file,sha in guard[a].items():
  s=O/'control-inputs/original-driver'/file
  if n=='e2' and file=='sftp-entry.mjs':s=QA/'.github/scripts/workbench-a20-sftp-entry.mjs'
  if n=='segments' and file=='browser.mjs':s=QA/'.github/scripts/workbench-a20-sftp-diagnostic-browser.mjs'
  if n=='segments' and file=='sftp-entry.mjs':s=QA/'.github/scripts/workbench-a20-sftp-diagnostic-entry.mjs'
  if n=='paired' and file=='browser.mjs':s=QA/'.github/scripts/workbench-a20-sftp-paired-browser.mjs'
  if n=='paired' and file=='run.mjs':s=QA/'.github/scripts/workbench-a20-sftp-paired-run.mjs'
  if n=='paired' and file=='sftp-entry.mjs':s=QA/'.github/scripts/workbench-a20-sftp-paired-entry.mjs'
  raw=s.read_bytes();assert hashlib.sha256(raw).hexdigest()==sha,(n,file)
  (d/file).write_bytes(raw)
base={'GITHUB_ACTIONS':'true','GITHUB_EVENT_NAME':'push','GITHUB_REF':manifest['r8ref'],'GITHUB_REPOSITORY':'NAMEWTA/huhu','RUNNER_ENVIRONMENT':'github-hosted','RUNNER_OS':'Linux','RUNNER_ARCH':'X64','HUHU_ADMISSION_RUNNER_LABEL':'ubuntu-22.04','GITHUB_SHA':'a'*40,'GITHUB_RUN_ID':'1','GITHUB_RUN_ATTEMPT':'1','GITHUB_WORKSPACE':str(QA),'RUNNER_TEMP':str(host),'HUHU_QA_REPORT_DIR':str(owned),'HUHU_QA_PUBLIC_DIR':str(public),'HUHU_QA_PRODUCT_DIR':str(product),'HUHU_QA_SCRATCH_DIR':str(scratch),'HUHU_QA_E2_DRIVER_DIR':str(scratch/'e2'),'HUHU_QA_E2_DIAGNOSTIC_DIR':str(scratch/'segments'),'HUHU_QA_E2_PAIRED_DIR':str(scratch/'paired'),'npm_config_store_dir':str(store),'TMPDIR':str(scratch),'TMP':str(scratch),'TEMP':str(scratch),'PLAYWRIGHT_BROWSERS_PATH':str(browsers)}
base.update(HUHU_A20_QUALIFICATION_JOB='main',HUHU_A20_PREFLIGHT_SHA=base['GITHUB_SHA'],HUHU_A20_PREFLIGHT_PRODUCT=B,HUHU_A20_PREFLIGHT_TREE=manifest['productTree'],HUHU_A20_PREFLIGHT_CASES='5',HUHU_A20_PREFLIGHT_DIGEST='b'*64)
def profile(root,dev=False):
 result={'HOME':str(root),'XDG_CONFIG_HOME':str(root/'config'),'XDG_CACHE_HOME':str(root/'cache'),'XDG_DATA_HOME':str(root/'data'),'XDG_STATE_HOME':str(root/'state'),'XDG_RUNTIME_DIR':str(root/'runtime')}
 if dev:result['USERPROFILE']=str(root)
 return result
results=[];neg=[]
def verifies(label,argv,env,cwd,inner=False):
 actual=allow(argv,env,cwd,inner=inner)
 assert actual is False,label;neg.append(label)
def put(p,raw):p.write_text(json.dumps(raw)+'\n')
def previous():
 cases={'productSha':B,'qualified':True,'counts':{'ok':11},'cases':[{'valid':True} for _ in range(5)]}
 rec={'protocol':1,'outcome':'child-exit','rootExitCode':0,'exitCode':0,'drained':True}
 summ={'candidate':base['GITHUB_SHA'],'run':'1','attempt':'1','productSource':B,'stages':[{'name':'e2-sftp','observedAfter':B,'exit':{'code':0},'supervisor':{'drained':True},'tests':cases}]}
 put(public/'e2-sftp-cases.json',cases);put(owned/'e2-sftp-supervisor.json',rec);put(public/'summary.json',summ)
for row in proof['stages']:
 n=row['name'];argv=row['args'];cwd=QA if n=='create-product' else product
 e={**base,'HUHU_QA_STAGE':n,'HUHU_QA_STAGE_BEFORE':row['before'] or '','HUHU_QA_STAGE_AFTER':row['after'],'HUHU_QA_STOP_FILE':str(owned/(n+'.stop')),'HUHU_QA_SUPERVISOR_FILE':str(owned/(n+'-supervisor.json'))}
 if n!='create-product' and not product.exists():
  product.mkdir();shutil.copytree(O/'control-inputs/exact-source',product,dirs_exist_ok=True)
 if n in guard['A20_UNIT_FILES']:
  e.update(HUHU_QA_CASE_STAGE=n,HUHU_QA_CASE_SHA=row['before'],HUHU_QA_CASE_FILE=guard['A20_UNIT_FILES'][n],HUHU_QA_VITEST_RECEIPT=str(owned/(n+'-vitest-receipt.json')))
 if n=='unit-vault-preferences':e.update(profile(prefs,True))
 if n=='browser-native-sftp':
  e.update(profile(native),PLAYWRIGHT_JSON_OUTPUT_FILE=str(owned/(n+'.json')))
 if n=='e2-sftp-segments':previous()
 assert allow(argv,e,str(cwd)),n
 results.append(n)
 verifies(n+':old ref',argv,{**e,'GITHUB_REF':'refs/heads/qa/workbench-delivery-a20-sftp-r6-le50-20261225'},str(cwd))
 verifies(n+':wrong source',argv,{**e,'HUHU_QA_STAGE_AFTER':'0'*40},str(cwd))
 verifies(n+':extra arg',argv+['--wrong-extra'],e,str(cwd))
 verifies(n+':wrong cwd',argv,e,str(public))
 verifies(n+':wrong stop file',argv,{**e,'HUHU_QA_STOP_FILE':str(owned/'other.stop')},str(cwd))
 if n in guard['A20_UNIT_FILES']:
  verifies(n+':wrong case source',argv,{**e,'HUHU_QA_CASE_SHA':'0'*40},str(cwd))
  verifies(n+':wrong selected file',argv,{**e,'HUHU_QA_CASE_FILE':'plugins/ssh/test/no.test.ts'},str(cwd))
  verifies(n+':wrong receipt path',argv,{**e,'HUHU_QA_VITEST_RECEIPT':str(public/'arbitrary.json')},str(cwd))
 if n=='unit-vault-preferences':
  verifies(n+':shared native HOME',argv,{**e,**profile(native,True)},str(cwd))
  verifies(n+':wrong XDG only',argv,{**e,'XDG_RUNTIME_DIR':str(native/'runtime')},str(cwd))
 if n=='e2-sftp-paired':
  verifies(n+':wrong qualification source',argv,{**e,'HUHU_A20_PREFLIGHT_SHA':'0'*40},str(cwd))
  verifies(n+':wrong qualification tree',argv,{**e,'HUHU_A20_PREFLIGHT_TREE':'0'*40},str(cwd))
  verifies(n+':missing complete five',argv,{**e,'HUHU_A20_PREFLIGHT_CASES':'4'},str(cwd))
  verifies(n+':wrong qualification digest',argv,{**e,'HUHU_A20_PREFLIGHT_DIGEST':'missing'},str(cwd))
  f=scratch/'paired/browser.mjs';b=f.read_bytes();f.write_bytes(b+b'\n/* synthetic negative */')
  try:verifies(n+':changed driver',argv,e,str(cwd))
  finally:f.write_bytes(b)
  f=public/'e2-sftp-cases.json';b=f.read_bytes();x=json.loads(b);x['cases']=x['cases'][:-1];put(f,x)
  try:verifies(n+':incomplete original primary',argv,e,str(cwd))
  finally:f.write_bytes(b)
 if n=='browser-native-sftp':
  inner={**e,'HUHU_QA_NATIVE_OWNER_PID':'567','HUHU_QA_NATIVE_OWNER_RECEIPT':str(owned/(n+'-owner.json'))}
  assert allow(['--native-close-owner'],inner,str(cwd),inner=True)
  results.append(n+':inner')
  verifies(n+':wrong inner PID',['--native-close-owner'],{**inner,'HUHU_QA_NATIVE_OWNER_PID':'0'},str(cwd),True)
  verifies(n+':wrong inner receipt',['--native-close-owner'],{**inner,'HUHU_QA_NATIVE_OWNER_RECEIPT':str(public/'misplaced.json')},str(cwd),True)
# Exercise exact boundary predicate without touching sockets.
tail=len(str(Path('/x')/'b000000'/'r').encode())-len('/x')
path103=Path('/'+'x'*(103-45-tail-1));path104=Path(str(path103)+'x')
assert budget(path103) and not budget(path104)
# Positive actual worker authorization and neighboring wrong contexts, no launch.
qenv=os.environ.copy();qdir=Path(qenv["GITHUB_WORKSPACE"])
actual_cmd=["node",str(qdir/".github/scripts/workbench-a20-preflight-runner.mjs"),"--worker"]
assert allow(actual_cmd,qenv,qdir), "actual hosted source-qualification argv"
for label,envv,where,cmd in [
 ("actual prequal wrong mode",{**qenv,"HUHU_A20_QUALIFICATION_JOB":"main"},qdir,actual_cmd),
 ("actual prequal wrong source",{**qenv,"HUHU_QA_STAGE_AFTER":"0"*40},qdir,actual_cmd),
 ("actual prequal wrong cwd",qenv,public,actual_cmd),
 ("actual prequal extra argv",qenv,qdir,actual_cmd+["--extra"])
]:verifies(label,cmd,envv,str(where))
out={'sourceQualificationActualPredicate':True,'scope':'synthetic predicate-only direct calls to actual R8 Python permission function; no external command, process, product or native execution','actual27PlusInnerPositive':results,'negative':neg,'positiveCount':len(results),'negativeCount':len(neg),'actualBudget103Accepted104Rejected':True}
(O/'proof/r8-actual-owner-controls.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps({'positive':len(results),'negative':len(neg),'budget103':True,'budget104':False}))
