import {verifySuiteInventoryControls} from "./workbench-a23-suite-inventory-controls.mjs";
import {verifyProviderSelectionControls} from "./workbench-a23-provider-selection-controls.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
const base=path.dirname(new URL(import.meta.url).pathname);
const S=path.resolve(base,"../..");
const bound=JSON.parse(fs.readFileSync(path.join(S,".github/scripts/workbench-a23-cause-scope.json"),"utf8"));
const source=fs.readFileSync(path.join(S,".github/scripts/workbench-a23-cause-controller.mjs"),"utf8");
const body=source.slice(source.indexOf("function aggregateReceipt("),source.indexOf("async function runStage("));
const digest=raw=>createHash("sha256").update(raw).digest("hex");
const aggregate=new Function("fs","bound","digest",body+"\nreturn aggregateReceipt;")({statSync:()=>({size:0}),readFileSync:()=>Buffer.from(input)},bound,digest);
let input="";
const full=[
"$ "+bound.rootTypecheckScript,"Scope: 3 of 27 workspace projects",
...Object.values(bound.vendorBuildCommands).map(s=>"$ "+s),"$ "+bound.sourceTypecheckScript,
("TypeScript directly owned roots: "+bound.expectedDirectTyped+" / "+bound.expectedDirectTyped),("Upstream editor tests without direct typecheck (not certified): "+bound.expectedUpstreamTests),
...bound.supplementalConfigs.map(s=>"TypeScript: "+s),"Scope: 26 of 27 workspace projects",
...Object.values(bound.workspaceTypecheckCommands).map(s=>"$ "+s)];
function run(lines,code=0){input=lines.join("\n")+"\n";return aggregate("synthetic-only",{code,signal:null});}
const good=run(full);assert.equal(good.verified,true);assert.equal(good.format,"anonymous-serial-exact-multisets");
assert.equal(good.anonymousSerial.perOwnerAttribution.startsWith("unobserved"),true);
assert.equal(run(full,1).verified,false);
for(const i of [0,1,2,5,6,7,8,29,full.length-1]){
 const missing=full.filter((_,n)=>n!==i);assert.equal(run(missing).verified,false,"missing "+i);
}
assert.equal(run([...full,"$ tsc --noEmit -p tsconfig.json"]).verified,false);
assert.equal(run(full.map(s=>s==="Scope: 26 of 27 workspace projects"?"Scope: 25 of 27 workspace projects":s)).verified,false);
assert.equal(run(full.map(s=>s===("TypeScript directly owned roots: "+bound.expectedDirectTyped+" / "+bound.expectedDirectTyped)?("TypeScript directly owned roots: "+(bound.expectedDirectTyped-1)+" / "+bound.expectedDirectTyped):s)).verified,false);
const wrong=[...full];wrong[wrong.length-1]="$ tsc --noCheck -p tsconfig.json";assert.equal(run(wrong).verified,false);
const named=[
"$ "+bound.rootTypecheckScript,"Scope: 3 of 27 workspace projects",
...Object.entries(bound.vendorBuildCommands).flatMap(([w,s])=>[w+" build:types$ "+s,w+" build:types: Done"]),
"$ "+bound.sourceTypecheckScript,("TypeScript directly owned roots: "+bound.expectedDirectTyped+" / "+bound.expectedDirectTyped),("Upstream editor tests without direct typecheck (not certified): "+bound.expectedUpstreamTests),
...bound.supplementalConfigs.map(s=>"TypeScript: "+s),"Scope: 26 of 27 workspace projects",
...Object.entries(bound.workspaceTypecheckCommands).flatMap(([w,s])=>[w+" typecheck$ "+s,w+" typecheck: Done"])];
assert.equal(run(named).verified,true);assert.equal(run(named).format,"named");
assert.equal(run(named.filter(l=>l!=="apps/engine typecheck: Done")).verified,false);
// Same owner but wrong command; mere named prefix + Done must not suffice.
assert.equal(run(named.map(l=>l.startsWith("apps/engine typecheck$ ")? "apps/engine typecheck$ tsc --noCheck -p tsconfig.json":l)).verified,false);
// Unknown owner may not add an unbound start/Done pair or fold into anonymous.
const unknown=["plugins/unregistered typecheck$ tsc --noEmit -p tsconfig.json","plugins/unregistered typecheck: Done"];
assert.equal(run([...named,...unknown]).verified,false);
assert.equal(run([...full,...unknown]).verified,false);
// Move the actual legitimate vendor pair across the workspace boundary.
const vendor=Object.keys(bound.vendorBuildCommands)[0],vendorRows=named.filter(l=>l.startsWith(vendor+" build:types"));
const moved=named.filter(l=>!vendorRows.includes(l));moved.push(...vendorRows);
assert.equal(run(moved).verified,false);
// Same known owner's fake Done precedes its actual start.
const fake=named.filter(l=>l!=="apps/engine typecheck: Done");
fake.splice(fake.findIndex(l=>l.startsWith("apps/engine typecheck$ ")),0,"apps/engine typecheck: Done");
assert.equal(run(fake).verified,false);
// Mixed anonymous and named, even with a complete named inventory, is ambiguous.
assert.equal(run([...named,"$ tsc --noEmit -p tsconfig.json"]).verified,false);
assert.equal(run(named.map(l=>l==="apps/engine typecheck: Done"?"apps/engine typecheck: Done unexpectedly":l)).verified,false);
// Additional boundary controls never substitute for real pnpm or tsc.
const partial=new Function("fs","bound","digest","path",body+"\nreturn aggregateBoundary;")(
 {statSync:()=>({size:Buffer.byteLength(input)}),readFileSync:()=>Buffer.from(input)},bound,digest,path);
