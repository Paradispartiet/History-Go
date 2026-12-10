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
load("js/Civication/systems/day/dayProgressionController.js");
const cal=window.CivicationCalendar,travel=window.CivicationTravelState,state=window.CivicationState,
  engine=window.CivicationFriendsEngine,messages=window.CivicationFriendMessages,meal=window.CivicationMealPlan;
const mail=()=>window.CivicationMailEngine,bridge=()=>window.CivicationSpatialDayBridge;
const raw=JSON.parse(read("data/places/naeringsliv/oslo/places_naeringsliv_oslo_oppdag_kvadraturen_batch_02/cafe_engebret.json")),place=Array.isArray(raw)?raw[0]:raw.places?.[0]||raw;
const resolver=window.CivicationSocialPlaceResolver,social=resolver.buildSocialPlaceFromPlace(place);
const finRaw=JSON.parse(read("data/places/historie/oslo/places/frognerseteren.json")),finPlace=Array.isArray(finRaw)?finRaw[0]:finRaw.places?.[0]||finRaw;
const finSocial=resolver.buildSocialPlaceFromPlace(finPlace);
assert.equal(finSocial.socialPlaceType,"hospitality_food");
assert.equal(social.socialPlaceType,"hospitality_food");
const friends=JSON.parse(read("data/Civication/map/friends.json")).friends;
const snapshots=JSON.parse(read("data/Civication/map/friendPhaseSnapshots.json")).friendPhaseSnapshots;
const locRaw=JSON.parse(read("data/Civication/map/phaseLocations.json"));
const locations=resolver.mergeSocialPlacesIntoLocations(locRaw.locations||locRaw.phaseLocations||[],[social,finSocial]);
const oda=friends.find(f=>f.id==="friend_demo_04");
const mariam=friends.find(f=>f.id==="friend_demo_01");
const rowsForDay=day=>engine.friendSnapshotRows(friends,"evening",snapshots,day,{locations,socialPlaces:[social,finSocial]});
const rowForDay=day=>rowsForDay(day).find(r=>r.friend.id===oda.id);
const finRow=day=>rowsForDay(day).find(r=>r.friend.id===mariam.id);
const row=rowForDay(1);
assert.equal(row.presence.locationId,social.locationId);
assert.equal(row.presence.source,"snapshot");
assert.equal(engine.isOpenToContact(row.presence),true);
assert.equal(engine.activeLocations(locations,"evening").some(l=>l.id===social.locationId),true);
window.CivicationHistoryGoPlaceLayer={getPlaces:()=>[place,finPlace],getCatalogPlace:id=>[place,finPlace].find(p=>p.id===id)};
window.CivicationDailyMailBuilder={inspect:()=>({runtime:{items:[]}})};
window.CivicationNextActionSelector={getCurrent:()=>null};
engine.getCityModel=async options=>({dayIndex:cal.getClock().dayIndex,phase:options?.diningPhase||cal.getPhase(),snapshotPhase:"evening",
  friends:rowsForDay(cal.getClock().dayIndex),locations,activeLocationIds:engine.activeLocations(locations,"evening").map(l=>l.id)});
const now=Date.now();
const menu={restaurant:{id:"fixture-db-engebret",slug:"engebret-cafe-oslo",name:"Engebret Café",city:"Oslo",address:"Bankplassen 1, 0151 Oslo",latitude:59.9089512,longitude:10.742127100000062},
  dish:{name:"Testservering",priceMinor:4900,priceKind:"exact",currency:"NOK"},match:{type:"exact"},
  menu:{sourceUrl:"https://www.engebret-cafe.no/menymenu",observedAt:new Date(now-7200000).toISOString(),
    lastCheckedAt:new Date(now-3600000).toISOString(),freshUntil:new Date(now+7200000).toISOString()}};
