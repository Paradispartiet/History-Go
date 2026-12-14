#!/usr/bin/env node
"use strict";
// Actual game modules, catalog entries and authored friend snapshots.
// Storage, loaded CityMap classifications and runtime queue are fixtures.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");
const storage=new Map();
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
class E{constructor(type,options={}){this.type=type;this.detail=options.detail;}}
const window={localStorage,URL,Event:E,CustomEvent:E,console,addEventListener(){},dispatchEvent(){return true;}};
window.window=window;
const context={window,localStorage,URL,Event:E,CustomEvent:E,console,setTimeout:()=>0};
const scripts=["js/Civication/core/CivicationStorageAdapter.js","js/Civication/core/civicationState.js","js/Civication/core/civicationCalendar.js","js/Civication/systems/day/dayCalendarBridge.js","js/Civication/systems/day/dayProgressionController.js","js/Civication/core/CivicationTravelState.js","js/Civication/systems/CivicationSocialPlaceResolver.js","js/Civication/systems/civicationFriendsEngine.js","js/Civication/systems/civicationRelationshipEngine.js","js/Civication/systems/civicationFriendMessages.js","js/Civication/systems/civicationMailEngine.js","js/Civication/systems/civicationSpatialDayBridge.js"];
for(const p of scripts)vm.runInNewContext(read(p),{...context,document:p.endsWith("dayCalendarBridge.js")?{readyState:"complete"}:undefined});
const cal=window.CivicationCalendar,travel=window.CivicationTravelState,state=window.CivicationState;
const engine=window.CivicationFriendsEngine,messages=window.CivicationFriendMessages,mail=window.CivicationMailEngine,bridge=window.CivicationSpatialDayBridge;
const json=p=>JSON.parse(read(p)),unwrap=j=>Array.isArray(j)?j[0]:j.places?.[0]||j;
const places=[unwrap(json("data/places/by/oslo/places/deichman_bjorvika.json")),unwrap(json("data/places/litteratur/oslo/places_litteratur/deichman_grunerlokka.json"))];
const resolver=window.CivicationSocialPlaceResolver,socialPlaces=places.map(p=>resolver.buildSocialPlaceFromPlace(p));
assert.equal(socialPlaces.every(p=>p?.socialPlaceType==="book_library"),true);
const friends=json("data/Civication/map/friends.json").friends,snapshots=json("data/Civication/map/friendPhaseSnapshots.json").friendPhaseSnapshots;
const locations=resolver.mergeSocialPlacesIntoLocations(json("data/Civication/map/phaseLocations.json").phaseLocations,socialPlaces);
const sara=friends.find(f=>f.id==="friend_demo_03");
const rows=()=>engine.friendSnapshotRows(friends,cal.getPhase(),snapshots,cal.getClock().dayIndex,{locations,socialPlaces});
window.CivicationHistoryGoPlaceLayer={getPlaces:()=>places,getCatalogPlace:id=>places.find(p=>p.id===id)};
window.CivicationCityMap={get:id=>id===places[0].id?{mapFunction:"learning_and_reflection_place",buildingTypeId:"building_public_library_knowledge_house"}:
  id===places[1].id?{mapFunction:"learning_and_reflection_place",buildingTypeId:"building_neighborhood_library"}:
  id==="gamle_deichman"?{mapFunction:"historic_memory_place",buildingTypeId:"building_historic_library_building"}:null};
window.CivicationDailyMailBuilder={inspect:()=>({runtime:{items:[]}})};
window.CivicationNextActionSelector={getCurrent:()=>null};
engine.getCityModel=async()=>({dayIndex:cal.getClock().dayIndex,phase:cal.getPhase(),snapshotPhase:cal.getPhase()==="afternoon"?"leisure":cal.getPhase(),
  friends:rows(),locations,activeLocationIds:engine.activeLocations(locations,cal.getPhase()).map(l=>l.id)});
