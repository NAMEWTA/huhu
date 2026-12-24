import { isDeepStrictEqual } from 'node:util';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { load, measure, detail, requireThat, hash, cleanup } from './observations.mjs';

const tiers = [0,1,10,50,100];
const size = 10000;
const digest = rows => hash(JSON.stringify(rows));
function compare(rows, expected, allowed) {
  requireThat(Array.isArray(rows) && rows.every(h => allowed.has(h.path)), 'outside-visible-corpus');
  requireThat(rows.every(h => Number.isFinite(h.score)), 'nonfinite-score');
  const same = isDeepStrictEqual(rows,expected);
  const evidence = { hits:rows.length, referenceHits:expected.length, exact:same,
    actualHash:digest(rows), referenceHash:digest(expected) };
  if (!same) {
    // Keep only counters and hashes on mismatch. No document bodies or hidden fields.
    detail('equivalence-failure',{...evidence, firstDifference:rows.findIndex((h,i) => !isDeepStrictEqual(h,expected[i]))});
    requireThat(false,'score-order-or-cutoff');
  }
  return evidence;
}
function pureReference(SearchIndex,docs,queries) {
  const ref = new SearchIndex();
  try {
    for (const d of docs) ref.upsert(d);
    requireThat(ref.size === docs.length,'reference-size');
    return queries.map(({q,limit}) => ref.query(q,{limit}));
  } finally { ref.close(); }
}

// The production query and pure index can regress together. These expectations
// use only the fixed, equally long source records and the known grant boundary.
function canonical(i) {
  const title='doc'+String(i).padStart(5,'0');
  const marker='benchfixture'+String(i).padStart(8,'0');
  const end=tiers.find(rate=>i<rate*100);
  return {path:'Scoped/g'+end+'/'+title+'.md',title,marker,body:'common project 知识库 '+marker+'\n'};
}
function sentinel(docs,item) {
  const {kind,q,limit}=item;
  const matches=kind==='miss'?[]:kind==='rare'||kind==='boundary'||kind==='prefix'?
    docs.filter(d=>d.marker.startsWith(q)):docs;
  const idf=Math.max(1e-6,Math.log((docs.length-matches.length+.5)/(matches.length+.5)));
  return matches.slice(0,limit).map(({path,title})=>({path,title,kind:'note',archive:false,
    ...(kind==='multi'?{}:{score:idf})}));
}
function checkSentinel(data,truth) {
  requireThat(isDeepStrictEqual(Object.keys(data).sort(),['hits','indexing']) &&
    data.indexing===false && data.hits?.length===truth.length,'search-projection-or-count');
  // The mixed-language tokenizer can contribute several IDFs. Anchor its
  // nonempty top five to old02, independently of the target's tokenizer.
  if (truth.length && !Object.hasOwn(truth[0],'score'))
    requireThat(digest(data.hits)==='dbd56ceab7ec8cc51c302965f63c764edd5cc38c61d4d2657d70cb88aaaaf4d3','multi-golden-drift');
  for(const [i,{score,...rest}] of data.hits.entries()) {
    const {score:expected,...wanted}=truth[i];
    requireThat(isDeepStrictEqual(rest,wanted) && Number.isFinite(score) && score>0 &&
      (expected===undefined || Math.abs(score-expected)<=1e-12),'independent-score-rank-or-fields');
  }
  return {sentinelHash:digest(truth),sentinelCount:truth.length};
}
export function checkMembership(guard,docs,expected) {
  const actual=docs.filter(d=>guard.allowPath(d.path)).map(d=>d.path);
  requireThat(isDeepStrictEqual(actual,expected.map(d=>d.path)),'incorrect-scope-members');
  return {visible:actual.length,excluded:docs.length-actual.length,memberHash:digest(actual)};
}

