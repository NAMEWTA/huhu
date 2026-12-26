# Validate the actual new command_allowed function before any real product start.
import ast,hashlib,json,os,pathlib,re,tempfile,shutil,sys
from pathlib import Path
qa=Path.cwd();scratch=Path(os.environ['HUHU_QA_SCRATCH_DIR']);assert scratch.resolve()==scratch and os.environ['HUHU_QA_STAGE']=='guard-controls'
S=qa/'.github/scripts/workbench-joint-scope.json';scope=json.loads(S.read_bytes());guard=ast.parse((qa/'.github/scripts/workbench-owned-command.py').read_text());nodes=[x for x in guard.body if isinstance(x,ast.Assign) and any(isinstance(t,ast.Name) and t.id in {'FOUR_REF','FOUR_OLD','FOUR_NEW','FOUR_SCOPE'} for t in x.targets) or isinstance(x,ast.FunctionDef) and x.name=='command_allowed'];assert len(nodes)==5
ns={'Path':Path,'hashlib':hashlib,'re':re,'json':json,'os':os};exec(compile(ast.Module(body=nodes,type_ignores=[]),'guard','exec'),ns);allow=ns['command_allowed'];old=scope['oldSource'];new=scope['productSource'];base=Path(tempfile.mkdtemp(prefix='guard-controls-',dir=scratch));fake=base/'qa';fake.mkdir();own=base/'h5-123456-1';own.mkdir();product=own/'product';private=own/'s';public=own/'public';store=own/'pnpm-store';[p.mkdir() for p in (private,public,store)]
for p in [S.relative_to(qa),Path('.github/scripts/workbench-scoped-ordinary-report.mjs')]:f=fake/p;f.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(qa/p,f)
e=dict(GITHUB_ACTIONS='true',GITHUB_EVENT_NAME='push',GITHUB_REF='refs/heads/'+scope['branch'],RUNNER_ENVIRONMENT='github-hosted',RUNNER_OS='Linux',RUNNER_ARCH='X64',HUHU_ADMISSION_RUNNER_LABEL='ubuntu-22.04',GITHUB_REPOSITORY='NAMEWTA/huhu',GITHUB_RUN_ID='123456',GITHUB_RUN_ATTEMPT='1',GITHUB_WORKSPACE=str(fake),RUNNER_TEMP=str(base),HUHU_QA_REPORT_DIR=str(own),HUHU_QA_PRODUCT_DIR=str(product),HUHU_QA_SCRATCH_DIR=str(private),HUHU_QA_PUBLIC_DIR=str(public),npm_config_store_dir=str(store),TMPDIR=str(private),TMP=str(private),TEMP=str(private))
positive=negative=0
def check(name,before,after,cwd,args,extra=None):
 global positive,negative
 v={**e,'HUHU_QA_STAGE':name,'HUHU_QA_STAGE_BEFORE':before,'HUHU_QA_STAGE_AFTER':after,'HUHU_QA_STOP_FILE':str(own/(name+'.stop')),'HUHU_QA_SUPERVISOR_FILE':str(own/(name+'-supervisor.json')),**(extra or {})}
 assert allow(args,v,cwd),name;positive+=1
 for w in [{**v,'GITHUB_REF':'refs/heads/main'},{**v,'HUHU_QA_STAGE_AFTER':'other'},{**v,'TMPDIR':str(base)},{**v,'HUHU_QA_SUPERVISOR_FILE':str(base/'foreign')}]:assert not allow(args,w,cwd);negative+=1
 assert not allow(args+['unexpected'],v,cwd);negative+=1
