#!/usr/bin/env node
// Disposable technical probe only; no approval, push, deployment or persistent writes.
import fs from "node:fs/promises";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {buildQuizProductionContext} from "./quiz-production-lib.mjs";
import {auditQuizProductionContext} from "./audit-quiz-production-context.mjs";
import {auditQuizProgression} from "./audit-quiz-progression.mjs";
import {auditQuizTheoryBinding} from "./audit-quiz-theory-binding.mjs";
import {auditQuizContent} from "./audit-quiz-content-quality.mjs";
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const targetId="bentsebrua",categoryId="by",Q="data/quiz/by/bentsebrua_sets.json",C="data/quiz/production_context/by/bentsebrua.json",B="data/quiz/production_briefs/by/bentsebrua.json",D="docs/research/akerselva-nine-sites-20261210/quiz-v24/bentsebrua-sets-draft.json",F="data/fag/fag_manifest.json",M="data/quiz/manifest.json",K="data/knowledge/";
const read=async p=>JSON.parse(await fs.readFile(path.join(ROOT,p),"utf8"));
const write=async(p,d)=>{await fs.mkdir(path.dirname(path.join(ROOT,p)),{recursive:true});await fs.writeFile(path.join(ROOT,p),JSON.stringify(d,null,2)+"\n")};
const ensure=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),arr=x=>Array.isArray(x)?x:[];
export function validate(d,b,m){
 ensure(d.targetId===targetId&&b.targetId===targetId&&d.categoryId===categoryId&&b.categoryId===categoryId&&b.status==="partial","target or review status");
 ensure(!arr(m.sets).some(x=>x.targetId===targetId||x.file===Q)&&!arr(m.files).includes(Q)&&!arr(m.targets).some(x=>x.targetId===targetId||x.file===Q),"active target exists");
 const cs=new Map(b.claims.map(c=>[c.claim_id,c])),ids=new Set(),refs=new Set(),used=new Set();
 ensure(cs.size===21&&b.claims.length===21&&d.sets.length===3,"count");
 d.sets.forEach((s,i)=>{ensure(s.questions.length===7&&s.order===i+1&&s.phase===["opening","bridge","final"][i],"set plan");
 s.questions.forEach((q,j)=>{const c=cs.get(q.claim_id);
 ensure(c&&!used.has(c.claim_id)&&c.order===i*7+j+1&&c.planned_phase===s.phase&&c.statement===q.claim_basis&&c.emne_id===q.emne_id&&same(c.source_ids,q.source),"claim mismatch");
 ensure(q.targetId===targetId&&q.placeId===targetId&&q.categoryId===categoryId&&q.id&&q.quiz_id&&!ids.has(q.id)&&!refs.has(q.quiz_id),"identity");
 ensure(q.options.length===4&&new Set(q.options).size===4&&q.options[q.answerIndex]===q.answer,"bad answer");
 ensure(q.source.length&&q.source.every(id=>b.sources[id]?.review_status==="reviewed"&&/^https:\/\//.test(b.sources[id].url)),"unreviewed source");
 if(i<2)ensure(!q.method_id&&!q.topic_hook_id&&!q.theory_ref&&!q.thinker_id&&q.question_type!=="concept","opening binding");
 used.add(c.claim_id);ids.add(q.id);refs.add(q.quiz_id);
 });});return ids.size;
}
async function registry(){
 const m=await read(K+"knowledge_manifest.json"),files=new Set(["knowledge_units.generated.json",...Object.values(m.runtime?.subjectCanonicalRegistries||{}).map(x=>x.knowledge_units).filter(Boolean)]),units=new Map();
 for(const f of files)for(const u of arr((await read(K+f)).units)){ensure(u.knowledge_unit_id&&!units.has(u.knowledge_unit_id),"duplicate registry ID");units.set(u.knowledge_unit_id,u)}return units;
}
function knowledge(mode){const r=spawnSync(process.execPath,["dist/scripts/knowledge-canonical-data.mjs",mode],{cwd:ROOT,encoding:"utf8",maxBuffer:20*1024*1024});return {status:r.status,stdout:r.stdout?.slice(-10000),stderr:r.stderr?.slice(-10000),error:r.error?.message}}
async function main(){
 ensure(process.env.GITHUB_ACTIONS==="true"&&process.env.BENTSEBRUA_DISPOSABLE_PREVIEW==="1"&&process.env.RUNNER_TEMP,"disposable CI only");
 const out=path.resolve(process.env.RUNNER_TEMP,"bentsebrua-preview");ensure(!out.startsWith(ROOT+path.sep),"outside checkout");await fs.mkdir(out,{recursive:true});
 const report={status:"NOT_ACTIVATED",publication_allowed:false,editorial_status:"partial",head:process.env.GITHUB_SHA,stages:{},limitation:"No active place index record; provisional source provenance."};
 try{
 const [d,b,f,m]=await Promise.all([read(D),read(B),read(F),read(M)]);report.stages.draft=validate(d,b,m);
 for(const p of [Q,C]){try{await fs.access(path.join(ROOT,p));throw Error("existing file "+p)}catch(e){if(e.code!=="ENOENT")throw e}}
 ensure(!f.by.quizProduction.targets[targetId],"existing target");
 const before=await registry();report.stages.baseline=knowledge("--check");
 for(const [k,e] of Object.entries(f)){if(!e.quizProduction)continue;if(k===categoryId)e.quizProduction.targets={[targetId]:{source_brief:"../quiz/production_briefs/by/bentsebrua.json",context_artifact:"../quiz/production_context/by/bentsebrua.json",quiz_file:"../quiz/by/bentsebrua_sets.json"}};else delete e.quizProduction}
 await write(F,f);
 const ctx=await buildQuizProductionContext({root:ROOT,categoryId,targetId}),s=ctx.selected_curriculum;
 ensure(ctx.profile==="narrow_3x7"&&ctx.claim_bank.length===21&&ctx.required_inputs_loaded.length===7&&Object.values(ctx.resolved_files).every(x=>x.sha256?.length===64&&x.bytes>0),"context resolution");
 ensure(ctx.set_plan.every((v,i)=>v.set_id===d.sets[i].set_id&&v.phase===d.sets[i].phase&&same(v.claim_ids,d.sets[i].questions.map(q=>q.claim_id))),"context plan");
 const quiz={targetId,categoryId,sources:Object.fromEntries(Object.entries(b.sources).map(([id,x])=>[id,x.url])),production_context:{manifest_category:categoryId,profile:ctx.profile,standard_version:"3.4",source_brief:B,context_artifact:C,resolved_files:Object.fromEntries(Object.entries(ctx.resolved_files).map(([k,v])=>[k,v.path])),required_inputs_loaded:ctx.required_inputs_loaded,pensum_module_ids:s.module_ids,emne_ids:s.emne_ids,topic_hook_ids:s.topic_hook_ids,method_ids:s.method_ids,thinker_ids:s.thinker_ids,works:s.works,source_review_status:ctx.source_review_status,existing_quiz_audit:ctx.existing_quiz_audit,profile_decision:ctx.profile_decision,held_back_candidates:ctx.held_back_candidates,theory_start_phase:"final",method_start_phase:"final"},sets:d.sets.map(({learningJob,...v})=>({...v,title:learningJob||v.set_id,questions:v.questions.map(q=>({...q,sources:q.source.map(id=>({...b.sources[id],source_id:id}))}))}))};
 report.stages.context={profile:ctx.profile,inputs:ctx.required_inputs_loaded,claims:ctx.claim_bank.length,source_review_status:ctx.source_review_status,target_index_resolved:Boolean(ctx.source_files.target_index)};
 await write(C,ctx);await write(Q,quiz);
 const cd=path.join(out,"content");await fs.mkdir(cd,{recursive:true});await fs.writeFile(path.join(cd,"bentsebrua_sets.json"),JSON.stringify(quiz));
 const cr=await auditQuizContent({rootDir:cd}),issues=["parseErrors","balanceViolations","templateViolations","optionLengthSignals","repeatedOpenings"].flatMap(k=>arr(cr[k]).map(x=>({kind:k,detail:x})));
 report.stages.content={status:issues.length?"failed":"passed",summary:cr.summary,issues};
 for(const [k,fn] of [["productionContext",auditQuizProductionContext],["progression",auditQuizProgression],["theory",auditQuizTheoryBinding]]){try{const r=await fn({root:ROOT});report.stages[k]={status:r.status,failures:r.failures}}catch(e){report.stages[k]={status:"error",message:e.message}}}
 m.sets.push({targetId,categoryId,file:Q});await write(M,m);report.stages.knowledgeWrite=knowledge("--write");
 if(report.stages.knowledgeWrite.status===0){const after=await registry(),rows=(await read(Q)).sets.flatMap(s=>s.questions),missing=[...before.keys()].filter(id=>!after.has(id)),changed=[...before].filter(([id,u])=>after.has(id)&&(after.get(id).canonical_claim!==u.canonical_claim||arr(u.quiz_refs).some(r=>!arr(after.get(id).quiz_refs).includes(r)))).map(([id])=>id);
 report.stages.links={questions:rows.length,linked:rows.filter(q=>q.knowledge_link_status==="linked"&&arr(q.knowledge_unit_ids).includes(q.primary_knowledge_unit_id)&&q.knowledge_unit_ids.every(id=>after.has(id))).length,priorUnits:before.size,currentUnits:after.size,missingOldIds:missing,changedOldClaimsOrRefs:changed};
 report.stages.knowledgeAudit=knowledge("--audit-only");report.stages.knowledgeCheck=knowledge("--check");
 const audit=await read("reports/knowledge-contract-audit.json");
 const targetWarnings=arr(audit.warnings).filter(w=>w.target_id===targetId);
 report.stages.targetKnowledgeWarnings={questionCount:targetWarnings.length,warnings:targetWarnings.map(w=>({question_id:w.question_id,warnings:w.warnings})),globalSummary:audit.summary};
 }
 report.status="PROBE_COMPLETED_NOT_ACTIVATED";
 report.technical_pass=["baseline","knowledgeWrite","knowledgeAudit","knowledgeCheck"].every(k=>report.stages[k]?.status===0)&&["content","productionContext","progression","theory"].every(k=>report.stages[k]?.status==="passed")&&report.stages.links?.linked===21&&report.stages.links?.missingOldIds.length===0&&report.stages.links?.changedOldClaimsOrRefs.length===0&&report.stages.targetKnowledgeWarnings?.questionCount===0;if(!report.technical_pass)process.exitCode=1;
 }catch(e){report.status="PROBE_BLOCKED_NOT_ACTIVATED";report.error=e.stack||e.message;process.exitCode=1}
 finally{await fs.writeFile(path.join(out,"result.json"),JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2))}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.stack||e.message);process.exitCode=1});
