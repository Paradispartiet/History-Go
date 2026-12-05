#!/usr/bin/env node
"use strict";
// Real game modules and authored evening snapshot; only storage, clock of
// public menu freshness, and already-loaded city model are test fixtures.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");
const storage=new Map(),writes=[];
const localStorage={getItem:k=>storage.get(k)??null,setItem(k,v){writes.push(k);storage.set(k,String(v));},removeItem:k=>storage.delete(k)};
class E{constructor(type,options={}){this.type=type;this.detail=options.detail;}}
const listeners=new Map();
const window={localStorage,URL,Event:E,CustomEvent:E,console,
  addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);},
  dispatchEvent(ev){for(const fn of listeners.get(ev.type)||[])fn(ev);return true;}};
window.window=window;
const context={window,localStorage,URL,Event:E,CustomEvent:E,console,setTimeout:()=>0};
const load=p=>vm.runInNewContext(read(p),{...context,document:p.endsWith("dayCalendarBridge.js")?{readyState:"complete"}:undefined});
const scripts=["js/Civication/core/CivicationStorageAdapter.js","js/Civication/core/civicationState.js","js/Civication/core/civicationCalendar.js","js/Civication/systems/day/dayCalendarBridge.js","js/Civication/core/CivicationTravelState.js","js/Civication/systems/CivicationSocialPlaceResolver.js","js/Civication/systems/civicationFriendsEngine.js","js/Civication/systems/civicationRelationshipEngine.js","js/Civication/systems/civicationFriendMessages.js","js/Civication/systems/civicationMailEngine.js","js/Civication/systems/civicationMealPlan.js","js/Civication/systems/civicationSpatialDayBridge.js","js/Civication/core/civicationNokBudget.js"];
for(const p of scripts)load(p);
const cal=window.CivicationCalendar,travel=window.CivicationTravelState,state=window.CivicationState,
  engine=window.CivicationFriendsEngine,messages=window.CivicationFriendMessages,meal=window.CivicationMealPlan;
const mail=()=>window.CivicationMailEngine,bridge=()=>window.CivicationSpatialDayBridge;
const raw=JSON.parse(read("data/places/naeringsliv/oslo/places_naeringsliv_oslo_oppdag_kvadraturen_batch_02/cafe_engebret.json")),place=Array.isArray(raw)?raw[0]:raw.places?.[0]||raw;
const resolver=window.CivicationSocialPlaceResolver,social=resolver.buildSocialPlaceFromPlace(place);
assert.equal(social.socialPlaceType,"hospitality_food");
const friends=JSON.parse(read("data/Civication/map/friends.json")).friends;
const snapshots=JSON.parse(read("data/Civication/map/friendPhaseSnapshots.json")).friendPhaseSnapshots;
const locRaw=JSON.parse(read("data/Civication/map/phaseLocations.json"));
const locations=resolver.mergeSocialPlacesIntoLocations(locRaw.locations||locRaw.phaseLocations||[],[social]);
const oda=friends.find(f=>f.id==="friend_demo_04");
const rowForDay=day=>engine.friendSnapshotRows(friends,"evening",snapshots,day,{locations,socialPlaces:[social]}).find(r=>r.friend.id===oda.id);
const row=rowForDay(1);
assert.equal(row.presence.locationId,social.locationId);
assert.equal(row.presence.source,"snapshot");
assert.equal(engine.isOpenToContact(row.presence),true);
assert.equal(engine.activeLocations(locations,"evening").some(l=>l.id===social.locationId),true);
window.CivicationHistoryGoPlaceLayer={getPlaces:()=>[place]};
window.CivicationDailyMailBuilder={inspect:()=>({runtime:{items:[]}})};
window.CivicationNextActionSelector={getCurrent:()=>null};
engine.getCityModel=async()=>({dayIndex:cal.getClock().dayIndex,phase:cal.getPhase(),snapshotPhase:"evening",
  friends:[rowForDay(cal.getClock().dayIndex)],locations,activeLocationIds:engine.activeLocations(locations,"evening").map(l=>l.id)});