const root="/owned/product",known=new Set(["plugins/notes/src/example.ts","packages/ui/src/index.ts"]);
const natural={outcome:"child-exit",drained:true};
let boundaryControlCount=0;
function boundary(lines,code=1,sup=natural){
 input=lines.join("\n")+"\n";return partial("synthetic-only",{code,signal:null},sup,root,known);
}
function check(fn){fn();boundaryControlCount++;}
const headers=full.slice(0,8),suppStart=full.findIndex(l=>l.startsWith("TypeScript: ")),wsStart=full.indexOf("Scope: 26 of 27 workspace projects");
const wsPrefix=full.slice(0,wsStart+1);
check(()=>{const x=boundary(full,0);assert.equal(x.supplemental.completed,21);assert.equal(x.workspace.completedAtLeast,26);assert.equal(x.qualification,false);});
check(()=>{const x=boundary(full.slice(0,suppStart+1).concat("plugins/notes/src/example.ts(4,8): error TS2322: fixture"));assert.equal(x.supplemental.started,1);assert.equal(x.supplemental.completed,0);assert.equal(x.diagnostics[0].file,"plugins/notes/src/example.ts");});
check(()=>{const x=boundary(full.slice(0,suppStart+4));assert.equal(x.supplemental.started,4);assert.equal(x.supplemental.completed,3);});
check(()=>{const x=boundary(full.slice(0,suppStart+2).concat(full[suppStart]));assert.equal(x.supplemental.prefixVerified,false);assert.equal(x.supplemental.completed,null);});
check(()=>{const x=boundary(full.filter(l=>l!==("TypeScript directly owned roots: "+bound.expectedDirectTyped+" / "+bound.expectedDirectTyped)));assert.equal(x.supplemental.prefixVerified,false);assert.equal(x.workspace.started,null);});
check(()=>{const x=boundary(full.slice(0,wsStart+3));assert.equal(x.workspace.started,2);assert.equal(x.workspace.completedAtLeast,1);assert.deepEqual(x.workspace.ownedCompleted,[]);});
check(()=>{const x=boundary([...wsPrefix,"$ tsc --noCheck -p tsconfig.json"]);assert.equal(x.workspace.started,null);});
const owner="packages/workbench",cmd=bound.workspaceTypecheckCommands[owner];
const failLines=[...wsPrefix,"$ "+cmd,"../ui/src/index.ts(3,8): error TS2379: synthetic",
 "[ELIFECYCLE] Command failed with exit code 2.","Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL",'× "pnpm recursive run" failed in '+root+"/packages/",
 "│ workbench","[ELIFECYCLE] Command failed with exit code 1."];
check(()=>{const x=boundary(failLines);assert.deepEqual(x.workspaceFailure,{owner,childExit:2});assert.equal(x.diagnostics[0].file,"packages/ui/src/index.ts");assert.equal(x.diagnostics[0].owner,owner);});
check(()=>{const x=boundary(failLines.filter(l=>!l.startsWith('× "pnpm')));assert.equal(x.workspaceFailure,null);assert.equal(x.diagnostics[0].file,null);});
check(()=>{const x=boundary(failLines.map(l=>l==="│ workbench"?"│ unknown":l));assert.equal(x.workspaceFailure,null);});
check(()=>{const x=boundary([...failLines,'× "pnpm recursive run" failed in '+root+"/packages/workbench"]);assert.equal(x.workspaceFailure,null);});
check(()=>{const x=boundary(failLines.map(l=>l.startsWith("../ui/")?"/other/private.ts(3,8): error TS2379: synthetic":l));assert.equal(x.diagnostics[0].file,null);assert.equal(JSON.stringify(x).includes("/other/private.ts"),false);});
const namedWorkspaceStart=named.indexOf("Scope: 26 of 27 workspace projects");
check(()=>{const x=boundary(named.slice(0,namedWorkspaceStart+4));assert.equal(x.workspace.format,"named-serial");assert.equal(x.workspace.started,2);assert.equal(x.workspace.completedAtLeast,1);assert.deepEqual(x.workspace.ownedCompleted,["apps/cli"]);});
check(()=>{const x=boundary(full,124,{outcome:"stop-requested",drained:true});assert.equal(x.workspace.completedAtLeast,25);assert.equal(x.qualification,false);assert.equal(x.actualSupervisorExit.code,124);});
const reporterSource=fs.readFileSync(path.join(S,".github/scripts/workbench-a23-manifest-runtime-report.mjs"),"utf8");
const suiteInventory=verifySuiteInventoryControls(reporterSource,bound.cohorts.filter(c=>!c.selectedTitles));
const providerSelection=verifyProviderSelectionControls(reporterSource,bound.cohorts.filter(c=>c.selectedTitles));
console.log(JSON.stringify({syntheticControlCount:25,actualSourceSHA256:digest(source),note:"pure parser controls only; no source or compiler launched",boundaryControlCount,suiteInventory,providerSelection}));
