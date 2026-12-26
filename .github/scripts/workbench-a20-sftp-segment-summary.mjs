import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ms = (v) => Number.isFinite(v) && v >= 0 && v <= 120000;
const integer = (v,min,max) => Number.isInteger(v) && v >= min && v <= max;
const sameMap = (a,b) => a && b && JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
const keys = (v,expected) => v && Object.keys(v).sort().join(",") === [...expected].sort().join(",");
const dist = (values) => {
  const x = [...values].sort((a,b)=>a-b);
  const q = (p) => x[Math.ceil(p*x.length)-1] ?? null;
  return {n:x.length,min:x[0]??null,p50:q(.5),p95:q(.95),max:x.at(-1)??null};
};
const fail = (reason) => ({protocol:1,diagnosticOnly:true,complete:false,reason,samples:[]});

export function summarizeSegmentObservations(report,expected) {
  if(!report || report.schema!==2 || report.sha!==expected.product || report.endSha!==expected.product ||
      report.productClean!==true || report.driverUnchanged!==true || report.state!=="complete" ||
      report.lockfile!==expected.lockfile || report.host?.platform!=="linux" || report.host?.arch!=="x64" ||
      !sameMap(report.driver,expected.driverHashes) || !Array.isArray(report.stages) || report.stages.length!==1 ||
      report.stages[0].name!=="sftp" || report.stages[0].done!==true || report.stages[0].exit?.code!==0) return fail("source-stage-unbound");
  const details=report.stages[0].details;
  if(!Array.isArray(details)) return fail("missing-details");
  const observed=details.filter(x=>x.name==="sftp.segment-observation");
  const frames=details.filter(x=>x.name==="sftp.frame");
  const ranges=details.filter(x=>x.name==="sftp.ranges");
  if(observed.length!==5||frames.length!==5||ranges.length!==5) return fail("missing-or-extra-observations");
  const samples=[];
  for(let i=0;i<5;i++){
    const selected=(rows)=>rows.filter(x=>x.data?.i===i);
    if([observed,frames,ranges].some(rows=>selected(rows).length!==1)) return fail("missing-or-duplicate-sample");
    const data=selected(observed)[0].data.observation, frame=selected(frames)[0].data, r=selected(ranges)[0].data;
    if(!keys(data,["protocol","parseMs","mount","moves"])||data.protocol!==1||!ms(data.parseMs)||
        !keys(data.mount,["commitMs","firstRafMs","secondRafMs","verifyMs"])||
        !Object.values(data.mount).every(ms) || data.mount.commitMs>data.mount.firstRafMs ||
        data.mount.firstRafMs>data.mount.secondRafMs || data.mount.commitMs!==frame.commitMs ||
        data.mount.secondRafMs!==frame.frameMs || frame.count!==5000 || frame.visible!==true ||
        !integer(frame.mounted,1,5000)||!integer(frame.visibleRows,2,frame.mounted) ||
        !Array.isArray(r.ranges)||r.coverage!==5000||r.ordered!==true||r.fullMount!==false||
        !Array.isArray(data.moves) || data.moves.length!==r.ranges.length-1 ||
        data.moves.length<1||data.moves.length>1502) return fail("mount-or-range-binding-invalid");
    // Cross-check the full ordered physical viewport walk, not just its claimed
    // aggregate coverage. The final range returns to zero and is not new coverage.
    let covered=0;
    for(let n=0;n<r.ranges.length;n++){
      const v=r.ranges[n];
      if(!v||v.visible!==true||!integer(v.firstIndex,0,4999)||!integer(v.lastIndex,v.firstIndex,4999)||
          !integer(v.mounted,1,5000)||!integer(v.visibleRows,2,v.mounted)||v.visibleRows!==v.lastIndex-v.firstIndex+1)
        return fail("scroll-range-invalid");
      if(n===r.ranges.length-1){if(v.firstIndex!==0||covered!==5000)return fail("scroll-coverage-invalid");continue;}
      if(v.firstIndex>covered||v.lastIndex<covered-1)return fail("scroll-coverage-invalid");
      covered=Math.max(covered,v.lastIndex+1);
    }
    const moveKeys=["sequence","assignMs","firstRafMs","secondRafMs","verifyMs","firstIndex","lastIndex","mounted","visibleRows","visible"];
    for(let n=0;n<data.moves.length;n++){
      const m=data.moves[n], actual=r.ranges[n+1];
      if(!keys(m,moveKeys) || m.sequence!==n || ![m.assignMs,m.firstRafMs,m.secondRafMs,m.verifyMs].every(ms) ||
          m.assignMs>m.firstRafMs||m.firstRafMs>m.secondRafMs ||
          !integer(m.firstIndex,0,4999)||!integer(m.lastIndex,m.firstIndex,4999)||
          !integer(m.mounted,1,5000)||!integer(m.visibleRows,2,m.mounted)||m.visible!==true||
          !actual||["firstIndex","lastIndex","mounted","visibleRows","visible"].some(k=>m[k]!==actual[k])) return fail("scroll-observation-invalid");
    }
    const mount=data.mount;
    samples.push({i,parseMs:data.parseMs,commitMs:mount.commitMs,commitToFirstRafMs:mount.firstRafMs-mount.commitMs,
      firstToSecondRafMs:mount.secondRafMs-mount.firstRafMs,screenVerifyMs:mount.verifyMs,
      frameMs:mount.secondRafMs,mounted:frame.mounted,visibleRows:frame.visibleRows,
      moves:data.moves.length,
      scrollAssignMs:dist(data.moves.map(m=>m.assignMs)),
      scrollFirstRafMs:dist(data.moves.map(m=>m.firstRafMs)),
      scrollSecondRafMs:dist(data.moves.map(m=>m.secondRafMs)),
      scrollRafIntervalMs:dist(data.moves.map(m=>m.secondRafMs-m.firstRafMs)),
      scrollScreenVerifyMs:dist(data.moves.map(m=>m.verifyMs))});
  }
  return {protocol:1,diagnosticOnly:true,complete:true,reason:null,originalThresholdCertified:false,
    boundary:"fixture parse outside timer; mutation observer plus first/second animation callbacks, real scroll and verification; no display paint or sort duration claim",
    samples,distributions:{parseMs:dist(samples.map(v=>v.parseMs)),commitMs:dist(samples.map(v=>v.commitMs)),
      commitToFirstRafMs:dist(samples.map(v=>v.commitToFirstRafMs)),firstToSecondRafMs:dist(samples.map(v=>v.firstToSecondRafMs)),
      frameMs:dist(samples.map(v=>v.frameMs)),screenVerifyMs:dist(samples.map(v=>v.screenVerifyMs))}};
}

if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  if(process.argv.length!==5) throw Error("usage: summarize-segments.mjs report.json driver-binding.json output.json");
  const [reportPath,expectedPath,outputPath]=process.argv.slice(2).map(x=>path.resolve(x));
  for(const name of [reportPath,expectedPath]){
    const stat=fs.lstatSync(name);
    if(!stat.isFile()||fs.realpathSync.native(name)!==name||stat.size>24*1024*1024)throw Error("invalid owned diagnostic input");
  }
  const value=summarizeSegmentObservations(JSON.parse(fs.readFileSync(reportPath,"utf8")),JSON.parse(fs.readFileSync(expectedPath,"utf8")));
  fs.writeFileSync(outputPath,JSON.stringify(value,null,2)+"\n",{mode:0o600,flag:"wx"});
  if(!value.complete)process.exitCode=1;
}
