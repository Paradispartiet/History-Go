import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const place=read('data/places/musikk/oslo/places_musikk/parkteatret.json');
const payload=read('data/runtime/place-open/parkteatret.json');
test('Parkteatret canonical place fields survive generated runtime projection',()=>{
  assert.equal(payload.place.id,place.id);
  for(const [key,value] of Object.entries(place))assert.deepEqual(payload.place[key],value,key);
});
test('Parkteatret gallery has 87 unique approved entries with source and license metadata',()=>{
  const gallery=place.mediaGallery;
  assert.equal(gallery.length,87);
  assert.equal(new Set(gallery.map(x=>x.sourceId)).size,87);
  for(const row of gallery){
    assert.equal(row.editorialApproved,true,row.sourceId);
    assert.ok(row.imageMeta.credit&&row.imageMeta.license&&row.imageMeta.sourcePage,row.sourceId);
    assert.ok(fs.existsSync(row.image),row.image);
  }
  assert.ok(fs.existsSync(place.frontImage),place.frontImage);
});
test('Parkteatret staged events retain all 47 handoff identities without invented times',()=>{
  const rows=read('data/events/musikk/events_parkteatret.json');
  const handoff=read('reports/place-production/parkteatret-phase172-calendar-handoff-20261215.json');
  assert.equal(rows.length,47);
  assert.equal(new Set(rows.map(x=>x.id)).size,47);
  for(const row of rows){
    const source=handoff.mapping.find(x=>x.targetId===row.id)?.sourceRow;
    assert.ok(source,row.id);
    assert.equal(row.place_id,'parkteatret');
    assert.equal(row.start,source.date,row.id);
    assert.equal(row.source_url,source.url,row.id);
    assert.equal(row.verified_at,source.checked,row.id);
  }
});
