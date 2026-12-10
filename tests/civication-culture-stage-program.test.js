#!/usr/bin/env node
"use strict";
// Actual game clock, travel, storage adapter and activity bridge.
// Dated public event snapshots, no ticket transaction or network request.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");
const storage=new Map(),writes=[];
const localStorage={getItem:k=>storage.get(k)??null,setItem(k,v){writes.push(k);storage.set(k,String(v));},removeItem:k=>storage.delete(k)};
class E{constructor(type,options={}){this.type=type;this.detail=options.detail;}}
const window={localStorage,Event:E,CustomEvent:E,console,addEventListener(){},dispatchEvent(){return true;}};
window.window=window;
const context={window,localStorage,Event:E,CustomEvent:E,console,setTimeout:()=>0};
const scripts=["js/Civication/core/CivicationStorageAdapter.js","js/Civication/core/civicationState.js","js/Civication/core/civicationCalendar.js","js/Civication/systems/day/dayCalendarBridge.js","js/Civication/systems/day/dayProgressionController.js","js/Civication/core/CivicationTravelState.js","js/Civication/systems/civicationSpatialDayBridge.js","js/Civication/core/civicationNokBudget.js"];
for(const p of scripts)vm.runInNewContext(read(p),{...context,document:p.endsWith("dayCalendarBridge.js")?{readyState:"complete"}:undefined});
const cal=window.CivicationCalendar,travel=window.CivicationTravelState,state=window.CivicationState;
let bridge=window.CivicationSpatialDayBridge;
const progression=window.CivicationDayProgression;
const raw=JSON.parse(read("data/places/film_tv/oslo/cinemateket_oslo.json")),place=Array.isArray(raw)?raw[0]:raw.places?.[0]||raw;
const other={id:"other",name:"Other",lat:59.9379,lon:10.7516,category:"by"};
const unwrap=r=>Array.isArray(r)?r[0]:r.places?.[0]||r;
const opera=unwrap(JSON.parse(read("data/places/scenekunst/oslo/places_scenekunst/operahuset.json")));
const theatre=unwrap(JSON.parse(read("data/places/scenekunst/oslo/places_scenekunst/oslo_nye_teater_hovedscenen.json")));
const places=[place,other,opera,theatre];
window.CivicationHistoryGoPlaceLayer={getPlaces:()=>places,getCatalogPlace:id=>places.find(p=>p.id===id)};
let rows=[],appointments=[];
window.CivicationDailyMailBuilder={inspect:()=>({runtime:{items:rows}})};
window.CivicationNextActionSelector={getCurrent:()=>null};
window.CivicationMailEngine={getAcceptedWalkAppointments:()=>appointments};
const sn9="oslonye_snofall_20261209",sn12="oslonye_snofall_20261212",orf="opera_orfeus_20261212",fin="opera_finley_20261219",arja19="opera_arya_20261219",arja20="opera_arya_20261220";
const q=id=>bridge.cultureEventQuote(id),clock=()=>cal.getClock(),wallet=()=>state.getWallet();
const day=(dayIndex,phase,currentMinutes)=>cal.setClock({startDateISO:"2026-12-09",dayIndex,phase,currentMinutes,shiftStartMinutes:480,dailyFlags:{},cultureEventProgress:null});
function arrive(p){
  const route=travel.previewMapTravel(p);
  if(route.reason==="already_here"){
    assert.equal(travel.estimateMapTravelMinutes(p.id),0);
    return;
  }
  assert.equal(route.ok,true);
  assert.equal(travel.takeMapTravel(p,route).ok,true);
  assert.equal(clock().currentMinutes,route.arrivalMinute);
  assert.equal(travel.estimateMapTravelMinutes(p.id),0);
}
async function cross(id,from,to,first,second){
  assert.equal(q(id).state,"ready");
  assert.equal(q(id).fromPhase,from);
  assert.equal(q(id).toPhase,to);
  assert.equal(bridge.performCultureEvent(q(id),"complete").reason,"ticket_required");
  const before=wallet().balance;
  const paid=bridge.purchaseCultureTicket(q(id));
  assert.equal(paid.ok,true);
  assert.equal(wallet().balance,before-q(id).priceMinor/100);
  assert.equal(bridge.purchaseCultureTicket(q(id)).ok,false);
  assert.equal(bridge.performCultureEvent(q(id),"complete").minutes,first);
  assert.equal(clock().phase,from);
  assert.equal(q(id).state,"phase_transition");
  assert.equal((await bridge.advanceCultureEventPhase(q(id))).ok,true);
  assert.equal(clock().phase,to);
  assert.equal(q(id).state,"resume");
  assert.equal(bridge.performCultureEvent(q(id),"complete").minutes,second);
  assert.equal(q(id).state,"completed");
  assert.equal(wallet().balance,before-paid.receipt.amountMinor/100);
  const receipt=bridge.getLeisureHistory().find(r=>r.eventId===id);
  assert.equal(receipt.phases.join(","),from+","+to);
  assert.equal(receipt.endMinute-receipt.startMinute,first+second);
  assert.equal(receipt.ticketId,paid.receipt.id);
}
async function main(){
  state.updateWallet({balance:4000,nok_v1:{active:true,version:1,restaurantPurchases:[]}});
  day(1,"afternoon",920);
  assert.equal(q(sn9).placeId,theatre.id);
  assert.equal(q(sn9).duration,125);
  assert.equal(q(sn9).approximateDuration,true);
  assert.equal(q(sn9).priceMinor,81000);
  assert.equal(q(sn9).state,"phase_boundary");
  arrive(theatre);
  cal.setClock({phase:"dinner",currentMinutes:1080});
  await cross(sn9,"dinner","evening",60,65);
  assert.equal(clock().currentMinutes,1205);
  day(4,"lunch",720);
  assert.equal(bridge.cultureEventsToday().length,2);
  arrive(theatre);
  cal.setClock({currentMinutes:840});
  rows=[{status:"queued",event:{id:"afternoon-choice",phase_tag:"afternoon",choices:[{id:"A"}]}}];
  assert.equal(q(sn12).state,"blocked");
  rows=[];
  await cross(sn12,"lunch","afternoon",60,65);
  assert.equal(clock().currentMinutes,965);
  assert.equal(q(orf).priceMinor,19500);
  assert.equal(q(orf).maxPriceMinor,89500);
  assert.equal(q(orf).priceKind,"published_minimum");
  assert.equal(q(orf).duration,170);
  arrive(opera);
  cal.setClock({phase:"dinner",currentMinutes:1080});
  await cross(orf,"dinner","evening",60,110);
  assert.equal(clock().currentMinutes,1250);
  day(11,"lunch",720);
  arrive(opera);
  assert.equal(bridge.cultureEventsToday().length,4);
  cal.setClock({phase:"dinner",currentMinutes:1080});
  assert.equal(q(fin).maxPriceMinor,59500);
  assert.equal(q(arja19).priceMinor,58000);
  await cross(fin,"dinner","evening",60,60);
  assert.equal(q(arja19).state,"missed");
  assert.equal(bridge.purchaseCultureTicket(q(arja19)).ok,false);
  day(12,"afternoon",900);
  arrive(opera);
  cal.setClock({currentMinutes:960});
  assert.equal(q(arja20).duration,140);
  await cross(arja20,"afternoon","dinner",60,80);
  assert.equal(clock().currentMinutes,1100);
  const account=window.CivicationNokBudget.monthlyCashFlow(wallet(),"2026-12");
  assert.equal(account.ok,true);
  assert.equal(account.cultureCents,259000);
  assert.equal(account.restaurantCents,0);
  assert.equal(account.entries.length,5);
  assert.equal(wallet().balance,1410);
  assert.equal(bridge.getLeisureHistory().length,5);
  console.log("PASS: theatre, concert, operetta, adjacent private phase boundaries and separate ticket accounting");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
