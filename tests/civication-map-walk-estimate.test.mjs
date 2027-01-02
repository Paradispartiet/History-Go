import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
const read = p => fs.readFileSync(p,"utf8");
const ids=["deichman_grunerlokka","sofienbergparken","lesekiosk_8_radhusgata_28","munch_museet","youngstorget","myralokka","akershus_festning","nasjonalmuseet","oslo_radhus","oslo_s","stortinget"];
const places=ids.map(id=>JSON.parse(read("data/runtime/place-open/"+id+".json")).place);
const [origin,near,far,munch,young]=places;
const stateSource=read("js/Civication/core/CivicationTravelState.js");
const menuSource=read("js/Civication/ui/CivicationHistoryGoPlaceLayer.js");
const defaultOrigin={placeId:origin.id,placeName:origin.name,origin:"history_go_place",status:"arrived",dayIndex:32,calendarMinute:934,arrivedAt:"2027-01-01T05:09:00.000Z"};
const keys=["hg_civi_calendar_v1","hg_civi_travel_v1","visited_places","quiz_progress","merits_by_category"];
const fixture=({minute=979,phase="afternoon",location=defaultOrigin,isLoggedIn=false}={})=>{
 const dom=new JSDOM('<body class="civi-app"><div id="civiMapWorld"></div></body>',{url:"https://history-go.test/Civication.html",runScripts:"outside-only",pretendToBeVisual:true,virtualConsole:new VirtualConsole()});
 const w=dom.window;
 w.PLACES=places.map(p=>({...p}));
 w.eval(read("js/Civication/core/CivicationStorageAdapter.js"));
 w.eval(read("js/Civication/core/civicationCalendar.js"));
 w.eval(read("js/Civication/systems/day/dayCalendarBridge.js"));
 w.eval(stateSource);
 const C=w.CivicationCalendar,T=w.CivicationTravelState;
 // Existing bridge initializes on DOMContentLoaded. We dispatch its real init
 // in this isolated source test before reading the phase model.
 w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
 C.setClock({dayIndex:32,currentMinutes:minute,phase,phaseStatus:"open",isLoggedIn,shiftStartMinutes:480,shiftEndMinutes:960});
 T.setState({currentLocation:location});
 w.localStorage.setItem("visited_places","[]");
 w.localStorage.setItem("quiz_progress","{}");
 w.localStorage.setItem("merits_by_category","{}");
 return {dom,w,C,T,close:()=>dom.window.close(),snap:()=>keys.map(k=>w.localStorage.getItem(k))};
};

