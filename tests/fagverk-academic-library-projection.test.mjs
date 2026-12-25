import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
function runtime(){
 const calls=[];
 const c={URL,URLSearchParams,console,location:{href:'https://fixture.invalid/fagverk.html'},document:{currentScript:null},HTMLScriptElement:class{},fetch:async url=>{
  const p=new URL(url).pathname.slice(1);calls.push(p);const f=path.resolve(root,p);
  assert.ok(f.startsWith(root+path.sep),'fetch escapes project');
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
