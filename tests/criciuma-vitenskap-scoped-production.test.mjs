import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { buildQuizProductionContext, loadProductionInputs, loadProductionTarget } from '../scripts/quiz-production-lib.mjs';
const ids=['criciuma_parque_astronomico','criciuma_satc','criciuma_unesc'];
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
test('only the three authorized Vitenskap targets have native production contexts, with 3×7 and canonical phases',async()=>{
  const loaded=await loadProductionInputs({categoryId:'vitenskap'});
  assert.deepEqual(Object.keys(loaded.manifestEntry.quizProduction.targets).sort(),[...ids].sort());
  for(const id of ids){
    const ctx=await buildQuizProductionContext({categoryId:'vitenskap',targetId:id});
    assert.equal(ctx.profile,'narrow_3x7');
    assert.deepEqual(ctx.set_plan.map(s=>[s.phase,s.planned_questions]),[['opening',7],['bridge',7],['final',7]]);
  }
  await assert.rejects(()=>loadProductionTarget({loaded,targetId:'universitetet_i_oslo_blindern'}),/mangler quizProduction.targets/);
});
test('ordinary QuizCard loaders admit exactly the scoped Vitenskap collections while preserving the old category manifest',async()=>{
  for (const p of ['js/ui/placeQuizCards.ts','js/ui/place-card-quizcards-patch.js','dist/web/place-card-quizcards-patch.js','js/ui/place-card.js']){
    const src=fs.readFileSync(p,'utf8');
    assert.match(src,/vitenskap\/criciuma-manifest\.json/,p);
    assert.doesNotMatch(src,/"(?:data\/quizcards\/)?vitenskap\/manifest\.json"/,p);
  }
  const collection=read('data/quizcards/vitenskap/criciuma-manifest.json');
  assert.deepEqual(collection.collections.sort(),ids.map(id=>id+'_quizcard_v1.json').sort());
  const dom=new JSDOM('<button id="pcFrontCardFlip"></button><div id="pcQuizCardContent" hidden></div>',{url:'https://history-go.test/',runScripts:'outside-only'});
  const w=dom.window; w.TEST_MODE=true;w.visited={};w.openPlaceCard=async()=>true;w.HG_I18N={t:(_k,f)=>f};
  const requests=[];
  w.DataHub={loadQuizCardsCollection:async p=>{requests.push(p);try{return read('data/quizcards/'+p)}catch{return null}}};
  w.eval(fs.readFileSync('js/ui/place-card-quizcards-patch.js','utf8'));
  for(const id of ids){
    await w.openPlaceCard({id,name:id,category:'vitenskap',physicalVisitDisabled:true});
    const content=w.document.getElementById('pcQuizCardContent');
    assert.equal(content.hidden,false,id);
    assert.equal(content.querySelectorAll('.pc-rendered-quiz-list > li').length,10,id);
  }
  assert.ok(requests.includes('vitenskap/criciuma-manifest.json'));
  assert.ok(!requests.includes('vitenskap/manifest.json'));
  assert.deepEqual(Object.keys(w.visited),[]);
  dom.window.close();
});