// Preserve the 500-record logical window and verify every physical write.
// A10 changes immediate 500-row compaction to an append window of 625 rows;
// both product revisions use the identical logical audit and privacy checks.
export function auditWindow(audit,file,seeds) {
  const window=500, batched=625;
  const disk=()=>{
    const text=readFileSync(file,'utf8');
    requireThat(text.endsWith('\n'),'audit-incomplete-line');
    const lines=text.slice(0,-1).split('\n');
    requireThat(lines.length<=batched && lines.every(Boolean),'audit-physical-count-or-line');
    return {text, rows:lines.map(line=>JSON.parse(line))};
  };
  const serialize=rows=>rows.map(row=>JSON.stringify(row)+'\n').join('');
  let previousDisk=disk(), previous=previousDisk.rows, calls=0, limit, compactions=0;
  requireThat(isDeepStrictEqual(previous,seeds) && isDeepStrictEqual(audit.list(),previous),'audit-seeds');
  return (code,caller='cli',capability='vault.search')=>{
    const rows=audit.list(), persisted=disk(), last=rows.at(-1);
    const first=Math.max(0,seeds.length+(++calls)-window);
    const sameLogical=isDeepStrictEqual(rows,persisted.rows.slice(-window));
    const advances=isDeepStrictEqual(rows.slice(0,-1),previous.slice(-(window-1)));
    const retainedSeeds=first<=seeds.length &&
      isDeepStrictEqual(rows.slice(0,seeds.length-first),seeds.slice(first));
    // These synthetic Dispatcher calls emit only ordinary metadata, not MCP
    // operation details, user inputs, request bodies, results or credentials.
    const validLast=last && isDeepStrictEqual(Object.keys(last).sort(),['at','capability','code','entry','ms']) &&
      last.entry===caller && last.capability===capability && last.code===code &&
      Number.isFinite(last.ms) && last.ms>=0 && typeof last.at==='string' && Number.isFinite(Date.parse(last.at));
    if (!(rows.length===Math.min(window,seeds.length+calls) && sameLogical && advances && retainedSeeds && validLast)) {
      detail('audit-window-mismatch',{auditCall:calls,logicalCount:rows.length,physicalCount:persisted.rows.length,
        previousPhysicalCount:previousDisk.rows.length,sameLogical,advances,retainedSeeds,validLast:!!validLast});
      requireThat(false,'audit-did-not-advance');
    }
    // Freeze the actual retention policy at its first overflow; do not accept
    // arbitrary shrinkage, alternate policies, or extra/missing appended rows.
    // A10 acceptance additionally requires the batched policy on its candidate.
    const firstOverflow=limit===undefined && previousDisk.rows.length===window;
    if (firstOverflow) {
      requireThat(persisted.rows.length===window || persisted.rows.length===window+1,'audit-first-overflow');
      limit=persisted.rows.length===window?window:batched;
    }
    const compact=previousDisk.rows.length>=(limit??window);
    const physicalExpected=compact?rows:[...previousDisk.rows,last];
    const expectedText=compact?serialize(rows):previousDisk.text+JSON.stringify(last)+'\n';
    const exactPhysical=isDeepStrictEqual(persisted.rows,physicalExpected) && persisted.text===expectedText;
    if (!exactPhysical || persisted.rows.length>(limit??window)) {
      detail('audit-physical-mismatch',{auditCall:calls,logicalCount:rows.length,physicalCount:persisted.rows.length,
        previousPhysicalCount:previousDisk.rows.length,expectedCount:physicalExpected.length,
        physicalLimit:limit??window,compact,exactPhysical});
      requireThat(false,'audit-physical-did-not-advance');
    }
    if (compact) compactions++;
    const beforePhysicalSha256=hash(previousDisk.text), beforeWindowHash=digest(previous);
    previousDisk=persisted;
    previous=persisted.rows.slice(-window);
    return {auditCount:rows.length,code,auditCall:calls,evictedSeeds:first,remainingSeeds:seeds.length-first,
      windowHash:digest(previous),advanced:true,beforeWindowHash,beforePhysicalSha256,
      physicalCount:persisted.rows.length,physicalSha256:hash(persisted.text),
      physicalPolicy:limit===undefined?'before-first-overflow':limit===window?'compact-500':'compact-625',
      physicalWrite:compact?'compact':'append',compactions};
  };
}

