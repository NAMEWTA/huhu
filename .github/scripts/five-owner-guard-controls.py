# Exercise the actual command_allowed AST; no product command is launched by this control.
import ast,hashlib,json,os,re,tempfile,shutil,subprocess
from pathlib import Path
qa=Path.cwd();scratch=Path(os.environ['HUHU_QA_SCRATCH_DIR']);assert scratch.resolve()==scratch and os.environ['HUHU_QA_STAGE']=='guard-controls'
S=qa/'.github/scripts/workbench-joint-scope.json';scope=json.loads(S.read_bytes());guard=ast.parse((qa/'.github/scripts/workbench-owned-command.py').read_text());nodes=[x for x in guard.body if isinstance(x,ast.Assign) and any(isinstance(t,ast.Name) and t.id in {'FOUR_REF','FOUR_OLD','FOUR_OVERLAY','FOUR_NEW','FOUR_SCOPE'} for t in x.targets) or isinstance(x,ast.FunctionDef) and x.name=='command_allowed'];assert len(nodes)==6
ns={'Path':Path,'hashlib':hashlib,'re':re,'json':json};exec(compile(ast.Module(body=nodes,type_ignores=[]),'guard','exec'),ns);allow=ns['command_allowed'];old=scope['oldSource'];overlay=scope['overlayOldSource'];new=scope['productSource'];base=Path(tempfile.mkdtemp(prefix='guard-controls-',dir=scratch));fake=base/'qa';fake.mkdir();own=base/'h5-123456-1';own.mkdir();product=own/'product';private=own/'s';public=own/'public';store=own/'pnpm-store';[p.mkdir() for p in (private,public,store)]
for p in [S.relative_to(qa),Path('.github/scripts/workbench-scoped-ordinary-report.mjs')]:f=fake/p;f.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(qa/p,f)
e=dict(GITHUB_ACTIONS='true',GITHUB_EVENT_NAME='push',GITHUB_REF='refs/heads/'+scope['branch'],RUNNER_ENVIRONMENT='github-hosted',RUNNER_OS='Linux',RUNNER_ARCH='X64',HUHU_ADMISSION_RUNNER_LABEL='ubuntu-22.04',GITHUB_REPOSITORY='NAMEWTA/huhu',GITHUB_RUN_ID='123456',GITHUB_RUN_ATTEMPT='1',GITHUB_WORKSPACE=str(fake),RUNNER_TEMP=str(base),HUHU_QA_REPORT_DIR=str(own),HUHU_QA_PRODUCT_DIR=str(product),HUHU_QA_SCRATCH_DIR=str(private),HUHU_QA_PUBLIC_DIR=str(public),npm_config_store_dir=str(store),TMPDIR=str(private),TMP=str(private),TEMP=str(private))
positive=negative=0
def refuse(args,v,cwd):
 global negative
 assert not allow(args,v,cwd);negative+=1
def check(name,before,after,cwd,args,extra=None):
 global positive
 v={**e,'HUHU_QA_STAGE':name,'HUHU_QA_STAGE_BEFORE':before,'HUHU_QA_STAGE_AFTER':after,'HUHU_QA_STOP_FILE':str(own/(name+'.stop')),'HUHU_QA_SUPERVISOR_FILE':str(own/(name+'-supervisor.json')),**(extra or {})}
 assert allow(args,v,cwd),name;positive+=1
 for w in [{**v,'GITHUB_REF':'refs/heads/main'},{**v,'HUHU_QA_STAGE_AFTER':'other'},{**v,'TMPDIR':str(base)},{**v,'HUHU_QA_SUPERVISOR_FILE':str(base/'foreign')}]:refuse(args,w,cwd)
 refuse(args+['unexpected'],v,cwd)
 return v
for q in scope['phaseOne']:check(q['name'],'','',fake,q['args'])
check('create-product','',new,fake,['git','worktree','add','--detach',str(product),new]);product.mkdir()
for name,a in [('pnpm-version',['pnpm','--version']),('pnpm-store',['pnpm','store','path','--store-dir='+str(store)]),('frozen-install',['pnpm','install','--frozen-lockfile','--store-dir='+str(store)]),('vitest-version',['pnpm','exec','vitest','--version'])]:check(name,new,new,product,a)
check('switch-old',new,old,product,['git','switch','--detach',old]);check('switch-overlay',old,overlay,product,['git','switch','--detach',overlay]);check('switch-new',overlay,new,product,['git','switch','--detach',new])
for q in scope['qualityCommands']:
 args=[str(fake/x) if x==q.get("qaAbsoluteArg") else x for x in q["args"]];check(q["name"],new,new,product,args)
for side,commit,c in [(c["side"],c["sha"],c) for c in [*scope["oldCohorts"],*scope["cohorts"]]]:
 f=product/c['file'];f.parent.mkdir(parents=True,exist_ok=True)
 data=subprocess.check_output(['git','-C',str(qa),'show',commit+':'+c['file']],stderr=subprocess.DEVNULL)
 assert hashlib.sha256(data).hexdigest()==c['hash'];f.write_bytes(data)
 n=side+'-'+c['key'];output=own/(n+'.json');receipt=own/(n+'-vitest-receipt.json')
 extra=dict(HUHU_QA_CASE_STAGE=n,HUHU_QA_CASE_SHA=commit,HUHU_QA_CASE_FILE=c['file'],HUHU_QA_VITEST_RECEIPT=str(receipt))
 reporter='--reporter='+str(fake/'.github/scripts/workbench-scoped-ordinary-report.mjs')
 args=['pnpm','exec','vitest','run',c['file'],*(['-t',c['selectedPattern']] if side=='old' else []),'--maxWorkers=1','--minWorkers=1','--reporter=default','--reporter=json',reporter,'--outputFile.json='+str(output)]
 v=check(n,commit,commit,product,args,extra)
 refuse(args,{**v,'HUHU_QA_CASE_SHA':'0'*40},product)
 refuse(args,{**v,'HUHU_QA_CASE_FILE':'unknown.test.ts'},product)
 refuse([x if x!=reporter else '--reporter=default' for x in args],v,product)
 output.write_text('{}');refuse(args,v,product);output.unlink()
 f.write_bytes(b"wrong exact source");refuse(args,v,product);f.write_bytes(data)
 refuse(args+["-t",".*"],v,product)
 if side=="old":
  alternate=next(x for x in scope["oldCohorts"] if x["key"]!=c["key"]);refuse(args,{**v,"HUHU_QA_STAGE_BEFORE":alternate["sha"]},product);refuse(args,{**v,"HUHU_QA_CASE_SHA":alternate["sha"]},product)
  i=args.index("-t");refuse(args[:i+1]+[alternate["selectedPattern"]]+args[i+2:],v,product);refuse(args[:i]+args[i+2:],v,product);refuse(args[:i+1]+[".*"]+args[i+2:],v,product);refuse(args[:i+1]+[c["selectedPattern"]+"|.*"]+args[i+2:],v,product);refuse(args[:i+1]+[c["selectedPattern"].replace("|",";",1)]+args[i+2:],v,product)
assert positive==scope['guardExpectedPositive'] and negative==scope['guardExpectedNegative']
print(json.dumps({'positive':positive,'negative':negative,'syntheticOnly':True,'actualGuardPredicate':True}))
