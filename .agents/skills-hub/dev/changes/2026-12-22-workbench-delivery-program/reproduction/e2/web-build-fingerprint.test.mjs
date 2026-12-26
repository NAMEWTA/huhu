import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync,mkdtempSync,rmSync,writeFileSync } from "node:fs";
import path from "node:path";
import { hash } from "./observations.mjs";
import { webFingerprint } from "./web-build-fingerprint.mjs";

function fixture(fn) {
  const root=mkdtempSync(path.join(import.meta.dirname,"fixture-"));
  try {
    mkdirSync(path.join(root,"assets"));
    const common={"assets/a.js":Buffer.from("export const a=1;"),"assets/b.css":Buffer.from("body{color:blue}"),
      "assets/f.woff2":Buffer.from("synthetic font identity only")};
    for (const [file,bytes] of Object.entries(common)) writeFileSync(path.join(root,file),bytes);
    fn(root,common);
  } finally {rmSync(root,{recursive:true});}
}
test("legacy HTML/JS/CSS fingerprint unchanged and font identity supplemental",()=>fixture((root,common)=>{
  const html=Buffer.from('<script type="module" src="/assets/a.js"></script>');
  writeFileSync(path.join(root,"index.html"),html);
  const fingerprint=webFingerprint(root);
  const source=Object.entries({...common,"index.html":html}).filter(([name])=>/\.(?:html|js|css)$/.test(name))
    .sort(([a],[b])=>a<b?-1:a>b?1:0).map(([name,bytes])=>[name,hash(bytes)]);
  assert.equal(fingerprint.entry,hash(html));
  assert.equal(fingerprint.layout,"legacy-vite-index");
  assert.equal(fingerprint.sourceAssetHash,hash(JSON.stringify(source)));
  assert.equal(fingerprint.fontAssetCount,1);
  assert.equal(fingerprint.fontBytes,common["assets/f.woff2"].length);
  assert.equal(fingerprint.ownership,null);
  assert.throws(()=>webFingerprint(root,true),/renderer-projection-missing/);
}));
test("new host-specific projection fingerprint rejects stale entry and equal-sized changed font",()=>fixture((root,common)=>{
  const html=Buffer.from('<script src="/appearance-init.js"></script><script type="module" src="/assets/a.js"></script>');
  const paint=Buffer.from("void 0;");
  const files={...common,"web.html":html,"appearance-init.js":paint};
  writeFileSync(path.join(root,"web.html"),html);
  writeFileSync(path.join(root,"appearance-init.js"),paint);
  const manifest={format:1,host:"web",entry:"web.html",files:Object.fromEntries(Object.entries(files).map(([file,bytes])=>
    [file,{size:bytes.length,sha256:hash(bytes),shared:file!=="web.html",required:true}]))};
  writeFileSync(path.join(root,"renderer-assets.json"),JSON.stringify(manifest));
  const fingerprint=webFingerprint(root,true);
  assert.equal(fingerprint.entryName,"web.html");
  assert.equal(fingerprint.entry,hash(html));
  assert.equal(fingerprint.ownership.pluginOwnership,null);
  assert.equal(fingerprint.ownership.sharedAcrossHosts,4);
  writeFileSync(path.join(root,"index.html"),"stale old entry");
  assert.throws(()=>webFingerprint(root,true),/renderer-projection-inventory/);
  rmSync(path.join(root,"index.html"));
  writeFileSync(path.join(root,"assets/f.woff2"),Buffer.alloc(common["assets/f.woff2"].length,0x20));
  assert.throws(()=>webFingerprint(root,true),/renderer-projection-byte-mismatch/);
}));
