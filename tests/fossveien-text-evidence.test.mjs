import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import test from 'node:test';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const p=read('data/places/natur/oslo/places_oslo_natur_akerselvarute/fossveien_elvestrekning.json'), r=read('reports/place-production/fossveien-text-fagverk-candidate-20261205.json');
test('Fossveien: text, source packet and SHA-256 are consistent',()=>{
  const ids=new Set(r.claims.map(c=>c.id));
  assert.equal(ids.size,r.claims.length);
  for(const field of ['desc','popupDesc']){
    assert.equal(p[field],r.proposedText[field]);
    assert.equal(createHash('sha256').update(p[field],'utf8').digest('hex'),r.textHashes[field]);
    assert.equal(r.sentenceCoverage[field].map(c=>c.text).join(' '),p[field].replace(/\s+/gu,' '));
    for(const [i,row] of r.sentenceCoverage[field].entries()){
      assert.equal(row.sentence,i+1);
      assert.ok(row.claimIds.length && row.claimIds.every(id=>ids.has(id)));
    }
  }
  const qs=r.quizReadiness.questions;
  assert.ok(qs.length>=8);
  assert.ok(qs.filter(q=>q.normalKnowledgeQuestion).length>=5);
  assert.ok(new Set(qs.map(q=>q.type)).size>=4);
  assert.ok(qs.every(q=>q.claimIds.every(id=>ids.has(id))));
  assert.equal(p.category,'natur');
  assert.equal(p.segmentScope.riverWayId,80915045);
  assert.equal(p.segmentScope.clippedLengthM,584.8);
});
