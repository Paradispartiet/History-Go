import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const root = new URL('../',import.meta.url);
const read = p => fs.readFileSync(new URL(p,root),'utf8');
const json = p => JSON.parse(read(p));
const coreCode=read('js/fagverk-subject-core.js'), modelCode=read('js/fagverk-subject-model.js');
function harness(mutate=()=>{}) {
 const paths=[];const s={console,URL,URLSearchParams,HTMLScriptElement:class{},location:{href:'https://test.invalid/fagverk.html'},document:{currentScript:null},localStorage:{getItem(){return null}}, fetch:async url=>{const p=new URL(url).pathname.slice(1);paths.push(p);let v;try{v=json(p);}catch{return {ok:false,status:404};}mutate(p,v);return {ok:true,status:200,json:async()=>v};}};s.window=s;s.globalThis=s;vm.runInNewContext(coreCode,s);vm.runInNewContext(modelCode,s);return {model:s.HGFagverkSubjectModel,paths};
}
const articleDir='data/fagverk/religion/emneartikler/';
const readinessPath='data/fag/religion/religion_university_readiness_v1.json';
const completionPath='data/fag/religion/religion_university_completion_v1.json';
const sourcePath='data/fag/religion/kilder_religion_canonical_v1.json';
const matrix=json(readinessPath).required_topics_by_area;
const firstArea=Object.keys(matrix)[0], firstTopic=matrix[firstArea][0];
test('existing 72 exact articles/12 areas resolve with local claims, sources, methods and unchanged foundation',async()=>{
 const {model,paths}=harness(); const m=await model.load('religion');assert.equal(m.universityError,undefined);assert.equal(m.domains.length,4);assert.equal(m.emners.length,8);assert.equal(m.chapters.length,0);assert.equal(m.university.areas.length,12);assert.equal(paths.filter(p=>p.startsWith(articleDir)).length,0);
 let articles=0,claims=0;for(const [area,topics] of Object.entries(matrix)){const packets=await m.university.loadArea(area);assert.equal(packets.length,6);for(const [index,row] of packets.entries()){const id=topics[index];assert.equal(row.article.topic_id,id);assert.deepEqual(JSON.stringify(row.article),JSON.stringify(json(articleDir+id+'.json')));const ss=new Set(row.sources.map(s=>s.id));for(const c of row.claims){assert.equal(c.topic_id,id);assert.ok(c.source_ids.every(x=>ss.has(x)));}for(const method of row.article.methods_and_limitations)assert.ok(m.methodsById.has(method.method_id));articles++;claims+=row.claims.length;}}
 assert.equal(articles,72);assert.equal(claims,432);assert.equal(new Set(paths.filter(p=>p.startsWith(articleDir))).size,72);assert.equal(paths.filter(p=>p.endsWith('/claims.json')&&p.includes('/religion/')).length,12);assert.equal(m.emners.length,8);
 await assert.rejects(m.university.loadArticle(firstArea,'../wrong'),/ukjent/);await assert.rejects(m.university.loadArticle(Object.keys(matrix)[1],firstTopic),/ukjent/);await assert.rejects(m.university.loadArea('nope'),/ukjent/);
});
test('bad completion and source pointers fail closed without taking foundation offline',async()=>{
 for(const mutate of [(p,v)=>{if(p===completionPath)v.complete_ready=false;},(p,v)=>{if(p===sourcePath)v.source_documents[0]='../../wrong.json';}]){const {model,paths}=harness(mutate);const m=await model.load('religion');assert.equal(m.emners.length,8);assert.equal(m.university,undefined);assert.ok(m.universityError);assert.ok(!paths.includes('../../wrong.json'));}
});
test('article identity and source/claim corruption are rejected, foundation remains',async()=>{
 for(const mutate of [(p,v)=>{if(p===articleDir+firstTopic+'.json')v.area_id='wrong';},(p,v)=>{if(p===articleDir+firstTopic+'.json')v.source_ids[0]='missing-source';},(p,v)=>{if(p===articleDir+firstTopic+'.json')v.claim_ids[0]='missing-claim';},(p,v)=>{if(p===articleDir+firstTopic+'.json')v.theories_researchers_and_findings[0].claim_ids=['wrong'];},(p,v)=>{if(p===articleDir+firstTopic+'.json')v.documented_cases_or_teaching_scenarios[0].case_status='unknown';},(p,v)=>{if(p.endsWith('/claims.json')&&p.includes('/religion/'))v.claims[0].source_ids=['not-there'];}]){const {model}=harness(mutate);const m=await model.load('religion');assert.ok(m.university,m.universityError);await assert.rejects(m.university.loadArticle(firstArea,firstTopic),/Religion:/);assert.equal(m.emners.length,8);}
});
