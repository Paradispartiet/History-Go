import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {placeSourceHash} from '../scripts/check-place-i18n-freshness.mjs';
const j=p=>JSON.parse(fs.readFileSync(p));
const id='sofienberg_kirke',reg=j('data/fagverk/fagverk_registry.json').placeLinks[id],p=j('data/'+reg.sourceFile),r=j('data/runtime/place-open/'+id+'.json');
const idx=j('data/places/places_index.json');
test('Sofienberg kirke: names, place-card source and runtime parity',()=>{
 assert.match(p.desc,/Paulus kirke 5\. oktober 1877.*Petrus i 1892 og Sofienberg i 1962/);
 assert.match(p.popupDesc,/Petrus menighet ble opprettet i 1880/);
 assert.match(p.popupDesc,/2019.*2024.*april 2027.*ut 2027/s);
 assert.equal(idx.find(x=>x.id===id).desc,p.desc);
 for(const k of ['desc','popupDesc','image','lat','lon','r'])assert.equal(r.place[k],p[k],k);
 assert.deepEqual([p.lat,p.lon,p.r],[59.922239531059745,10.765987821107696,60]);
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(p.image)).digest('hex'),'dd3c8a1cc71094fe5872b29f4bcf11ea543a1a8b1ba98ad019d82ebeae2782f2');
 assert.notEqual(idx.find(x=>x.id==='paulus_kirke').desc,p.desc);
 assert.notEqual(idx.find(x=>x.id==='sofienbergparken').desc,p.desc);
});
test('Sofienberg kirke: full Fagverk and six distinct link-only readings',()=>{
 const f=p.fagverk;assert.equal(f.level,'full');assert.equal(reg.level,'full');assert.deepEqual(r.place.fagverk,f);
 assert.deepEqual([f.lenses.length,f.guiding_questions.length,f.observable_traces.length],[5,6,4]);
 const readings=j('data/runtime/lesespor-all.json').filter(x=>x.place_ids.includes(id));assert.equal(readings.length,6);assert.equal(new Set(readings.map(x=>x.url)).size,6);
 for(const x of readings){assert.equal(x.rights,'link_only');assert.ok(f.source_urls.includes(x.url));assert.ok(r.lesespor.some(y=>y.id===x.id))}
});
test('Sofienberg kirke: historical chronology and translations',()=>{
 const row=j('data/leksikon/places/oslo/historie/leksikon_oslo_historie.json').find(x=>x.place_id===id);
 assert.deepEqual(row.chronology.map(x=>x.year),[1877,1880,1892,1962,2019,2024]);
 const sha=placeSourceHash(p);
 for(const lang of ['en','es','pt']){const t=j('data/i18n/content/places/'+lang+'.json')[id];assert.equal(t._sourceHash,sha);assert.match(t.desc,/1877.*1892.*1962/);assert.match(t.popupDesc,/2027/)}
});

test('Sofienberg kirke: canonical description and history production packet evidence',()=>{
 const claims=j('data/places/production/'+id+'.json'),history=j('data/places/historie-production/'+id+'.json');
 assert.equal(claims.placeId,id);assert.equal(history.placeId,id);assert.equal(claims.claims.length,15);
 assert.equal(claims.sentenceCoverage.popupDesc.length,14);assert.equal(claims.quizReadiness.questions.length,8);
 for(const k of ['desc','popupDesc'])assert.equal(claims.textHashes[k],crypto.createHash('sha256').update(p[k]).digest('hex'));
 assert.equal(history.sources.length,6);assert.equal(history.historyTopics.length,4);
 assert.deepEqual(history.historyTopics.map(x=>x.emneId).sort(),p.emne_ids.slice().sort());
 assert.equal(history.quizOpening.status,'N/A');assert.equal(history.gates.G.status,'N/A');
});
