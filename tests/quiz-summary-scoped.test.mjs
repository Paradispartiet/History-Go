import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
const code=fs.readFileSync(process.env.HG_QUIZ_SOURCE || 'js/quizzes.js','utf8');
function fixture(){
 const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'}),w=dom.window;
 const read=[];
 const data={
 'data/quiz/manifest.json':{files:['data/quiz/legacy.json'],sets:[{targetId:'canonical',file:'data/quiz/canonical.json'},{targetId:'unrelated',file:'data/quiz/unrelated.json'},{targetId:'broken',file:'data/quiz/broken.json'}]},
 'data/quiz/legacy.json':[{id:'legacy-q',targetId:'legacy',question:'Legacy?',options:['A','B'],answer:'A',answerIndex:0}],
 'data/quiz/canonical.json':{sets:[{set_id:'canonical-set',order:1,questions:[]}]},
 'data/quiz/unrelated.json':{sets:[{set_id:'unrelated-set',order:1,questions:[]}]},
 'data/quiz/broken.json':{sets:[]}
 };
 w.fetch=async url=>{const p=new URL(url).pathname.slice(1);read.push(p);return{ok:Object.hasOwn(data,p),status:200,json:async()=>structuredClone(data[p])}};
 w.eval(fs.readFileSync(process.env.HG_QUIZ_SHUFFLE || 'js/quiz/answer-shuffle.js','utf8'));w.eval(code);return{dom,w,read};
}
test('passive NextUp summaries do not fetch every unrelated set for missing targets; shared legacy index and actual progress remain correct',async()=>{
 const h=fixture();try{
  const [missing,legacy,canonical,broken,other]=await Promise.all(['missing','legacy','canonical','broken','missing2'].map(x=>h.w.QuizEngine.getTargetSummary(x)));
  assert.equal(missing.mode,'none');assert.equal(other.hasAny,false);assert.equal(legacy.mode,'legacy');assert.equal(legacy.totalSets,1);assert.equal(canonical.mode,'sets');assert.equal(canonical.totalSets,1);assert.equal(broken.mode,'none');
  assert.equal(h.read.filter(x=>x==='data/quiz/legacy.json').length,1);assert.equal(h.read.filter(x=>x==='data/quiz/manifest.json').length,1);
  assert(!h.read.includes('data/quiz/unrelated.json'),'passive summaries must not fetch an unrelated canonical set');
  h.w.localStorage.setItem('hg_quiz_sets_v1',JSON.stringify({'canonical-set':{completed:true}}));assert.equal((await h.w.QuizEngine.getTargetSummary('canonical')).isComplete,true);
  h.w.HGLearningLog={getQuizHistory:()=>[{targetId:'legacy'}]};assert.equal((await h.w.QuizEngine.getTargetSummary('legacy')).isComplete,true);
  assert.equal((await h.w.QuizEngine.getTargetSummary('unrelated')).hasAny,true);assert.equal(h.read.filter(x=>x==='data/quiz/unrelated.json').length,1);
 }finally{h.dom.window.close()}
});
test('explicit legacy launch still uses the original global fallback and displays the original quiz without re-indexing legacy questions',async()=>{
 const h=fixture();try{
  await h.w.QuizEngine.getTargetSummary('legacy');
  assert(!h.read.includes('data/quiz/unrelated.json'));
  h.w.QuizEngine.init({getPlaceById:id=>({id,name:'Legacy place'}),isTestMode:()=>true,showToast:()=>{}});
  await h.w.QuizEngine.start('legacy');
  assert.equal(h.w.document.querySelector('#quizQuestion')?.textContent,'Legacy?');
  assert.equal(h.w.document.querySelector('#quizModal')?.style.display,'flex');
  assert.equal(h.read.filter(x=>x==='data/quiz/legacy.json').length,1);
  assert.equal(h.read.filter(x=>x==='data/quiz/unrelated.json').length,1);
  assert.equal((await h.w.QuizEngine.getTargetSummary('canonical')).totalSets,1);
 }finally{h.dom.window.close()}
});
