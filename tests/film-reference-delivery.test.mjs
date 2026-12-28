import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const root=process.cwd(),file='data/quiz/film_tv/film_tv_subject_pathways_v1.json';
const load=p=>JSON.parse(fs.readFileSync(path.resolve(root,p),'utf8'));
const source=fs.readFileSync('dist/scripts/knowledge-canonical-data.mjs','utf8');
const start=source.indexOf('const FILM_REFERENCE_DELIVERY ='),end=source.indexOf('async function runCanonicalPipeline()',start);
assert(start>=0&&end>start);
const code=source.slice(start,end)+'\nthis.verifyDelivery=approvedFilmReferenceDelivery;';
async function run(alter,manifestAlter){
 const pack=load(file);if(alter)alter(pack);
 const manifest=load('data/quiz/manifest.json');if(manifestAlter)manifestAlter(manifest);
 const context={ROOT:root,UNIT_REGISTRY_PATH:path.join(root,'data/knowledge/knowledge_units.generated.json'),KNOWLEDGE_ROOT:path.join(root,'data/knowledge'),path,isDeepStrictEqual:assert.deepEqual?((a,b)=>{try{assert.deepEqual(a,b);return true}catch{return false}}):null,
 clean:v=>String(v??'').trim(),
 knowledgeText:q=>q.canonical_claim||q.knowledge_payload?.canonical_claim||q.knowledge_payload?.summary||q.knowledge,
 collectQuestions:d=>d.sets.flatMap(s=>s.questions.map(question=>({question}))),
 subjectCanonicalRegistries:async()=>load('data/knowledge/knowledge_manifest.json').runtime.subjectCanonicalRegistries,
 readJson:async p=>path.resolve(p)===path.resolve(file)?pack:load(p)};
 vm.createContext(context);vm.runInContext(code,context);
 return context.verifyDelivery(manifest);
}
test('all 25 reference existing owners and keep canonical data unchanged',async()=>{
 const before=fs.readFileSync('data/knowledge/subjects/film_tv/knowledge_units.generated.json');
 const owners=await run();
 assert(owners.has('ku_litteratur_fortelleren_er_den_tekst_025e0ab87f'));
 assert.deepEqual(fs.readFileSync('data/knowledge/subjects/film_tv/knowledge_units.generated.json'),before);
});
test('changed claim, ID, owner, question and answer fail closed',async()=>{
 for(const mutate of [
 q=>q.knowledge_payload.summary='A changed claim.',
 q=>q.primary_knowledge_unit_id='ku_unknown_owner',
 q=>q.subject_id='politikk',
 q=>q.question+=' changed',
 q=>q.answer='changed'
 ])await assert.rejects(()=>run(p=>mutate(p.sets[0].questions[0])),/drift/);
});
test('unapproved package and inactive manifest fail closed',async()=>{
 await assert.rejects(()=>run(p=>p.production_context.canonical_reference_delivery=false),/Invalid/);
 await assert.rejects(()=>run(null,m=>m.subjectPackages.find(e=>e.file===file).status='inactive'),/authorization/);
});
