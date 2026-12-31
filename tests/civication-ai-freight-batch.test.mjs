import test from 'node:test';
import assert from 'node:assert/strict';
import {reserveFreightBatch,projectFreightBatch} from '../js/Civication/ai/freight-batch.mjs';
import {advanceCalendar,cancel} from '../js/Civication/ai/calendar-engine.mjs';
function checks(api,assert){
 const {reserveFreightBatch,projectFreightBatch,advanceCalendar,cancel}=api;
 const place={opening:[[0,10080]],capacity:4};
 const agent={kind:'npc',placeId:'a',homeId:'a',balanceOre:10000,modes:['truck'],memory:[],interests:[]};
 const w={version:1,minute:0,places:{a:place,b:place},agents:{d1:structuredClone(agent),d2:structuredClone(agent)},catalog:{u:{id:'u',kind:'freight-unload',freight:{synthetic:true,carrierId:'c'},placeId:'b',priceOre:0,durationMinutes:5}},routes:[{id:'ab',from:'a',to:'b',mode:'truck',minutes:30,costOre:0}],bookings:[],legs:[]};
 const opening=[{businessId:'supplier',productId:'raw',units:27},{businessId:'supplier',productId:'thread',units:27}];
 const order={id:'o1',kind:'order',minute:0,shipmentId:'s1',supplierId:'supplier',buyerId:'buyer',carrierId:'c',productId:'raw',originPlaceId:'a',destinationPlaceId:'b',units:27,goodsOre:81000,freightOre:15000,durationMinutes:30};
 const contract={synthetic:true,driverId:'d1',carrierId:'c',routeId:'ab',unloadEventId:'u',departMinute:10};
 const requests=[{order,contract},{order:{...order,id:'o2',shipmentId:'s2',productId:'thread',goodsOre:54000},contract:{...contract,driverId:'d2'}}];
 const cash={buyer:165000},run=()=>reserveFreightBatch(w,opening,requests,cash),project=(r,t)=>projectFreightBatch(advanceCalendar(r.world,t),opening,r.orders,r.contracts);
 return [
 ['two loads reserve against one cash headroom and stock snapshot',()=>{const r=run();assert(r.remainingHeadroomOre.buyer===0&&r.world.bookings.length===2&&r.postings.length===2&&w.bookings.length===0)}],
 ['combined funding failure is atomic',()=>{assert.throws(()=>reserveFreightBatch(w,opening,requests,{buyer:164999}));assert(w.bookings.length===0)}],
 ['double reservation of supplier product is rejected',()=>{assert.throws(()=>reserveFreightBatch(w,opening,[requests[0],{...requests[1],order:{...requests[1].order,productId:'raw'}}],cash));assert(w.bookings.length===0)}],
 ['driver cannot occupy two simultaneous bookings',()=>assert.throws(()=>reserveFreightBatch(w,opening,[requests[0],{...requests[1],contract:{...contract}}],cash))],
 ['actual calendar arrival alone does not credit inventory',()=>{const r=project(run(),40);assert(r.shipments.every(x=>x.status==='in-transit')&&!r.availableStock.some(x=>x.businessId==='buyer'))}],
 ['two completed unloadings conserve 54 units and 1650 NOK',()=>{const r=project(run(),45),settled=r.postings.filter(x=>x.kind==='settle-request');assert(r.shipments.every(x=>x.status==='delivered')&&r.availableStock.filter(x=>x.businessId==='buyer').reduce((n,x)=>n+x.units,0)===54&&settled.reduce((n,x)=>n+x.amountOre,0)===0&&settled.filter(x=>x.businessId==='buyer').reduce((n,x)=>n+x.amountOre,0)===-165000)}],
 ['explicit cancelled booking releases stock, never delivers',()=>{const r=run(),id=r.world.bookings[0].id,x=cancel(r.world,id);assert(x.ok);const end=advanceCalendar(x.world,45);assert.throws(()=>projectFreightBatch(end,opening,r.orders,r.contracts));const p=projectFreightBatch(end,opening,r.orders,r.contracts,[{id:'cancel1',kind:'cancel',shipmentId:'s1',minute:0}]);assert(p.shipments[0].status==='cancelled'&&p.availableStock.some(x=>x.businessId==='supplier'&&x.productId==='raw'&&x.units===27)&&p.postings.some(x=>x.kind==='release-request'&&x.amountOre===96000))}],
 ['orphan or omitted booking rejected',()=>{const r=run();assert.throws(()=>projectFreightBatch(r.world,opening,r.orders.slice(0,1),r.contracts.slice(0,1)));const fake=structuredClone(r.world);fake.bookings.pop();assert.throws(()=>projectFreightBatch(fake,opening,r.orders,r.contracts))}],
 ['save and reload yields identical batch projection',()=>{const r=run(),a=project(r,45),b=projectFreightBatch(advanceCalendar(JSON.parse(JSON.stringify(advanceCalendar(r.world,25))),45),opening,JSON.parse(JSON.stringify(r.orders)),JSON.parse(JSON.stringify(r.contracts)));assert(JSON.stringify(a)===JSON.stringify(b))}]
 ];
}
for(const [name,fn] of checks({reserveFreightBatch,projectFreightBatch,advanceCalendar,cancel},assert))test('9D-50C '+name,fn);

