import test from "node:test";
import assert from "node:assert/strict";
import { summarizeHeaderPairBoundaries } from "./workbench-a20-header-pair-boundaries.mjs";
const sides=["A","B","B","A","A","B","B","A","A","B"];
function fixture(){
  const ids=sides.map((side,order)=>({side,order,i:Math.floor(order/2)}));
  const frames=ids.map(x=>({name:"sftp.frame",data:{...x,commitMs:31,firstRafMs:44,frameMs:58}}));
  const controls=ids.map(x=>({name:"pair.schedule-control",data:{...x,hostBefore:{load1:1,parallelism:4},hostAfter:{load1:1.1,parallelism:4},
    controllerCpu:{user:1300,system:800},control:{state:"measured",firstRafMs:11,secondRafMs:27,mutations:0}}}));
  const samples=ids.map(x=>({name:"sftp.firstScreen",status:"ok",meta:x,ms:58,evidence:{commitMs:31,firstRafMs:44,frameMs:58}}));
  return {details:[...frames,...controls],samples};
}
function check(f){return summarizeHeaderPairBoundaries(f.details,f.samples);}
test("exact ordered ten real-shape samples retain three phase and separate idle control",()=>{
  const v=check(fixture());
  assert.equal(v.complete,true);assert.equal(v.cleanControls,10);
  assert.equal(v.rows[0].commitToFirstRafMs,13);assert.equal(v.rows[0].firstToSecondRafMs,14);
  assert.equal(v.originalThresholdCertified,false);
});
test("wrong order, lost direct numeric timestamp or inconsistent original evidence fails",()=>{
  for(const mutation of [f=>f.details[1].data.side="A",f=>delete f.details[1].data.firstRafMs,
    f=>f.samples[1].evidence.firstRafMs=43,f=>f.details.splice(0,1),f=>f.samples[1].ms=57]){
    const f=fixture();mutation(f);assert.equal(check(f).complete,false);
  }
});
test("reject reversed, nonfinite and out-of-window samples",()=>{
  for(const value of [30,60,NaN,Infinity,"44"]){
    const f=fixture();f.details[0].data.firstRafMs=value;f.samples[0].evidence.firstRafMs=value;
    assert.equal(check(f).complete,false);
  }
});
test("idle mutation is not quiet; unavailable is retained explicitly without fabricating zero",()=>{
  const f=fixture();f.details[10].data.control.mutations=2;
  f.details[11].data.control={state:"unavailable",reason:"bounded-control-unavailable"};
  const v=check(f);assert.equal(v.cleanControls,8);assert.equal(v.unavailableControls,1);assert.equal(v.rows[0].idleControl.quietDOM,false);
  assert.equal(v.rows[1].idleControl.state,"unavailable");
});
test("invalid idle/host or surprising field is not accepted",()=>{
  for(const mutation of [f=>f.details[10].data.hostAfter.parallelism=3,
    f=>f.details[10].data.controllerCpu.user=-1,
    f=>f.details[10].data.control.secondRafMs=1,
    f=>f.details[10].data.control.privatePath="not-allowed",
    f=>f.details[10].data.control={state:"unavailable",reason:"arbitrary"}]){
    const f=fixture();mutation(f);assert.equal(check(f).complete,false);
  }
});
