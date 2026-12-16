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
