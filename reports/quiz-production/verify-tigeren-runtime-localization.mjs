// Focused verification using the actual runtime, without a browser or new CI job.
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
const read = path => JSON.parse(fs.readFileSync(path, "utf8"));
const source = read("data/quiz/by/tigeren_sets.json");
const card = read("data/quizcards/by/topp10_by_kort_batch2.json").cards.find(c => c.card_id === "by_quizkort_topp10_batch2_tigeren");
const code = fs.readFileSync("js/i18n.js", "utf8");
const doc = {documentElement:{}, querySelectorAll:()=>[], getElementById:()=>null, addEventListener:()=>{}};
const window = {setInterval:()=>0, clearInterval:()=>{}, dispatchEvent:()=>{}, setTimeout:()=>0};
const context = vm.createContext({window,document:doc,localStorage:{getItem:()=>"nb",setItem:()=>{}},navigator:{language:"nb"},console,Event:class{},fetch:async path=>{
  if(!fs.existsSync(path))return {ok:false,status:404};
  return {ok:true,json:async()=>read(path)};
}});
vm.runInContext(code,context);
const api = window.HG_I18N;
await api.setLang("nb");
const orders=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
const snapshot=JSON.stringify([source,card]);
let questions=0,permutations=0,cardQuestions=0,setTitles=0,fallbacks=0;
for(const lang of ["en","es","pt"]){
  await api.setLang(lang);
  assert.equal(api.getLang(),lang);
  const pack=read("data/i18n/content/quizzes/"+lang+".json").targets.tigeren;
  for(const set of source.sets){
    assert.equal(api.localizeQuizSetTitle("tigeren",set,set.title),pack.sets[set.set_id].title);
    setTitles++;
    for(const q of set.questions){
      const entry=pack.entries[q.quiz_id];assert.ok(entry,q.quiz_id);
      for(const order of orders){
        const presentation={options:order.map(i=>q.options[i]),answerIndex:order.indexOf(q.answerIndex)};
        const v=api.localizeQuizQuestion(q,presentation,"tigeren");
        assert.equal(v.question,entry.question,q.quiz_id);
        assert.equal(JSON.stringify(v.options),JSON.stringify(order.map(i=>entry.options[i])));
        assert.equal(v.answerIndex,presentation.answerIndex);
        assert.equal(v.options[v.answerIndex],entry.options[q.answerIndex]);
        permutations++;
      }
      const presentation={options:q.options,answerIndex:q.answerIndex};
      const stale={...q,question:q.question+"!"};
      assert.equal(api.localizeQuizQuestion(stale,presentation,"tigeren").question,stale.question);
      assert.equal(api.localizeQuizQuestion(q,presentation,"untranslated_target").question,q.question);
      fallbacks+=2;
      questions++;
    }
  }
  const translated=api.localizeQuizCard(card);
  assert.equal(translated.title,pack.cards[card.card_id].title);
  assert.equal(translated.questions.length,10);
  for(const [i,q] of translated.questions.entries()){
    const original=card.questions[i],entry=pack.entries[original.quiz_id];
    assert.equal(q.question,entry.question);
    assert.equal(JSON.stringify(q.options),JSON.stringify(entry.options));
    assert.equal(translated.answerKey[i].answer,entry.options[original.answerIndex]);
    cardQuestions++;
  }
  const staleCard={...card,questions:card.questions.map((q,i)=>i?q:{...q,question:q.question+"!"})};
  assert.equal(api.localizeQuizCard(staleCard),staleCard);
}
await api.setLang("nb");
assert.equal(api.localizeQuizCard(card),card);
const q=source.sets[0].questions[0];
assert.equal(api.localizeQuizQuestion(q,{options:q.options,answerIndex:q.answerIndex},"tigeren").question,q.question);
assert.equal(JSON.stringify([source,card]),snapshot);
console.log(JSON.stringify({questions,permutations,cardQuestions,setTitles,fallbacks,canonicalDataUnchanged:true},null,2));
