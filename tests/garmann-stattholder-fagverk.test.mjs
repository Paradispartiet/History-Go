import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p));const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const base='data/places/historie/oslo/places_historie_oslo_oppdag_kvadraturen_batch_02/';
const rows={
 garmanngarden:{coords:[59.90905001695339,10.744756995654964],no:'7',creator:'Bjørn Erik Pedersen',license:'CC BY 3.0',n:6,words:408,hashes:['93b22139a9557cd4d5a016040ff6adcb78b270b4f9853c29f2e076a60c4be2fa','b3d18512ebb8cc68d732e58d76f3400bcbb238b66b01fdef70acdfae955beef3','da5c74e8680c0a5b7796557a583be3d9ccf1db2a29a8e90ed42c49d56f5f94c5','bf10751d876efa6060784e1286f8b940f7c4bb4077410b9961e79aa981bff4c2']},
 stattholdergarden:{coords:[59.909372909195,10.74343267394393],no:'11',creator:'Mahlum',license:'Public domain',n:4,words:401,hashes:['a3c085f798bde9d3c8bf3d9f358de45c31d6faa655f15ec1bc7415befd760af5','4e35d0ad171ace417419adad0ba080ae0aab91aa327541dcaf7f4b9313629700','27702e872e948c700c0b1bc4f3f780d1f6c5b736b683336ad51b07ccc63c8c21','d9d77e45417e38953a4308ff3390bda2b8635a718b9bc0eac8e162324ce2584b']}
};
for(const [id,x] of Object.entries(rows)){
 const file=base+id+'.json',p=j(file),f=p.fagverk,r=j('data/runtime/place-open/'+id+'.json');
 test(id+': exact identity, documentary photo and map art',()=>{
  assert.deepEqual([p.lat,p.lon],x.coords);assert.equal(String(p.address.number),x.no);
  assert.equal(p.imageMeta.creator,x.creator);assert.equal(p.imageMeta.license,x.license);assert.equal(p.frontImageMeta.sourcePage,p.imageMeta.sourcePage);
  const art=j('data/places/map-logos.json').approved.find(y=>y.placeId===id);
  assert.deepEqual([p.heroImage,p.frontImage,p.cardImage,art.src].map(sha),x.hashes);
 });
 test(id+': curated article, source links, registry and generated context',()=>{
  assert.equal(f.level,'full');assert.ok(f.article.join(' ').split(/\s+/).length>=x.words);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);
  assert.deepEqual(r.place.fagverk,f);assert.equal(j('data/fagverk/fagverk_registry.json').placeLinks[id].level,'full');
  for(const url of f.source_urls)assert.ok(p.externalLinks.some(y=>y.url===url&&y.label),url);
  const ctx=j('data/quiz/production_context/historie/'+id+'.json').source_files.target;assert.equal(ctx.sha256,sha(file));assert.equal(ctx.bytes,fs.statSync(file).size);
 });
 test(id+': new link-only Lesespor unique in canonical and runtime',()=>{
  const a=j('data/runtime/lesespor-all.json').filter(y=>y.id.startsWith('lesespor_'+id+'_'));assert.equal(a.length,x.n);assert.equal(new Set(a.map(y=>y.url)).size,x.n);
  for(const y of a){assert.equal(y.rights,'link_only');assert.equal(y.curation_status,'approved');assert.ok(y.place_ids.includes(id));assert.equal(r.lesespor.filter(z=>z.id===y.id).length,1);}
 });
}
test('Source tensions preserved without equating dates or places',()=>{
 const g=j(base+'garmanngarden.json').fagverk.article.join(' '),s=j(base+'stattholdergarden.json').fagverk.article.join(' ');
 assert.match(g,/1625–1630.*1622/);assert.match(g,/1807.*1811/);assert.match(g,/1923/);assert.match(g,/1837.*1843.*1866.*1963/);
 assert.match(s,/1916.*1912/);assert.match(s,/ikke fast i landet etter 1679/);assert.match(s,/Bankplassen.*1957.*1994/);
});
