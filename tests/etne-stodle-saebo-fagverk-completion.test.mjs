import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const region=read('data/lesespor/etne/lesespor_etne_historie.json').items;
const runtime=read('data/runtime/lesespor-all.json');
const index=read('data/places/places_index.json');
const gold=read('data/places/map-logos.json').approved;
const folder='data/places/historie/vestland/etne/';
const specs=[
 ['stodle_kyrkje',59.67308435910557,5.965736600116007,'building', ['lesespor_stodle_001','lesespor_stodle_002','lesespor_etne_oversikt_001','lesespor_etne_kulturmiljoplan_001','lesespor_stodle_kyrkje_kyrkjehistorie','lesespor_stodle_kyrkje_norges_kirker','lesespor_stodle_kyrkje_arkivfoto'],'ef0aec71383e9b1d5a940897dacb776c20a8a9857b1f70f1fdbe99d13f7d3cdb','4700ca79cb7887198d093039146c1466b34a684986a4651a2b1d9c1a57c43e1a','dfd6b1179940d87fea5fdc02ec925c04e6c1c032afb8f758012b861c01f6d479'],
 ['saebotunet_etne',59.662189,5.9286364,'poi',['lesespor_saebotunet_001','lesespor_etne_kulturmiljoplan_001','lesespor_saebotunet_etne_museum','lesespor_saebotunet_etne_samlingsplan','lesespor_saebotunet_etne_tunfoto','lesespor_saebotunet_etne_loefoto'],'1f438fbc10fd4d1ac0e407ce6be58c575541f38c6387804c806450c23c7f128b','c54b81478920be15c41b57cbf34cbcab8e2b748ded70732dc67bfeff5e43e5f4','685f40f9129c3cb6210b3bc1603e1dfab23f16b34560238918274d960f65095d']];
for(const [id,lat,lon,type,ids,hero,front,art] of specs) test(id+' retains identity, historical sources and exact photographs',()=>{
 const p=read(folder+id+'.json');assert.equal(p.id,id);assert.equal(p.lat,lat);assert.equal(p.lon,lon);assert.equal(p.locatorType,type);
 const i=index.find(x=>x.id===id);assert.equal(i.lat,lat);assert.equal(i.lon,lon);
 assert.equal(p.fagverk.level,'full');assert.ok(p.fagverk.article.join(' ').split(/\s+/u).length>=450);assert.equal(p.fagverk.lenses.length,5);assert.equal(p.fagverk.guiding_questions.length,6);assert.equal(p.fagverk.observable_traces.length,3);
 assert.ok(p.fagverk.source_urls.every(u=>p.externalLinks.some(x=>x.url===u)));
 const rows=region.filter(x=>x.place_ids?.includes(id));assert.deepEqual(rows.map(x=>x.id),ids);assert.equal(new Set(rows.map(x=>x.url)).size,ids.length);assert.ok(rows.every(x=>x.rights==='link_only'));
 assert.deepEqual(runtime.filter(x=>x.place_ids?.includes(id)).map(x=>x.id),ids);
 const open=read('data/runtime/place-open/'+id+'.json');assert.equal(open.place.id,id);assert.deepEqual(open.lesespor.map(x=>x.id),ids);
 assert.notEqual(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);
 for(const [path,sha] of [[p.image,hero],[p.frontImage,front],[gold.find(x=>x.placeId===id).src,art]])assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path)).digest('hex'),sha);
});
test('Historical uncertainty and source provenance stay explicit',()=>{
 const s=read(folder+'stodle_kyrkje.json'),b=read(folder+'saebotunet_etne.json');
 const a=s.fagverk.article.join(' '),c=b.fagverk.article.join(' ');
 assert.match(a,/1329/);assert.match(a,/1615/);assert.match(a,/1690-åra/);assert.match(a,/1723.*1860/);assert.equal(s.frontImageMeta.date,'1920–1970');
 assert.match(c,/femten hus.*ti attståande hus.*åtte bygningar/);assert.match(c,/Vi veit ikkje/);assert.match(c,/1097 nummer/);assert.match(c,/ikkje åleine bevis/);assert.equal(b.imageMeta.date,'1934');assert.equal(b.frontImageMeta.date,'1934');assert.equal(b.imageMeta.historicalOnly,true);
});
