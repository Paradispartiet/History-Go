#!/usr/bin/env node
// PR-only disposable probe. Never publish, upgrade source review, or commit generated data.
import fs from "node:fs/promises";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {buildQuizProductionContext} from "./quiz-production-lib.mjs";
import {auditQuizProductionContext} from "./audit-quiz-production-context.mjs";
import {auditQuizProgression} from "./audit-quiz-progression.mjs";
import {auditQuizTheoryBinding} from "./audit-quiz-theory-binding.mjs";
import {auditQuizContent} from "./audit-quiz-content-quality.mjs";
import {baselineHashes,exportCandidates} from "./akerselva-quizcard-candidates.mjs";
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const R="docs/research/akerselva-nine-sites-20261210",F="data/fag/fag_manifest.json",M="data/quiz/manifest.json",K="data/knowledge/";
const arr=x=>Array.isArray(x)?x:[],same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),ensure=(x,m)=>{if(!x)throw Error(m)};
const read=async p=>JSON.parse(await fs.readFile(path.join(ROOT,p),"utf8"));
const write=async(p,d)=>{await fs.mkdir(path.dirname(path.join(ROOT,p)),{recursive:true});await fs.writeFile(path.join(ROOT,p),JSON.stringify(d,null,2)+"\n")};
export const SPECS=[["by","bentsebrua","v24"],["by","grunerbrua","v24"],["by","sagene_brannstasjon","v24"],["by","voyenbrua","v29"],["religion","sagene_kirke","v23"],["historie","sagene_folkebad","v23"],["utdanning","bjoelsen_skole","v23"]];
const names=([cat,id,v])=>({cat,id,draft:R+"/quiz-"+v+"/"+id+"-sets-draft.json",research:R+"/quiz-"+v+"/"+id+"-source-brief.json",brief:"data/quiz/production_briefs/"+cat+"/"+id+".json",quiz:"data/quiz/"+cat+"/"+id+"_sets.json",context:"data/quiz/production_context/"+cat+"/"+id+".json"});
export function validateDraft(d,b,m,n,globalIds=new Set(),globalRefs=new Set()){
 ensure(d.targetId===n.id&&b.targetId===n.id&&d.categoryId===n.cat&&b.categoryId===n.cat,"target identity");
 ensure(!arr(m.sets).concat(arr(m.targets)).some(x=>x.targetId===n.id||x.file===n.quiz)&&!arr(m.files).includes(n.quiz),"active target exists");
 const claims=new Map(b.claims.map(c=>[c.claim_id,c])),used=new Set(),localIds=new Set(),localRefs=new Set(),unreviewed=new Set(),counts={fact:0,context:0,concept_theory:0};
 ensure(claims.size===21&&b.claims.length===21&&d.sets.length===3,"count");
 for(const [i,s] of d.sets.entries()){
 ensure(s.questions.length===7&&s.order===i+1&&s.phase===["opening","bridge","final"][i],"set plan");
 for(const [j,q] of s.questions.entries()){
 const c=claims.get(q.claim_id);
 ensure(c&&!used.has(c.claim_id)&&c.order===i*7+j+1&&c.planned_phase===s.phase&&c.statement===q.claim_basis&&c.emne_id===q.emne_id&&same(c.source_ids,q.source),"claim mismatch "+q.id);
 ensure(q.targetId===n.id&&q.placeId===n.id&&q.categoryId===n.cat&&q.id&&q.quiz_id&&!globalIds.has(q.id)&&!globalRefs.has(q.quiz_id)&&!localIds.has(q.id)&&!localRefs.has(q.quiz_id),"duplicate or invalid identity "+q.id);
 ensure(q.options.length===4&&new Set(q.options).size===4&&q.options[q.answerIndex]===q.answer,"bad answer "+q.id);
 ensure(q.source.length&&q.source.every(id=>/^https:\/\//.test(b.sources[id]?.url||"")),"source reference "+q.id);
 ensure(arr(q.concepts).length,"missing editorial concepts "+q.id);
 for(const id of q.source)if(b.sources[id].review_status!=="reviewed")unreviewed.add(id);
 if(i<2)ensure(!q.method_id&&!q.topic_hook_id&&!q.theory_ref&&!q.thinker_id&&q.question_type!=="concept","opening binding "+q.id);
 if(q.method_id)ensure(arr(q.guidance_basis).length,"missing guidance "+q.id);
 const family=q.method_id||q.theory_ref||q.topic_hook_id||q.thinker_id||q.question_type==="concept"?"concept_theory":["analysis","context","comparison"].includes(q.question_type)?"context":"fact";
 ensure(c.family===family,"claim family mismatch "+q.id);
 counts[family]++;used.add(c.claim_id);localIds.add(q.id);localRefs.add(q.quiz_id);
 }}
 for(const id of localIds)globalIds.add(id);for(const id of localRefs)globalRefs.add(id);
 return {questions:used.size,counts,unreviewedSources:[...unreviewed]};
}
// Adapt draft key spelling only; missing review metadata remains missing and fails canonical audit.
// The temporary profile is an explicit probe input, never an editorial sign-off.
export function temporaryBrief(b,n){
 if(b.selected_curriculum&&b.profile_decision)return b;
 const {selectedCurriculumCandidate,profileDecision,existingQuizAudit,heldBackCandidates,...rest}=b;
 return {...rest,status:"partial",selected_curriculum:rest.selected_curriculum||selectedCurriculumCandidate||{},profile_decision:{profile:"narrow",set_count:3,questions_per_set:7,justification:"Disposable probe of the proposed 3x7 draft; editorial profile not approved."},existing_quiz_audit:{searched_paths:["data/quiz/manifest.json (checkout preflight only)"],active_before:{sets:0,questions:0},decisions:[],knowledge_migration:{status:"pending full archive/Knowledge audit",prior_draft:existingQuizAudit||null}},held_back_candidates:heldBackCandidates||rest.held_back_candidates||[],preview_only:true};
}
async function registry(){
 const m=await read(K+"knowledge_manifest.json"),files=new Set(["knowledge_units.generated.json",...Object.values(m.runtime?.subjectCanonicalRegistries||{}).map(x=>x.knowledge_units).filter(Boolean)]),units=new Map();
 for(const f of files)for(const u of arr((await read(K+f)).units)){ensure(u.knowledge_unit_id&&!units.has(u.knowledge_unit_id),"duplicate registry ID");units.set(u.knowledge_unit_id,u)}return units;
}
function knowledge(mode){const r=spawnSync(process.execPath,["dist/scripts/knowledge-canonical-data.mjs",mode],{cwd:ROOT,encoding:"utf8",maxBuffer:20*1024*1024});return {status:r.status,stdout:r.stdout?.slice(-10000),stderr:r.stderr?.slice(-10000),error:r.error?.message}}
async function absent(p){try{await fs.access(path.join(ROOT,p));throw Error("existing file "+p)}catch(e){if(e.code!=="ENOENT")throw e}}
function quizFrom(d,b,n,ctx){
 const s=ctx?.selected_curriculum;
 return {targetId:n.id,categoryId:n.cat,sources:Object.fromEntries(Object.entries(b.sources).map(([id,x])=>[id,x.url])),...(ctx?{production_context:{manifest_category:n.cat,profile:ctx.profile,standard_version:"3.4",source_brief:n.brief,context_artifact:n.context,resolved_files:Object.fromEntries(Object.entries(ctx.resolved_files).map(([k,v])=>[k,v.path])),required_inputs_loaded:ctx.required_inputs_loaded,pensum_module_ids:s.module_ids,emne_ids:s.emne_ids,topic_hook_ids:s.topic_hook_ids,method_ids:s.method_ids,thinker_ids:s.thinker_ids,works:s.works,source_review_status:ctx.source_review_status,existing_quiz_audit:ctx.existing_quiz_audit,profile_decision:ctx.profile_decision,held_back_candidates:ctx.held_back_candidates,theory_start_phase:"final",method_start_phase:"final"}}:{}),sets:d.sets.map(({learningJob,...v})=>({...v,title:learningJob||v.set_id,questions:v.questions.map(q=>({...q,sources:q.source.map(id=>({...b.sources[id],source_id:id}))}))}))};
}
async function applyEducationOverlay(f){
 const o=await read(R+"/bjoelsen-skole-profile-overlay-v29.json");
 for(const [p,expected] of Object.entries(o.expectedSourceBlobs)){
  const r=spawnSync("git",["hash-object",p],{cwd:ROOT,encoding:"utf8"});
  ensure(r.status===0&&r.stdout.trim()===expected,"education overlay baseline drift: "+p);
 }
 const sp="data/fag/"+f.utdanning.supersetQuizMal,fp="data/fag/"+f.utdanning.fagkart;
 const s=await read(sp),k=await read(fp),c=k.categories.find(x=>x.id===o.fagkartOverlay.category_id);
 ensure(c&&!arr(c.topic_hooks).some(x=>x.id===o.fagkartOverlay.append_topic_hook.id),"education hook collision");
 Object.assign(s,o.supersetOverlay);c.topic_hooks=[...arr(c.topic_hooks),o.fagkartOverlay.append_topic_hook];
 Object.assign(f.utdanning,o.manifestOverlay);
 await write(sp,s);await write(fp,k);
}
async function main(){
 ensure(process.env.GITHUB_ACTIONS==="true"&&process.env.AKERSELVA_DISPOSABLE_PREVIEW==="1"&&process.env.RUNNER_TEMP,"disposable CI only");
 const out=path.resolve(process.env.RUNNER_TEMP,"akerselva-preview");ensure(!out.startsWith(ROOT+path.sep),"outside checkout");await fs.mkdir(out,{recursive:true});
 const report={status:"NOT_ACTIVATED",publication_allowed:false,head:process.env.GITHUB_SHA,targets:{},stages:{},limitations:["Partial source review remains a publication blocker.","Utdanning profile overlay is disposable and provisional; no canonical category promotion.","No PlaceCard, map activation or runtime deployment."]};
 try{
 const [f,m]=await Promise.all([read(F),read(M)]),before=await registry(),ids=new Set(),refs=new Set(),items=[];
 report.stages.baseline=knowledge("--check");ensure(report.stages.baseline.status===0,"baseline Knowledge check failed");
 const baseline=await baselineHashes(ROOT);
 try{await applyEducationOverlay(f);report.stages.educationOverlay="applied_disposable_only"}catch(e){report.stages.educationOverlay={status:"blocked",message:e.message};delete f.utdanning.quizProduction}
 for(const spec of SPECS){
 const n=names(spec),t=report.targets[n.id]={category:n.cat};
 try{
 const [d,raw]=await Promise.all([read(n.draft),read(n.brief)]);
 t.draft=validateDraft(d,raw,m,n,ids,refs);await absent(n.quiz);await absent(n.context);
 ensure(n.cat==="utdanning"||!f[n.cat]?.quizProduction?.targets?.[n.id],"existing registered target");
 const b=temporaryBrief(raw,n),canonical=Boolean(f[n.cat]?.quizProduction);
 if(!canonical)t.context={status:"blocked_no_registered_profile"};
 items.push({n,d,b,t,canonical});
 }catch(e){t.preflight={status:"failed",message:e.message}}
 }
 // Scope canonical audits to candidate targets without changing quiz manifest baseline.
 for(const entry of Object.values(f))if(entry.quizProduction)entry.quizProduction.targets={};
 for(const {n,b,canonical} of items){if(!canonical)continue;
 // Canonical-shaped partial source briefs already present; never overwrite.
 f[n.cat].quizProduction.targets[n.id]={source_brief:"../quiz/production_briefs/"+n.cat+"/"+n.id+".json",context_artifact:"../quiz/production_context/"+n.cat+"/"+n.id+".json",quiz_file:"../quiz/"+n.cat+"/"+n.id+"_sets.json"};
 }
 await write(F,f);
 const staged=[];
 for(const {n,d,b,t,canonical} of items){
 try{
 let ctx=null;
 if(canonical){try{
 ctx=await buildQuizProductionContext({root:ROOT,categoryId:n.cat,targetId:n.id});
 ensure(ctx.profile==="narrow_3x7"&&ctx.claim_bank.length===21&&ctx.required_inputs_loaded.length===7&&ctx.set_plan.every((v,i)=>v.set_id===d.sets[i].set_id&&same(v.claim_ids,d.sets[i].questions.map(q=>q.claim_id))),"context plan mismatch");
 await write(n.context,ctx);t.context={status:"built",profile:ctx.profile,source_review_status:ctx.source_review_status,target_index_resolved:Boolean(ctx.source_files.target_index)};
 }catch(e){ctx=null;t.context={status:"failed",message:e.message};delete f[n.cat].quizProduction.targets[n.id];}}
 const quiz=quizFrom(d,b,n,ctx);await write(n.quiz,quiz);
 const cd=path.join(out,"content",n.id);await fs.mkdir(cd,{recursive:true});await fs.writeFile(path.join(cd,n.id+"_sets.json"),JSON.stringify(quiz));
 const cr=await auditQuizContent({rootDir:cd});
 const issues=["parseErrors","balanceViolations","templateViolations","optionLengthSignals","repeatedOpenings"].flatMap(k=>arr(cr[k]).map(x=>({kind:k,detail:x})));
 t.content={status:issues.length?"failed":"passed",summary:cr.summary,issues};
 staged.push({n,t});
 }catch(e){t.stage={status:"failed",message:e.message};if(canonical)delete f[n.cat].quizProduction.targets[n.id];}
 }
 await write(F,f);
 for(const [k,fn] of [["productionContext",auditQuizProductionContext],["progression",auditQuizProgression],["theory",auditQuizTheoryBinding]]){try{const a=await fn({root:ROOT});report.stages[k]={status:a.status,checked:a.checked,failures:a.failures}}catch(e){report.stages[k]={status:"error",message:e.message}}}
 for(const {n} of staged)m.sets.push({targetId:n.id,categoryId:n.cat,file:n.quiz});
 await write(M,m);report.stages.knowledgeWrite=knowledge("--write");
 if(report.stages.knowledgeWrite.status===0){
 const after=await registry(),missing=[...before.keys()].filter(id=>!after.has(id)),changed=[...before].filter(([id,u])=>after.has(id)&&(after.get(id).canonical_claim!==u.canonical_claim||arr(u.quiz_refs).some(r=>!arr(after.get(id).quiz_refs).includes(r)))).map(([id])=>id);
 report.stages.registry={priorUnits:before.size,currentUnits:after.size,missingOldIds:missing,changedOldClaimsOrRefs:changed};
 for(const {n,t} of staged){const rows=(await read(n.quiz)).sets.flatMap(s=>s.questions);t.knowledge={questions:rows.length,linked:rows.filter(q=>q.knowledge_link_status==="linked"&&arr(q.knowledge_unit_ids).includes(q.primary_knowledge_unit_id)&&q.knowledge_unit_ids.every(id=>after.has(id))).length,concepts:rows.filter(q=>arr(q.concept_ids).length).length};}
 report.stages.knowledgeAudit=knowledge("--audit-only");report.stages.knowledgeCheck=knowledge("--check");
 const audit=await read("reports/knowledge-contract-audit.json");report.stages.globalKnowledgeSummary=audit.summary;
 for(const {n,t} of staged){t.knowledge.warnings=arr(audit.warnings).filter(x=>x.target_id===n.id);t.knowledge.errors=arr(audit.failures).filter(x=>x.target_id===n.id);}
 }
 report.status="PROBE_COMPLETED_NOT_ACTIVATED";
 report.knowledge_pass=staged.length===7&&staged.every(({t})=>t.knowledge?.linked===21&&t.knowledge?.concepts===21&&t.knowledge?.warnings.length===0&&t.knowledge?.errors.length===0)&&["baseline","knowledgeWrite","knowledgeAudit","knowledgeCheck"].every(k=>report.stages[k]?.status===0)&&report.stages.registry?.missingOldIds.length===0&&report.stages.registry?.changedOldClaimsOrRefs.length===0;
 report.canonical_pass=items.filter(x=>x.canonical).length===7&&items.filter(x=>x.canonical).every(x=>x.t.context?.status==="built"&&x.t.content?.status==="passed")&&["productionContext","progression","theory"].every(k=>report.stages[k]?.status==="passed");
 report.technical_pass=report.knowledge_pass&&report.canonical_pass;
 if(report.technical_pass){try{report.stages.candidateExport=await exportCandidates({root:ROOT,out,staged,registry:await registry(),baseline,report})}catch(e){report.stages.candidateExport={status:"failed",message:e.message};report.technical_pass=false;}}
 if(!report.technical_pass)process.exitCode=1;
 }catch(e){report.status="PROBE_BLOCKED_NOT_ACTIVATED";report.error=e.stack||e.message;process.exitCode=1}
 finally{await fs.writeFile(path.join(out,"result.json"),JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2))}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.stack||e.message);process.exitCode=1});
