// A01 E2. This supervisor stays outside the engine event loop. Run only in the Lead's exclusive slot.
import { fork, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { distribution } from './observations.mjs';

const here = fs.realpathSync(import.meta.dirname);
const phases = ['dispatcher', 'index', 'reads', 'restricted', 'watch', 'package', 'editor', 'sftp'];
const { values: args } = parseArgs({ options: Object.fromEntries(
  ['root', 'phase', 'label', 'power', 'idle', 'timeout-sec', 'browser', 'resource-budget'].map(k => [k, { type: 'string' }])
) });
const wanted = args.phase === 'all' ? phases : args.phase?.split(',');
const seconds = Number(args['timeout-sec'] ?? 1800);
if (!wanted?.length || wanted.some(p => !phases.includes(p)) || new Set(wanted).size !== wanted.length ||
    !args.root || !/^[a-zA-Z0-9_-]{1,48}$/.test(args.label ?? '') ||
    !['ac', 'battery', 'unknown'].includes(args.power) || !['idle', 'shared', 'unknown'].includes(args.idle) ||
    !Number.isInteger(seconds) || seconds < 60 || seconds > 14400)
  throw new Error('Use --root CHECKOUT --phase all|dispatcher,index,reads,restricted,watch,package,editor,sftp --label NAME --power ac|battery|unknown --idle idle|shared|unknown [--timeout-sec 1800] [--browser EXE]');
const root = fs.realpathSync(args.root);
const git = (...argv) => execFileSync('git', argv, { cwd: root, encoding: 'utf8', windowsHide: true }).trim();
if (fs.realpathSync(git('rev-parse', '--show-toplevel')) !== root) throw new Error('Not a checkout root');
const sha = git('rev-parse', 'HEAD');
const product = ['--', '.', ':(exclude).agents'];
const dirty = () => git('status', '--porcelain', '--untracked-files=normal', ...product);
if (dirty()) throw new Error('Product changes present. Use a clean candidate.');
const loader = pathToFileURL(fs.realpathSync(path.join(root, 'packages/vault/node_modules/tsx/dist/loader.mjs'))).href;
const baseline = 'f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5';
const digest = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const id = args.label + '-' + new Date().toISOString().replace(/[-:.]/g, '') + '-' + randomUUID().slice(0, 8);
const run = path.join(here, id);
const summaryFile = path.join(run, 'report.json');
const journal = path.join(run, 'events.ndjson');
const GiB = 1024 ** 3;
// Preserve original formal resource defaults. An explicit per-run reduced
// budget is a documented diagnostic context, not a change to product gates.
const inputBudget = args['resource-budget'];
const amounts = inputBudget === undefined ? [20,6,41,40] : inputBudget.split(',').map(Number);
const [ramStartGiB,ramStopGiB,diskStartGiB,diskStopGiB] = amounts;
if (amounts.length !== 4 || !amounts.every(n=>Number.isFinite(n) && n>0) ||
    ramStopGiB<2 || ramStartGiB<ramStopGiB+1 ||
    diskStopGiB<3 || diskStartGiB<diskStopGiB+1)
  throw new Error('Invalid per-run resource budget; specify startRAM,stopRAM,startDisk,stopDisk GiB');
const resourceBudget = {kind:inputBudget===undefined?'original':'explicit-per-run',
  ramStartGiB,ramStopGiB,diskStartGiB,diskStopGiB,diskUsedMax:0.85,inodeUsedMax:0.9};
const cacheRoots = ['XDG_CACHE_HOME','PNPM_HOME','PLAYWRIGHT_BROWSERS_PATH','ELECTRON_CACHE',
  'ELECTRON_BUILDER_CACHE','COREPACK_HOME','npm_config_cache'];
const sourceRoots = [['checkout',root],['driver',here],['temp',os.tmpdir()],
  ['localAppData',process.env.LOCALAPPDATA],['system',process.env.SystemDrive && process.env.SystemDrive+'\\'],
  ...cacheRoots.map(k=>[k,process.env[k]])];
const roots = new Map();
for(const [role,source] of sourceRoots){
  if(!source || !fs.existsSync(source))continue;
  const actual=fs.realpathSync(source);
  const base=process.platform==='win32'?path.parse(actual).root:actual;
  const key=process.platform==='win32'?base.toLowerCase():String(fs.statSync(base,{bigint:true}).dev);
  if(roots.has(key)) roots.get(key).roles.push(role);
  else roots.set(key,{base,roles:[role]});
}
function linuxCgroupPaths(){
  if(process.platform!=='linux')return {status:'not-linux',paths:[]};
  try{
    const own=fs.readFileSync('/proc/self/cgroup','utf8').split('\n').find(line=>line.startsWith('0::'))?.slice(3);
    const rows=fs.readFileSync('/proc/self/mountinfo','utf8').split('\n').map(line=>line.split(' - '));
    const unescape=value=>value.replace(/\\(\d{3})/g,(_,octal)=>String.fromCharCode(parseInt(octal,8)));
    for(const [info,tail] of rows){
      if(!own || !tail?.startsWith('cgroup2 '))continue;
      const fields=info.split(' ');
      const root=unescape(fields[3]), mount=unescape(fields[4]);
      const relative=path.posix.relative(root,own);
      if(relative==='..' || relative.startsWith('../'))continue;
      let current=path.join(mount,relative);
      const paths=[];
      for(;;){paths.push(current);if(current===mount)break;
        const parent=path.dirname(current);if(parent===current)throw new Error('boundary');current=parent;}
      return {status:'visible-v2',paths};
    }
  }catch{ /* Retain the absence of verified parent cgroup data. */ }
  return {status:'not-visible',paths:[]};
}
const cgroups=linuxCgroupPaths();
function resources() {
  let available=os.freemem(), memorySource='os.freemem';
  if(process.platform==='linux'){
    try {
      const kb=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+) kB$/m)?.[1]);
      if(Number.isFinite(kb)){available=kb*1024;memorySource='MemAvailable';}
    }catch{ /* fallback is reported rather than implied equivalent */ }
  }
  let cgroupStatus=cgroups.status;
  const limitSamples=[];
  for(const [depth,group] of cgroups.paths.entries()){
    try {
      const read=name=>fs.readFileSync(path.join(group,name),'utf8').trim();
      const current=Number(read('memory.current'));
      if(!Number.isFinite(current) || current<0)throw new Error('invalid memory current');
      for(const name of ['memory.high','memory.max']){
        const raw=read(name);if(raw==='max')continue;
        const limit=Number(raw);
        if(!Number.isFinite(limit) || limit<0)throw new Error('invalid limit');
        limitSamples.push({depth,name,remaining:Math.max(0,limit-current)});
      }
    }catch{cgroupStatus='partially-visible';}
  }
  const effectiveAvailable=Math.min(available,...limitSamples.map(s=>s.remaining));
  return {at:new Date().toISOString(),available:effectiveAvailable,hostAvailable:available,memorySource,
    cgroupStatus,limitSamples,load:os.loadavg(),
    volumes:[...roots.values()].map(({base,roles})=>{
      const s=fs.statfsSync(base);
      return {volume:process.platform==='win32'?path.parse(base).root.replace(/[\\/:]/g,''):roles[0],
        roles,free:s.bavail*s.bsize,usedRatio:1-s.bfree/s.blocks,
        inodeRatio:process.platform==='win32' || !s.files ? null : 1-s.ffree/s.files};
    })};
}
const unsafe = (r,start)=>r.available<(start?ramStartGiB:ramStopGiB)*GiB ||
  r.volumes.some(v=>!Number.isFinite(v.usedRatio) || v.free<(start?diskStartGiB:diskStopGiB)*GiB ||
    v.usedRatio>resourceBudget.diskUsedMax || v.inodeRatio>resourceBudget.inodeUsedMax);
