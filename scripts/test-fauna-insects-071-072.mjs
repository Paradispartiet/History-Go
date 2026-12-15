import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import vm from "node:vm";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const json=p=>JSON.parse(read(p));
const ctx={window:{}};
vm.runInNewContext(read("js/ui/nature-fauna-approved.js"),ctx);
const reg=ctx.window.HG_NATURE_FAUNA_APPROVED;
assert.equal(reg.count,82);
const manifest=json("data/natur/fauna/manifest.json");
assert(manifest.files.includes("sommerfugler_oslo.json"));
assert(!manifest.files.includes("insekter_sommerfugler_og_larver.json"),"Legacy batch must not be activated without review");
const legacy=json("data/natur/fauna/insekter_sommerfugler_og_larver.json")[0].items;
assert.equal(legacy.length,27);
assert(legacy.every(x=>x&&typeof x==="object"&&!Array.isArray(x)&&x.id));
const runtimeManifest=json("data/runtime/nature-all.json");
const runtime=runtimeManifest.groups.fauna.flatMap(json);
const flatten=xs=>xs.flatMap(x=>x.kind==="emne_pack"?flatten(x.items):[x]);
const active=flatten(manifest.files.flatMap(p=>json("data/natur/fauna/"+p)));
// The insect contract must tolerate reviewed additions to other fauna groups.
const activeIds=new Set(active.map(x=>x.id));
const runtimeRows=flatten(runtime);
const runtimeIds=new Set(runtimeRows.map(x=>x.id));
assert(activeIds.size>=446,"Original fauna register unexpectedly shrank");
assert.equal(runtimeRows.length,runtimeIds.size,"Duplicate runtime species IDs");
assert.deepEqual([...runtimeIds].sort(),[...activeIds].sort(),"Manifest and runtime species IDs diverged");
const reviewedButterflies=json("data/natur/fauna/sommerfugler-079-082-integration-candidate.json").items;
assert.equal(reviewedButterflies.length,4);
for(const x of reviewedButterflies) assert.deepEqual(active.find(y=>y.id===x.record.id),x.record,"Curated butterfly source must match reviewed candidate");
const reviewedIds=reviewedButterflies.map(x=>x.record.id);
const dag="emne_fauna_sommerfugl_dagpafugloye";
for(const x of legacy.filter(x=>![...reviewedIds,dag,"emne_fauna_sommerfugl_neslesommerfugl","emne_fauna_sommerfugl_sitronsommerfugl","emne_fauna_sommerfugl_admiral","emne_fauna_sommerfugl_tistelsommerfugl","emne_fauna_sommerfugl_aurorasommerfugl","emne_fauna_sommerfugl_stor_kalsommerfugl"].includes(x.id))) assert(!active.some(y=>y.id===x.id),"Unreviewed legacy entry activated: "+x.id);
for(const [slug,id,latin,quiz,sha] of [
 ["neshornbille","emne_fauna_bille_neshornbille","Oryctes nasicornis","quiz_fauna_biller_neshornbille","7a7456ed47b4728010719bdb15280d734268c7bb"],
 ["dagpafugloye",dag,"Aglais io","quiz_fauna_lepidoptera_dagpafugloye","be0290842f164748b7f176e4855141deb180fc8d"]
]) {
 const review=json("data/natur/fauna/illustration-quality-"+slug+"-20261206.json");
 const item=review.items[0],a=active.find(x=>x.id===id);
 assert(a);assert.equal(a.latin,latin);assert.deepEqual(a.quiz_ids,[quiz]);
 assert.deepEqual(a,runtime.find(x=>x.id===id));
 assert.equal(reg.get(id).src,item.src);assert.equal(reg.get(id).gitBlobSha,sha);
 const b=fs.readFileSync(new URL("../"+item.src,import.meta.url));
 assert.equal(b.length,item.sizeBytes);
 assert.equal(crypto.createHash("sha256").update(b).digest("hex"),item.sha256);
 assert.equal(crypto.createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex"),sha);
 assert.equal(b.toString("ascii",12,16),"VP8L");
 const bits=b.readUInt32LE(21);assert.deepEqual([(bits&0x3fff)+1,((bits>>>14)&0x3fff)+1],item.dimensions);
}
assert.equal(reg.get("emne_fauna_bille_neshornbille").exampleLabel,"Hann av neshornbille (Oryctes nasicornis).");
assert.equal(active.find(x=>x.id==="emne_fauna_bille_neshornbille").status.type,"fremmed");
const restored=structuredClone(active.find(x=>x.id===dag));delete restored.source_urls;
assert.deepEqual(restored,legacy.find(x=>x.id===dag),"Original species fields and quiz reference preserved");
assert.equal(reg.get("emne_fauna_jordveps"),null);
assert(read("finn-fauna.html").includes("nature-fauna-approved.js?v=20261207-82"));
console.log("Fauna 71–72: exact originals, preserved source/runtime, sex label and reviewed legacy isolation verified");
