import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const all=read('data/runtime/lesespor-all.json');
const index=read('data/places/places_index.json');
const registry=read('data/fagverk/fagverk_registry.json').placeLinks;
const gold=read('data/places/map-logos.json').approved;
const specs=[
 {id:'christiania_torv',file:'data/places/by/oslo/places/christiania_torv.json',region:'data/lesespor/oslo/lesespor_oslo_by.json',lat:59.9102351,lon:10.7395879,type:'square',cat:'by',old:['lesespor_christiania_torv_torg_001','lesespor_christiania_torv_arkitektur_001','lesespor_christiania_torv_johanneskirken_001','lesespor_christiania_torv_wilse_001'],new:['markedshistorie','stortorvet','arkitekturpris'],front:'7f70bf40fd40c1e048155d64b35af413cdd2152341940c2440bb189267cd36fa',art:'97d4e6987c49959c993276c91372351ddf1cc5becd10379abb3f12b7841712d9',hero:'667ebdf1af4d831d2cfa6200b12b8737f8471fdb737cf490a198fcedf173d6f1'},
 {id:'kulturkirken_jakob_litteratur',file:'data/places/musikk/oslo/places_musikk/kulturkirken_jakob_litteratur.json',region:'data/lesespor/oslo/lesespor_oslo_musikk.json',lat:59.9180329772343,lon:10.754119014784367,type:'building',cat:'musikk',old:['lesespor_kulturkirken_jakob_historie_001','lesespor_kulturkirken_jakob_byleksikon_002','lesespor_kulturkirken_jakob_vartoslo_003'],new:['kirkerom','krypten','utstillinger'],front:'37e8c76cc36ce657b7ba5ccc293e5a9b7d21bc4f5a32d4e1196b7f9cfe10b79f',art:'cf5dfd1734085117989139a960cf5bd50116e316c1d2ec84bf174a1577a8f06b',hero:'d8b7eb8678b027ed9ed29fe2aa2341a5e34a973848c94e8c810ccaf9fa8d73f6'}];
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
for(const s of specs) test(s.id+' identity, full Fagverk, preserved photos and sources',()=>{
 const p=read(s.file), ix=index.find(x=>x.id===s.id), open=read('data/runtime/place-open/'+s.id+'.json');
 for(const x of [p,ix,open.place]){assert.equal(x.id,s.id);assert.equal(x.lat,s.lat);assert.equal(x.lon,s.lon);assert.equal(x.category,s.cat);}
 assert.equal(p.locatorType,s.type);assert.equal(p.fagverk.level,'full');assert.equal(registry[s.id].level,'full');assert.equal(p.fagverk.status,'curated');assert.ok(p.fagverk.article.join(' ').split(/\s+/u).length>=400);assert.equal(p.fagverk.lenses.length,5);assert.equal(p.fagverk.guiding_questions.length,6);assert.ok(p.fagverk.observable_traces.length>=3);assert.ok(p.fagverk.source_urls.every(u=>p.externalLinks.some(x=>x.url===u)));
 const ids=[...s.old,...s.new.map(x=>'lesespor_'+s.id+'_'+x+'_20261230')];const region=read(s.region).items.filter(x=>x.place_ids?.includes(s.id));assert.deepEqual(region.map(x=>x.id),ids);assert.deepEqual(all.filter(x=>x.place_ids?.includes(s.id)).map(x=>x.id),ids);assert.deepEqual(open.lesespor.map(x=>x.id),ids);assert.ok(region.slice(s.old.length).every(x=>x.rights==='link_only'&&x.access==='open'));
 assert.match(s.hero,/^[a-f0-9]{64}$/);assert.equal(p.imageMeta.assetSha256,s.hero);assert.match(p.imageMeta.sourceSha256,/^[a-f0-9]{64}$/);assert.notEqual(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);assert.equal(sha(p.frontImage),s.front);assert.equal(sha(gold.find(x=>x.placeId===s.id).src),s.art);assert.deepEqual(open.place.fagverk,p.fagverk);assert.equal(open.place.image,p.image);assert.equal(open.place.frontImage,p.frontImage);
});
test('New historical arguments distinguish event dates and image evidence',()=>{
 const t=read(specs[0].file),j=read(specs[1].file);const a=t.fagverk.article.join(' '),b=j.fagverk.article.join(' ');assert.match(a,/1686.*1697/);assert.match(a,/1736/);assert.match(a,/Gulbransens.*1997.*2003/);assert.match(a,/kan ikke dokumentere et bokstavelig hanskekast/);assert.match(b,/1985.*1986|1985.*året etter/);assert.match(b,/1992.*2000/);assert.match(b,/ikke mulig å utlede etterklangstid eller lydkvalitet/);assert.match(b,/1880–81/);assert.equal(j.frontImageMeta.photoDate,'2024-05-04');assert.deepEqual(j.secondaryBadgeIds,['kunst']);
});
