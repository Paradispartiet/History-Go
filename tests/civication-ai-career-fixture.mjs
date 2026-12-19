import {buildCalendar} from '../js/Civication/ai/calendar-engine.mjs';
import {startPilot} from '../js/Civication/ai/autonomous-pilot.mjs';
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
