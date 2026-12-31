import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {validatePacket} from '../scripts/validate-place-description-production-v4_2.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const entries=[
{id:'sagene_skole',category:'historie',file:'data/places/historie/oslo/places_historie/sagene_skole.json',coords:[59.93078969319966,10.75928429201007],creator:'Bjoertvedt',license:'CC BY-SA 4.0',art:'sagene_skole.webp',pins:['912490c5b8b8035f1becb8b1b5ecb2e4eefc44e9e2f7afe326b4eae30b2f73d6','7d8850676d2e9a5335d85ce1f2aedb6d11c61a1a874131691abd373e117ef5f1','822bfacbf3b3375af9517e8b1e1150a2f1e17ba8d4e813827c13c68860de647a'],words:600,newIds:['historie','byleksikon','vesle_sagene','kulturmiljo','skoleplan','ungdomstrinn','foto_2018']},
{id:'christiania_seildugsfabrik',category:'naeringsliv',file:'data/places/naeringsliv/oslo/places_naeringsliv/christiania_seildugsfabrik.json',coords:[59.9253444010033,10.75475549771365],creator:'Leonhard Lenz',license:'CC0',art:'christiania_seildugsfabrik-v1.webp',pins:['ce8d490a1d61ae0f361effdfb6c2b1cd8f962d70691e3dbf9808de2e0b300b7c','6080e58eef2862c1c8c533432883f4237c3bfe28f0dd7d7c23ad63353e04a31b','5e38d176cf7d3c09555ed9250405c9c881f2616650ad14cfcd89861d570035e8'],words:590,newIds:['byleksikon','vevstoler','jubileum_2016','jubileum_2026','samlokalisering','foto_2022']}
];
for(const e of entries){
 const p=read(e.file),f=p.fagverk,r=read('data/runtime/place-open/'+e.id+'.json');
 test(e.id+' preserves exact media and coordinates, shared original shown as two crops',()=>{
  assert.deepEqual([p.lat,p.lon],e.coords);assert.equal(p.imageMeta.creator,e.creator);assert.equal(p.frontImageMeta.creator,e.creator);assert.equal(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);assert.equal(p.imageMeta.license,e.license);assert.equal(p.frontImageMeta.license,e.license);assert.equal(sha(p.image),e.pins[0]);assert.equal(sha(p.frontImage),e.pins[1]);const art=read('data/places/map-logos.json').approved.find(x=>x.placeId===e.id);assert.equal(art.src,'bilder/kart/steder/'+e.art);assert.equal(sha(art.src),e.pins[2]);
 });
 test(e.id+' full Fagverk and canonical description contracts',()=>{
  assert.equal(f.level,'full');assert.ok(f.article.join(' ').split(/\s+/).length>=e.words);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,3);assert.equal(read('data/fagverk/fagverk_registry.json').placeLinks[e.id].level,'full');assert.deepEqual(r.place.fagverk,f);for(const u of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===u&&x.label),u);
  const packetFile='data/places/production/'+e.id+'.json',packet=read(packetFile);assert.deepEqual(validatePacket({packet,place:p,packetFile}).issues,[]);
  const idx=read('data/places/places_index.json').find(x=>x.id===e.id);assert.deepEqual([idx.lat,idx.lon,idx.desc],[p.lat,p.lon,p.desc]);
 });
 test(e.id+' new Lesespor are distinct native link-only evidence; existing quiz context pin is exact',()=>{
  const ids=e.newIds.map(x=>'lesespor_'+e.id+'_'+x);const rows=read('data/runtime/lesespor-all.json').filter(x=>ids.includes(x.id));assert.equal(rows.length,ids.length);assert.equal(new Set(rows.map(x=>x.url)).size,ids.length);
  for(const row of rows){assert.equal(row.rights,'link_only');assert.equal(row.curation_status,'approved');assert.ok(row.place_ids.includes(e.id));assert.equal(r.lesespor.filter(x=>x.id===row.id).length,1);}
  const ctxPath='data/quiz/production_context/'+e.category+'/'+e.id+'.json';if(e.id==='sagene_skole'){const ctx=read(ctxPath).source_files.target;assert.equal(ctx.sha256,sha(e.file));assert.equal(ctx.bytes,fs.statSync(e.file).size);}else assert.ok(!fs.existsSync(ctxPath));
 });
}
test('Source-critical timeline, future decision and corrections are explicit',()=>{
 let p=read(entries[0].file),a=p.fagverk.article.join(' ');assert.match(a,/1741.*1861/);assert.match(a,/1948.*1951/);assert.match(a,/1982.*1993/);assert.match(a,/17\. desember 2025.*2027.*Bentsebrua skole/);assert.match(a,/ikke belegg for å fastslå nøyaktig elevtall/);
 p=read(entries[1].file);a=p.fagverk.article.join(' ');assert.match(a,/fusjonen i 1960.*flyttet ut fra Fossveien.*1976/);assert.match(a,/ikke automatisk dateres helt fram til 1976/);assert.match(a,/1996.*2003/);assert.match(p.desc,/produksjonen flyttet ut etter fusjonen i 1960; AS Fortex ble nedlagt i 1976/);assert.match(p.popupDesc,/Produksjonen ble flyttet ut fra Fossveien etter fusjonen; AS Fortex ble nedlagt i 1976/);assert.ok(p.popupDesc.split(/\s+/).length>=300);
});
