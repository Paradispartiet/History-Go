import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
const dict=JSON.parse(fs.readFileSync('data/i18n/content/knowledge/pt.json','utf8'));
const code=fs.readFileSync('js/knowledgePage.js','utf8'), copy=x=>JSON.parse(JSON.stringify(x));
const rows=Object.entries(dict.entries);
const [id,e]=rows.find(([id,x])=>x.subjectId==='by');
const canonical={id,knowledge_unit_id:id,subject_id:e.subjectId,topic:e.source.title,text:e.source.claim,kind:'fact',dimension:'generelt',source:{type:'quiz',target_id:e.owners[0],place_id:e.owners[0],quiz_id:e.quizRefs[0],source_urls:['https://example.test/canonical']},resolved_emne_ids:[],concepts:[]};
async function page(lang,entries,pack=dict){
 const source={subjects:{[e.subjectId]:{subject_id:e.subjectId,label:'By',entries,knowledge_count:entries.length,linked_count:0,unresolved_count:entries.length,emner:[],concepts:[]}},summary:{knowledge_count:entries.length}};
 const d=new JSDOM('<!doctype html><html><body><section id="knowledgeSummary"></section><nav id="knowledgeSubjectNav"></nav><input id="knowledgeSearch"><p id="knowledgeLoading"></p><p id="knowledgeError" hidden></p><main id="knowledgeContent"></main></body></html>',{url:'https://history-go.test/knowledge.html?subject='+e.subjectId,runScripts:'outside-only'}),w=d.window;
 let fetches=0;w.localStorage.setItem('hg_lang',lang);w.HGKnowledgeV2={buildProfile:async()=>source};w.fetch=async url=>{assert.equal(String(url),'data/i18n/content/knowledge/pt.json');fetches++;return {ok:true,json:async()=>pack};};
 w.eval(code);await new Promise(r=>setTimeout(r,40));return {d,w,source,fetches};
}
test('actual Knowledge page shows exact reviewed Portuguese view, preserves original profile and searches both languages',async()=>{
 const {d,w,source,fetches}=await page('pt',[canonical]);try{
  assert.equal(fetches,1);const rendered=w.document.querySelector('[data-knowledge-entry-id="'+id+'"]');
  assert.equal(rendered.querySelector('p').textContent,e.translation.claim);
  assert.equal(rendered.querySelector('strong').textContent,e.translation.title);
  assert.ok([...rendered.querySelectorAll('a')].some(a=>a.href==='https://example.test/canonical'));
  assert.deepEqual(source.subjects[e.subjectId].entries[0],canonical);
  for(const word of [e.translation.claim,e.source.claim]) {const inp=w.document.getElementById('knowledgeSearch');inp.value=word;inp.dispatchEvent(new w.Event('input'));assert.equal(w.document.querySelector('.kv2-search-results [data-knowledge-entry-id] p').textContent,e.translation.claim);}
 }finally{d.window.close()}
});
test('source changed, wrong quiz/owner/subject or non-quiz remain canonical; NB skips optional content fetch',async()=>{
 const variants=[{...canonical,text:canonical.text+'!'},{...canonical,subject_id:'natur'},{...canonical,source:{...canonical.source,quiz_id:'other'}},{...canonical,source:{...canonical.source,place_id:'other'}},{...canonical,source:{...canonical.source,target_id:'other'}},{...canonical,source:{...canonical.source,type:'language_lexicon'}}];
 for(const entry of variants){const {d,w}=await page('pt',[entry]);try{assert.equal(w.document.querySelector('[data-knowledge-entry-id] p').textContent,entry.text);}finally{d.window.close()}}
 const {d,w,fetches}=await page('nb',[canonical]);try{assert.equal(fetches,0);assert.equal(w.document.querySelector('[data-knowledge-entry-id] p').textContent,canonical.text);}finally{d.window.close()}
});
test('all 893 entries are source-bound to the canonical generated registry and exact public quiz reference',()=>{
 const reg=JSON.parse(fs.readFileSync('data/knowledge/knowledge_units.generated.json','utf8')).units;const lookup=new Map(reg.map(x=>[x.knowledge_unit_id,x]));
 const quiz=JSON.parse(fs.readFileSync('data/i18n/content/quizzes/pt.json','utf8')).targets;
 assert.equal(rows.length,893);
 for(const [id,row] of rows){
  const canonical=lookup.get(id);assert.equal(row.subjectId,canonical.subject_id);assert.deepEqual(row.quizRefs,canonical.quiz_refs);assert.deepEqual(row.source,{title:canonical.title,summary:canonical.summary,claim:canonical.canonical_claim});
  assert.ok(row.owners.every(owner=>owner.startsWith('criciuma_')&&row.quizRefs.some(ref=>quiz[owner]?.entries?.[ref])));
  assert.ok(row.translation.title&&row.translation.claim&&row.translation.summary);
 }
});
