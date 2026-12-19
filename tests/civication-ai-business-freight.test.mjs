import {test} from 'node:test';
import {replayFreight} from '../js/Civication/ai/business-freight.mjs';
function freightCases(replayFreight) {
 const check=(v,m)=>{if(!v)throw Error(m)};
 const throws=f=>{let yes=false;try{f()}catch{yes=true}check(yes,'Expected rejection')};
 const opening=[{businessId:'supplier',productId:'raw',units:27},{businessId:'buyer',productId:'other',units:27}];
 const order={id:'o',kind:'order',minute:0,shipmentId:'s',supplierId:'supplier',buyerId:'buyer',carrierId:'carrier',productId:'raw',originPlaceId:'a',destinationPlaceId:'b',units:27,goodsOre:135000,freightOre:13500,durationMinutes:30};
 const dispatch={id:'d',kind:'dispatch',minute:10,shipmentId:'s'};
 const deliver={id:'v',kind:'deliver',minute:40,shipmentId:'s',placeId:'b'};
 const consume={id:'c',kind:'consume',minute:41,businessId:'buyer',inputs:[{productId:'raw',units:27},{productId:'other',units:27}]};
 const qty=(r,b,p)=>r.availableStock.find(x=>x.businessId===b&&x.productId===p)?.units??0;
 return [
 ['shipment stock reserved, no material at buyer before arrival',()=>{const r=replayFreight(opening,[order,dispatch],30);check(qty(r,'supplier','raw')===0&&qty(r,'buyer','raw')===0&&r.shipments[0].status==='in-transit'&&r.postings[0].amountOre===148500,'stock or reservation')}],
 ['early production and early or wrong-place delivery rejected',()=>{throws(()=>replayFreight(opening,[order,dispatch,{...consume,minute:20}],20));throws(()=>replayFreight(opening,[order,dispatch,{...deliver,minute:39}],39));throws(()=>replayFreight(opening,[order,dispatch,{...deliver,placeId:'x'}],40))}],
 ['delivery conserves buyer debit and two credits',()=>{const r=replayFreight(opening,[order,dispatch,deliver],40);check(qty(r,'buyer','raw')===27&&r.postings.slice(1).reduce((n,x)=>n+x.amountOre,0)===0&&r.postings[3].amountOre===13500,'settlement')}],
 ['multi-input recipe consumes only after all materials available',()=>{const r=replayFreight(opening,[order,dispatch,deliver,consume],41);check(qty(r,'buyer','raw')===0&&qty(r,'buyer','other')===0&&r.consumed.reduce((n,x)=>n+x.units,0)===54,'recipe');throws(()=>replayFreight(opening,[order,dispatch,deliver,{...consume,inputs:[{productId:'raw',units:27},{productId:'other',units:28}]}],41))}],
 ['cancellation releases stock and reserve only before dispatch',()=>{const x={id:'x',kind:'cancel',minute:5,shipmentId:'s'},r=replayFreight(opening,[order,x],5);check(qty(r,'supplier','raw')===27&&r.postings[1].kind==='release-request','release');throws(()=>replayFreight(opening,[order,dispatch,{...x,minute:11}],11))}],
 ['delay and overdue do not deliver implicitly',()=>{const delay={id:'l',kind:'delay',minute:35,shipmentId:'s',expectedArrival:60};const r=replayFreight(opening,[order,dispatch,delay],61);check(r.shipments[0].overdue&&qty(r,'buyer','raw')===0,'overdue');throws(()=>replayFreight(opening,[order,dispatch,delay,deliver],40));check(qty(replayFreight(opening,[order,dispatch,delay,{...deliver,minute:60}],60),'buyer','raw')===27,'late delivery')}],
 ['duplicate event, shipment and oversold stock fail closed',()=>{throws(()=>replayFreight(opening,[order,order],0));throws(()=>replayFreight(opening,[order,{...order,id:'o2'}],0));throws(()=>replayFreight(opening,[order,{...order,id:'o2',shipmentId:'s2'}],0));throws(()=>replayFreight(opening,[order,dispatch,deliver,{...deliver,id:'v2'}],40))}],
 ['serialized history replays identically without mutating input',()=>{const events=[order,dispatch,deliver,consume], before=JSON.stringify({opening,events});const a=replayFreight(opening,events,41),b=replayFreight(JSON.parse(JSON.stringify(opening)),JSON.parse(JSON.stringify(events)),41);check(JSON.stringify(a)===JSON.stringify(b)&&before===JSON.stringify({opening,events}),'replay')}]
 ];
}
for(const [name,run] of freightCases(replayFreight))test('9D-50 '+name,run);

