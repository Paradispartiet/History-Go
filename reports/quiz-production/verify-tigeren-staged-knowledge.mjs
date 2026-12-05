// Verify staged data against pinned canonical runtime; no production or personal storage writes.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {stripTypeScriptTypes} from 'node:module';
import {execFileSync} from 'node:child_process';
const plan=JSON.parse(fs.readFileSync('reports/quiz-production/tigeren-knowledge-migration-20261204.json','utf8'));
const source=p=>execFileSync('git',['show',plan.runtime_source_commit+':'+p],{encoding:'utf8'});
const asUrl=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const core=asUrl(stripTypeScriptTypes(source('js/knowledgeClaimCore.ts')));
const src=stripTypeScriptTypes(source('js/knowledgeQuizMemory.ts')).replace('"./knowledgeClaimCore"',JSON.stringify(core));
const {createQuizKnowledgeMemory}=await import(asUrl(src));
const memory=createQuizKnowledgeMemory({root:{},upsertEntry:x=>x,normalizeSubjectId:x=>x});
const p=JSON.parse(fs.readFileSync('reports/quiz-production/tigeren-45-question-candidate.json','utf8'));
let checked=0;const errors=[];
for(const set of p.sets)for(const q of set.questions){
 for(const correct of [false,true]){
  const bundle=memory.buildQuizKnowledgeBundle({targetId:'tigeren',categoryId:'by',setId:set.set_id,questions:[q],result:{answers:[{question_id:q.quiz_id,correct}]}});
  try{
   assert.equal(bundle.knowledge_units.length,1,q.id+' must yield one precise claim');
   const u=bundle.knowledge_units[0];assert.equal(u.knowledge_unit_id,q.primary_knowledge_unit_id,q.id+' stable ID');assert.equal(u.text,q.canonical_claim,q.id+' exact claim');
   assert.equal(u.assessment.correct,correct);assert.equal(u.assessment.state,correct?'mastered':'needs_review');assert.notEqual(u.reading.state,'read');
  }catch(e){errors.push(e.message)}
 }
 checked++;
}
const proposed=new Map(plan.proposed_units.map(u=>[u.knowledge_unit_id,u]));
for(const set of p.sets)for(const q of set.questions){assert.equal(proposed.get(q.primary_knowledge_unit_id)?.canonical_claim,q.canonical_claim);assert.ok(['recall','recognize','explain','compare','connect','apply'].includes(q.evidence_type));}
assert.deepEqual(errors,[]);console.log(`PASS ${checked} questions × correct/incorrect runtime captures; exact claims and IDs, wrong answer never mastered, no read evidence without continuation.`);
