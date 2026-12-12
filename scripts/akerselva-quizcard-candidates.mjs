// Review-only candidate export from the actual generated quiz and Knowledge registry.
import fs from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {verifyCandidateRuntime} from "./verify-akerselva-quizcard-candidate-dom.mjs";
const selections={
 bentsebrua:[1,2,4,5,6,7,8,10,11,12],
 grunerbrua:[1,3,5,6,7,8,9,10,12,14],
 sagene_brannstasjon:[1,2,4,6,7,8,9,10,13,14],
 voyenbrua:[1,3,4,5,6,8,9,11,12,15],
 sagene_kirke:[1,2,3,4,6,7,9,12,13,14],
 sagene_folkebad:[2,3,4,6,7,8,9,11,13,14],
 bjoelsen_skole:[1,2,3,4,6,10,11,12,13,14]
};
const names={bentsebrua:"Bentsebrua",grunerbrua:"Grünerbrua",sagene_brannstasjon:"Sagene brannstasjon",voyenbrua:"Vøyenbrua",sagene_kirke:"Sagene kirke",sagene_folkebad:"Sagene folkebad",bjoelsen_skole:"Bjølsen skole"};
const fields=["id","quiz_id","question","options","answer","answerIndex","knowledge","difficulty","claim_id","emne_id","knowledge_link_status","primary_knowledge_unit_id","knowledge_unit_ids","concept_ids","term_ids","knowledge_contract_version"];
const ensure=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hash=b=>createHash("sha256").update(b).digest("hex");
export const generatedPaths=["data/knowledge/knowledge_units.generated.json","data/knowledge/concepts.generated.json"];
export async function baselineHashes(root){return Object.fromEntries(await Promise.all(generatedPaths.map(async p=>[p,hash(await fs.readFile(path.join(root,p)))])))}
export function makeCandidateCard(n,quiz,brief,registry){
 ensure(quiz.targetId===n.id&&quiz.categoryId===n.cat&&brief.targetId===n.id,"target identity");
 const ids=selections[n.id]?.map(i=>n.id+"_q_"+String(i).padStart(2,"0"));
 ensure(ids?.length===10&&new Set(ids).size===10,"ten selections");
 const byId=new Map(quiz.sets.flatMap(s=>s.questions).map(q=>[q.id,q])),claims=new Map(brief.claims.map(c=>[c.claim_id,c]));
 const questions=ids.map((id,i)=>{
  const q=byId.get(id),c=claims.get(q?.claim_id);
  ensure(q&&q.question_type==="fact"&&!q.method_id&&!q.topic_hook_id&&!q.theory_ref&&!q.thinker_id,"non-factual card question "+id);
  ensure(c&&same(c.source_ids,q.source)&&q.source.every(s=>brief.sources[s]?.review_status==="reviewed"),"source review or claim mismatch "+id);
  ensure(q.options.length===4&&q.options[q.answerIndex]===q.answer,"answer mismatch "+id);
  ensure(q.knowledge_link_status==="linked"&&q.knowledge_unit_ids?.includes(q.primary_knowledge_unit_id)&&q.knowledge_unit_ids.every(k=>registry.has(k))&&q.concept_ids?.length,"Knowledge missing "+id);
  return {number:i+1,...Object.fromEntries(fields.filter(k=>q[k]!==undefined).map(k=>[k,q[k]])),sourceQuestionId:q.id,sourceQuizId:q.quiz_id,sourceQuizFile:n.quiz,source_urls:q.source,source_refs:q.source};
 });
 const card={card_id:n.cat+"_quizkort_"+n.id+"_20261212",categoryId:n.cat,targetId:n.id,title:names[n.id],subtitle:"Historien på stedet",order:1,format:"single_surface_top10_with_answer_key",questionCount:10,questions,answerKey:questions.map(q=>({number:q.number,answer:q.answer,answerIndex:q.answerIndex})),sourceFile:n.quiz};
 return {collection_id:n.cat+"_"+n.id+"_quizcards_20261212",categoryId:n.cat,title:names[n.id]+" – QuizCard",cardFormatRule:"single_surface_top10_with_answer_key",sourceBasis:"Ti utvalgte faktaspørsmål med Knowledge-paritet fra fullquiz; isolert kandidat, ikke publisert.",production_status:"knowledge_linked_browser_review_pending",cards:[card]};
}
export async function exportCandidates({root,out,staged,registry,baseline,report}){
 ensure(report.technical_pass===true&&staged.length===7,"all seven canonical and Knowledge probes must pass");
 const temp=path.join(out,"candidate-incomplete"),dest=path.join(out,"candidate"),files=[],cards=[];
 const read=async p=>JSON.parse(await fs.readFile(path.join(root,p),"utf8"));
 async function put(relative,bytes){
  const target=path.join(temp,relative);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,bytes);
  files.push({path:relative,bytes:Buffer.byteLength(bytes),sha256:hash(bytes)});
 }
 for(const {n,t} of staged){
  const quiz=await read(n.quiz),brief=await read(n.brief),card=makeCandidateCard(n,quiz,brief,registry);
  const cardPath="data/quizcards/"+n.cat+"/"+n.id+"_quizkort_v1.json";
  try{await fs.access(path.join(root,cardPath));throw Error("existing card "+cardPath)}catch(e){if(e.code!=="ENOENT")throw e}
  await put(n.quiz,await fs.readFile(path.join(root,n.quiz)));await put(n.context,await fs.readFile(path.join(root,n.context)));
  await put(cardPath,JSON.stringify(card,null,2)+"\n");
  cards.push({n,cardPath,card});
  t.quizCard={questions:10,parity:"passed",candidatePath:cardPath,manifestRegistered:false};
 }
 const domChecks=await verifyCandidateRuntime(root,cards);
 for(const p of generatedPaths)await put(p,await fs.readFile(path.join(root,p)));
 await fs.writeFile(path.join(temp,"CANDIDATE_ONLY.json"),JSON.stringify({status:"REVIEW_CANDIDATE_NOT_ACTIVATED",publication_allowed:false,checkoutHead:execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim(),eventHead:report.head,baselineHashes:baseline,files,domChecks,questions:147,quizcards:7,cardQuestions:70,limitations:["Disposable context with temporary curriculum/manifest hashes. Do not apply wholesale. Regenerate against final approved manifests and exact current base.","No active manifests included. Education category card registry absent. Final editorial review, images, place and Fagverk activation, and browser QA remain open."]},null,2)+"\n");
 await fs.rename(temp,dest);
 return {files:files.length,quizFiles:7,contexts:7,quizCards:7,cardQuestions:70,generatedKnowledgeFiles:2,domRenderedCards:domChecks.length,status:"candidate_exported_not_activated"};
}
