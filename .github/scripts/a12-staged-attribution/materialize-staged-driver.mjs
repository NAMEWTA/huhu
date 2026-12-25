// Derive the independent default-only observer from the exact immutable E2 source.
// Invoke only inside the outer owned hosted CI controller, before its guarded stage.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const [repoArg,scratchArg]=process.argv.slice(2);
assert(repoArg&&scratchArg&&process.argv.length===4);
const repo=fs.realpathSync.native(repoArg),scratch=fs.realpathSync.native(scratchArg);
assert.equal(repo,path.resolve(repoArg));assert.equal(scratch,path.resolve(scratchArg));
assert(fs.lstatSync(scratch).isDirectory());
const base=path.dirname(fileURLToPath(import.meta.url));
const manifest=JSON.parse(fs.readFileSync(path.join(base,"driver-manifest.json"),"utf8"));
const patches=JSON.parse(fs.readFileSync(path.join(base,"driver-patches.json"),"utf8"));
const digest=b=>createHash("sha256").update(b).digest("hex");
const git=(...argv)=>execFileSync("git",argv,{cwd:repo,stdio:["ignore","pipe","ignore"],timeout:15000,maxBuffer:1024*1024});
assert.equal(manifest.handoff,"cfc7c7ba3ddb0343b71a38b2c654ff1874086507");
assert.equal(manifest.originalSha256,"ba5c052f88a3b5b6ef2eae9caa99ebb6dd24a6f8b360117506bc56d0df22f2ac");
assert.equal(digest(JSON.stringify(manifest.originalFiles)),manifest.originalSha256);
assert.equal(digest(JSON.stringify(manifest.derivedFiles)),manifest.derivedSha256);
assert.equal(git("cat-file","-t",manifest.handoff).toString().trim(),"commit");
const tracked=".agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction/e2";
const rows=git("ls-tree",manifest.handoff+":"+tracked).toString().trim().split("\n");
assert.deepEqual(rows.map(row=>{const m=/^100644 blob [a-f0-9]{40}\t([a-z0-9-]+\.mjs)$/.exec(row);assert(m);return m[1];}),Object.keys(manifest.originalFiles));
const dest=path.join(scratch,"e2staged");assert(!fs.existsSync(dest));fs.mkdirSync(dest,{mode:0o700});
assert.equal(fs.realpathSync.native(dest),dest);
for(const [name,hash]of Object.entries(manifest.originalFiles)){
  let bytes=git("show",manifest.handoff+":"+tracked+"/"+name);assert.equal(digest(bytes),hash);
  if(name==="engine.mjs"){
    let code=bytes.toString("utf8");
    for(const [left,right]of patches){assert.equal(code.split(left).length,2);code=code.replace(left,()=>right);}
    bytes=Buffer.from(code);
  }
  assert.equal(digest(bytes),manifest.derivedFiles[name]);fs.writeFileSync(path.join(dest,name),bytes,{flag:"wx",mode:0o600});
}
for(const name of ["native-receipt-probe.mjs","staged-index-probe.mjs"]){const probe=fs.readFileSync(path.join(base,name));
  assert.equal(digest(probe),manifest.derivedFiles[name]);fs.writeFileSync(path.join(dest,name),probe,{flag:"wx",mode:0o600});}
const actual=Object.fromEntries(fs.readdirSync(dest).sort().map(n=>[n,digest(fs.readFileSync(path.join(dest,n)))]));
assert.deepEqual(actual,manifest.derivedFiles);assert.equal(digest(JSON.stringify(actual)),manifest.derivedSha256);
console.log(JSON.stringify({source:manifest.handoff,original:manifest.originalSha256,derived:manifest.derivedSha256,derivedFiles:["engine.mjs","native-receipt-probe.mjs","staged-index-probe.mjs"]}));
