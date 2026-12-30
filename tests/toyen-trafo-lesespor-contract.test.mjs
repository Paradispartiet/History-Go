import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
const read = path => JSON.parse(fs.readFileSync(path,"utf8"));

const dataPath="data/lesespor/oslo/lesespor_oslo_naeringsliv.json";
const manifest=read("data/lesespor/manifest.json");
const sources=read(dataPath);
const rows=sources.items.filter(x=>x.place_ids?.includes("toyen_trafo"));

test("Tøyen trafo has six distinct, directly linked and verified place reading tracks",()=>{
  assert.ok(manifest.files.includes("oslo/lesespor_oslo_naeringsliv.json"));
  assert.equal(sources.category,"naeringsliv");
  assert.equal(sources.city,"oslo");
  assert.equal(rows.length,6);
  assert.equal(new Set(rows.map(x=>x.id)).size,6);
  assert.equal(new Set(rows.map(x=>x.url)).size,6);
  assert.deepEqual(rows.map(x=>x.publication),["TRAFO kunstnerhus","Oslo byleksikon","Oslo kommune","Store norske leksikon","Oslo kommune","Oslo teatersenter"]);
  assert.deepEqual(rows.map(x=>x.id), [
    "lesespor_toyen_trafo_trafokunstnerhus_historie",
    "lesespor_toyen_trafo_oslo_byleksikon",
    "lesespor_toyen_trafo_oslo_kommune",
    "lesespor_toyen_trafo_snl_thorvald_astrup",
    "lesespor_toyen_trafo_atelier",
    "lesespor_toyen_trafo_teatersenter",
  ]);
  for(const row of rows){
    assert.equal(row.curation_status,"approved");
    assert.equal(row.access,"open");
    assert.equal(row.rights,"link_only");
    assert.ok(row.url.startsWith("https://"));
    assert.ok(row.relevance.length>80);
    assert.ok(row.subjects.length>=3);
    assert.deepEqual(row.person_ids,[],"Do not invent noncanonical person references");
  }
});
test("Tøyen trafo generated Place-open exposes exact six Lesespor and preserves Story/Language",()=>{
  const runtime=read("data/runtime/place-open/toyen_trafo.json");
  assert.equal(runtime.place.id,"toyen_trafo");
  assert.equal(runtime.lesespor.length,6);
  assert.deepEqual(runtime.lesespor.map(x=>x.id), rows.map(x=>x.id));
  assert.equal(runtime.stories.length,1);
  assert.deepEqual(runtime.leksikon.map(row=>row.id), ["toyen_trafo_industri_til_kunstnerhus","toyen_trafo_ots_oslo_fri_verkstedival_2026_12"]);
  assert.equal(runtime.language.entries.length,6);
});
