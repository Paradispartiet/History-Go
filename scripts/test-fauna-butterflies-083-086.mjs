import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import vm from "node:vm";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"),json=p=>JSON.parse(read(p));
const report=json("reports/fauna/butterflies-083-086-identity-integration-candidate-20261209.json");
const source=json("data/natur/fauna/sommerfugler_oslo.json");
const release=json("reports/fauna/butterflies-083-086-release-20261210.json");
const env={window:{}};vm.runInNewContext(read("js/ui/nature-fauna-approved.js"),env);const registry=env.window.HG_NATURE_FAUNA_APPROVED;assert.equal(registry.count,86);
assert(read("finn-fauna.html").includes("nature-fauna-approved.js?v=20261210-86"));
const flat=xs=>xs.flatMap(x=>x.kind==="emne_pack"?flat(x.items):[x]);
const runtime=flat(json("data/runtime/nature-all.json").groups.fauna.flatMap(json));
assert.equal(source.length,15);assert.equal(runtime.length,450);assert.equal(new Set(runtime.map(x=>x.id)).size,450);
assert.equal(report.items.length,4);
const files=[
 [83,"83_leptidea_candidate.webp",877042,"ac6cce092402ed9bb03e41e2d19ac0035e790dff"],
 [84,"84_tiriltungeblaavinge_candidate.webp",1426638,"8c05285abdb976a6c764d39e8a2d43d09ad48f68"],
 [85,"85_ildgullvinge_candidate.webp",1402820,"c09f9c0514d4b1d13dd1dcd832cd559a8873246a"],
 [86,"86_keiserkaape_candidate_v2.webp",1497074,"d56b194c44de2d02394b58016a0d7e1d1562af71"]
];
const legacy=flat(json("data/natur/fauna/insekter_sommerfugler_og_larver.json"));
for(const [number,name,size,sha] of files){
 const item=report.items.find(x=>x.number===number),record=item.record;
 assert.deepEqual(source.find(x=>x.id===record.id),record);
 assert.deepEqual(runtime.find(x=>x.id===record.id),record);
 assert.equal(runtime.filter(x=>x.id===record.id).length,1);
 if(number===83){
  assert.deepEqual(legacy.find(x=>x.id===record.id),record);
  assert.deepEqual(record.quiz_ids,["quiz_fauna_lepidoptera_enghvitvinge"]);
  assert.equal(record.related_fauna_id,"fauna_enghvitvinge");
  assert.deepEqual(record.aliases,["Enghvitvinge","Skoghvitvinge"]);
  assert(record.title.includes("artspar"));
  assert(record.latin.includes("Leptidea sinapis")&&record.latin.includes("Leptidea juvernica"));
 }else{
  assert(!record.quiz_ids?.length,"Do not borrow a group quiz");
  assert(!legacy.some(x=>x.id===record.id),"New species must not collide with legacy IDs");
 }
 const b=fs.readFileSync(new URL("../bilder/natur/fauna/kandidater/"+name,import.meta.url));
 assert.equal(b.length,size);
 const selected=release.items.find(x=>x.number===number);const approved=registry.get(record.id);assert.equal(approved.src,selected.src);assert.equal(approved.gitBlobSha,sha);assert.equal(approved.scientificName,record.latin);assert.deepEqual(b,fs.readFileSync(new URL("../"+selected.src,import.meta.url)));const evidence=json(approved.evidence);assert.equal(evidence.items[0].gitBlobSha,sha);assert.equal(evidence.items[0].sha256,crypto.createHash("sha256").update(b).digest("hex"));
 assert.equal(crypto.createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex"),sha);
 assert.equal(b.toString("ascii",12,16),"VP8L");const bits=b.readUInt32LE(21);
 assert.deepEqual([(bits&0x3fff)+1,((bits>>>14)&0x3fff)+1],[1536,1024]);
}
for(const group of report.preserveGroupRecords){
 const previous=legacy.find(x=>x.id===group.id);
 assert(previous);assert.equal(previous.latin,group.latin);
 assert.deepEqual(previous.quiz_ids,group.quiz_ids);assert.equal(previous.related_fauna_id,group.related_fauna_id);
 assert(!runtime.some(x=>x.id===group.id),"Unreviewed group must remain inactive");
}
console.log("Butterflies 83–86: source/runtime parity, 450 unique IDs, legacy references and four exact candidate binaries verified");
