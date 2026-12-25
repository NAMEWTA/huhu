import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
const [repoArg, originalArg, overlayArg] = process.argv.slice(2);
assert(repoArg&&originalArg&&overlayArg);
const repo=fs.realpathSync.native(repoArg), dir=fs.realpathSync.native(overlayArg);
const require=createRequire(path.join(repo,"package.json"));
const postcss=require("postcss");
assert.equal(require("postcss/package.json").version,"8.5.32");
const sha=x=>createHash("sha256").update(x).digest("hex");
const order="theme, tokens, base, vendor, components, shell, modules";
const names=["workspace","conversations","settings-compose","reader"].map(n=>"mail-"+n+".css");
const files=["mail.css",...names];
const disk=(f)=>{
  assert(files.includes(f));
  const p=path.join(dir,f);assert.equal(fs.realpathSync.native(p),p);assert(fs.lstatSync(p).isFile());
  return fs.readFileSync(p,"utf8");
};
const canonical=node=>{
  if(node.type==="comment")return ["comment",node.text];
  if(node.type==="decl")return ["decl",node.prop,node.raws.value?.raw??node.value,Boolean(node.important)];
  if(node.type==="rule")return ["rule",node.raws.selector?.raw??node.selector,node.nodes.map(canonical)];
  if(node.type==="atrule"){assert(node.name!=="import","nested CSS import");return ["atrule",node.name,node.raws.params?.raw??node.params,node.nodes?.map(canonical)??null];}
  throw Error("unknown AST node "+node.type);
};
function flatten(load,baseline=false){
  const reached=[], body=[], roots=[];
  function visit(f){
    assert(!reached.includes(f),"duplicate/cycle");reached.push(f);
    const ast=postcss.parse(load(f),{from:f});
    let seen=false,block=0;
    for(const n of ast.nodes){
      if(n.type==="comment"){
        assert(!baseline&&f==="mail.css"&&n.text==="同层内保持原级联顺序；断点覆盖最后加载。所有分片属于同一邮件入口。","unknown top-level comment");
        continue;
      }
      assert(n.type==="atrule");
      if(n.name==="layer"&&!n.nodes){assert(!seen&&!block&&n.params===order);seen=true;roots.push(f);continue;}
      assert(seen,"missing complete order");
      if(n.name==="import"){
        assert(!baseline&&f==="mail.css"&&block===0);
        const child=/^"\.\/(mail-[a-z-]+\.css)"$/.exec(n.params)?.[1];
        assert(names.includes(child),"invalid import target or qualifier");
        visit(child);continue;
      }
      assert(n.name==="layer"&&n.params==="modules"&&n.nodes);
      assert(baseline||f!=="mail.css","unexpected direct rules in new entry");block++;
      body.push(...n.nodes.map(canonical));
    }
    assert(seen);
    assert.equal(block,!baseline&&f==="mail.css"?0:1);
  }
  visit("mail.css");assert.deepEqual(reached,baseline?["mail.css"]:files);
  return {body,reached,roots};
}
const original=fs.readFileSync(originalArg,"utf8");
assert.equal(sha(original),"bbeaea7b7ec1eac2eb4333747b45f099b95b243952932d6aa4c7a42a790bc5c1");
const old=flatten(()=>original,true),result=flatten(disk);
assert.deepEqual(old.body,result.body);
const prefix="@layer "+order+";\n\n@layer modules {\n",suffix="}\n";
const parts=names.map(f=>{const s=disk(f);assert(s.startsWith(prefix)&&s.endsWith(suffix));return s.slice(prefix.length,-suffix.length);});
assert.equal(prefix+parts.join("\n")+suffix,original, "actual original raw body differs");
const mutate=(file,fn)=>{const root=postcss.parse(disk(file),{from:file});fn(root);return name=>name===file?root.toString():disk(name);};
const reject=load=>assert.throws(()=>assert.deepEqual(flatten(load).body,old.body));
reject(mutate("mail.css",r=>r.walkAtRules("import",x=>{if(x.params.includes("mail-reader"))x.remove()})));
reject(mutate("mail.css",r=>{const a=r.nodes.filter(n=>n.type==="atrule"&&n.name==="import");[a[0].params,a[1].params]=[a[1].params,a[0].params]}));
reject(mutate("mail.css",r=>r.walkAtRules("import",x=>{if(x.params.includes("mail-reader"))x.params='"./mail-settings-compose.css"'})));
reject(mutate("mail.css",r=>r.walkAtRules("import",x=>{if(x.params.includes("mail-reader"))x.params+=" layer(modules)"})));
reject(mutate("mail-conversations.css",r=>{let n=0;r.walkAtRules("container",x=>{if(n++===0)x.params+=" and (min-width:1px)"});assert(n>0)}));
reject(mutate("mail-settings-compose.css",r=>{let n=0;r.walkAtRules("media",x=>{if(n++===0)x.params+=" and (min-width:1px)"});assert(n>0)}));
reject(mutate("mail-workspace.css",r=>{let n=0;r.walkDecls(x=>{if(n++===0)x.value="initial"});assert(n>0)}));
reject(mutate("mail-reader.css",r=>{let n=0;r.walkRules(x=>{if(n++===0)x.selector+=" .fixture-mutation"});assert(n>0)}));
console.log(JSON.stringify({astEqual:true,rawOriginalReconstructed:true,sourceSha256:sha(original),canonicalSha256:sha(JSON.stringify(result.body)),members:result.reached,declaredLayerOrders:result.roots,negativeControls:8,postcss:"8.5.32"},null,2));
