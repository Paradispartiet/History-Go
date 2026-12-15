import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import vm from "node:vm";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const json=p=>JSON.parse(read(p));
const ctx={window:{}};vm.runInNewContext(read("js/ui/nature-fauna-approved.js"),ctx);
const reg=ctx.window.HG_NATURE_FAUNA_APPROVED;assert.equal(reg.count,82);
const source=json("data/natur/fauna/sommerfugler_oslo.json");assert.equal(source.length,11);
const runtime=json("data/runtime/nature-all.json").groups.fauna.flatMap(json);
const flat=xs=>xs.flatMap(x=>x.kind==="emne_pack"?flat(x.items):[x]);
const runtimeRows=flat(runtime);
const manifestRows=flat(json("data/natur/fauna/manifest.json").files.flatMap(p=>json("data/natur/fauna/"+p)));
const runtimeIds=new Set(runtimeRows.map(x=>x.id));
const canonicalIds=new Set(manifestRows.map(x=>x.id));
assert.ok(canonicalIds.size>=446,"Original fauna coverage must be preserved");
assert.equal(runtimeRows.length,runtimeIds.size,"Duplicate runtime species");
assert.deepEqual([...runtimeIds].sort(),[...canonicalIds].sort(),"Runtime and canonical fauna IDs must match");
const legacy=json("data/natur/fauna/insekter_sommerfugler_og_larver.json")[0].items;
for(const [n,slug,latin,sha] of [
 [73,"neslesommerfugl","Aglais urticae","f2f68520b12f3c9241f0f2883723304fd57d4dd6"],
 [74,"sitronsommerfugl","Gonepteryx rhamni","a96c9c0cfb1d175caf229494d02285d5c2644c26"]
]) {
 const id="emne_fauna_sommerfugl_"+slug,a=source.find(x=>x.id===id),old=legacy.find(x=>x.id===id);
 assert(a);assert.equal(a.latin,latin);assert.equal(a.id,old.id);assert.deepEqual(a.quiz_ids,old.quiz_ids);
 assert.deepEqual(a,flat(runtime).find(x=>x.id===id));assert.equal(a.source_urls.length,1);
 const review=json("data/natur/fauna/illustration-quality-"+slug+"-20261206.json"),item=review.items[0];
 assert.equal(review.speciesNumber,n);assert.equal(item.gitBlobSha,sha);
 assert.equal(reg.get(id).src,item.src);assert.equal(reg.get(id).scientificName,latin);
 const b=fs.readFileSync(new URL("../"+item.src,import.meta.url));assert.equal(b.length,item.sizeBytes);
 assert.equal(crypto.createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex"),sha);
 assert.equal(crypto.createHash("sha256").update(b).digest("hex"),item.sha256);
 assert.equal(b.toString("ascii",12,16),"VP8L");const bits=b.readUInt32LE(21);
 assert.deepEqual([(bits&0x3fff)+1,((bits>>>14)&0x3fff)+1],[1536,1024]);
}
assert.equal(reg.get("emne_fauna_sommerfugl_sitronsommerfugl").exampleLabel,"Hann av sitronsommerfugl (Gonepteryx rhamni).");
assert.equal(reg.get("emne_fauna_jordveps"),null);
assert(read("finn-fauna.html").includes("nature-fauna-approved.js?v=20261207-82"));
console.log("Butterflies 73–74: exact originals, current runtime IDs, source/quiz preservation and male label verified");
