import { assessE2 } from "./workbench-a20-report.mjs";
const match=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const planned={"sftp.prepareBundle":2,"sftp.context":10,"sftp.firstScreen":10};
const single={"sftp.prepareBundle":1,"sftp.context":5,"sftp.firstScreen":5};
const expected=["A","B","B","A","A","B","B","A","A","B"];
const ms=(v)=>Number.isFinite(v)&&v>=0;
const cold=(v)=>v?.started===true&&v.setupReads===0&&Number.isSafeInteger(v.mountReads)&&v.mountReads>0&&
  v.nullReads===v.mountReads&&v.otherStorageReads===0&&v.exceptions===0&&ms(v.callMs)&&ms(v.maxCallMs)&&v.callMs>=v.maxCallMs;
export function summarizePaired(raw,exit,binding){
  const stage=raw?.stages?.length===1?raw.stages[0]:null;
  const samples=stage?.samples??[], details=stage?.details??[];
  const no=()=>({verdict:"incomplete",diagnosticOnly:true,originalThresholdCertified:false,reason:"exact same-host pair evidence incomplete"});
  if(exit!==0||!stage||!match(stage.planned,planned)||samples.length!==22||
     samples.some(s=>s.status!=="ok")||!Object.entries(planned).every(([n,c])=>samples.filter(s=>s.name===n).length===c))return no();
  const bundles=samples.filter(s=>s.name==="sftp.prepareBundle");
  if(!match(bundles.map(v=>v.meta?.side),["A","B"])||bundles.some(v=>{
    const side=binding.sides[v.meta.side],e=v.evidence;
    return e?.side!==v.meta.side||e.source!==side.source||e.hookSha256!==side.hookSha256||e.hits!==1;
  })||bundles[0].evidence.entrySha256===bundles[1].evidence.entrySha256)return no();
  const warm=details.filter(d=>d.name==="pair.warmup");
  if(!match(warm.map(w=>w.data?.side),["A","B"])||warm.some(w=>w.data.ready!==true||w.data.external!==0||w.data.errors!==0||!cold(w.data.cold)))return no();
  const journey=samples.filter(s=>s.name!=="sftp.prepareBundle");
  if(!match(journey.map(v=>v.name),expected.flatMap(()=>["sftp.context","sftp.firstScreen"]))||
     journey.some((v,n)=>{const order=Math.floor(n/2);return v.meta?.side!==expected[order]||
       v.meta.order!==order||v.meta.i!==Math.floor(order/2);}))return no();
  for(const name of ["sftp.frame","sftp.ranges"]){
    const rows=details.filter(d=>d.name===name);
    if(rows.length!==10||rows.some((v,order)=>v.data?.side!==expected[order]||v.data.order!==order||v.data.i!==Math.floor(order/2)))return no();
  }
  const coldRows=details.filter(d=>d.name==="pair.coldPreference");
  if(coldRows.length!==10||coldRows.some((x,order)=>x.data?.side!==expected[order]||
    x.data.order!==order||x.data.i!==Math.floor(order/2)||!cold(x.data.observed)))return no();
  const browser=details.filter(v=>v.name==="browser");
  if(browser.length!==1)return no();
  const sides={};
  for(const side of ["A","B"]){
    // The root remains the actual NEW checkout for both projections.
    // This is only an evaluation of original shape predicates on actual
    // per-side samples, never a manufactured independent old checkout receipt.
    const filtered={...stage,planned:single,samples:samples.filter(v=>v.meta?.side===side),
      details:details.filter(v=>!["sftp.frame","sftp.ranges"].includes(v.name)||v.data.side===side)};
    const proof=assessE2({...raw,stages:[filtered]},exit,binding.product,binding.driverHashes,binding.lockfile);
    if(!proof.qualified||proof.cases.length!==5||!proof.cases.every(v=>v.valid&&ms(v.frameMs)&&ms(v.commitMs)))return no();
    sides[side]={source:binding.sides[side].source,hookSha256:binding.sides[side].hookSha256,
      bundleSha256:bundles.find(v=>v.meta.side===side).evidence.entrySha256,
      cases:proof.cases.map(c=>({...c,doubleFrameMs:c.frameMs-c.commitMs})),distribution:proof.distribution};
  }
  const pairs=sides.A.cases.map((a,i)=>({i,order:i%2===0?"AB":"BA",
    oldFrameMs:a.frameMs,newFrameMs:sides.B.cases[i].frameMs,
    oldCommitMs:a.commitMs,newCommitMs:sides.B.cases[i].commitMs,
    deltaFrameMs:sides.B.cases[i].frameMs-a.frameMs,deltaCommitMs:sides.B.cases[i].commitMs-a.commitMs}));
  return {verdict:"passed",diagnosticOnly:true,originalThresholdCertified:false,
    origin:"same verified new source tree, symmetric exact single-device-preferences Git blob projection, not independent old checkout",
    inputObservationBoundary:"actual preference-key getItem calls in fresh contexts, no forced pre-read; all null, no egress errors; read call duration only, not total schema CPU, physical paint or standalone old product",
    coldInputs:coldRows.map(v=>v.data),
    observedRoot:raw.sha,browser:browser[0].data.version,order:expected,sides,pairs};
}
