import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const entries=[
{id:'trefoldighetskirken',category:'religion',file:'data/places/religion/oslo/trefoldighetskirken/trefoldighetskirken.json',coords:[59.91672903151453,10.744766562559661],creator:'Bjørn Erik Pedersen',license:'CC BY-SA 3.0',pins:['1563992a974a4f53d60bc3fa537cee428ebc597867eb55bbda95efa95567e405','e67d3199455d1e9a361a459a24f1f669d6e35c740bf754fe912251932945bbc1','6f3809ad81f79ad139c27556dff7e8b10510a77eb2597228ba54ded319803240'],words:500,newIds:['scene_2026','grunnmur_2026','samfunnsoppdrag','foto_2007','open_house_2021'],oldIds:['lesespor_trefoldighetskirken_offisiell','lesespor_trefoldighetskirken_byleksikon','lesespor_trefoldighetskirken_alexis'],traces:4},
{id:'gamle_deichman',category:'litteratur',file:'data/places/litteratur/oslo/places_litteratur/gamle_deichman.json',coords:[59.91655515223004,10.74636730347388],creator:'Mahlum',license:'Public domain',pins:['b3daebf63ef0d2f62d15eec4e96cdf43ccf0795b347ee94f2830481a03bfc203','9d4df851c4ced82caabd86b8b32a692a4d19aed73ab2ce42008a82ad530973dd','f7731b47b4ce35ef89b40a29bd3e3533fd00bf75e4ce2d7a7c83946d03ff9bbf'],words:540,newIds:['eventyrrom','fotografiska','direktor','salg','foto_2008'],oldIds:['lesespor_gamle_deichman_historie','lesespor_gamle_deichman_arkitektur','lesespor_gamle_deichman_freske','lesespor_gamle_deichman_transformasjon'],traces:5}
];
for(const e of entries){
 const p=read(e.file),f=p.fagverk,r=read('data/runtime/place-open/'+e.id+'.json');
 test(e.id+' preserves map anchor, source attribution and exact existing media',()=>{
  assert.deepEqual([p.lat,p.lon],e.coords);assert.equal(p.imageMeta.creator,e.creator);assert.equal(p.frontImageMeta.creator,e.creator);
  assert.equal(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);assert.equal(p.imageMeta.license,e.license);assert.equal(p.frontImageMeta.license,e.license);
  assert.equal(sha(p.image),e.pins[0]);assert.equal(sha(p.frontImage),e.pins[1]);
  const art=read('data/places/map-logos.json').approved.find(x=>x.placeId===e.id);assert.equal(art.src,'bilder/kart/steder/'+e.id+'-v1.webp');assert.equal(sha(art.src),e.pins[2]);
 });
 test(e.id+' full native Fagverk and bound source links',()=>{
  assert.equal(f.level,'full');assert.equal(f.status,'curated');assert.ok(f.article.join(' ').split(/\s+/).length>=e.words);
  assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,e.traces);
  assert.equal(read('data/fagverk/fagverk_registry.json').placeLinks[e.id].level,'full');assert.deepEqual(r.place.fagverk,f);
  for(const u of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===u&&x.label),u);
 });
 test(e.id+' ten new and preserved existing Lesespor use genuine runtime; target hash matches',()=>{
  const ids=[...e.oldIds,...e.newIds.map(x=>'lesespor_'+e.id+'_'+x)];
  const all=read('data/runtime/lesespor-all.json');const rows=all.filter(x=>ids.includes(x.id));assert.equal(rows.length,ids.length);assert.equal(new Set(rows.map(x=>x.url)).size,ids.length);
  for(const row of rows){assert.equal(row.rights,'link_only');assert.ok(row.place_ids.includes(e.id));assert.equal(r.lesespor.filter(x=>x.id===row.id).length,1);if(!e.oldIds.includes(row.id))assert.equal(row.curation_status,'approved');}
  const ctxPath='data/quiz/production_context/'+e.category+'/'+e.id+'.json';
  if(e.id==='trefoldighetskirken'){const ctx=read(ctxPath).source_files.target;assert.equal(ctx.sha256,sha(e.file));assert.equal(ctx.bytes,fs.statSync(e.file).size);}else assert.ok(!fs.existsSync(ctxPath));
 });
}
test('Dated project statuses and photographic limitations',()=>{
 let a=read(entries[0].file).fagverk.article.join(' ');assert.match(a,/59 millioner kroner.*ikke et samlet prosjektbudsjett/);assert.match(a,/8\. desember 2026.*ikke ordinær, permanent gjenåpning.*desember 2027/);assert.match(a,/ulike årstall.*dåpsengel/);
 a=read(entries[1].file).fagverk.article.join(' ');assert.match(a,/2027 som forventet åpning.*2028/);assert.match(a,/10\. februar 2008/);assert.match(a,/Eventyrrommet.*ikke en allerede etablert bar/);assert.match(a,/ikke grunnlag for å beskrive de to som samme samling/);
});
