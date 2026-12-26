import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { hash } from "./common.mjs";
import { rendererBuild } from "./renderer-build.mjs";

function fixture(fn) {
  const root = mkdtempSync(path.join(import.meta.dirname,"fixture-"));
  try {
    mkdirSync(path.join(root,"assets"));
    const js=Buffer.from("export const fixture=1;");
    writeFileSync(path.join(root,"assets/a.js"),js);
    fn(root,js);
  } finally { rmSync(root,{recursive:true}); }
}

test("legacy Vite index and physical bytes have no projection ownership",()=>fixture((root,js)=>{
  const html=Buffer.from('<script type="module" src="/assets/a.js"></script>');
  writeFileSync(path.join(root,"index.html"),html);
  const build=rendererBuild(root,"web");
  assert.equal(build.layout,"legacy-vite-index");
  assert.equal(build.entry,"index.html");
  assert.deepEqual(build.asset(build.entry)?.bytes,html);
  assert.deepEqual(build.asset("assets/a.js"),{bytes:js,projection:null});
  assert.throws(()=>rendererBuild(root,"web",true),/renderer-projection-missing/);
}));

test("Web projection reads real web.html, validates SHA and does not infer plugin ownership from host sharing",()=>fixture((root,js)=>{
  const html=Buffer.from('<script src="/appearance-init.js"></script><script type="module" src="/assets/a.js"></script>');
  const paint=Buffer.from("void 0;");
  writeFileSync(path.join(root,"index.html"),"stale legacy entry");
  writeFileSync(path.join(root,"web.html"),html);
  writeFileSync(path.join(root,"appearance-init.js"),paint);
  const file=(bytes,shared)=>({size:bytes.length,sha256:hash(bytes),shared,required:true});
  const manifest={format:1,host:"web",entry:"web.html",files:{
    "web.html":file(html,false),"appearance-init.js":file(paint,true),"assets/a.js":file(js,true),
  }};
  writeFileSync(path.join(root,"renderer-assets.json"),JSON.stringify(manifest));
  const build=rendererBuild(root,"web",true);
  assert.equal(build.layout,"renderer-projection-v1");
  assert.equal(build.entry,"web.html");
  assert.deepEqual(build.asset(build.entry)?.bytes,html);
  assert.equal(build.asset("index.html"),null);
  assert.deepEqual(build.asset("assets/a.js"),{bytes:js,projection:{required:true,sharedAcrossHosts:true}});
  assert.throws(()=>rendererBuild(root,"desktop",true),/renderer-projection-schema/);
  // Exact equal-size replacement must not be accepted.
  writeFileSync(path.join(root,"assets/a.js"),Buffer.alloc(js.length,0x20));
  assert.throws(()=>build.asset("assets/a.js"),/renderer-projection-byte-mismatch/);
}));
