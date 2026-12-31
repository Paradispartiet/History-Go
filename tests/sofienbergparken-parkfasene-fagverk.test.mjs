import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p)),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const id='sofienbergparken',p=j('data/places/by/oslo/sofienbergparken.json'),r=j('data/runtime/place-open/'+id+'.json'),f=p.fagverk;
test('Parkens etapper, separat gravlund og kildegrensene',()=>{
  assert.equal(f.level,'full');assert.equal(j('data/fagverk/fagverk_registry.json').placeLinks[id].level,'full');
  assert.ok(f.article.join(' ').split(/\s+/).length>=440);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);
  const a=f.article.join(' ');assert.match(a,/1857.*1858.*1918.*1920.*1931.*1972/);assert.match(a,/vest for Rathkes gate.*øst for gaten/);
  assert.match(a,/1869.*1885.*1917.*2022/);assert.match(a,/ikke en fredning av hele parken/);assert.match(a,/ikke nødvendigvis datoen da den siste graven ble fjernet/);
  assert.match(p.popupDesc,/vestlige delen.*1920.*1931.*1972/);
  assert.deepEqual(r.place.fagverk,f);assert.equal(r.place.popupDesc,p.popupDesc);
  for(const u of f.source_urls) assert.ok(p.externalLinks.some(x=>x.url===u));
  assert.equal(r.lesespor.length,8);assert.equal(new Set(r.lesespor.map(x=>x.url)).size,8);
});
test('Ordrett quiz/quizkort/Knowledge-paritet for tre korrigerte oppgaver',()=>{
  const q=j('data/quiz/by/sofienbergparken_sets.json'),a=q.sets.flatMap(s=>s.questions),brief=j('data/quiz/production_briefs/by/sofienbergparken.json'),units=j('data/knowledge/knowledge_units.generated.json').units;
  for(const n of [5,8,15]){
    const x=a.find(x=>x.id==='sofienbergparken_quiz_'+n),b=brief.claims.find(y=>y.claim_id===x.claim_id),u=units.find(y=>y.knowledge_unit_id===x.primary_knowledge_unit_id);
    assert.equal(x.claim_basis,b.statement);assert.deepEqual(x.source,b.source_ids);assert.equal(u.canonical_claim,x.knowledge);assert.equal(u.title,x.question);
    assert.equal(x.options[x.answerIndex],x.answer);assert.equal(q.sources.park_history,'https://oslobyleksikon.no/side/Sofienbergparken');
  }
  const a8=a.find(x=>x.id==='sofienbergparken_quiz_8');assert.match(a8.question,/omformingen.*fullført/);assert.equal(a8.answer,'1972');
  assert.equal(a.length,35);
});
test('Tre eksisterende bilde- og kartfiler og koordinater består',()=>{
  assert.deepEqual([p.lat,p.lon,p.r],[59.9232203,10.7637958,220]);
  const art=j('data/places/map-logos.json').approved.find(x=>x.placeId===id).src;
  assert.deepEqual([p.image,p.frontImage,art].map(sha),['2f832ea6d77f64b6c7584c8c8e2626f06aca810d661e932ab1e37f7ed8dbba2c','ac13b877bc4455e348290d272d10600edfcdfc7071f9f83c70839334dbca3eb4','c700e0de74174f73a87d3ef34e0294a1c93fa3fb16c7d214ff2d5c3823509ee7']);
});