const now=Date.now();
const menu={restaurant:{id:"fixture-db-engebret",slug:"engebret-cafe-oslo",name:"Engebret Café",city:"Oslo",address:"Bankplassen 1, 0151 Oslo",latitude:59.9089512,longitude:10.742127100000062},
  dish:{name:"Testservering",priceMinor:4900,priceKind:"exact",currency:"NOK"},match:{type:"exact"},
  menu:{sourceUrl:"https://www.engebret-cafe.no/menymenu",observedAt:new Date(now-7200000).toISOString(),
    lastCheckedAt:new Date(now-3600000).toISOString(),freshUntil:new Date(now+7200000).toISOString()}};
async function main(){
  state.updateWallet({balance:240,nok_v1:{active:true,version:1,restaurantPurchases:[]},legacy:{preserved:true}});
  cal.setClock({startDateISO:"2026-01-01",dayIndex:1,phase:"evening",currentMinutes:1140,dailyFlags:{}});
  assert.equal(meal.prepareDiningSelection(menu).ok,true);
  assert.equal(travel.takeMapTravel(place,travel.previewMapTravel(place)).ok,true);
  assert.equal(cal.getClock().currentMinutes,1155);
  const action=engine.handleFriendAction("invite",oda.id,{friend:oda,snapshot:rowForDay(1).presence,phase:"evening",locations});
  assert.equal(action.ok,true);
  const proposal={kind:"restaurant_visit",placeId:place.id,placeName:place.name,dayIndex:1,phase:"evening",startMinute:1170,endMinute:1200,
    diningRow:meal.getDiningSelection(place.id).row,restaurantId:menu.restaurant.id,dishName:menu.dish.name,amountMinor:4900};
  const invite=messages.registerWalkInvitation(action,proposal);
  assert.equal(invite.ok,true);
  const id=invite.event.id;
  assert.equal(mail().getMail(id).event.activityProposal.status,"proposed");
  assert.equal(messages.registerWalkInvitation(action,proposal).ok,false);
  assert.equal(state.getWallet().balance,240);
  assert.equal(mail().getAcceptedWalkAppointments(1).length,0);
  const reply=await messages.simulateWalkInvitationResponse(id);
  assert.equal(reply.ok,true);
  assert.equal(reply.proposal.status,"accepted");
  assert.equal(state.getWallet().balance,240);
  assert.equal(mail().getAcceptedWalkAppointments(1)[0].id,id);
  assert.equal(bridge().socialWalkAction(id,"complete").ok,false);
  assert.equal(bridge().socialWalkAction(id,"wait").ok,true);
  assert.equal(cal.getClock().currentMinutes,1170);
  assert.equal(state.getWallet().balance,240);
  writes.length=0;
  const result=bridge().socialWalkAction(id,"complete");
  assert.equal(result.ok,true);
  assert.equal(cal.getClock().currentMinutes,1200);
  assert.equal(state.getWallet().balance,191);
  assert.equal(state.getWallet().nok_v1.socialDiningPurchases.length,1);
  assert.equal(state.getWallet().legacy.preserved,true);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_dining").length,1);
  assert.equal(messages.getSocialRelationship(oda.id).familiarity,1);
  assert.equal(bridge().acceptedSocialWalks()[0].completed,true);
  assert.equal(bridge().socialWalkAction(id,"complete").ok,false);
  assert.equal(writes.filter(k=>k==="hg_civi_wallet_v1").length,1);
  assert.equal(mail().cancelDiningInvitation(id).ok,false);
  assert.equal(state.getWallet().balance,191);
  assert.equal(window.CivicationNokBudget.monthlyCashFlow(state.getWallet(),"2026-01").restaurantCents,4900);
  for(const p of [scripts[1],scripts[8],scripts[9],scripts[10],scripts[11]])load(p);
  assert.equal(window.CivicationState.getWallet().balance,191);
  assert.equal(bridge().acceptedSocialWalks()[0].completed,true);
  assert.equal(bridge().socialWalkAction(id,"complete").ok,false);
  assert.equal(bridge().reconcileDiningPayments().applied,0);
  cal.resetForNewDay();
  assert.equal(cal.getClock().dayIndex,2);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_dining").length,1);
  assert.equal(window.CivicationMealPlan.getDiningSelection(place.id),null);
  assert.equal(window.CivicationState.getWallet().balance,191);
  assert.equal(bridge().reconcileLeisureRelationships().every(r=>r.alreadyApplied),true);
  // An accepted but unpaid invitation may be cancelled at the agreed time.
  const currentMeal=window.CivicationMealPlan;
  cal.setClock({phase:"evening",currentMinutes:1140});
  assert.equal(currentMeal.prepareDiningSelection(menu).ok,true);
  assert.equal(travel.takeMapTravel(place,travel.previewMapTravel(place)).ok,true);
  const nextAction=engine.handleFriendAction("invite",oda.id,{friend:oda,snapshot:rowForDay(2).presence,phase:"evening",locations});
  const nextInvite=window.CivicationFriendMessages.registerWalkInvitation(nextAction,{...proposal,dayIndex:2,
    diningRow:currentMeal.getDiningSelection(place.id).row});
  assert.equal(nextInvite.ok,true);
  const nextId=nextInvite.event.id;
  assert.equal((await window.CivicationFriendMessages.simulateWalkInvitationResponse(nextId)).proposal.status,"accepted");
  assert.equal(bridge().socialWalkAction(nextId,"wait").ok,true);
  assert.equal(cal.getClock().currentMinutes,1170);
  const balanceBefore=window.CivicationState.getWallet().balance;
  writes.length=0;
  assert.equal(mail().cancelDiningInvitation(nextId).ok,true);
  assert.equal(mail().getMail(nextId).event.activityProposal.status,"cancelled");
  assert.equal(mail().getAcceptedWalkAppointments(2).length,0);
  assert.equal(bridge().socialWalkAction(nextId,"complete").ok,false);
  assert.equal(mail().cancelDiningInvitation(nextId).ok,false);
  assert.equal(window.CivicationState.getWallet().balance,balanceBefore);
  assert.equal(cal.getClock().currentMinutes,1170);
  assert.equal(writes.filter(k=>k==="hg_civi_wallet_v1"||k==="hg_civi_calendar_v1"||k==="civi.socialRelationships.v1").length,0);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_dining").length,1);
  // Fail the actual calendar's storage write after the wallet debit.
  // Cancellation must consult the wallet even before calendar recovery.
  cal.resetForNewDay();
  cal.setClock({phase:"evening",currentMinutes:1140});
  assert.equal(currentMeal.prepareDiningSelection(menu).ok,true);
  assert.equal(travel.takeMapTravel(place,travel.previewMapTravel(place)).ok,true);
  const thirdAction=engine.handleFriendAction("invite",oda.id,{friend:oda,snapshot:rowForDay(3).presence,phase:"evening",locations});
  const thirdInvite=window.CivicationFriendMessages.registerWalkInvitation(thirdAction,{...proposal,dayIndex:3,
    diningRow:currentMeal.getDiningSelection(place.id).row});
  assert.equal(thirdInvite.ok,true);
  const thirdId=thirdInvite.event.id;
  assert.equal((await window.CivicationFriendMessages.simulateWalkInvitationResponse(thirdId)).proposal.status,"accepted");
  assert.equal(bridge().socialWalkAction(thirdId,"wait").ok,true);
  const originalWrite=localStorage.setItem;
  localStorage.setItem=function(key,value){
    if(key==="hg_civi_calendar_v1")throw Error("calendar storage fixture");
    return originalWrite.call(this,key,value);
  };
  writes.length=0;
  const partial=bridge().socialWalkAction(thirdId,"complete");
  assert.equal(partial.reason,"calendar_recovery_pending");
  assert.equal(window.CivicationState.getWallet().balance,142);
  assert.equal(cal.getClock().currentMinutes,1170);
  assert.equal(mail().cancelDiningInvitation(thirdId).reason,"already_paid");
  assert.equal(window.CivicationState.getWallet().balance,142);
  assert.equal(writes.filter(k=>k==="hg_civi_wallet_v1").length,1);
  localStorage.setItem=originalWrite;
  assert.equal(bridge().reconcileDiningPayments().applied,1);
  assert.equal(cal.getClock().currentMinutes,1200);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_dining").length,2);
  assert.equal(bridge().reconcileDiningPayments().applied,0);
  assert.equal(window.CivicationFriendMessages.getSocialRelationship(oda.id).familiarity,2);
  assert.equal(writes.filter(k=>k==="hg_civi_wallet_v1").length,1);
  console.log("PASS: actual dining invitation, payment, cancellation and recovery after storage failure");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