function prepare(place,kind,start,duration){
  const row=rows().find(r=>r.friend.id===sara.id);
  assert.equal(row.presence.locationId,"place:"+place.id);
  assert.equal(row.presence.source,"snapshot");
  assert.equal(engine.isOpenToContact(row.presence),true);
  const action=engine.handleFriendAction("invite",sara.id,{friend:sara,snapshot:row.presence,phase:cal.getPhase(),locations});
  assert.equal(action.ok,true);
  const p={kind,placeId:place.id,placeName:place.name,dayIndex:cal.getClock().dayIndex,phase:cal.getPhase(),startMinute:start,endMinute:start+duration};
  assert.equal(messages.registerWalkInvitation(action,{...p,endMinute:start+30}).ok,false);
  assert.equal(bridge.canScheduleSocialWalk({...p,placeId:"gamle_deichman"}),false);
  assert.equal(bridge.canScheduleSocialWalk(p),true);
  const invite=messages.registerWalkInvitation(action,p);
  assert.equal(invite.ok,true);
  assert.equal(messages.registerWalkInvitation(action,p).ok,false);
  assert.equal(invite.event.activityProposal.durationMinutes,duration);
  assert.equal(invite.event.activityProposal.costNok,0);
  return invite.event.id;
}
function arriveEarlier(place,phase,minute){
  cal.setClock({phase:"lunch",currentMinutes:780});
  const q=travel.previewMapTravel(place);
  assert.equal(q.ok,true);
  assert.equal(travel.estimateMapTravelMinutes(place.id),q.durationMinutes);
  assert.equal(q.durationMinutes>15,true,"real catalog travel is not a fixed 15-minute trip");
  assert.equal(travel.takeMapTravel(place,q).ok,true);
  assert.equal(cal.getClock().currentMinutes,780+q.durationMinutes);
  assert.equal(travel.estimateMapTravelMinutes(place.id),0);
  assert.equal(cal.getClock().currentMinutes<minute,true);
  cal.setClock({phase,currentMinutes:minute});
}
async function main(){
  state.updateWallet({balance:240,nok_v1:{active:true,version:1,restaurantPurchases:[]}});
  cal.setClock({startDateISO:"2026-01-01",dayIndex:1,phase:"afternoon",currentMinutes:900,dailyFlags:{}});
  assert.equal(bridge.socialActivityPlaceAllowed("library_shared_read","gamle_deichman"),false);
  arriveEarlier(places[0],"afternoon",915);
  const id=prepare(places[0],"library_shared_read",930,45);
  assert.equal(bridge.pendingCultureDeparture(),null,"a proposal alone must not stop the day");
  assert.equal((await messages.simulateWalkInvitationResponse(id)).proposal.status,"accepted");
  assert.equal(bridge.pendingCultureDeparture()?.id,id,"a confirmed shared activity must survive automatic phase advance");
  assert.equal((await window.CivicationDayProgression.advancePhaseIfReady({holdForCulture:true})).advanced,false);
  assert.equal(cal.getClock().currentMinutes,915);
  assert.equal(bridge.canScheduleSocialWalk({kind:"library_shared_study",placeId:places[0].id,placeName:places[0].name,dayIndex:1,phase:"afternoon",startMinute:945,endMinute:1005}),false);
  assert.equal(bridge.socialWalkAction(id,"complete").ok,false);
  assert.equal(bridge.socialWalkAction(id,"wait").ok,true);
  assert.equal(bridge.socialWalkAction(id,"complete").minutes,45);
  assert.equal(cal.getClock().currentMinutes,975);
  assert.equal(bridge.pendingCultureDeparture(),null,"a completed commitment no longer holds the phase");
  assert.equal(bridge.socialWalkAction(id,"complete").ok,false);
  assert.equal(bridge.getLeisureHistory()[0].kind,"shared_reading");
  assert.equal(messages.getSocialRelationship(sara.id).familiarity,1);
  assert.equal(state.getWallet().balance,240);
  cal.resetForNewDay();
  cal.setClock({phase:"evening",currentMinutes:1140});
  arriveEarlier(places[1],"evening",1155);
  const sid=prepare(places[1],"library_shared_study",1170,60);
  const reply=await messages.simulateWalkInvitationResponse(sid);
  assert.equal(reply.proposal.status,"counterproposed");
  assert.equal(reply.proposal.counterStartMinute,1185);
  assert.equal(reply.proposal.counterEndMinute,1245);
  assert.equal(mail.getAcceptedWalkAppointments(2).length,0);
  assert.equal(mail.respondToWalkCounterproposal(sid,true).ok,true);
  assert.equal(bridge.socialWalkAction(sid,"wait").ok,true);
  assert.equal(bridge.socialWalkAction(sid,"complete").minutes,60);
  assert.equal(cal.getClock().currentMinutes,1245);
  assert.equal(bridge.socialWalkAction(sid,"complete").ok,false);
  assert.equal(bridge.getLeisureHistory().length,2);
  assert.equal(bridge.getLeisureHistory()[1].kind,"shared_study");
  assert.equal(bridge.leisureSummary().activityMinutes,105);
  assert.equal(messages.getSocialRelationship(sara.id).familiarity,2);
  assert.equal(state.getWallet().balance,240);
  cal.resetForNewDay();
  assert.equal(bridge.getLeisureHistory().length,2);
  assert.equal(bridge.reconcileLeisureRelationships().every(r=>r.alreadyApplied),true);
  console.log("PASS: shared reading and study duration, counterproposal, history and relationship");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
