import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p));const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const reg=j('data/fagverk/fagverk_registry.json').placeLinks;
const rows={ankerbrua:{coords:[59.9182571,10.7562989],words:406,creator:'Mahlum',license:'Public domain',local:['96adcda699a5b8830bca0c99b53f6d340da23e827591dbfc9ca70af3299ff40f','319731e0f50ef6e6da9296ec0476305b4288f29ccc4a66c4deac2891d4e4563b','36719411d84d5b7885d61e3006d2f1b0225c5393fb3493ba5d0f2fe500805c66','a511081f087e55409c893cba03b6ff36501f9af40b5d64957d6f21c3369b2187']},olaf_ryes_plass:{coords:[59.9231,10.7589],words:412,creator:'Helge Høifødt',license:'CC BY-SA 3.0',local:['b6c783c23733d0816da38b1c04d7039020f87110dd703b13a4dc9da1deb80cfe','d46c0dddf0b3320b115e11e7ee6cb6524ca1ddccb1d7f6c7f343fd9ce04d876b']}};
for(const [id,x] of Object.entries(rows)){
 const path='data/'+reg[id].sourceFile,p=j(path),f=p.fagverk,r=j('data/runtime/place-open/'+id+'.json');
 test(id+' coordinates, existing documentary photos/art and distinct representations',()=>{
  assert.deepEqual([p.lat,p.lon],x.coords);assert.equal(p.frontImageMeta.creator,x.creator);assert.equal(p.frontImageMeta.license,x.license);
  const art=j('data/places/map-logos.json').approved.find(y=>y.placeId===id).src;
  if(id==='ankerbrua'){assert.equal(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);assert.deepEqual([p.image,p.frontImage,p.cardImage,art].map(sha),x.local);}
  else{assert.equal(p.image,'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/Olaf_Ryes_plass_sommer.JPG/1280px-Olaf_Ryes_plass_sommer.JPG');assert.deepEqual([p.frontImage,art].map(sha),x.local);}
 });
 test(id+' full Fagverk with source parity, exact runtime and production context',()=>{
  assert.equal(f.level,'full');assert.equal(reg[id].level,'full');assert.ok(f.article.join(' ').split(/\s+/).length>=x.words);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);
  assert.deepEqual(r.place.fagverk,f);for(const u of f.source_urls)assert.ok(p.externalLinks.some(y=>y.url===u));
  const ctx=j('data/quiz/production_context/by/'+id+'.json').source_files.target;assert.equal(ctx.sha256,sha(path));assert.equal(ctx.bytes,fs.statSync(path).size);
 });
 test(id+' seven distinct links (three retained, four new) in runtime',()=>{
  const a=j('data/runtime/lesespor-all.json').filter(y=>y.place_ids.includes(id));assert.equal(a.length,7);assert.equal(new Set(a.map(y=>y.url)).size,7);
  for(const y of a){assert.equal(y.rights,y.id==='lesespor_olaf_ryes_plass_oslobilder_1903'?'cc_3_0':'link_only');assert.equal(r.lesespor.filter(z=>z.id===y.id).length,1);}
 });
}
test('Bridge chronology and named figures, and the square identity remain distinct',()=>{
 const a=j('data/'+reg.ankerbrua.sourceFile).fagverk.article.join(' '),o=j('data/'+reg.olaf_ryes_plass.sourceFile).fagverk.article.join(' ');
 assert.match(a,/1874–1876.*1926/);assert.match(a,/1933.*1933–1936.*1937/);assert.match(a,/Tyrihans.*Veslefrikk/);assert.match(a,/2023.*2008/);
 assert.match(o,/1863.*1890/);assert.match(o,/1849.*1848/);assert.match(o,/1892.*1927.*2009/);assert.match(o,/1907/);
});
