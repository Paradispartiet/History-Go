import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalendar} from '../js/Civication/ai/calendar-engine.mjs';
import {startPilot,advancePilot} from '../js/Civication/ai/autonomous-pilot.mjs';
import {gradeExam,observeCareer,runLaborMarket} from '../js/Civication/ai/career-education.mjs';
import {reconcileEconomy} from '../js/Civication/ai/household-economy.mjs';
const questions=[
 {id:'q1',prompt:'Hva gjør du ved uklar bestilling?',options:['Avklar behov','Gjett','Ignorer'],correct:0},
 {id:'q2',prompt:'Hvordan håndteres en feil?',options:['Skjul','Dokumenter og korriger','Slett alt'],correct:1},
 {id:'q3',prompt:'Hva prioriteres ved fare?',options:['Hastighet','Salg','Sikkerhet'],correct:2},
 {id:'q4',prompt:'Hvorfor avtale arbeidsoppgaver?',options:['Forutsigbarhet','Unngå ansvar','Skjule rutiner'],correct:0}
];
export function fixture(n=4,{aptitude=1,positions=2,advanced=true,required=120}={}){
 const agents=Object.fromEntries(Array.from({length:n},(_,i)=>['npc:'+i,{kind:'npc',placeId:'home',homeId:'home',balanceOre:10000,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
 const profiles=Object.fromEntries(Object.keys(agents).map(id=>[id,{needs:{hunger:0,fatigue:0},interests:['service'],economyPolicy:{foodReserveOre:7000,aidDailyCapOre:2000,rentOre:0,fixedOre:0,work:null},careerPolicy:{enabled:true,aptitude}}]));
 const events=[{id:'study',kind:'study',placeId:'home',durationMinutes:60,priceOre:0},{id:'work',kind:'work',placeId:'home',durationMinutes:60,priceOre:0},{id:'meal',kind:'meal',placeId:'home',durationMinutes:30,priceOre:0,relief:100},{id:'rest',kind:'rest',placeId:'home',durationMinutes:60,priceOre:0,relief:100}];
 const courses=[{id:'basic',certificate:'basic-cert',topicId:'service',eventId:'study',requiredMinutes:required,prerequisites:[],questions,passCount:3}];
 if(advanced)courses.push({id:'advanced',certificate:'advanced-cert',topicId:'service',eventId:'study',requiredMinutes:120,prerequisites:['basic-cert'],questions,passCount:3});
 const jobs=[{id:'entry',positions,topicId:'service',eventId:'work',requires:['basic-cert'],wageOrePerHour:18000,weekdays:[0,1,2,3,4],startMinute:0,endMinute:120,opensDay:1}];
 if(advanced)jobs.push({...jobs[0],id:'senior',positions:1,requires:['advanced-cert'],wageOrePerHour:24000,opensDay:2});
 const city={version:1,places:{home:{opening:[[0,168]]}},routes:[]};
 const calendar=buildCalendar({city,hour:0,agents,venues:{home:{capacity:n}}},events);
 return {calendar,profiles,catalog:{courses,jobs},state:startPilot(calendar,profiles,{synthetic:true,careerCatalog:{courses,jobs}})};
}
test('exam grades only valid answers and enforces pass threshold',()=>{const q=fixture().catalog.courses[0];assert.deepEqual(gradeExam(q,[0,1,2,1]),{score:3,total:4,passed:true});assert.equal(gradeExam(q,[1,0,0,0]).passed,false);assert.throws(()=>gradeExam(q,[3,1,2,0]));});
test('no qualification before completed study and test',()=>{const s=advancePilot(fixture().state,30);assert.equal(s.career.actors['npc:0'].certificates.length,0);const t=advancePilot(s,60);assert.equal(t.career.actors['npc:0'].progress.basic,60);assert.equal(t.career.actors['npc:0'].attempts.length,0);const u=advancePilot(t,180);assert.equal(u.career.actors['npc:0'].certificates[0].certificate,'basic-cert');assert.equal(u.career.actors['npc:0'].attempts[0].passed,true);});
test('advanced certificate requires earlier basic certificate',()=>{const s=advancePilot(fixture().state,420);const a=s.career.actors['npc:0'];assert.equal(a.certificates.length,2);assert.ok(a.certificates[1].minute>a.certificates[0].minute);});
test('low aptitude can fail strict exam and must study before retake',()=>{const {calendar,profiles,catalog}=fixture(1,{aptitude:0,advanced:false});catalog.courses[0].passCount=4;let s=startPilot(calendar,profiles,{synthetic:true,careerCatalog:catalog});s=advancePilot(s,180);assert.equal(s.career.actors['npc:0'].attempts[0].passed,false);assert.equal(s.career.actors['npc:0'].certificates.length,0);s=advancePilot(s,300);assert.equal(s.career.actors['npc:0'].attempts.length,1);s=advancePilot(s,420);assert.equal(s.career.actors['npc:0'].attempts.length,2);});
test('limited vacancies and deterministic allocation',()=>{const s=advancePilot(advancePilot(fixture().state,1440),1441);assert.equal(s.career.hires.length,2);assert.equal(Object.values(s.career.actors).filter(a=>a.jobId==='entry').length,2);assert.equal(Object.values(s.career.actors).flatMap(a=>a.applications).filter(a=>a.status==='no-vacancy').length,2);});
test('unqualified actors cannot obtain jobs',()=>{const s=fixture(2,{required:10000}).state;const t=advancePilot(advancePilot(s,1440),1441);assert.equal(t.career.hires.length,0);});
test('promotion preserves accrued wage and fills vacated job',()=>{let s=advancePilot(fixture().state,1440);s=advancePilot(s,2880);const first=s.career.hires[0].actorId;assert.equal(reconcileEconomy(s,first).earnedOre,18000);s=advancePilot(s,3000);assert.equal(s.career.actors[first].jobId,'senior');assert.equal(reconcileEconomy(s,first).earnedOre,42000);assert.equal(Object.values(s.career.actors).filter(a=>a.jobId==='entry').length,2);assert.equal(reconcileEconomy(s,first).ok,true);});
test('reload during study and replay cannot duplicate certificate',()=>{const s=fixture().state,a=advancePilot(s,420),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,30))),420);assert.deepEqual(a.career,b.career);const before=JSON.stringify(b);observeCareer(b);assert.equal(JSON.stringify(b),before);});
test('invalid prerequisite and non-multiple-choice course rejected',()=>{const {calendar,profiles,catalog}=fixture();catalog.courses[0].prerequisites=['advanced-cert'];assert.throws(()=>startPilot(calendar,profiles,{synthetic:true,careerCatalog:catalog}));catalog.courses[0].prerequisites=[];catalog.courses[0].questions=[];assert.throws(()=>startPilot(calendar,profiles,{synthetic:true,careerCatalog:catalog}));});
test('career opt-in requires initially unassigned economy',()=>{const {calendar,profiles,catalog}=fixture();profiles['npc:0'].economyPolicy.work={eventId:'work',wageOrePerHour:18000,weekdays:[0],startMinute:0,endMinute:120};assert.throws(()=>startPilot(calendar,profiles,{synthetic:true,careerCatalog:catalog}));});
test('108 actors obtain certificates, 36 compete successfully for entry jobs',()=>{let s=fixture(108,{positions:36,advanced:false}).state;s=advancePilot(s,1440);s=advancePilot(s,1560);assert.equal(Object.values(s.career.actors).filter(a=>a.certificates.length===1).length,108);assert.equal(s.career.hires.length,36);assert.equal(Object.values(s.career.actors).flatMap(a=>a.applications).filter(a=>a.status==='no-vacancy').length,72);assert.ok(Object.keys(s.career.actors).every(id=>reconcileEconomy(s,id).ok));});
