import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { validatePacket } from '../scripts/validate-place-description-production-v4_2.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const id='raknehaugen',file='data/places/historie/akershus/places_historie_akershus_batch1/raknehaugen.json',p=read(file),f=p.fagverk,r=read('data/runtime/place-open/'+id+'.json');
test('Raknehaugen retains anchor, genuine dated photographs and prior place-specific illustration',()=>{
 assert.deepEqual([p.lat,p.lon],[60.14694610454176,11.137238047964038]);assert.equal(p.imageMeta.creator,'Tommy Gildseth');assert.equal(p.imageMeta.license,'CC BY-SA 4.0');assert.equal(p.frontImageMeta.creator,'Anders Beer Wilse');assert.equal(p.frontImageMeta.date,'1939');assert.equal(p.frontImageMeta.license,'Public domain');
 assert.equal(sha(p.image),'44a51fbbd6c9ea74fa5d646467fae8f386544a16c29edc08b166e73eecae5ff9');assert.equal(sha(p.frontImage),'48832433c8ef850d3466a30c1647a3a9153a257a7f21f0196e612ae0bcb9df0a');const art=read('data/places/map-logos.json').approved.find(x=>x.placeId===id);assert.equal(art.src,'bilder/kart/steder/raknehaugen-v1.webp');assert.equal(sha(art.src),'7cb08f8c38415d635051bec9acb0462b653070379123a7f3b69369d5f902d7c9');
});
test('Full Fagverk and source snapshots agree with actual runtime',()=>{
 assert.equal(f.level,'full');assert.equal(f.status,'curated');assert.ok(f.article.join(' ').split(/\s+/).length>=950);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,7);
 assert.equal(read('data/fagverk/fagverk_registry.json').placeLinks[id].level,'full');assert.deepEqual(r.place.fagverk,f);
 for(const u of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===u&&x.label));
 const pf='data/places/production/raknehaugen.json',packet=read(pf);assert.deepEqual(packet.metadataSnapshot.externalLinks,p.externalLinks);
 const result=validatePacket({packet,place:p,packetFile:pf,now:new Date('2026-12-31T00:00:00Z')});assert.deepEqual(result.issues,[]);
});
test('Four prior and six new approved link-only sources are distinct and present',()=>{
 const ids=['raknehaugen_gustavsen_2026','raknehaugen_georadar_2026','raknehaugen_wilse_1939','raknehaugen_snl',...['niku_resultat','fagdebatt','sediment_2021','sediment_2022','klima_2023','forvaltningsplan'].map(x=>'lesespor_raknehaugen_'+x)];
 const all=read('data/runtime/lesespor-all.json');const rows=all.filter(x=>ids.includes(x.id));assert.equal(rows.length,10);assert.equal(new Set(rows.map(x=>x.url)).size,10);for(const row of rows){assert.equal(row.rights,'link_only');assert.equal(row.curation_status,'approved');assert.deepEqual(row.place_ids,[id]);assert.equal(r.lesespor.filter(x=>x.id===row.id).length,1);}
 const ctx=read('data/quiz/production_context/historie/'+id+'.json').source_files.target;assert.equal(ctx.sha256,sha(file));assert.equal(ctx.bytes,fs.statSync(file).size);
});
test('December field result and source-critical interpretation are explicit',()=>{
 const a=f.article.join(' ');assert.match(a,/28\. desember 2026/);assert.match(a,/14–15 overpløyde hauger/);assert.match(a,/ikke omtales som 14–15 helt nye gravfunn/);assert.match(a,/heller.*groper|snarere framstår som større groper/);assert.match(a,/daterer ikke skredet/);assert.match(a,/1290–1220 f\.Kr\./);assert.match(a,/kenotaf/);assert.match(a,/sørøstlige case-studien/);
});
