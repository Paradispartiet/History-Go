#!/usr/bin/env node
// Read-only canonical/runtime audit. No generation, publication or source mutation.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const read = p => JSON.parse(fs.readFileSync(p, "utf8"));
const canonicalRoot = "data/natur/fauna";
const manifest = read(path.join(canonicalRoot, "manifest.json"));
const runtimeManifest = read("data/runtime/nature-all.json");
const stable = v => Array.isArray(v) ? v.map(stable) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map(k => [k, stable(v[k])])) : v;
const same = (a,b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));
const isPack = x => x?.kind === "emne_pack" && Array.isArray(x.items);
const rows = (value) => Array.isArray(value) ? value : Array.isArray(value?.fauna) ? value.fauna : value?.id ? [value] : [];
const expand = values => values.flatMap(x => isPack(x) ? expand(x.items) : [x]);
assert.deepEqual(expand([{id:"a"},{kind:"emne_pack",id:"p",items:[{id:"b"},{kind:"emne_pack",id:"q",items:[{id:"c"}]}]}]).map(x=>x.id),["a","b","c"]);
const source = manifest.files.flatMap(file => expand(rows(read(path.join(canonicalRoot,file)))).map(row=>({file,row})));
const canonical = new Map(), duplicates = [];
for(const {file,row} of source){
  assert.ok(typeof row.id==="string" && row.id.trim(), "missing canonical ID: "+file);
  if(canonical.has(row.id)){const prev=canonical.get(row.id);duplicates.push({id:row.id,first:prev.file,next:file,identical:same(prev.row,row)});}
  else canonical.set(row.id,{file,row});
}
const runtime = runtimeManifest.groups.fauna.flatMap(read);
const rt = new Map();
for(const row of runtime){assert.ok(row.id,"missing runtime ID");assert.ok(!rt.has(row.id),"duplicate runtime ID "+row.id);rt.set(row.id,row);}
const missing = [...canonical.keys()].filter(id=>!rt.has(id));
const extra = [...rt.keys()].filter(id=>!canonical.has(id));
const changed = [...canonical.keys()].filter(id=>rt.has(id)&&!same(canonical.get(id).row,rt.get(id)));
const packs = runtime.filter(isPack);
const expandedRuntime = expand(runtime);
const candidate = new Map(expandedRuntime.map(row=>[row.id,row]));
assert.equal(candidate.size,expandedRuntime.length,"expanded runtime contains duplicate IDs");
const retained = runtime.filter(row=>!isPack(row));
const report = {sourceFiles:manifest.files.length,rawSourceItems:source.length,canonicalUnique:canonical.size,runtimeUnique:rt.size,duplicates,missing,extra,changed,packs:packs.map(p=>({id:p.id,children:p.items.length})),simulatedExpansion:{rows:expandedRuntime.length,unique:candidate.size,missing:[...canonical.keys()].filter(id=>!candidate.has(id)),extra:[...candidate.keys()].filter(id=>!canonical.has(id)),changed:[...canonical.keys()].filter(id=>candidate.has(id)&&!same(canonical.get(id).row,candidate.get(id))),retainedExact:retained.filter(row=>same(row,candidate.get(row.id))).length,retainedCount:retained.length}};
console.log(JSON.stringify(report,null,2));
if(process.argv.includes("--check")&&(missing.length||extra.length||changed.length)) process.exitCode=1;
