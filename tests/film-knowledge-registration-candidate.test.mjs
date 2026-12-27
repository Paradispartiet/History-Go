import {createHash} from "node:crypto";
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildFilmRegistrationCandidate} from '../dist/scripts/film-knowledge-registration-candidate.mjs';
const json = path => JSON.parse(readFileSync(new URL('../data/education/'+path,import.meta.url),'utf8'));
const review=json('film_academy_knowledge_identity_review_phase36_v1.json');
const terminology=json('film_academy_knowledge_terminology_review_phase39_v1.json');
const plan=json('film_academy_knowledge_registration_plan_phase38_v1.json');
const normalize=s=>String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
// Fixture IDs are the already verified canonical previews. Real generator IDs
// are separately exercised by the full-registry CLI integration in CI.
const stableId=(prefix,subject,value)=>prefix==='ku'?plan.newUnitInputs.find(p=>review.rows.find(r=>r.questionId===p.questionId).proposedAtomicClaim===value)?.previewKnowledgeUnitId:terminology.rows.find(r=>r.label===value)?.[prefix==='co'?'generatedConceptId':'generatedTermId'];
const digest=(value,length)=>createHash("sha256").update(value).digest("hex").slice(0,length);
const make=()=>{
 const rows=review.rows.filter(r=>r.disposition==='distinct_candidate_after_scoped_review').map(r=>({questionId:r.questionId,filmEmneId:r.emneId,disposition:'new_identity_preview',previewKnowledgeUnitId:stableId('ku','film_tv',r.proposedAtomicClaim),canonicalClaim:r.proposedAtomicClaim,title:r.title,unitType:r.unitType,evidence:r.evidence,termDefinitionCandidates:r.termDefinitionCandidates}));
 const f=terminology.focalizationReference;
 rows.push({disposition:'reference_only_pending_runtime_contract',existingKnowledgeUnitId:f.existingKnowledgeUnitId,ownerSubject:f.existingOwner,conceptIds:[f.existingConceptId],termIds:[f.existingTermId]});
 const terms=terminology.rows.flatMap(r=>r.existingTerms.map(t=>({term_id:t.id,label:r.label,subject_id:t.subject,definition:t.definition})));
 terms.push({term_id:f.existingTermId,label:'Fokalisering',subject_id:f.existingOwner,definition:f.existingTermDefinition});
 const concepts=terminology.rows.flatMap(r=>r.existingConcepts.map(c=>({concept_id:c.id,label:c.label,subject_id:c.subject})));
 concepts.push({concept_id:f.existingConceptId,label:'Fokalisering',subject_id:f.existingOwner});
 return structuredClone({preview:{status:'preview_not_registered',activation:'none',rows},terminology,plan,terms,concepts});
};
const build=input=>buildFilmRegistrationCandidate(input,stableId,normalize,digest);
test('13 Knowledge-only payloads, 15 definitions, 15 evidence entries, no mutations',()=>{
 const input=make(), before=structuredClone(input), result=build(input);
 assert.deepEqual(input,before); assert.deepEqual(result,build(input));
 assert.equal(result.units.length,13); assert.equal(result.terms.length,13); assert.equal(result.concepts.length,13);
 assert.equal(result.ownerReferences.length,2); assert.equal(result.units.flatMap(u=>u.terms).length,15);
 assert.equal(result.units.flatMap(u=>u.sources).length,15);
 assert.equal(result.registryWrites,0); assert.equal(result.quizManifestWrites,0); assert.equal(result.canonicalWriteAllowed,false);
 assert.ok(result.units.every(u=>!u.delivery_surfaces.includes('quiz')&&!u.quiz_refs&&u.terms.every(t=>t.definition)));
 assert.equal(result.referenceOnly.existingKnowledgeUnitId,terminology.focalizationReference.existingKnowledgeUnitId);
});
test('reject changed shared owner',()=>{const input=make();input.terms[0].subject_id='film_tv';assert.throws(()=>build(input),/owner drift/);});
test('reject new exact label overlap',()=>{const input=make();input.terms.push({term_id:'term_other',label:'Bildehastighet'});assert.throws(()=>build(input),/exact label overlap/);});
test('reject canonical candidate ID collision',()=>{const input=make();input.concepts.push({concept_id:terminology.rows[0].generatedConceptId,label:'other'});assert.throws(()=>build(input),/collision/);});
test('reject changed definition and changed plan identity',()=>{const a=make();a.terminology.rows[0].definition='changed';assert.throws(()=>build(a),/review drift/);const b=make();b.plan.newUnitInputs[0].previewKnowledgeUnitId='changed';assert.throws(()=>build(b),/plan drift/);});
test('reject missing focalization owner',()=>{const input=make();input.terms.pop();assert.throws(()=>build(input),/Focalization owner drift/);});