test("actual canonical Oslo coordinates give realistic different estimates and no preview writes",()=>{
 const h=fixture();try{
  const before=h.snap();
  const short=h.T.previewMapWalk(near.id),long=h.T.previewMapWalk(far.id);
  assert.equal(short.ok,true);assert.equal(short.distanceMeters,420);assert.equal(short.durationMinutes,6);assert.equal(short.arrivalMinute,985);
  assert.equal(long.ok,true);assert.equal(long.distanceMeters,2123);assert.equal(long.durationMinutes,29);assert.equal(long.arrivalMinute,1008);
  assert.equal(long.estimateMethod,"walking_detour_estimate_v1");
  assert.deepEqual(h.snap(),before,"forecast never writes state");
 }finally{h.close()}
});
test("explicit confirmed walking consumes exact minutes once, one receipt and no History Go progress",()=>{
 const h=fixture();try{
  const q=h.T.previewMapWalk(near.id);
  const result=h.T.confirmMapWalk(near.id,q);
  assert.equal(result.ok,true);
  assert.equal(h.C.getClock().currentMinutes,985);
  assert.equal(h.C.getClock().dayIndex,32);assert.equal(h.C.getClock().phase,"afternoon");
  assert.equal(h.T.getCurrentLocation().placeId,near.id);
  assert.equal(h.T.getCurrentLocation().calendarMinute,985);
  assert.equal(h.T.getState().travelLog.length,1);
  const receipt=h.T.getState().travelLog[0];
  assert.equal(receipt.currentLocation.durationMinutes,6);
  assert.equal(receipt.currentLocation.distanceMeters,420);
  assert.equal(receipt.previousLocation.placeId,origin.id);
  const after=h.snap();
  // Recreate the module from the same stored state (no fabricated receipt).
  h.w.eval(stateSource);
  const restarted=h.w.CivicationTravelState;
  assert.equal(restarted.confirmMapWalk(near.id,q).reason,"already_here");
  assert.deepEqual(h.snap(),after);
  assert.equal(h.w.localStorage.getItem("visited_places"),"[]");
  assert.equal(h.w.localStorage.getItem("quiz_progress"),"{}");
  assert.equal(h.w.localStorage.getItem("merits_by_category"),"{}");
 }finally{h.close()}
});
test("unknown origin, old day, unverified place, active trip, open shift and phase crossing remain request-only",()=>{
 for(const [setup,target,reason] of [
  [{location:null},far.id,"origin_unverified"],
  [{location:{...defaultOrigin,dayIndex:31}},far.id,"origin_unverified"],
  [{location:{...defaultOrigin,origin:"simulated_friend_home"}},far.id,"origin_unverified"],
  [{minute:1019},far.id,"phase_boundary"],
  [{isLoggedIn:true},far.id,"work_shift"]
 ]){
  const h=fixture(setup);try{const before=h.snap();assert.equal(h.T.previewMapWalk(target).reason,reason);assert.equal(h.T.confirmMapWalk(target,{}).reason,reason);assert.deepEqual(h.snap(),before)}finally{h.close()}
 }
 const h=fixture();try{
  h.w.PLACES.push({...far,id:"unverified-test",coordStatus:"candidate"});
  assert.equal(h.T.previewMapWalk("unverified-test").reason,"coordinates_unverified");
  h.T.updateState({activeTrip:{kind:"map_walk"}});assert.equal(h.T.previewMapWalk(far.id).reason,"active_trip");
  const before=h.snap();
  h.T.handleTravelRequest({placeId:far.id,place:far,source:"CivicationHistoryGoPlaceLayer"});
  assert.deepEqual(h.snap(),before,"request cannot replace an already-started trip");
  h.w.eval(menuSource);h.w.CivicationHistoryGoPlaceLayer.openPlaceMenu(far);
  assert.equal(h.w.document.querySelector('[data-place-action="travel"]').disabled,true);
 }finally{h.close()}
});
test("stale clock quote and explicit appointment conflict never consume time",()=>{
 const h=fixture();try{
  const old=h.T.previewMapWalk(far.id);h.C.advanceByMinutes(1);
  const before=h.snap();assert.equal(h.T.confirmMapWalk(far.id,old).reason,"stale_quote");assert.deepEqual(h.snap(),before);
  h.w.CivicationSpatialDayBridge={getDayPlan:()=>[{state:"now",phase:"afternoon",map_context:{relevance:"required",place_id:young.id}}]};
  assert.equal(h.T.previewMapWalk(far.id).reason,"appointment_conflict");
  assert.equal(h.T.previewMapWalk(young.id).ok,true);
  delete h.w.CivicationSpatialDayBridge;
  h.w.CivicationDailyMailBuilder={inspect:()=>({runtime:{calendar_day:32,items:[{status:"pending",event:{spatial_appointment:{day_index:32,place_id:near.id,deadline_minute:990}}}]}})};
  assert.equal(h.T.previewMapWalk(far.id).reason,"appointment_conflict");
  assert.equal(h.T.previewMapWalk(near.id).ok,true,"can walk directly to appointment before deadline");
  assert.deepEqual(h.snap(),before);
 }finally{h.close()}
});
test("use verified matching walking route when available; reject stale, wrong mode/reversed evidence",()=>{
 const h=fixture();try{
  const route={travelMode:"walking",routingStatus:"verified_route",geometryRevision:"ors-geometry-v1-12345678",
    waypoints:[{latitude:origin.lat,longitude:origin.lon,address:"not returned"},{latitude:near.lat,longitude:near.lon,address:"not returned"}],
    routeEvidence:{sourceUrl:"https://api.openrouteservice.org/v2/directions/foot-walking/geojson",checkedAt:new Date(Date.now()-1000).toISOString(),validUntil:new Date(Date.now()+60000).toISOString()},
    roadGeometry:{type:"LineString",coordinates:[[origin.lon,origin.lat],[near.lon,near.lat]]},
    distanceMeters:555,durationMinutes:7.2};
  h.w.CivicationPersonalRoutes={listRoutes:()=>[route]};
  const q=h.T.previewMapWalk(near.id);
  assert.equal(q.distanceMeters,555);assert.equal(q.durationMinutes,8);assert.equal(q.estimateMethod,"verified_walking_route_v1");
  assert.equal(JSON.stringify(q).includes("not returned"),false);
  assert.equal(h.T.previewMapWalk(far.id).estimateMethod,"walking_detour_estimate_v1");
  route.travelMode="cycling";assert.equal(h.T.previewMapWalk(near.id).durationMinutes,6);
  route.travelMode="walking";route.waypoints.reverse();assert.equal(h.T.previewMapWalk(near.id).durationMinutes,6);
  route.waypoints.reverse();route.routeEvidence.validUntil=new Date(Date.now()-1).toISOString();
  assert.equal(h.T.previewMapWalk(near.id).durationMinutes,6);
 }finally{h.close()}
});
test("storage failure rolls existing calendar back, does not invent arrival",()=>{
 const h=fixture();try{
  const q=h.T.previewMapWalk(near.id),before=h.snap();
  h.w.CivicationStorageAdapter.writeTravelState=()=>false;
  assert.equal(h.T.confirmMapWalk(near.id,q).reason,"storage_failed");
  assert.deepEqual(h.snap(),before);
 }finally{h.close()}
});
test("existing map menu renders forecast and only explicit click triggers the walk",()=>{
 const h=fixture();try{
  h.w.eval(menuSource);
  const before=h.snap();
  h.w.CivicationHistoryGoPlaceLayer.openPlaceMenu(near);
  const button=h.w.document.querySelector('[data-place-action="travel"]');
  const feedback=h.w.document.querySelector(".civi-hg-place-menu-feedback");
  assert.match(button.textContent,/Gå dit · ca\. 6 min/);
  assert.match(feedback.textContent,/Gangestimat: ca\. 420 m, 6 min, framme ca\. kl\. 16:25/);
  assert.deepEqual(h.snap(),before,"opening map menu does not travel");
  button.click();
  assert.match(feedback.textContent,/Du er framme.*16:25/);
  assert.equal(button.disabled,true);assert.equal(h.T.getState().travelLog.length,1);
  assert.equal(h.C.getClock().currentMinutes,985);
  button.click();assert.equal(h.T.getState().travelLog.length,1);
 }finally{h.close()}
});