import assert from 'node:assert/strict';
import {reserve,advanceCalendar,cancel} from '../js/Civication/ai/calendar-engine.mjs';
import {freightCalendarRequest,freightCalendarEvidence} from '../js/Civication/ai/business-freight.mjs';
function calendarFreightFixture(){
 const place={opening:[[0,10080]],capacity:2};
 const w={version:1,minute:0,places:{a:place,b:place},agents:{d:{kind:'npc',placeId:'a',homeId:'a',balanceOre:10000,modes:['truck'],memory:[],interests:[]}},catalog:{u:{id:'u',kind:'freight-unload',freight:{synthetic:true,carrierId:'c'},placeId:'b',priceOre:0,durationMinutes:5},work:{id:'work',kind:'work',placeId:'a',priceOre:0,durationMinutes:30}},routes:[{id:'ab',from:'a',to:'b',mode:'truck',minutes:30,costOre:0}],bookings:[],legs:[]};
 const order={id:'o',kind:'order',minute:0,shipmentId:'s',supplierId:'supplier',buyerId:'buyer',carrierId:'c',productId:'raw',originPlaceId:'a',destinationPlaceId:'b',units:27,goodsOre:135000,freightOre:13500,durationMinutes:30};
 const opening=[{businessId:'supplier',productId:'raw',units:27}];
 const shipment=replayFreight(opening,[order],0).shipments[0];
 const contract={synthetic:true,driverId:'d',carrierId:'c',routeId:'ab',unloadEventId:'u',departMinute:10};
 return {w,order,opening,shipment,contract};
}
test('9D-50B actual calendar holds driver and delays receipt until unloading completes',()=>{
 const {w,order,opening,shipment,contract}=calendarFreightFixture();
 const r=reserve(w,freightCalendarRequest(w,shipment,contract));assert.ok(r.ok);
 const t=advanceCalendar(r.world,20);assert.equal(t.agents.d.placeId,null);
 assert.equal(freightCalendarEvidence(t,shipment,contract).length,1);
 const arriving=advanceCalendar(t,40);assert.equal(arriving.agents.d.placeId,'b');
 const mid=replayFreight(opening,[order,...freightCalendarEvidence(arriving,shipment,contract)],40);
 assert.equal(mid.shipments[0].status,'in-transit');
 const end=advanceCalendar(arriving,45);
 const result=replayFreight(opening,[order,...freightCalendarEvidence(end,shipment,contract)],45);
 assert.equal(result.shipments[0].status,'delivered');assert.equal(result.shipments[0].deliveredMinute,45);
 assert.equal(end.agents.d.balanceOre,10000);assert.equal(end.agents.d.placeId,'b');
 assert.equal(result.availableStock.find(x=>x.businessId==='buyer').units,27);
});
test('9D-50B calendar rejects overlapping work and freight for the same driver',()=>{
 const {w,shipment,contract}=calendarFreightFixture();
 const work=reserve(w,{bookingId:'work',eventId:'work',start:0,members:['d'],accepted:['d']});assert.ok(work.ok);
 assert.equal(reserve(work.world,freightCalendarRequest(work.world,shipment,contract)).ok,false);
});
test('9D-50B no freight evidence for pending or cancelled bookings',()=>{
 const {w,shipment,contract}=calendarFreightFixture();
 const request=freightCalendarRequest(w,shipment,contract),r=reserve(w,request);assert.ok(r.ok);
 assert.deepEqual(freightCalendarEvidence(r.world,shipment,contract),[]);
 const cancelled=cancel(r.world,request.bookingId);assert.ok(cancelled.ok);
 assert.deepEqual(freightCalendarEvidence(advanceCalendar(cancelled.world,45),shipment,contract),[]);
});
test('9D-50B rejects unverified carrier, wrong route and personal transport debit',()=>{
 for(const mutate of [f=>{f.contract.carrierId='wrong'},f=>{f.w.routes[0].to='a'},f=>{f.w.routes[0].costOre=1},f=>{f.w.catalog.u.priceOre=1},f=>{f.w.agents.d.kind='player'}]){
  const f=calendarFreightFixture();mutate(f);assert.throws(()=>freightCalendarRequest(f.w,f.shipment,f.contract));
 }
});
test('9D-50B actual calendar reload preserves dispatch and delivery evidence',()=>{
 const {w,shipment,contract}=calendarFreightFixture(),r=reserve(w,freightCalendarRequest(w,shipment,contract));
 assert.ok(r.ok);const full=advanceCalendar(r.world,45);
 for(const minute of [0,10,25,40,44]){
  const reload=advanceCalendar(JSON.parse(JSON.stringify(advanceCalendar(r.world,minute))),45);
  assert.deepEqual(full,reload);assert.deepEqual(freightCalendarEvidence(full,shipment,contract),freightCalendarEvidence(reload,shipment,contract));
 }
});
test('9D-50B rejects mismatched and fabricated calendar legs',()=>{
 const {w,shipment,contract}=calendarFreightFixture(),r=reserve(w,freightCalendarRequest(w,shipment,contract));assert.ok(r.ok);
 const full=advanceCalendar(r.world,45);
 for(const change of [x=>{x.legs[0].to='a'},x=>{x.legs[1].status='pending'},x=>{x.legs[1].priceOre=1},x=>{x.bookings[0].status='in-progress'}]){
  const tampered=structuredClone(full);change(tampered);assert.throws(()=>freightCalendarEvidence(tampered,shipment,contract));
 }
});

