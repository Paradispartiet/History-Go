import {reserve} from './calendar-engine.mjs';
import {replayFreight,freightCalendarRequest,freightCalendarEvidence,freightCostQuote} from './business-freight.mjs';

// 9D-50C: batch reservation and canonical calendar-derived inventory projection.
// No business cash or driver wage is committed here. Caller must atomically
// apply the returned requests in the existing authoritative business ledger.
export function reserveFreightBatch(w,opening,requests,availableCashOre){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 req(w?.version===1&&!w.archive&&Array.isArray(requests)&&requests.length>0&&availableCashOre&&typeof availableCashOre==='object','Invalid freight batch');
 const orders=[], contracts=[], cash=new Map();
 let world=w;
 for(const entry of requests){
  const {order,contract}=entry;
  req(order?.kind==='order'&&order.minute===w.minute&&contract?.synthetic===true,'Invalid freight order time');
  const projection=replayFreight(opening,[...orders,order],w.minute);
  const shipment=projection.shipments.find(x=>x.shipmentId===order.shipmentId);
  const current=cash.get(order.buyerId)??(Object.hasOwn(availableCashOre,order.buyerId)?availableCashOre[order.buyerId]:null);
  req(nat(current)&&current>=shipment.totalOre,'Insufficient authoritative buyer headroom');
  const result=reserve(world,freightCalendarRequest(world,shipment,contract));
  req(result.ok,'Freight calendar conflict: '+result.reason);
  world=result.world;cash.set(order.buyerId,current-shipment.totalOre);
  orders.push(structuredClone(order));contracts.push({shipmentId:order.shipmentId,...structuredClone(contract)});
 }
 return {synthetic:true,authority:'proposal-only',world,orders,contracts,remainingHeadroomOre:Object.fromEntries(cash),postings:replayFreight(opening,orders,w.minute).postings};
}
export function projectFreightBatch(w,opening,orders,contracts,cancellations=[]){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 req(w?.version===1&&!w.archive&&Array.isArray(orders)&&orders.length>0&&Array.isArray(contracts)&&Array.isArray(cancellations),'Invalid freight batch history');
 // One atomic batch shares a single ordering minute. Later batches must be
 // fed through the authoritative ledger, not restart from opening stock.
 req(orders.every(o=>o.kind==='order'&&o.minute===orders[0].minute)&&contracts.length===orders.length,'Invalid batch order chronology');
 const base=replayFreight(opening,orders,w.minute),events=[...orders],ids=new Set(),cancels=new Map();
 for(const e of cancellations){req(e?.kind==='cancel'&&nat(e.minute)&&e.minute<=w.minute&&!cancels.has(e.shipmentId),'Invalid cancellation evidence');cancels.set(e.shipmentId,e);}
 for(const s of base.shipments){
  const matches=contracts.filter(c=>c.shipmentId===s.shipmentId);req(matches.length===1,'Missing or duplicate freight contract');
  const contract=matches[0],id=JSON.stringify(['9d50-freight',s.shipmentId,contract.driverId]);
  ids.add(id);
  const b=w.bookings.filter(x=>x.id===id);req(b.length===1,'Missing or duplicate freight calendar booking');
  const evidence=freightCalendarEvidence(w,s,contract),cancel=cancels.get(s.shipmentId);
  if(b[0].status==='cancelled'){
   req(cancel&&cancel.minute>=s.orderedMinute&&cancel.minute<=contract.departMinute,'Missing or invalid cancellation minute');
   events.push(cancel);cancels.delete(s.shipmentId);
  }else{req(!cancel,'Cancellation contradicts calendar');events.push(...evidence);}
 }
 req(cancels.size===0,'Unknown cancellation');
 req(w.bookings.filter(b=>b.id.startsWith('["9d50-freight",')).every(b=>ids.has(b.id)),'Unmatched freight calendar booking');
 // Stable ordering preserves order before dispatch at the same minute.
 const priority={order:0,dispatch:1,deliver:2,cancel:3};
 events.sort((a,b)=>a.minute-b.minute||priority[a.kind]-priority[b.kind]);
 return replayFreight(opening,events,w.minute);
}

