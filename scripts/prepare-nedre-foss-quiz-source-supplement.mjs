import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const files=["data/quiz/historie/nedre_foss_sets.json","data/quiz/production_briefs/historie/nedre_foss.json","data/quizcards/historie/nedre_foss_quizcard_v1.json"];
function patch(quiz,brief,card){
  const check=(v,m)=>{if(!v)throw Error(m)};
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const clone=x=>JSON.parse(JSON.stringify(x));
  const url="https://blogg.oslobyarkiv.no/blog/2016/02/25/kongelig-bevilling-fra-1651/";
  const source={url,review_status:"reviewed",review_note:"Oslo byarkiv: enerett til kornmaling og Bjølsen Valsemølles kjøp av Nedre Foss mølle i 1927.",source_type:"historical_reference",reviewed_at:"2026-12-04"};
  const ids=["nedre_foss_v1_s1_q7","nedre_foss_v1_s3_q1"];
  const answers=["Kornmaling","Bjølsen Valsemølle"];
  const questions=quiz.sets.flatMap(s=>s.questions);
  check(quiz.targetId==="nedre_foss"&&brief.targetId==="nedre_foss"&&card.cards.length===1&&card.cards[0].targetId==="nedre_foss","Unexpected target");
  check(questions.length===28&&card.cards[0].questions.length===10,"Unexpected question count");
  check(!quiz.sources.B&&!brief.sources.B,"B source already exists");
  quiz.sources.B=url;brief.sources.B=source;
  for(const [i,id] of ids.entries()){
    const matches=questions.filter(q=>q.id===id);
    check(matches.length===1,"Missing/duplicate quiz question "+id);
    const q=matches[0];check(q.answer===answers[i]&&q.knowledge_link_status==="linked","Answer/link changed");
    const claims=brief.claims.filter(x=>x.claim_id===q.claim_id);
    const proposed=brief.proposed_questions.filter(x=>x.claim_id===q.claim_id);
    const cards=card.cards[0].questions.filter(x=>x.sourceQuestionId===id);
    check(claims.length===1&&proposed.length===1&&cards.length===1,"Brief/card parity missing");
    const c=cards[0];check(c.sourceQuizId===q.quiz_id&&c.answer===q.answer&&same(c.knowledge_unit_ids,q.knowledge_unit_ids),"Card identity changed");
    check(same(c.source_urls,q.source_urls)&&same(c.source_refs,q.source_urls)&&same(c.sources,q.sources)&&same(c.source,q.source)&&same(c.knowledge_link_evidence,q.knowledge_link_evidence),"Source metadata mismatch");
    check(same(claims[0].source_ids,q.source)&&same(proposed[0].source_ids,q.source),"Brief source mismatch");
    check(!q.source_urls.includes(url)&&!q.source.includes("B")&&!q.knowledge_link_evidence.sourceUrls.includes(url),"Source already present");
    q.source.push("B");q.source_urls.push(url);q.sources.push({...source,source_id:"src_nedre_foss_b",claim_basis:q.claim_basis});q.knowledge_link_evidence.sourceUrls.push(url);
    claims[0].source_ids.push("B");proposed[0].source_ids.push("B");
    for(const key of ["source","source_urls","sources","knowledge_link_evidence"])c[key]=clone(q[key]);
    c.source_refs=[...q.source_urls];
  }
  return {quiz,brief,card};
}
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
assert.equal(execFileSync('git',['hash-object',files[0]],{encoding:'utf8'}).trim(),'a28f3e33c7e58e7646ef905261a7fdb3bd65cd10','Quiz changed after reviewed baseline');
const before=files.map(read);
const {quiz,brief,card}=patch(...JSON.parse(JSON.stringify(before)));
const after=[quiz,brief,card];
const sourceKeys=new Set(['source','source_urls','sources','knowledge_link_evidence','source_refs']);
const strip=q=>Object.fromEntries(Object.entries(q).filter(([k])=>!sourceKeys.has(k)));
assert.deepEqual(quiz.sets.flatMap(s=>s.questions).map(strip),before[0].sets.flatMap(s=>s.questions).map(strip));
assert.deepEqual(card.cards[0].questions.map(strip),before[2].cards[0].questions.map(strip));
if(!process.argv.includes('--write')){console.log('PASS: dry-run, two source supplements, stable questions, answers, IDs and Knowledge IDs');process.exit(0);}
for(const [i,p] of files.entries())fs.writeFileSync(p,JSON.stringify(after[i],null,2)+'\n');
// Run canonical quiz-context and Knowledge regeneration/checks in the integration job before committing. Inspect all generated diffs; do not change unrelated records.
console.log('Source metadata written; canonical context and Knowledge regeneration and validation still required.');
