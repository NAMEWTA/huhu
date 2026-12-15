const fs = require("node:fs");
const crypto = require("node:crypto");
const path = require("node:path");
const roots = process.argv.slice(2);
if (roots.length !== 4) throw new Error("Pass four plain run directories, ordered A B B A");
const mean = a => a.reduce((x,y)=>x+y,0)/a.length;
const digest = file => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const byId = new Map();
const runs = roots.map(root=>{
  const file = name=>path.join(root,name);
  const {commit,node,platform,mode} = JSON.parse(fs.readFileSync(file("manifest.json"),"utf8"));
  const all = fs.readFileSync(file("samples.ndjson"),"utf8").trim().split(/\r?\n/).map(line=>JSON.parse(line));
  const samples = all.filter(r=>r.id && r.query);
  if(mode !== "plain" || !all.at(-1).completed || samples.length !== 252 || samples.some(r=> !r.verified)) throw new Error("Incomplete "+root);
  const rows = new Map();
  for (const r of samples) {
    const proof = JSON.stringify([r.result,r.reference]);
    if(byId.has(r.id) && byId.get(r.id)!==proof) throw new Error("Mismatch "+r.id);
    byId.set(r.id,proof);
    if(!r.warmup) {
      const id=r.id.replace(/-\d+$/,"");
      if(!rows.has(id)) rows.set(id,[]);
      rows.get(id).push(r.ms);
    }
  }
  if (rows.size!==42 || [...rows.values()].some(a=>a.length!==5)) throw new Error("Sample count "+root);
  return {commit,fixture:[digest(file("corpus.json")),digest(file("scenarios.json")),node,platform].join(" "),rows};
});
if (new Set(runs.map(r=>r.fixture)).size!==1) throw new Error("Different fixtures");
console.log(runs[0].fixture);
console.log(runs.map(r=>r.commit).join(" "));
console.log("Query\tA1 ms\tB1 ms\tB2 ms\tA2 ms\tA/B (means)");
for(const key of runs[0].rows.keys()){
 const numbers = runs.map(r=>mean(r.rows.get(key)));
 const [a,b,c,d]=numbers;
 console.log([key,...numbers.map(n=>n.toFixed(1)),((a+d)/(b+c)).toFixed(2)].join("\t"));
}
