// For the existing exact-title Native reporter only, after actual layout error.
// This pure allowlist never adjudicates the Native test's failure or ownership.
const name = "B13-native-failed-layout-cleanup";
const booleans = ["earlyFailedLayout", "clockWasVisible", "clockDismissed", "editorWasVisible", "editorDismissRequested", "discardWasVisible", "discardConfirmed", "editorGone", "zeroUncommittedProven", "cleanupComplete"];
const keys = ["protocol", ...booleans, "planCount"];
const exact = (v, names) => v !== null && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === names.length && names.every(k => Object.hasOwn(v, k));
export const cleanupStepNames = Object.freeze(["B13-native-cleanup-01-clock","B13-native-cleanup-02-editor","B13-native-cleanup-03-discard","B13-native-cleanup-04-uncommitted","B13-native-cleanup-05-owned-close"]);
export function cleanupReadback(result) {
  const a=Array.isArray(result?.attachments)?result.attachments.filter(x=>x?.name===name):[];
  if(a.length!==1||a[0].contentType!=="application/json"||typeof a[0].body!=="string"||a[0].body.length>4096||!/^[A-Za-z0-9+/]*={0,2}$/.test(a[0].body))return null;
  try {
    const bytes=Buffer.from(a[0].body,"base64");if(bytes.toString("base64")!==a[0].body)return null;
    const x=JSON.parse(bytes.toString("utf8"));
    if(!exact(x,keys)||x.protocol!==1||!booleans.every(k=>typeof x[k]==="boolean")||!x.earlyFailedLayout||
      !(x.planCount===null||(Number.isInteger(x.planCount)&&x.planCount>=0&&x.planCount<=10))||
      x.clockDismissed&&!x.clockWasVisible||x.editorDismissRequested&&!x.editorWasVisible||x.discardConfirmed&&(!x.discardWasVisible||!x.editorWasVisible)||
      x.zeroUncommittedProven&&x.planCount!==0||x.cleanupComplete&&(!x.editorGone||!x.zeroUncommittedProven||x.planCount!==0||x.clockWasVisible&&!x.clockDismissed||x.discardWasVisible&&!x.discardConfirmed))return null;
    return Object.fromEntries(keys.map(k=>[k,x[k]]));
  } catch {return null;}
}
// Existing reporter must independently prove correct old assertion line, root1,
// clean parent 42, actual five named nested steps, and natural descendant drain.
// Input here is ONLY the already-normalized exact cleanup steps from one case.
export function completedCleanup(result, steps) {
  const x=cleanupReadback(result);
  if(!x?.cleanupComplete||!Array.isArray(steps)||steps.length!==cleanupStepNames.length)return false;
  return steps.every((s,i)=>exact(s,["name","completed","error"])&&s.name===cleanupStepNames[i]&&s.completed===true&&s.error===false);
}
