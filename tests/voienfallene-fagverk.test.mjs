import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p)),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const id='voienfossen', reg=j('data/fagverk/fagverk_registry.json').placeLinks[id];
const p=j('data/'+reg.sourceFile), r=j('data/runtime/place-open/'+id+'.json'), f=p.fagverk;
test('Vøyenfallene: original photo crops, golden map art and coordinates preserved',()=>{
 assert.deepEqual([p.lat,p.lon],[59.93121433388882,10.757552353232686]);
 assert.equal(p.imageCredit,'Ryan Hodnett / Wikimedia Commons');assert.equal(p.imageLicense,'CC BY-SA 4.0');
 const art=j('data/places/map-logos.json').approved.find(x=>x.placeId===id).src;
 assert.deepEqual([p.image,p.frontImage,art].map(sha),['12125a51fb123127ab0f4a5be0bdc26a015ad85eaebdec50484214bf35031759','3fbd30c78a47b4fcbc32a90a8880ca940ffa09b506e988baff91cac2a4ec822d','c8ba428b92d90a29e40a00f24077adc74cedc25a2d47462ea16c4232cb54f65f']);
});
test('Vøyenfallene: full historical Fagverk with runtime parity',()=>{
 assert.equal(f.level,'full');assert.equal(reg.level,'full');assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);assert.deepEqual(f,r.place.fagverk);
 const a=f.article.join(' ');assert.match(a,/1848.*63 mennesker.*tolv leilighetene.*1865/);assert.match(a,/1989.*1991.*1920/);assert.match(a,/brant i 1971 og ble gjenoppbygd i 1974/);assert.match(a,/Huset ellers er privat/);
 for(const url of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===url),url);
});
test('Vøyenfallene: unique, source-backed readings and no broken archive references',()=>{
 const a=j('data/runtime/lesespor-all.json').filter(x=>x.place_ids.includes(id));assert.equal(a.length,6);assert.equal(new Set(a.map(x=>x.url)).size,6);
 for(const i of a){assert.equal(i.rights,'link_only');assert.equal(r.lesespor.filter(x=>x.id===i.id).length,1);assert.ok(!i.url.includes('oslobilder.no/OMU/'));}
});