import {allocateFreightMarket} from '../js/Civication/ai/freight-batch.mjs';
function marketFixture(count=2){
 const place={opening:[[0,10080]],capacity:108};
 const agent={kind:'npc',placeId:'a',homeId:'a',balanceOre:10000,modes:['truck'],memory:[],interests:[]};
 const w={version:1,minute:0,places:{a:place,b:place},agents:Object.fromEntries(Array.from({length:108},(_,i)=>['d'+i,structuredClone(agent)])),catalog:{},routes:[{id:'ab',from:'a',to:'b',mode:'truck',minutes:30,costOre:0},{id:'ba',from:'b',to:'a',mode:'truck',minutes:30,costOre:0}],bookings:[],legs:[]};
 const offers=Array.from({length:count},(_,i)=>{
  const carrierId='c'+i,driverId='d'+i,unloadEventId='u'+i;
  w.catalog[unloadEventId]={id:unloadEventId,kind:'freight-unload',freight:{synthetic:true,carrierId},placeId:'b',priceOre:0,durationMinutes:5};
  return {synthetic:true,id:'offer'+String(i).padStart(3,'0'),markupBps:1000+i,contract:{synthetic:true,carrierId,driverId,routeId:'ab',returnRouteId:'ba',unloadEventId,departMinute:10},terms:{synthetic:true,carrierId,driverId,routeId:'ab',returnRouteId:'ba',capacityUnits:27,outDistanceMeters:5000,returnDistanceMeters:5000,fuelOrePerKm:250,wageOrePerHour:12000}};
 });
 const demands=Array.from({length:count},(_,i)=>({synthetic:true,id:'s'+String(i).padStart(3,'0'),supplierId:'supplier',buyerId:'buyer',productId:'raw',originPlaceId:'a',destinationPlaceId:'b',units:27,goodsOre:135000,maxFreightOre:20000,deadlineMinute:45}));
 const opening=[{businessId:'supplier',productId:'raw',units:27*count}];
 const reviews=['supplier','buyer',...offers.map(o=>o.contract.carrierId)].map(businessId=>({synthetic:true,ok:true,businessId,availableOre:10000000}));
 return {w,offers,demands,opening,reviews};
}
const runMarket=f=>allocateFreightMarket(f.w,f.opening,f.demands,f.offers,f.reviews);
test('9D-50D cheapest feasible markup wins deterministically',()=>{
 const f=marketFixture(),r=runMarket(f);assert.equal(r.accepted.length,2);assert.equal(r.accepted[0].offerId,'offer000');assert.equal(r.orders[0].freightOre,17050);assert.equal(r.accepted[0].quote.contributionOre,1550);
 f.offers.reverse();f.demands.reverse();assert.deepEqual(runMarket(f),r);
});
test('9D-50D buyer headroom cannot be reused across bookings',()=>{
 const f=marketFixture();f.reviews.find(x=>x.businessId==='buyer').availableOre=152050;
 const r=runMarket(f);assert.equal(r.accepted.length,1);assert.equal(r.unfilled.length,1);assert.equal(r.remainingHeadroomOre.buyer,0);assert.equal(f.w.bookings.length,0);
});
test('9D-50D carrier headroom cannot fund multiple trips at once',()=>{
 const f=marketFixture();const o=f.offers[1];o.contract.carrierId='c0';o.terms.carrierId='c0';f.w.catalog.u1.freight.carrierId='c0';f.reviews.find(x=>x.businessId==='c0').availableOre=15500;
 const r=runMarket(f);assert.equal(r.accepted.length,1);assert.equal(r.remainingHeadroomOre.c0,0);
});
test('9D-50D deadlines, capacity and price ceiling independently reject offers',()=>{
 for(const mutate of [f=>f.demands.forEach(d=>d.deadlineMinute=44),f=>f.offers.forEach(o=>o.terms.capacityUnits=26),f=>f.demands.forEach(d=>d.maxFreightOre=17049)]){
  const f=marketFixture();mutate(f);const r=runMarket(f);assert.equal(r.accepted.length,0);assert.equal(r.unfilled.length,2);
 }
});
test('9D-50D stock and driver conflicts do not double book',()=>{
 const f=marketFixture();f.opening[0].units=27;assert.equal(runMarket(f).accepted.length,1);
 const g=marketFixture();g.offers[1].contract.driverId='d0';g.offers[1].terms.driverId='d0';assert.equal(runMarket(g).accepted.length,1);
});
test('9D-50D earliest deadline receives scarce stock first',()=>{
 const f=marketFixture();f.opening[0].units=27;f.demands[0].deadlineMinute=60;
 assert.equal(runMarket(f).accepted[0].demandId,'s001');
});
test('9D-50D 108 actor snapshot with 27 loads reconciles proposed trade and material flow',()=>{
 const f=marketFixture(27),r=runMarket(f);assert.equal(Object.keys(r.world.agents).length,108);assert.equal(r.accepted.length,27);assert.equal(r.unfilled.length,0);
 const mid=advanceCalendar(r.world,40),p=projectFreightBatch(mid,f.opening,r.orders,r.contracts);assert.equal(p.shipments.filter(s=>s.status==='delivered').length,0);
 const end=advanceCalendar(mid,75),a=projectFreightBatch(end,f.opening,r.orders,r.contracts);
 assert.equal(a.shipments.filter(s=>s.status==='delivered').length,27);assert.equal(a.availableStock.find(x=>x.businessId==='buyer').units,729);
 assert.equal(a.postings.filter(x=>x.kind==='settle-request').reduce((n,x)=>n+x.amountOre,0),0);
 assert.ok(Object.values(end.agents).every(x=>x.balanceOre===10000&&x.placeId==='a'));
 assert.deepEqual(projectFreightBatch(advanceCalendar(JSON.parse(JSON.stringify(mid)),75),f.opening,r.orders,r.contracts),a);
});

