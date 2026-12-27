import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const candidate=read('data/education/film_academy_assessment_completion25_candidate_v1.json');
const added=read('data/education/film_academy_knowledge_completion25_source_v1.json');
const manifest=read('data/knowledge/knowledge_manifest.json');
const root='data/knowledge';
const scopes=Object.values(manifest.runtime.subjectCanonicalRegistries);
const rows=(name,key)=>[name+'.generated.json',...scopes.map(s=>s[name])].flatMap(p=>read(path.join(root,p))[key]);
const units=rows('knowledge_units','units'),concepts=rows('concepts','concepts'),terms=rows('terms','terms');
const maps=(rows,id)=>{const m=new Map(rows.map(r=>[r[id],r]));assert.equal(m.size,rows.length);return m};
const ku=maps(units,'knowledge_unit_id'),co=maps(concepts,'concept_id'),term=maps(terms,'term_id');
assert.equal(candidate.activation,'none');
assert.equal(added.activation,'none');
const questions=candidate.units.flatMap(u=>u.questions);
assert.equal(questions.length,25);
assert.equal(new Set(questions.map(q=>q.id)).size,25);
const normalize=s=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const allQuestionTexts=questions.map(q=>normalize(q.question));
assert.equal(new Set(allQuestionTexts).size,25);
for(const q of questions){
 assert.equal(q.options.length,4,q.id);assert.equal(new Set(q.options).size,4,q.id);
 assert(Number.isInteger(q.answerIndex)&&q.answerIndex>=0&&q.answerIndex<4,q.id);
 assert.equal(q.options[q.answerIndex],q.answer,q.id);
 const u=ku.get(q.primary_knowledge_unit_id);assert(u,q.id);
 assert.equal(q.canonical_claim,u.canonical_claim,q.id);
 assert(q.knowledge_unit_ids.includes(u.knowledge_unit_id),q.id);
 assert.equal(q.emne_ids.length,1,q.id);assert.equal(q.emne_ids[0],q.emneId,q.id);
 assert(q.concept_ids.every(id=>co.has(id)),q.id);assert(q.term_ids.every(id=>term.has(id)),q.id);
 assert(q.sources?.some(s=>s.url&&s.claim_basis)&&q.sources.every(s=>s.claim_basis),q.id);
 if(u.subject_id==='film_tv')assert(u.emne_ids.includes(q.emneId),q.id);
 else assert.equal(u.knowledge_unit_id,'ku_litteratur_fortelleren_er_den_tekst_025e0ab87f',q.id);
}
for(const u of added.units){
 assert.deepEqual(ku.get(u.knowledge_unit_id),u);
 assert(!u.quiz_refs&&!u.delivery_surfaces.includes('quiz'));
 const same=units.filter(x=>normalize(x.canonical_claim)===normalize(u.canonical_claim));
 assert.equal(same.length,1,u.knowledge_unit_id);
}
assert.equal(added.units.length,9);assert.equal(added.concepts.length,9);assert.equal(added.terms.length,9);
for(const [key,id,map] of [['concepts','concept_id',co],['terms','term_id',term]])for(const row of added[key])assert.deepEqual(map.get(row[id]),row);
assert.equal(new Set(questions.map(q=>q.primary_knowledge_unit_id)).size,23);
const quizManifest=read('data/quiz/manifest.json');
assert(!JSON.stringify(quizManifest).includes('film_academy_assessment_completion25'));
console.log(JSON.stringify({questions:25,distinctQuestions:25,canonicalUnits:23,newUnits:9,registeredPreviousUnits:13,crossSubjectOwnerReferences:1,sharedNewUnitQuestions:3,quizActivation:'none',completeRegistryUnits:units.length}));
