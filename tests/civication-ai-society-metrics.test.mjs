import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './civication-ai-career-fixture.mjs';
import {startPilot,advancePilot} from '../js/Civication/ai/autonomous-pilot.mjs';
import {jobCapacity,runLaborMarket} from '../js/Civication/ai/career-education.mjs';
import {reconcileEconomy} from '../js/Civication/ai/household-economy.mjs';
import {societySnapshot} from '../js/Civication/ai/society-metrics.mjs';
function scenario(n=4){
 const {calendar,profiles,catalog}=fixture(n,{positions:2,advanced:false});
 catalog.marketChanges=[{jobId:'entry',day:3,positions:0},{jobId:'entry',day:5,positions:1},{jobId:'entry',day:8,positions:3}];
 return startPilot(calendar,profiles,{synthetic:true,careerCatalog:catalog});
}
function until(s,target){while(s.calendar.minute<target)s=advancePilot(s,Math.min(target,s.calendar.minute+1440));return s;}
test('dated capacity changes apply only on their effective date',()=>{const s=scenario(),j=s.career.catalog.jobs[0];assert.deepEqual([0,1,2,3,4,5,7,8].map(day=>jobCapacity(s.career,j,day)),[0,2,2,0,0,1,1,3]);});
test('closure ends employment but preserves past wages and certificates',()=>{let s=until(scenario(),3*1440);const id=s.career.hires[0].actorId,w=reconcileEconomy(s,id).earnedOre;assert.equal(w,36000);s=advancePilot(s,3*1440+120);assert.equal(s.career.losses.length,2);assert.equal(s.career.actors[id].jobId,null);assert.equal(s.profiles[id].economyPolicy.work,null);assert.equal(reconcileEconomy(s,id).earnedOre,w);assert.equal(s.career.actors[id].certificates.length,1);assert.equal(s.calendar.agents[id].memory.filter(m=>m.kind==='job-loss').length,1);});
test('reopening and expansion create new jobs without duplicate assignment',()=>{const s=until(scenario(),8*1440+120);assert.equal(s.career.losses.length,2);assert.equal(s.career.hires.length,5);assert.equal(societySnapshot(s).employed,3);assert.ok(Object.keys(s.career.actors).every(id=>reconcileEconomy(s,id).ok));});
test('partial contraction retains earliest hires deterministically',()=>{const {calendar,profiles,catalog}=fixture(4,{positions:3,advanced:false});catalog.marketChanges=[{jobId:'entry',day:3,positions:1}];let s=startPilot(calendar,profiles,{synthetic:true,careerCatalog:catalog});s=until(s,3*1440+1);assert.equal(s.career.losses.length,2);assert.equal(s.career.actors[s.career.hires[0].actorId].jobId,'entry');});
test('duplicate market day does not repeat losses',()=>{const s=until(scenario(),3*1440);runLaborMarket(s);const before=JSON.stringify(s);runLaborMarket(s);assert.equal(JSON.stringify(s),before);});
test('invalid and duplicate capacity changes rejected',()=>{const {calendar,profiles,catalog}=fixture();for(const changes of [[{jobId:'unknown',day:3,positions:0}],[{jobId:'entry',day:3,positions:-1}],[{jobId:'entry',day:0,positions:0}],[{jobId:'entry',day:3,positions:0},{jobId:'entry',day:3,positions:2}]]){catalog.marketChanges=changes;assert.throws(()=>startPilot(calendar,profiles,{synthetic:true,careerCatalog:catalog}));}});
test('sparse answer array fails validation',()=>{const s=scenario(),q=s.career.catalog.courses[0];const arr=Array(4);arr[0]=0;assert.throws(()=>{ /* exercised via imported grader below */ grade(q,arr); });});
import {gradeExam as grade} from '../js/Civication/ai/career-education.mjs';
test('read-only metrics preserve state and expose inequality and reconciliation',()=>{const s=until(scenario(),8*1440+120),before=JSON.stringify(s),m=societySnapshot(s);assert.equal(JSON.stringify(s),before);assert.equal(m.population,4);assert.equal(m.qualified,4);assert.equal(m.positions,3);assert.equal(m.employed,3);assert.equal(m.ledgerErrors,0);assert.ok(m.cashGini>=0&&m.cashGini<=1);assert.equal(m.jobLosses,2);});
test('longitudinal replay across job closure is deterministic',()=>{const s=until(scenario(),3*1440),a=advancePilot(s,3*1440+120),b=advancePilot(JSON.parse(JSON.stringify(s)),3*1440+120);assert.deepEqual(a,b);});
export function integratedScenario(){
 const {calendar,profiles,catalog}=fixture(6,{positions:3,advanced:true});
 catalog.marketChanges=[{jobId:'entry',day:5,positions:1},{jobId:'entry',day:10,positions:4}];
 calendar.places.home.socialAllowed=true;
 calendar.catalog.chat={id:'chat',kind:'social',placeId:'home',durationMinutes:30,priceOre:0};
 calendar.catalog.group={id:'group',kind:'group',groupKind:'meal',topicId:'service',placeId:'home',durationMinutes:30,priceOre:500};
 for(const p of Object.values(profiles)){
  p.socialPolicy={enabled:true,initiative:1,openness:1,threshold:.3,receptivity:.8,blockedIds:[]};
  p.groupPolicy={enabled:true,willingness:1,assertiveness:.5,repair:1,maxPriceOre:1000};
 }
 return startPilot(calendar,profiles,{synthetic:true,careerCatalog:catalog});
}
test('fourteen-day integrated society: work, education, social and household systems reconcile',()=>{
 let s=integratedScenario();const history=[];
 for(let day=0;day<14;day++){
  s=until(s,day*1440+120);history.push(societySnapshot(s));
  assert.equal(history.at(-1).ledgerErrors,0);
  assert.ok(history.at(-1).employed<=history.at(-1).positions);
 }
 const m=history.at(-1);
 assert.equal(m.population,6);assert.equal(m.certificates,12);
 assert.ok(m.jobLosses>0&&m.promotions>0&&m.paidWagesOre>0&&m.groupActivities>0&&m.conversations>0);
 assert.ok(m.cashGini>=0&&m.cashGini<=1);
});

