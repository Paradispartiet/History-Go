import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const entries=[
 {id:'telegrafbygningen',file:'data/places/naeringsliv/oslo/places_naeringsliv/telegrafbygningen.json',coords:[59.91128055555556,10.742319444444444],creator:'Helge Høifødt',pins:['ab6ada03a765e9fa0a5aa555a5d27b36edc1937a8c1a57069294261994003298','3ca64b132f2f56e0eda12fd0f1236c5d02cba51f601972c7a3534bb41da9f9be','eb7063d3920438ee7646bb9ed4ccf3b68ea4cd2e960df630871c0c9df411ca43'],words:620,newIds:['ombruk','tilgjengelighet','byleksikon','frogner_7a','foto'],oldIds:[]},
 {id:'borsen_oslo',file:'data/places/naeringsliv/oslo/places_naeringsliv_oslo_oppdag_kvadraturen_batch_01/borsen_oslo.json',coords:[59.90904377343142,10.747939911610652],creator:'Wolfmann',pins:['1fee2bf6b1cc53e6a294e23be13e7355c23066f932b7ef06e37659e7ba5546ef','f544f441e131402ea942e4409d29a25e7adae69ad7209eb015328c7e697540f1','833edcf59e8d5b4807b287b8680504a3c3ad90e3fe4aee1f41acffec03c6d0b7'],words:610,newIds:['snl','oppkjop','optiq','arsrapport_2024','tilsynsregister','vedtak_1999','optiq_tillatelse'],oldIds:['lesespor_borsen_byleksikon','lesespor_borsen_oppdag','lesespor_borsen_lokalhistorie','lesespor_borsen_euronext','lesespor_borsen_historisk_foto']}
];
for(const e of entries){
 const p=read(e.file),f=p.fagverk,r=read('data/runtime/place-open/'+e.id+'.json');
 test(e.id+' preserves anchors, honest same-source image pair and approved map art',()=>{
  assert.deepEqual([p.lat,p.lon],e.coords);assert.equal(p.imageMeta.creator,e.creator);assert.equal(p.frontImageMeta.creator,e.creator);assert.equal(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);assert.equal(p.imageMeta.license,'CC BY-SA 4.0');assert.equal(p.frontImageMeta.license,'CC BY-SA 4.0');assert.equal(sha(p.image),e.pins[0]);assert.equal(sha(p.frontImage),e.pins[1]);
  const art=read('data/places/map-logos.json').approved.find(x=>x.placeId===e.id);assert.equal(art.src,'bilder/kart/steder/'+e.id+'-v1.webp');assert.equal(sha(art.src),e.pins[2]);
 });
 test(e.id+' full scholarly unit uses native runtime',()=>{
  assert.equal(f.level,'full');assert.equal(f.status,'curated');assert.ok(f.article.join(' ').split(/\s+/).length>=e.words);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);
  assert.equal(read('data/fagverk/fagverk_registry.json').placeLinks[e.id].level,'full');assert.deepEqual(r.place.fagverk,f);
  for(const u of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===u&&x.label));
 });
 test(e.id+' dated, distinct approved link-only Lesespor and context target hash',()=>{
  const ids=[...e.oldIds,...e.newIds.map(x=>'lesespor_'+e.id+'_'+x)];const all=read('data/runtime/lesespor-all.json');const rows=all.filter(x=>ids.includes(x.id));assert.equal(rows.length,ids.length);assert.equal(new Set(rows.map(x=>x.url)).size,ids.length);for(const row of rows){assert.equal(row.rights,row.id==='lesespor_borsen_historisk_foto'?'public_domain':'link_only');assert.equal(row.curation_status,'approved');assert.ok(row.place_ids.includes(e.id));assert.equal(r.lesespor.filter(x=>x.id===row.id).length,1);}
  const ctx=read('data/quiz/production_context/naeringsliv/'+e.id+'.json').source_files.target;assert.equal(ctx.sha256,sha(e.file));assert.equal(ctx.bytes,fs.statSync(e.file).size);
 });
}
test('Timeline and interpretation boundaries in Oslo infrastructure',()=>{
 let a=read(entries[0].file).fagverk.article.join(' ');assert.match(a,/Frognersentralen.*1921–1980/);assert.match(a,/ikke et bevis for at den samme 7A-sentralen sto i Kongens gate 21/);assert.match(a,/2021.*2020/);assert.match(a,/regulert til bevaring, ikke som den fredede telegrafbygningen i Bergen/);assert.match(a,/samme fotografiet/);
 a=read(entries[1].file).fagverk.article.join(' ');assert.match(a,/15\. april 1819/);assert.match(a,/13 obligasjoner og 23 aksjer/);assert.match(a,/1988.*1999/);assert.match(a,/2\. desember 2020.*30\. november/);assert.match(a,/planlagt overgang 9\. november/);assert.match(a,/kan ikke garantere/);assert.match(a,/utsnitt av Wolfmanns foto/);
});