export async function dispatcher(scratch) {
  const { SearchIndex } = await load('packages/vault/src/index.ts');
  const api = await load('packages/kernel/test/search-restricted-fixture.ts');
  const dir = path.join(scratch,'scope');
  mkdirSync(dir);
  let f;
  try {
    await measure('dispatcher.fixture',{size,seedRecords:498},async()=>f=await api.fixture(dir,size,498), value => {
      requireThat(value.docs.length === size && value.index.counts().notes === size && !value.index.indexing &&
        api.rare==='benchfixture00000000' && api.wide==='common','restricted-ingest');
      const files=value.docs.map((d,i)=>{
        requireThat(isDeepStrictEqual(d,canonical(i)),'search-corpus-drift');
        const bytes=readFileSync(path.join(dir,d.path));
        requireThat(bytes.equals(Buffer.from(d.body)),'search-seed-bytes');
        return [d.path,bytes.length,hash(bytes)];
      }).sort(([a],[b])=>a<b?-1:a>b?1:0);
      return {corpus:digest(value.docs),diskSha256:digest(files),diskFiles:files.length,
        diskBytes:files.reduce((sum,row)=>sum+row[1],0),ingestMs:value.ingestMs,docs:value.docs.length};
    });
    const entry = 'cli';
    const actor = f.actor(entry);
    requireThat(actor.caller === entry && actor.subject === api.cli.subject,'wrong-principal');
    const queries = [
      {kind:'rare',q:api.rare,limit:5}, {kind:'wide',q:api.wide,limit:5},
      {kind:'miss',q:'absent',limit:5}, {kind:'prefix',q:'benchfixture0000',limit:5},
      {kind:'multi',q:'知识库 project',limit:5}, {kind:'boundary',q:f.docs[9999].marker,limit:5},
      {kind:'wide1',q:api.wide,limit:1}, {kind:'wide200',q:api.wide,limit:200}
    ];
    let revision = 1, calls = 0;
    function configure(pct,exposed) {
      f.config.state = {...api.policy(pct), revision:++revision};
      f.config.exposed = exposed;
      const found = f.guarded.discover(entry).some(d => d.name === 'vault.search');
      const g = f.gate.guard(actor);
      requireThat(found === exposed && g.active && g.deniesBulk,'authority-or-discovery');
    }
    requireThat(f.seeds.length===498 && f.seeds.every((r,i)=>r.capability==='seed.'+i),'nonunique-audit-seeds');
    const checkAudit=auditWindow(f.audit,f.file,f.seeds);
    detail('fixedQueries',{queryHash:digest(queries),count:queries.length});
    const dispatch = ({q,limit}) => f.guarded.call(entry,{
      capability:'vault.search',input:{query:q,limit},requestId:'e2-dispatch-'+(++calls)
    },undefined,actor.subject);
    for (const pct of tiers) {
      configure(pct,true);
      const docs = f.docs.slice(0,pct*100);
      const allowed = new Set(docs.map(d => d.path));
      const ref = pureReference(SearchIndex,docs.map(d => ({path:d.path,title:d.title,body:d.body,kind:'note',tags:''})),queries)
        .map(hits => hits.map(h => ({...h,archive:false})));
      requireThat(ref[1].length === Math.min(5,docs.length) && ref[2].length === 0 &&
        ref[0].length === Number(pct>0) && ref[5].length === Number(pct===100) &&
        ref[7].length === Math.min(200,docs.length),'empty-or-invalid-oracle');
      const truths=queries.map(q=>sentinel(docs,q));
      detail('dispatch.reference',{pct,revision,policyHash:digest(f.config.state),
        references:queries.map((item,j)=>({kind:item.kind,truth:digest(truths[j]),pure:digest(ref[j])}))});
      const run = async (j,mode,n) => {
        const item = queries[j];
        await measure('dispatch.'+pct+'.'+mode+'.'+item.kind, {pct,visible:docs.length,entry,revision,n,kind:item.kind,queryHash:digest(item.q),limit:item.limit},
          () => dispatch(item), reply => {
            const audit = checkAudit(reply.ok ? 'OK' : reply.error.code);
            requireThat(reply.ok && reply.data.indexing === false,'search-rejected-or-indexing');
            const exact = compare(reply.data.hits,ref[j],allowed);
            return {...exact,...audit,...checkSentinel(reply.data,truths[j])};
          });
      };
      // First authorized query after replacing the policy. Do not pre-query this partition.
      await run(0,'firstAfterPolicy',0);
      for (let j=0;j<queries.length;j++) {
        await run(j,'warmup',0);
        for (let n=1;n<=5;n++) await run(j,'hot',n);
      }
      // Outside timing, after first and warm calls. Never use this check to generate the oracle.
      await measure('control.members.'+pct,{pct},()=>checkMembership(f.gate.guard(actor),f.docs,docs),x=>x);
    }
    configure(0,true);
    await measure('control.revoked',{from:100,to:0},()=>dispatch(queries[1]),reply=>{
      requireThat(reply.ok && reply.data.indexing === false && reply.data.hits.length === 0,'revoke-leak');
      return {...checkAudit('OK'),...checkSentinel(reply.data,[])};
    });
    configure(50,true);
    const complement=f.docs.slice(5000);
    const otherAllowed=new Set(complement.map(d=>d.path));
    const otherExpected=pureReference(SearchIndex,complement.map(d=>({...d,kind:'note',tags:''})),[queries[1],queries[0]]);
    for (const [j,item] of [queries[1],queries[0]].entries()) {
      await measure('control.http.'+item.kind,{entry:'http',visible:5000},()=>f.call('http',item.q,true,'e2-http-'+(++calls)),reply=>{
        requireThat(reply.ok && reply.data.indexing===false,'second-principal-rejected');
        const exact=compare(reply.data.hits,otherExpected[j].map(h=>({...h,archive:false})),otherAllowed);
        return {...exact,...checkAudit('OK','http'),...checkSentinel(reply.data,sentinel(complement,item))};
      });
    }
    detail('httpMembers',checkMembership(f.gate.guard(f.actor('http')),f.docs,complement));
    configure(50,false);
    await measure('control.notExposed',{pct:50},()=>dispatch(queries[1]),reply=>{
      requireThat(!reply.ok && reply.error.code === 'CAPABILITY_NOT_EXPOSED' && !('data' in reply),'access-not-denied');
      return checkAudit(reply.error.code);
    });
  } finally {
    if (f) {
      try {
        if (typeof f.index.close==='function') await cleanup('fixture.index',()=>f.index.close());
        else detail('indexLifetime',{explicitClose:false,owner:'worker'});
      } finally { await cleanup('fixture.vault',()=>f[Symbol.asyncDispose]()); }
    }
  }
}

