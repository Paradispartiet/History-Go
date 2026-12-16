import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {makeCandidateCard} from "../scripts/akerselva-quizcard-candidates.mjs";
import {SPECS,validateDraft,temporaryBrief} from "../scripts/simulate-akerselva-quiz-knowledge.mjs";
const read=p=>fs.readFile(new URL("../"+p,import.meta.url),"utf8").then(JSON.parse);
const root="docs/research/akerselva-nine-sites-20261210";
const m=await read("data/quiz/manifest.json");
const rows=await Promise.all(SPECS.map(async([cat,id,v])=>({n:{cat,id,quiz:"data/quiz/"+cat+"/"+id+"_sets.json"},d:await read(root+"/quiz-"+v+"/"+id+"-sets-draft.json"),b:await read("data/quiz/production_briefs/"+cat+"/"+id+".json")})));
test("all seven drafts: 147 unique IDs, read-only validation",()=>{const ids=new Set(),refs=new Set(),before=JSON.stringify(rows);for(const {d,b,n} of rows)assert.equal(validateDraft(d,b,m,n,ids,refs).questions,21);assert.equal(ids.size,147);assert.equal(refs.size,147);assert.equal(JSON.stringify(rows),before)});
test("partial review is reported and never promoted",()=>{
 const {d,b,n}=rows.find(x=>x.n.id==="voyenbrua"),fixture=structuredClone(b);
 const sourceId=d.sets[0].questions[0].source[0];
 fixture.sources[sourceId].review_status="partial";
 const snapshot=JSON.stringify(fixture);
 assert.ok(validateDraft(d,fixture,m,n).unreviewedSources.includes(sourceId));
 const p=temporaryBrief(fixture,n);
 assert.equal(p.status,"partial");
 assert.equal(p.sources[sourceId].review_status,"partial");
 assert.deepEqual(p.sources,fixture.sources);
 assert.equal(JSON.stringify(fixture),snapshot);
});
test("actual draft source-review counts follow the source registry",()=>{
 for(const {d,b,n} of rows){
  const expected=[...new Set(d.sets.flatMap(s=>s.questions.flatMap(q=>q.source)).filter(id=>b.sources[id].review_status!=="reviewed"))].sort();
  assert.deepEqual(validateDraft(d,b,m,n).unreviewedSources.sort(),expected);
  assert.equal(temporaryBrief(b,n).status,b.status);
 }
});
test("refuses active target",()=>{const {d,b,n}=rows[0],x=structuredClone(m);x.sets.push({targetId:n.id});assert.throws(()=>validateDraft(d,b,x,n),/active target/)});
test("refuses duplicate identity and bad answer",()=>{const {d,b,n}=rows[0];assert.throws(()=>validateDraft(d,b,m,n,new Set([d.sets[0].questions[0].id])),/identity/);const x=structuredClone(d);x.sets[0].questions[0].answer="bad";assert.throws(()=>validateDraft(x,b,m,n),/bad answer/)});
test("refuses ungrounded binding in opening",()=>{const {d,b,n}=rows[0],x=structuredClone(d);x.sets[0].questions[0].method_id="met_feltobservasjon";assert.throws(()=>validateDraft(x,b,m,n),/opening binding/)});
test("refuses missing method guidance",()=>{const {d,b,n}=rows[0],x=structuredClone(d);delete x.sets[2].questions.find(q=>q.method_id).guidance_basis;assert.throws(()=>validateDraft(x,b,m,n),/missing guidance/)});

test("refuses missing concept metadata",()=>{const {d,b,n}=rows[0],x=structuredClone(d);delete x.sets[0].questions[0].concepts;assert.throws(()=>validateDraft(x,b,m,n),/missing editorial concepts/)});

test("seven candidate QuizCards: 70 fact selections with exact parity",()=>{
 for(const {n,d,b} of rows){
  const q=structuredClone(d),registry=new Map(),questions=q.sets.flatMap(s=>s.questions);
  // Synthetic identifiers are fixtures ONLY. Real export uses generated IDs.
  for(const x of questions){const id="fixture_"+x.id;registry.set(id,{});Object.assign(x,{knowledge_link_status:"linked",primary_knowledge_unit_id:id,knowledge_unit_ids:[id],concept_ids:["fixture_concept"]})}
  const before=JSON.stringify(q),card=makeCandidateCard(n,q,b,registry).cards[0];
  assert.equal(card.questions.length,10);
  assert.equal(new Set(card.questions.map(x=>x.sourceQuestionId)).size,10);
  for(const x of card.questions){const src=questions.find(y=>y.id===x.sourceQuestionId);for(const key of ["question","options","answer","answerIndex","knowledge","knowledge_unit_ids","concept_ids"])assert.deepEqual(x[key],src[key]);assert.equal(x.sourceQuizId,src.quiz_id)}
  assert.equal(JSON.stringify(q),before);
  const bad=structuredClone(b);bad.sources[questions.find(y=>y.id===card.questions[0].sourceQuestionId).source[0]].review_status="partial";
  assert.throws(()=>makeCandidateCard(n,q,bad,registry),/source review/);
  assert.throws(()=>makeCandidateCard(n,q,b,new Map()),/Knowledge missing/);
 }
});
