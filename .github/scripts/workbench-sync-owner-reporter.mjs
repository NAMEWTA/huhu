// Prospective independent Vitest 3.2.7 end receipt for exact A22 owner cohorts.
import fs from "node:fs";
import path from "node:path";
const scope=JSON.parse(fs.readFileSync(new URL("./workbench-sync-owner-scope.json",import.meta.url),"utf8"));
export default class OwnerReceipt {
  onInit(ctx){if(this.ctx)throw Error("duplicate reporter init");this.ctx=ctx;}
  onFinished(files,errors){
    if(this.finished||!Array.isArray(files)||!Array.isArray(errors))throw Error("invalid onFinished");
    const stage=scope.proposedTests.find(v=>v.stage===process.env.HUHU_SYNC_OWNER_STAGE);
    if(!stage)throw Error("unbound reporter stage");
    const expected=stage.files.map(p=>path.join(process.cwd(),p)).sort();
    const actual=files.map(f=>f.filepath).sort();
    this.finished={fileCount:files.length,filesVerified:JSON.stringify(expected)===JSON.stringify(actual),errors:errors.length};
    this.finish();
  }
  onTestRunEnd(modules,errors,state){
    if(this.ended||!Array.isArray(modules)||!Array.isArray(errors)||!["passed","failed","interrupted"].includes(state))throw Error("invalid onTestRunEnd");
    this.ended={moduleCount:modules.length,errors:errors.length,state};this.finish();
  }
  finish(){
    if(!this.finished||!this.ended)return;
    const e=process.env,stage=e.HUHU_SYNC_OWNER_STAGE;
    const version=JSON.parse(fs.readFileSync("node_modules/vitest/package.json","utf8")).version;
    const errors=this.ctx?.state?.getUnhandledErrors();
    const expected=scope.proposedTests.find(v=>v.stage===stage);
    const dest=e.HUHU_SYNC_OWNER_VITEST_RECEIPT;
    if(version!=="3.2.7"||!expected||!Array.isArray(errors)||
      process.cwd()!==e.HUHU_QA_PRODUCT_DIR||dest!==path.join(e.HUHU_QA_REPORT_DIR,stage+"-vitest-receipt.json")||
      !/^[a-f0-9]{64}$/.test(e.HUHU_SYNC_OWNER_SOURCE_RECEIPT??"")||scope.status!=="BOUND-REVIEWED-PRECONTROLS-REQUIRED")
      throw Error("unverified independent A22 reporter");
    fs.writeFileSync(dest,JSON.stringify({protocol:1,version,stage,source:scope.productSource,overlay:e.HUHU_SYNC_OWNER_SOURCE_RECEIPT,finished:this.finished,ended:this.ended,stateErrors:errors.length})+"\n",{flag:"wx",mode:0o600});
  }
}