// 9D-50D: deterministic opt-in spot-market batch. One authoritative
// headroom snapshot; cumulative reservations for both sides, not new wallets.
// Only authored driver/route offers. No multi-stop routing or ledger mutation.
export function allocateFreightMarket(w,opening,demands,offers,businessReviews){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const str=x=>typeof x==='string'&&x.trim().length>0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 req(w?.version===1&&!w.archive&&Array.isArray(demands)&&Array.isArray(offers)&&Array.isArray(businessReviews)&&!w.bookings.some(b=>b.id.startsWith('["9d50-freight",')),'Invalid or already allocated freight market batch');
 const headroom=new Map(),usedOffers=new Set(),orders=[],contracts=[],accepted=[],unfilled=[];
 for(const r of businessReviews){req(r?.synthetic===true&&r.ok===true&&str(r.businessId)&&nat(r.availableOre)&&!headroom.has(r.businessId),'Invalid authoritative business review');headroom.set(r.businessId,r.availableOre)}
 req(demands.every(d=>d?.synthetic===true&&str(d.id)&&str(d.supplierId)&&str(d.buyerId)&&d.buyerId!==d.supplierId&&str(d.productId)&&str(d.originPlaceId)&&str(d.destinationPlaceId)&&d.originPlaceId!==d.destinationPlaceId&&nat(d.units)&&d.units>0&&nat(d.goodsOre)&&d.goodsOre>0&&nat(d.maxFreightOre)&&d.maxFreightOre>0&&nat(d.deadlineMinute)&&d.deadlineMinute>=w.minute)&&new Set(demands.map(d=>d.id)).size===demands.length,'Invalid market demand');
 req(offers.every(o=>o?.synthetic===true&&str(o.id)&&o.contract?.synthetic===true&&o.terms?.synthetic===true&&o.terms.driverId===o.contract.driverId&&o.terms.carrierId===o.contract.carrierId&&nat(o.markupBps)&&o.markupBps<=10000)&&new Set(offers.map(o=>o.id)).size===offers.length,'Invalid market offer');
 let world=w;
 for(const d of [...demands].sort((a,b)=>a.deadlineMinute-b.deadlineMinute||cmp(a.id,b.id))){
  const candidates=[];
  for(const o of offers){
   if(usedOffers.has(o.id)||o.contract.carrierId===d.supplierId||o.contract.carrierId===d.buyerId)continue;
   const route=world.routes.find(r=>r.id===o.contract.routeId);
   if(!route||route.from!==d.originPlaceId||route.to!==d.destinationPlaceId)continue;
   try{
    const order={id:JSON.stringify(['9d50-market-order',d.id]),kind:'order',minute:w.minute,shipmentId:d.id,supplierId:d.supplierId,buyerId:d.buyerId,carrierId:o.contract.carrierId,productId:d.productId,originPlaceId:d.originPlaceId,destinationPlaceId:d.destinationPlaceId,units:d.units,goodsOre:d.goodsOre,freightOre:1,durationMinutes:route.minutes};
    const cost=freightCostQuote(world,{...order,status:'reserved',orderedMinute:w.minute},o.contract,o.terms);
    const markupNumerator=cost.carrierReserveOre*o.markupBps;
    if(!nat(markupNumerator))continue;
    order.freightOre=cost.carrierReserveOre+Math.ceil(markupNumerator/10000);
    if(!nat(order.freightOre)||order.freightOre<1||order.freightOre>d.maxFreightOre)continue;
    const projection=replayFreight(opening,[...orders,order],w.minute);
    const shipment=projection.shipments.find(s=>s.shipmentId===d.id);
    const quote=freightCostQuote(world,shipment,o.contract,o.terms);
    const buyer=headroom.get(d.buyerId),carrier=headroom.get(order.carrierId);
    if(!headroom.has(d.supplierId)||!nat(buyer)||!nat(carrier)||buyer<quote.buyerReserveOre||carrier<quote.carrierReserveOre)continue;
    const request=freightCalendarRequest(world,shipment,o.contract),arrival=request.start+world.catalog[request.eventId].durationMinutes;
    if(!nat(arrival)||arrival>d.deadlineMinute)continue;
    const reservation=reserve(world,request);
    if(!reservation.ok)continue;
    candidates.push({o,order,quote,arrival,reservation});
   }catch(error){if(!(error instanceof Error))throw error;/* invalid candidate fails closed */}
  }
  candidates.sort((a,b)=>a.order.freightOre-b.order.freightOre||a.arrival-b.arrival||cmp(a.o.id,b.o.id));
  const best=candidates[0];
  if(!best){unfilled.push({demandId:d.id,reason:'no-feasible-funded-offer'});continue}
  const {o,order,quote,arrival,reservation}=best;
  world=reservation.world;usedOffers.add(o.id);orders.push(order);contracts.push({shipmentId:d.id,...structuredClone(o.contract)});
  headroom.set(d.buyerId,headroom.get(d.buyerId)-quote.buyerReserveOre);
  headroom.set(order.carrierId,headroom.get(order.carrierId)-quote.carrierReserveOre);
  accepted.push({demandId:d.id,offerId:o.id,arrivalMinute:arrival,quote,terms:structuredClone(o.terms)});
 }
 return {synthetic:true,authority:'proposal-only',world,orders,contracts,accepted,unfilled,remainingHeadroomOre:Object.fromEntries(headroom),postings:replayFreight(opening,orders,w.minute).postings};
}
