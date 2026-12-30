import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const idx=read('data/places/places_index.json'),all=read('data/runtime/lesespor-all.json'),registry=read('data/fagverk/fagverk_registry.json').placeLinks,gold=read('data/places/map-logos.json').approved;
const specs=[
 {id:'nannestad_bygdemuseum',area:'nannestad',articles:10,words:750,old:['nannestad_museum_kommune','nannestad_museum_historielag','nannestad_museum_kulturminneplan','nannestad_museum_moteplass_2026'],fresh:['nannestad_museum_kulturplan_2019','nannestad_museum_crossings_2025'],art:'0077a50f81c28b85d93710e862384821d2c8497e4990bd59d1fed05b7876293a'},
 {id:'gamle_hvam_museum',area:'nes',articles:12,words:900,old:['gamle_hvam_museum_historie','gamle_hvam_svalgangsbygningen','gamle_hvam_klonarkiv','gamle_hvam_navneduk_1853'],fresh:['gamle_hvam_plankefunn_2024','gamle_hvam_laven_transport','gamle_hvam_istandsetting_handverk_2025'],art:'0e440f02babe02d349a530538c24160303f9e61b6474904fef6ccee000005d4c'}
];
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
for(const s of specs)test(s.id+' independent complete Fagverk and photo proofs',()=>{
 const p=read('data/'+registry[s.id].sourceFile),i=idx.find(x=>x.id===s.id),o=read('data/runtime/place-open/'+s.id+'.json'),pp=read('data/places/production/'+s.id+'.json');const f=p.fagverk;
 for(const x of [p,i,o.place]){assert.equal(x.id,s.id);assert.equal(x.lat,p.lat);assert.equal(x.lon,p.lon);}
 assert.equal(f.level,'full');assert.equal(registry[s.id].level,'full');assert.equal(f.status,'curated');assert.equal(f.article.length,s.articles);assert.ok(f.article.join(' ').split(/\s+/u).length>=s.words);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.ok(f.source_urls.every(u=>p.externalLinks.some(x=>x.url===u)));assert.deepEqual(pp.metadataSnapshot.externalLinks,p.externalLinks);
 const ids=[...s.old,...s.fresh];const region=read('data/lesespor/'+s.area+'/lesespor_'+s.area+'_historie.json').items;for(const x of [region,all])assert.deepEqual(x.filter(x=>x.place_ids?.includes(s.id)).map(x=>x.id),ids);assert.deepEqual(o.lesespor.map(x=>x.id),ids);assert.deepEqual(o.place.fagverk,f);
 assert.notEqual(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);assert.equal(sha(p.image),p.imageMeta.assetSha256);assert.equal(sha(p.frontImage),p.frontImageMeta.assetSha256);assert.equal(sha(gold.find(x=>x.placeId===s.id).src),s.art);
});
test('Historical plans, budgets and inscription are not current-state claims',()=>{
 const n=read('data/'+registry.nannestad_bygdemuseum.sourceFile).fagverk.article.join(' '),h=read('data/'+registry.gamle_hvam_museum.sourceFile).fagverk.article.join(' ');
 assert.match(n,/femtedels stilling.*2019/);assert.match(n,/ikke en måling av bemanningen i dag/);assert.match(n,/CROSSINGS 200.*1850/);assert.match(n,/ikke at utstillingen fortsatt er åpen/);
 assert.match(h,/1923.*915.*1710/);assert.match(h,/Myntenes årstall er ikke nødvendigvis tidspunktet da de ble gjemt/);assert.match(h,/56 millioner.*2025 og 2026.*ikke bare svalgangshuset/);assert.match(h,/ikke som et endelig regnskap/);
});