test("ten canonical places retain exact distance/time ordering, boundary and monotonic clock",()=>{
 const expected=[
  [near.id,420,6],[far.id,2123,29],[munch.id,2069,28],[young.id,1134,16],
  ["myralokka",2009,27],["akershus_festning",2583,35],["nasjonalmuseet",2524,34],
  ["oslo_radhus",2249,30],["oslo_s",1528,21],["stortinget",1741,24]
 ];
 const h=fixture();try{
  const before=h.snap();
  const results=expected.map(([id,distance,minutes])=>{
   const q=h.T.previewMapWalk(id);
   assert.equal(q.ok,true,id);
   assert.equal(q.distanceMeters,distance,id);
   assert.equal(q.durationMinutes,minutes,id);
   assert.equal(q.arrivalMinute,979+minutes,id);
   assert.equal(q.estimateMethod,"walking_detour_estimate_v1");
   return q;
  });
  const sorted=results.sort((a,b)=>a.distanceMeters-b.distanceMeters);
  assert.ok(sorted.every((p,i)=>i===0||p.durationMinutes>=sorted[i-1].durationMinutes));
  assert.deepEqual(h.snap(),before);
  for(const [id,,duration] of expected){
   h.C.setClock({currentMinutes:1019-duration});
   assert.equal(h.T.previewMapWalk(id).ok,true,"one minute before phase end");
   h.C.setClock({currentMinutes:1020-duration});
   assert.equal(h.T.previewMapWalk(id).reason,"phase_boundary","exact phase edge");
  }
 }finally{h.close()}
});

