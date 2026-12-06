// This one-shot patch may alter only canonical Tigeren inputs and their derived files.
import fs from "node:fs";
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
const allowed=new Set([
  "data/quiz/by/tigeren_sets.json",
  "data/quizcards/by/topp10_by_kort_batch2.json",
  "data/quiz/production_context/by/tigeren.json",
  "data/knowledge/knowledge_units.generated.json",
  "data/knowledge/concepts.generated.json",
  "data/knowledge/terms.generated.json",
  "data/knowledge/stories.generated.json",
  "data/knowledge/knowledge_emne_review_queue.generated.json",
  "data/epoker/epoke-place-index.json",
  "data/fagverk/fagverk_release.json",
  "reports/knowledge-id-backfill.json",
  "reports/knowledge-contract-audit.json",
  "reports/knowledge-universe-readers.json"
]);
const git=(...args)=>execFileSync("git",args,{encoding:"utf8"}).trim();
const mode=process.argv[2];
const read=path=>JSON.parse(fs.readFileSync(path,"utf8"));
if(mode==="--is-materialized"){
 const expected=read("reports/quiz-production/tigeren-45-question-candidate.json");
 const actual=read("data/quiz/by/tigeren_sets.json");
 const flatten=x=>x.sets.flatMap(s=>s.questions.map(q=>[q.id,q.quiz_id,q.question,q.options,q.answer,q.answerIndex,q.canonical_claim,q.primary_knowledge_unit_id,q.knowledge_unit_ids]));
 const candidate=JSON.stringify(flatten(expected))===JSON.stringify(flatten(actual));
 const card=read("data/quizcards/by/topp10_by_kort_batch2.json").cards.find(c=>c.card_id==="by_quizkort_topp10_batch2_tigeren");
 const expectedCard=read("reports/quiz-production/tigeren-quizcard-staged.json").cards[0];
 const cardReady=card&&JSON.stringify(card.questions.map(q=>[q.sourceQuestionId,q.sourceQuizId,q.question,q.answer]))===JSON.stringify(expectedCard.questions.map(q=>[q.sourceQuestionId,q.sourceQuizId,q.question,q.answer]));
 if(candidate!==Boolean(cardReady))throw Error("Partial Tigeren runtime activation");
 console.log(candidate?"yes":"no");
}else if(mode==="--verify-diff"){
 const names=git("diff","--name-only","HEAD").split("\n").filter(Boolean);
 assert.ok(names.length>0,"Empty runtime patch");
 const projectionNames=names.filter(name=>/^data\/runtime\/place-open\/[a-zA-Z0-9_-]+\.json$/.test(name));
 // Only repair pre-existing projections; no new/deleted places or source files.
 assert.ok(projectionNames.length<=50,"Unexpected extent of Place-open repair: "+projectionNames.length);
 for(const name of projectionNames){
  assert.ok(fs.existsSync(name),"Unexpected removed projection: "+name);
  const prior=JSON.parse(git("show","HEAD:"+name));
  const current=read(name);
  const id=name.split("/").at(-1).slice(0,-5);
  assert.equal(prior.schema,"history-go-place-open-v1");
  assert.equal(current.schema,prior.schema);
  assert.equal(prior.place?.id,id);
  assert.equal(current.place?.id,id);
 }
 for(const name of names)assert.ok(allowed.has(name)||projectionNames.includes(name),"Unexpected changed file: "+name);
 console.log("Existing derived Place-open repairs: "+JSON.stringify(projectionNames));
 for(const name of ["data/quiz/by/tigeren_sets.json","data/quizcards/by/topp10_by_kort_batch2.json","data/knowledge/knowledge_units.generated.json","data/epoker/epoke-place-index.json"])assert.ok(names.includes(name),"Missing required artifact: "+name);
 assert.equal(git("ls-files","--others","--exclude-standard"),"","Unexpected untracked files");
 console.log(JSON.stringify(names));
}else throw Error("Invalid integration guard mode");
