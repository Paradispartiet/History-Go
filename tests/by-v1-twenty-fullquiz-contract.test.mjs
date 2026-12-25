import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=(file)=>JSON.parse(fs.readFileSync(file,'utf8'));
const ids=[
 'akrobaten_gangbro','frogner','grorud','holmlia','losaeter','okern',
 'sagene','skoyen','sukkerbiten_badstulandsby','torshov','torshovparken'
];
const manifest=read('data/quiz/manifest.json');
const cards=read('data/quizcards/by/oslo_v1_historiske_fakta_20261024.json').cards;
test('eleven historical By fullquizzes have loadable set_id and exact QuizCard references',()=>{
 assert.equal(cards.length,ids.length);
 for(const id of ids){
  const file='data/quiz/by/'+id+'_oslo_v1_sets.json';
  const refs=manifest.sets.filter(x=>x.categoryId==='by'&&x.targetId===id&&x.file===file);
  assert.equal(refs.length,1,id+': precisely one canonical By manifest row');
  const quiz=read(file);
  assert.equal(quiz.targetId,id);
  assert.equal(quiz.sets.length,1);
  const set=quiz.sets[0];
  assert.equal(refs[0].set_id,set.set_id,id+': manifest must reference the quiz engine set_id');
  assert.equal(set.set_id,set.id,id+': persisted set_id must match question prefixes');
  assert.equal(refs[0].order,1);
  assert.equal(set.questions.length,10);
  const card=cards.find(x=>x.targetId===id);
  assert.ok(card,id+': missing QuizCard');
  assert.equal(card.questions.length,10);
  for(let i=0;i<10;i++){
   const q=set.questions[i],cq=card.questions[i];
   assert.equal(q.quiz_id,set.set_id+'_q'+(i+1));
   assert.equal(cq.sourceQuestionId,q.id);
   assert.equal(cq.sourceQuizId,q.quiz_id);
   assert.ok(q.options.includes(q.answer));
   assert.equal(q.answerIndex,q.options.indexOf(q.answer));
   assert.ok(q.knowledge_unit_ids.length>=1,id+': missing Knowledge');
   assert.ok(q.emne_id,id+': missing By emne');
  }
 }
});

test('canonical quiz startup and summaries do not await unrelated set files; legacy fallback survives', async () => {
 const source = fs.readFileSync('js/quizzes.js','utf8');
 const calls = [];
 const payloads = {
  'data/quiz/manifest.json': {files:['legacy.json'],sets:[
   {targetId:'selected',file:'selected.json',set_id:'s2',order:2},
   {targetId:'selected',file:'selected.json',set_id:'s2',order:99},
   {targetId:'selected',file:'selected.json',set_id:'s1',order:1},
   {targetId:'compact',file:'compact.json'},
   {targetId:'unrelated',file:'unrelated.json'}
  ]},
  'compact.json': {sets:[{set_id:'c1'},{set_id:'c2'}]},
  'unrelated.json': {sets:[{set_id:'u1'}]},
  'legacy.json': [{targetId:'old',question:'Legacy'}]
 };
 const win = {};
 const storage = {getItem:key=>key==='hg_quiz_sets_v1' ? JSON.stringify({s1:{completed:true}}) : null};
 const fetchMock = async url => {
  const file = new URL(url).pathname.slice(1);
  calls.push(file);
  assert.ok(Object.hasOwn(payloads,file),'Unexpected request '+file);
  return {ok:true,json:async()=>payloads[file]};
 };
 new Function('window','document','localStorage','fetch',source)(win,{baseURI:'https://example.test/'},storage,fetchMock);
 const engine=win.QuizEngine;
 assert.equal(await engine.hasManifestTarget('selected'),true);
 const [selected,compact] = await Promise.all([engine.getTargetSummary('selected'),engine.getTargetSummary('compact')]);
 assert.equal(selected.mode,'sets');
 assert.equal(selected.totalSets,2);
 assert.equal(selected.completedSets,1);
 assert.equal(compact.totalSets,2);
 assert.deepEqual(calls,['data/quiz/manifest.json','compact.json']);
 const messages=[];
 engine.init({getPlaceById:id=>({id,name:id}),getVisited:()=>({}),showToast:m=>messages.push(m)});
 await engine.start('selected');
 assert.match(messages[0],/Lås opp/);
 assert.deepEqual(calls,['data/quiz/manifest.json','compact.json']);
 assert.equal(await engine.hasManifestTarget('old'),false);
 assert.equal((await engine.getTargetSummary('old')).mode,'legacy');
 assert.equal(calls.filter(x=>x==='data/quiz/manifest.json').length,1);
 assert.equal(calls.filter(x=>x==='compact.json').length,1);
 assert.deepEqual(calls,['data/quiz/manifest.json','compact.json','legacy.json']);
 // An explicit legacy launch still uses full fallback (see quiz-summary-scoped.test.mjs).
});

test('MapView starts canonical set target without global warmup', async () => {
 const source=fs.readFileSync('js/views/MapView.js','utf8');
 let resolveStarted;
 const started=new Promise(resolve=>{resolveStarted=resolve;});
 const requests=[];
 const win={
  fetch:async input=>{requests.push(input);throw Error('Unexpected global warmup');},
  QuizEngine:{hasManifestTarget:async id=>id==='selected',start:async id=>resolveStarted(id)}
 };
 new Function('window','document',source)(win,{body:{classList:{add(){},remove(){}}}});
 assert.equal(win.HGMapView.openQuiz('selected'),true);
 assert.equal(await started,'selected');
 assert.deepEqual(requests,[]);
});

// Guard passive PlaceCard warmup separately from explicit legacy quiz start.
import "./mapview-placecard-warmup.test.mjs";

import "./quiz-summary-scoped.test.mjs";
