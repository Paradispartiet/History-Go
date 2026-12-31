import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const id='eidsvoll_verk_andelva',file='data/places/naeringsliv/akershus/eidsvoll_verk_andelva/eidsvoll_verk_andelva.json',p=read(file),f=p.fagverk,r=read('data/runtime/place-open/'+id+'.json');
test('Eidsvoll Verk / Andelva preserves anchor, documentary photo pair and approved map art',()=>{
 assert.deepEqual([p.lat,p.lon],[60.30153,11.1709]);assert.notEqual(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);assert.equal(p.imageMeta.creator,'Vidar Iversen');assert.equal(p.frontImageMeta.creator,'Bjoertvedt');
 assert.equal(p.imageMeta.license,'CC BY-SA 4.0');assert.equal(p.frontImageMeta.license,'CC BY-SA 3.0');assert.equal(sha(p.image),'28c6bd0b8e2e81245114e853d0cb7c1013e0107f59a953ebe99496c1a854781c');assert.equal(sha(p.frontImage),'f082982c163a8a9f5447603637147eee5c3e9654ce188567c3e3def5f7a9f4ca');
 const art=read('data/places/map-logos.json').approved.find(x=>x.placeId===id);assert.equal(art.src,'bilder/kart/steder/eidsvoll_verk_andelva-v1.webp');assert.equal(sha(art.src),'8fabae76bd8d58a7a6806add321f8f162161c7d151c760ec577e60d4a93f2843');
});
test('Complete source-bound Fagverk loaded through native PlaceOpen',()=>{
 assert.equal(f.level,'full');assert.equal(f.status,'curated');assert.ok(f.article.join(' ').split(/\s+/).length>=1000);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,9);
 assert.equal(read('data/fagverk/fagverk_registry.json').placeLinks[id].level,'full');assert.deepEqual(r.place.fagverk,f);
 for(const u of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===u&&x.label));
});
test('Preserved four source trails and six distinct new link-only trails',()=>{
 const ids=['eidsvoll_verk_jernverkshistorien','eidsvoll_verk_industri','eidsvoll_verk_kraftverk','eidsvoll_verk_bing_1796',...['nve_1930','nve_mago_b','nve_beslutning','festiviteten','ovre_terminal','museum_hovedbygning'].map(x=>'lesespor_eidsvoll_verk_'+x)];
 const all=read('data/runtime/lesespor-all.json');const rows=all.filter(x=>ids.includes(x.id));assert.equal(rows.length,10);assert.equal(new Set(rows.map(x=>x.url)).size,10);
 for(const row of rows){assert.equal(row.rights,'link_only');assert.equal(row.curation_status,'approved');assert.deepEqual(row.place_ids,[id]);assert.equal(r.lesespor.filter(x=>x.id===row.id).length,1);}
 const ctx=read('data/quiz/production_context/naeringsliv/'+id+'.json').source_files.target;assert.equal(ctx.sha256,sha(file));assert.equal(ctx.bytes,fs.statSync(file).size);
});
test('Energy phases, documented proposal and heritage are distinguished',()=>{
 const a=f.article.join(' ');assert.match(a,/1930.*rad 23–28/);assert.match(a,/1960.*2005-anlegget/);assert.match(a,/13\. januar 2004/);assert.match(a,/4,7 GWh.*5,40 GWh/);assert.match(a,/ikke behandles som to samtidige målinger/);assert.match(a,/1909.*Finn Knudsen/);assert.match(a,/97\/105.*26 347 kvadratmeter/);assert.match(a,/ikke en kommunal reguleringsbeslutning/);
});
