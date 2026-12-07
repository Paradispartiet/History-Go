#!/usr/bin/env node
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
let writes=0, wallet={balance:240,nok_v1:{active:true,version:1,restaurantPurchases:[]}};
const localStorage={getItem:()=>null,setItem:()=>{writes++;throw Error("Preview must not write");}};
const window={CivicationCalendar:{getClock:()=>({dayIndex:1})},CivicationState:{
getWallet:()=>wallet,updateWallet:()=>{writes++;throw Error("Preview must not charge");}}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,"..","js/Civication/systems/civicationMealPlan.js"),"utf8"),{window,localStorage,URL});
const api=window.CivicationMealPlan;
const now=Date.parse("2026-11-18T10:00:00+01:00");
const row={restaurant:{id:"fixture-cafe",name:"Fixture cafe",address:"Fixture, Oslo",city:"Oslo"},
dish:{name:"Kaffe",currency:"NOK",priceMinor:4900,priceKind:"exact"},match:{type:"exact"},
menu:{sourceUrl:"https://example.org/menu",observedAt:"2026-11-18T08:00:00+01:00",lastCheckedAt:"2026-11-18T09:00:00+01:00",freshUntil:"2026-11-18T17:00:00+01:00"}};
const quote=()=>api.previewCafeVisit(row,row.restaurant.id,now);
const q=quote();
assert.equal(q.ok,true);assert.equal(q.amountMinor,4900);assert.equal(q.balanceMinor,24000);
assert.equal(q.afterPurchaseMinor,19100);assert.equal(q.affordable,true);assert.equal(q.priceOnly,true);
assert.equal(q.restaurantId,"fixture-cafe");assert.equal(q.remainingRestaurantBudgetMinor,null);
assert.equal(api.previewCafeVisit(row,"different-branch",now).reason,"BRANCH_REQUIRED");
assert.equal(api.previewCafeVisit({...row,dish:{...row.dish,priceKind:"from"}},row.restaurant.id,now).reason,"EXACT_PRICE_REQUIRED");
assert.equal(api.previewCafeVisit({...row,dish:{...row.dish,priceKind:"unspecified"}},row.restaurant.id,now).reason,"EXACT_PRICE_REQUIRED");
assert.equal(api.previewCafeVisit({...row,dish:{...row.dish,currency:"EUR"}},row.restaurant.id,now).reason,"EXACT_PRICE_REQUIRED");
assert.equal(api.previewCafeVisit(row,row.restaurant.id,Date.parse("2026-11-18T18:00:00+01:00")).reason,"MENU_EVIDENCE_REQUIRED");
assert.equal(api.previewCafeVisit({...row,match:{type:"contains"}},row.restaurant.id,now).reason,"DISH_MATCH_REQUIRED");
assert.equal(api.previewCafeVisit({...row,menu:{...row.menu,sourceUrl:"http://example.org/menu"}},row.restaurant.id,now).reason,"MENU_EVIDENCE_REQUIRED");
wallet.balance=20;assert.equal(quote().affordable,false);assert.equal(quote().afterPurchaseMinor,-2900);
wallet.nok_v1.active=false;assert.equal(quote().reason,"NOK_NOT_ACTIVE");assert.equal(writes,0);assert.equal(wallet.balance,20);
const engebret={id:"fixture-database-id",slug:"engebret-cafe-oslo",name:"Engebret Café",city:"Oslo",
address:"Bankplassen 1, 0151 Oslo",latitude:59.9089512,longitude:10.742127100000062};
const link=api.resolveFysenPlace(engebret);
assert.equal(link.placeId,"cafe_engebret");
assert.equal(link.restaurantId,"fixture-database-id");
assert.equal(link.buildingAddress,"Bankplassen 1B, 0151 Oslo");
assert.equal(api.resolveFysenPlace({...engebret,address:"Bankplassen 1B, 0151 Oslo"}).placeId,"cafe_engebret");
assert.equal(api.resolveFysenPlace({...engebret,address:"Bankplassen 2, 0151 Oslo"}),null);
assert.equal(api.resolveFysenPlace({...engebret,latitude:59.92}),null);
assert.equal(api.resolveFysenPlace({...engebret,longitude:null}),null);
assert.equal(api.resolveFysenPlace({...engebret,slug:"wrong-branch"}),null);
assert.equal(api.resolveFysenPlace({...engebret,slug:undefined}),null);
assert.equal(api.resolveFysenPlace({...engebret,city:"Bergen"}),null);
wallet.nok_v1.active=true;wallet.balance=240;
assert.equal(api.previewCafeVisit({...row,restaurant:engebret},engebret.id,now).mapLink.placeId,"cafe_engebret");
assert.equal(api.previewCafeVisit({...row,restaurant:engebret},row.restaurant.id,now).reason,"BRANCH_REQUIRED");
assert.equal(api.previewCafeVisit(row,row.restaurant.id,now).mapLink,null);
assert.equal(writes,0);
console.log("PASS: read-only cafe budget and curated map linkage");

