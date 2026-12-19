import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './civication-ai-career-fixture.mjs';
import {startPilot,advancePilot} from '../js/Civication/ai/autonomous-pilot.mjs';
import {dayPlan,reserve} from '../js/Civication/ai/calendar-engine.mjs';
import {societySnapshot} from '../js/Civication/ai/society-metrics.mjs';
import {detachCalendarHistory,restoreCalendarHistory,packCalendarArchive,unpackCalendarArchive} from '../js/Civication/ai/calendar-archive.mjs';
const start=()=>fixture().state;
test('settled detach preserves metrics and all memories, restores exact history',()=>{const full=advancePilot(start(),1440),{state,segment}=detachCalendarHistory(full);assert.equal(state.calendar.legs.length,0);assert.equal(state.calendar.bookings.length,0);assert.deepEqual(state.calendar.agents,full.calendar.agents);assert.deepEqual(societySnapshot(state),societySnapshot(full));assert.deepEqual(restoreCalendarHistory(state,[segment]),full);assert.ok(full.calendar.legs.length>0);});
test('incomplete history, wrong order and changed expense rejected',()=>{const a=detachCalendarHistory(advancePilot(start(),1440));assert.throws(()=>restoreCalendarHistory(a.state,[]));const bad=structuredClone(a.segment);bad.legs[0].priceOre++;assert.throws(()=>restoreCalendarHistory(a.state,[bad]));bad.index=1;assert.throws(()=>restoreCalendarHistory(a.state,[bad]));});
test('archive only at settled midnight',()=>{assert.throws(()=>detachCalendarHistory(advancePilot(start(),30)));const s=advancePilot(start(),1440);s.calendar.legs[0].status='active';assert.throws(()=>detachCalendarHistory(s));});
test('archived day requires explicit restore, current day remains available',()=>{const a=detachCalendarHistory(advancePilot(start(),1440));assert.throws(()=>dayPlan(a.state.calendar,'npc:0',0));assert.deepEqual(dayPlan(a.state.calendar,'npc:0',1),[]);assert.ok(dayPlan(restoreCalendarHistory(a.state,[a.segment]).calendar,'npc:0',0).length>0);});
test('duplicate archived booking ID cannot be reused',()=>{const a=detachCalendarHistory(advancePilot(start(),1440));const r=reserve(a.state.calendar,{bookingId:a.segment.bookings[0].id,eventId:'study',start:1440,members:['npc:0'],accepted:['npc:0']});assert.equal(r.ok,false);assert.equal(r.reason,'duplicate-booking');});
test('two archive boundaries and continuation are equivalent to full history',()=>{let full=start(),compact=start(),segments=[];for(let d=1;d<=3;d++){full=advancePilot(full,d*1440);compact=advancePilot(compact,d*1440);assert.deepEqual(societySnapshot(compact),societySnapshot(full));const a=detachCalendarHistory(compact);compact=a.state;segments.push(a.segment);}assert.deepEqual(restoreCalendarHistory(compact,segments),full);assert.throws(()=>restoreCalendarHistory(compact,segments.slice().reverse()));});
test('envelope reload restores separate state and archive without changing behavior',()=>{const a=detachCalendarHistory(advancePilot(start(),1440));const packed=packCalendarArchive(a.state,[a.segment]),u=unpackCalendarArchive(JSON.parse(JSON.stringify(packed)));assert.deepEqual(u.state,JSON.parse(JSON.stringify(a.state)));assert.deepEqual(u.segments,[a.segment]);assert.deepEqual(advancePilot(u.state,1560),advancePilot(a.state,1560));});
export function populationScenario(){
 const {calendar,profiles,catalog}=fixture(108,{positions:36,advanced:false});
 // Three daily opening hours, aligned with the 120-minute decision grid.
 calendar.places.home.opening=Array.from({length:7},(_,d)=>[d*1440,d*1440+300]);
 calendar.places.home.socialAllowed=true;
 calendar.catalog.chat={id:'chat',kind:'social',placeId:'home',durationMinutes:30,priceOre:0};
 calendar.catalog.group={id:'group',kind:'group',groupKind:'meal',topicId:'service',placeId:'home',durationMinutes:30,priceOre:100};
 for(const p of Object.values(profiles)){p.socialPolicy={enabled:true,initiative:1,openness:1,threshold:.3,receptivity:.8,blockedIds:[]};p.groupPolicy={enabled:true,willingness:1,assertiveness:.5,repair:1,maxPriceOre:1000};}
 return startPilot(calendar,profiles,{synthetic:true,careerCatalog:catalog});
}
export function runPopulation(days=7){
 let s=populationScenario(),segments=[],maxRows=0,rawBytes=0,activeBytes=0;
 for(let d=1;d<=days;d++){
  s=advancePilot(s,d*1440);
  if(societySnapshot(s).ledgerErrors)throw Error('Ledger mismatch');
  maxRows=Math.max(maxRows,s.calendar.legs.length);
  const a=detachCalendarHistory(s);s=a.state;segments.push(a.segment);
 }
 const full=restoreCalendarHistory(s,segments);
 rawBytes=JSON.stringify(full).length;activeBytes=JSON.stringify(s).length;
 return {state:s,segments,full,report:{...societySnapshot(s),days,maxRows,rawJsonCharacters:rawBytes,activeJsonCharacters:activeBytes,archivedLegs:segments.reduce((n,x)=>n+x.legs.length,0)}};
}
test('seven-day 108-character population archive and ledger proof',()=>{const {state,full,report}=runPopulation();assert.equal(report.population,108);assert.equal(report.days,7);assert.equal(report.ledgerErrors,0);assert.ok(report.archivedLegs>0);assert.equal(state.calendar.legs.length,0);assert.deepEqual(societySnapshot(full),societySnapshot(state));assert.ok(report.activeJsonCharacters<report.rawJsonCharacters);console.log('AI population archive proof: '+JSON.stringify(report));});