function arriveEarlier(place,phase,minute){
  cal.setClock({phase:"lunch",currentMinutes:780});
  const q=travel.previewMapTravel(place);
  if(q.reason==="already_here"){
    assert.equal(travel.estimateMapTravelMinutes(place.id),0);
    cal.setClock({phase,currentMinutes:minute});
    return;
  }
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
  state.updateWallet({balance:240,nok_v1:{active:true,version:1,restaurantPurchases:[]},legacy:{preserved:true}});
  cal.setClock({startDateISO:"2026-01-01",dayIndex:1,phase:"evening",currentMinutes:1140,dailyFlags:{}});
  assert.equal(meal.prepareDiningSelection(menu).ok,true);
  arriveEarlier(place,"evening",1155);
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
  arriveEarlier(place,"evening",1155);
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
  arriveEarlier(place,"evening",1155);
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
  // Second restaurant, real catalog and authored friend snapshot; synthetic price.
  cal.resetForNewDay();
  cal.setClock({phase:"evening",currentMinutes:1140});
  const finMenu={...menu,restaurant:{id:"fixture-db-finstua",slug:"frognerseteren-finstua-oslo",
    name:"Frognerseteren Finstua",city:"Oslo",address:"Holmenkollveien 200, 0791 Oslo",
    latitude:59.97754451986929,longitude:10.677378363757521},
    dish:{...menu.dish,priceMinor:7900},menu:{...menu.menu,sourceUrl:"https://www.frognerseteren.no/restaurant-finstua-meny"}};
  assert.equal(finRow(4).presence.locationId,finSocial.locationId);
  assert.equal(finRow(4).presence.source,"snapshot");
  assert.equal(engine.isOpenToContact(finRow(4).presence),true);
  assert.equal(currentMeal.prepareDiningSelection({...finMenu,menu:{...finMenu.menu,sourceUrl:"https://www.frognerseteren.no/kafe-seterstua-meny"}}).reason,"DIRECT_MENU_REQUIRED");
  assert.equal(currentMeal.prepareDiningSelection({...finMenu,menu:{...finMenu.menu,sourceUrl:"https://www.frognerseteren.no/meny"}}).reason,"DIRECT_MENU_REQUIRED");
  assert.equal(currentMeal.prepareDiningSelection({...finMenu,restaurant:{...finMenu.restaurant,slug:"frognerseteren-seterstua-oslo"}}).reason,"BRANCH_REQUIRED");
  assert.equal(currentMeal.prepareDiningSelection({...finMenu,restaurant:{...finMenu.restaurant,latitude:59.97}}).reason,"BRANCH_REQUIRED");
  assert.equal(currentMeal.prepareDiningSelection(finMenu).ok,true);
  assert.equal(currentMeal.getDiningSelection(place.id),null);
  assert.equal(currentMeal.getDiningSelection(finPlace.id).quote.amountMinor,7900);
  // Confirm the fictional 19:30 agreement while still at Jernbanetorget at 17:05.
  cal.setClock({phase:"morning",currentMinutes:480});
  const station={id:"jernbanetorget",name:"Jernbanetorget",lat:59.91094,lon:10.75034};
  assert.equal(travel.takeMapTravel(station,travel.previewMapTravel(station)).ok,true);
  cal.setClock({phase:"dinner",currentMinutes:1025});
  const diningRow=currentMeal.getDiningSelection(finPlace.id).row;
  const finProposal={...proposal,placeId:finPlace.id,placeName:finPlace.name,dayIndex:4,diningRow,
    restaurantId:finMenu.restaurant.id,dishName:finMenu.dish.name,amountMinor:7900};
  const finAction=engine.handleFriendAction("invite",mariam.id,{friend:mariam,snapshot:finRow(4).presence,phase:"evening",locations});
  assert.equal(finAction.ok,true);
  assert.equal(bridge().canScheduleSocialWalk({...finProposal,dayIndex:5}),false);
  assert.equal(bridge().canScheduleSocialWalk({...finProposal,startMinute:1140,endMinute:1170}),false,"not enough time to walk");
  assert.equal(bridge().canScheduleSocialWalk({...finProposal,amountMinor:1}),false,"no price substitution");
  assert.equal(bridge().socialAppointmentPhaseAllowed("park_walk","evening",cal.getClock()),false);
  const finInvite=window.CivicationFriendMessages.registerWalkInvitation(finAction,finProposal);
  assert.equal(finInvite.ok,true,JSON.stringify(finInvite));
  assert.equal(window.CivicationFriendMessages.registerWalkInvitation(finAction,finProposal).reason,"already_proposed_today");
  const finId=finInvite.event.id;
  assert.equal((await window.CivicationFriendMessages.simulateWalkInvitationResponse(finId)).proposal.status,"accepted");
  assert.equal(bridge().acceptedSocialWalks().find(p=>p.id===finId)?.timeState,"upcoming");
  assert.equal(bridge().socialWalkAction(finId,"wait").ok,false,"cannot skip walking or the scheduled phase");
  assert.equal(state.getWallet().balance,142);
  assert.equal(cal.getClock().currentMinutes,1025);
  assert.equal(cal.getClock().phase,"dinner");
  assert.equal(travel.getCurrentLocation().placeId,station.id);
  const walk=travel.previewMapTravel(finPlace);
  assert.equal(walk.durationMinutes,141);
  assert.equal(walk.arrivalMinute,1166);
  assert.equal((await travel.travelAcrossDayPhase(finPlace,walk)).ok,true);
  assert.equal(cal.getClock().phase,"evening");
  assert.equal(cal.getClock().currentMinutes,1166);
  assert.equal(state.getWallet().balance,142,"arrival does not debit a meal");
  assert.equal(bridge().acceptedSocialWalks().find(p=>p.id===finId)?.timeState,"upcoming");
  assert.equal(bridge().socialWalkAction(finId,"wait").ok,true);
  assert.equal(cal.getClock().currentMinutes,1170);
  assert.equal(bridge().socialWalkAction(finId,"complete").ok,true);
  assert.equal(window.CivicationState.getWallet().balance,63);
  assert.equal(cal.getClock().currentMinutes,1200);
  assert.equal(bridge().socialWalkAction(finId,"complete").ok,false);
  assert.equal(window.CivicationState.getWallet().nok_v1.socialDiningPurchases.length,3);
  assert.equal(window.CivicationState.getWallet().nok_v1.socialDiningPurchases[2].restaurantSlug,"frognerseteren-finstua-oslo");
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_dining").length,3);
  assert.equal(window.CivicationFriendMessages.getSocialRelationship(mariam.id).familiarity,1);
  assert.equal(window.CivicationNokBudget.monthlyCashFlow(window.CivicationState.getWallet(),"2026-01").restaurantCents,17700);
  assert.equal(bridge().reconcileDiningPayments().applied,0);
  console.log("PASS: actual dining invitation, payment, cancellation, recovery and second restaurant");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
