// Only materialize the pinned historical driver into an owned, empty scratch.
// QA supervisor still owns resources, process drain and the one E1 launch.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
const [repoArg,scratchArg]=process.argv.slice(2);assert(repoArg&&scratchArg&&process.argv.length===4);
const repo=fs.realpathSync.native(repoArg),scratch=fs.realpathSync.native(scratchArg);assert.equal(repo,path.resolve(repoArg));assert.equal(scratch,path.resolve(scratchArg));
const root=path.dirname(fileURLToPath(import.meta.url)),m=JSON.parse(fs.readFileSync(path.join(root,"driver-manifest.json"),"utf8"));
const hash=b=>createHash("sha256").update(b).digest("hex");
const git=(...argv)=>execFileSync("git",argv,{cwd:repo,stdio:["ignore","pipe","ignore"],timeout:15000,maxBuffer:1024*1024});
assert.equal(m.parent,"e2b67e11a11b1a745145b4e68b2e136a295342cf");
assert.equal(m.originalSha256,"93faff23396fb96a18694e395970d8f90e463e0634a4a89352ebaf057b46b4d8");
assert.equal(hash(JSON.stringify(m.originalFiles)),m.originalSha256);
assert.equal(hash(JSON.stringify(m.derivedFiles)),m.derivedSha256);
const folder=".agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction/e13-assets-d7";
const items=git("ls-tree",m.parent+":"+folder).toString().trim().split("\n");
assert.deepEqual(items.map(row=>{const x=/^100644 blob [a-f0-9]{40}\t([a-z0-9-]+(?:\.test)?\.mjs)$/.exec(row);assert(x);return x[1];}),Object.keys(m.originalFiles));
const dest=path.join(scratch,"e1-calibrated");assert(!fs.existsSync(dest));fs.mkdirSync(dest,{mode:0o700});assert.equal(fs.realpathSync.native(dest),dest);
const newSources=new Set(m.changedFiles);
for(const [name,expected]of Object.entries(m.derivedFiles)) {
  const original=Object.hasOwn(m.originalFiles,name)?git("show",m.parent+":"+folder+"/"+name):null;
  if(original)assert.equal(hash(original),m.originalFiles[name]);
  const bytes=newSources.has(name)?fs.readFileSync(path.join(root,"driver",name)):original;
  assert(bytes&&hash(bytes)===expected);fs.writeFileSync(path.join(dest,name),bytes,{flag:"wx",mode:0o600});
}
const actual=Object.fromEntries(fs.readdirSync(dest).sort().map(name=>[name,hash(fs.readFileSync(path.join(dest,name)))]));
assert.deepEqual(actual,m.derivedFiles);
const runtimeText=m.runtimeFiles.map(name=>name+"\0"+actual[name]+"\n").join("");
assert.equal(hash(runtimeText),m.derivedRuntimeSha256);
console.log(JSON.stringify({parent:m.parent,derived:m.derivedSha256,runtime:m.derivedRuntimeSha256,sourceFiles:m.changedFiles}));