const cpu = os.cpus();
const observed = resources();
if (unsafe(observed, true)) throw new Error('Resource floor or 1 GiB working reserve not met: '+JSON.stringify({resourceBudget,observed}));
const driverDigest=()=>Object.fromEntries(fs.readdirSync(here).filter(n=>n.endsWith('.mjs')).sort()
  .map(n=>[n,digest(path.join(here,n))]));
const report = {
  schema: 2, experiment: 'A01-E2-calibrated', id, checkoutHash:createHash('sha256').update(root).digest('hex'), sha, baseline, supervisorPid:process.pid,
  sameProductAsBaseline: !git('diff', '--name-only', baseline, 'HEAD', ...product),
  driver: driverDigest(), resourceBudget,
  lockfile: digest(path.join(root, 'pnpm-lock.yaml')), phases: wanted, timeoutSecondsPerWorker: seconds,
  host: { platform: os.platform(), release: os.release(), arch: os.arch(), node: process.version,
    sqlite: process.versions.sqlite, cpu: cpu[0].model, threads: cpu.length, total: os.totalmem(),
    powerReported: args.power, idleReported: args.idle, start: observed },
  clock: 'ms, monotonic. Success-only nearest rank ceil(n*p)-1. No OS cache eviction. Sequential fresh workers.',
  memory: 'bytes, process.memoryUsage.rss and process.resourceUsage.maxRSS * 1024; per Node worker, excludes browser descendants and supervisor',
  stages: [], state: 'running'
};
fs.mkdirSync(run, { mode: 0o700 });
console.log('E2 run',id);
function save() {
  fs.writeFileSync(summaryFile + '.tmp', JSON.stringify(report, null, 2) + '\n');
  fs.renameSync(summaryFile + '.tmp', summaryFile);
}
function record(stage, e) {
  fs.appendFileSync(journal, JSON.stringify({ ...e, phase: stage.name, utc: new Date().toISOString() }) + '\n');
  if (e.type === 'begin') {
    stage.inFlight=e.name;
    stage.inFlightStep='operation';
  }
  if (e.type==='end') {
    stage.inFlightStep='verification';
    if (e.name==='package.import' || e.name==='package.cancel') {
      stage.interval={beginUtc:e.beginUtc,endUtc:e.endUtc,pid:e.pid,returned:e.returned,wallMs:e.wallMs,
        callStartEpochMs:e.callStartEpochMs,callEndEpochMs:e.callEndEpochMs};
      save();
    }
  }
  if (e.type === 'sample') {
    delete stage.inFlight;
    delete stage.inFlightStep;
    stage.samples.push(e);
  }
  if (e.type === 'detail') stage.details.push(e);
  if (e.type === 'done') stage.done = true;
}
function planned(stage) {
  if (stage==='dispatcher') {
    const matrix={'dispatcher.fixture':1,'control.revoked':1,'control.http.wide':1,'control.http.rare':1,'control.notExposed':1};
    for (const pct of [0,1,10,50,100]) {
      matrix['control.members.'+pct]=1;
      matrix['dispatch.'+pct+'.firstAfterPolicy.rare']=1;
      for(const kind of ['rare','wide','miss','prefix','multi','boundary','wide1','wide200']) {
        matrix['dispatch.'+pct+'.warmup.'+kind]=1;
        matrix['dispatch.'+pct+'.hot.'+kind]=5;
      }
    }
    return matrix;
  }
  if (stage==='restricted') {
    const matrix={'tool.tasks.read':30,'access.revoked':1,'tool.closed.notes.read':1,'tool.closed.tasks.read':1};
    for(const pct of [0,1,10,50,100]) {
      if(pct>0) matrix['access.'+pct+'.boundary']=1;
      if(pct<100) matrix['access.'+pct+'.deniedBoundary']=1;
      matrix['access.'+pct+(pct?'.notes.read':'.notes.denied')]=30;
    }
    return matrix;
  }
  if (stage==='index') return {'index.build':1,...Object.fromEntries([0,1,10,50,100].map(pct=>['index.original10.'+pct,10]))};
  return ({
    reads:{'hot.notes.read':30,'hot.tasks.read':30,'hot.tasks.list':3,'hot.notes.list':3},
    watch:{'watch.untilAllEvents':1,'watch.searchable':1}, prepare:{fixture64:1}, import:{'package.import':1}, cancel:{'package.cancel':1},
    editor:{'editor.preEdit':1,'editor.host':1,'editor.workbench':1,'editor.open':1,'editor.focus':1,
      'editor.key':20,'editor.persist':1,'editor.terminal':1},
    sftp:{'sftp.prepareBundle':2,'sftp.context':10,'sftp.firstScreen':10}
  })[stage];
}
function aggregate(s) {
  s.planned=planned(s.name);
  if(['reads','restricted','editor','watch'].includes(s.name)) Object.assign(s.planned,{
    'setup.seed':1,'setup.boot':1,'setup.waitIndex':1,'preflight.notes.list':1,
    'preflight.tasks.list':1,'preflight.notes.read':2,'preflight.tasks.read':2
  });
  for (const [name,count] of Object.entries(s.planned)) {
    const observed=s.samples.filter(e=>e.name===name).length;
    for(let i=observed;i<count;i++)
      record(s,{type:'sample',name,status:'skipped',reason:s.abort ?? stop ?? 'not-reached'});
  }
  const samples = s.samples;
  // DOM operations have their own evidence. Never publish a typing p95 if the saved document could not be verified.
  if (s.name==='editor') {
    // Grade the original title cutoff separately. Do this after the worker
    // has exited so a concurrent sample cannot clear the in-flight operation.
    const window89=s.details.find(e=>e.name==='editor.window89')?.data;
    const keys=samples.filter(x=>x.name==='editor.key');
    const counts=status=>keys.filter(k=>k.status===status).length;
    const verified=['editor.persist','editor.terminal'].every(name=>
      samples.some(x=>x.name===name && x.status==='ok' && x.evidence?.fullReadback)) &&
      keys.length===20 && counts('ok')===20 &&
      !samples.some(x=>x.status==='failed' || x.status==='timeout') && !s.abort;
    const timing=verified ? {keys:keys.length,
      ...Object.fromEntries(['inputMs','firstMutationMs','domMs','afterFrameMs'].map(key=>
        [key,distribution(keys.map(x=>x.evidence[key]))])),roundTripMs:distribution(keys.map(x=>x.wallMs))} : null;
    s.editorDiagnostic={window89:window89?.status??'skipped',hotVerified:verified,
      rawKeys:{ok:counts('ok'),failed:counts('failed'),timeout:counts('timeout'),skipped:counts('skipped')},
      hotTiming:timing};
    record(s,{type:'detail',name:'editor.diagnostic',data:s.editorDiagnostic});
    s.planned['editor.legacy89']=1;
    record(s,{type:'sample',name:'editor.legacy89',status:s.editorDiagnostic.window89,
      ...(window89?{ms:window89.ms,evidence:window89}:{reason:'not-reached'})});
    const durable=verified && window89?.status==='ok';
    s.fullReadback=durable;
    if(durable) record(s,{type:'detail',name:'typingVerified',data:timing});
    if(!durable) for(const e of keys) {
      if(e.status!=='ok') continue;
      e.status='failed';
      e.reason=verified?'legacy-window-not-met':'unconfirmed-document';
    }
  }
  if(s.name==='watch') {
    s.fullReadback=samples.some(x=>x.name==='watch.searchable' && x.status==='ok' && x.evidence?.indexVerified===2000);
    if(!s.fullReadback) for(const e of samples) if(e.name==='watch.untilAllEvents' && e.status==='ok') {
      e.status='failed'; e.reason='unconfirmed-index'; e.step='verification';
    }
  }
  s.totals = Object.fromEntries(['ok','failed','timeout','skipped'].map(status => [status, samples.filter(x => x.status === status).length]));
  s.series = Object.fromEntries([...new Set(samples.map(e => e.name))].map(name => {
    const all = samples.filter(e => e.name === name);
    const valid = all.filter(e => e.status === 'ok');
    return [name, { attempts: all.length, success: valid.length, ms: distribution(valid.map(e => e.ms)),
      failed: all.filter(e => e.status === 'failed').length, timeout: all.filter(e => e.status === 'timeout').length,
      skipped: all.filter(e => e.status === 'skipped').length }];
  }));
  record(s,{type:'summary',totals:s.totals,fullReadback:s.fullReadback});
}
let stop;
let terminate;
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  stop = 'interrupted';
  terminate?.(stop);
});
function childEnv(scratch) {
  const env = {};
  for (const [k,v] of Object.entries(process.env)) {
    if (/^(path|systemroot|windir|comspec|pathext|systemdrive|programfiles.*|commonprogramfiles.*|number_of_processors|processor_architecture|lang|tz|playwright_browsers_path)$/i.test(k)) env[k] = v;
  }
  if (!env.PLAYWRIGHT_BROWSERS_PATH && process.platform === 'win32' && process.env.LOCALAPPDATA)
    env.PLAYWRIGHT_BROWSERS_PATH = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
  return { ...env, HOME: scratch, USERPROFILE: scratch, APPDATA: scratch, LOCALAPPDATA: scratch,
    TMP: scratch, TEMP: scratch, TMPDIR: scratch, XDG_CONFIG_HOME: scratch, XDG_CACHE_HOME: scratch,
    XDG_DATA_HOME: scratch, TSX_DISABLE_CACHE: '1', NODE_ENV: 'production' };
}
async function launch(name, scratch) {
  const s = { name, start: resources(), samples: [], details: [], done: false };
  report.stages.push(s);
  save();
  if (!stop && unsafe(s.start,true)) stop = 'resource-floor';
  if (!stop && (sha !== git('rev-parse','HEAD') || dirty())) stop = 'checkout-changed';
  if (!stop && JSON.stringify(driverDigest())!==JSON.stringify(report.driver)) stop='driver-changed';
  if (stop) {
    s.abort=stop;
    aggregate(s);
    save();
    return;
  }
  console.log('E2', name);
  const child = fork(path.join(here, 'worker.mjs'), [name, scratch, args.browser ? path.resolve(args.browser) : ''], {
    cwd: root, env: childEnv(scratch), windowsHide: true, detached: process.platform !== 'win32',
    execArgv: ['--import', loader], stdio: ['ignore', 'ignore', 'ignore', 'ipc']
  });
  const closed = new Promise(resolve => child.once('close', (code,signal) => resolve({code, signal})));
  child.on('error', () => { s.spawnError = true; });
  s.workerPid=child.pid;
  record(s,{type:'detail',name:'process',data:{supervisorPid:process.pid,workerPid:child.pid}});
  save();
  child.on('message', event => {
    if (event && ['sample','begin','end','detail','done'].includes(event.type)) record(s,event);
  });
  s.minAvailable = s.start.available;
  s.minVolumeFree = Math.min(...s.start.volumes.map(v => v.free));
  terminate = reason => {
    if (s.abort || !child.pid || child.exitCode !== null || child.signalCode !== null) return;
    s.abort = reason;
    try {
      if (process.platform === 'win32') execFileSync(path.join(process.env.SystemRoot,'System32','taskkill.exe'),['/PID', String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});
      else process.kill(-child.pid,'SIGKILL');
    } catch { child.kill('SIGKILL'); stop = 'confirm-tree-exit'; }
    stop ??=reason;
  };
  const deadline = setTimeout(() => terminate('deadline'), seconds * 1000);
  const monitor = setInterval(() => {
    try {
      const r = resources();
      s.minAvailable = Math.min(s.minAvailable, r.available);
      s.minVolumeFree = Math.min(s.minVolumeFree, ...r.volumes.map(v => v.free));
      if (!unsafe(r,false)) return;
    } catch { /* Stop on lost visibility of a monitored volume. */ }
    stop = 'resource-floor';
    terminate(stop);
  }, 2000);
  s.exit = await closed;
  clearTimeout(deadline);
  clearInterval(monitor);
  terminate = undefined;
  if (!s.done || s.exit.code !== 0 || s.abort || s.spawnError || s.inFlight) {
    record(s, { type:'sample', name:s.inFlight ?? name + '.worker', status:s.abort === 'deadline' ? 'timeout':'failed',
      step:'worker',interruptedDuring:s.inFlightStep, reason:s.abort ?? 'incomplete-worker' });
    stop ??='confirm-tree-exit';
  }
  if(s.samples.some(e=>e.step==='cleanup')) stop ??='confirm-cleanup';
  s.end = resources();
  aggregate(s);
  save();
}
save();
try {
  for (const phase of wanted) {
    if(stop) {
      for(const name of phase==='package'?['prepare','import','cancel']:[phase]) {
        const skipped={name,abort:stop,samples:[],details:[],done:false};
        report.stages.push(skipped);
        aggregate(skipped);
      }
      save();
      continue;
    }
    const scratch = fs.mkdtempSync(path.join(run,'.scratch-'));
    try {
      if (phase === 'package') {
        await launch('prepare',scratch);
        for (const name of ['import','cancel']) {
          const prerequisite=name==='import'?'prepare':'import';
          const prior=report.stages.find(x=>x.name===prerequisite);
          if (!prior?.done || prior.exit?.code!==0 || prior.totals.ok!==1 || prior.totals.failed || prior.totals.timeout) {
            const s = { name, samples:[], details:[] };
            report.stages.push(s);
            s.abort=prerequisite+'-not-verified';
            aggregate(s);
          } else await launch(name,scratch);
        }
      } else await launch(phase,scratch);
    } catch (error) {
      stop ??='supervision-failed';
      throw error;
    } finally {
      if (path.dirname(scratch) !== run || fs.realpathSync(scratch) !== scratch || !path.basename(scratch).startsWith('.scratch-')) {
        report.retainedScratch=true;
        stop='scratch-path-changed';
        throw new Error('Scratch path changed');
      }
      if (stop) {
        report.retainedScratch=true;
      } else {
        try { fs.rmSync(scratch,{recursive:true,force:true,maxRetries:4,retryDelay:250}); }
        catch (error) {
          report.retainedScratch=true;
          const failed=report.stages.at(-1);
          record(failed,{type:'sample',name:'scratch.cleanup',step:'cleanup',status:'failed',reason:'scratch-cleanup-failed'});
          aggregate(failed);
          stop='scratch-cleanup-failed';
          throw error;
        }
      }
    }
  }
  report.endSha = git('rev-parse','HEAD');
  report.productClean = !dirty();
  report.driverUnchanged=JSON.stringify(driverDigest())===JSON.stringify(report.driver);
  report.state = stop || !report.driverUnchanged || !report.productClean || report.endSha !== sha || report.stages.some(s => s.totals.failed || s.totals.timeout)
    ? 'failed' : report.stages.some(s => s.totals.skipped) ? 'partial' : 'complete';
} catch {
  report.state = 'failed';
  report.supervisorError = 'supervision-or-cleanup-failed';
} finally {
  report.stopped = stop;
  report.end = resources();
  save();
  if (report.state !== 'complete') process.exitCode = 1;
}