export async function index() {
  const { SearchIndex } = await load('packages/vault/src/index.ts');
  const docs = Array.from({length:size},(_,i)=>({
    path:'notes/folder-'+String(Math.floor(i/200)).padStart(2,'0')+'/doc-'+String(i).padStart(5,'0')+'.md',
    kind:i%5===0 ? 'task':'note', ...(i%5===0 ? {id:'task-'+i}:{}),
    title:'标题'+i+' 性能评估主题'+(i%100),
    body:'common project 知识库 架构性能 检索样本 topic'+(i%50)+' marker'+String(i).padStart(5,'0'),
    tags:'tag-'+(i%20)+' sample'
  }));
  const sequence = ['知识库 topic0','common project','架构性能','marker00000','标题10','知识库 topic0','common','检索样本','topic1','知识库']
    .map(q => ({q,limit:20}));
  const idx = new SearchIndex();
  try {
    await measure('index.build',{size,corpus:digest(docs)},()=>{
      for (const d of docs) idx.upsert(d);
    },()=>{
      requireThat(idx.size === size,'micro-count');
      return {storageBytes:idx.storageBytes};
    });
    for (const pct of tiers) {
      const visible = docs.slice(0,pct*100);
      const allowed = new Set(visible.map(d => d.path));
      const allow = p => allowed.has(p);
      const refs = pureReference(SearchIndex,visible,sequence);
      requireThat(refs[6].length === Math.min(20,visible.length),'micro-oracle');
      for (const [i,{q,limit}] of sequence.entries()) {
        await measure('index.original10.'+pct,{pct,visible:visible.length,i,queryHash:digest(q),limit},
          () => idx.query(q,{allow,limit}), result => compare(result,refs[i],allowed), {fatal:false});
      }
    }
  } finally { await cleanup('micro.index',()=>idx.close()); }
}
