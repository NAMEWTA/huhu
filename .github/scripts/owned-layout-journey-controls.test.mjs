import test from "node:test";
import assert from "node:assert/strict";
import { cleanupJourney,ordinaryNativeLifecycle,primaryLayoutFailure,nativeJourneyPlacement,layoutErrorObservation } from "./owned-layout-journey.mjs";
import {cleanupStepNames} from "./cleanup-readback-fragment.mjs";
const p=()=>({protocol:1,earlyFailedLayout:true,clockWasVisible:true,clockDismissed:true,editorWasVisible:true,editorDismissRequested:true,discardWasVisible:true,discardConfirmed:true,editorGone:true,planCount:0,zeroUncommittedProven:true,cleanupComplete:true});
const step=(title,x={})=>({title,duration:10,...x});
const att=()=>({name:"B13-native-failed-layout-cleanup",contentType:"application/json",body:Buffer.from(JSON.stringify(p())).toString("base64")});
const r=()=>({attachments:[att()],steps:[step("B13-layout-native-shortcut-targets",{error:{message:"assertion"}}),step("B13-native-42-close-app",{steps:cleanupStepNames.map(n=>step(n))})]});
test("owned old complete ordered nested cleanup plus exclusive old failure",()=>{assert.equal(cleanupJourney(r()).complete,true);assert.equal(ordinaryNativeLifecycle(r()),false);});
test("matching names outside actual close do not qualify",()=>{const a=r();a.steps.push(a.steps[1].steps.pop());assert.equal(cleanupJourney(a).complete,false);});
test("duplicate close or cleanup never qualifies",()=>{for(const k of [0,1]){const a=r();k?a.steps.push(a.steps[1]):a.steps[1].steps.push(a.steps[1].steps[0]);assert.equal(cleanupJourney(a).complete,false);}});
test("wrong order, missing, negative or failed cleanup is rejected",()=>{for(const mut of [s=>s.reverse(),s=>s.pop(),s=>s[2].duration=-1,s=>s[3].error={}]){const a=r();mut(a.steps[1].steps);assert.equal(cleanupJourney(a).complete,false);}});
test("timed-out parent close and nonfailed old layout are not proof",()=>{for(const mut of [a=>a.steps[1].duration=-1,a=>a.steps[1].error={},a=>delete a.steps[0].error]){const b=r();mut(b);assert.equal(cleanupJourney(b).complete,false);}});
test("missing, duplicate or nonzero-plan attachment never qualifies",()=>{for(const mut of [a=>a.attachments.pop(),a=>a.attachments.push(att()),a=>a.attachments[0].body=Buffer.from(JSON.stringify({...p(),planCount:1})).toString("base64")]){const b=r();mut(b);assert.equal(cleanupJourney(b).complete,false);}});
test("normal new journey forbids failure-only attachment and steps",()=>{let b=r();b.attachments=[];b.steps[1].steps=[];delete b.steps[0].error;assert.equal(ordinaryNativeLifecycle(b),true);b.attachments.push(att());assert.equal(ordinaryNativeLifecycle(b),false);b.attachments=[];b.steps[1].steps.push(step(cleanupStepNames[0]));assert.equal(ordinaryNativeLifecycle(b),false);});
test("ordinary expected assertion is distinct from alternatives and aggregated cleanup",()=>{const n={kind:"assertion",sourceLine:1736};assert.equal(primaryLayoutFailure({message:"Expected true"},n,1736),true);for(const [e,q,l] of [[{message:"AggregateError: expect(false)"},n,1736],[{stack:"B13 failed-layout dialog cleanup"},n,1736],[new Error("x"),{...n,kind:"timeout"},1736],[{},n,1589],[null,n,1736]])assert.equal(primaryLayoutFailure(e,q,l),false);});

