import test from 'node:test';
import assert from 'node:assert/strict';
import {startPilot,advancePilot,businessEconomyReview,pilotFreightReview} from '../js/Civication/ai/autonomous-pilot.mjs';
import {reconcileEconomy} from '../js/Civication/ai/household-economy.mjs';
function cases(api,assert){
 const {startPilot,advancePilot,businessEconomyReview,pilotFreightReview,reconcileEconomy}=api;
 function fixture(count=1,mutate=()=>{}){
  const place={opening:[[0,10080]],capacity:108},agent={kind:'npc',placeId:'a',homeId:'a',balanceOre:10000,modes:['truck'],memory:[],interests:[]};
  const w={version:1,minute:0,places:{a:place,b:place},agents:Object.fromEntries(Array.from({length:108},(_,i)=>['d'+i,structuredClone(agent)])),catalog:{},routes:[{id:'ab',from:'a',to:'b',mode:'truck',minutes:30,costOre:0},{id:'ba',from:'b',to:'a',mode:'truck',minutes:30,costOre:0}],bookings:[],legs:[]};
  const profiles=Object.fromEntries(Object.keys(w.agents).map((id,i)=>[id,{needs:{hunger:0,fatigue:0},interests:[],economyPolicy:{foodReserveOre:0,aidDailyCapOre:0,rentOre:0,fixedOre:0},...(i<count?{freightEmployment:{synthetic:true,carrierId:'c'+i}}:{})}]));
  const companies=['supplier','buyer',...Array.from({length:count},(_,i)=>'c'+i)];
  for(const id of companies)w.catalog['listing-'+id]={id:'listing-'+id,kind:'outfit-purchase',placeId:id==='buyer'?'b':'a',durationMinutes:20,priceOre:5000,outfitPurchase:{kind:'work',count:1,secondhand:{synthetic:true,stock:1,conditionPercent:50,referencePriceOre:10000,acceptsSales:true,business:{synthetic:true,id,openingCashOre:10000000,operations:{synthetic:true,cycleDays:1,rentOre:1,utilitiesOre:0,otherOre:0,cashReserveOre:0}}}}};
  const offers=Array.from({length:count},(_,i)=>{const carrierId='c'+i,driverId='d'+i,unloadEventId='u'+i;w.catalog[unloadEventId]={id:unloadEventId,kind:'freight-unload',freight:{synthetic:true,carrierId},placeId:'b',priceOre:0,durationMinutes:5};return {synthetic:true,id:'offer'+String(i).padStart(3,'0'),markupBps:1000,contract:{synthetic:true,carrierId,driverId,routeId:'ab',returnRouteId:'ba',unloadEventId,departMinute:10},terms:{synthetic:true,carrierId,driverId,routeId:'ab',returnRouteId:'ba',capacityUnits:27,outDistanceMeters:5000,returnDistanceMeters:5000,fuelOrePerKm:250,wageOrePerHour:12000}}});
  const demands=Array.from({length:count},(_,i)=>({synthetic:true,id:'s'+String(i).padStart(3,'0'),supplierId:'supplier',buyerId:'buyer',productId:'freight:raw',originPlaceId:'a',destinationPlaceId:'b',units:27,goodsOre:135000,maxFreightOre:20000,deadlineMinute:45}));
  const config={synthetic:true,opening:[{businessId:'supplier',productId:'freight:raw',units:27*count}],demands,offers};
  mutate(w,profiles,config);return startPilot(w,profiles,{synthetic:true,freightConfig:config});
 }
 const runWeek=s=>{for(let d=1;d<=7;d++)s=advancePilot(s,d*1440);return s};
 return [
 ['main decision clock automatically reserves a funded shipment',()=>{const s=fixture(),t=advancePilot(s,1);assert(pilotFreightReview(t).ordered===1&&businessEconomyReview(t,'buyer').freight.reservedOre===152050&&s.calendar.bookings.length===0)}],
 ['canonical company accounts settle at unloading, wages after return',()=>{const t=advancePilot(fixture(),45);assert(businessEconomyReview(t,'buyer').freight.paidOre===152050&&businessEconomyReview(t,'supplier').freight.receivedOre===135000&&businessEconomyReview(t,'c0').freight.receivedOre===17050&&t.economy.accounts.d0.earnedOre===0);const u=advancePilot(t,75);assert(u.economy.accounts.d0.earnedOre===13000&&u.economy.accounts.d0.unpaidOre===13000)}],
 ['ordinary clock weekly payment settles carrier and personal ledger',()=>{const t=runWeek(fixture());assert(t.economy.accounts.d0.paidWagesOre===13000&&t.calendar.agents.d0.balanceOre===23000&&businessEconomyReview(t,'c0').freight.paidOre===15500&&reconcileEconomy(t,'d0').ok)}],
 ['108 accounts and 27 shipments on one canonical pilot clock',()=>{const t=runWeek(fixture(27));assert(pilotFreightReview(t).ordered===27&&pilotFreightReview(t).paidWageOre===351000&&Object.keys(t.economy.accounts).every(id=>reconcileEconomy(t,id).ok)&&businessEconomyReview(t,'buyer').freight.paidOre===4105350)}],
 ['insufficient company capital prevents scheduling',()=>{const t=advancePilot(fixture(1,w=>{w.catalog['listing-buyer'].outfitPurchase.secondhand.business.openingCashOre=152049}),120);assert(pilotFreightReview(t).ordered===0)}],
 ['stock namespace and driver employment guarded',()=>{assert.throws(()=>fixture(1,(_w,_p,c)=>{c.opening[0].productId='raw'}));assert.throws(()=>fixture(1,(_w,p)=>{p.d0.freightEmployment.carrierId='wrong'}))}],
 ['save and reload maintains calendar and wages',()=>{const s=fixture(),a=advancePilot(s,120),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,41))),120);assert(JSON.stringify(a.calendar)===JSON.stringify(b.calendar)&&JSON.stringify(a.economy)===JSON.stringify(b.economy))}]
 ];
}
for(const [name,fn] of cases({startPilot,advancePilot,businessEconomyReview,pilotFreightReview,reconcileEconomy},assert))test('9D-50G '+name,fn);


