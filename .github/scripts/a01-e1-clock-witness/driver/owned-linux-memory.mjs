// Linux-hosted historical calibration only. No PID enumeration and no other
// processes' environment, executable, command line or file descriptors are read.
import { readFileSync, readdirSync } from "node:fs";
const num=x=>Number.isSafeInteger(x)&&x>0;
const assert=x=>{if(!x)throw Error("owned-memory-sample-unverified");};
function decode(raw){const head=raw.indexOf(" ("),tail=raw.lastIndexOf(") ");assert(head>0&&tail>head);const v=raw.slice(tail+2).trim().split(/\s+/u);const pid=Number(raw.slice(0,head)),parent=Number(v[1]),birth=v[19];assert(num(pid)&&Number.isSafeInteger(parent)&&parent>=0&&/^\d+$/u.test(birth));return {pid,parent,birth};}
export function ownedLinuxMemory(roots,io={read:p=>readFileSync(p,"utf8"),list:p=>readdirSync(p)}){
 assert(process.platform==="linux"||io.testOnly===true);assert(Array.isArray(roots)&&roots.length>0&&roots.length<=8);
 assert(roots.every(r=>num(r?.proc?.pid)&&r.proc.exitCode===null&&!r.proc.signalCode));
 const seen=new Map(),initial=roots.map(r=>r.proc.pid),queue=initial.map(pid=>({pid,parent:null,birth:null,root:true}));let rssBytes=0;
 for(let i=0;i<queue.length;i++){
  assert(queue.length<=8192);let {pid,parent,birth,root}=queue[i];if(seen.has(pid)){const p=seen.get(pid);assert((root||p.parent===parent)&&(!birth||BigInt(p.birth)>=BigInt(birth)));continue;}
  const base="/proc/"+pid;let before,state,threads;
  try{before=decode(io.read(base+"/stat"));assert(before.pid===pid&&(root||before.parent===parent&&BigInt(before.birth)>=BigInt(birth)));state=io.read(base+"/status");threads=io.list(base+"/task");}
  catch(e){if(!root&&e.code==="ENOENT")continue;throw e;}
  const rss=/^VmRSS:\s*(\d+)\s+kB$/mu.exec(state),zombie=/^State:\s*Z\s/mu.test(state);assert(rss||zombie);
  const children=new Set();for(const tid of threads){assert(/^\d+$/u.test(tid));let text;try{text=io.read(base+"/task/"+tid+"/children");}catch(e){if(e.code==="ENOENT")continue;throw e;}for(const s of text.trim().split(/\s+/u)){if(!s)continue;assert(/^\d+$/u.test(s)&&num(Number(s)));children.add(Number(s));}}
  let after;try{after=decode(io.read(base+"/stat"));}catch(e){if(!root&&e.code==="ENOENT")continue;throw e;}assert(after.pid===before.pid&&after.birth===before.birth&&after.parent===before.parent);
  seen.set(pid,before);const amount=rss?Number(rss[1])*1024:0;assert(Number.isSafeInteger(amount)&&amount>=0);rssBytes+=amount;
  for(const child of children)queue.push({pid:child,parent:pid,birth:before.birth,root:false});
 }
 assert(initial.every(pid=>seen.has(pid))&&rssBytes>0&&roots.every(r=>r.proc.exitCode===null&&!r.proc.signalCode));return {processes:seen.size,rssBytes};
}