import {freightReorderReview,freightBatchSettlementReview} from '../js/Civication/ai/freight-batch.mjs';
function reorderFixture(){
 const f=marketFixture(1);
 f.opening[0].units=54;
 const policy={synthetic:true,buyerId:'buyer',supplierId:'supplier',productId:'raw',originPlaceId:'a',destinationPlaceId:'b',reorderUnits:9,targetUnits:27,packUnits:9,maxOrderUnits:27,unitPriceOre:5000,maxFreightOre:20000,leadMinutes:45};
 return {f,policy};
}
test('9D-50E replenishment creates exact pack demand from stock position',()=>{
 const {f,policy}=reorderFixture(),p={synthetic:true,authority:'proposal-only',throughMinute:0,availableStock:f.opening,shipments:[]};
 const r=freightReorderReview(p,[policy],0);
 assert.equal(r.rows[0].orderUnits,27);assert.equal(r.demands[0].goodsOre,135000);
 const allocated=allocateFreightMarket(f.w,f.opening,r.demands,f.offers,f.reviews);assert.equal(allocated.accepted.length,1);
});
test('9D-50E pending and in-transit stock suppress duplicate replenishment but are not usable',()=>{
 const {f,policy}=reorderFixture(),r=runMarket(f);
 for(const minute of [0,20,45]){
  const p=projectFreightBatch(advanceCalendar(r.world,minute),f.opening,r.orders,r.contracts),a=freightReorderReview(p,[policy],minute);
  assert.equal(a.rows[0].availableUnits,minute<45?0:27);assert.equal(a.rows[0].incomingUnits,minute<45?27:0);assert.equal(a.demands.length,0);
 }
});
test('9D-50E shortage and pack bounds produce partial or no demand',()=>{
 const {f,policy}=reorderFixture(),p={synthetic:true,authority:'proposal-only',throughMinute:0,availableStock:[{...f.opening[0],units:20}],shipments:[]};
 const r=freightReorderReview(p,[policy],0);assert.equal(r.rows[0].orderUnits,18);assert.equal(r.rows[0].status,'partial-replenishment');
 p.availableStock[0].units=8;assert.equal(freightReorderReview(p,[policy],0).rows[0].status,'shortage-no-feasible-pack');
 assert.throws(()=>freightReorderReview(p,[policy,policy],0));
});
test('9D-50E cancellation restores order eligibility',()=>{
 const {f,policy}=reorderFixture(),r=runMarket(f),id=r.world.bookings[0].id,x=cancel(r.world,id);assert.ok(x.ok);
 const p=projectFreightBatch(x.world,f.opening,r.orders,r.contracts,[{id:'cx',kind:'cancel',shipmentId:r.orders[0].shipmentId,minute:0}]);
 assert.equal(freightReorderReview(p,[policy],0).demands[0].units,27);
});
test('9D-50E settlement does not double count freight receipt or pay incomplete return',()=>{
 const f=marketFixture(1),r=runMarket(f);
 const review=t=>freightBatchSettlementReview(advanceCalendar(r.world,t),f.opening,r.orders,r.contracts,r.accepted);
 assert.equal(review(0).operatingObligations.length,0);
 assert.equal(review(20).fuelOre,2500);assert.equal(review(20).freightOre,0);
 assert.equal(review(45).freightOre,17050);assert.equal(review(45).wageOre,0);
 const end=review(75);assert.equal(end.trade.length,3);assert.equal(end.trade.reduce((n,p)=>n+p.amountOre,0),0);
 assert.equal(end.operatingObligations.length,2);assert.equal(end.wageOre,13000);assert.equal(end.contributionOre,1550);
});
test('9D-50E 27 shipments conserve settlement proposals across 108 actor calendar',()=>{
 const f=marketFixture(27),r=runMarket(f),w=advanceCalendar(r.world,75);
 const a=freightBatchSettlementReview(w,f.opening,r.orders,r.contracts,r.accepted);
 assert.equal(a.trade.length,81);assert.equal(a.operatingObligations.length,54);assert.equal(a.freightOre,460907);
 assert.equal(a.wageOre,351000);assert.equal(a.fuelOre,67500);assert.equal(a.contributionOre,42407);assert.ok(a.tradeBalanced);
 assert.deepEqual(freightBatchSettlementReview(JSON.parse(JSON.stringify(w)),f.opening,r.orders,r.contracts,r.accepted),a);
 const changed=structuredClone(r.accepted);changed[0].terms.wageOrePerHour++;
 // Large enough to affect integer wage rounding in every runtime.
 changed[0].terms.wageOrePerHour+=100;assert.throws(()=>freightBatchSettlementReview(w,f.opening,r.orders,r.contracts,changed));
});