const names=["B13-native-01-open-app", "B13-native-02-engine-ready", "B13-native-03-workbench-zone", "B13-native-04-open-automations", "B13-native-05-plan-directory", "B13-native-06-open-create", "B13-native-07-action", "B13-native-08-input-text", "B13-native-09-trigger", "B13-native-10-frequency", "B13-native-11-start-on", "B13-native-12-fill-time", "B13-native-13-open-clock", "B13-native-14-clock-value", "B13-native-15-keyboard-end", "B13-native-16-close-return-focus", "B13-native-17-clock-reopen", "B13-native-18-exact-segments", "B13-native-19-uncommitted", "B13-native-20-preview", "B13-native-21-save", "B13-native-22-read-list", "B13-native-23-read-plan", "B13-native-24-dst-zone", "B13-native-25-create-task", "B13-native-26-open-reminders", "B13-native-27-add-reminder", "B13-native-28-gap-date", "B13-native-29-gap-open", "B13-native-30-gap-invalid", "B13-native-31-gap-save-block", "B13-native-32-overlap-date", "B13-native-33-overlap-open", "B13-native-34-overlap-block", "B13-native-35-overlap-resolve", "B13-native-36-save-reminder", "B13-native-37-read-reminder", "B13-native-38-edit-reminder", "B13-native-39-overlap-reopen", "B13-native-40-reopen-value", "B13-native-41-return-list", "B13-native-42-close-app"];
const detail=["B13-native-detail-26-plan-closed", "B13-native-detail-26-saved-plan-open", "B13-native-detail-26-saved-plan-dismissed", "B13-native-detail-26-rail-button", "B13-native-detail-26-drawer-button", "B13-native-detail-26-task-module", "B13-native-detail-26-task-row-visible", "B13-native-detail-26-task-row-click", "B13-native-detail-26-task-detail", "B13-native-detail-26-reminder-trigger", "B13-native-detail-26-reminder-panel"];
function oldJourney(b){b.steps.unshift(...names.slice(0,14).map(n=>step(n)));return b;}
function newJourney(branch){const steps=names.map((n,i)=>step(n,i===25?{steps:[...detail.slice(0,3),detail[3+branch],...detail.slice(5)].map(n=>step(n))}:{}));steps.splice(14,0,step("B13-layout-native-shortcut-targets"));return {steps,attachments:[]};}
test("ordered old layout between 14 and close, exact five nearest fixed close owners",()=>{
  const b=r();
  assert.equal(nativeJourneyPlacement(oldJourney(b),names,detail,[],true).complete,true);
  for(const change of [s=>s.push(...s.splice(14,1)),s=>{const c=s.at(-1);c.steps[0].steps=[c.steps.splice(1,1)[0]];},s=>s.push(s.at(-1).steps.pop())]){
    const a=oldJourney(r());change(a.steps);assert.equal(nativeJourneyPlacement(a,names,detail,[],true).complete,false);
  }
});
test("new 42 plus layout and 10 detail under actual 26, both legitimate conditional branches",()=>{
  for(const choose of [0,1]){
    const a=newJourney(choose);assert.equal(nativeJourneyPlacement(a,names,detail,[...detail.slice(0,3),detail[3+choose],...detail.slice(5)],false).complete,true);
  }
});
test("new moved layout, outside details, wrong branch, old cleanup are rejected",()=>{
  const expected=[...detail.slice(0,3),detail[3],...detail.slice(5)];
  for(const mutate of [s=>s.push(...s.splice(14,1)),s=>{const n=s.find(t=>t.title===names[25]);s.push(...n.steps);n.steps=[];},
    s=>s.find(t=>t.title===names[25]).steps.push(step(detail[4])),s=>s.at(-1).steps=[step(cleanupStepNames[0])]]){
    const b=newJourney(0);mutate(b.steps);assert.equal(nativeJourneyPlacement(b,names,detail,expected,false).complete,false);
  }
});
test("non-contract wrappers preserve nearest known owners without changing ordering",()=>{
  const a=oldJourney(r());const close=a.steps.at(-1);close.steps=[step("wrapper",{steps:close.steps})];
  a.steps=[step("wrapper",{steps:a.steps})];
  assert.equal(nativeJourneyPlacement(a,names,detail,[],true).complete,true);
  assert.equal(cleanupJourney(a).complete,true);
});
test("structured aggregate name/value/cause/errors cannot be a primary",()=>{
  const n={kind:"assertion",sourceLine:1736};
  for(const e of [{name:"AggregateError",message:"expect(false)"},{value:"AggregateError",message:"expect(false)"},{message:"expect(false)",cause:{}},{message:"expect(false)",errors:[]}]){
    assert.equal(primaryLayoutFailure(e,n,1736),false);
  }
});
test("raw layout error requires actual exact line and assertion category",()=>{
  const b=r(),e={message:"Error: expect(received).toEqual(expected)",stack:"at workflows/tasks-motion-combo.spec.ts:1736:3"};
  b.steps[0].error=e;
  const f="workflows/tasks-motion-combo.spec.ts",p="/owned/product";
  assert.equal(layoutErrorObservation(b,f,p,1736).complete,true);
  b.steps[0].error={message:e.message,location:{file:p+"/tests/e2e/"+f,line:1736,column:3}};
  assert.equal(layoutErrorObservation(b,f,p,1736).complete,true);
  for(const wrong of [{message:"timeout",stack:e.stack},{message:e.message,stack:"at "+f+":1180:3"},{...e,location:{file:p+"/tests/e2e/"+f,line:1180,column:3}},{...e,name:"AggregateError"}]){
    b.steps[0].error=wrong;const x=layoutErrorObservation(b,f,p,1736);assert.equal(x.complete,false);assert.equal(x.step.status,"mismatch");
  }
});
test("missing raw step location is explicitly unavailable, conflicting raw primary rejects",()=>{
  const f="workflows/tasks-motion-combo.spec.ts",p="/owned/product",b=r();
  b.steps[0].error={message:"Error: expect(received).toEqual(expected)"};
  const x=layoutErrorObservation(b,f,p,1736);
  assert.equal(x.step.status,"unavailable");assert.equal(x.complete,false);assert.equal(x.step.sourceLine,null);
  b.steps[0].error={...b.steps[0].error,stack:"at "+f+":1736:3"};
  b.error={name:"AggregateError",message:"expect(false)"};
  assert.equal(layoutErrorObservation(b,f,p,1736).complete,false);
});
