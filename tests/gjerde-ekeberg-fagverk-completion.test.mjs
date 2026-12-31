import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const idx=read('data/places/places_index.json'),all=read('data/runtime/lesespor-all.json'),reg=read('data/fagverk/fagverk_registry.json').placeLinks,gold=read('data/places/map-logos.json').approved;
const specs=[
 {id:'gjerde_kyrkje_etne',area:'data/lesespor/etne/lesespor_etne_historie.json',words:750,old:['lesespor_gjerde_001','lesespor_etne_kulturmiljoplan_001','lesespor_gjerde_norgeskirker_001','lesespor_gjerde_runor_n271_001','lesespor_gjerde_restaurering_1956_001','lesespor_gjerde_bendixen_1905_001'],fresh:['lesespor_gjerde_kyrkjegard_kpi143_20261231','lesespor_gjerde_torg_kai_20261231'],art:'f86d21dfe3b31f3aee17d6a4466dd0f7f6e0164da894497b13df6c954eab959f'},
 {id:'ekebergparken_museum',area:'data/lesespor/oslo/lesespor_oslo_by.json',words:450,old:['lesespor_ekebergparken_museum_museum','lesespor_ekebergparken_museum_timeline','lesespor_ekebergparken_museum_heritage','lesespor_ekebergparken_museum_local'],fresh:['lesespor_lunds_hus_arkitekturkatalog_2014','lesespor_lunds_hus_arkitekturpris_vinner_2014','lesespor_lunds_hus_kulturpark_20261231'],art:'5be36ffa5ef04273b153c9816da24a80d6dec808e1b58ca99a9730b361ea9e31'}
];
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
for(const s of specs)test(s.id+' full Fagverk with preserved identities and images',()=>{
 const p=read('data/'+reg[s.id].sourceFile),i=idx.find(x=>x.id===s.id),o=read('data/runtime/place-open/'+s.id+'.json');const f=p.fagverk;for(const x of [p,i,o.place]){assert.equal(x.id,s.id);assert.equal(x.lat,p.lat);assert.equal(x.lon,p.lon);}
 assert.equal(f.level,'full');assert.equal(reg[s.id].level,'full');assert.equal(f.status,'curated');assert.ok(f.article.join(' ').split(/\s+/u).length>=s.words);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.ok(f.source_urls.every(u=>p.externalLinks.some(x=>x.url===u)));const ids=[...s.old,...s.fresh];for(const x of [read(s.area).items,all])assert.deepEqual(x.filter(x=>x.place_ids?.includes(s.id)).map(x=>x.id),ids);assert.deepEqual(o.lesespor.map(x=>x.id),ids);assert.deepEqual(o.place.fagverk,f);
 assert.notEqual(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);assert.equal(sha(p.image),p.imageMeta.assetSha256);assert.equal(sha(p.frontImage),p.frontImageMeta.assetSha256);assert.equal(sha(gold.find(x=>x.placeId===s.id).src),s.art);
 if(s.id==='ekebergparken_museum')assert.equal(p.imageMeta.rightsBasis,'official_institutional_source_for_editorial_identification');
});
test('Plan proposals, competing buildings and candidate prize remain distinct',()=>{
 const g=read('data/'+reg.gjerde_kyrkje_etne.sourceFile).fagverk.article.join(' '),e=read('data/'+reg.ekebergparken_museum.sourceFile).fagverk.article.join(' ');
 assert.match(g,/KPI 143.*to dekar/);assert.match(g,/ikkje at utvidinga er gjennomført/);assert.match(g,/listeførte ståande kyrkja.*automatisk freda mellomalderkyrkjegarden/);assert.match(g,/planfagleg vurdering.*seinare synfaring/);
 assert.match(e,/nr\. 21 datert til 1863.*nr\. 23 fra 1891/);assert.match(e,/ikke dokumentasjon på hvem som opprinnelig tegnet/);assert.match(e,/vinneren i 2014 var Kuben yrkesarena/);assert.match(e,/Åpning av uteparken og åpning av museet er forskjellige/);
});