import {freightCostQuote,freightFundingCheck,freightOperatingEvidence} from '../js/Civication/ai/business-freight.mjs';
function operatingFreightFixture(){
 const f=calendarFreightFixture();
 f.w.routes.push({id:'ba',from:'b',to:'a',mode:'truck',minutes:30,costOre:0});
 f.contract.returnRouteId='ba';
 f.terms={synthetic:true,driverId:'d',carrierId:'c',routeId:'ab',returnRouteId:'ba',capacityUnits:27,outDistanceMeters:5000,returnDistanceMeters:5000,fuelOrePerKm:250,wageOrePerHour:12000};
 return f;
}
test('9D-50C quotes round trip wages and fuel without creating cash',()=>{
 const {w,shipment,contract,terms}=operatingFreightFixture();
 const before=JSON.stringify(w),q=freightCostQuote(w,shipment,contract,terms);
 assert.equal(q.minutes,65);assert.equal(q.distanceMeters,10000);assert.equal(q.wageOre,13000);assert.equal(q.fuelOre,2500);assert.equal(q.carrierReserveOre,15500);assert.equal(q.buyerReserveOre,148500);assert.equal(q.contributionOre,-2000);assert.equal(JSON.stringify(w),before);
});
test('9D-50C reserves buyer and carrier headroom independently in funding review',()=>{
 const {w,shipment,contract,terms}=operatingFreightFixture(),q=freightCostQuote(w,shipment,contract,terms);
 const buyer={businessId:'buyer',availableOre:148500,ok:true},carrier={businessId:'c',availableOre:15500,ok:true};
 assert.ok(freightFundingCheck(q,buyer,carrier).ok);
 assert.equal(freightFundingCheck(q,{...buyer,availableOre:148499},carrier).ok,false);
 assert.equal(freightFundingCheck(q,buyer,{...carrier,availableOre:15499}).ok,false);
 assert.throws(()=>freightFundingCheck(q,buyer,{...carrier,ok:false}));
 assert.throws(()=>freightFundingCheck(q,buyer,{...carrier,businessId:'wrong'}));
});
test('9D-50C delivery is available before return but wage only after completed return',()=>{
 const {w,shipment,contract,terms}=operatingFreightFixture(),r=reserve(w,freightCalendarRequest(w,shipment,contract));assert.ok(r.ok);
 const at0=freightOperatingEvidence(r.world,shipment,contract,terms);assert.equal(at0.postings.length,0);
 const at10=freightOperatingEvidence(advanceCalendar(r.world,10),shipment,contract,terms);assert.equal(at10.postings[0].kind,'fuel-expense-request');
 const mid=advanceCalendar(r.world,45),at45=freightOperatingEvidence(mid,shipment,contract,terms);assert.equal(at45.postings.length,2);assert.equal(mid.agents.d.placeId,null);assert.equal(freightCalendarEvidence(mid,shipment,contract)[1].minute,45);
 const end=advanceCalendar(mid,75),at75=freightOperatingEvidence(end,shipment,contract,terms);assert.equal(at75.postings.length,3);assert.equal(at75.postings[2].amountOre,13000);assert.equal(at75.postings[2].payday,10080);assert.equal(end.agents.d.placeId,'a');assert.equal(end.agents.d.balanceOre,10000);
});
test('9D-50C vehicle capacity, mismatched route terms and unsafe quote inputs rejected',()=>{
 for(const change of [t=>{t.capacityUnits=26},t=>{t.returnRouteId='wrong'},t=>{t.outDistanceMeters=Number.MAX_SAFE_INTEGER},t=>{t.wageOrePerHour=-1},t=>{t.returnDistanceMeters=0}]){
  const {w,shipment,contract,terms}=operatingFreightFixture();change(terms);assert.throws(()=>freightCostQuote(w,shipment,contract,terms));
 }
});
test('9D-50C a driver cannot accept work during return transport',()=>{
 const {w,shipment,contract}=operatingFreightFixture(),r=reserve(w,freightCalendarRequest(w,shipment,contract));assert.ok(r.ok);
 assert.equal(reserve(r.world,{bookingId:'overlap',eventId:'work',start:60,members:['d'],accepted:['d']}).ok,false);
 assert.ok(reserve(r.world,{bookingId:'later',eventId:'work',start:75,members:['d'],accepted:['d']}).ok);
});
test('9D-50C cancelled trip creates no fuel or payroll requests',()=>{
 const {w,shipment,contract,terms}=operatingFreightFixture(),req=freightCalendarRequest(w,shipment,contract),r=reserve(w,req);assert.ok(r.ok);
 const x=cancel(r.world,req.bookingId);assert.ok(x.ok);assert.deepEqual(freightOperatingEvidence(advanceCalendar(x.world,75),shipment,contract,terms).postings,[]);
});
test('9D-50C round trip reload preserves stable posting identifiers and wage evidence',()=>{
 const {w,shipment,contract,terms}=operatingFreightFixture(),r=reserve(w,freightCalendarRequest(w,shipment,contract));assert.ok(r.ok);
 const expected=freightOperatingEvidence(advanceCalendar(r.world,75),shipment,contract,terms);
 for(const minute of [0,10,40,45,74]){
  const end=advanceCalendar(JSON.parse(JSON.stringify(advanceCalendar(r.world,minute))),75);
  assert.deepEqual(freightOperatingEvidence(end,shipment,contract,terms),expected);
 }
 assert.equal(new Set(expected.postings.map(x=>x.ref)).size,3);
});