for q in scope['phaseOne']:check(q['name'],'','',fake,q['args'])
check('create-product','',new,fake,['git','worktree','add','--detach',str(product),new]);product.mkdir()
for name,a in [('pnpm-version',['pnpm','--version']),('pnpm-store',['pnpm','store','path','--store-dir='+str(store)]),('frozen-install',['pnpm','install','--frozen-lockfile','--store-dir='+str(store)]),('vitest-version',['pnpm','exec','vitest','--version'])]:check(name,new,new,product,a)
check('switch-old',new,old,product,['git','switch','--detach',old]);check('switch-new',old,new,product,['git','switch','--detach',new])
def rejected(name,before,after,cwd,args,extra=None):
 global negative
 v={**e,'HUHU_QA_STAGE':name,'HUHU_QA_STAGE_BEFORE':before,'HUHU_QA_STAGE_AFTER':after,'HUHU_QA_STOP_FILE':str(own/(name+'.stop')),'HUHU_QA_SUPERVISOR_FILE':str(own/(name+'-supervisor.json')),**(extra or {})}
 assert not allow(args,v,cwd),name
 negative+=1
for q in scope['qualityCommands']:rejected(q['name'],new,new,product,q['args'])
for q in scope['specialCommands']:
 side=old if q['side']=='old' else new;args=[x.replace('$PRODUCT',str(product)).replace('$QA',str(fake)).replace('$SCRATCH',str(private)) for x in q['args']]
 if q['name'] in scope['projectionRepair']['stageNames']:check(q['name'],side,side,product,args)
 else:rejected(q['name'],side,side,product,args)
for c in scope['cohorts']:
 n='new-'+c['key'];output=own/(n+'.json');extra=dict(HUHU_QA_CASE_STAGE=n,HUHU_QA_CASE_SHA=new,HUHU_QA_CASE_FILE=c['file'],HUHU_QA_VITEST_RECEIPT=str(own/(n+'-vitest-receipt.json')))
 rejected(n,new,new,product,['pnpm','exec','vitest','run',c['file'],'--maxWorkers=1','--minWorkers=1','--reporter=default','--reporter=json','--reporter='+str(fake/'.github/scripts/workbench-scoped-ordinary-report.mjs'),'--outputFile.json='+str(output)],extra)
c=scope['projectionCohort'];source=qa/scope['projectionProof']['artifactPath'];f=product/c['file'];f.parent.mkdir(parents=True,exist_ok=True)
source_bytes=source.read_bytes()
for side,commit in [('old',old),('new',new)]:
 n=side+'-'+c['key'];output=own/(n+'.json');extra=dict(HUHU_QA_CASE_STAGE=n,HUHU_QA_CASE_SHA=commit,HUHU_QA_CASE_FILE=c['file'],HUHU_QA_VITEST_RECEIPT=str(own/(n+'-vitest-receipt.json')))
 dest=private/('mail-css-'+side);dest.mkdir();extra.update(HUHU_CSS_OWNER_PROOF_FAMILY='mail',HUHU_CSS_OWNER_PROOF_DIR=str(dest))
 args=['pnpm','exec','vitest','run',c['file'],'--maxWorkers=1','--minWorkers=1','--reporter=default','--reporter=json','--reporter='+str(fake/'.github/scripts/workbench-scoped-ordinary-report.mjs'),'--outputFile.json='+str(output)]
 def create_fixture():
  with f.open('xb') as stream:stream.write(source_bytes)
  f.chmod(0o600)
 create_fixture()
 check(n,commit,commit,product,args,extra)
 f.unlink();f.symlink_to(source);rejected(n,commit,commit,product,args,extra);f.unlink();create_fixture()
 f.write_bytes(source_bytes+b"\n// foreign");rejected(n,commit,commit,product,args,extra);f.unlink();create_fixture()
 link=f.with_suffix('.link');os.link(f,link);rejected(n,commit,commit,product,args,extra);link.unlink()
 f.chmod(0o644);rejected(n,commit,commit,product,args,extra);f.unlink()
assert positive==scope['guardExpectedPositive'] and negative==scope['guardExpectedNegative']
print(json.dumps({'positive':positive,'negative':negative,'syntheticOnly':True,'actualGuardPredicate':True}));
