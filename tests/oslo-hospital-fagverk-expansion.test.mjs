import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const id='oslo_hospital',file='data/places/historie/oslo/places_historie_added_batch_01/oslo_hospital.json',p=read(file),f=p.fagverk,r=read('data/runtime/place-open/'+id+'.json');
test('Oslo Hospital preserves all current photo assets, archived comparison and map illustration',()=>{
 assert.deepEqual([p.lat,p.lon],[59.903189,10.767664]);assert.equal(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);
 assert.equal(sha(p.image),'1551a0ab3c0de5a56f59cd51b43c6e715971c14f168ffb35039ec764daa8c443');
 assert.equal(sha(p.frontImage),'db91c136b02bc8fa4c7babcfdafd153303b16243a1940d3e72a95620b1f01be3');
 assert.equal(sha(p.for_na.beforeImage),'034398bbc0915c7dc0088b31ae628d983a1f1613e4ed54c3e3ba177394af9848');
 assert.equal(sha(p.for_na.nowImage),'e728a8c67b47cedc97b3f42d6a881de7f3576c1e55568a948aa41630cafbdf5c');
 const a=read('data/places/map-logos.json').approved.find(x=>x.placeId===id);assert.equal(a.src,'bilder/kart/steder/oslo_hospital-v1.webp');assert.equal(sha(a.src),'5b0cc2c969744dffa713edf061f2345fc74761164c89f877a4f8bfed26be028c');
});
test('Expansion is substantive and source-linked',()=>{
 assert.equal(f.level,'full');assert.equal(f.status,'curated');assert.ok(f.article.join(' ').split(/\s+/).length>=630);
 assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);
 assert.equal(read('data/fagverk/fagverk_registry.json').placeLinks[id].level,'full');assert.deepEqual(r.place.fagverk,f);
 for(const u of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===u&&x.label));
});
test('Original four sources and five new distinct sources remain paired with place runtime',()=>{
 const ids=['lesespor_oslo_hospital_official','lesespor_oslo_hospital_byarkiv','lesespor_oslo_hospital_dollhus','lesespor_oslo_hospital_opening','lesespor_oslo_hospital_gulowsen','lesespor_oslo_hospital_dokumentarv','lesespor_oslo_hospital_snl_institusjon','lesespor_oslo_hospital_byleksikon_bygg','lesespor_oslo_hospital_mahlum_foto'];
 const all=read('data/runtime/lesespor-all.json');for(const i of ids){assert.equal(all.filter(x=>x.id===i).length,1);assert.equal(r.lesespor.filter(x=>x.id===i).length,1);}
 assert.equal(read('data/quiz/production_context/historie/'+id+'.json').source_files.target.sha256,sha(file));
 assert.equal(read('data/quiz/production_context/historie/'+id+'.json').source_files.target.bytes,fs.statSync(file).size);
});
test('Separate archival dating, treatment institution and current reuse',()=>{
 const a=f.article.join(' ');assert.match(a,/22\. oktober 1736/);assert.match(a,/1736–1739/);assert.match(a,/1777.*1778/s);assert.match(a,/31\. mai 2008/);assert.match(a,/samme opptak, ikke en annen dokumentarkilde/);assert.match(a,/20\. august 2026.*våren 2018/s);
});
