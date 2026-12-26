import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {JSDOM} from 'jsdom';
const id='mir_grunerlokka_lufthavn';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
test('MIR has 28 registered questions and ten exact Knowledge-linked QuizCard deliveries',()=>{
 const file=`data/quiz/subkultur/${id}_sets.json`,quiz=read(file);
 assert.ok(read('data/quiz/manifest.json').sets.some(x=>x.targetId===id&&x.file===file));
 const questions=quiz.sets.flatMap(s=>s.questions);assert.equal(questions.length,28);
 const units=new Map(read('data/knowledge/subjects/subkultur/knowledge_units.generated.json').units.map(x=>[x.knowledge_unit_id,x]));
 for(const q of questions){assert.ok(q.knowledge_unit_ids.includes(q.primary_knowledge_unit_id));for(const ku of q.knowledge_unit_ids){assert.ok(units.get(ku)?.quiz_refs.includes(q.quiz_id));}}
 const cards=read(`data/quizcards/subkultur/${id}_quizcard_v1.json`).cards;
 assert.equal(cards.length,1);assert.equal(cards[0].questions.length,10);
 for(const card of cards[0].questions){const source=questions.find(q=>q.id===card.sourceQuestionId);assert.ok(source);for(const field of ['question','options','answer','answerIndex','knowledge','primary_knowledge_unit_id','knowledge_unit_ids'])assert.deepEqual(card[field],source[field],field);}
});
test('MIR PlaceCard finds its actual category manifest and renders its QuizCard in test mode',async()=>{
 const dom=new JSDOM('<!doctype html><body><button id="pcFrontCardFlip"></button><div id="pcQuizCardContent" hidden></div><img id="pcQuizCardImage">',{url:'https://history-go.test/',runScripts:'outside-only'});
 const {window}=dom,requested=[];
 window.TEST_MODE=true;window.visited={};window.HG_I18N={t:(_k,f)=>f};window.openPlaceCard=async()=>true;
 window.DataHub={loadQuizCardsCollection:async path=>{requested.push(path);const file='data/quizcards/'+path;return fs.existsSync(file)?read(file):null;}};
 try{window.eval(fs.readFileSync('js/ui/place-card-quizcards-patch.js','utf8'));await window.openPlaceCard({id,name:'MIR – Grünerløkka Lufthavn',category:'subkultur'});
 assert.ok(requested.includes('subkultur/manifest.json'));assert.ok(requested.includes(`subkultur/${id}_quizcard_v1.json`));
 assert.equal(window.document.getElementById('pcFrontCardFlip').getAttribute('aria-label'),'Vis quizkort');
 assert.equal(window.document.getElementById('pcQuizCardContent').hidden,false);
 assert.match(window.document.getElementById('pcQuizCardContent').textContent,/MIR/);
 assert.equal(Object.keys(window.visited).length,0,'Reading in test mode must not record a physical visit');
 }finally{dom.window.close();}
});