function replenishmentBase(count=1,mutate=()=>{}){
  const place={opening:[[0,10080]],capacity:108},agent={kind:'npc',placeId:'a',homeId:'a',balanceOre:10000,modes:['truck'],memory:[],interests:[]};
  const w={version:1,minute:0,places:{a:place,b:place},agents:Object.fromEntries(Array.from({length:108},(_,i)=>['d'+i,structuredClone(agent)])),catalog:{},routes:[{id:'ab',from:'a',to:'b',mode:'truck',minutes:30,costOre:0},{id:'ba',from:'b',to:'a',mode:'truck',minutes:30,costOre:0}],bookings:[],legs:[]};
  const profiles=Object.fromEntries(Object.keys(w.agents).map((id,i)=>[id,{needs:{hunger:0,fatigue:0},interests:[],economyPolicy:{foodReserveOre:0,aidDailyCapOre:0,rentOre:0,fixedOre:0},...(i<count?{freightEmployment:{synthetic:true,carrierId:'c'+i}}:{})}]));
  const companies=['supplier','buyer',...Array.from({length:count},(_,i)=>'c'+i)];
  for(const id of companies)w.catalog['listing-'+id]={id:'listing-'+id,kind:'outfit-purchase',placeId:id==='buyer'?'b':'a',durationMinutes:20,priceOre:5000,outfitPurchase:{kind:'work',count:1,secondhand:{synthetic:true,stock:1,conditionPercent:50,referencePriceOre:10000,acceptsSales:true,business:{synthetic:true,id,openingCashOre:10000000,operations:{synthetic:true,cycleDays:1,rentOre:1,utilitiesOre:0,otherOre:0,cashReserveOre:0}}}}};
  const offers=Array.from({length:count},(_,i)=>{const carrierId='c'+i,driverId='d'+i,unloadEventId='u'+i;w.catalog[unloadEventId]={id:unloadEventId,kind:'freight-unload',freight:{synthetic:true,carrierId},placeId:'b',priceOre:0,durationMinutes:5};return {synthetic:true,id:'offer'+String(i).padStart(3,'0'),markupBps:1000,contract:{synthetic:true,carrierId,driverId,routeId:'ab',returnRouteId:'ba',unloadEventId,departMinute:10},terms:{synthetic:true,carrierId,driverId,routeId:'ab',returnRouteId:'ba',capacityUnits:27,outDistanceMeters:5000,returnDistanceMeters:5000,fuelOrePerKm:250,wageOrePerHour:12000}}});
  const demands=Array.from({length:count},(_,i)=>({synthetic:true,id:'s'+String(i).padStart(3,'0'),supplierId:'supplier',buyerId:'buyer',productId:'freight:raw',originPlaceId:'a',destinationPlaceId:'b',units:27,goodsOre:135000,maxFreightOre:20000,deadlineMinute:45}));
  const config={synthetic:true,opening:[{businessId:'supplier',productId:'freight:raw',units:27*count}],demands,offers};
  mutate(w,profiles,config);return startPilot(w,profiles,{synthetic:true,freightConfig:config});
 }
function replenishmentFixture(overlap=false){
 return replenishmentBase(1,(_w,_p,c)=>{
  c.replenishment=[{synthetic:true,buyerId:'buyer',supplierId:'supplier',productId:'freight:raw',originPlaceId:'a',destinationPlaceId:'b',reorderUnits:18,targetUnits:27,packUnits:9,maxOrderUnits:9,unitPriceOre:5000,maxFreightOre:20000,leadMinutes:45}];
  if(!overlap)c.demands=[];
  const first=c.offers[0];
  c.offers=[first,...[120,240,360].map(offset=>({...structuredClone(first),id:'offer'+offset,contract:{...first.contract,departMinute:first.contract.departMinute+offset}}))];
 });
}

test('9D-51 autonomous replenishment fills target in three packs across calendar decisions',()=>{
 const s=replenishmentFixture(),a=advancePilot(s,1);
 assert.equal(pilotFreightReview(a).replenishment[0].incomingUnits,9);
 assert.equal(pilotFreightReview(a).replenishment[0].availableUnits,0);
 const b=advancePilot(a,121);assert.equal(pilotFreightReview(b).ordered,2);
 const c=advancePilot(b,241);assert.equal(pilotFreightReview(c).ordered,3);
 const end=advancePilot(c,480),r=pilotFreightReview(end);
 assert.equal(r.ordered,3);assert.equal(r.replenishment[0].availableUnits,27);
 assert.equal(r.replenishment[0].incomingUnits,0);assert.equal(r.replenishment[0].orderUnits,0);
 assert.equal(end.economy.accounts.d0.earnedOre,39000);
 assert.ok(reconcileEconomy(end,'d0').ok);
});
test('9D-51 replenishment and fixed demand cannot reserve the same target',()=>{
 assert.throws(()=>replenishmentFixture(true));
});
test('9D-51 replenishment survives JSON reload between orders',()=>{
 const s=replenishmentFixture(),a=advancePilot(s,480),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,121))),480);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
});
