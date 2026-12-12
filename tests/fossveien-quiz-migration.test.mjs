import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = p=>JSON.parse(fs.readFileSync(p,'utf8'));
const quiz=read('data/quiz/natur/fossveien_elvestrekning_sets.json'), archive=read('data/knowledge/preserved_quiz_sources/fossveien_elvestrekning_legacy_20261205.json'), audit=read('reports/place-production/fossveien-quiz-audit-20261205.json');
const card=read('data/quizcards/natur/fossveien_elvestrekning_quizcard_v1.json').cards[0], manifest=read('data/quiz/manifest.json');
const qs=quiz.sets.flatMap(s=>s.questions), emner=new Set(read('data/fag/natur/emner_natur_canonical_v4_5.json').map(e=>e.emne_id));
test('Fossveien: 3x7 single Natur quiz with reviewed claims',()=>{
  assert.equal(quiz.targetId,'fossveien_elvestrekning');
  assert.equal(quiz.categoryId,'natur');
  assert.deepEqual(quiz.sets.map(s=>s.questions.length),[7,7,7]);
  assert.deepEqual(quiz.sets.map(s=>s.phase),['opening','opening','final']);
  assert.deepEqual(manifest.sets.filter(s=>s.targetId===quiz.targetId).map(s=>s.set_id),quiz.sets.map(s=>s.set_id));
  assert.equal(new Set(qs.map(q=>q.quiz_id)).size,21);
  assert.equal(new Set(qs.map(q=>q.claim_id)).size,21);
  assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.answerIndex===i).length),[7,7,7]);
  for(const [i,q] of qs.entries()){
    assert.equal(q.options[q.answerIndex],q.answer);
    assert.equal(q.knowledge_unit_ids.length,1);
    assert.equal(q.primary_knowledge_unit_id,q.knowledge_unit_ids[0]);
    assert.equal(new Set(q.options).size,3);
    assert.ok(emner.has(q.emne_id));
    assert.ok(q.source_urls.every(u=>u.startsWith('https://')));
    assert.ok(q.sources.every(s=>s.review_status==='reviewed'));
    assert.equal(q.question,audit.candidates[i].question);
    assert.equal(q.knowledge,audit.candidates[i].explanation);
    if(i<14)assert.ok(['fact','context','analysis','comparison','observation'].includes(q.question_type));
  }
});
test('Fossveien: every legacy quiz ID and Knowledge link preserved, not playable',()=>{
  assert.equal(archive.questions.length,42);
  assert.equal(archive.status,'preserved_legacy_knowledge_only_not_playable');
  assert.ok(fs.readFileSync('scripts/knowledge-canonical-data.mts','utf8').includes('data/knowledge/preserved_quiz_sources/fossveien_elvestrekning_legacy_20261205.json'));
  const old=new Map(audit.legacy_ledger.map(q=>[q.quiz_id,q]));
  assert.equal(old.size,42);
  const active=new Set(qs.map(q=>q.quiz_id));
  for(const q of archive.questions){
    const entry=old.get(q.quiz_id);
    assert.ok(entry);
    for(const k of ['id','knowledge','primary_knowledge_unit_id','knowledge_unit_ids'])assert.deepEqual(q[k],entry[k]);
    assert.ok(!active.has(q.quiz_id));
  }
});
test('Fossveien: QuizCard is an exact view of ten fullquiz questions',()=>{
  assert.ok(read('data/quizcards/natur/manifest.json').collections.includes('fossveien_elvestrekning_quizcard_v1.json'));
  assert.equal(card.targetId,quiz.targetId);
  assert.equal(card.questions.length,10);
  for(const [i,q] of card.questions.entries()){
    const src=qs.find(x=>x.id===q.sourceQuestionId);
    assert.ok(src);assert.equal(q.number,i+1);
    assert.equal(q.sourceQuizId,src.quiz_id);
    assert.equal(q.sourceQuizFile,'data/quiz/natur/fossveien_elvestrekning_sets.json');
    for(const k of ['question','answer','answerIndex','options','knowledge','primary_knowledge_unit_id','knowledge_unit_ids','source_urls'])assert.deepEqual(q[k],src[k]);
  }
});
test('Fossveien: generated Knowledge preserves all active and retired owners',{skip:process.env.HG_FOSSVEIEN_VERIFY_KNOWLEDGE!=='1'},()=>{
  const units=new Map(read('data/knowledge/knowledge_units.generated.json').units.map(u=>[u.knowledge_unit_id,u]));
  for(const q of [...qs,...archive.questions])for(const id of q.knowledge_unit_ids){
    assert.ok(units.get(id)?.quiz_refs.includes(q.quiz_id),'Missing reverse reference: '+id+' / '+q.quiz_id);
  }
});
