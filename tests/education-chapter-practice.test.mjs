import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const json=path=>JSON.parse(read(path));
const catalog=json('data/education/education_chapter_practice_v1.json');
const source=read('js/education-chapter-practice.js');
const engine=read('js/quizzes.js');
const start=engine.indexOf('QuizEngine.startChapterPractice =');
const end=engine.indexOf('  QuizEngine.start = async function',start);
assert.ok(start>=0&&end>start);
function node(tag){
  return {tag,children:[],textContent:'',append(...x){this.children.push(...x)},
    appendChild(x){this.children.push(x)},prepend(x){this.children.unshift(x)},
    replaceChildren(){this.children=[]},setAttribute(){},addEventListener(t,f){this[t]=f}};
}
async function render(subject,enabled=true,overrides={}){
  const root=node('article'),handlers={},requests=[];
  const window={location:{search:'?subject='+subject+(enabled?'&chapterPractice=1':'')},
    addEventListener(t,f){handlers[t]=f},QuizEngine:{}};
  vm.runInNewContext(read('js/quiz/answer-shuffle.js'),{window});
  let launched,init;
  vm.runInNewContext(engine.slice(start,end),{QuizEngine:window.QuizEngine,window,openQuiz(){},runQuizFlow(opts){launched=opts;}});
  vm.runInNewContext(source,{window,URLSearchParams,
    document:{readyState:'loading',querySelector:()=>root,createElement:node,addEventListener(t,f){init=f}},
    fetch:async path=>{requests.push(path);return {ok:true,json:async()=>Object.hasOwn(overrides,path)?overrides[path]:json(path)}},
    localStorage:{getItem(){throw Error('unexpected storage read')},setItem(){throw Error('unexpected storage write')}}
  });
  if(init)await init();
  const host=root.children[0];
  return {root,handlers,requests,host,cards:host?.children[4].children,review:host?.children[5],
    window,get launched(){return launched;}};
}
test('all original chapter tests use shared engine, preserve shuffled answer and render original explanations',async()=>{
  let count=0,questions=0,permutations=0;
  assert.equal(catalog.certificationEnabled,false);
  assert.equal(catalog.persistenceEnabled,false);
  for(const row of catalog.subjects){
    const h=await render(row.subject);
    assert.equal(h.cards.length,row.chapters.length);
    for(const [i,card] of h.cards.entries()){
      await card.children[3].click();
      const launch=h.launched;
      assert.equal(launch.captureCanonicalOnly,true);
      assert.equal(launch.targetId,row.chapters[i].id);
      assert.equal(launch.questions.length,8);
      for(const q of launch.questions)for(const n of [0,.25,.5,.75,.999]){
        const shuffled=h.window.HGQuizAnswerShuffle.shuffleQuestion(q,()=>n);
        assert.equal(shuffled.options[shuffled.answerIndex],q.answer);permutations++;
      }
      launch.onEnd(6,8);
      assert.equal(h.review.children.length,10);
      assert.match(h.review.children[0].textContent,/6\/8/);
      count++;questions+=8;
    }
    h.handlers['aha:auth-ready']({});
    assert.equal(h.review.children.length,0);
  }
  assert.equal(count,26);assert.equal(questions,208);assert.equal(permutations,1040);
});
test('ordinary routes, unsupported subjects and invalid assessments fail closed',async()=>{
  const regular=await render('helse',false);
  assert.equal(regular.requests.length,0);
  const unsupported=await render('musikk');
  assert.equal(unsupported.requests.length,0);
  const row=catalog.subjects[0];
  const meta=row.chapters[0];
  const original=json(meta.file);
  const unsafe={...original,questions:original.questions.map((q,i)=>i===0?{...q,safety_mode:'individual'}:q)};
  const h=await render(row.subject,true,{[meta.file]:unsafe});
  await h.cards[0].children[3].click();
  assert.equal(h.launched,undefined);
  assert.match(h.host.children[3].textContent,/kunne ikke åpnes/);
  const invalid=await render(row.subject,true,{'data/education/education_chapter_practice_v1.json':{...catalog,certificationEnabled:true}});
  assert.equal(invalid.cards.length,0);
});