test("genuine same-day appointment deadlines allow exact arrival, reject one minute late and stale prior-day records",()=>{
 const h=fixture();try{
  const row={status:"pending",event:{spatial_appointment:{day_index:32,place_id:near.id,deadline_minute:985}}};
  h.w.CivicationDailyMailBuilder={inspect:()=>({runtime:{calendar_day:32,items:[row]}})};
  const before=h.snap();
  assert.equal(h.T.previewMapWalk(near.id).ok,true);
  row.event.spatial_appointment.deadline_minute=984;
  assert.equal(h.T.previewMapWalk(near.id).reason,"appointment_conflict");
  row.status="completed";
  assert.equal(h.T.previewMapWalk(far.id).ok,true);
  row.status="pending";
  row.event.spatial_appointment.day_index=31;
  assert.equal(h.T.previewMapWalk(far.id).ok,true);
  row.event.spatial_appointment.day_index=33;
  assert.equal(h.T.previewMapWalk(far.id).ok,true);
  row.event.spatial_appointment.day_index=32;
  row.event.spatial_appointment.place_id="unknown-public-place";
  row.event.spatial_appointment.deadline_minute=995;
  assert.equal(h.T.previewMapWalk(far.id).reason,"appointment_conflict");
  assert.deepEqual(h.snap(),before);
 }finally{h.close()}
});

test("evening cannot cross into day end or start tomorrow, and repeated chained walks preserve exact receipts",()=>{
 const h=fixture({minute:1373,phase:"evening",location:{...defaultOrigin,calendarMinute:1300}});try{
  const q=h.T.previewMapWalk(near.id);assert.equal(q.ok,true);assert.equal(q.arrivalMinute,1379);
  assert.equal(h.T.confirmMapWalk(near.id,q).ok,true);
  const before=h.snap();
  assert.equal(h.T.previewMapWalk(origin.id).reason,"phase_boundary");
  assert.deepEqual(h.snap(),before);
  h.C.setClock({currentMinutes:1380,phase:"day_end"});
  const ended=h.snap();
  assert.equal(h.T.previewMapWalk(origin.id).reason,"phase_boundary");
  assert.deepEqual(h.snap(),ended);
  assert.equal(h.C.getClock().dayIndex,32);
 }finally{h.close()}
 const chain=fixture();try{
  const first=chain.T.previewMapWalk(near.id);
  assert.equal(chain.T.confirmMapWalk(near.id,first).ok,true);
  const second=chain.T.previewMapWalk(origin.id);
  assert.equal(chain.T.confirmMapWalk(origin.id,second).ok,true);
  assert.equal(chain.C.getClock().currentMinutes,991);
  const receipts=chain.T.getState().travelLog;
  assert.equal(receipts.length,2);
  assert.deepEqual(Array.from(receipts,r=>r.currentLocation.durationMinutes),[6,6]);
  assert.deepEqual(Array.from(receipts,r=>r.currentLocation.calendarMinute),[985,991]);
 }finally{chain.close()}
});
