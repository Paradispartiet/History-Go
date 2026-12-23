import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const targets=[["by","bentsebrua"],["by","grunerbrua"],["by","voyenbrua"],["by","sagene_brannstasjon"],["utdanning","bjoelsen_skole"],["historie","sagene_folkebad"],["religion","sagene_kirke"]];
for(const [category,id] of targets) test("inactive Akerselva candidate: "+id,()=>{
  const sourceFile=`places/${category}/oslo/${id}/${id}.json`;
  const place=read("data/"+sourceFile);
  assert.equal(place.id,id);
  assert.equal(place.category,category);
  assert.equal(place.coordStatus,"needs_manual_visual_qa");
  assert.equal(place.r ?? null,null);
  assert.ok(Number.isFinite(place.lat)&&Number.isFinite(place.lon));
  assert.ok(place.geometry && place.externalLinks?.length);
  assert.ok(!read("data/places/manifest.json").files.includes(sourceFile));
  assert.ok(!read("data/places/places_index.json").some(row=>row.id===id));
  assert.ok(!fs.existsSync("data/runtime/place-open/"+id+".json"));
});