// Paid restaurant lifecycle fixture. The existing appointment generator is
// deliberately not enabled yet; the accepted record below is synthetic.
const copy=x=>JSON.parse(JSON.stringify(x));
let clock={dayIndex:1,phase:"afternoon",currentMinutes:915,dailyFlags:{}};
let calendarFailure=false,walletFailure="",walletWrites=0,calendarWrites=0;
let position={status:"arrived",dayIndex:1,placeId:"cafe_engebret",calendarMinute:915};
let appointments=[],runtimeRows=[];
window.CivicationCalendar={getClock:()=>copy(clock),getCurrentPhaseEndMinute:()=>1020,
  getGameDate:day=>day===1?"2026-01-01":"2026-01-02",
  setClock:patch=>{if(calendarFailure)throw Error("calendar fixture");calendarWrites++;clock=copy({...clock,...patch});return copy(clock);}};
window.CivicationState={getWallet:()=>copy(wallet),updateWallet:next=>{
  if(walletFailure==="before")throw Error("wallet fixture");
  walletWrites++;wallet=copy(next);
  if(walletFailure==="after")throw Error("post-persist event fixture");
}};
window.CivicationTravelState={getCurrentLocation:()=>copy(position),estimateMapTravelMinutes:()=>0};
window.CivicationHistoryGoPlaceLayer={getPlaces:()=>[{id:"cafe_engebret",name:"Café Engebret",lat:59.9089234456751,lon:10.742103623159887,category:"naeringsliv"}]};
window.CivicationMailEngine={getAcceptedWalkAppointments:day=>appointments.filter(a=>a.dayIndex===day&&a.status==="accepted")};
window.CivicationDailyMailBuilder={inspect:()=>({runtime:{items:runtimeRows}})};
window.CivicationNextActionSelector={getCurrent:()=>null};
for(const p of ["js/Civication/systems/civicationSpatialDayBridge.js","js/Civication/core/civicationNokBudget.js"])
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"..",p),"utf8"),{window,setTimeout:()=>0,URL});
const bridge=window.CivicationSpatialDayBridge,budget=window.CivicationNokBudget;
wallet={balance:240,nok_v1:{active:true,version:1,restaurantPurchases:[]},preserved:{legacy:true}};
const today=Date.now();
const direct={...row,restaurant:engebret,menu:{sourceUrl:"https://www.engebret-cafe.no/menymenu",
  observedAt:new Date(today-7200000).toISOString(),lastCheckedAt:new Date(today-3600000).toISOString(),
  freshUntil:new Date(today+7200000).toISOString()}};
assert.equal(api.prepareDiningSelection({...direct,menu:{...direct.menu,sourceUrl:"https://wolt.com/fixture"}}).reason,"DIRECT_MENU_REQUIRED");
assert.equal(api.hasCuratedDiningPlace("cafe_engebret"),true);
assert.equal(api.hasCuratedDiningPlace("unverified"),false);
assert.equal(api.matchesDiningPlace("cafe_engebret","engebret-cafe-oslo"),true);
assert.equal(api.matchesDiningPlace("cafe_engebret","other-branch"),false);
assert.equal(api.matchesDiningPlace("cafe_engebret",undefined),false);
assert.equal(api.validateDiningSelection(direct,"other").reason,"BRANCH_REQUIRED");
assert.equal(api.validateDiningSelection({...direct,restaurant:row.restaurant},undefined).reason,"BRANCH_REQUIRED");
assert.equal(api.prepareDiningSelection({...direct,restaurant:{...engebret,slug:"other-branch"}}).reason,"BRANCH_REQUIRED");
assert.equal(api.prepareDiningSelection({...direct,menu:{...direct.menu,sourceUrl:"https://www.engebret-cafe.no.example.org/menu"}}).reason,"DIRECT_MENU_REQUIRED");
assert.equal(api.prepareDiningSelection({...direct,menu:{...direct.menu,sourceUrl:"https://engebret-cafe.no:8443/menu"}}).reason,"DIRECT_MENU_REQUIRED");
assert.equal(api.prepareDiningSelection(direct).ok,true);
assert.equal(walletWrites,0);
assert.equal(api.getDiningSelection("cafe_engebret").quote.amountMinor,4900);
assert.equal(api.getDiningSelection("other"),null);
const selected=api.getDiningSelection("cafe_engebret");
selected.row.dish.priceMinor=1;
assert.equal(api.getDiningSelection("cafe_engebret").row.dish.priceMinor,4900);
assert.equal(api.settleSocialDining("fixture-appointment").reason,"INVALID_APPOINTMENT");
assert.equal(wallet.balance,240);
const appt={id:"fixture-appointment",kind:"restaurant_visit",status:"accepted",friendId:"fixture-friend",
  friendName:"Fixture",relationshipSeed:1,placeId:"cafe_engebret",placeName:"Café Engebret",dayIndex:1,
  phase:"afternoon",startMinute:930,endMinute:960,diningRow:direct,restaurantId:engebret.id,dishName:"Kaffe",amountMinor:4900};
