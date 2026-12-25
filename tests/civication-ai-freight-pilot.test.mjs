import test from 'node:test';
import assert from 'node:assert/strict';
import {replayOperatingCash} from '../js/Civication/ai/operating-cash.mjs';
import {studyCapacityReview,instructorStudyReview} from '../js/Civication/ai/career-education.mjs';
import {startPilot,advancePilot,businessEconomyReview,pilotFreightReview,enableProductionResponse,productionResponseReview,acquireCarrierExpansion,businessEquipmentReview,competenceMarketReview,educationFundingReview,educationStaffingReview,publicFinanceReview,societyAccountsReview,enableMacroHistory,macroHistoryReview,businessCycleReview,stabilizationReview,publicRetrainingReview,publicEmploymentReview,publicServiceReview,publicServiceStaffingReview} from '../js/Civication/ai/autonomous-pilot.mjs';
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


function replenishmentBase(count=1,mutate=()=>{},careerCatalog=null,publicFinance=null){
  const place={opening:[[0,10080]],capacity:108},agent={kind:'npc',placeId:'a',homeId:'a',balanceOre:10000,modes:['truck'],memory:[],interests:[]};
  const w={version:1,minute:0,places:{a:place,b:place},agents:Object.fromEntries(Array.from({length:108},(_,i)=>['d'+i,structuredClone(agent)])),catalog:{},routes:[{id:'ab',from:'a',to:'b',mode:'truck',minutes:30,costOre:0},{id:'ba',from:'b',to:'a',mode:'truck',minutes:30,costOre:0}],bookings:[],legs:[]};
  const profiles=Object.fromEntries(Object.keys(w.agents).map((id,i)=>[id,{needs:{hunger:0,fatigue:0},interests:[],economyPolicy:{foodReserveOre:0,aidDailyCapOre:0,rentOre:0,fixedOre:0},...(i<count?{freightEmployment:{synthetic:true,carrierId:'c'+i}}:{})}]));
  const companies=['supplier','buyer',...Array.from({length:count},(_,i)=>'c'+i)];
  for(const id of companies)w.catalog['listing-'+id]={id:'listing-'+id,kind:'outfit-purchase',placeId:id==='buyer'?'b':'a',durationMinutes:20,priceOre:5000,outfitPurchase:{kind:'work',count:1,secondhand:{synthetic:true,stock:1,conditionPercent:50,referencePriceOre:10000,acceptsSales:true,business:{synthetic:true,id,openingCashOre:10000000,operations:{synthetic:true,cycleDays:1,rentOre:1,utilitiesOre:0,otherOre:0,cashReserveOre:0}}}}};
  const offers=Array.from({length:count},(_,i)=>{const carrierId='c'+i,driverId='d'+i,unloadEventId='u'+i;w.catalog[unloadEventId]={id:unloadEventId,kind:'freight-unload',freight:{synthetic:true,carrierId},placeId:'b',priceOre:0,durationMinutes:5};return {synthetic:true,id:'offer'+String(i).padStart(3,'0'),markupBps:1000,contract:{synthetic:true,carrierId,driverId,routeId:'ab',returnRouteId:'ba',unloadEventId,departMinute:10},terms:{synthetic:true,carrierId,driverId,routeId:'ab',returnRouteId:'ba',capacityUnits:27,outDistanceMeters:5000,returnDistanceMeters:5000,fuelOrePerKm:250,wageOrePerHour:12000}}});
  const demands=Array.from({length:count},(_,i)=>({synthetic:true,id:'s'+String(i).padStart(3,'0'),supplierId:'supplier',buyerId:'buyer',productId:'freight:raw',originPlaceId:'a',destinationPlaceId:'b',units:27,goodsOre:135000,maxFreightOre:20000,deadlineMinute:45}));
  const config={synthetic:true,opening:[{businessId:'supplier',productId:'freight:raw',units:27*count}],demands,offers};
  mutate(w,profiles,config);return startPilot(w,profiles,{synthetic:true,freightConfig:config,careerCatalog,publicFinance});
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


function productionFreightFixture(mutate=()=>{}){
 return replenishmentBase(1,(w,p,c)=>{
  c.demands=[];c.replenishment=[{synthetic:true,buyerId:'buyer',supplierId:'supplier',productId:'freight:raw',originPlaceId:'a',destinationPlaceId:'b',reorderUnits:0,targetUnits:9,packUnits:9,maxOrderUnits:9,unitPriceOre:5000,maxFreightOre:20000,leadMinutes:45}];
  const first=c.offers[0];c.offers=[first,...[240,480].map(offset=>({...structuredClone(first),id:'offer'+offset,contract:{...first.contract,departMinute:first.contract.departMinute+offset}}))];
  w.catalog.make={id:'make',kind:'work',placeId:'b',durationMinutes:60,priceOre:0,businessEmployment:{synthetic:true,businessId:'buyer',wageOrePerHour:12000,production:{synthetic:true,eventId:'finished',units:1,freightInputs:[{synthetic:true,productId:'freight:raw',units:9}]}}};
  w.catalog.finished={id:'finished',kind:'business-purchase',placeId:'b',durationMinutes:20,priceOre:90000,businessProduct:{synthetic:true,businessId:'buyer',units:1}};
  p.d1.economyPolicy.work={eventId:'make',wageOrePerHour:12000,weekdays:[0],startMinute:0,endMinute:720};
  mutate(w,p,c);
 });
}
test('9D-52 delivery enables ordinary production and consumption triggers replenishment',()=>{
 const s=productionFreightFixture(),early=advancePilot(s,120);
 assert.equal(businessEconomyReview(early,'buyer').production[0].produced,0);
 const reserved=advancePilot(early,121),review=pilotFreightReview(reserved);
 assert.equal(review.materialCommitments.length,1);assert.equal(review.materialCommitments[0].status,'pending');
 assert.equal(review.replenishment[0].availableUnits,0);
 const end=advancePilot(reserved,720),r=pilotFreightReview(end),b=businessEconomyReview(end,'buyer');
 assert.equal(r.ordered,3);assert.equal(b.production[0].produced,3);
 assert.equal(r.materialCommitments.length,3);assert.ok(r.materialCommitments.every(x=>x.status==='completed'));
 assert.equal(r.projection.consumed.find(x=>x.businessId==='buyer').units,27);
 assert.equal(b.freight.paidOre,186150);assert.equal(end.economy.accounts.d1.earnedOre,36000);
 assert.ok(b.ok&&reconcileEconomy(end,'d1').ok);
});
test('9D-52 concurrent workers cannot reserve the same delivered stock',()=>{
 const s=productionFreightFixture((_w,p)=>{p.d2.economyPolicy.work=structuredClone(p.d1.economyPolicy.work)});
 const r=pilotFreightReview(advancePilot(s,121));assert.equal(r.materialCommitments.length,1);
});
test('9D-52 no transport or incomplete recipe blocks production',()=>{
 for(const change of [(_w,_p,c)=>{c.offers=[]},(w)=>{w.catalog.make.businessEmployment.production.freightInputs.push({synthetic:true,productId:'freight:thread',units:1})}]){
  const t=advancePilot(productionFreightFixture(change),720);assert.equal(businessEconomyReview(t,'buyer').production[0].produced,0);assert.equal(pilotFreightReview(t).materialCommitments.length,0);
 }
});
test('9D-52 opening stock is usable without any shipment and not charged again',()=>{
 const t=advancePilot(productionFreightFixture((_w,_p,c)=>{c.offers=[];c.opening.push({businessId:'buyer',productId:'freight:raw',units:9})}),120);
 assert.equal(businessEconomyReview(t,'buyer').production[0].produced,1);assert.equal(pilotFreightReview(t).ordered,0);assert.equal(businessEconomyReview(t,'buyer').freight.paidOre,0);
});
test('9D-52 direct wholesale input and delivered input cannot overlap',()=>{
 assert.throws(()=>productionFreightFixture(w=>{w.catalog.make.businessEmployment.production.input={synthetic:true,eventId:'finished',packs:1}}));
});
test('9D-52 mid-production reload preserves inventory and wages',()=>{
 const s=productionFreightFixture(),a=advancePilot(s,720),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,150))),720);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(pilotFreightReview(a),pilotFreightReview(b));
});


function demandControlledFreight(s,overrides={}){
 return enableProductionResponse(s,{synthetic:true,accepted:true,businessId:'buyer',productId:'finished',periodDays:1,coverPeriods:1,bootstrapUnits:1,minimumStockUnits:0,maximumStockUnits:3,maximumProductionUnits:3,...overrides});
}
test('9D-53 finished stock target suppresses new raw purchases without cancelling accepted work',()=>{
 const s=demandControlledFreight(productionFreightFixture()),a=advancePilot(s,121);
 assert.equal(pilotFreightReview(a).ordered,1);
 assert.equal(pilotFreightReview(a).materialCommitments.length,1);
 const end=advancePilot(a,720),r=pilotFreightReview(end);
 assert.equal(businessEconomyReview(end,'buyer').production[0].produced,1);
 assert.equal(r.ordered,1);assert.equal(r.replenishment[0].orderUnits,9);
 assert.equal(r.replenishment[0].effectiveOrderUnits,0);assert.ok(r.replenishment[0].productionSuspended);
});
test('9D-53 zero initial market target prevents speculative raw procurement',()=>{
 const s=demandControlledFreight(productionFreightFixture(),{bootstrapUnits:0}),t=advancePilot(s,720);
 assert.equal(pilotFreightReview(t).ordered,0);assert.equal(businessEconomyReview(t,'buyer').production[0].produced,0);
});
test('9D-53 previously ordered stock is retained when market target changes',()=>{
 const s=advancePilot(productionFreightFixture(),1),t=demandControlledFreight(s,{bootstrapUnits:0}),end=advancePilot(t,720);
 const r=pilotFreightReview(end);assert.equal(r.ordered,1);assert.equal(r.replenishment[0].availableUnits,9);
 assert.equal(r.materialCommitments.length,0);assert.equal(businessEconomyReview(end,'buyer').freight.paidOre,62050);
});
test('9D-53 unregulated co-product prevents overbroad procurement suspension',()=>{
 const s=productionFreightFixture(w=>{
  w.catalog.make2={...structuredClone(w.catalog.make),id:'make2'};w.catalog.make2.businessEmployment.production.eventId='finished2';
  w.catalog.finished2={...structuredClone(w.catalog.finished),id:'finished2'};
 });
 const t=advancePilot(demandControlledFreight(s,{bootstrapUnits:0}),120);
 assert.equal(pilotFreightReview(t).ordered,1);assert.equal(pilotFreightReview(t).replenishment[0].productionSuspended,false);
});
test('9D-53 actual retail sale reopens raw procurement in the following market period',()=>{
 const s=productionFreightFixture((w,p,c)=>{
  p.d1.economyPolicy.work.weekdays=[0,1];
  w.agents.d2.balanceOre=200000;p.d2.businessDemand={eventIds:['finished'],synthetic:true,weeklyBudgetOre:90000,maxTripOre:90000,maxWeeklyPurchases:1};
  const first=c.offers[0];c.offers.push({...structuredClone(first),id:'day2',contract:{...first.contract,departMinute:1450}});
 });
 const a=advancePilot(demandControlledFreight(s),1440);
 assert.equal(businessEconomyReview(a,'buyer').production[0].sold,1);
 assert.equal(productionResponseReview(a,'buyer').products[0].priorSalesUnits,1);
 const b=advancePilot(a,1561);assert.equal(pilotFreightReview(b).ordered,2);
 const t=advancePilot(b,1800);assert.equal(businessEconomyReview(t,'buyer').production[0].produced,2);assert.ok(reconcileEconomy(t,'d2').ok);
});


