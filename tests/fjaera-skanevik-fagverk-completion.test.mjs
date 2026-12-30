import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const region=read('data/lesespor/etne/lesespor_etne_historie.json').items, all=read('data/runtime/lesespor-all.json'), index=read('data/places/places_index.json'), gold=read('data/places/map-logos.json').approved, registry=read('data/fagverk/fagverk_registry.json').placeLinks;
const shared=['lesespor_etne_eckhoff_20261230','lesespor_etne_kyrkjelandskap_20261230'];
const specs=[
 ['fjaera_kapell',59.87535812729994,6.38802246531671,'building',['lesespor_etne_kulturmiljoplan_001','lesespor_fjaera_kapell_001','lesespor_fjaera_kyrkjegard_001','lesespor_fjaera_kyrkjegard_002','lesespor_fjaera_kyrkjeposten_2025_001'],5,500,'e0fce6f3592f156ffed1a8bc46e48c61c42ffbb1a9e74dfa9db63a6603caabe8'],
 ['skanevik_kyrkjestad',59.73174442118671,5.939519190060572,'historic_site',['lesespor_etne_kulturmiljoplan_001','lesespor_skanevik_kyrkjestad_001','lesespor_skanevik_kyrkjestad_002','lesespor_skanevik_kyrkjestad_003','lesespor_skanevik_stadanalyse_001'],5,750,'e3ecc31eeb85c5f8de5cbfb611041bc00ce86286e5c32372c55f4848019fb6ad']];
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
for(const [id,lat,lon,type,old,lenses,words,art] of specs)test(id+' full Fagverk and independent heritage sources',()=>{
 const p=read('data/places/historie/vestland/etne/'+id+'.json'),o=read('data/runtime/place-open/'+id+'.json'),i=index.find(x=>x.id===id),pr=read('data/places/production/'+id+'.json');
 for(const x of [p,o.place,i]){assert.equal(x.id,id);assert.equal(x.lat,lat);assert.equal(x.lon,lon);assert.equal(x.category,x===i?'religion':'historie');}
 assert.equal(p.locatorType,type);assert.equal(p.fagverk.level,'full');assert.equal(registry[id].level,'full');assert.equal(p.fagverk.lenses.length,lenses);assert.equal(p.fagverk.guiding_questions.length,6);assert.ok(p.fagverk.article.join(' ').split(/\s+/u).length>=words);assert.ok(p.fagverk.source_urls.every(u=>p.externalLinks.some(x=>x.url===u)));assert.deepEqual(p.externalLinks,pr.metadataSnapshot.externalLinks);
 const ids=[...old,...shared];assert.deepEqual(region.filter(x=>x.place_ids?.includes(id)).map(x=>x.id),ids);assert.deepEqual(all.filter(x=>x.place_ids?.includes(id)).map(x=>x.id),ids);assert.deepEqual(o.lesespor.map(x=>x.id),ids);assert.deepEqual(o.place.fagverk,p.fagverk);
 assert.notEqual(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);assert.equal(sha(p.image),p.imageMeta.assetSha256);assert.equal(sha(p.frontImage),p.frontImageMeta.assetSha256);assert.equal(sha(gold.find(x=>x.placeId===id).src),art);assert.equal(p.imageMeta.historicalOnly,true);
});
test('Shared sources registered once, and plan/architect claim boundaries explicit',()=>{
 for(const id of shared){assert.equal(all.filter(x=>x.id===id).length,1);const x=all.find(x=>x.id===id);assert.deepEqual(x.place_ids,['fjaera_kapell','skanevik_kyrkjestad']);assert.equal(x.rights,'link_only');}
 const a=read('data/places/historie/vestland/etne/fjaera_kapell.json'),b=read('data/places/historie/vestland/etne/skanevik_kyrkjestad.json');const f=a.fagverk.article.join(' '),s=b.fagverk.article.join(' ');assert.match(f,/2,9 dekar/);assert.match(f,/ikkje dokumentasjon av gjennomført utviding/);assert.match(f,/same tid.*ulik grunnplan/);assert.match(s,/1680-talet.*gåver.*arbeidsdeling/);assert.match(s,/Same arkitekt tyder ikkje identiske teikningar/);assert.equal(a.imageMeta.date,'1920–1970');assert.match(b.imageMeta.date,/Før 1900/);
});
