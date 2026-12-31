import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const id='varne_kloster';
const file='data/places/historie/ostfold/places_historie_ostfold_batch3/varne_kloster.json';
const p=read(file), f=p.fagverk, runtime=read('data/runtime/place-open/'+id+'.json'), reg=read('data/fagverk/fagverk_registry.json').placeLinks[id];
const scope='moss/lesespor_moss_historie.json';const local=read('data/lesespor/'+scope);
test('Værne keeps its private farmyard identity, archive photographs and approved illustrative interpretation',()=>{
 assert.equal(p.id,id);assert.deepEqual([p.lat,p.lon,p.r],[59.39354,10.67424,300]);assert.equal(p.coordRole,'monastery_manor_core_anchor');
 assert.equal(p.imageMeta.assetSha256,'b9e2620f4eeb06854dc045c7799c245fbf722620331cf7238b1dfd65a0e9995f');assert.equal(sha(p.image),p.imageMeta.assetSha256);
 assert.equal(p.frontImageMeta.assetSha256,'a8b48246d6f402b557fb6c61e6652573758178b8914c2402a9ef8affcaf24dfe');assert.equal(sha(p.frontImage),p.frontImageMeta.assetSha256);
 assert.equal(p.imageMeta.dateRange,'1955–1965');assert.equal(p.frontImageMeta.datePrecision,'unknown');assert.equal(p.imageMeta.historicalOnly,true);assert.equal(p.frontImageMeta.historicalOnly,true);
 assert.equal(p.imageMeta.license,'Public domain');assert.equal(p.frontImageMeta.license,'Public domain');assert.notEqual(p.imageMeta.sourceSha256,p.frontImageMeta.sourceSha256);
 const a=read('data/places/map-logos.json').approved.find(x=>x.placeId===id);assert.equal(a.src,'bilder/kart/steder/varne-kloster-v2.webp');assert.equal(sha(a.src),'1299df1b65d86969199cdff424ca4e39e32fd72b65921c4430eee3f7f51e24e2');
 assert.deepEqual([runtime.place.lat,runtime.place.lon,runtime.place.r],[p.lat,p.lon,p.r]);
});
test('Værne full Fagverk has a distinct source-backed educational package and preserves runtime content',()=>{
 assert.equal(f.level,'full');assert.equal(f.status,'curated');assert.ok(f.article.join(' ').split(/\s+/).length>=550);
 assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);
 assert.equal(reg.sourceFile,file.replace(/^data\//,''));assert.equal(reg.level,'full');assert.deepEqual(runtime.place.fagverk,f);
 for(const u of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===u&&x.label));
});
test('All seven source links remain distinct and load through the canonical Lesespor manifest',()=>{
 const manifest=read('data/lesespor/manifest.json'), all=read('data/runtime/lesespor-all.json');
 assert.equal(manifest.files.filter(x=>x===scope).length,1);assert.equal(local.items.length,7);
 for(const x of local.items){assert.equal(x.rights,'link_only');assert.deepEqual(x.place_ids,[id]);assert.ok(f.source_urls.includes(x.url));assert.equal(all.filter(y=>y.id===x.id).length,1);assert.deepEqual(all.find(y=>y.id===x.id),x);assert.equal(runtime.lesespor.filter(y=>y.id===x.id).length,1);}
});
test('Historical and geographical evidence boundaries are explicit',()=>{
 const a=f.article.join(' ');assert.match(a,/ikke en sikker grunnleggingsdato/);assert.match(a,/1198–1199/);assert.match(a,/1270-årene/);assert.match(a,/1308/);assert.match(a,/1532.*1492.*avvikende årstallet/s);assert.match(a,/1675/);assert.match(a,/2009.*Et radarsignal.*ikke det samme som en utgravd/s);assert.match(a,/Gårdstunet er privat, og kartmarkøren gir ingen adgang/);
});
