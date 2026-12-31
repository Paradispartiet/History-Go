import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p)),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const reg=j('data/fagverk/fagverk_registry.json').placeLinks,art=j('data/places/map-logos.json').approved,reads=j('data/runtime/lesespor-all.json');
const specs=[
{id:'villa_grande',coords:[59.89911019330011,10.678158888428362,60],credit:'Leifern / Wikimedia Commons',sha:['6272708ef7fdd4a7c420fe195edb555ee5b7eb02ba170cc896281ba5a3f9dd45','80f698774618796b6b82abe773bb44de7d6859b4b0770ec4ebd03bdc69efb2a6','bff352fa8bb397433db5832e84a9bf711df5a012e93547c0f72f0c65f3d250ca'],counts:[5,6,4],added:7,prior:0},
{id:'saxegarden',coords:[59.90362585545991,10.764945589472955,60],credit:'Vidariv / Wikimedia Commons',sha:['662e9d0b1713320d82dd1638ed9c99099ec5c84548c858eb0384c31bb4736252','193141aa8ec672dfdf97611149166e4aa9324864ec90e78001fb51678b41f1bb','4c95fd4af93a2b9c19b1af87a8c58a38da209499700fce09ea16f2e37c13cf4f'],counts:[5,6,4],added:1,prior:5}
];
for(const s of specs)test(s.id+' Fagverk, source boundaries and preserved documentary media',()=>{
 const p=j('data/'+reg[s.id].sourceFile),r=j('data/runtime/place-open/'+s.id+'.json'),f=p.fagverk;
 assert.deepEqual([p.lat,p.lon,p.r],s.coords);assert.equal(p.imageMeta.credit,s.credit);
 assert.deepEqual([p.image,p.frontImage,art.find(x=>x.placeId===s.id).src].map(sha),s.sha);
 assert.equal(f.level,'full');assert.equal(reg[s.id].level,'full');assert.deepEqual(r.place.fagverk,f);
 assert.deepEqual([f.lenses.length,f.guiding_questions.length,f.observable_traces.length],s.counts);
 const a=f.article.join(' ');
 if(s.id==='villa_grande') {assert.match(a,/etablert i 2001.*Statsbudsjettet for 2005.*innflyttingen fant sted i 2005.*åpnet året etter/);assert.match(a,/Transborder Studio.*åpnet høsten 2021.*2018.*740/);assert.match(a,/Camille Norments.*ikke en autentisk gjenskaping/);assert.match(a,/avtalebasert adgang.*må søkes om/);assert.equal(p.imageMeta.date,'2008-08-24');}
 else {assert.match(a,/1334.*slutten av 1200-tallet eller starten av 1300-tallet/);assert.match(a,/2013 til 2025.*avgrensede undersøkelsen.*Kulen.*annen eier.*planopplysning/);assert.equal(p.frontImageMeta.historicalOnly,true);assert.equal(p.imageMeta.historicalOnly,true);}
 const t=reads.filter(x=>x.place_ids.includes(s.id));assert.equal(t.length,s.added+s.prior);assert.equal(new Set(t.map(x=>x.url)).size,t.length);
 const n=t.filter(x=>x.id.startsWith('lesespor_'+s.id+'_')&&f.source_urls.includes(x.url));for(const x of n){assert.equal(x.rights,'link_only');assert.equal(x.curation_status,'approved');assert.ok(r.lesespor.some(y=>y.id===x.id));}
 assert.ok(n.length>=s.added);
});
