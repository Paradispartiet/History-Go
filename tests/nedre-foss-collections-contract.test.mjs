import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';

const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const p=read('data/places/natur/oslo/places_oslo_natur_akerselvarute/nedre_foss.json');
const r=read('data/runtime/place-open/nedre_foss.json');
const requireComplete=process.env.HG_NEDRE_FOSS_FINAL_COLLECTIONS==='1';
const illustrationLabel='Illustrasjon – ikke fotografi';

test('Nedre Foss: separate canonical People, Objects and Historical Events',()=>{
  assert.equal(p.id,'nedre_foss');
  assert.deepEqual(r.place.objects,p.objects);
  assert.deepEqual(r.place.historical_events,p.historical_events);
  assert.deepEqual(r.place.civication_store,p.civication_store);
  const person=r.people.find(x=>x.id==='friedrich_gruner');
  assert.equal(person?.image,'bilder/kort/people/friedrich_gruner.jpg');
  assert.ok(fs.statSync(person.image).size>0);
  assert.equal(person.imageMeta.source,'wikimedia_commons');
  assert.equal(person.image,person.cardImage);
  const event=p.historical_events.find(x=>x.id==='nedre_foss_gard_brann_2015');
  assert.equal(event?.date,'2015-12-30');
  assert.equal(event.imageMeta.credit,'Photo: Tore Sætre / Wikimedia');
  assert.equal(crypto.createHash('sha1').update(fs.readFileSync(event.image)).digest('hex'),event.imageMeta.sourceSha1);
  assert.ok(!r.events.some(e=>e.id===event.id));
  assert.deepEqual(p.objects.map(o=>o.id),['nedre_foss_privilegiebrev_1651','nedre_foss_park_mollestein']);
  assert.equal(p.objects[1].year,null);
  const legacyIds=new Set((p.civication_store??[]).map(o=>o.id));
  for(const o of p.objects){
    assert.ok(!legacyIds.has(o.id));
    assert.equal(o.physicalObject,true);
    assert.equal(o.placeSpecific,true);
    assert.equal(o.imageKind,'illustration');
    assert.ok(o.imageCaption.includes(illustrationLabel));
    assert.ok(o.accessibleDescription.includes(illustrationLabel));
    assert.ok(o.imageMeta.disclosure.includes(illustrationLabel));
    assert.ok(o.source_urls.includes(o.imageMeta.sourcePage));
    assert.ok(fs.readFileSync(o.image,'utf8').includes(illustrationLabel));
  }
});

test('Nedre Foss: authentic historical logo and canonical mapping', {skip:!requireComplete&&!r.brands.some(b=>b.id==='bjolsen_valsemolle')},()=>{
  const master=read('data/brands/brands_master.json');
  const mapping=read('data/brands/brands_by_place.json');
  const matches=master.filter(x=>x.id==='bjolsen_valsemolle');
  assert.equal(matches.length,1);
  const b=matches[0];
  assert.ok(mapping.nedre_foss.includes(b.id));
  assert.ok(b.place_ids.includes('nedre_foss'));
  assert.deepEqual(r.brands.find(x=>x.id===b.id),b);
  assert.equal(b.logoMeta.temporalScope,'historical_1932');
  assert.equal(b.logoMeta.noEndorsement,true);
  assert.equal(b.logoMeta.reviewStatus,'verified');
  assert.equal(b.logoMeta.license,'Public domain');
  const bytes=fs.readFileSync(b.logo);
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16),425);
  assert.equal(bytes.readUInt32BE(20),671);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),b.logoMeta.sha256);
  assert.ok(r.brands.every(x=>x.logo&&fs.existsSync(x.logo)&&x.logoMeta?.reviewStatus==='verified'),'100% local verified logo coverage');
});

test('Nedre Foss: final profile requires all four collections', {skip:!requireComplete&&!p.place_card_profile},()=>{
  assert.equal(p.place_card_profile?.schema,'history_go_place_card_profile_v2');
  assert.deepEqual(p.place_card_profile.collection_ids,['people','objects','brands','historical_events']);
  assert.deepEqual(r.place.place_card_profile,p.place_card_profile);
  assert.ok(r.people.length&&p.objects.length&&r.brands.length&&p.historical_events.length);
});