function longMarketFixture(){
 const s=productionFreightFixture((w,p,c)=>{
  for(const id of Object.keys(p))if(!['d0','d1','d2'].includes(id)){delete p[id];delete w.agents[id];}
  p.d1.economyPolicy.work.weekdays=[0,1,2,3,4,5,6];
  w.agents.d2.balanceOre=200000;p.d2.businessDemand={eventIds:['finished'],synthetic:true,weeklyBudgetOre:90000,maxTripOre:90000,maxWeeklyPurchases:1};
  c.opening[0].units=9*90;
  const first=c.offers[0];c.offers=Array.from({length:90},(_,day)=>({...structuredClone(first),id:'day'+day,contract:{...first.contract,departMinute:day*1440+10}}));
  for(const [id,listing] of Object.entries(w.catalog))if(id.startsWith('listing-'))listing.outfitPurchase.secondhand.business.operations.rentOre=1000;
 });
 return demandControlledFreight(s);
}
function advanceLongMarket(s,days,{reload=false}={}){
 const checkpoints=[];
 for(let day=1;day<=days;day++){
  s=advancePilot(s,day*1440);
  if(reload&&day%7===0)s=JSON.parse(JSON.stringify(s));
  if([1,2,7,30,60,90].includes(day)){
   const f=pilotFreightReview(s),b=businessEconomyReview(s,'buyer'),c=businessEconomyReview(s,'c0'),supplier=businessEconomyReview(s,'supplier');
   checkpoints.push({day,ordered:f.ordered,produced:b.production[0].produced,sold:b.production[0].sold,stock:b.production[0].available,buyerBalance:b.balanceOre,carrierBalance:c.balanceOre,supplierBalance:supplier.balanceOre,paidFreightWages:f.paidWageOre,ordinaryWages:s.economy.accounts.d1.paidWagesOre,rawStock:f.replenishment[0].availableUnits,materialCommitments:f.materialCommitments.length});
   assert.ok(b.ok&&c.ok&&supplier.ok&&f.tradeBalanced);
   assert.ok(Object.keys(s.profiles).every(id=>reconcileEconomy(s,id).ok));
   assert.equal(b.production[0].produced,b.production[0].sold+b.production[0].reserved+b.production[0].available);
   assert.equal(f.projection.shipments.filter(x=>x.status==='delivered').reduce((n,x)=>n+x.units,0),f.materialCommitments.reduce((n,x)=>n+x.inputs[0].units,0)+f.replenishment[0].availableUnits);
  }
 }
 return {s,checkpoints};
}
test('9D-54 30 and 90 day integrated market stays balanced after demand falls',()=>{
 const {s,checkpoints}=advanceLongMarket(longMarketFixture(),90);
 const d30=checkpoints.find(x=>x.day===30),d90=checkpoints.find(x=>x.day===90);
 assert.equal(d30.ordered,2);assert.equal(d30.produced,2);assert.equal(d30.sold,1);assert.equal(d30.stock,1);
 assert.equal(d90.ordered,d30.ordered);assert.equal(d90.produced,d30.produced);assert.equal(d90.sold,d30.sold);assert.equal(d90.stock,1);
 assert.equal(d90.rawStock,0);assert.equal(d90.materialCommitments,2);
 assert.equal(d90.paidFreightWages,26000);assert.equal(d90.ordinaryWages,24000);
 assert.equal(d30.buyerBalance-d90.buyerBalance,60000);
 assert.equal(d30.carrierBalance-d90.carrierBalance,60000);
 assert.equal(d30.supplierBalance-d90.supplierBalance,60000);
 assert.equal(s.calendar.minute,129600);
});
test('9D-54 30 day weekly reload preserves every account and stock checkpoint',()=>{
 const a=advanceLongMarket(longMarketFixture(),30),b=advanceLongMarket(longMarketFixture(),30,{reload:true});
 assert.deepEqual(a.checkpoints,b.checkpoints);assert.deepEqual(a.s.calendar,b.s.calendar);assert.deepEqual(a.s.economy,b.s.economy);
});


function recurringMarketFixture(population=3){
 const s=productionFreightFixture((w,p,c)=>{
  for(const id of Object.keys(p))if(Number(id.slice(1))>=population){delete p[id];delete w.agents[id];}
  p.d1.economyPolicy.work.weekdays=[0,1,2,3,4,5,6];
  w.agents.d2.balanceOre=2000000;
  // Only the recurring customer has access to this synthetic home. Free
  // meals and rest isolate the commercial cash flows under test.
  w.places.customerHome={opening:[[0,10080]],capacity:1};
  w.agents.d2.placeId='customerHome';w.agents.d2.homeId='customerHome';
  w.routes.push({id:'cb',from:'customerHome',to:'b',mode:'truck',minutes:10,costOre:0},{id:'bc',from:'b',to:'customerHome',mode:'truck',minutes:10,costOre:0});
  w.catalog.customerMeal={id:'customerMeal',kind:'meal',placeId:'customerHome',durationMinutes:30,priceOre:0,relief:100};
  w.catalog.customerRest={id:'customerRest',kind:'rest',placeId:'customerHome',durationMinutes:60,priceOre:0,relief:100};
  p.d2.businessDemand={eventIds:['finished'],synthetic:true,weeklyBudgetOre:90000,maxTripOre:90000,maxWeeklyPurchases:1};
  c.opening[0].units=9*90;
  const first=c.offers[0];c.offers=Array.from({length:90},(_,day)=>({...structuredClone(first),id:'day'+day,contract:{...first.contract,departMinute:day*1440+10}}));
  for(const [id,listing] of Object.entries(w.catalog))if(id.startsWith('listing-'))listing.outfitPurchase.secondhand.business.operations.rentOre=1000;
 });
 return demandControlledFreight(s,{periodDays:7,maximumStockUnits:2,maximumProductionUnits:2});
}
function recurringMarketAudit(population,days){
 const {s,checkpoints}=advanceLongMarket(recurringMarketFixture(population),days,{reload:true});
 const f=pilotFreightReview(s),buyer=businessEconomyReview(s,'buyer'),carrier=businessEconomyReview(s,'c0'),supplier=businessEconomyReview(s,'supplier');
 const retail=buyer.production[0],shipments=f.projection.shipments.filter(x=>x.status==='delivered'),goods=shipments.reduce((n,x)=>n+x.goodsOre,0),freight=shipments.reduce((n,x)=>n+x.freightOre,0);
 const fuel=shipments.length*2500,driver=s.economy.accounts.d0,worker=s.economy.accounts.d1,customer=s.economy.accounts.d2;
 const expectedSales=Math.ceil(days/7);
 assert.equal(Object.keys(s.economy.accounts).length,population);
 assert.equal(retail.sold,expectedSales);
 assert.equal(retail.produced,retail.sold+retail.available+retail.reserved);
 assert.ok(retail.available<=2);
 assert.equal(supplier.freight.receivedOre,goods);assert.equal(carrier.freight.receivedOre,freight);assert.equal(buyer.freight.paidOre,goods+freight);
 assert.equal(carrier.freight.paidOre,fuel+driver.paidWagesOre);
 assert.equal(f.paidWageOre,driver.paidWagesOre);assert.equal(buyer.payroll.paidWageOre,worker.paidWagesOre);
 assert.equal(retail.receiptsOre,expectedSales*90000);assert.equal(customer.openingBalanceOre-s.calendar.agents.d2.balanceOre,retail.receiptsOre);
 assert.equal(buyer.balanceOre,buyer.openingCashOre+retail.receiptsOre-goods-freight-worker.paidWagesOre-buyer.operations.paidOre);
 assert.equal(carrier.balanceOre,carrier.openingCashOre+freight-fuel-driver.paidWagesOre-carrier.operations.paidOre);
 assert.equal(supplier.balanceOre,supplier.openingCashOre+goods-supplier.operations.paidOre);
 const businessOpening=buyer.openingCashOre+carrier.openingCashOre+supplier.openingCashOre;
 const personalOpening=Object.values(s.economy.accounts).reduce((n,a)=>n+a.openingBalanceOre,0);
 const personalClosing=Object.values(s.calendar.agents).reduce((n,a)=>n+a.balanceOre,0);
 const businessClosing=buyer.balanceOre+carrier.balanceOre+supplier.balanceOre;
 assert.equal(businessOpening+personalOpening-businessClosing-personalClosing,fuel+buyer.operations.paidOre+carrier.operations.paidOre+supplier.operations.paidOre);
 assert.ok(Object.keys(s.profiles).every(id=>reconcileEconomy(s,id).ok));
 return {days,population,checkpoints,sales:retail.sold,produced:retail.produced,stock:retail.available,orders:f.ordered,goods,freight,fuel,driverPaid:driver.paidWagesOre,driverUnpaid:driver.unpaidOre,workerPaid:worker.paidWagesOre,workerUnpaid:worker.unpaidOre,retailReceipts:retail.receiptsOre,buyerBalance:buyer.balanceOre,carrierBalance:carrier.balanceOre,supplierBalance:supplier.balanceOre,externalExpenses:fuel+buyer.operations.paidOre+carrier.operations.paidOre+supplier.operations.paidOre};
}
test('9D-55 recurring weekly demand over 90 days reconciles companies and people',()=>{
 const r=recurringMarketAudit(3,90);assert.equal(r.sales,13);assert.ok(r.orders>=13&&r.orders<=15);
});
test('9D-55 108-character economy over 30 days preserves business and personal cash',()=>{
 const r=recurringMarketAudit(108,30);assert.equal(r.sales,5);assert.ok(r.orders>=5&&r.orders<=7);
});


function carrierPricingFixture({ceiling=20000,enabled=true}={}){
 return productionFreightFixture((w,p,c)=>{
  p.d1.economyPolicy.work.weekdays=[0,1];
  c.replenishment[0].maxFreightOre=ceiling;
  const first=c.offers[0];c.offers=[first,{...structuredClone(first),id:'day2',contract:{...first.contract,departMinute:1450}}];
  w.catalog['listing-c0'].outfitPurchase.secondhand.business.operations.rentOre=1000;
  if(enabled)c.carrierPricing=[{synthetic:true,carrierId:'c0',windowDays:7,minimumTrips:1,fixedShareBps:10000,targetContributionBps:1000,maxMarkupBps:3000,maxAdjustmentBps:500}];
 });
}
test('9D-56 actual completed transport costs determine bounded future markup',()=>{
 const s=carrierPricingFixture(),a=advancePilot(s,1440),r=pilotFreightReview(a).carrierPricing[0];
 assert.equal(r.completedTrips,1);assert.equal(r.revenueOre,17050);assert.equal(r.directCostOre,15500);
 assert.equal(r.fixedOre,1000);assert.equal(r.operatingResultOre,550);assert.equal(r.breakEvenMarkupBps,646);
 assert.equal(r.markupBps,1500);
 const t=advancePilot(a,1800),p=pilotFreightReview(t);
 assert.equal(p.ordered,2);assert.equal(p.projection.shipments[0].freightOre,17050);assert.equal(p.projection.shipments[1].freightOre,17825);
 assert.equal(businessEconomyReview(t,'c0').freight.receivedOre,34875);
 assert.ok(reconcileEconomy(t,'d0').ok);
});
test('9D-56 buyer price ceiling still prevents expensive new freight',()=>{
 const s=carrierPricingFixture({ceiling:17050}),t=advancePilot(advancePilot(s,1440),1800);
 assert.equal(pilotFreightReview(t).ordered,1);
});
test('9D-56 pricing opt-in and no-history fallback preserve authored quote',()=>{
 const s=carrierPricingFixture(),initial=pilotFreightReview(s).carrierPricing[0];
 assert.equal(initial.completedTrips,0);assert.equal(initial.markupBps,1000);
 const t=advancePilot(advancePilot(carrierPricingFixture({enabled:false}),1440),1800);
 assert.equal(pilotFreightReview(t).projection.shipments[1].freightOre,17050);
});
test('9D-56 invalid carrier pricing bounds fail closed',()=>{
 assert.throws(()=>productionFreightFixture((_w,_p,c)=>{c.carrierPricing=[{synthetic:true,carrierId:'c0',windowDays:0,minimumTrips:1,fixedShareBps:10000,targetContributionBps:1000,maxMarkupBps:3000,maxAdjustmentBps:500}]}));
});


