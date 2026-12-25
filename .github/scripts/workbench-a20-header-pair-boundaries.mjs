// Fixed numeric, bounded evidence for the same-host diagnostic pair only.
const order=["A","B","B","A","A","B","B","A","A","B"];
const finite=(n,min,max)=>typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;
const integer=(n,min,max)=>Number.isSafeInteger(n)&&finite(n,min,max);
const exact=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const timed=n=>finite(n,0,35000);
const no=reason=>({complete:false,diagnosticOnly:true,reason});
export function summarizeHeaderPairBoundaries(details,samples){
  if(!Array.isArray(details)||!Array.isArray(samples))return no("inventory");
  const frames=details.filter(v=>v?.name==="sftp.frame");
  const controls=details.filter(v=>v?.name==="pair.schedule-control");
  const measured=samples.filter(v=>v?.name==="sftp.firstScreen");
  if(frames.length!==10||controls.length!==10||measured.length!==10)return no("count");
  const rows=[];
  let cleanControls=0,unavailableControls=0;
  function identity(v,j){return v&&v.side===order[j]&&v.order===j&&v.i===Math.floor(j/2);}
  function load(v){return exact(v,["load1","parallelism"])&&finite(v.load1,0,100000)&&integer(v.parallelism,1,4096);}
  for(let j=0;j<10;j++){
    const f=frames[j].data,c=controls[j].data,m=measured[j];
    if(!identity(f,j)||!identity(c,j)||!identity(m?.meta,j)||m.status!=="ok"||
       !exact(c,["i","side","order","hostBefore","hostAfter","controllerCpu","control"])||
       ![f.commitMs,f.firstRafMs,f.frameMs].every(timed)||f.commitMs>f.firstRafMs||f.firstRafMs>f.frameMs||
       m.evidence?.commitMs!==f.commitMs||m.evidence?.firstRafMs!==f.firstRafMs||m.evidence?.frameMs!==f.frameMs||
       m.ms!==f.frameMs||!load(c.hostBefore)||!load(c.hostAfter)||c.hostBefore.parallelism!==c.hostAfter.parallelism||
       !exact(c.controllerCpu,["user","system"])||![c.controllerCpu.user,c.controllerCpu.system].every(v=>integer(v,0,3600000000)))
      return no("identity-or-boundary");
    const u=c.control;
    if(u?.state==="measured"){
      if(!exact(u,["state","firstRafMs","secondRafMs","mutations"])||!finite(u.firstRafMs,0,4000)||
        !finite(u.secondRafMs,u.firstRafMs,4000)||!integer(u.mutations,0,1000000))return no("control-shape");
      if(u.mutations===0)cleanControls++;
    }else{
      if(!exact(u,["state","reason"])||u.state!=="unavailable"||
        !["root-unavailable","bounded-control-unavailable"].includes(u.reason))return no("control-unavailable");
      unavailableControls++;
    }
    rows.push({i:f.i,side:f.side,order:f.order,commitToFirstRafMs:f.firstRafMs-f.commitMs,
      firstToSecondRafMs:f.frameMs-f.firstRafMs,hostBefore:c.hostBefore,hostAfter:c.hostAfter,controllerCpu:c.controllerCpu,
      idleControl:u.state==="measured"?{...u,quietDOM:u.mutations===0}:u});
  }
  return {complete:true,diagnosticOnly:true,originalThresholdCertified:false,cleanControls,unavailableControls,rows};
}
