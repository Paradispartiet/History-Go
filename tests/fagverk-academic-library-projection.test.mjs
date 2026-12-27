import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {auditReligionReadingActivation} from '../scripts/lib/religion-reading-activation.mjs';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
function runtime(overrides={}){
 const calls=[];
 const c={URL,URLSearchParams,console,location:{href:'https://fixture.invalid/fagverk.html'},document:{currentScript:null},HTMLScriptElement:class{},fetch:async url=>{
  const p=new URL(url).pathname.slice(1);calls.push(p);const f=path.resolve(root,p);
  assert.ok(f.startsWith(root+path.sep),'fetch escapes project');
  if(Object.hasOwn(overrides,p))return {ok:true,status:200,json:async()=>overrides[p]};
  if(!fs.existsSync(f))return {ok:false,status:404,json:async()=>null};
  return {ok:true,status:200,json:async()=>JSON.parse(fs.readFileSync(f,'utf8'))};
 }};
 c.window=c;c.globalThis=c;vm.createContext(c);
 for(const f of ['js/fagverk-subject-core.js','js/fagverk-subject-model.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c,{filename:f});
 return {model:c.HGFagverkSubjectModel,calls};
}

test('religion uses canonical completion and 72 existing articles without replacing legacy navigation',async()=>{
 const {model,calls}=runtime();const legacy=await model.load('religion');
 assert.equal(legacy.emners.length,8);assert.equal(legacy.chapters.length,0);
 assert.ok(!calls.some(p=>p.includes('emneartikler')));
 const library=await model.loadAcademicLibrary('religion');
 assert.equal(library.entries.length,72);assert.equal(new Set(library.entries.map(e=>e.id)).size,72);
 for(const e of library.entries){
  const d=await model.loadAcademicEntry('religion',e.id);
  assert.equal(d.title,e.title);assert.ok(d.blocks.length>0);assert.ok(d.sources.length>0);
 }
 assert.equal((await model.load('religion')).emners.length,8);
 await assert.rejects(model.loadAcademicEntry('religion','../../secret'),/Ukjent lærestoff-ID/);
 assert.ok(!calls.some(p=>p.includes('secret')));
});

test('literature projects 28 existing chapters, 84 modules and 168 topic sections with scoped sources',async()=>{
 const {model}=runtime();const legacy=await model.load('litteratur');assert.equal(legacy.chapters.length,2);
 const lib=await model.loadAcademicLibrary('litteratur');assert.equal(lib.entries.length,28);
 assert.equal(lib.entries.reduce((n,e)=>n+e.chapter.moduleFiles.length,0),84);
 assert.equal(new Set(lib.entries.flatMap(e=>Array.from(e.chapter.coverage_topics))).size,168);
 for(const e of lib.entries){const d=await model.loadAcademicEntry('litteratur',e.id);assert.ok(d.blocks.length>0);assert.ok(d.blocks.every(b=>b.sources.length>0));}
 assert.equal((await model.load('litteratur')).chapters.length,2);
 await assert.rejects(model.loadAcademicEntry('litteratur','missing'),/Ukjent lærestoff-ID/);
});

test('technology reads nested canonical specialization, rejects unrelated subject and leaves status unchanged',async()=>{
 const {model}=runtime();const controls=await model.loadControls();const legacy=await model.load('vitenskap');assert.equal(legacy.emners.length,117);
 const lib=await model.loadAcademicLibrary('vitenskap',{specialization:'teknologi'});
 assert.equal(lib.entries.length,12);assert.equal(lib.entries.reduce((n,e)=>n+e.area.topics.length,0),48);
 for(const e of lib.entries){const d=await model.loadAcademicEntry('vitenskap',e.id,{specialization:'teknologi'});assert.ok(d.blocks.length>0);assert.ok(d.blocks.some(b=>b.sources?.length));}
 assert.equal(controls.manifest.vitenskap.specializations.teknologi.routeStatus,'planned');
 assert.equal((await model.load('vitenskap')).emners.length,117);
 await assert.rejects(model.loadAcademicLibrary('litteratur',{specialization:'teknologi'}),/Ukjent faglig spesialisering/);
});


test('religion reader fails closed before completion and on an incomplete source ledger',async()=>{
 const completionPath='data/fag/religion/religion_university_completion_v1.json';
 const registryPath='data/fag/religion/kilder_religion_canonical_v1.json';
 const completion=JSON.parse(fs.readFileSync(path.join(root,completionPath),'utf8'));
 const registry=JSON.parse(fs.readFileSync(path.join(root,registryPath),'utf8'));
 await assert.rejects(runtime({[completionPath]:{...completion,complete_ready:false}}).model.loadAcademicLibrary('religion'),/sluttporten/);
 await assert.rejects(runtime({[registryPath]:{...registry,source_documents:registry.source_documents.slice(1)}}).model.loadAcademicLibrary('religion'),/Mangler religionsområdets ledger/);
});

test('the historical religion gate verifies current complete reading activation and rejects invalid evidence',()=>{
 const proof=auditReligionReadingActivation(root);
 assert.deepEqual(proof.references,['js/fagverk-subject-model.js']);
 assert.equal(proof.articles,72);assert.equal(proof.claims,432);
 assert.equal(proof.sourceRows,235);assert.equal(proof.methods,18);assert.equal(proof.conceptLinks,72);
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'religion-reader-'));
 try{
  for(const rel of ['data/fag/religion','data/fagverk/religion','js/fagverk-subject-model.js']){
   const dest=path.join(temp,rel);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.cpSync(path.join(root,rel),dest,{recursive:true});
  }
  assert.equal(auditReligionReadingActivation(temp).complete,true);
  function rejectChange(rel,update,error){
   const file=path.join(temp,rel),original=fs.readFileSync(file);
   fs.writeFileSync(file,JSON.stringify(update(JSON.parse(original))));
   try{assert.throws(()=>auditReligionReadingActivation(temp),error);}
   finally{fs.writeFileSync(file,original);}
  }
  rejectChange('data/fag/religion/religion_university_completion_v1.json',d=>({...d,complete_ready:false}),/sluttporten/);
  const readiness=JSON.parse(fs.readFileSync(path.join(temp,'data/fag/religion/religion_university_readiness_v1.json')));
  const article='data/fagverk/religion/emneartikler/'+readiness.production_progress.materialized_topic_ids[0]+'.json';
  rejectChange(article,a=>({...a,source_ids:['unresolved']}),/artikkelkilder/);
  rejectChange(article,a=>({...a,claim_ids:['unresolved']}),/claim/);
  rejectChange(article,a=>({...a,methods_and_limitations:[{method_id:'unresolved'}]}),/metodereferanse/);
  fs.writeFileSync(path.join(temp,'js/unapproved-reader.js'),'const directory="data/fagverk/religion/emneartikler";');
  assert.throws(()=>auditReligionReadingActivation(temp),/ukjent runtimeintegrasjon/);
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});

test('legacy chapter hydration retains parent identity and heading while merging module content', async()=>{
 const context={}; context.globalThis=context; vm.createContext(context);
 vm.runInContext(fs.readFileSync(path.join(root,'js/fagverk-subject-core.js'),'utf8'),context);
 const core=context.HGFagverkSubjectCore;
 const inputs={
  'chapter.json':{id:'parent',chapter_id:'parent-id',title:'Parent title',subtitle:'Parent subtitle',moduleFiles:['first.json','last.json'],claimsFile:'claims.json',sections:[{id:'parent-section'}]},
  'first.json':{id:'first',chapter_id:'first-id',title:'First module',subtitle:'First subtitle',sections:[{id:'first-section'}],concepts:[{id:'a',term:'A'}]},
  'last.json':{id:'last',chapter_id:'last-id',title:'Last module',subtitle:'Last subtitle',sections:[{id:'last-section'}],concepts:[{id:'b',term:'B'}]},
  'claims.json':{claims:[{id:'claim-a'}],sources:[{id:'source-a'}]}
 };
 const read=async p=>JSON.parse(JSON.stringify(inputs[p]));
 const chapter=await core.hydrateChapter({file:'chapter.json'}, read);
 assert.equal(chapter.id,'parent'); assert.equal(chapter.chapter_id,'parent-id');
 assert.equal(chapter.title,'Parent title'); assert.equal(chapter.subtitle,'Parent subtitle');
 assert.deepEqual(Array.from(chapter.sections,s=>s.id),['parent-section','first-section','last-section']);
 assert.deepEqual(Array.from(chapter.concepts,c=>c.id),['a','b']);
 assert.deepEqual(Array.from(chapter.claims,c=>c.id),['claim-a']);
 assert.deepEqual(Array.from(chapter.sources,s=>s.id),['source-a']);
 // Monolithic chapters and legacy data missing root title keep their prior fallback behavior.
 inputs['plain.json']={id:'plain',title:'Plain title',sections:[{id:'plain-section'}]};
 const plain=await core.hydrateChapter({file:'plain.json'},read);
 assert.equal(plain.title,'Plain title'); assert.equal(plain.id,'plain');
 inputs['fallback.json']={id:'fallback',moduleFiles:['first.json']};
 const fallback=await core.hydrateChapter({file:'fallback.json'},read);
 assert.equal(fallback.id,'fallback'); assert.equal(fallback.title,'First module');
});

test('legacy chapter hydration preserves actual Film & TV chapter heading and source links',async()=>{
 const context={}; context.globalThis=context; vm.createContext(context);
 vm.runInContext(fs.readFileSync(path.join(root,'js/fagverk-subject-core.js'),'utf8'),context);
 const core=context.HGFagverkSubjectCore;
 const file='data/fagverk/film_tv/fortelling-synsvinkel-og-sjanger.json';
 const read=async p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
 const parent=await read(file);
 const modules=await Promise.all(parent.moduleFiles.map(read));
 const claims=await read(parent.claimsFile);
 const hydrated=await core.hydrateChapter({file},read);
 for(const key of ['id','chapter_id','title','subtitle'])assert.equal(hydrated[key],parent[key]);
 assert.deepEqual(Array.from(hydrated.sections,s=>s.id),[...(parent.sections||[]),...modules.flatMap(m=>m.sections||[])].map(s=>s.id));
 assert.deepEqual(Array.from(hydrated.claims,c=>c.id),claims.claims.map(c=>c.id));
 assert.deepEqual(Array.from(hydrated.sources,s=>s.id),claims.sources.map(s=>s.id));
});

test('legacy examples with explicit learning tasks project once without altering worked examples', async()=>{
 const context={};context.globalThis=context;vm.createContext(context);
 vm.runInContext(fs.readFileSync(path.join(root,'js/fagverk-subject-core.js'),'utf8'),context);
 const core=context.HGFagverkSubjectCore;
 const sourceExample={title:'Compare cues',task:'Explain alternative hypotheses.',claimIds:['claim-a']};
 const duplicateExisting={title:'Compare data',task:'Name the source limitation.',claimIds:['claim-b']};
 const existingTask={task:'Compare data',prompts:['Name the source limitation.'],claimIds:['claim-b']};
 const worked={title:'Worked analysis',situation:'Defined scenario',analysis:['First step','Second step']};
 const data={
  'parent':{id:'parent',title:'Parent',moduleFiles:['m1','m2'],applicationTasks:[existingTask],workedExamples:[worked]},
  'm1':{examples:[sourceExample,duplicateExisting,{title:'Unrelated sample',scenario:'Not a task'},{title:'No evidence task',task:'Ignore me'}]},
  'm2':{examples:[sourceExample]}
 };
 const before=JSON.stringify(data);
 const h=await core.hydrateChapter({file:'parent'},async p=>data[p]);
 assert.equal(JSON.stringify(data),before,'authored payload never mutated');
 assert.equal(h.examples.length,5);
 assert.equal(h.applicationTasks.length,2);
 assert.deepEqual(JSON.parse(JSON.stringify(h.applicationTasks[0])),existingTask);
 assert.deepEqual(JSON.parse(JSON.stringify(h.applicationTasks[1])),{...sourceExample,task:sourceExample.title,prompts:[sourceExample.task]});
 assert.deepEqual(JSON.parse(JSON.stringify(h.workedExamples)),[worked]);
});

test('all six existing psychology chapters expose 30 previously hidden learning tasks without losing authored rows',async()=>{
 const context={};context.globalThis=context;vm.createContext(context);
 vm.runInContext(fs.readFileSync(path.join(root,'js/fagverk-subject-core.js'),'utf8'),context);
 const core=context.HGFagverkSubjectCore;
 const read=async p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
 const slugs=['psykisk-helse-institusjoner-og-behandling','fagtradisjoner-teori-og-sinnet','utvikling-oppvekst-og-laring','kognisjon-folelser-og-atferd','sosialpsykologi-normalitet-og-stigma','traume-krise-resiliens-og-omsorg'];
 let count=0;
 for(const slug of slugs){
  const file='data/fagverk/psykologi/'+slug+'.json';
  const parent=await read(file);
  const modules=await Promise.all(parent.moduleFiles.map(read));
  const rows=[...parent.examples||[],...modules.flatMap(m=>m.examples||[])];
  const h=await core.hydrateChapter({file},read);
  assert.equal(h.id,parent.id);assert.equal(h.title,parent.title);
  assert.deepEqual(JSON.parse(JSON.stringify(h.examples||[])),rows);
  assert.equal(h.applicationTasks.length,rows.length,slug);
  for(let i=0;i<rows.length;i++){
   assert.equal(h.applicationTasks[i].task,rows[i].title);
   assert.deepEqual(Array.from(h.applicationTasks[i].prompts),[rows[i].task]);
   assert.deepEqual(Array.from(h.applicationTasks[i].claimIds),rows[i].claimIds);
  }
  assert.equal(h.workedExamples.length,0);
  count+=rows.length;
 }
 assert.equal(count,30);
});

test('existing Film, Nature and Literature worked examples and application tasks remain unchanged',async()=>{
 const context={};context.globalThis=context;vm.createContext(context);
 vm.runInContext(fs.readFileSync(path.join(root,'js/fagverk-subject-core.js'),'utf8'),context);
 const core=context.HGFagverkSubjectCore;
 const read=async p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
 const files=['data/fagverk/film_tv/kinoer-visningssteder-og-publikum.json','data/fagverk/natur/okosystem_mangfold_habitat.json','data/fagverk/litteratur/lesekultur_bokdeling_offentlighet.json'];
 for(const file of files){
  const parent=await read(file);
  const modules=await Promise.all((parent.moduleFiles||[]).map(read));
  const worked=[...(parent.workedExamples||[]),...modules.flatMap(m=>m.workedExamples||[])];
  const tasks=[...(parent.applicationTasks||[]),...modules.flatMap(m=>m.applicationTasks||[])];
  const h=await core.hydrateChapter({file},read);
  assert.equal(h.workedExamples.length,worked.length,file);
  assert.equal(h.applicationTasks.length,tasks.length,file);
  assert.deepEqual(Array.from(h.workedExamples,w=>w.title),worked.map(w=>w.title));
  assert.deepEqual(Array.from(h.applicationTasks,w=>w.task),tasks.map(w=>w.task||w.title));
 }
});