function competingCarrierFixture({secondCapacity=27,secondCash=10000000,secondMarkup=1200}={}){
 return productionFreightFixture((w,p,c)=>{
  p.d1.economyPolicy.work.weekdays=[0,1];
  const first=c.offers[0];c.offers=[first,{...structuredClone(first),id:'c0-day2',contract:{...first.contract,departMinute:1450}}];
  w.catalog['listing-c0'].outfitPurchase.secondhand.business.operations.rentOre=1000;
  const listing=structuredClone(w.catalog['listing-c0']);listing.id='listing-rival';listing.outfitPurchase.secondhand.business.id='rival';listing.outfitPurchase.secondhand.business.openingCashOre=secondCash;w.catalog[listing.id]=listing;
  p.d3.freightEmployment={synthetic:true,carrierId:'rival'};
  const unload=structuredClone(w.catalog[first.contract.unloadEventId]);unload.id='rival-unload';unload.freight.carrierId='rival';w.catalog[unload.id]=unload;
  for(const day of [0,1])c.offers.push({...structuredClone(first),id:'rival-day'+day,markupBps:secondMarkup,contract:{...first.contract,carrierId:'rival',driverId:'d3',unloadEventId:unload.id,departMinute:day*1440+10},terms:{...first.terms,carrierId:'rival',driverId:'d3',capacityUnits:secondCapacity}});
  c.carrierPricing=[{synthetic:true,carrierId:'c0',windowDays:7,minimumTrips:1,fixedShareBps:10000,targetContributionBps:1000,maxMarkupBps:3000,maxAdjustmentBps:500}];
 });
}
test('9D-57 rising price transfers next contract to cheaper feasible competitor',()=>{
 const s=competingCarrierFixture(),a=advancePilot(s,1440),initial=pilotFreightReview(a);
 assert.equal(initial.competition.totalDeliveredTrips,1);
 assert.equal(initial.competition.carriers.find(x=>x.carrierId==='c0').tripShareBps,10000);
 assert.equal(initial.carrierPricing[0].markupBps,1500);
 const t=advancePilot(a,1800),r=pilotFreightReview(t),rows=r.competition.carriers;
 assert.equal(r.ordered,2);assert.equal(r.projection.shipments[0].carrierId,'c0');assert.equal(r.projection.shipments[0].freightOre,17050);
 assert.equal(r.projection.shipments[1].carrierId,'rival');assert.equal(r.projection.shipments[1].freightOre,17360);
 assert.equal(r.competition.totalRevenueOre,34410);
 assert.ok(rows.every(x=>x.deliveredTrips===1&&x.completedTrips===1&&x.tripShareBps===5000&&x.earnedWageOre===13000));
 assert.equal(rows.find(x=>x.carrierId==='rival').revenueShareBps,5045);
 assert.equal(businessEconomyReview(t,'rival').freight.receivedOre,17360);
 assert.ok(Object.keys(t.economy.accounts).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-57 cheapest rival without capacity or capital cannot win',()=>{
 for(const options of [{secondCapacity:8,secondMarkup:0},{secondCash:15000,secondMarkup:0}]){
  const t=advancePilot(advancePilot(competingCarrierFixture(options),1440),1800),r=pilotFreightReview(t);
  assert.equal(r.ordered,2);assert.ok(r.projection.shipments.every(x=>x.carrierId==='c0'));
  const loser=r.competition.carriers.find(x=>x.carrierId==='rival');assert.equal(loser.tripShareBps,0);assert.equal(loser.revenueOre,0);assert.equal(t.economy.accounts.d3.earnedOre,0);
 }
});
test('9D-57 empty market and pending contracts do not fabricate delivered market shares',()=>{
 const s=competingCarrierFixture(),r=pilotFreightReview(s);
 assert.equal(r.competition.totalDeliveredTrips,0);assert.ok(r.competition.carriers.every(x=>x.tripShareBps===null&&x.revenueShareBps===null));
 const t=advancePilot(s,1),p=pilotFreightReview(t).competition;
 assert.equal(p.carriers.find(x=>x.carrierId==='c0').openTrips,1);assert.equal(p.totalRevenueOre,0);
 assert.deepEqual(p,pilotFreightReview(JSON.parse(JSON.stringify(t))).competition);
});


function capacityFixture({minimumCashOre=0,rentOre=100,firstDayDemand=true,baseTrips=1}={}){
 return replenishmentBase(1,(w,p,c)=>{
  p.d3.freightEmployment={synthetic:true,carrierId:'c0'};
  c.opening[0].units=108;
  const first=c.offers[0],d=c.demands[0];
  c.offers=[0,1].flatMap(day=>[0,3].map(driver=>({...structuredClone(first),id:'cap-'+day+'-'+driver,contract:{...first.contract,driverId:'d'+driver,departMinute:day*1440+10},terms:{...first.terms,driverId:'d'+driver}})));
  c.demands=[0,1].flatMap(day=>[0,1].filter(()=>day||firstDayDemand).map(i=>({...d,id:'cap-demand-'+day+'-'+i,earliestMinute:day*1440,deadlineMinute:day*1440+45})));
  w.catalog['listing-c0'].outfitPurchase.secondhand.business.operations.rentOre=rentOre;
  c.carrierCapacity=[{synthetic:true,carrierId:'c0',windowDays:1,minTrips:1,baseTrips,maxTrips:3,expandBps:10000,reduceBps:2500,minimumCashOre}];
 });
}
test('9D-58 daily dispatch cap expands only after profitable full baseline utilization',()=>{
 const s=capacityFixture(),a=advancePilot(s,1);
 assert.equal(pilotFreightReview(a).ordered,1);
 assert.equal(pilotFreightReview(a).carrierCapacity[0].remainingTrips,0);
 const day=advancePilot(a,1440),r=pilotFreightReview(day).carrierCapacity[0];
 assert.equal(r.completedTrips,1);assert.equal(r.utilizationBps,10000);assert.equal(r.resultOre,1450);assert.equal(r.tripLimit,2);
 const t=advancePilot(day,1800),f=pilotFreightReview(t);
 assert.equal(f.ordered,3);assert.equal(f.competition.totalDeliveredTrips,3);
 assert.equal(t.economy.accounts.d0.earnedOre+t.economy.accounts.d3.earnedOre,39000);
 assert.ok(reconcileEconomy(t,'d0').ok&&reconcileEconomy(t,'d3').ok);
});
test('9D-58 high utilization without liquidity or profit cannot expand',()=>{
 for(const options of [{minimumCashOre:20000000},{rentOre:2000}]){
  const day=advancePilot(capacityFixture(options),1440),r=pilotFreightReview(day).carrierCapacity[0];
  assert.equal(r.tripLimit,1);
  assert.equal(pilotFreightReview(advancePilot(day,1800)).ordered,2);
 }
});
test('9D-58 idle offered capacity reduces dispatch allowance without creating new drivers',()=>{
 const s=capacityFixture({firstDayDemand:false,baseTrips:2}),a=advancePilot(s,1440),r=pilotFreightReview(a).carrierCapacity[0];
 assert.equal(r.utilizationBps,0);assert.equal(r.reason,'reduce');assert.equal(r.tripLimit,1);
 const b=advancePilot(a,1800);assert.equal(pilotFreightReview(b).ordered,1);assert.equal(Object.keys(b.profiles).length,108);
});

function investmentFixture({costOre=1000,protectedOre=0,rentOre=100}={}){
 return replenishmentBase(1,(w,p,c)=>{
  p.d3.freightEmployment={synthetic:true,carrierId:'c0'};
  c.opening[0].units=108;
  const first=c.offers[0],d=c.demands[0];
  c.offers=[0,1].flatMap(day=>[0,3].map(driver=>({...structuredClone(first),id:'cap-'+day+'-'+driver,contract:{...first.contract,driverId:'d'+driver,departMinute:day*1440+10},terms:{...first.terms,driverId:'d'+driver}})));
  c.demands=[0,1].flatMap(day=>[0,1].filter(()=>true).map(i=>({...d,id:'cap-demand-'+day+'-'+i,earliestMinute:day*1440,deadlineMinute:day*1440+45})));
  w.catalog['listing-c0'].outfitPurchase.secondhand.business.operations.rentOre=rentOre;
  c.carrierCapacity=[{synthetic:true,carrierId:'c0',windowDays:1,minTrips:1,baseTrips:1,maxTrips:3,expandBps:10000,reduceBps:2500,minimumCashOre:0}];
  c.carrierInvestment=[{synthetic:true,carrierId:'c0',assetId:'carrier-extra',costOre,usefulLifeDays:10,protectedOre,maxPaybackDays:10}];
 });
}

test('9D-59 expansion requires funded equipment before additional dispatch',()=>{
 const s=investmentFixture(),a=advancePilot(s,1440),r=pilotFreightReview(a).carrierInvestment[0];
 assert.equal(r.ready,true);assert.equal(r.effectiveTripLimit,1);assert.equal(r.estimatedPaybackDays,1);
 const cash=businessEconomyReview(a,'c0').balanceOre;
 const b=acquireCarrierExpansion(a,{synthetic:true,accepted:true,carrierId:'c0'});
 assert.equal(businessEconomyReview(b,'c0').balanceOre,cash-1000);
 assert.equal(businessEquipmentReview(b,'c0').investmentOre,1000);
 assert.equal(pilotFreightReview(b).carrierInvestment[0].effectiveTripLimit,2);
 assert.throws(()=>acquireCarrierExpansion(b,{synthetic:true,accepted:true,carrierId:'c0'}));
 assert.equal(pilotFreightReview(advancePilot(a,1800)).ordered,2);
 const c=advancePilot(b,1800);assert.equal(pilotFreightReview(c).ordered,3);assert.equal(c.economy.accounts.d0.earnedOre+c.economy.accounts.d3.earnedOre,39000);
 assert.ok(reconcileEconomy(c,'d0').ok&&reconcileEconomy(c,'d3').ok);
 const next=advancePilot(c,2880);assert.equal(businessEquipmentReview(next,'c0').depreciationOre,100);
 assert.deepEqual(pilotFreightReview(next),pilotFreightReview(JSON.parse(JSON.stringify(next))));
});
test('9D-59 protected funds, payback and explicit consent block ungrounded equipment purchase',()=>{
 for(const o of [{protectedOre:20000000},{costOre:10000},{rentOre:2000}]){
  const s=advancePilot(investmentFixture(o),1440);assert.equal(pilotFreightReview(s).carrierInvestment[0].ready,false);
  assert.throws(()=>acquireCarrierExpansion(s,{synthetic:true,accepted:true,carrierId:'c0'}));
  assert.equal(businessEquipmentReview(s,'c0').investmentOre,0);
 }
 const s=advancePilot(investmentFixture(),1440);assert.throws(()=>acquireCarrierExpansion(s,{synthetic:true,accepted:false,carrierId:'c0'}));
});

function recruitmentFixture({minimumCashOre=0,workerAccepted=true,mobilityIdleDays,alternativeJob=false,retraining=false,trainingVacancies=1}={}){
 const catalog={courses:[{id:'driver-course',certificate:'driver-cert',topicId:'transport',requiredMinutes:60,prerequisites:[],eventId:'driver-study',questions:Array.from({length:4},(_,i)=>({id:'q'+i,prompt:'Transport question '+i,options:['correct','wrong A','wrong B'],correct:0})),passCount:3}],jobs:alternativeJob?[{id:'warehouse-job',topicId:'transport',requires:['driver-cert'],positions:1,wageOrePerHour:14000,weekdays:[0,1,2,3,4,5,6],startMinute:0,endMinute:120,opensDay:4,eventId:'warehouse-work'}]:[]};
 if(retraining){
  catalog.courses.push({id:'warehouse-course',certificate:'warehouse-cert',topicId:'warehouse',requiredMinutes:60,prerequisites:['driver-cert'],eventId:'warehouse-study',questions:structuredClone(catalog.courses[0].questions),passCount:3});
  catalog.jobs=[{id:'warehouse-job',topicId:'warehouse',requires:['warehouse-cert'],positions:trainingVacancies||1,wageOrePerHour:14000,weekdays:[0,1,2,3,4,5,6],startMinute:0,endMinute:120,opensDay:3,eventId:'warehouse-work'}];
  if(!trainingVacancies)catalog.marketChanges=[{jobId:'warehouse-job',day:3,positions:0}];
 }
 return replenishmentBase(1,(w,p,c)=>{
  p.d3.careerPolicy={enabled:true,aptitude:1};p.d3.interests=['transport'];
  w.catalog['driver-study']={id:'driver-study',kind:'study',placeId:'a',durationMinutes:60,priceOre:0};
  if(retraining){w.catalog['warehouse-study']={id:'warehouse-study',kind:'study',placeId:'a',durationMinutes:60,priceOre:0};w.catalog.homeMeal={id:'homeMeal',kind:'meal',placeId:'a',durationMinutes:30,priceOre:0,relief:100};w.catalog.homeRest={id:'homeRest',kind:'rest',placeId:'a',durationMinutes:60,priceOre:0,relief:100};p.d3.economyPolicy.foodReserveOre=20000;p.d3.economyPolicy.aidDailyCapOre=1000;}
  if(alternativeJob||retraining)w.catalog['warehouse-work']={id:'warehouse-work',kind:'work',placeId:'a',durationMinutes:60,priceOre:0};
  c.opening[0].units=108;
  const first=c.offers[0],d=c.demands[0];
  c.offers=[first,...[0,3].map(driver=>({...structuredClone(first),id:'day2-'+driver,contract:{...first.contract,driverId:'d'+driver,departMinute:1450},terms:{...first.terms,driverId:'d'+driver}}))];
  c.demands=[d,...[0,1].map(i=>({...d,id:'day2-'+i,earliestMinute:1440,deadlineMinute:1485}))];
  w.catalog['listing-c0'].outfitPurchase.secondhand.business.operations.rentOre=100;
  c.carrierCapacity=[{synthetic:true,carrierId:'c0',windowDays:1,minTrips:1,baseTrips:1,maxTrips:2,expandBps:10000,reduceBps:2500,minimumCashOre:0}];
  c.driverRecruitment=[{synthetic:true,employerAccepted:true,workerAccepted,actorId:'d3',carrierId:'c0',certificate:'driver-cert',minimumCashOre,...(mobilityIdleDays!==undefined?{mobilityIdleDays}:{}),...(retraining?{retrainingJobIds:['warehouse-job']}:{})}];
 },catalog);
}
test('9D-60 actual study and passed exam precede funded driver recruitment',()=>{
 const a=advancePilot(recruitmentFixture(),1440);
 assert.equal(pilotFreightReview(a).driverRecruitment[0].certified,true);assert.equal(pilotFreightReview(a).driverRecruitment[0].hire,null);
 const t=advancePilot(a,1800),r=pilotFreightReview(t);
 assert.equal(r.driverRecruitment[0].hire.minute,1440);assert.equal(r.ordered,3);
 assert.equal(t.economy.accounts.d3.earnedOre,13000);assert.ok(reconcileEconomy(t,'d3').ok);
 assert.deepEqual(r,pilotFreightReview(JSON.parse(JSON.stringify(t))));
 const broken=structuredClone(t);broken.career.actors.d3.certificates=[];assert.throws(()=>pilotFreightReview(broken));
});
test('9D-60 capital and consent constrain candidate employment',()=>{
 const t=advancePilot(advancePilot(recruitmentFixture({minimumCashOre:20000000}),1440),1800);
 assert.equal(pilotFreightReview(t).ordered,2);assert.equal(pilotFreightReview(t).driverRecruitment[0].hire,null);assert.equal(t.economy.accounts.d3.earnedOre,0);
 assert.throws(()=>recruitmentFixture({workerAccepted:false}));
});

test('9D-61 inactive recruited driver leaves transport and enters ordinary labor market without losing accrued wages',()=>{
 let s=recruitmentFixture({mobilityIdleDays:1,alternativeJob:true});
 for(let day=1;day<=7;day++)s=advancePilot(s,day*1440);
 const r=pilotFreightReview(s).driverRecruitment[0],a=s.economy.accounts.d3;
 assert.equal(r.hire.minute,1440);assert.equal(r.release.minute,4320);
 assert.equal(s.career.actors.d3.jobId,'warehouse-job');assert.equal(s.profiles.d3.freightEmployment,undefined);
 assert.equal(pilotFreightReview(s).ordered,3);
 assert.ok(a.earnedOre>13000&&a.paidWagesOre>=13000&&reconcileEconomy(s,'d3').ok);
 assert.equal(pilotFreightReview(s).competition.carriers[0].paidWageOre,39000);
 assert.deepEqual(pilotFreightReview(s),pilotFreightReview(JSON.parse(JSON.stringify(s))));
});
test('9D-61 release is opt-in; altered historical employment is rejected',()=>{
 let s=recruitmentFixture();for(let day=1;day<=4;day++)s=advancePilot(s,day*1440);
 assert.equal(pilotFreightReview(s).driverRecruitment[0].release,null);
 const bad=structuredClone(s);delete bad.profiles.d3.freightEmployment;
 assert.throws(()=>pilotFreightReview(bad));
});

test('9D-62 released driver retrains for an accepted vacant role and preserves household aid and wages',()=>{
 let s=recruitmentFixture({mobilityIdleDays:1,retraining:true});
 for(let day=1;day<=7;day++)s=advancePilot(s,day*1440);
 const r=pilotFreightReview(s).driverRecruitment[0],a=s.career.actors.d3;
 assert.equal(r.release.minute,4320);assert.equal(r.retraining.jobId,'warehouse-job');assert.equal(r.retraining.minute,4320);
 assert.ok(a.certificates.some(x=>x.certificate==='warehouse-cert'&&x.minute>=r.release.minute));
 assert.equal(r.currentJobId,'warehouse-job');assert.ok(r.aidOre>0);assert.ok(s.economy.accounts.d3.paidWagesOre>=13000);assert.ok(reconcileEconomy(s,'d3').ok);
 assert.deepEqual(pilotFreightReview(s),pilotFreightReview(JSON.parse(JSON.stringify(s))));
});
test('9D-62 absent vacancy does not induce speculative retraining',()=>{
 let s=recruitmentFixture({mobilityIdleDays:1,retraining:true,trainingVacancies:0});
 for(let day=1;day<=5;day++)s=advancePilot(s,day*1440);
 const r=pilotFreightReview(s).driverRecruitment[0];assert.ok(r.release);assert.equal(r.retraining,null);assert.equal(r.currentJobId,null);
 assert.ok(!s.career.actors.d3.certificates.some(x=>x.certificate==='warehouse-cert'));assert.ok(reconcileEconomy(s,'d3').ok);
});

function competenceFixture({positions=1,enabled=true}={}){
 const questions=Array.from({length:4},(_,i)=>({id:'q'+i,prompt:'Warehouse question '+i,options:['correct','wrong A','wrong B'],correct:0}));
 const catalog={courses:[{id:'warehouse-course',certificate:'warehouse-cert',topicId:'warehouse-theory',requiredMinutes:60,prerequisites:[],eventId:'warehouse-study',questions,passCount:3}],jobs:[{id:'warehouse-job',topicId:'warehouse',requires:['warehouse-cert'],positions:1,wageOrePerHour:14000,weekdays:[0,1,2,3,4,5,6],startMinute:0,endMinute:120,opensDay:0,eventId:'warehouse-work'}],marketChanges:[{jobId:'warehouse-job',day:0,positions}]};
 return replenishmentBase(1,(w,p,c)=>{
  for(const id of ['d3','d4','d5']){p[id].careerPolicy={enabled:true,aptitude:id==='d3'?1:.9,marketStudy:enabled&&id!=='d5'};p[id].interests=['warehouse'];}
  w.catalog['warehouse-study']={id:'warehouse-study',kind:'study',placeId:'a',durationMinutes:60,priceOre:0};
  w.catalog['warehouse-work']={id:'warehouse-work',kind:'work',placeId:'a',durationMinutes:60,priceOre:0};
 },catalog);
}
test('9D-63 one funded vacancy induces one accepted study path and no speculative duplicate',()=>{
 const s=competenceFixture(),before=JSON.stringify(s),r=competenceMarketReview(s);
 assert.equal(JSON.stringify(s),before);assert.equal(r.rows[0].competenceGap,1);assert.equal(r.proposals.length,1);assert.equal(r.proposals[0].actorId,'d3');
 const a=advancePilot(s,1440);assert.equal(a.career.actors.d3.certificates.length,1);assert.equal(a.career.actors.d4.certificates.length,0);assert.equal(a.career.actors.d5.certificates.length,0);
 const b=advancePilot(a,1800);assert.equal(b.career.actors.d3.jobId,'warehouse-job');assert.equal(competenceMarketReview(b).rows[0].competenceGap,0);
 assert.ok(reconcileEconomy(b,'d3').ok);assert.deepEqual(competenceMarketReview(b),competenceMarketReview(JSON.parse(JSON.stringify(b))));
});
test('9D-63 closed vacancies and nonconsenting learners never create market study',()=>{
 for(const options of [{positions:0},{enabled:false}]){
  const s=competenceFixture(options);assert.equal(competenceMarketReview(s).proposals.length,0);
  const a=advancePilot(s,1440);assert.ok(['d3','d4','d5'].every(id=>a.career.actors[id].certificates.length===0));
 }
});

function educationCapacityFixture({slots=1,changes=[],requiredMinutes=60}={}){
 const questions=Array.from({length:4},(_,i)=>({id:'q'+i,prompt:'Course question '+i,options:['correct','wrong A','wrong B'],correct:0}));
 const catalog={courses:[{id:'warehouse-course',certificate:'warehouse-cert',topicId:'warehouse',requiredMinutes,dailyStudySlots:slots,prerequisites:[],eventId:'warehouse-study',questions,passCount:3}],jobs:[],studyCapacityChanges:changes};
 return replenishmentBase(1,(w,p)=>{
  for(const id of ['d3','d4','d5']){p[id].careerPolicy={enabled:true,aptitude:1};p[id].interests=['warehouse'];}
  w.catalog['warehouse-study']={id:'warehouse-study',kind:'study',placeId:'a',durationMinutes:60,priceOre:0};
  w.catalog.homeMeal={id:'homeMeal',kind:'meal',placeId:'a',durationMinutes:30,priceOre:0,relief:100};w.catalog.homeRest={id:'homeRest',kind:'rest',placeId:'a',durationMinutes:60,priceOre:0,relief:100};
 },catalog);
}
test('9D-64 course capacity constrains actual daily admissions and expands on scheduled day',()=>{
 const s=educationCapacityFixture({changes:[{courseId:'warehouse-course',day:1,slots:2}]});
 const a=advancePilot(s,1440),first=studyCapacityReview(a,0).courses[0];
 assert.equal(first.capacity,1);assert.equal(first.bookedSessions,1);assert.equal(first.completedSessions,1);assert.equal(first.remainingSlots,0);
 assert.equal(Object.values(a.career.actors).filter(x=>x.certificates.length).length,1);
 const b=advancePilot(a,2880),second=studyCapacityReview(b,1).courses[0];
 assert.equal(second.capacity,2);assert.equal(second.bookedSessions,2);assert.equal(second.completedSessions,2);assert.equal(second.uniqueLearners,2);
 assert.equal(Object.values(b.career.actors).filter(x=>x.certificates.length).length,3);
 assert.deepEqual(studyCapacityReview(b,1),studyCapacityReview(JSON.parse(JSON.stringify(b)),1));
});
test('9D-64 closed course opens later without inventing study sessions',()=>{
 const s=educationCapacityFixture({slots:0,changes:[{courseId:'warehouse-course',day:1,slots:1}]});
 const a=advancePilot(s,1440);assert.equal(studyCapacityReview(a,0).courses[0].bookedSessions,0);
 const b=advancePilot(a,2880);assert.equal(studyCapacityReview(b,1).courses[0].completedSessions,1);
 assert.throws(()=>educationCapacityFixture({slots:-1}));
 assert.throws(()=>educationCapacityFixture({changes:[{courseId:'warehouse-course',day:1,slots:1},{courseId:'warehouse-course',day:1,slots:2}]}));
});
test('9D-64 one daily session per learner prevents monopolizing a bounded course',()=>{
 const s=educationCapacityFixture({slots:3,requiredMinutes:120}),a=advancePilot(s,1440);
 const r=studyCapacityReview(a,0).courses[0];assert.equal(r.bookedSessions,3);assert.equal(r.uniqueLearners,3);assert.ok(Object.values(a.career.actors).every(x=>x.certificates.length===0));
 const b=advancePilot(a,2880);assert.equal(studyCapacityReview(b,1).courses[0].completedSessions,3);assert.ok(Object.values(b.career.actors).every(x=>x.certificates.length===1));
});

function fundedEducationFixture({openingCashOre=1000,budgetOre=800,protectedOre=0}={}){
 const questions=Array.from({length:4},(_,i)=>({id:'q'+i,prompt:'Course question '+i,options:['correct','wrong A','wrong B'],correct:0}));
 const catalog={courses:[{id:'warehouse-course',certificate:'warehouse-cert',topicId:'warehouse',requiredMinutes:60,dailyStudySlots:3,prerequisites:[],eventId:'warehouse-study',questions,passCount:3,sessionFunding:{synthetic:true,accepted:true,businessId:'school',sessionCostOre:400,budgetOre,protectedOre}}],jobs:[]};
 return replenishmentBase(1,(w,p)=>{
  for(const id of ['d3','d4','d5']){p[id].careerPolicy={enabled:true,aptitude:1};p[id].interests=['warehouse'];}
  w.catalog['warehouse-study']={id:'warehouse-study',kind:'study',placeId:'a',durationMinutes:60,priceOre:0};
  const listing=structuredClone(w.catalog['listing-c0']);listing.id='listing-school';listing.outfitPurchase.secondhand.business.id='school';listing.outfitPurchase.secondhand.business.openingCashOre=openingCashOre;w.catalog[listing.id]=listing;
 },catalog);
}
test('9D-65 school budget funds exactly two of three study places without student charges',()=>{
 const s=fundedEducationFixture(),a=advancePilot(s,1440),r=educationFundingReview(a).rows[0],b=businessEconomyReview(a,'school');
 assert.equal(r.paidSessions,2);assert.equal(r.completedSessions,2);assert.equal(r.spentOre,800);assert.equal(r.remainingBudgetOre,0);assert.equal(r.canFundNext,false);
 assert.equal(b.educationExpenseOre,800);assert.equal(b.balanceOre,199);assert.equal(b.operations.netCashFlowOre,-801);assert.equal(b.ok,true);
 assert.equal(Object.values(a.career.actors).filter(x=>x.certificates.length).length,2);
 assert.ok(['d3','d4','d5'].every(id=>reconcileEconomy(a,id).ok&&a.calendar.agents[id].balanceOre===10000));
 const next=advancePilot(a,2880);assert.equal(educationFundingReview(next).rows[0].paidSessions,2);
 assert.deepEqual(educationFundingReview(next),educationFundingReview(JSON.parse(JSON.stringify(next))));
});
test('9D-65 cash headroom and protected operating funds constrain education even with budget',()=>{
 for(const [options,expected] of [[{openingCashOre:500},1],[{protectedOre:700},0]]){
  const a=advancePilot(fundedEducationFixture(options),1440),r=educationFundingReview(a).rows[0];assert.equal(r.paidSessions,expected);assert.equal(r.spentOre,400*expected);
 }
 assert.throws(()=>fundedEducationFixture({budgetOre:399}));
});

function instructorFixture({openingCashOre=100000,teacherInterested=true,maxLearners=2,growth=false,teacherCount=1,studentCount=3}={}){
 const questions=Array.from({length:4},(_,i)=>({id:'q'+i,prompt:'Question '+i,options:['correct','wrong A','wrong B'],correct:0}));
 const catalog={courses:[{id:'teacher-course',certificate:'teacher-cert',topicId:'teaching',requiredMinutes:60,prerequisites:[],eventId:'teacher-study',questions,passCount:3},{id:'warehouse-course',certificate:'warehouse-cert',topicId:'warehouse',requiredMinutes:60,dailyStudySlots:3,prerequisites:[],eventId:'warehouse-study',questions,passCount:3,instructor:{synthetic:true,accepted:true,jobId:'teacher-job',maxLearnersPerBlock:maxLearners,...(growth?{demandStaffing:true}:{})}}],jobs:[{id:'teacher-job',topicId:'teaching',requires:['teacher-cert'],positions:teacherCount,wageOrePerHour:14000,weekdays:[1],startMinute:0,endMinute:60,opensDay:1,eventId:'teacher-work'}]};
 return replenishmentBase(1,(w,p)=>{
  for(const id of [...['d3','d4','d5'],...Array.from({length:teacherCount},(_,i)=>'d'+(6+i))]){p[id].careerPolicy={enabled:true,aptitude:1};p[id].interests=Number(id.slice(1))>=6?(teacherInterested?['teaching']:[]):Number(id.slice(1))<3+studentCount?['warehouse']:[];}
  w.catalog['teacher-study']={id:'teacher-study',kind:'study',placeId:'a',durationMinutes:60,priceOre:0};
  w.catalog['warehouse-study']={id:'warehouse-study',kind:'study',placeId:'a',durationMinutes:60,priceOre:0};
  w.catalog['teacher-work']={id:'teacher-work',kind:'work',placeId:'a',durationMinutes:60,priceOre:0,businessEmployment:{synthetic:true,businessId:'school',wageOrePerHour:14000}};
  const listing=structuredClone(w.catalog['listing-c0']);listing.id='listing-school';listing.outfitPurchase.secondhand.business.id='school';listing.outfitPurchase.secondhand.business.openingCashOre=openingCashOre;w.catalog[listing.id]=listing;
  w.catalog.homeMeal={id:'homeMeal',kind:'meal',placeId:'a',durationMinutes:30,priceOre:0,relief:100};w.catalog.homeRest={id:'homeRest',kind:'rest',placeId:'a',durationMinutes:60,priceOre:0,relief:100};
 },catalog);
}
test('9D-66 certified employed instructor teaches two learners in one funded block and receives one wage',()=>{
 let s=advancePilot(instructorFixture(),1440);
 assert.equal(s.career.actors.d6.certificates.length,1);assert.equal(studyCapacityReview(s,0).courses[1].bookedSessions,0);
 s=advancePilot(s,2880);
 const r=instructorStudyReview(s);assert.equal(r.rows.length,1);assert.equal(r.rows[0].learners.length,2);assert.equal(r.rows[0].creditedLearners,2);assert.equal(r.rows[0].wageOre,14000);
 assert.equal(s.economy.accounts.d6.earnedOre,14000);assert.equal(businessEconomyReview(s,'school').payroll.earnedWageOre,14000);
 assert.equal(['d3','d4','d5'].filter(id=>s.career.actors[id].certificates.length).length,2);
 for(let day=3;day<=7;day++)s=advancePilot(s,day*1440);
 assert.equal(s.economy.accounts.d6.paidWagesOre,14000);assert.equal(businessEconomyReview(s,'school').payroll.paidWageOre,14000);assert.equal(instructorStudyReview(s).rows[0].paidWageOre,14000);
 assert.ok(businessEconomyReview(s,'school').ok&&reconcileEconomy(s,'d6').ok);
 assert.deepEqual(instructorStudyReview(s),instructorStudyReview(JSON.parse(JSON.stringify(s))));
});
test('9D-66 absent credentials or employer wage funding prevents instructor-backed study',()=>{
 for(const opts of [{teacherInterested:false},{openingCashOre:10000}]){
  let s=advancePilot(instructorFixture(opts),1440);s=advancePilot(s,2880);
  assert.equal(instructorStudyReview(s).rows.length,0);assert.equal(studyCapacityReview(s,1).courses[1].bookedSessions,0);assert.equal(s.economy.accounts.d6.earnedOre,0);
 }
 assert.throws(()=>instructorFixture({maxLearners:0}));
});

test('9D-67 student demand opens only the necessary funded instructor vacancies',()=>{
 let s=advancePilot(instructorFixture({growth:true,teacherCount:3}),1440);
 const before=JSON.stringify(s),r=educationStaffingReview(s).rows[0];
 assert.equal(JSON.stringify(s),before);assert.equal(r.waitingLearners,3);assert.equal(r.desiredTeachers,2);assert.equal(r.fundedNewTeachers,2);
 s=advancePilot(s,2880);const blocks=instructorStudyReview(s).rows;
 assert.equal(blocks.length,2);assert.equal(blocks.reduce((n,r)=>n+r.creditedLearners,0),3);
 assert.equal(s.career.hires.filter(h=>h.jobId==='teacher-job').length,2);assert.equal(businessEconomyReview(s,'school').payroll.earnedWageOre,28000);
 assert.equal(educationStaffingReview(s).rows[0].fundedNewTeachers,0);assert.ok(businessEconomyReview(s,'school').ok);
 assert.deepEqual(educationStaffingReview(s),educationStaffingReview(JSON.parse(JSON.stringify(s))));
});
test('9D-67 no learner demand or insufficient payroll headroom limits teacher growth',()=>{
 for(const [options,expected] of [[{studentCount:0},0],[{openingCashOre:20000},1]]){
  let s=advancePilot(instructorFixture({growth:true,teacherCount:3,...options}),1440);
  assert.equal(educationStaffingReview(s).rows[0].fundedNewTeachers,expected);
  s=advancePilot(s,2880);assert.equal(s.career.hires.filter(h=>h.jobId==='teacher-job').length,expected);
  assert.equal(instructorStudyReview(s).rows.length,expected);
 }
});

function tuitionFixture({consent=true,maximumSessionOre=6000,totalBudgetOre=12000,foodReserveOre=0,openingCashOre=8000,requiredMinutes=60,publicFinance=null}={}){
 const questions=Array.from({length:4},(_,i)=>({id:'q'+i,prompt:'Course question '+i,options:['correct','wrong A','wrong B'],correct:0}));
 const catalog={courses:[{id:'warehouse-course',certificate:'warehouse-cert',topicId:'warehouse',requiredMinutes,dailyStudySlots:3,prerequisites:[],eventId:'warehouse-study',questions,passCount:3,sessionFunding:{synthetic:true,accepted:true,businessId:'school',sessionCostOre:4000,budgetOre:12000,protectedOre:0,tuitionOre:6000}}],jobs:[]};
 return replenishmentBase(1,(w,p)=>{
  for(const id of ['d3','d4','d5']){p[id].careerPolicy={enabled:true,aptitude:1,tuitionConsent:{synthetic:true,accepted:consent&&id!=='d5',courseIds:['warehouse-course'],maximumSessionOre,totalBudgetOre}};p[id].interests=['warehouse'];p[id].economyPolicy.foodReserveOre=foodReserveOre;}
  w.catalog['warehouse-study']={id:'warehouse-study',kind:'study',placeId:'a',durationMinutes:60,priceOre:6000};
  const listing=structuredClone(w.catalog['listing-c0']);listing.id='listing-school';listing.outfitPurchase.secondhand.business.id='school';listing.outfitPurchase.secondhand.business.openingCashOre=openingCashOre;w.catalog[listing.id]=listing;
  w.catalog.homeMeal={id:'homeMeal',kind:'meal',placeId:'a',durationMinutes:30,priceOre:0,relief:100};w.catalog.homeRest={id:'homeRest',kind:'rest',placeId:'a',durationMinutes:60,priceOre:0,relief:100};
 },catalog,publicFinance);
}
test('9D-68 student tuition is earned once on completed study and exactly matches household expenditure',()=>{
 const s=tuitionFixture(),a=advancePilot(s,1),pending=educationFundingReview(a).rows[0];
 assert.equal(pending.paidSessions,2);assert.equal(pending.tuitionPendingOre,12000);assert.equal(pending.tuitionReceivedOre,0);assert.equal(businessEconomyReview(a,'school').receiptsOre,0);
 const b=advancePilot(a,1440),r=educationFundingReview(b).rows[0],school=businessEconomyReview(b,'school');
 assert.equal(r.tuitionReceivedOre,12000);assert.equal(r.tuitionPendingOre,0);assert.equal(school.educationTuitionOre,12000);assert.equal(school.educationExpenseOre,8000);assert.equal(school.balanceOre,11999);assert.equal(school.operations.netCashFlowOre,3999);
 assert.equal(b.calendar.agents.d3.balanceOre,4000);assert.equal(b.calendar.agents.d4.balanceOre,4000);assert.equal(b.calendar.agents.d5.balanceOre,10000);
 assert.ok(['d3','d4','d5'].every(id=>reconcileEconomy(b,id).ok));assert.equal(school.ok,true);
 assert.deepEqual(educationFundingReview(b),educationFundingReview(JSON.parse(JSON.stringify(b))));
});
test('9D-68 tuition consent, maximum fee, total budget and household reserve are enforced',()=>{
 for(const options of [{consent:false},{maximumSessionOre:5999},{totalBudgetOre:5999},{foodReserveOre:4001},{openingCashOre:3999}]){
  const s=advancePilot(tuitionFixture(options),1440);assert.equal(educationFundingReview(s).rows[0].paidSessions,0);assert.equal(businessEconomyReview(s,'school').receiptsOre,0);
 }
 const a=advancePilot(tuitionFixture({totalBudgetOre:6000,requiredMinutes:120}),1440),b=advancePilot(a,2880);
 assert.equal(educationFundingReview(b).rows[0].paidSessions,2);assert.ok(Object.values(b.career.actors).every(x=>x.certificates.length===0));
});

function grantEducationFixture({appropriationOre=8000,perSessionOre=4000,openingCashOre=8000,publicFinance=null,aid=false}={}){
 const questions=Array.from({length:4},(_,i)=>({id:'q'+i,prompt:'Course question '+i,options:['correct','wrong A','wrong B'],correct:0}));
 const catalog={courses:[{id:'warehouse-course',certificate:'warehouse-cert',topicId:'warehouse',requiredMinutes:60,dailyStudySlots:3,prerequisites:[],eventId:'warehouse-study',questions,passCount:3,sessionFunding:{synthetic:true,accepted:true,businessId:'school',sessionCostOre:4000,budgetOre:12000,protectedOre:0,publicGrant:{synthetic:true,accepted:true,appropriationOre,perSessionOre}}}],jobs:[]};
 return replenishmentBase(1,(w,p)=>{
  for(const id of ['d3','d4','d5']){p[id].careerPolicy={enabled:true,aptitude:1};p[id].interests=['warehouse'];}
  if(aid){w.agents.d9.balanceOre=0;p.d9.economyPolicy.foodReserveOre=3000;p.d9.economyPolicy.aidDailyCapOre=1000;}
  w.catalog['warehouse-study']={id:'warehouse-study',kind:'study',placeId:'a',durationMinutes:60,priceOre:0};
  const listing=structuredClone(w.catalog['listing-c0']);listing.id='listing-school';listing.outfitPurchase.secondhand.business.id='school';listing.outfitPurchase.secondhand.business.openingCashOre=openingCashOre;w.catalog[listing.id]=listing;
  w.catalog.homeMeal={id:'homeMeal',kind:'meal',placeId:'a',durationMinutes:30,priceOre:0,relief:100};w.catalog.homeRest={id:'homeRest',kind:'rest',placeId:'a',durationMinutes:60,priceOre:0,relief:100};
 },catalog,publicFinance);
}
test('9D-69 public appropriation reserves then settles exactly two free education sessions',()=>{
 const a=advancePilot(grantEducationFixture(),1),r=educationFundingReview(a).rows[0];
 assert.deepEqual(r.grantBalance,{appropriationOre:8000,paidOre:0,reservedOre:8000,remainingOre:0});
 assert.equal(businessEconomyReview(a,'school').receiptsOre,0);
 const b=advancePilot(a,1440),q=educationFundingReview(b).rows[0],school=businessEconomyReview(b,'school');
 assert.deepEqual(q.grantBalance,{appropriationOre:8000,paidOre:8000,reservedOre:0,remainingOre:0});
 assert.equal(school.educationGrantOre,8000);assert.equal(school.educationExpenseOre,8000);assert.equal(school.balanceOre,7999);
 assert.equal(Object.values(b.career.actors).filter(x=>x.certificates.length).length,2);
 assert.ok(['d3','d4','d5'].every(id=>b.calendar.agents[id].balanceOre===10000&&reconcileEconomy(b,id).ok));
 const c=advancePilot(b,2880);assert.equal(educationFundingReview(c).rows[0].paidSessions,2);assert.ok(businessEconomyReview(c,'school').ok);
 assert.deepEqual(educationFundingReview(c),educationFundingReview(JSON.parse(JSON.stringify(c))));
});
test('9D-69 grants cannot finance upfront expenditure without school liquidity or exceed appropriation',()=>{
 const s=advancePilot(grantEducationFixture({openingCashOre:3999}),1440);
 assert.equal(educationFundingReview(s).rows[0].grantBalance.paidOre,0);
 const b=advancePilot(grantEducationFixture({appropriationOre:5000}),1440);
 assert.equal(educationFundingReview(b).rows[0].grantBalance.remainingOre,1000);assert.equal(educationFundingReview(b).rows[0].paidSessions,1);
 assert.throws(()=>grantEducationFixture({appropriationOre:3999}));assert.throws(()=>grantEducationFixture({perSessionOre:4001}));
});

test('9D-70 shared treasury funds free education and assistance before collecting gross-payday wage tax',()=>{
 let s=grantEducationFixture({publicFinance:{synthetic:true,accepted:true,openingCashOre:5000,wageTaxBps:2000},aid:true});
 s=advancePilot(s,1);let r=publicFinanceReview(s);assert.equal(r.educationReservedOre,4000);assert.equal(r.availableOre,1000);assert.equal(r.educationPaidOre,0);
 s=advancePilot(s,1440);r=publicFinanceReview(s);assert.equal(r.educationPaidOre,4000);assert.equal(r.assistanceOre,1000);assert.equal(r.availableOre,0);
 for(let day=2;day<=6;day++)s=advancePilot(s,day*1440);
 assert.equal(publicFinanceReview(s).taxOre,0);assert.equal(s.economy.accounts.d9.aidOre,1000);
 s=advancePilot(s,10080);r=publicFinanceReview(s);
 assert.equal(r.taxOre,2600);assert.equal(r.assistanceOre,2000);assert.equal(r.availableOre,1600);
 assert.equal(s.economy.accounts.d0.paidWagesOre,13000);assert.equal(reconcileEconomy(s,'d0').wageTaxPaidOre,2600);assert.equal(reconcileEconomy(s,'d0').netWagesOre,10400);
 assert.ok(reconcileEconomy(s,'d0').ok&&reconcileEconomy(s,'d9').ok&&businessEconomyReview(s,'school').ok);
 assert.deepEqual(publicFinanceReview(s),publicFinanceReview(JSON.parse(JSON.stringify(s))));
 const broken=structuredClone(s);broken.economy.accounts.d0.entries=broken.economy.accounts.d0.entries.filter(x=>x.kind!=='wage-tax');assert.throws(()=>publicFinanceReview(broken));
});
test('9D-70 zero treasury forbids new grant and welfare spending without borrowing',()=>{
 const s=advancePilot(grantEducationFixture({publicFinance:{synthetic:true,accepted:true,openingCashOre:0,wageTaxBps:0},aid:true}),1440);
 const r=publicFinanceReview(s);assert.equal(r.availableOre,0);assert.equal(r.educationPaidOre,0);assert.equal(r.assistanceOre,0);assert.equal(educationFundingReview(s).rows[0].paidSessions,0);
 assert.throws(()=>grantEducationFixture({publicFinance:{synthetic:true,accepted:true,openingCashOre:0,wageTaxBps:10001}}));
});

test('9D-71 progressive weekly wage tax and protected welfare budget reconcile with education grants',()=>{
 const policy={synthetic:true,accepted:true,openingCashOre:8000,wageTaxBps:0,weeklyTaxBrackets:[{fromOre:0,rateBps:0},{fromOre:5000,rateBps:1000},{fromOre:10000,rateBps:3000}],spendingLimits:{educationOre:8000,assistanceOre:3000,protectedAssistanceOre:3000}};
 let s=grantEducationFixture({publicFinance:policy,aid:true});s=advancePilot(s,1);
 let r=publicFinanceReview(s);assert.equal(r.educationReservedOre,4000);assert.equal(r.budget.protectedAssistanceOre,3000);assert.equal(r.budget.educationAvailableOre,1000);
 for(let day=1;day<=7;day++)s=advancePilot(s,day*1440);
 r=publicFinanceReview(s);assert.equal(r.taxOre,1400);assert.equal(r.assistanceOre,3000);assert.equal(r.educationPaidOre,4000);assert.equal(r.availableOre,2400);
 assert.equal(r.budget.assistanceRemainingOre,0);assert.equal(reconcileEconomy(s,'d0').netWagesOre,11600);assert.ok(reconcileEconomy(s,'d0').ok&&reconcileEconomy(s,'d9').ok);
 assert.deepEqual(publicFinanceReview(s),publicFinanceReview(JSON.parse(JSON.stringify(s))));
});
test('9D-71 separate spending ceilings block unapproved education or assistance even with cash',()=>{
 const base={synthetic:true,accepted:true,openingCashOre:100000,wageTaxBps:0,spendingLimits:{educationOre:4000,assistanceOre:500,protectedAssistanceOre:0}};
 let s=grantEducationFixture({publicFinance:base,aid:true});s=advancePilot(s,1440);const r=publicFinanceReview(s);
 assert.equal(r.educationPaidOre,4000);assert.equal(r.assistanceOre,500);assert.equal(r.budget.educationAvailableOre,0);assert.equal(r.budget.assistanceAvailableOre,0);assert.equal(r.availableOre,95500);
 for(const weeklyTaxBrackets of [[{fromOre:1,rateBps:0}],[{fromOre:0,rateBps:2000},{fromOre:100,rateBps:1000}],[{fromOre:0,rateBps:0},{fromOre:0,rateBps:2000}]])assert.throws(()=>grantEducationFixture({publicFinance:{...base,weeklyTaxBrackets}}));
 assert.throws(()=>grantEducationFixture({publicFinance:{...base,spendingLimits:{...base.spendingLimits,protectedAssistanceOre:501}}}));
});

test('9D-72 positive business result funds a weekly profit tax exactly once',()=>{
 const publicFinance={synthetic:true,accepted:true,openingCashOre:0,wageTaxBps:0,businessTax:{synthetic:true,accepted:true,rateBps:2000,businessIds:['school']}};
 let s=tuitionFixture({publicFinance});for(let day=1;day<=6;day++)s=advancePilot(s,day*1440);
 assert.equal(publicFinanceReview(s).businessTaxOre,0);
 s=advancePilot(s,10080);const r=publicFinanceReview(s),b=businessEconomyReview(s,'school');
 assert.equal(r.businessTaxOre,798);assert.equal(r.totalTaxOre,798);assert.equal(r.balanceOre,798);assert.equal(b.businessTaxPaidOre,798);assert.equal(b.balanceOre,11195);assert.equal(b.operations.netTradingLessAssessedOre,3195);assert.ok(b.ok&&reconcileEconomy(s,'d3').ok);
 assert.deepEqual(publicFinanceReview(s),publicFinanceReview(JSON.parse(JSON.stringify(s))));
});
test('9D-72 invalid business tax policy is rejected',()=>{
 const p={synthetic:true,accepted:true,openingCashOre:0,wageTaxBps:0,businessTax:{synthetic:true,accepted:true,rateBps:2000,businessIds:['school']}};
 assert.throws(()=>tuitionFixture({publicFinance:{...p,businessTax:{...p.businessTax,businessIds:['unknown']}}}));
 assert.throws(()=>tuitionFixture({publicFinance:{...p,businessTax:{...p.businessTax,rateBps:10001}}}));
 const bad=tuitionFixture({publicFinance:p});bad.calendar.businessTaxPolicy.rateBps=1000;assert.throws(()=>publicFinanceReview(bad));
});

test('9D-72 business tax replay respects liquidity, losses and repeated checkpoints',()=>{
 const h={openingCashOre:8000,operations:{cashReserveOre:11900}};
 const events=[{minute:0,order:0,kind:'receipt',amount:4000},{minute:10080,order:2.5,kind:'business-tax-checkpoint',rateBps:2000}];
 const a=replayOperatingCash(h,events);assert.equal(a.businessTaxPaidOre,100);assert.equal(a.businessTaxTargetOre,800);assert.equal(a.balanceOre,11900);
 assert.equal(replayOperatingCash(h,[...events,{minute:20160,order:2.5,kind:'business-tax-checkpoint',rateBps:2000}]).businessTaxPaidOre,100);
 assert.equal(replayOperatingCash(h,[{minute:1440,order:2,kind:'bill',amount:500},events[1]]).businessTaxPaidOre,0);
 assert.throws(()=>replayOperatingCash(h,[...events,events[1]]));
});

test('9D-73 society accounts reconcile households, school and public finances without mutating state',()=>{
 const s=advancePilot(grantEducationFixture({publicFinance:{synthetic:true,accepted:true,openingCashOre:5000,wageTaxBps:0},aid:true}),1440),before=JSON.stringify(s),r=societyAccountsReview(s);
 assert.equal(JSON.stringify(s),before);assert.equal(r.employment.population,108);assert.equal(r.employment.householdAccounts,108);assert.equal(r.employment.freightEmployed,1);
 assert.equal(r.employment.careerWithoutJob,3);assert.equal(r.government.educationPaidOre,4000);assert.equal(r.government.assistanceOre,1000);assert.equal(r.households.assistanceOre,1000);
 assert.equal(r.households.wages.earnedOre,13000);assert.equal(r.businesses.wages.earnedOre,13000);assert.equal(r.production.freightDeliveredTrips,1);assert.equal(r.ok,true);
 assert.deepEqual(societyAccountsReview(JSON.parse(before)),r);
});
test('9D-73 cash inequality is distinct from income and missing work is not unemployment',()=>{
 const s=replenishmentBase(1,(w)=>{for(const a of Object.values(w.agents))a.balanceOre=0;w.agents.d3.balanceOre=10800;});
 const r=societyAccountsReview(s);
 assert.equal(r.households.cash.totalOre,10800);assert.equal(r.households.cash.medianOre,0);assert.equal(r.households.cash.meanOre,100);assert.equal(r.households.cash.giniBps,9907);
 assert.equal(r.households.recordedDisposableIncome.totalOre,0);assert.equal(r.households.recordedDisposableIncome.giniBps,null);assert.equal(r.employment.careerWithoutJobBps,null);assert.equal(r.employment.otherWithoutRecordedWork,107);assert.equal(r.government,null);
 const bad=structuredClone(s);bad.calendar.agents.d3.balanceOre++;assert.throws(()=>societyAccountsReview(bad));
});

function macroFixture(){
 const base=replenishmentBase(),w=structuredClone(base.calendar),profiles={d3:structuredClone(base.profiles.d3),d4:structuredClone(base.profiles.d4)};
 w.agents={d3:w.agents.d3,d4:w.agents.d4};delete w.freight;
 w.catalog.make={id:'make',kind:'work',placeId:'a',durationMinutes:60,priceOre:0,businessEmployment:{synthetic:true,businessId:'supplier',wageOrePerHour:12000,production:{synthetic:true,eventId:'finished',units:1}}};
 w.catalog.finished={id:'finished',kind:'business-purchase',placeId:'a',durationMinutes:20,priceOre:90000,businessProduct:{synthetic:true,businessId:'supplier',units:1}};
 profiles.d3.economyPolicy.work={eventId:'make',wageOrePerHour:12000,weekdays:[0],startMinute:0,endMinute:60};
 return startPilot(w,profiles,{synthetic:true,publicFinance:{synthetic:true,accepted:true,openingCashOre:0,wageTaxBps:2000}});
}
test('9D-74 fixed basket and weekly macro snapshots reconcile after payday and reload',()=>{
 const base=macroFixture(),before=JSON.stringify(base);
 let s=enableMacroHistory(base,{synthetic:true,accepted:true,basket:[{productId:'finished',packs:2}]});
 assert.equal(JSON.stringify(base),before);assert.equal(macroHistoryReview(s).rows[0].basketCostOre,180000);
 s=advancePilot(s,1440);
 // An authored and validated retail-price history takes effect only after publication.
 s.calendar.retailPriceHistory=[{synthetic:true,businessId:'supplier',productId:'finished',publishedMinute:1440,effectiveMinute:1441,periodStart:0,previousPriceOre:90000,priceOre:99000}];
 for(let day=2;day<=7;day++)s=advancePilot(s,day*1440);
 const r=macroHistoryReview(s),a=r.rows[1];
 assert.equal(r.rows.length,2);assert.equal(a.minute,10080);assert.equal(a.priceIndexBps,11000);assert.equal(a.priceChangeBps,1000);
 assert.equal(a.weekly.grossWagesOre,12000);assert.equal(a.weekly.nominalIncomeOre,9600);assert.equal(a.weekly.realIncomeOre,8727);assert.equal(a.weekly.governmentTaxOre,2400);
 assert.deepEqual(macroHistoryReview(JSON.parse(JSON.stringify(s))),r);
 const bad=structuredClone(s);bad.macroHistory.rows.pop();assert.throws(()=>macroHistoryReview(bad));
});
test('9D-74 no invented inflation or real income without a basket; consent and boundary required',()=>{
 const s=enableMacroHistory(macroFixture(),{synthetic:true,accepted:true});const r=macroHistoryReview(s);
 assert.equal(r.rows[0].priceIndexBps,null);assert.equal(r.rows[0].weekly.realIncomeOre,null);
 assert.throws(()=>enableMacroHistory(s,{synthetic:true,accepted:true}));
 assert.throws(()=>enableMacroHistory(macroFixture(),{synthetic:true,accepted:false}));
 assert.throws(()=>enableMacroHistory(macroFixture(),{synthetic:true,accepted:true,basket:[{productId:'missing',packs:1}]}));
 assert.throws(()=>enableMacroHistory(advancePilot(macroFixture(),1),{synthetic:true,accepted:true}));
});

function cycleFixture({publicFinance=null,foodReserveOre=0}={}){
 const base=macroFixture(),w=structuredClone(base.calendar),profiles=structuredClone(base.profiles);
 delete w.businessTaxPolicy;
 w.catalog.study={id:'study',kind:'study',placeId:'a',durationMinutes:60,priceOre:0};
 delete w.catalog.make.businessEmployment;delete w.catalog.finished;
 for(const p of Object.values(profiles)){p.economyPolicy.work=null;p.economyPolicy.foodReserveOre=foodReserveOre;p.careerPolicy={enabled:true,aptitude:1};p.interests=['production'];}
 const course={id:'course',certificate:'cert',topicId:'production',requiredMinutes:60,prerequisites:[],eventId:'study',questions:Array.from({length:4},(_,i)=>({id:'q'+i,prompt:'Question '+i,options:['Correct','Wrong A','Wrong B'],correct:0})),passCount:3};
 const job={id:'job',topicId:'production',requires:['cert'],positions:2,wageOrePerHour:12000,weekdays:[1,2,3,4,5,6],startMinute:0,endMinute:60,opensDay:1,eventId:'make'};
 const careerCatalog={courses:[course],jobs:[job],marketChanges:[{jobId:'job',day:7,positions:1},{jobId:'job',day:14,positions:0},{jobId:'job',day:21,positions:1},{jobId:'job',day:28,positions:2}]};
 return enableMacroHistory(startPilot(w,profiles,{synthetic:true,careerCatalog,publicFinance}),{synthetic:true,accepted:true});
}
test('9D-75 observed job losses and restored employment produce persistent contraction and recovery',()=>{
 let s=cycleFixture();for(let day=1;day<=35;day++)s=advancePilot(s,day*1440);
 const before=JSON.stringify(s),r=businessCycleReview(s);
 assert.equal(JSON.stringify(s),before);assert.equal(r.monetaryBasis,'nominal');
 assert.deepEqual(r.rows.map(x=>x.status),['insufficient-history','insufficient-history','contraction-signal','persistent-contraction','recovery-signal','recovery-confirmed']);
 assert.equal(r.rows[3].down,2);assert.equal(r.rows[5].up,2);assert.deepEqual(businessCycleReview(JSON.parse(before)),r);
});
test('9D-75 insufficient observations and invalid thresholds cannot invent a crisis',()=>{
 const s=cycleFixture();assert.equal(businessCycleReview(s).latest.status,'insufficient-history');assert.equal(businessCycleReview(macroFixture()),null);
 assert.throws(()=>businessCycleReview(s,{minimumSignals:1}));assert.throws(()=>businessCycleReview(s,{persistenceWeeks:1}));
});

function stabilizerFixture({openingCashOre=10000,totalBudgetOre=3000,minimumTreasuryOre=0,maxDays=14}={}){
 return cycleFixture({foodReserveOre:200000,publicFinance:{synthetic:true,accepted:true,openingCashOre,wageTaxBps:0,stabilization:{synthetic:true,accepted:true,dailySupplementOre:1000,totalBudgetOre,minimumTreasuryOre,maxDays}}});
}
test('9D-76 persistent contraction activates targeted assistance only after the observed checkpoint',()=>{
 let s=stabilizerFixture();for(let day=1;day<=21;day++)s=advancePilot(s,day*1440);
 let r=stabilizationReview(s);assert.equal(r.window.startedMinute,30240);assert.equal(r.paidOre,0);
 s=advancePilot(s,22*1440);r=stabilizationReview(s);assert.equal(r.paidOre,1000);assert.equal(r.recipients,1);
 for(let day=23;day<=35;day++)s=advancePilot(s,day*1440);
 r=stabilizationReview(s);const g=publicFinanceReview(s);
 assert.equal(r.paidOre,3000);assert.equal(r.payments,3);assert.equal(r.remainingOre,0);assert.equal(r.window,null);
 assert.equal(g.assistanceOre,3000);assert.equal(g.balanceOre,7000);assert.equal(g.stabilization.paidOre,3000);
 assert.ok(Object.keys(s.profiles).every(id=>reconcileEconomy(s,id).ok));assert.deepEqual(stabilizationReview(JSON.parse(JSON.stringify(s))),r);
});
test('9D-76 reserve and expiration limit stabilization even when ordinary need persists',()=>{
 let s=stabilizerFixture({openingCashOre:1500,minimumTreasuryOre:1000,maxDays:1});
 for(let day=1;day<=23;day++)s=advancePilot(s,day*1440);
 const r=stabilizationReview(s);assert.equal(r.paidOre,500);assert.equal(r.window.active,false);assert.equal(publicFinanceReview(s).balanceOre,1000);
 assert.throws(()=>stabilizerFixture({maxDays:0}));
});

function publicRetrainingFixture({openingCashOre=4000,targetPositions=1,consent=true}={}){
 const base=macroFixture(),w=structuredClone(base.calendar),profiles=structuredClone(base.profiles);
 delete w.catalog.finished;delete w.catalog.make.businessEmployment.production;
 w.catalog.homeMeal={id:'homeMeal',kind:'meal',placeId:'a',durationMinutes:30,priceOre:0,relief:100};w.catalog.homeRest={id:'homeRest',kind:'rest',placeId:'a',durationMinutes:60,priceOre:0,relief:100};
 w.catalog.study={id:'study',kind:'study',placeId:'a',durationMinutes:60,priceOre:0};
 w.catalog.retrain={id:'retrain',kind:'study',placeId:'a',durationMinutes:60,priceOre:0};
 w.catalog.newWork={id:'newWork',kind:'work',placeId:'a',durationMinutes:60,priceOre:0,businessEmployment:{synthetic:true,businessId:'supplier',wageOrePerHour:12000}};
 for(const [id,p] of Object.entries(profiles)){p.economyPolicy.work=null;p.careerPolicy={enabled:true,aptitude:1,publicRetraining:consent&&id==='d3'};p.interests=['production','warehouse'];}
 const questions=Array.from({length:4},(_,i)=>({id:'q'+i,prompt:'Question '+i,options:['Correct','Wrong A','Wrong B'],correct:0}));
 const courses=[{id:'course',certificate:'cert',topicId:'production',requiredMinutes:60,prerequisites:[],eventId:'study',questions,passCount:3},{id:'retrain-course',certificate:'warehouse-cert',topicId:'warehouse',requiredMinutes:60,prerequisites:['cert'],eventId:'retrain',questions,passCount:3,dailyStudySlots:2,sessionFunding:{synthetic:true,accepted:true,businessId:'supplier',sessionCostOre:4000,budgetOre:8000,protectedOre:0,publicGrant:{synthetic:true,accepted:true,appropriationOre:8000,perSessionOre:4000}}}];
 const job={id:'job',topicId:'production',requires:['cert'],positions:2,wageOrePerHour:12000,weekdays:[1,2,3,4,5,6],startMinute:0,endMinute:60,opensDay:1,eventId:'make'};
 const jobs=[job,{...job,id:'new-job',topicId:'warehouse',requires:['warehouse-cert'],positions:1,opensDay:2,eventId:'newWork'}];
 const marketChanges=[{jobId:'job',day:2,positions:0},{jobId:'new-job',day:2,positions:targetPositions}];
 const publicFinance={synthetic:true,accepted:true,openingCashOre,wageTaxBps:0,retraining:{synthetic:true,accepted:true,courseIds:['retrain-course'],minimumJoblessDays:0}};
 return startPilot(w,profiles,{synthetic:true,careerCatalog:{courses,jobs,marketChanges},publicFinance});
}
test('9D-77 displaced consenting worker earns a public certificate and enters a funded vacancy',()=>{
 let s=publicRetrainingFixture();s=advancePilot(s,1440);assert.equal(publicRetrainingReview(s).participants.length,0);
 s=advancePilot(s,2880);assert.equal(s.career.hires.filter(x=>x.jobId==='job').length,2);assert.equal(publicRetrainingReview(s).paidOre,0);
 for(let day=3;day<=4;day++)s=advancePilot(s,day*1440);
 const before=JSON.stringify(s),r=publicRetrainingReview(s);
 assert.equal(r.participants.length,1);assert.equal(r.participants[0].actorId,'d3');assert.equal(r.certifiedParticipants,1);assert.equal(r.subsequentlyHired,1);assert.equal(r.participants[0].currentJobId,'new-job');
 assert.equal(r.paidOre,4000);assert.equal(publicFinanceReview(s).educationPaidOre,4000);assert.equal(publicFinanceReview(s).balanceOre,0);assert.equal(s.career.actors.d4.jobId,null);assert.equal(JSON.stringify(s),before);
 assert.deepEqual(publicRetrainingReview(JSON.parse(before)),r);
});
test('9D-77 no public retraining without consent, funded vacancy or treasury capacity',()=>{
 for(const options of [{consent:false},{targetPositions:0},{openingCashOre:3999}]){
  let s=publicRetrainingFixture(options);for(let day=1;day<=4;day++)s=advancePilot(s,day*1440);
  assert.equal(publicRetrainingReview(s).participants.length,0);assert.equal(publicFinanceReview(s).educationPaidOre,0);
 }
});

function publicEmploymentFixture({openingCashOre=24000,budgetOre=24000,minimumTreasuryOre=0,servicePolicy={},positions=1}={}){
 const base=macroFixture(),w=structuredClone(base.calendar),profiles=structuredClone(base.profiles);
 delete w.catalog.finished;delete w.catalog.make.businessEmployment;
 w.catalog.make.publicEmployment={synthetic:true,accepted:true};
 w.catalog.study={id:'study',kind:'study',placeId:'a',durationMinutes:60,priceOre:0};
 w.catalog.homeMeal={id:'homeMeal',kind:'meal',placeId:'a',durationMinutes:30,priceOre:0,relief:100};w.catalog.homeRest={id:'homeRest',kind:'rest',placeId:'a',durationMinutes:60,priceOre:0,relief:100};
 for(const p of Object.values(profiles)){p.economyPolicy.work=null;p.careerPolicy={enabled:true,aptitude:1};p.interests=['municipal'];}
 const course={id:'course',certificate:'cert',topicId:'municipal',requiredMinutes:60,prerequisites:[],eventId:'study',questions:Array.from({length:4},(_,i)=>({id:'q'+i,prompt:'Question '+i,options:['Correct','Wrong A','Wrong B'],correct:0})),passCount:3};
 const job={id:'municipal-job',topicId:'municipal',requires:['cert'],positions,wageOrePerHour:12000,weekdays:[1,2],startMinute:0,endMinute:60,opensDay:1,eventId:'make'};
 const publicFinance={synthetic:true,accepted:true,openingCashOre,wageTaxBps:2000,publicEmployment:{synthetic:true,accepted:true,jobIds:[job.id],budgetOre,minimumTreasuryOre,...servicePolicy}};
 return startPilot(w,profiles,{synthetic:true,careerCatalog:{courses:[course],jobs:[job]},publicFinance});
}
test('9D-78 public work commits gross wages before work and settles them once on payday',()=>{
 let s=advancePilot(publicEmploymentFixture(),1440);assert.equal(publicEmploymentReview(s).committedOre,0);
 s=advancePilot(s,1441);let p=publicEmploymentReview(s);
 assert.equal(p.committedOre,12000);assert.equal(p.reservedOre,12000);assert.equal(p.earnedOre,0);assert.equal(publicFinanceReview(s).availableOre,12000);
 s=advancePilot(s,2880);s=advancePilot(s,4320);p=publicEmploymentReview(s);
 assert.equal(p.completedBlocks,2);assert.equal(p.earnedOre,24000);assert.equal(p.paidOre,0);assert.equal(publicFinanceReview(s).availableOre,0);
 for(let day=4;day<=7;day++)s=advancePilot(s,day*1440);
 p=publicEmploymentReview(s);const g=publicFinanceReview(s),r=reconcileEconomy(s,p.rows[0].actorId);
 assert.equal(p.paidOre,24000);assert.equal(p.reservedOre,0);assert.equal(g.taxOre,4800);assert.equal(g.balanceOre,4800);assert.equal(r.netWagesOre,19200);assert.ok(r.ok);
 assert.deepEqual(publicEmploymentReview(JSON.parse(JSON.stringify(s))),p);
});
test('9D-78 public work cannot exceed treasury reserve or payroll budget',()=>{
 for(const options of [{openingCashOre:11999},{budgetOre:11999},{minimumTreasuryOre:12001}]){
  let s=publicEmploymentFixture(options);s=advancePilot(s,1440);s=advancePilot(s,2880);
  assert.equal(publicEmploymentReview(s).committedOre,0);assert.equal(s.career.hires.length,0);
 }
});

function publicServiceFixture(options={}){
 const services=[{synthetic:true,accepted:true,jobId:'municipal-job',serviceId:'collection',sector:'sanitation',unitsPerBlock:3}];
 const serviceRequests=[['a','d3',0,2],['b','d4',1440,2],['c','d3',1500,1],['d','d4',2940,2]].map(([id,actorId,requestedMinute,units])=>({synthetic:true,accepted:true,id,actorId,requestedMinute,units,serviceId:'collection'}));
 return publicEmploymentFixture({...options,servicePolicy:{services,serviceRequests,...options.servicePolicy}});
}
test('9D-79 completed public work allocates service units FIFO and does not bank unused capacity',()=>{
 let s=advancePilot(publicServiceFixture(),1440);s=advancePilot(s,1441);
 let r=publicServiceReview(s).rows[0];assert.equal(r.requestedUnits,4);assert.equal(r.capacityUnits,0);assert.equal(r.servedUnits,0);
 s=advancePilot(s,1500);r=publicServiceReview(s).rows[0];
 assert.equal(r.capacityUnits,3);assert.equal(r.servedUnits,3);assert.equal(r.backlogUnits,2);assert.equal(r.requests[0].completedMinute,1500);assert.equal(r.requests[1].remainingUnits,1);assert.equal(r.requests[2].servedUnits,0);
 s=advancePilot(s,2880);s=advancePilot(s,4320);const before=JSON.stringify(s);r=publicServiceReview(s).rows[0];
 assert.equal(r.capacityUnits,6);assert.equal(r.servedUnits,5);assert.equal(r.unusedUnits,1);assert.equal(r.backlogUnits,2);assert.equal(r.completedRequests,3);assert.equal(r.waitingRequests,1);assert.equal(r.earnedWageOre,24000);assert.equal(r.paidWageOre,0);
 assert.equal(JSON.stringify(s),before);assert.deepEqual(publicServiceReview(JSON.parse(before)),publicServiceReview(s));
});
test('9D-79 no service delivery without funded work; invalid service definitions rejected',()=>{
 let s=publicServiceFixture({openingCashOre:11999});s=advancePilot(s,1440);s=advancePilot(s,2880);
 const r=publicServiceReview(s).rows[0];assert.equal(r.capacityUnits,0);assert.equal(r.servedUnits,0);assert.equal(r.backlogUnits,5);
 assert.equal(publicServiceReview(publicEmploymentFixture()),null);
 assert.throws(()=>publicServiceFixture({servicePolicy:{services:[]}}));
 assert.throws(()=>publicServiceFixture({servicePolicy:{serviceRequests:[{synthetic:true,accepted:true,id:'unknown',actorId:'absent',serviceId:'collection',requestedMinute:0,units:1}]}}));
 const bad=publicServiceFixture();bad.publicFinance.publicEmployment.services[0].unitsPerBlock=9;assert.throws(()=>publicServiceReview(bad));
});

function demandServiceFixture({units=4,requestedMinute=0,openingCashOre=24000,budgetOre=24000,demandStaffing=true}={}){
 return publicEmploymentFixture({positions:2,openingCashOre,budgetOre,servicePolicy:{
 services:[{synthetic:true,accepted:true,jobId:'municipal-job',serviceId:'collection',sector:'sanitation',unitsPerBlock:3,demandStaffing}],
 serviceRequests:units?[{synthetic:true,accepted:true,id:'r1',actorId:'d3',serviceId:'collection',requestedMinute,units}]:[]
 }});
}
test('9D-80 service backlog opens only the necessary funded vacancies and stops unnecessary work',()=>{
 let s=advancePilot(demandServiceFixture(),1440),r=publicServiceStaffingReview(s).rows[0];
 assert.equal(r.backlogUnits,4);assert.equal(r.desiredPositions,2);assert.equal(r.fundedNewWorkers,2);
 s=advancePilot(s,1441);r=publicServiceStaffingReview(s).rows[0];assert.equal(r.pendingBlocks,2);assert.equal(r.remainingUnits,0);assert.equal(r.employed,2);
 s=advancePilot(s,2880);s=advancePilot(s,4320);
 const q=publicServiceReview(s).rows[0];assert.equal(q.servedUnits,4);assert.equal(q.capacityUnits,6);assert.equal(q.unusedUnits,2);assert.equal(q.backlogUnits,0);assert.equal(publicEmploymentReview(s).committedOre,24000);
 assert.equal(publicServiceStaffingReview(s).rows[0].employed,2);assert.equal(publicServiceStaffingReview(s).rows[0].fundedNewWorkers,0);
 const before=JSON.stringify(s);assert.deepEqual(publicServiceStaffingReview(JSON.parse(before)),publicServiceStaffingReview(s));assert.equal(JSON.stringify(s),before);
});
test('9D-80 no queue means no new hires; later demand and constrained funding remain visible',()=>{
 let s=demandServiceFixture({units:0});for(let day=1;day<=3;day++)s=advancePilot(s,day*1440);
 assert.equal(s.career.hires.length,0);assert.equal(publicEmploymentReview(s).committedOre,0);
 s=advancePilot(demandServiceFixture({requestedMinute:2880,openingCashOre:12000}),1440);s=advancePilot(s,2880);
 let r=publicServiceStaffingReview(s).rows[0];assert.equal(r.fundedNewWorkers,1);assert.equal(r.desiredPositions,2);
 s=advancePilot(s,4320);assert.equal(publicServiceReview(s).rows[0].servedUnits,3);assert.equal(publicServiceReview(s).rows[0].backlogUnits,1);assert.equal(publicServiceReview(s).rows[0].oldestWaitingMinutes,1440);assert.equal(s.career.hires.length,1);
 assert.throws(()=>demandServiceFixture({demandStaffing:'yes'}));
});

function dynamicNeedFixture({minimumEvents=2,openingCashOre=24000,extraRules=[]}={}){
 const rule={synthetic:true,accepted:true,ruleId:'household-waste',serviceId:'collection',actorIds:['d3','d4'],requesterId:'d3',triggerKind:'meal',minimumEvents,units:3};
 return publicEmploymentFixture({positions:2,openingCashOre,budgetOre:24000,servicePolicy:{
 services:[{synthetic:true,accepted:true,jobId:'municipal-job',serviceId:'collection',sector:'sanitation',unitsPerBlock:3,demandStaffing:true}],
 serviceRequests:[],serviceNeedRules:[rule,...extraRules]
 }});
}
test('9D-81 completed household meals create one daily shared service request and activate funded municipal work',()=>{
 let s=dynamicNeedFixture();assert.equal(publicServiceReview(s).generatedRequests.length,0);
 s=advancePilot(s,1439);assert.equal(publicServiceReview(s).generatedRequests.length,0);
 s=advancePilot(s,1440);let r=publicServiceReview(s);
 assert.equal(r.generatedRequests.length,1);assert.equal(r.generatedRequests[0].actorId,'d3');assert.equal(r.generatedRequests[0].requestedMinute,1440);assert.ok(r.generatedRequests[0].evidenceCount>=2);
 assert.equal(publicServiceStaffingReview(s).rows[0].fundedNewWorkers,1);
 s=advancePilot(s,1500);r=publicServiceReview(s);assert.equal(r.rows[0].servedUnits,3);assert.equal(r.rows[0].backlogUnits,0);
 s=advancePilot(s,2880);r=publicServiceReview(s);assert.equal(r.generatedRequests.length,2);assert.equal(new Set(r.generatedRequests.map(r=>r.id)).size,2);
 assert.equal(r.rows[0].requestedUnits,6);assert.equal(r.rows[0].backlogUnits,3);
 const before=JSON.stringify(s);assert.deepEqual(publicServiceReview(JSON.parse(before)),r);assert.equal(JSON.stringify(s),before);
});
test('9D-81 no generated need without sufficient activity; unmet needs survive lack of funding',()=>{
 let s=advancePilot(dynamicNeedFixture({minimumEvents:100}),1440);assert.equal(publicServiceReview(s).generatedRequests.length,0);
 s=advancePilot(dynamicNeedFixture({openingCashOre:0}),1440);s=advancePilot(s,2880);
 const r=publicServiceReview(s);assert.equal(r.generatedRequests.length,2);assert.equal(r.rows[0].servedUnits,0);assert.equal(r.rows[0].backlogUnits,6);
 assert.equal(publicEmploymentReview(s).committedOre,0);
 assert.throws(()=>dynamicNeedFixture({extraRules:[{synthetic:true,accepted:true,ruleId:'duplicate',serviceId:'collection',actorIds:['d3'],requesterId:'d3',triggerKind:'meal',minimumEvents:1,units:1}]}));
});