import {freightDemandForecast} from '../js/Civication/ai/freight-batch.mjs';
function recurringFreightFixture(){
 const {f,policy}=reorderFixture();f.opening[0].units=81;
 const history={orders:[],contracts:[],consumption:[],cancellations:[]};
 let world=f.w;
 for(let week=0;week<3;week++){
  const minute=week*10080;
  world=advanceCalendar(world,minute);
  const projection=history.orders.length?projectFreightBatch(world,f.opening,history.orders,history.contracts,history.cancellations,history.consumption):{synthetic:true,authority:'proposal-only',throughMinute:minute,availableStock:f.opening,shipments:[]};
  const demands=freightReorderReview(projection,[policy],minute).demands;
  assert.equal(demands.length,1);assert.equal(demands[0].units,27);
  const offers=f.offers.map(o=>({...o,contract:{...o.contract,departMinute:minute+10}}));
  const r=allocateFreightMarket(world,f.opening,demands,offers,f.reviews,history.orders.length?history:null);
  assert.equal(r.accepted.length,1);world=advanceCalendar(r.world,minute+75);
  history.orders.push(...r.orders);history.contracts.push(...r.contracts);
  history.consumption.push({id:'use'+week,kind:'consume',minute:minute+75,businessId:'buyer',inputs:[{productId:'raw',units:27}]});
 }
 return {f,policy,world,history};
}
test('9D-50F three weekly cycles consume original stock without resetting the supplier',()=>{
 const {f,world,history}=recurringFreightFixture(),r=projectFreightBatch(world,f.opening,history.orders,history.contracts,history.cancellations,history.consumption);
 assert.equal(r.shipments.length,3);assert.equal(r.shipments.filter(s=>s.status==='delivered').length,3);
 assert.equal(r.availableStock.find(s=>s.businessId==='supplier').units,0);assert.equal(r.availableStock.find(s=>s.businessId==='buyer').units,0);
 assert.equal(r.consumed[0].units,81);assert.equal(r.postings.filter(x=>x.kind==='settle-request').reduce((n,x)=>n+x.amountOre,0),0);
 assert.equal(world.bookings.length,3);assert.deepEqual(projectFreightBatch(JSON.parse(JSON.stringify(world)),f.opening,history.orders,history.contracts,history.cancellations,history.consumption),r);
});
test('9D-50F refuses early consumption and historical duplicate demand',()=>{
 const {f,world,history}=recurringFreightFixture();
 const premature=structuredClone(history.consumption);premature[0].minute=20;
 assert.throws(()=>projectFreightBatch(world,f.opening,history.orders,history.contracts,[],premature));
 const d={...f.demands[0],id:history.orders[0].shipmentId,deadlineMinute:world.minute+100};
 assert.throws(()=>allocateFreightMarket(world,f.opening,[d],f.offers,f.reviews,history));
});
test('9D-50F old bookings cannot be omitted from recurring history',()=>{
 const {f,world,history}=recurringFreightFixture();
 assert.throws(()=>allocateFreightMarket(world,f.opening,[],f.offers,f.reviews,{...history,orders:history.orders.slice(1),contracts:history.contracts.slice(1)}));
});
test('9D-50F forecast uses observed demand and safety stock after full window',()=>{
 const p={synthetic:true,buyerId:'buyer',productId:'raw',windowDays:7,leadMinutes:2880,safetyUnits:5,baselineDailyUnits:2,reorderUnits:9,targetUnits:27};
 const e=[{id:'use',kind:'consume',minute:10080,businessId:'buyer',inputs:[{productId:'raw',units:70}]}];
 const r=freightDemandForecast(e,[p],10080)[0];assert.equal(r.dailyUnits,10);assert.equal(r.leadUnits,20);assert.equal(r.reorderUnits,25);assert.equal(r.targetUnits,27);
 const b=freightDemandForecast([],[p],10080)[0];assert.equal(b.dailyUnits,2);assert.equal(b.basis,'authored-baseline');
});
test('9D-50F forecast excludes stale unrelated usage and rejects duplicated or future evidence',()=>{
 const p={synthetic:true,buyerId:'buyer',productId:'raw',windowDays:7,leadMinutes:1440,safetyUnits:1,baselineDailyUnits:1,reorderUnits:2,targetUnits:5};
 const e={id:'use',kind:'consume',minute:10080,businessId:'buyer',inputs:[{productId:'raw',units:70}]};
 const r=freightDemandForecast([e,{...e,id:'other',minute:20160,businessId:'other'}],[p],20160)[0];assert.equal(r.observedUnits,0);assert.equal(r.dailyUnits,1);
 assert.throws(()=>freightDemandForecast([e,e],[p],20160));assert.throws(()=>freightDemandForecast([{...e,minute:20161}],[p],20160));
});

