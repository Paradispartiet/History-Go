// Staged display-only localization contract; NOT imported by the app.
// Keep Norwegian questions and shuffled canonical presentation for scoring and persistence.
// Pass a separate questionView to rendering; cardView is display-only, never persisted.
// Build the overlay from the reviewed source and translation together; never rebuild its
// fingerprints from an arbitrary newer runtime quiz. Source drift falls back to Norwegian.
// Run: node reports/quiz-production/tigeren-localization-contract.mjs
import fs from "node:fs";
import { pathToFileURL } from "node:url";

function fingerprint(q){return JSON.stringify([q.id,q.quiz_id,q.question,q.options,q.answer,q.answerIndex,q.knowledge??null,q.explanation??null,q.claim_id,q.canonical_claim,q.primary_knowledge_unit_id,q.knowledge_unit_ids]);}

function makeOverlay(source,translation,cardText){
 const fail=m=>{throw Error(m)};
 if(source.targetId!==translation.targetId||source.categoryId!==translation.categoryId||!translation.language||source.sets.length!==translation.sets.length)fail("Package identity mismatch");
 const entries=Object.create(null),sets=Object.create(null);
 for(const [i,s] of source.sets.entries()){
  const t=translation.sets[i];
  if(s.set_id!==t.set_id||s.questions.length!==t.questions.length||!t.title||sets[s.set_id])fail("Set mismatch");
  sets[s.set_id]={source:s.title,title:t.title};
  for(const [j,q] of s.questions.entries()){
   const v=t.questions[j];
   for(const k of ["id","quiz_id","answerIndex","claim_id","primary_knowledge_unit_id","knowledge_unit_ids"])if(JSON.stringify(q[k])!==JSON.stringify(v[k]))fail("Metadata mismatch: "+q.id+" "+k);
   if(!Array.isArray(q.options)||!Array.isArray(v.options)||q.options.length!==v.options.length||q.options[q.answerIndex]!==q.answer||v.options[v.answerIndex]!==v.answer||!v.question||!v.knowledge||v.options.some(x=>typeof x!=="string"||!x.trim())||new Set(v.options).size!==v.options.length||entries[q.quiz_id])fail("Invalid translation: "+q.id);
   entries[q.quiz_id]={source:fingerprint(q),question:v.question,options:v.options.slice(),knowledge:v.knowledge};
  }
 }
 return {version:1,language:translation.language,targetId:source.targetId,entries,sets,cards:{[cardText.card_id]:{title:cardText.title,subtitle:cardText.subtitle}}};
}

function questionView(q,overlay,presentation){
 const raw={question:q.question??q.text??"",options:presentation.options.slice(),answerIndex:presentation.answerIndex,knowledge:q.knowledge??q.explanation??""};
 const entry=overlay?.entries?.[q.quiz_id];
 if(!entry||entry.source!==fingerprint(q)||!Array.isArray(q.options)||new Set(q.options).size!==q.options.length)return raw;
 const order=presentation.options.map(opt=>q.options.indexOf(opt));
 if(order.length!==q.options.length||order.some(i=>i<0)||new Set(order).size!==order.length||order[presentation.answerIndex]!==q.answerIndex)return raw;
 return {question:entry.question,options:order.map(i=>entry.options[i]),answerIndex:presentation.answerIndex,knowledge:entry.knowledge};
}

function cardView(card,overlay){
 if(!overlay||card.targetId!==overlay.targetId||!overlay.cards?.[card.card_id]||!Array.isArray(card.questions))return card;
 const questions=[];
 for(const q of card.questions){
  const entry=overlay.entries?.[q.sourceQuizId];
  if(q.sourceQuestionId!==q.id||q.sourceQuizId!==q.quiz_id||!entry||entry.source!==fingerprint(q))return card;
  const view=questionView(q,overlay,{options:q.options,answerIndex:q.answerIndex});
  questions.push({...q,question:view.question,options:view.options,answer:view.options[view.answerIndex],knowledge:view.knowledge});
 }
 return {...card,...overlay.cards[card.card_id],questions,answerKey:questions.map(q=>({number:q.number,answer:q.answer}))};
}

function verify(source,translation,card,cardText){
 const assert=(condition,message)=>{if(!condition)throw Error(message)};
 const snapshot=JSON.stringify([source,card]);
 const overlay=makeOverlay(source,translation,cardText);
 let questions=0,permutations=0;
 for(const [i,s] of source.sets.entries())for(const [j,q] of s.questions.entries()){
  const v=translation.sets[i].questions[j];
  for(let offset=0;offset<q.options.length;offset++){
   const order=q.options.map((_,k)=>(k+offset)%q.options.length);
   const presentation={options:order.map(k=>q.options[k]),answerIndex:order.indexOf(q.answerIndex)};
   const view=questionView(q,overlay,presentation);
   assert(view.question===v.question&&view.knowledge===v.knowledge&&view.answerIndex===presentation.answerIndex&&view.options[view.answerIndex]===v.answer&&view.options.every((x,k)=>x===v.options[order[k]]),"Display parity "+q.id);
   permutations++;
  }
  const stale={...q,question:q.question+"!"};
  const presentation={options:q.options,answerIndex:q.answerIndex};
  assert(questionView(stale,overlay,presentation).question===stale.question,"Stale source did not fall back");
  assert(questionView(q,null,presentation).question===q.question,"Missing translation did not fall back");
  questions++;
 }
 const display=cardView(card,overlay);
 assert(display.title===cardText.title&&display.subtitle===cardText.subtitle&&display.questions.length===cardText.questions.length,"Card shape");
 for(const [i,q] of display.questions.entries()){
  const v=cardText.questions[i];
  assert(q.id===v.id&&q.question===v.question&&JSON.stringify(q.options)===JSON.stringify(v.options)&&q.answer===v.answer&&q.knowledge===v.knowledge&&display.answerKey[i].answer===cardText.answerKey[i].answer,"Card parity "+i);
 }
 assert(cardView(card,null)===card,"Card fallback");
 const staleCard={...card,questions:card.questions.map((q,i)=>i? q:{...q,question:q.question+"!"})};
 assert(cardView(staleCard,overlay)===staleCard,"Stale card fallback");
 assert(JSON.stringify([source,card])===snapshot,"Canonical input mutated");
 return {questions,permutations,cardQuestions:display.questions.length,staleQuestionFallbacks:questions,missingQuestionFallbacks:questions,staleCardFallback:true,canonicalInputUnchanged:true};
}

export {makeOverlay,questionView,cardView,verify};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),"utf8"));
 const source=read("./tigeren-45-question-candidate.json");
 const translation=read("./tigeren-quiz-en-staged-20261204.json");
 const card=read("./tigeren-quizcard-staged.json").cards[0];
 const cardText=read("./tigeren-place-integration-candidate-20261204.json").quizCardTranslation;
 console.log(JSON.stringify(verify(source,translation,card,cardText),null,2));
}
