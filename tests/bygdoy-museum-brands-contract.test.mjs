import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const master=json('data/brands/brands_master.json');
const mapped=json('data/brands/brands_by_place.json');
const pid='norsk_folkemuseum';
const place=json('data/places/historie/oslo/places_historie/'+pid+'.json');
const runtime=json('data/runtime/place-open/'+pid+'.json');
test('Folkemuseet has two existing brand identities and retains earlier site associations',()=>{
 assert.deepEqual(mapped[pid],['narvesen','obos']);
 for(const [other,id] of [['oslo_s','narvesen'],['spikersuppa','narvesen'],['hammersborg_torg','obos'],['romsaås','obos']]) assert.ok(mapped[other].includes(id));
 for(const id of mapped[pid]){
  const matches=master.filter(x=>x.id===id); assert.equal(matches.length,1);
  const b=matches[0];assert.ok(b.place_ids.includes(pid));assert.ok(b.source_urls.some(x=>x.startsWith('https://norskfolkemuseum.no/')));
  assert.ok(b.imageMeta.sourcePage);assert.equal(b.imageMeta.noEndorsement,true);assert.equal(b.imageMeta.usageContext,'referential_identification');
  assert.ok(fs.statSync(b.logo).size>0);assert.equal(b.imageMeta.generated,false);assert.equal(b.imageMeta.reconstructed,false);
 }
 const n=master.find(x=>x.id==='narvesen');assert.equal(n.imageMeta.temporalScope,'current');
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(n.logo)).digest('hex'),'b5b2d2d62d153c94f0100c4bf72658484b530cd259d0c07132a614eb94f7627c');
 assert.match(n.popupdesc,/Elisenbergveien/);assert.match(master.find(x=>x.id==='obos').popupdesc,/Wessels gate 15/);
});
test('Folkemuseet runtime Brands are populated from canonical identities without replacing other collections',()=>{
 assert.deepEqual(place.place_card_profile.collection_ids,['people','objects','brands','historical_events']);
 assert.deepEqual(runtime.brands.map(x=>x.id),['narvesen','obos']);
 assert.equal(runtime.people.length,8);assert.equal(runtime.stories.length,1);assert.equal(runtime.lesespor.length,11);
 for(const b of runtime.brands){assert.ok(b.logo);assert.ok(fs.existsSync(b.logo));}
});

test('Maritimt Museum recognises the historic shipping company through its own preserved Sandnæs section, not a self-brand',()=>{
 const mid='norsk_maritimt_museum', id='sandnaes_dampskibs_aktieselskab';
 assert.deepEqual(mapped[mid],[id]);
 const brands=master.filter(b=>b.id===id);assert.equal(brands.length,1);const b=brands[0];
 assert.match(b.popupdesc,/1914/);assert.match(b.popupdesc,/1950/);assert.match(b.popupdesc,/2013/);
 assert.ok(b.source_urls.includes('https://marmuseum.no/i-rute'));
 assert.ok(b.source_urls.includes('https://commons.wikimedia.org/wiki/File:DS_Sandnaes_(1914).jpg'));
 assert.equal(b.imageMeta.assetKind,'historical_brandmark_photo_crop');
 assert.equal(b.imageMeta.license,'CC BY 3.0');assert.equal(b.imageMeta.noEndorsement,true);
 assert.equal(b.imageMeta.generated,false);assert.equal(b.imageMeta.reconstructed,false);
 for(const [f,h] of [[b.logo,b.imageMeta.assetSha256],[b.imageMeta.localSource,b.imageMeta.originalSha256]]) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'),h);
 const p=json('data/places/historie/oslo/places_historie/'+mid+'.json'),r=json('data/runtime/place-open/'+mid+'.json');
 assert.deepEqual(p.place_card_profile.collection_ids,['people','objects','brands','historical_events']);
 assert.deepEqual(r.brands.map(x=>x.id),[id]);assert.equal(r.people.length,6);assert.equal(r.stories.length,1);
});
