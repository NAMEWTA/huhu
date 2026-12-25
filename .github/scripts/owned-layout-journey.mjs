import { cleanupReadback, cleanupStepNames, completedCleanup } from "./cleanup-readback-fragment.mjs";

// Read only runner-owned named test.step records. Keep nearest fixed owner and
// order, tolerating non-contract outer wrappers without ever returning titles
// or errors that do not belong to the frozen spec.
const closeName = "B13-native-42-close-app";
const layoutName = "B13-layout-native-shortcut-targets";
const cleanupAttachment = "B13-native-failed-layout-cleanup";
const demanded = new Set([...cleanupStepNames, closeName, layoutName]);
function collect(result, names=demanded) {
  const rows=[];
  function visit(steps, parent, withinClose) {
    if (!Array.isArray(steps)) return;
    for (const step of steps) {
      const known=names.has(step?.title);
      if (known) rows.push({name:step.title,parent,withinClose,completed:Number.isFinite(step.duration)&&step.duration>=0,
        error:!!step.error,rawError:step.error});
      visit(step?.steps,known?step.title:parent,withinClose||step?.title===closeName);
    }
  }
  visit(result?.steps,null,false);
  return rows;
}
const publicRow=({name,parent,withinClose,completed,error})=>({name,parent,withinClose,completed,error});
export function cleanupJourney(result) {
  const rows=collect(result);
  const close=rows.filter(r=>r.name===closeName);
  const layout=rows.filter(r=>r.name===layoutName);
  const sub=rows.filter(r=>cleanupStepNames.includes(r.name));
  const closeClean=close.length===1&&!close[0].withinClose&&close[0].parent===null&&close[0].completed&&!close[0].error;
  const oldLayout=layout.length===1&&!layout[0].withinClose&&layout[0].parent===null&&layout[0].completed&&layout[0].error;
  const witness=cleanupReadback(result);
  const ordered=sub.map(({name,completed,error})=>({name,completed,error}));
  const complete=closeClean&&oldLayout&&rows.indexOf(layout[0])<rows.indexOf(close[0])&&
    sub.every(r=>r.withinClose&&r.parent===closeName)&&completedCleanup(result,ordered);
  return {complete,closeClean,oldLayout,steps:sub.map(publicRow),proof:witness};
}
export function ordinaryNativeLifecycle(result) {
  const rows=collect(result);
  const close=rows.filter(r=>r.name===closeName);
  return close.length===1&&close[0].completed&&!close[0].error&&close[0].parent===null&&
    !rows.some(r=>cleanupStepNames.includes(r.name))&&!result?.attachments?.some(a=>a?.name===cleanupAttachment);
}
// Both arms preserve original 01…14 → layout → 15…42 and the known detail
// owner. Old failure stops at layout before 42 and never executes 15…41/26.
export function nativeJourneyPlacement(result,nativeNames,detailNames,expectedDetail,old) {
  const names=new Set([...nativeNames,layoutName,...detailNames,...cleanupStepNames]);
  const rows=collect(result,names);
  const primary=rows.filter(r=>nativeNames.includes(r.name)||r.name===layoutName);
  const details=rows.filter(r=>detailNames.includes(r.name));
  const cleanup=rows.filter(r=>cleanupStepNames.includes(r.name));
  const expectedPrimary=[...nativeNames.slice(0,14),layoutName,
    ...(old?[closeName]:nativeNames.slice(14))];
  const order=primary.length===expectedPrimary.length&&primary.every((r,i)=>
    r.name===expectedPrimary[i]&&r.parent===null&&r.completed&&(r.error===(old&&r.name===layoutName)));
  const ownerName=nativeNames[25];
  const detailOwned=details.length===expectedDetail.length&&details.every((r,i)=>
    r.name===expectedDetail[i]&&r.parent===ownerName&&r.completed&&!r.error);
  const cleanupOwned=old?cleanup.length===cleanupStepNames.length&&cleanup.every((r,i)=>
    r.name===cleanupStepNames[i]&&r.parent===closeName&&r.completed&&!r.error):cleanup.length===0;
  return {complete:order&&detailOwned&&cleanupOwned,order,detailOwned,cleanupOwned,
    primaryCount:primary.length,detailCount:details.length,cleanupCount:cleanup.length,
    primary:primary.map(publicRow),details:details.map(publicRow),cleanup:cleanup.map(publicRow)};
}
const aggregateMarker=/AggregateError|B13 original layout failure and cleanup|B13 failed-layout (?:dialog cleanup|owned application close)/i;
function aggregateLike(error) {
  if(!error)return false;
  if(typeof error==="string")return aggregateMarker.test(error);
  if(typeof error!=="object"||Array.isArray(error))return false;
  return [error.name,error.message,error.stack,error.value].some(v=>typeof v==="string"&&aggregateMarker.test(v))||
    error.cause!=null||error.errors!=null;
}
export function primaryLayoutFailure(error,normalized,line) {
  if(!error||!Number.isSafeInteger(line)||line<=0||aggregateLike(error))return false;
  return normalized?.kind==="assertion"&&normalized.sourceLine===line;
}
// Playwright 1.65 JSON result.errors formats message + optional location;
// per test.step error stays raw (message/stack/value/optional location).
// Missing location is not invented. Check only exact frozen source identity.
function observeFailure(error,file,product,line) {
  if(!error)return {status:"unavailable",kind:null,sourceLine:null};
  if(aggregateLike(error))return {status:"mismatch",kind:"aggregate-or-cleanup",sourceLine:null};
  const values=typeof error==="string"?[error]:[error.name,error.message,error.stack,error.value];
  const text=values.filter(v=>typeof v==="string").join("\n").replace(/\x1b\[[0-9;]*[A-Za-z]/g,"").replaceAll("\\","/");
  const esc=file.replace(/[.*+?^\${}()|[\]\\]/g,"\\$&");
  const match=new RegExp(esc+":(\\d+):(\\d+)").exec(text);
  const stackLine=match?Number(match[1]):null;
  const loc=typeof error==="object"?error.location:null;
  const locFile=typeof loc?.file==="string"?loc.file.replaceAll("\\","/"):null;
  const locKnown=locFile===file||locFile==="tests/e2e/"+file||locFile===product+"/tests/e2e/"+file;
  const locLine=locKnown&&Number.isSafeInteger(loc.line)&&loc.line>0?loc.line:null;
  const kind=(/TimeoutError|timed out|test timeout/i.test(text)||values.some(v=>typeof v==="string"&&/^\s*timeout\s*$/i.test(v)))?"timeout":
    /Cannot find module|ERR_MODULE_NOT_FOUND|Failed to load url/i.test(text)?"missing-module":
    /AssertionError|expect\(/i.test(text)?"assertion":
    /Error: executable doesn't exist|Executable doesn't exist/i.test(text)?"missing-browser":null;
  if ((locFile!==null&&!locKnown)||(stackLine!==null&&locLine!==null&&stackLine!==locLine))
    return {status:"mismatch",kind,sourceLine:stackLine??locLine};
  const sourceLine=stackLine??locLine;
  if(kind!==null&&kind!=="assertion"||sourceLine!==null&&sourceLine!==line)
    return {status:"mismatch",kind,sourceLine};
  return {status:kind==="assertion"&&sourceLine===line?"matched":"unavailable",kind,sourceLine};
}
export function layoutErrorObservation(result, file, product, line) {
  const layout=collect(result).filter(r=>r.name===layoutName);
  const step=layout.length===1?observeFailure(layout[0].rawError,file,product,line):
    {status:"unavailable",kind:null,sourceLine:null};
  const rawPrimary=observeFailure(result?.error,file,product,line);
  // The separate serialized top-level primary must already be unique and
  // independently match. A missing raw primary adds no proof; contradictions
  // are rejected, while an unobservable step error cannot qualify.
  return {step,rawPrimary,complete:step.status==="matched"&&rawPrimary.status!=="mismatch"};
}
