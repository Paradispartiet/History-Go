// One-off Tigeren materializer. Default: read-only preflight.
// --write prepares local runtime files and canonical registers, never pushes,
// changes manifests, starts workflows or marks production complete.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const paths={
  "quiz": "data/quiz/by/tigeren_sets.json",
  "collection": "data/quizcards/by/topp10_by_kort_batch2.json",
  "candidate": "reports/quiz-production/tigeren-45-question-candidate.json",
  "main": "reports/quiz-production/tigeren-main-42-staged.json",
  "art": "reports/quiz-production/tigeren-art-3-staged.json",
  "card": "reports/quiz-production/tigeren-quizcard-staged.json",
  "legacy": "reports/quiz-production/tigeren-quizcard-legacy-20261204.json",
  "migration": "reports/quiz-production/tigeren-knowledge-migration-20261204.json",
  "snapshot": "data/knowledge/preserved_units/tigeren_legacy_v1.json",
  "manifest": "data/quiz/manifest.json"
};
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
function prepare(d,p){
 const check=(v,m)=>{if(!v)throw Error(m)};
 const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
 const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
 const sets=d.candidate.sets,qs=sets.flatMap(s=>s.questions);
 const ids=ss=>ss.map(s=>[s.set_id,s.xp,s.level??null,s.order??null,s.questions.map(q=>[q.id,q.quiz_id])]);
 check(d.quiz.targetId==="tigeren"&&d.quiz.categoryId==="by"&&d.candidate.targetId==="tigeren"&&d.candidate.categoryId==="by","Unexpected target");
 check(same(sets.map(s=>s.questions.length),[7,7,7,7,7,7,3]),"Unexpected set shape");
 check(same(ids(d.quiz.sets),ids(sets)),"Original IDs or XP changed");
 check(new Set(qs.map(q=>q.id)).size===45&&new Set(qs.map(q=>q.quiz_id)).size===45,"Duplicate question IDs");
 check(d.manifest.sets.filter(s=>s.targetId==="tigeren"&&s.file===p.quiz).length===1,"Existing manifest route missing or duplicated");
 const proposed=new Map(d.migration.proposed_units.map(u=>[u.knowledge_unit_id,u.canonical_claim]));
 const preserved=new Map(d.snapshot.units.map(u=>[u.knowledge_unit_id,u.canonical_claim]));
 check(proposed.size===43&&preserved.size===57&&new Set([...proposed.keys(),...preserved.keys()]).size===90,"Unexpected Knowledge inventory");
 for(const [id,claim] of preserved)if(proposed.has(id))check(proposed.get(id)===claim,"Knowledge meaning collision: "+id);
 const staged=[...d.main.sets,...d.art.sets];
 check(same(ids(staged),ids(sets)),"Staged identity differs");
 const core=q=>{const{source,source_urls,sources,...rest}=q;return rest};
 const byId=new Map();
 for(let i=0;i<sets.length;i++)for(let k=0;k<sets[i].questions.length;k++){
  const q=sets[i].questions[k],s=staged[i].questions[k];
  check(same(core(q),core(s)),"Staged content differs: "+q.id);
  check(q.options[q.answerIndex]===q.answer,"Answer mismatch: "+q.id);
  check(proposed.get(q.primary_knowledge_unit_id)===q.canonical_claim,"Claim mismatch: "+q.id);
  check(q.source.every(u=>typeof u==="string"&&u.startsWith("https://")),"Non-URL source: "+q.id);
  check(same(q.source,s.source.map(x=>d.main.sources[x]??x)),"Source mapping differs: "+q.id);
  byId.set(q.id,q);
 }
 const card=d.card.cards[0];
 check(d.card.intended_operation.file===p.collection&&d.card.intended_operation.register_new_collection===false&&d.card.cards.length===1,"Unexpected card operation");
 const old=d.collection.cards.filter(c=>c.card_id===card.card_id);
 check(old.length===1&&same(old[0],d.legacy.card),"Original card changed");
 check(card.questions.length===10&&new Set(card.questions.map(q=>q.sourceQuestionId)).size===10,"Unexpected card shape");
 for(const [i,q] of card.questions.entries()){
  const source=byId.get(q.sourceQuestionId);
  check(source&&q.sourceQuizId===source.quiz_id&&q.number===i+1,"Card ID mismatch");
  for(const key of ["id","quiz_id","question","options","answer","answerIndex","canonical_claim","primary_knowledge_unit_id","knowledge_unit_ids","claim_id","claim_basis","feedback_basis"])check(same(q[key],source[key]),"Card mirror mismatch: "+q.id+" / "+key);
  check(same(card.answerKey[i],{number:i+1,answer:source.answer}),"Card answer key mismatch");
 }
 return {quiz:{...d.quiz,sets},card,counts:{sets:7,questions:45,cardQuestions:10,unchangedCards:d.collection.cards.length-1,oldClaims:57,uniqueCandidateClaims:43,allClaims:90}};
}
function replaceCard(collection,stagedCard,quiz,quizPath){
 const byId=new Map(quiz.sets.flatMap(s=>s.questions).map(q=>[q.id,q]));
 const card={...stagedCard,sourceFile:quizPath,questions:stagedCard.questions.map((q,i)=>{
  const source=byId.get(q.sourceQuestionId);
  if(!source||source.quiz_id!==q.sourceQuizId||source.answer!==q.answer)throw Error("Runtime mirror drift: "+q.sourceQuestionId);
  return {...source,number:i+1,sourceQuestionId:source.id,sourceQuizId:source.quiz_id,sourceQuizFile:quizPath};
 })};
 const result={...collection,cards:collection.cards.map(c=>c.card_id===card.card_id?card:c)};
 if(JSON.stringify(result.cards.filter(c=>c.card_id!==card.card_id))!==JSON.stringify(collection.cards.filter(c=>c.card_id!==card.card_id)))throw Error("Unrelated card changed");
 return result;
}
const d=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,read(p)]));
const result=prepare(d,paths);
replaceCard(d.collection,result.card,result.quiz,paths.quiz);
console.log(JSON.stringify(result.counts,null,2));
if(process.argv.length===2)console.log('PASS: read-only preflight; no files written.');
else if(process.argv.length===3&&process.argv[2]==='--write'){
 const branch=execFileSync('git',['branch','--show-current'],{encoding:'utf8'}).trim();
 if(branch!=='editorial/tigeren-existing-quiz-audit-7673')throw Error('Use existing Tigeren draft branch');
 if(execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim())throw Error('Clean checkout required');
 execFileSync('npm',['run','build:scripts'],{stdio:'inherit'});
 const registryPath='data/knowledge/knowledge_units.generated.json';
 const baseline=read(registryPath);
 write(paths.quiz,result.quiz);
 execFileSync(process.execPath,['dist/scripts/knowledge-canonical-data.mjs','--write'],{stdio:'inherit'});
 const quiz=read(paths.quiz);
 const registry=read('data/knowledge/knowledge_units.generated.json');
 const claims=new Map(registry.units.map(u=>[u.knowledge_unit_id,u.canonical_claim]));
 const delta=read('reports/quiz-production/tigeren-runtime-registry-delta-20261204.json');
 const actualUnits=new Map(registry.units.map(u=>[u.knowledge_unit_id,u]));
 const editedIds=new Set(delta.active_units.map(u=>u.knowledge_unit_id));
 for(const prior of baseline.units){
  if(editedIds.has(prior.knowledge_unit_id))continue;
  const next=actualUnits.get(prior.knowledge_unit_id);
  if(!next||JSON.stringify(next)!==JSON.stringify(prior))throw Error('Unrelated or preserved Knowledge changed: '+prior.knowledge_unit_id);
 }
 if(registry.units.length!==baseline.units.length+delta.new_unit_ids.length)throw Error('Unexpected global Knowledge count');
 const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 for(const expected of delta.active_units){
  const actual=actualUnits.get(expected.knowledge_unit_id);
  if(JSON.stringify(canonical(actual))!==JSON.stringify(canonical(expected)))throw Error('Full generator differs from pinned incremental candidate: '+expected.knowledge_unit_id);
 }
 const queue=read('data/knowledge/knowledge_emne_review_queue.generated.json');
 if(queue.items.some(item=>item.file===paths.quiz))throw Error('Tigeren has unresolved subject links after full build');
 for(const u of [...d.snapshot.units,...d.migration.proposed_units]){
  if(claims.get(u.knowledge_unit_id)!==u.canonical_claim)throw Error('Registry claim missing or changed: '+u.knowledge_unit_id);
 }
 const ids=q=>q.sets.map(s=>[s.set_id,s.questions.map(q=>[q.id,q.quiz_id])]);
 if(JSON.stringify(ids(quiz))!==JSON.stringify(ids(result.quiz)))throw Error('Question identity drift');
 write(paths.collection,replaceCard(d.collection,result.card,quiz,paths.quiz));
 execFileSync(process.execPath,['dist/scripts/knowledge-canonical-data.mjs','--check'],{stdio:'inherit'});
 // Existing full Place-open check exposed stale projections outside Tigeren.
 // Rebuild from the existing canonical inputs, then require exact parity.
 // The integration guard permits only existing derived Place-open JSON files;
 // any other source or unexpected shard changes abort publication.
 execFileSync(process.execPath,['scripts/build-place-open-payloads.mjs'],{stdio:'inherit'});
 execFileSync(process.execPath,['scripts/build-place-open-payloads.mjs','--check'],{stdio:'inherit'});
 // Rebuild the large derived timeline in the same isolated worktree.
 // The corrected Place index and Place-open payload are already committed.
 execFileSync(process.execPath,['scripts/build-epoke-place-index.mjs'],{stdio:'inherit'});
 execFileSync(process.execPath,['scripts/build-epoke-place-index.mjs','--check'],{stdio:'inherit'});
 // The story was revised after the original context was generated.
 execFileSync(process.execPath,['scripts/build-quiz-production-context.mjs','--category','by','--target','tigeren','--output','data/quiz/production_context/by/tigeren.json'],{stdio:'inherit'});
 execFileSync(process.execPath,['scripts/build-quiz-production-context.mjs','--category','by','--target','tigeren','--output','data/quiz/production_context/by/tigeren.json','--check'],{stdio:'inherit'});
 // The manifest references the Tigeren brief, context and staged quiz; refresh
 // the existing release manifest only after their final contents are present.
 execFileSync(process.execPath,['scripts/build-fagverk-release-manifest.mjs'],{stdio:'inherit'});
 execFileSync(process.execPath,['scripts/build-fagverk-release-manifest.mjs','--check'],{stdio:'inherit'});
 execFileSync(process.execPath,['reports/quiz-production/verify-tigeren-runtime-localization.mjs'],{stdio:'inherit'});
 execFileSync('git',['diff','--check'],{stdio:'inherit'});
 console.log('Local materialization complete; inspect full diff, translations, production profile, place text and existing CI gates before commit/merge.');
}else throw Error('Usage: node reports/quiz-production/materialize-tigeren-runtime.mjs [--write]');
