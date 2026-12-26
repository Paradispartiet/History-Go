import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { localizePlaceDetails } from '../js/i18n/place-details.mjs';
const pack=JSON.parse(fs.readFileSync(new URL('../data/i18n/content/place-details/pt.json',import.meta.url),'utf8'));
const owners=['criciuma_rio_criciuma','criciuma_parque_ecologico_jose_milanese'];
const roots=['tasks_profile','for_na','training_profile'];
const read=id=>JSON.parse(fs.readFileSync(new URL('../data/runtime/place-open/'+id+'.json',import.meta.url),'utf8')).place;
test('both digitally admitted Nature profiles preserve all task and exercise IDs, URLs, timing, intensity, and physical locks',()=>{
 let count=0;
 for(const id of owners){
   const source=read(id),expected=structuredClone(source);
   for(const row of pack.entries[id].rows.filter(x=>roots.includes(x.path[0]))){
     const parent=row.path.slice(0,-1).reduce((v,k)=>v[k],expected);assert.equal(parent[row.path.at(-1)],row.source);parent[row.path.at(-1)]=row.translation;count++;
   }
   const pt=localizePlaceDetails(source,'pt',pack);
   for(const key of roots)assert.deepEqual(pt[key],expected[key],id+' '+key);
   assert.deepEqual(pt.tasks_profile.tasks.map(x=>x.id),source.tasks_profile.tasks.map(x=>x.id));
   assert.deepEqual(pt.for_na.sources,source.for_na.sources);
   assert.deepEqual(pt.training_profile.exercises.map(({id,duration_minutes,intensity})=>({id,duration_minutes,intensity})),source.training_profile.exercises.map(({id,duration_minutes,intensity})=>({id,duration_minutes,intensity})));
   assert(source.physicalVisitDisabled&&pt.physicalVisitDisabled);
   assert.deepEqual(localizePlaceDetails(pt,'nb',null),source);
 }
 assert.equal(count,54);
});
test('added PT task pack rejects forged safety and progression fields and stale metadata',()=>{
 const id=owners[0],source=read(id),bad=structuredClone(pack);
 bad.entries[id].rows.push({path:['training_profile','exercises',0,'intensity'],source:source.training_profile.exercises[0].intensity,translation:'intensa'});
 assert.deepEqual(localizePlaceDetails(source,'pt',bad).training_profile,source.training_profile);
 const stale=structuredClone(source);stale.for_na.sources[0]+='?changed';
 assert.deepEqual(localizePlaceDetails(stale,'pt',pack).for_na,stale.for_na);
});

test('raw place input to existing task and comparison renderers uses PT display fields, preserves source IDs and digital-only training text',async()=>{
 const {JSDOM}=await import('/workspace/scratch/d6898f9bf1c0/browser-tools/node_modules/jsdom/lib/api.js');
 const rawCard=fs.readFileSync(new URL('../js/ui/place-card.js',import.meta.url),'utf8');
 const from=rawCard.indexOf('function normalizePlaceCardForNa(place)');
 const to=rawCard.indexOf('function placeCardPerfMark(',from);
 assert(from>=0&&to>from);
 for(const id of owners){
  const source=read(id),pt=localizePlaceDetails(source,'pt',pack),dom=new JSDOM('<!doctype html><html><body></body></html>',{runScripts:'outside-only',url:'https://history-go.test/'});
  let locale='pt';const w=dom.window;
  w.HGPlaceOpen={getPlace:()=>source};
  w.HG_I18N={getLang:()=>locale,localizePlace:p=>localizePlaceDetails(p,locale,pack)};
  try{
   w.eval('const normalizePlaceCardStringList=v=>Array.isArray(v)?v.map(x=>String(x).trim()).filter(Boolean):[];const escapePlaceCardHTML=x=>String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");'+rawCard.slice(from,to)+'window.taskRender={tasks:renderPlaceCardTasksProfile,forna:renderPlaceCardForNa,training:renderPlaceCardTrainingProfile};');
   const el=w.document.createElement('div');
   const check=place=>{
    el.innerHTML=w.taskRender.tasks(source);assert.equal(el.querySelector('h2').textContent,place.tasks_profile.title);assert(el.textContent.includes(place.tasks_profile.summary));
    assert.deepEqual([...el.querySelectorAll('[data-task-id]')].map(n=>n.dataset.taskId),place.tasks_profile.tasks.map(t=>t.id));
    for(const x of place.tasks_profile.tasks){assert(el.textContent.includes(x.title));assert(el.textContent.includes(x.instruction));assert(el.textContent.includes(x.why));}
    el.innerHTML=w.taskRender.forna(source);for(const x of [place.for_na.before,place.for_na.now,place.for_na.change,...place.for_na.look_for,...place.for_na.sources])assert(el.textContent.includes(x),x);
    el.innerHTML=w.taskRender.training(source);assert(el.textContent.includes(place.training_profile.safety));assert.deepEqual([...el.querySelectorAll('[data-training-id]')].map(n=>n.dataset.trainingId),place.training_profile.exercises.map(t=>t.id));
    for(const x of place.training_profile.exercises){assert(el.textContent.includes(x.title));assert(el.textContent.includes(x.instruction));assert(el.textContent.includes(x.why));assert(el.textContent.includes(x.intensity));}
   };
   check(pt);locale='nb';check(source);
  }finally{w.close()}
 }
});
