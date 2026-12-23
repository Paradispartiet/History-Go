import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const targets=[["by","bentsebrua",45],["by","grunerbrua",45],["by","voyenbrua",45],["by","sagene_brannstasjon",60],["utdanning","bjoelsen_skole",60],["historie","sagene_folkebad",45],["religion","sagene_kirke",60]];
for(const [category,id,r] of targets) test("published Akerselva place: "+id,()=>{
 const sourceFile=`places/${category}/oslo/${id}/${id}.json`,place=read("data/"+sourceFile);
 assert.equal(place.id,id);assert.equal(place.category,category);assert.equal(place.r,r);
 assert.equal(place.coordStatus,"needs_manual_visual_qa");
 assert.ok(place.geometry && place.externalLinks?.length);
 assert.ok(read("data/places/manifest.json").files.includes(sourceFile));
 const row=read("data/places/places_index.json").find(x=>x.id===id);
 assert.equal(row?.sourceFile,sourceFile);assert.equal(row?.r,r);
 const payload=read("data/runtime/place-open/"+id+".json").place;
 assert.equal(payload.id,id);assert.equal(payload.r,r);assert.equal(payload.lat,place.lat);assert.equal(payload.lon,place.lon);
 assert.ok(read("data/leksikon/sprak/manifest.json").place_files[id]);
 assert.ok(read("data/stories/stories_manifest.json").files.some(x=>x.entity_id===id));
});
