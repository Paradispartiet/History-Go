import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const place=read('data/places/natur/oslo/places_oslo_natur_akerselvarute/fossveien_elvestrekning.json'), report=read('reports/place-production/fossveien-text-fagverk-candidate-20261205.json');
test('Fossveien candidate text hashes, exact sentence coverage and scope',()=>{
  const ids=new Set(report.claims.map(c=>c.id));
  assert.equal(ids.size,25);
  for(const k of ['desc','popupDesc']){
    assert.equal(place[k],report.proposedText[k]);
    assert.equal(createHash('sha256').update(place[k],'utf8').digest('hex'),report.textHashes[k]);
    const rows=report.sentenceCoverage[k];
    assert.deepEqual(rows.map(r=>r.sentence),rows.map((_,i)=>i+1));
    assert.equal(place[k].replace(/\\s+/g,' '),rows.map(r=>r.text).join(' '));
    for(const row of rows)assert.ok(row.claimIds.length&&row.claimIds.every(id=>ids.has(id)));
  }
  assert.equal(place.lat,report.previousText.lat);
  assert.equal(place.lon,report.previousText.lon);
  assert.equal(place.year,report.previousText.year);
  assert.equal(place.fagverk.status,'in_production');
  assert.equal(place.category,'natur');
});