import {freightSupplierReliability,observedProductionDemand} from '../js/Civication/ai/freight-batch.mjs';
function alternativeFixture(){
 const f=marketFixture(1);
 f.opening.push({businessId:'alternate',productId:'raw',units:27});
 f.reviews.push({synthetic:true,ok:true,businessId:'alternate',availableOre:1000000});
 f.demands[0].alternativeSuppliers=[{synthetic:true,supplierId:'alternate',originPlaceId:'a',goodsOre:140000}];
 return f;
}
test('9D-50G unavailable preferred supplier falls back to eligible alternative',()=>{
 const f=alternativeFixture();f.opening[0].units=0;
 const r=runMarket(f);assert.equal(r.accepted.length,1);assert.equal(r.orders[0].supplierId,'alternate');assert.equal(r.orders[0].goodsOre,140000);
 assert.equal(r.orders[0].productId,'raw');assert.equal(f.w.bookings.length,0);
});
test('9D-50G landed price selects cheaper supplier without making duplicate order',()=>{
 const f=alternativeFixture();f.demands[0].alternativeSuppliers[0].goodsOre=120000;
 const r=runMarket(f);assert.equal(r.orders.length,1);assert.equal(r.orders[0].supplierId,'alternate');assert.equal(r.accepted[0].quote.buyerReserveOre,137050);
});
test('9D-50G alternate supplier must have matching inventory, route and funding',()=>{
 for(const change of [f=>{f.opening[1].productId='wrong'},f=>{f.demands[0].alternativeSuppliers[0].originPlaceId='unknown'},f=>{f.reviews=f.reviews.filter(x=>x.businessId!=='alternate')}]){
  const f=alternativeFixture();f.opening[0].units=0;change(f);const r=runMarket(f);assert.equal(r.orders.length,0);assert.equal(r.unfilled.length,1);
 }
 const f=alternativeFixture();f.demands[0].alternativeSuppliers[0].supplierId='supplier';assert.throws(()=>runMarket(f));
});
test('9D-50G reliability separates late, overdue, pending and cancelled deliveries',()=>{
 const base={supplierId:'supplier',productId:'raw',orderedMinute:0};
 const shipments=[{...base,shipmentId:'a',status:'delivered',deliveredMinute:45},{...base,shipmentId:'b',status:'delivered',deliveredMinute:55},{...base,shipmentId:'c',status:'in-transit'},{...base,shipmentId:'d',status:'cancelled'},{...base,shipmentId:'e',status:'reserved'}];
 const promises=shipments.map(s=>({shipmentId:s.shipmentId,promisedMinute:s.shipmentId==='e'?100:45}));
 const projection={synthetic:true,authority:'proposal-only',throughMinute:60,shipments};
 const r=freightSupplierReliability(projection,promises,60)[0];
 assert.equal(r.onTime,1);assert.equal(r.late,1);assert.equal(r.overdue,1);assert.equal(r.cancelled,1);assert.equal(r.pending,1);assert.equal(r.onTimeRateBps,3333);
 assert.equal(freightSupplierReliability({...projection,shipments:[shipments[4]]},[promises[4]],60)[0].onTimeRateBps,null);
 assert.throws(()=>freightSupplierReliability(projection,promises.slice(1),60));
});
test('9D-50G actual calendar evidence distinguishes on-time delivery from pending',()=>{
 const f=marketFixture(1),r=runMarket(f),promises=[{shipmentId:r.orders[0].shipmentId,promisedMinute:r.accepted[0].arrivalMinute}];
 for(const t of [20,45]){
  const p=projectFreightBatch(advanceCalendar(r.world,t),f.opening,r.orders,r.contracts),s=freightSupplierReliability(p,promises,t)[0];
  assert.equal(s.pending,t===20?1:0);assert.equal(s.onTime,t===45?1:0);
 }
});
test('9D-50G existing completed wholesale evidence feeds forecast without using pending work',()=>{
 const transfer={bookingId:'["work8g","a",100]',buyerId:'buyer',productId:'raw',units:70,minute:10080,status:'completed'};
 const review={synthetic:true,ok:true,completed:[transfer],pending:[{...transfer,status:'active',units:99}]};
 const events=observedProductionDemand(review,10080);
 assert.equal(events.length,1);assert.equal(events[0].inputs[0].units,70);
 const p={synthetic:true,buyerId:'buyer',productId:'raw',windowDays:7,leadMinutes:2880,safetyUnits:5,baselineDailyUnits:2,reorderUnits:9,targetUnits:27};
 assert.equal(freightDemandForecast(events,[p],10080)[0].reorderUnits,25);
 assert.throws(()=>observedProductionDemand({...review,completed:[transfer,transfer]},10080));
 assert.throws(()=>observedProductionDemand({...review,ok:false},10080));
 assert.throws(()=>observedProductionDemand(review,10079));
});