appointments=[appt];
assert.equal(bridge.canScheduleSocialWalk({...appt,id:"new",startMinute:960,endMinute:990}),true);
assert.equal(api.settleSocialDining(appt.id).reason,"INVALID_APPOINTMENT","early payment forbidden");
assert.equal(bridge.socialWalkAction(appt.id,"wait").ok,true);
assert.equal(clock.currentMinutes,930);
assert.equal(wallet.balance,240);
position.placeId="elsewhere";
assert.equal(bridge.canCompleteSocialDining(appt),false);
assert.equal(api.settleSocialDining(appt.id).ok,false);
position.placeId="cafe_engebret";
runtimeRows=[{status:"queued",event:{id:"other",phase_tag:"afternoon",spatial_appointment:{day_index:1,place_id:"other",place_name:"Other",deadline_minute:940}}}];
assert.equal(bridge.canCompleteSocialDining(appt),false);
runtimeRows=[];
wallet.balance=20;
assert.equal(api.settleSocialDining(appt.id).reason,"INSUFFICIENT_FUNDS");
wallet.balance=240;
appt.amountMinor=4800;
assert.equal(api.settleSocialDining(appt.id).reason,"QUOTE_CHANGED");
appt.amountMinor=4900;
assert.equal(api.settleSocialDining(appt.id,today+10800000).reason,"MENU_EVIDENCE_REQUIRED");
assert.equal(walletWrites,0);
walletFailure="before";
assert.equal(api.settleSocialDining(appt.id).reason,"WALLET_WRITE_FAILED");
assert.equal(wallet.balance,240);
assert.equal(clock.currentMinutes,930);
walletFailure="after";calendarFailure=true;
const partial=bridge.socialWalkAction(appt.id,"complete");
assert.equal(partial.reason,"calendar_recovery_pending");
assert.equal(wallet.balance,191);
assert.equal(walletWrites,1);
assert.equal(wallet.nok_v1.socialDiningPurchases.length,1);
assert.equal(clock.currentMinutes,930);
assert.equal(bridge.getLeisureHistory().length,0);
assert.equal(api.settleSocialDining(appt.id).applied,false);
assert.equal(walletWrites,1);
assert.equal(budget.monthlyCashFlow(wallet,"2026-01").restaurantCents,4900);
assert.equal(budget.monthlyCashFlow(wallet,"2026-01").entries.length,1);
assert.equal(api.getRestaurantFinanceSnapshot().diningPurchasedMinor,4900);
assert.equal(api.getRestaurantFinanceSnapshot().purchasedSlots.length,0);
walletFailure="";calendarFailure=false;
// Simulate reload of the bridge, then recover from the original receipt.
vm.runInNewContext(fs.readFileSync(path.join(__dirname,"..","js/Civication/systems/civicationSpatialDayBridge.js"),"utf8"),{window,setTimeout:()=>0,URL});
const reloaded=window.CivicationSpatialDayBridge;
wallet.nok_v1.socialDiningPurchases[0].restaurantSlug="wrong-branch";
assert.equal(reloaded.reconcileDiningPayments().reason,"invalid_receipt");
assert.equal(clock.currentMinutes,930);
assert.equal(walletWrites,1);
wallet.nok_v1.socialDiningPurchases[0].restaurantSlug="engebret-cafe-oslo";
assert.equal(reloaded.reconcileDiningPayments().applied,1);
assert.equal(clock.currentMinutes,960);
assert.equal(reloaded.getLeisureHistory().length,1);
assert.equal(reloaded.getLeisureHistory()[0].costNok,49);
assert.equal(reloaded.acceptedSocialWalks()[0].completed,true);
assert.equal(reloaded.socialWalkAction(appt.id,"complete").ok,false);
assert.equal(reloaded.reconcileDiningPayments().applied,0);
assert.equal(walletWrites,1);
assert.equal(wallet.preserved.legacy,true);
clock={...clock,dayIndex:2,phase:"morning",currentMinutes:480,dailyFlags:{},leisureHistory:[]};
assert.equal(api.getDiningSelection("cafe_engebret"),null);
assert.equal(reloaded.reconcileDiningPayments().applied,1);
assert.equal(clock.currentMinutes,480);
assert.equal(clock.dayIndex,2);
assert.equal(reloaded.getLeisureHistory()[0].dayIndex,1);
assert.equal(walletWrites,1);
assert.equal(api.getSettledDiningReceipts().length,1);
wallet.nok_v1.socialDiningPurchases.push(copy(wallet.nok_v1.socialDiningPurchases[0]));
assert.equal(api.getSettledDiningReceipts(),null);
assert.equal(budget.monthlyCashFlow(wallet,"2026-01").ok,false);
assert.equal(api.settleSocialDining(appt.id).reason,"INVALID_PURCHASE_HISTORY");
assert.equal(writes,0,"no private plan-store writes");
console.log("PASS: paid restaurant fixture, one debit, calendar recovery, budget");
