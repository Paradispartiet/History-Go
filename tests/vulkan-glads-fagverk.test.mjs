import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p)),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const reg=j('data/fagverk/fagverk_registry.json').placeLinks;
const rows={
 vulkan_industriomrade:{coords:[59.922646873289004,10.751204856903922],count:5,words:418,creator:'Leonhard Lenz',sha:['152174d2dac386a65445b80553ee6d31ccc7814784608cbaa8448231a67c5c1b','0e949591371ddee0973ca723fbd567c711e19a3bd3381d231a343b72988e7e58','8233ec644afdcb7f84cdc3a313cf9a141829e1bba09c881126baee56bd904b87']},
 glads_molle:{coords:[59.931850362845985,10.757873019733754],count:4,words:469,creator:'Bjoertvedt',sha:['fcb0efb1326213a1ca1f6aa93dceaf9f43404005ba71e41411a09a250470e98d','8ffeaf908be7d7447ac140916075347b95071efb532a5135704a0025db2b4fc7','3962f80089d4e3133fa963e3f3747dd8ac83a204e6802cfcad22867be844dbc3']}
};
for(const [id,x] of Object.entries(rows)){
 const p=j('data/'+reg[id].sourceFile),r=j('data/runtime/place-open/'+id+'.json'),f=p.fagverk;
 test(id+' existing documentary crops and approved art are unchanged',()=>{
  assert.deepEqual([p.lat,p.lon],x.coords);assert.equal(p.imageMeta.creator,x.creator);assert.equal(p.frontImageMeta.creator,x.creator);
  assert.equal(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);
  const art=j('data/places/map-logos.json').approved.find(i=>i.placeId===id).src;
  assert.deepEqual([p.image,p.frontImage,art].map(sha),x.sha);
 });
 test(id+' full source-linked Fagverk and runtime parity',()=>{
  assert.equal(f.level,'full');assert.equal(reg[id].level,'full');assert.ok(f.article.join(' ').split(/\s+/).length>=x.words);
  assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);
  assert.deepEqual(r.place.fagverk,f);for(const u of f.source_urls)assert.ok(p.externalLinks.some(i=>i.url===u));
 });
 test(id+' distinct Lesespor and existing QuizCard identity',()=>{
  const a=j('data/runtime/lesespor-all.json').filter(i=>i.place_ids.includes(id));assert.equal(a.length,x.count);assert.equal(new Set(a.map(i=>i.url)).size,x.count);
  for(const i of a){assert.equal(i.rights,'link_only');assert.equal(r.lesespor.filter(y=>y.id===i.id).length,1);}
 });
}
test('Industrial production, changing ownership, building phases and separate historical sites',()=>{
 const v=j('data/'+reg.vulkan_industriomrade.sourceFile).fagverk.article.join(' '),g=j('data/'+reg.glads_molle.sourceFile).fagverk.article.join(' ');
 assert.match(v,/1873.*1874.*1876.*1883.*1884.*1897/);assert.match(v,/1886.*1908.*1936.*1968.*2004.*2014.*2012/);
 assert.match(g,/1736.*1696.*1748.*1798.*1819.*1870.*1880.*1783.*1873/);
 assert.match(g,/1958.*1992.*1967/);assert.match(g,/separat bygning, ikke selve mølla/);
});
