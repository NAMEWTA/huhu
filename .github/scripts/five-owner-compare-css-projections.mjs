import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
const [repoArg, mode, oldArg, newArg, family] = process.argv.slice(2);
assert(repoArg && mode);
const repo = fs.realpathSync.native(repoArg);
const require = createRequire(path.join(repo, "package.json"));
const postcss = require("postcss");
assert.equal(require("postcss/package.json").version, "8.5.32");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const order = ["theme","tokens","base","vendor","components","shell","modules"];
const canonical = (node, keepComments) => {
  if (node.type === "comment") return keepComments ? ["comment",node.text] : undefined;
  if (node.type === "decl") return ["decl",node.prop,node.raws.value?.raw ?? node.value,Boolean(node.important)];
  if (node.type === "rule") return ["rule",node.raws.selector?.raw ?? node.selector,children(node,keepComments)];
  if (node.type === "atrule") {
    assert(node.name !== "import","unresolved import in emitted feature CSS");
    return ["atrule",node.name,node.raws.params?.raw ?? node.params,node.nodes ? children(node,keepComments) : null];
  }
  throw Error("unrecognized CSS AST node " + node.type);
};
const children = (node, keepComments) => {
  const result = [];
  for (const item of node.nodes ?? []) {
    const value = canonical(item,keepComments);
    if (value === undefined) continue;
    // Only directly adjacent, byte-identical declaration triples are redundant.
    // Never elide a fallback value, intervening property or importance change.
    if (!keepComments && value[0] === "decl" && JSON.stringify(result.at(-1)) === JSON.stringify(value)) continue;
    result.push(value);
  }
  return result;
};
function emitted(bytes) {
  const root = postcss.parse(bytes.toString());
  const tokens = [];
  let seenOrder = false;
  const statistics = { repeatedOrder:0, namedLayerBlocks:0, comments:0 };
  const declared = node => node.params.split(",").map(x=>x.trim());
  for (const node of root.nodes) {
    if (node.type === "comment") { statistics.comments++; continue; }
    if (node.type === "atrule" && node.name === "layer" && !node.nodes &&
        JSON.stringify(declared(node)) === JSON.stringify(order)) {
      if (seenOrder) { statistics.repeatedOrder++; continue; }
      seenOrder = true;
      tokens.push(["declared-layer-order",...order]);
      continue;
    }
    // Reopening a named top-level layer is permitted; its complete nested
    // AST and source order remain. Do not flatten supports/media/container
    // or anonymous/nested layers, and do not discard empty layer statements.
    if (node.type === "atrule" && node.name === "layer" && node.nodes &&
        (node.params === "modules" || node.params === "vendor.ok-host")) {
      assert(seenOrder, "feature layers precede their required complete order");
      statistics.namedLayerBlocks++;
      if (!node.nodes.length) tokens.push(["empty-named-layer",node.params]);
      for (const child of children(node,false)) tokens.push(["named-layer",node.params,child]);
      continue;
    }
    tokens.push(canonical(node,false));
  }
  assert(seenOrder,"required declared layer order missing");
  assert(statistics.namedLayerBlocks>0,"feature layer missing");
  return {tokens,statistics};
}
function fileRead(dir, file) {
  assert(/^(projection\.json|sheet-[0-9]+\.css)$/.test(file));
  const p = path.join(dir,file);
  assert.equal(fs.realpathSync.native(p),p);
  assert(fs.lstatSync(p).isFile());
  return fs.readFileSync(p);
}
function projection(parent, hostMode) {
  const dir=path.join(fs.realpathSync.native(parent),hostMode);
  assert.equal(fs.realpathSync.native(dir),dir);
  const raw=fileRead(dir,"projection.json");
  const j=JSON.parse(raw);
  assert.equal(j.family,family);assert.equal(j.outputName,hostMode);
  assert.equal(j.hostCount,hostMode==="dual"?2:1);
  assert.deepEqual(j.hosts.map(x=>x.host).sort(),hostMode==="dual"?["desktop","web"]:["web"]);
  assert.equal(j.mode,"CSS-only actual feature entry + real R23 HTML paths; not full product build/runtime");
  assert.equal(new Set(j.css.map(x=>x.name)).size,j.css.length);
  assert.equal(new Set(j.css.map(x=>x.file)).size,j.css.length);
  const bytes=new Map(j.css.map(row=>{
    assert(/^assets\/[^/\\]+\.css$/.test(row.name));
    const b=fileRead(dir,row.file);assert.equal(b.length,row.raw);assert.equal(sha(b),row.sha256);
    return [row.name,b];
  }));
  assert(bytes.has(j.featureAsset));
  const spec=family==="mail"?["@huhu/plugin-mail/ui"]:["@huhu/plugin-tasks/ui","@huhu/plugin-tasks/ui-dispatch"];
  assert.deepEqual(j.feature.map(x=>x.spec),spec);
  const canonicalCSS=(names)=>names.map(name=>{
    assert(bytes.has(name));return name===j.featureAsset?"feature":sha(bytes.get(name));
  });
  for (const item of j.feature) {
    assert.deepEqual(item.css,[j.featureAsset]);
    assert(item.chunks.includes(item.chunk));
  }
  for(const host of j.hosts){
    assert(!host.startup.css.includes(j.featureAsset)&&!host.linkedCss.includes(j.featureAsset));
    for (const item of j.feature)
      assert(host.dynamic.some(branch=>branch.css.includes(j.featureAsset)&&branch.chunks.includes(item.chunk)));
  }
  const rest=[...bytes].filter(([name])=>name!==j.featureAsset).map(([,b])=>sha(b)).sort();
  const shape=j.hosts.map(h=>({
    host:h.host,startup:canonicalCSS(h.startup.css),linked:canonicalCSS(h.linkedCss),
    startupJs:h.startup.chunks.length,
    dynamic:h.dynamic.map(x=>({css:canonicalCSS(x.css),js:x.chunks.length})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))
  })).sort((a,b)=>a.host.localeCompare(b.host));
  const f=bytes.get(j.featureAsset);
  return {sha256:sha(raw),rest,shape,jsChunkCount:j.jsChunkCount,numCSS:j.css.length,allRaw:j.css.reduce((n,r)=>n+r.raw,0),featureRaw:f.length,featureSha256:sha(f),feature:emitted(f)};
}
if(mode==="controls") {
  const P="@layer theme,tokens,base,vendor,components,shell,modules;";
  const good=P+"@layer modules{.x{display:grid;display:grid;color:var(--ink)}@container mail (width < 700px){@media (hover:hover){.x{padding:0}}}.y{display:none}}";
  const split=P+"@layer modules{.x{display:grid;color:var(--ink)}}"+P+
    "@layer modules{@container mail (width < 700px){@media (hover:hover){.x{padding:0}}}.y{display:none}}";
  const tok = text=>emitted(Buffer.from(text)).tokens;
  assert.deepEqual(tok(good),tok(split));
  const negatives=[
    split.replace("padding:0","padding:1px"),
    split.replace("padding:0","padding:0!important"),
    split.replace("width < 700px","width < 701px"),
    split.replace("@media (hover:hover)", "@supports (display:grid)"),
    split.replace(".x{display:grid;color:var(--ink)}",".x{color:var(--ink);display:grid}"),
    split.replace(".x{display:grid;color:var(--ink)}",".x{display:flex;display:grid;color:var(--ink)}"),
    split.replace("@layer modules{@container","@layer vendor.ok-host{@container"),
    split.replace(".y{display:none}",".y{display:grid}"),
    split.replace("@media (hover:hover){.x{padding:0}}",".x{padding:0}"),
    split.replace("theme,tokens","tokens,theme"),
    split.replace(".y{display:none}",'@import "local.css";.y{display:none}'),
    split.replace(".y{display:none}",".y{display:none}.z{display:none}"),
  ];
  for (const changed of negatives) { assert.notEqual(changed,split);assert.throws(()=>assert.deepEqual(tok(good),tok(changed))); }
  console.log(JSON.stringify({mode:"complete emitted canonical comparator controls",positive:1,negative:negatives.length,postcss:"8.5.32"}));
} else if(mode==="compare") {
  assert(oldArg&&newArg&&(family==="mail"||family==="tasks"));
  const rows=[];
  for(const hostMode of ["standalone","dual"]){
    const a=projection(oldArg,hostMode),b=projection(newArg,hostMode);
    assert.deepEqual(a.rest,b.rest,"unrelated emitted CSS digest multiset differs");
    assert.deepEqual(a.shape,b.shape,"CSS-only host/preload/dynamic graph topology differs");
    assert.equal(a.numCSS,b.numCSS,"CSS asset count differs");
    assert.equal(a.jsChunkCount,b.jsChunkCount,"CSS-only JS graph chunk count differs");
    assert.deepEqual(a.feature.tokens,b.feature.tokens,"ordered nested CSS AST differs");
    const semanticSha256=sha(JSON.stringify(a.feature.tokens));
    rows.push({projection:hostMode,hosts:a.shape.map(h=>h.host),staticAssetCount:a.numCSS,lazyFeatureAssets:1,
      old:{receipt:a.sha256,total:a.allRaw,feature:a.featureRaw,featureSHA256:a.featureSha256,canonicalization:a.feature.statistics},
      new:{receipt:b.sha256,total:b.allRaw,feature:b.featureRaw,featureSHA256:b.featureSha256,canonicalization:b.feature.statistics},
      rawDelta:b.allRaw-a.allRaw,featureRawDelta:b.featureRaw-a.featureRaw,semanticSha256,otherAssetsIdentical:a.rest.length,
      exactCSSAssetBytes:a.featureSha256===b.featureSha256});
  }
  console.log(JSON.stringify({family,scope:"CSS-only projected Vite assets; actual host native/network and complete product builds not run",rows},null,2));
} else throw Error("unknown comparison mode");