import {createSocietyPreview,advanceSocietyPreview,societyPreviewView} from '../js/Civication/ai/society-preview.mjs';
import {mountSocietyPilot} from '../js/Civication/ui/CivicationSocietyPilot.mjs';
test('9D-integration society preview uses actual isolated clock and reconciled accounts',()=>{
 const s=createSocietyPreview(),before=JSON.stringify(s),v=societyPreviewView(s);
 assert.equal(v.population,12);assert.equal(v.cashOre,3600000);assert.equal(v.ledgerErrors,0);
 const t=advanceSocietyPreview(s,1440),q=societyPreviewView(t);
 assert.equal(q.minute,1440);assert.equal(q.accountCount,12);assert.equal(q.ledgerErrors,0);assert.ok(q.completedEvents>0);assert.ok(q.earnedOre>0);assert.ok(q.spentOre>0);
 assert.equal(JSON.stringify(s),before);
 assert.deepEqual(societyPreviewView(JSON.parse(JSON.stringify(t))),q);
 assert.throws(()=>advanceSocietyPreview(s,1441));assert.throws(()=>createSocietyPreview(109));
});
test('9D-integration society preview panel requires explicit mount and never writes player state',()=>{
 const make=tag=>({tag,children:[],textContent:'',disabled:false,appendChild(e){this.children.push(e);},replaceChildren(){this.children=[];},setAttribute(){},addEventListener(k,f){this[k]=f;}});
 const panel=make('main'),find=(e,id)=>e.id===id?e:e.children.map(x=>find(x,id)).find(Boolean);
 const doc={createElement:make,getElementById(id){return id==='civiLifestorySection'?panel:find(panel,id);}};
 assert.equal(mountSocietyPilot(doc),true);assert.equal(mountSocietyPilot(doc),false);
 const section=find(panel,'civiSocietyPreview'),buttons=section.children.find(x=>x.tag==='div').children;
 assert.equal(buttons[1].disabled,true);buttons[0].click();assert.equal(buttons[0].disabled,true);assert.equal(buttons[1].disabled,false);
 buttons[1].click();assert.ok(section.children.some(x=>x.textContent.includes('oppdatert')));
 assert.equal(mountSocietyPilot({getElementById:()=>null}),false);
});

