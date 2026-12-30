import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const region=read('data/lesespor/oslo/lesespor_oslo_naeringsliv.json').items;
const runtime=read('data/runtime/lesespor-all.json');
const index=read('data/places/places_index.json');
const gold=read('data/places/map-logos.json').approved;
const specs=[
 ['toyen_trafo','places_naeringsliv_oslo_kultureiendommer_batch_04',59.91708427752621,10.780668130159562,6,['people','objects','brands','productions'],'d6ad39b2ac4ed69a2f9dcd3be182d53ad9d96df3e9d7c38c482daf4cb2dfe1b3','1053986b794328e0a6a19ba5bbe132540c03cc7be66048a0a6f46a09367f36a9','39abb36a1c092eab006ebfba23048580c6b8867282a9e79e25eed8d065b9b2eb'],
 ['ringnes_bryggeri','places_naeringsliv',59.930179384813485,10.759251969442406,7,['people','objects','brands','structures'],'b1444ac9e8ad44036ce581a66298288a55ebeb3a98843d4cc6bd1ecb81020067','e3479b78bbe6c8d925c77f98900a27352e2c9188754b69327f61834426311b45','dcea26ebf7fd4350643cfb2472bbb945f2db80637f4ec08ca2ca6472184b7974']];
for(const [id,folder,lat,lon,n,collections,hero,front,art] of specs) test(id+' keeps independent identity, photos and gold art',()=>{
 const p=read('data/places/naeringsliv/oslo/'+folder+'/'+id+'.json');assert.equal(p.id,id);assert.equal(p.lat,lat);assert.equal(p.lon,lon);assert.deepEqual(p.place_card_profile.collection_ids,collections);assert.equal(p.objects.length,2);
 const x=index.find(q=>q.id===id);assert.equal(x.lat,lat);assert.equal(x.lon,lon);
 assert.equal(p.fagverk.level,'full');assert.ok(p.fagverk.article.join(' ').split(/\s+/u).length>=400);assert.equal(p.fagverk.lenses.length,5);assert.equal(p.fagverk.guiding_questions.length,6);assert.equal(p.fagverk.observable_traces.length,3);
 assert.ok(p.fagverk.source_urls.every(u=>p.externalLinks.some(l=>l.url===u)));
 const rows=region.filter(i=>i.place_ids?.includes(id));assert.equal(rows.length,n);assert.equal(new Set(rows.map(i=>i.url)).size,n);assert.deepEqual(rows.map(i=>i.id).sort(),runtime.filter(i=>i.place_ids?.includes(id)).map(i=>i.id).sort());
 assert.notEqual(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);
 for(const [path,sha] of [[p.image,hero],[p.frontImage,front],[gold.find(x=>x.placeId===id).src,art]])assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path)).digest('hex'),sha);
});
test('Tøyen atelier data and Ringnes memorials remain distinct and dated',()=>{
 const t=read('data/places/naeringsliv/oslo/places_naeringsliv_oslo_kultureiendommer_batch_04/toyen_trafo.json').fagverk.article.join(' ');
 const r=read('data/places/naeringsliv/oslo/places_naeringsliv/ringnes_bryggeri.json').fagverk.article.join(' ');
 assert.match(t,/35 atelierer/);assert.match(t,/ikke dokumentasjon på at et rom er ledig/);assert.match(t,/1975.*2000/);
 assert.match(r,/1999.*2001/);assert.match(r,/Per Vigelands/);assert.match(r,/to skiltene/);assert.match(r,/ikke nødvendigvis er tilgjengelig/);
});
