import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceCalendar} from '../js/Civication/ai/calendar-engine.mjs';
import {allocateFreightMarket} from '../js/Civication/ai/freight-batch.mjs';
import {initializeEconomy,reconcileEconomy} from '../js/Civication/ai/household-economy.mjs';
import {settleFreightPayroll,freightLedgerPlan} from '../js/Civication/ai/freight-ledger.mjs';
function cases(api,assert){
 const {advanceCalendar,allocateFreightMarket,initializeEconomy,settleFreightPayroll,freightLedgerPlan,reconcileEconomy}=api;
 function fixture(count=1){
  const place={opening:[[0,10080]],capacity:108},agent={kind:'npc',placeId:'a',homeId:'a',balanceOre:10000,modes:['truck'],memory:[],interests:[]};
  const w={version:1,minute:0,places:{a:place,b:place},agents:Object.fromEntries(Array.from({length:108},(_,i)=>['d'+i,structuredClone(agent)])),catalog:{},routes:[{id:'ab',from:'a',to:'b',mode:'truck',minutes:30,costOre:0},{id:'ba',from:'b',to:'a',mode:'truck',minutes:30,costOre:0}],bookings:[],legs:[]};
  const offers=Array.from({length:count},(_,i)=>{const carrierId='c'+i,driverId='d'+i,unloadEventId='u'+i;w.catalog[unloadEventId]={id:unloadEventId,kind:'freight-unload',freight:{synthetic:true,carrierId},placeId:'b',priceOre:0,durationMinutes:5};return {synthetic:true,id:'offer'+String(i).padStart(3,'0'),markupBps:1000,contract:{synthetic:true,carrierId,driverId,routeId:'ab',returnRouteId:'ba',unloadEventId,departMinute:10},terms:{synthetic:true,carrierId,driverId,routeId:'ab',returnRouteId:'ba',capacityUnits:27,outDistanceMeters:5000,returnDistanceMeters:5000,fuelOrePerKm:250,wageOrePerHour:12000}}});
  const demands=Array.from({length:count},(_,i)=>({synthetic:true,id:'s'+String(i).padStart(3,'0'),supplierId:'supplier',buyerId:'buyer',productId:'raw',originPlaceId:'a',destinationPlaceId:'b',units:27,goodsOre:135000,maxFreightOre:20000,deadlineMinute:45}));
  const opening=[{businessId:'supplier',productId:'raw',units:27*count}],reviews=['supplier','buyer',...offers.map(o=>o.contract.carrierId)].map(businessId=>({synthetic:true,ok:true,businessId,availableOre:10000000}));
  const r=allocateFreightMarket(w,opening,demands,offers,reviews);
  const accounts=reviews.map(x=>({contract:{businessId:x.businessId,openingCashOre:x.availableOre,operations:{cashReserveOre:0}},ordinaryEvents:[]}));
  const batch={synthetic:true,opening,orders:r.orders,contracts:r.contracts,accepted:r.accepted};
  const state={synthetic:true,calendar:r.world,profiles:Object.fromEntries(Object.keys(w.agents).map((id,i)=>[id,{economyPolicy:{foodReserveOre:0,aidDailyCapOre:0,rentOre:0,fixedOre:0},...(i<count?{freightEmployment:{synthetic:true,carrierId:'c'+i}}:{})}]))};initializeEconomy(state);
  return {state,batch,accounts};
 }
 const step=(f,t)=>{f.state.calendar=advanceCalendar(f.state.calendar,t);const r=settleFreightPayroll(f.state,f.batch,f.accounts);f.state=r.state;return r};
 return [
 ['funded reservation and dispatch cost precede delivery',()=>{const f=fixture();let r=step(f,0);assert(r.plan.businesses.find(b=>b.businessId==='buyer').freightReservedOre===152050);r=step(f,20);assert(r.plan.businesses.find(b=>b.businessId==='c0').freightPaidOre===2500&&r.plan.wages.length===0)}],
 ['unloading does not earn wage before return completes',()=>{const f=fixture();const r=step(f,45);assert(r.plan.wages.length===0&&r.state.economy.accounts.d0.earnedOre===0);const end=step(f,75);assert(end.state.economy.accounts.d0.earnedOre===13000&&end.state.economy.accounts.d0.unpaidOre===13000&&end.state.calendar.agents.d0.balanceOre===10000)}],
 ['weekly payroll settles existing personal account and carrier debit',()=>{const f=fixture();step(f,75);for(let d=1;d<=7;d++)step(f,d*1440);const a=f.state.economy.accounts.d0,p=freightLedgerPlan(f.state.calendar,f.batch,f.accounts).businesses.find(b=>b.businessId==='c0');assert(a.paidWagesOre===13000&&a.unpaidOre===0&&f.state.calendar.agents.d0.balanceOre===23000&&p.freightPaidOre===15500&&p.freightReservedOre===0&&p.freightReceivedOre===17050)}],
 ['repeated observation never credits same wage twice',()=>{const f=fixture();step(f,75);step(f,75);assert(f.state.economy.accounts.d0.earnedOre===13000&&f.state.economy.accounts.d0.entries.length===1)}],
 ['unfunded carrier or conflicting ordinary commitment rejected',()=>{const f=fixture();f.accounts.find(a=>a.contract.businessId==='c0').contract.openingCashOre=15499;assert.throws(()=>step(f,0));const g=fixture();g.accounts.find(a=>a.contract.businessId==='buyer').ordinaryEvents.push({minute:0,order:3,kind:'wage-reserve',amount:10000000});assert.throws(()=>step(g,0))}],
 ['wrong driver employer rejected without mutating original ledger',()=>{const f=fixture();f.state.profiles.d0.freightEmployment.carrierId='wrong';assert.throws(()=>step(f,75));assert(f.state.economy.accounts.d0.earnedOre===0)}],
 ['108 personal accounts reconcile after 27 weekly freight wages',()=>{const f=fixture(27);step(f,75);for(let d=1;d<=7;d++)step(f,d*1440);const r=freightLedgerPlan(f.state.calendar,f.batch,f.accounts);assert(Object.keys(f.state.economy.accounts).length===108&&Object.keys(f.state.economy.accounts).every(id=>reconcileEconomy(f.state,id).ok));assert(Object.values(f.state.economy.accounts).reduce((n,a)=>n+a.paidWagesOre,0)===351000&&r.businesses.reduce((n,a)=>n+a.freightPaidOre,0)-r.businesses.reduce((n,a)=>n+a.freightReceivedOre,0)===418500)}],
 ['reload before payday preserves account and settlement',()=>{const f=fixture(),g=fixture();step(f,75);step(g,75);for(let d=1;d<=7;d++){step(f,d*1440);g.state=JSON.parse(JSON.stringify(g.state));step(g,d*1440)}assert(JSON.stringify(f.state)===JSON.stringify(g.state))}]
 ];
}
for(const [name,fn] of cases({advanceCalendar,allocateFreightMarket,initializeEconomy,reconcileEconomy,settleFreightPayroll,freightLedgerPlan},assert))test('9D-50F '+name,fn);
