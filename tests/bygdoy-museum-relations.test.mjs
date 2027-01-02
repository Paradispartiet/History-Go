import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const index=new Map(json('data/places/places_index.json').map(x=>[x.id,x]));
const expected={
 norsk_folkemuseum:['gol_stavkirke_bygdoy','bygdoy_kongsgard','norsk_maritimt_museum'],
 norsk_maritimt_museum:['frammuseet','kon_tiki_museet','norsk_folkemuseum'],
};
test('Museum relations use distinct existing canonical places and are reflected in Place-open',()=>{
 for (const [pid,ids] of Object.entries(expected)) {
  const place=json('data/places/historie/oslo/places_historie/'+pid+'.json');
  const runtime=json('data/runtime/place-open/'+pid+'.json');
  assert.deepEqual(place.related_place_ids,ids);
  assert.deepEqual(runtime.place.related_place_ids,ids);
  assert.ok(ids.every(id=>id!==pid && index.has(id)));
  assert.equal(place.place_card_profile.collection_ids.includes('related'),false);
  assert.ok(place.externalLinks.some(x=>x.url==='https://marmuseum.no/en/about-the-museum' || x.url==='https://norskfolkemuseum.no/stiftelsen'));
  assert.ok(!place.mapDisplayCoordinate);
 }
});