test('society preview 108-person mode has unique independent accounts and projected calendar rows',()=>{
 const s=createSocietyPreview(108),v=societyPreviewView(s);
 assert.equal(v.population,108);assert.equal(v.accountCount,108);assert.equal(v.ledgerErrors,0);
 assert.equal(new Set(v.people.map(p=>p.id)).size,108);
 assert.equal(v.cashOre,32400000);
 assert.ok(v.people.every(p=>p.dayActivities.length===0));
 const t=advanceSocietyPreview(s,120),before=JSON.stringify(t),q=societyPreviewView(t);
 assert.equal(q.minute,120);assert.equal(q.activityDay,0);assert.equal(q.ledgerErrors,0);
 assert.equal(q.people.length,108);assert.equal(JSON.stringify(t),before);
 for(const p of q.people){
  const actual=t.calendar.legs.filter(l=>l.actorId===p.id&&l.status!=='cancelled'&&l.start<1440&&l.end>0);
  assert.deepEqual(p.dayActivities.map(l=>l.id).sort(),actual.map(l=>l.id).sort());
  assert.ok(p.dayActivities.every((l,i,arr)=>i===0||l.start>=arr[i-1].start));
 }
 assert.ok(q.people.some(p=>p.dayActivities.length>0));
});
test('society preview day boundary displays the day just simulated and preserves previous state',()=>{
 const s=createSocietyPreview(2),t=advanceSocietyPreview(s,1440);
 assert.equal(societyPreviewView(t).activityDay,0);
 const q=societyPreviewView(advanceSocietyPreview(t,120));assert.equal(q.activityDay,1);
 assert.equal(societyPreviewView(t).minute,1440);
 for(const p of q.people)assert.ok(p.dayActivities.every(l=>l.start<2880&&l.end>1440));
});

test('society preview worker protocol preserves state after rejected commands',async()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'self');
 const replies=[];let receive;
 Object.defineProperty(globalThis,'self',{configurable:true,value:{addEventListener(type,fn){assert.equal(type,'message');receive=fn;},postMessage(message){replies.push(message);}}});
 try{
  await import('../js/Civication/ai/society-preview-worker.mjs');
  const send=data=>{receive({data});return replies.at(-1);};
  assert.equal(send({id:1,action:'advance',minutes:120}).ok,false);
  const start=send({id:2,action:'start',count:108});
  assert.equal(start.id,2);assert.equal(start.ok,true);assert.equal(start.view.population,108);
  assert.equal(send({id:3,action:'start',count:12}).ok,false);
  assert.equal(send({id:4,action:'advance',minutes:1441}).ok,false);
  const advanced=send({id:5,action:'advance',minutes:120});
  assert.equal(advanced.ok,true);assert.equal(advanced.id,5);
  assert.deepEqual(advanced.view,societyPreviewView(advanceSocietyPreview(createSocietyPreview(108),120)));
  assert.equal(advanced.view.ledgerErrors,0);
 }finally{if(previous)Object.defineProperty(globalThis,'self',previous);else delete globalThis.self;}
});

test('society preview asynchronous controls prevent duplicate requests and pause automatic advance',async()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'Worker');
 const requests=[];let worker;
 class FakeWorker{
  constructor(){worker=this;this.handlers={};}
  addEventListener(type,fn){this.handlers[type]=fn;}
  postMessage(data){requests.push(data);}
  reply(data){this.handlers.message({data});}
  terminate(){}
 }
 Object.defineProperty(globalThis,'Worker',{configurable:true,value:FakeWorker});
 try{
  const make=tag=>({tag,children:[],textContent:'',disabled:false,appendChild(e){this.children.push(e);},replaceChildren(){this.children=[];},setAttribute(){},addEventListener(k,f){this[k]=f;}});
  const panel=make('main'),find=(e,id)=>e.id===id?e:e.children.map(x=>find(x,id)).find(Boolean);
  const doc={createElement:make,getElementById(id){return id==='civiLifestorySection'?panel:find(panel,id);}};
  assert.equal(mountSocietyPilot(doc),true);
  const buttons=find(panel,'civiSocietyPreview').children.find(x=>x.tag==='div').children;
  const [start,two,day,large,auto,pause]=buttons;
  large.click();large.click();assert.equal(requests.length,1);assert.equal(start.disabled,true);
  const s=createSocietyPreview(108);
  worker.reply({id:999,ok:true,view:societyPreviewView(s)});assert.equal(auto.disabled,true);
  worker.reply({id:requests[0].id,ok:true,view:societyPreviewView(s)});
  assert.equal(auto.disabled,false);assert.equal(two.disabled,false);
  auto.click();assert.equal(requests.length,2);assert.equal(requests[1].minutes,1440);
  assert.equal(pause.disabled,false);assert.equal(day.disabled,true);
  pause.click();assert.equal(pause.disabled,true);
  const view={...societyPreviewView(s),minute:1440};
  worker.reply({id:requests[1].id,ok:true,view});
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(requests.length,2);assert.equal(auto.disabled,false);
  auto.click();assert.equal(requests.length,3);
  worker.reply({id:requests[2].id,ok:false,error:'test rejection'});
  assert.equal(auto.disabled,false);assert.equal(pause.disabled,true);
 }finally{if(previous)Object.defineProperty(globalThis,'Worker',previous);else delete globalThis.Worker;}
});
