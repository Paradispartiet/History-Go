import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
test('Fossveien candidate: canonical fish IDs with dated local evidence and retained Etne sources',()=>{
 const p=read('data/places/natur/oslo/places_oslo_natur_akerselvarute/fossveien_elvestrekning.json'), r=read('reports/place-production/fossveien-fauna-evidence-20261206.json'), map=read('data/natur/nature_oslo_expansion_place_map.json'), fish=read('data/natur/fauna/fisk_etne.json');
 const ids=['emne_fauna_laks','emne_fauna_orret'];
 assert.deepEqual(p.fauna,ids);
 assert.deepEqual(map.places[p.id].fauna,ids);
 assert.deepEqual(map.places[p.id].flora,[]);
 assert.equal(map.places[p.id].researchEvidence.observationYear,2015);
 for(const id of ids){
   const records=fish.filter(x=>x.id===id);
   assert.equal(records.length,1);
   assert.ok(records[0].source_urls.includes('https://etneelva.hi.no/'));
   assert.ok(records[0].source_urls.includes(r.evidence.source));
   assert.ok(records[0].bykontekst.typiske_steder.includes('Etneelva'));
   assert.match(records[0].bykontekst.oslo_observert_typisk,/2015/);
 }
 assert.equal(r.rejectedLegacyQuery.centerDistanceMetres,810);
 assert.equal(r.candidateMapping.activeInProduction,false);
 assert.ok(!p.fauna.includes('emne_fauna_taarnseiler'));
});

test('Fossveien: imported fauna references match exact hashes and disclose non-local imagery',()=>{
 const fish=read('data/natur/fauna/fisk_etne.json'), assets=read('reports/place-production/fossveien-fish-image-provenance-20261206.json');
 assert.equal(assets.length,2);
 for(const asset of assets){
  const item=fish.find(x=>x.id===asset.id);
  assert.equal(item.image,asset.path);
  assert.equal(item.imageMeta.kind,asset.kind);
  assert.equal(item.imageMeta.disclosure,asset.disclosure);
  assert.equal(item.imageMeta.credit,asset.credit);
  assert.equal(createHash('sha256').update(fs.readFileSync(item.image)).digest('hex'),asset.outputSha256);
 }
});
