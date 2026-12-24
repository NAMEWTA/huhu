import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

export const now = () => performance.now();
export const hash = data => createHash('sha256').update(data).digest('hex');
export const load = file => import(pathToFileURL(path.resolve(file)).href);
export function distribution(raw) {
  const sorted = [...raw].sort((a,b) => a-b);
  const q = p => sorted[Math.ceil(p * sorted.length) - 1] ?? null;
  return { n: raw.length, min: sorted[0] ?? null, p50:q(.5), p95:q(.95), max:q(1) };
}
export function requireThat(ok, tag) {
  if (!ok) throw Object.assign(new Error(tag), { tag });
}
// Never serialize messages, stacks, headers, URLs, command lines or application response bodies.
export function failure(error) {
  const code = error?.tag ?? error?.code;
  if (error?.name === 'TimeoutError' || code === 'ETIMEDOUT') return {status:'timeout',reason:error.tag ?? 'timeout'};
  const reason = typeof code === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(code) ? code : 'unexpected-error';
  return {status:'failed', reason};
}
const send = e => process.send({...e,pid:process.pid,sourceUtc:new Date().toISOString()});
export function timeout(tag) {
  return Object.assign(new Error(),{name:'TimeoutError',tag});
}
// Use for bounded I/O only. The caller closes the underlying page or session on timeout.
export async function bounded(ms, fn, tag) {
  let timer;
  try {
    return await Promise.race([fn(),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(timeout(tag)),ms);
    })]);
  } finally { clearTimeout(timer); }
}
export async function cleanup(name, close) {
  try {
    await close();
    detail('cleanup',{name,ok:true});
  } catch (err) {
    send({type:'sample',name:name+'.cleanup',...failure(err),step:'cleanup'});
    throw Object.assign(new Error(),{recorded:true,cleanup:true});
  }
}
export const detail = (name,data) => send({type:'detail',name,data});
export const skip = (name,reason,n=1) => {
  for (let i=0;i<n;i++) send({type:'sample',name,status:'skipped',reason});
};
export const memory = () => ({rss:process.memoryUsage.rss(), peak:process.resourceUsage().maxRSS * 1024});
export async function measure(name, meta, run, verify = () => ({}), { fatal = true, metric, limit = 120000 } = {}) {
  const before = memory();
  const beginUtc = new Date().toISOString();
  send({type:'begin',name,meta,beginUtc});
  const start = now();
  let wallMs, after, verifyStart, endUtc, step='operation';
  try {
    let value, returned=false;
    try {
      value = await run();
      returned=true;
    } finally {
      wallMs = now()-start;
      endUtc = new Date().toISOString();
      after = memory();
      const callStartEpochMs=performance.timeOrigin+start;
      send({type:'end',name,meta,beginUtc,endUtc,returned,wallMs,before,after,
        callStartEpochMs,callEndEpochMs:callStartEpochMs+wallMs});
    }
    if (wallMs > limit) throw timeout('operation-over-budget');
    step='verification';
    verifyStart=now();
    const evidence = await verify(value);
    const ms = metric ? metric(value) : wallMs;
    requireThat(Number.isFinite(ms) && ms >= 0,'invalid-timing');
    send({type:'sample',name,meta,status:'ok',ms,wallMs,before,after,beginUtc,endUtc,verifyMs:now()-verifyStart,evidence});
    return value;
  } catch (e) {
    send({type:'sample',name,meta,...failure(e),step,wallMs,before,after,beginUtc,endUtc,
      ...(verifyStart!==undefined && {verifyMs:now()-verifyStart})});
    if (fatal) throw Object.assign(new Error(),{recorded:true});
  }
}
