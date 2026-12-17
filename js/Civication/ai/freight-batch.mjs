import {reserve} from './calendar-engine.mjs';
import {replayFreight,freightCalendarRequest,freightCalendarEvidence,freightCostQuote,freightOperatingEvidence} from './business-freight.mjs';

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
export function projectFreightBatch(w,opening,orders,contracts,cancellations=[],consumption=[]){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 req(w?.version===1&&!w.archive&&Array.isArray(orders)&&Array.isArray(contracts)&&Array.isArray(cancellations)&&Array.isArray(consumption),'Invalid freight batch history');
 // All historical orders share the original opening stock and are replayed
 // chronologically with calendar evidence. Consumption is explicit synthetic
 // evidence supplied by the caller, not inferred from ordinary work.
 req(orders.every(o=>o.kind==='order'&&nat(o.minute)&&o.minute<=w.minute)&&new Set(orders.map(o=>o.shipmentId)).size===orders.length&&contracts.length===orders.length,'Invalid batch order chronology');
 req(consumption.every(e=>e?.kind==='consume'&&nat(e.minute)&&e.minute<=w.minute),'Invalid consumption evidence');
 const events=[...orders,...consumption],ids=new Set(),cancels=new Map();
 for(const e of cancellations){req(e?.kind==='cancel'&&nat(e.minute)&&e.minute<=w.minute&&!cancels.has(e.shipmentId),'Invalid cancellation evidence');cancels.set(e.shipmentId,e);}
 for(const order of orders){
  const s={...order,orderedMinute:order.minute,status:'reserved'};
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
 // Complete existing deliveries/cancellations before new orders; new
 // same-minute orders must precede their own dispatch or cancellation.
 const orderedAt=new Map(orders.map(o=>[o.shipmentId,o.minute]));
 const priority=e=>e.kind==='consume'?2:e.kind==='order'?3:e.kind==='dispatch'?4:e.minute===orderedAt.get(e.shipmentId)?5:1;
 events.sort((a,b)=>a.minute-b.minute||priority(a)-priority(b));
 return replayFreight(opening,events,w.minute);
}

// 9D-50D: deterministic opt-in spot-market batch. One authoritative
// headroom snapshot; cumulative reservations for both sides, not new wallets.
// Only authored driver/route offers. No multi-stop routing or ledger mutation.
export function allocateFreightMarket(w,opening,demands,offers,businessReviews,history=null,capacityLimits=[]){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const str=x=>typeof x==='string'&&x.trim().length>0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 req(w?.version===1&&!w.archive&&Array.isArray(demands)&&Array.isArray(offers)&&Array.isArray(businessReviews)&&(history!==null||!w.bookings.some(b=>b.id.startsWith('["9d50-freight",'))),'Invalid or already allocated freight market batch');
 const past=history===null?null:projectFreightBatch(w,opening,history.orders,history.contracts,history.cancellations??[],history.consumption??[]);
 const availableOpening=past?.availableStock??opening,oldIds=new Set(past?.shipments.map(s=>s.shipmentId)??[]);
 const headroom=new Map(),usedOffers=new Set(),orders=[],contracts=[],accepted=[],unfilled=[];
 for(const r of businessReviews){req(r?.synthetic===true&&r.ok===true&&str(r.businessId)&&nat(r.availableOre)&&!headroom.has(r.businessId),'Invalid authoritative business review');headroom.set(r.businessId,r.availableOre)}
 req(demands.every(d=>d?.synthetic===true&&str(d.id)&&str(d.supplierId)&&str(d.buyerId)&&d.buyerId!==d.supplierId&&str(d.productId)&&str(d.originPlaceId)&&str(d.destinationPlaceId)&&d.originPlaceId!==d.destinationPlaceId&&nat(d.units)&&d.units>0&&nat(d.goodsOre)&&d.goodsOre>0&&nat(d.maxFreightOre)&&d.maxFreightOre>0&&nat(d.deadlineMinute)&&d.deadlineMinute>=w.minute)&&new Set(demands.map(d=>d.id)).size===demands.length,'Invalid market demand');
 req(offers.every(o=>o?.synthetic===true&&str(o.id)&&o.contract?.synthetic===true&&o.terms?.synthetic===true&&o.terms.driverId===o.contract.driverId&&o.terms.carrierId===o.contract.carrierId&&nat(o.markupBps)&&o.markupBps<=10000)&&new Set(offers.map(o=>o.id)).size===offers.length,'Invalid market offer');
 const limits=new Map();
 req(Array.isArray(capacityLimits),'Invalid capacity limits');
 for(const x of capacityLimits){const k=JSON.stringify([x.carrierId,x.day]);req(str(x.carrierId)&&nat(x.day)&&nat(x.remaining)&&!limits.has(k),'Invalid capacity limit');limits.set(k,x.remaining);}
 const slot=o=>JSON.stringify([o.contract.carrierId,Math.floor(o.contract.departMinute/1440)]);
 let world=w;
 for(const d of [...demands].sort((a,b)=>a.deadlineMinute-b.deadlineMinute||cmp(a.id,b.id))){
  req(!oldIds.has(d.id),'Repeated historical demand identity');
  const candidates=[];
  const alternatives=d.alternativeSuppliers??[];
  req(Array.isArray(alternatives)&&alternatives.every(x=>x?.synthetic===true&&str(x.supplierId)&&x.supplierId!==d.buyerId&&str(x.originPlaceId)&&x.originPlaceId!==d.destinationPlaceId&&nat(x.goodsOre)&&x.goodsOre>0)&&new Set([d.supplierId,...alternatives.map(x=>x.supplierId)]).size===alternatives.length+1,'Invalid alternative supplier');
  const sources=[{supplierId:d.supplierId,originPlaceId:d.originPlaceId,goodsOre:d.goodsOre},...alternatives];
  for(const supplier of sources)for(const o of offers){
   if(usedOffers.has(o.id)||limits.get(slot(o))===0||o.contract.carrierId===supplier.supplierId||o.contract.carrierId===d.buyerId)continue;
   const route=world.routes.find(r=>r.id===o.contract.routeId);
   if(!route||route.from!==supplier.originPlaceId||route.to!==d.destinationPlaceId)continue;
   try{
    const order={id:JSON.stringify(['9d50-market-order',d.id]),kind:'order',minute:w.minute,shipmentId:d.id,supplierId:supplier.supplierId,buyerId:d.buyerId,carrierId:o.contract.carrierId,productId:d.productId,originPlaceId:supplier.originPlaceId,destinationPlaceId:d.destinationPlaceId,units:d.units,goodsOre:supplier.goodsOre,freightOre:1,durationMinutes:route.minutes};
    const cost=freightCostQuote(world,{...order,status:'reserved',orderedMinute:w.minute},o.contract,o.terms);
    const markupNumerator=cost.carrierReserveOre*o.markupBps;
    if(!nat(markupNumerator))continue;
    order.freightOre=cost.carrierReserveOre+Math.ceil(markupNumerator/10000);
    if(!nat(order.freightOre)||order.freightOre<1||order.freightOre>d.maxFreightOre)continue;
    const projection=replayFreight(availableOpening,[...orders,order],w.minute);
    const shipment=projection.shipments.find(s=>s.shipmentId===d.id);
    const quote=freightCostQuote(world,shipment,o.contract,o.terms);
    const buyer=headroom.get(d.buyerId),carrier=headroom.get(order.carrierId);
    if(!headroom.has(supplier.supplierId)||!nat(buyer)||!nat(carrier)||buyer<quote.buyerReserveOre||carrier<quote.carrierReserveOre)continue;
    const request=freightCalendarRequest(world,shipment,o.contract),arrival=request.start+world.catalog[request.eventId].durationMinutes;
    if(!nat(arrival)||arrival>d.deadlineMinute)continue;
    const reservation=reserve(world,request);
    if(!reservation.ok)continue;
    candidates.push({o,order,quote,arrival,reservation});
   }catch(error){if(!(error instanceof Error))throw error;/* invalid candidate fails closed */}
  }
  candidates.sort((a,b)=>a.quote.buyerReserveOre-b.quote.buyerReserveOre||a.arrival-b.arrival||cmp(a.order.supplierId,b.order.supplierId)||cmp(a.o.id,b.o.id));
  const best=candidates[0];
  if(!best){unfilled.push({demandId:d.id,reason:'no-feasible-funded-offer'});continue}
  const {o,order,quote,arrival,reservation}=best;
  world=reservation.world;usedOffers.add(o.id);if(limits.has(slot(o)))limits.set(slot(o),limits.get(slot(o))-1);orders.push(order);contracts.push({shipmentId:d.id,...structuredClone(o.contract)});
  headroom.set(d.buyerId,headroom.get(d.buyerId)-quote.buyerReserveOre);
  headroom.set(order.carrierId,headroom.get(order.carrierId)-quote.carrierReserveOre);
  accepted.push({demandId:d.id,offerId:o.id,arrivalMinute:arrival,quote,terms:structuredClone(o.terms)});
 }
 const result={synthetic:true,authority:'proposal-only',world,orders,contracts,accepted,unfilled,remainingHeadroomOre:Object.fromEntries(headroom),postings:replayFreight(availableOpening,orders,w.minute).postings};
 if(past){
  result.history={orders:[...history.orders,...orders],contracts:[...history.contracts,...contracts],cancellations:structuredClone(history.cancellations??[]),consumption:structuredClone(history.consumption??[])};
  projectFreightBatch(world,opening,result.history.orders,result.history.contracts,result.history.cancellations,result.history.consumption);
 }
 return result;
}

// 9D-50E: canonical batch purchasing preview from inventory position.
// In-flight units count toward replenishment but never toward usable stock.
// Policies and prices are authored synthetic data, not a live supplier quote.
export function freightReorderReview(projection,policies,now){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const str=x=>typeof x==='string'&&x.trim().length>0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=n=>{req(nat(n),'Unsafe inventory quantity');return n};
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 req(projection?.synthetic===true&&projection.authority==='proposal-only'&&projection.throughMinute===now&&nat(now)&&Array.isArray(projection.availableStock)&&Array.isArray(projection.shipments)&&Array.isArray(policies),'Invalid inventory projection');
 const key=(b,p)=>JSON.stringify([b,p]),stock=new Map(),incoming=new Map(),seen=new Set(),rules=new Set();
 for(const x of projection.availableStock){const k=key(x.businessId,x.productId);req(str(x.businessId)&&str(x.productId)&&nat(x.units)&&!stock.has(k),'Invalid stock snapshot');stock.set(k,x.units)}
 for(const s of projection.shipments){
  req(str(s.shipmentId)&&!seen.has(s.shipmentId)&&str(s.buyerId)&&str(s.productId)&&nat(s.units)&&s.units>0&&['reserved','in-transit','delivered','cancelled'].includes(s.status),'Invalid shipment snapshot');
  seen.add(s.shipmentId);
  if(s.status==='reserved'||s.status==='in-transit'){const k=key(s.buyerId,s.productId);incoming.set(k,safe((incoming.get(k)??0)+s.units))}
 }
 const rows=[],demands=[];
 for(const p of [...policies].sort((a,b)=>cmp(key(a.buyerId,a.productId),key(b.buyerId,b.productId)))){
  const k=key(p.buyerId,p.productId);
  req(p.synthetic===true&&[p.buyerId,p.productId,p.supplierId,p.originPlaceId,p.destinationPlaceId].every(str)&&p.buyerId!==p.supplierId&&p.originPlaceId!==p.destinationPlaceId&&!rules.has(k)&&nat(p.reorderUnits)&&nat(p.targetUnits)&&p.targetUnits>p.reorderUnits&&nat(p.packUnits)&&p.packUnits>0&&nat(p.maxOrderUnits)&&p.maxOrderUnits>=p.packUnits&&nat(p.unitPriceOre)&&p.unitPriceOre>0&&nat(p.maxFreightOre)&&p.maxFreightOre>0&&nat(p.leadMinutes)&&p.leadMinutes>0,'Invalid replenishment policy');
  rules.add(k);
  const availableUnits=stock.get(k)??0,incomingUnits=incoming.get(k)??0,positionUnits=safe(availableUnits+incomingUnits);
  const supplierUnits=stock.get(key(p.supplierId,p.productId))??0;
  const needed=positionUnits<=p.reorderUnits?Math.max(0,p.targetUnits-positionUnits):0;
  const packs=Math.min(Math.ceil(needed/p.packUnits),Math.floor(p.maxOrderUnits/p.packUnits),Math.floor(supplierUnits/p.packUnits),Math.floor((p.targetUnits-positionUnits)/p.packUnits));
  const orderUnits=needed>0?safe(Math.max(0,packs)*p.packUnits):0;
  const row={buyerId:p.buyerId,productId:p.productId,availableUnits,incomingUnits,positionUnits,supplierUnits,orderUnits,status:needed===0?'sufficient-position':orderUnits===0?'shortage-no-feasible-pack':orderUnits<needed?'partial-replenishment':'replenish'};
  rows.push(row);
  if(orderUnits){
   const goodsOre=safe(orderUnits*p.unitPriceOre);
   demands.push({synthetic:true,id:JSON.stringify(['9d50-reorder',now,p.buyerId,p.productId]),buyerId:p.buyerId,supplierId:p.supplierId,productId:p.productId,originPlaceId:p.originPlaceId,destinationPlaceId:p.destinationPlaceId,units:orderUnits,goodsOre,maxFreightOre:p.maxFreightOre,deadlineMinute:safe(now+p.leadMinutes)});
  }
 }
 return {synthetic:true,authority:'proposal-only',minute:now,rows,demands};
}

// Reconcile the canonical shipment projection with operating proposals.
// Freight receipts are already in the three-sided trade posting: never post
// the duplicate receipt evidence as additional income. Payroll/fuel remain
// distinct obligations. No authoritative balances are mutated here.
export function freightBatchSettlementReview(w,opening,orders,contracts,accepted,cancellations=[],consumption=[]){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const add=(a,b)=>{const n=a+b;req(Number.isSafeInteger(n),'Unsafe batch amount');return n};
 const projection=projectFreightBatch(w,opening,orders,contracts,cancellations,consumption),costs=[],refs=new Set();
 req(Array.isArray(accepted)&&accepted.length===orders.length,'Missing freight operating terms');
 for(const s of projection.shipments){
  const matches=accepted.filter(x=>x.demandId===s.shipmentId),c=contracts.find(x=>x.shipmentId===s.shipmentId);
  req(matches.length===1&&matches[0].terms,'Missing or duplicate operating terms');
  const r=freightOperatingEvidence(w,s,c,matches[0].terms);
  req(JSON.stringify(r.quote)===JSON.stringify(matches[0].quote),'Changed freight quote');
  for(const x of r.postings){
   if(x.kind==='freight-receipt-evidence'){
    const settlements=projection.postings.filter(p=>p.kind==='settle-request'&&p.businessId===s.carrierId&&p.ref===JSON.stringify(['9d50-freight',s.shipmentId,c.driverId])+':deliver');
    req(settlements.length===1&&settlements[0].amountOre===x.amountOre&&settlements[0].minute===x.minute,'Freight receipt mismatch');
    continue;
   }
   req(!refs.has(x.ref)&&nat(x.amountOre),'Duplicate or invalid operating obligation');refs.add(x.ref);costs.push(x);
  }
 }
 const trade=projection.postings.filter(x=>x.kind==='settle-request'),total=trade.reduce((n,x)=>add(n,x.amountOre),0);
 req(total===0,'Unbalanced freight trade');
 const fuelOre=costs.filter(x=>x.kind==='fuel-expense-request').reduce((n,x)=>add(n,x.amountOre),0);
 const wageOre=costs.filter(x=>x.kind==='wage-earned-request').reduce((n,x)=>add(n,x.amountOre),0);
 const freightOre=projection.shipments.filter(s=>s.status==='delivered').reduce((n,s)=>add(n,s.freightOre),0);
 return {synthetic:true,authority:'proposal-only',projection,trade,operatingObligations:costs,freightOre,fuelOre,wageOre,contributionOre:freightOre-fuelOre-wageOre,tradeBalanced:true};
}

// 9D-50F: rolling consumption forecast. Only explicitly observed consumption
// is counted; a zero-history window is not evidence of future zero demand.
export function freightDemandForecast(consumption,policies,now){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=n=>{req(nat(n),'Unsafe forecast');return n};
 const key=(b,p)=>JSON.stringify([b,p]),seen=new Set(),rules=new Set();
 req(nat(now)&&Array.isArray(consumption)&&Array.isArray(policies),'Invalid forecast context');
 for(const e of consumption){
  req(e?.kind==='consume'&&typeof e.id==='string'&&e.id.length>0&&!seen.has(e.id)&&nat(e.minute)&&e.minute<=now&&typeof e.businessId==='string'&&Array.isArray(e.inputs)&&e.inputs.length>0&&new Set(e.inputs.map(x=>x.productId)).size===e.inputs.length&&e.inputs.every(x=>typeof x.productId==='string'&&nat(x.units)&&x.units>0),'Invalid consumption history');
  seen.add(e.id);
 }
 return policies.map(p=>{
  const k=key(p.buyerId,p.productId);
  req(p.synthetic===true&&typeof p.buyerId==='string'&&typeof p.productId==='string'&&!rules.has(k)&&nat(p.windowDays)&&p.windowDays>=1&&p.windowDays<=90&&nat(p.leadMinutes)&&p.leadMinutes>0&&nat(p.safetyUnits)&&nat(p.baselineDailyUnits)&&nat(p.targetUnits)&&p.targetUnits>0&&nat(p.reorderUnits)&&p.reorderUnits<p.targetUnits,'Invalid forecast policy');
  rules.add(k);
  const window=safe(p.windowDays*1440),from=now-window;
  let observedUnits=0,observations=0;
  for(const e of consumption)if(e.businessId===p.buyerId&&e.minute>from){
   const x=e.inputs.find(x=>x.productId===p.productId);
   if(x){observedUnits=safe(observedUnits+x.units);observations++}
  }
  // Require a full observation window before extrapolation. Authored baseline
  // protects against under-ordering when little or no history is available.
  const sufficient=now>=window&&observations>0;
  const dailyUnits=sufficient?Math.max(p.baselineDailyUnits,Math.ceil(observedUnits/p.windowDays)):p.baselineDailyUnits;
  const leadUnits=Math.ceil(safe(dailyUnits*p.leadMinutes)/1440);
  const reorderUnits=Math.max(p.reorderUnits,safe(leadUnits+p.safetyUnits));
  const targetUnits=Math.max(p.targetUnits,safe(reorderUnits+1));
  return {synthetic:true,buyerId:p.buyerId,productId:p.productId,observedUnits,observations,dailyUnits,leadUnits,safetyUnits:p.safetyUnits,reorderUnits,targetUnits,basis:sufficient?'observed-with-baseline':'authored-baseline'};
 });
}

// 9D-50G: supplier service observations. Timeliness describes the entire
// delivery chain, not proven supplier fault. Unknown samples stay unknown.
export function freightSupplierReliability(projection,promises,now){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const str=x=>typeof x==='string'&&x.length>0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 req(projection?.synthetic===true&&projection.authority==='proposal-only'&&projection.throughMinute===now&&nat(now)&&Array.isArray(projection.shipments)&&Array.isArray(promises),'Invalid service history');
 const byId=new Map(),groups=new Map(),seen=new Set();
 for(const p of promises){
  req(str(p.shipmentId)&&nat(p.promisedMinute)&&!byId.has(p.shipmentId),'Invalid delivery promise');byId.set(p.shipmentId,p.promisedMinute);
 }
 for(const s of projection.shipments){
  req(str(s.shipmentId)&&!seen.has(s.shipmentId)&&str(s.supplierId)&&str(s.productId)&&nat(s.orderedMinute)&&s.orderedMinute<=now&&['reserved','in-transit','delivered','cancelled'].includes(s.status),'Invalid service shipment');
  seen.add(s.shipmentId);
  const due=byId.get(s.shipmentId);
  req(nat(due)&&due>=s.orderedMinute,'Missing or invalid delivery promise');
  const k=JSON.stringify([s.supplierId,s.productId]),r=groups.get(k)??{supplierId:s.supplierId,productId:s.productId,onTime:0,late:0,overdue:0,pending:0,cancelled:0};
  if(s.status==='delivered'){
   req(nat(s.deliveredMinute)&&s.deliveredMinute>=s.orderedMinute&&s.deliveredMinute<=now,'Invalid delivery minute');
   r[s.deliveredMinute<=due?'onTime':'late']++;
  }else if(s.status==='cancelled')r.cancelled++;
  else r[now>due?'overdue':'pending']++;
  groups.set(k,r);
 }
 req(byId.size===seen.size,'Unmatched delivery promise');
 return [...groups.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([,r])=>{
  const measured=r.onTime+r.late+r.overdue;
  return {...r,measured,onTimeRateBps:measured?Math.floor(r.onTime*10000/measured):null};
 });
}

// Adapt the existing 9D-49 completed wholesale transfers for forecasting
// ONLY. They are already consumed by that engine, not additional freight
// consumption events. Never feed these rows back into the freight stock replay.
export function observedProductionDemand(supplyReview,now){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 if(supplyReview?.synthetic!==true||supplyReview.ok!==true||!nat(now)||!Array.isArray(supplyReview.completed))throw Error('Invalid production supply review');
 const seen=new Set(),events=[];
 for(const t of supplyReview.completed){
  if(t.status!=='completed'||typeof t.bookingId!=='string'||!t.bookingId||seen.has(t.bookingId)||typeof t.buyerId!=='string'||!t.buyerId||typeof t.productId!=='string'||!t.productId||!nat(t.units)||t.units===0||!nat(t.minute)||t.minute>now)throw Error('Invalid completed production material evidence');
  seen.add(t.bookingId);events.push({id:JSON.stringify(['9d49-observed',t.bookingId]),kind:'consume',minute:t.minute,businessId:t.buyerId,inputs:[{productId:t.productId,units:t.units}]});
 }
 return events.sort((a,b)=>a.minute-b.minute||(a.id<b.id?-1:a.id>b.id?1:0));
}

// 9D-52: canonical work bookings reserve inputs at the decision minute.
// Completed output remains the responsibility of the ordinary production engine.
export function freightWorkCommitments(w){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const bookings=new Map(w.bookings.map(b=>[b.id,b])),seen=new Set(),rows=[];
 for(const l of w.legs){
  if(l.type!=='event'||l.status==='cancelled')continue;
  const e=w.catalog[bookings.get(l.bookingId)?.eventId],q=e?.businessEmployment,recipe=q?.production?.freightInputs;
  if(recipe===undefined)continue;
  const ref=JSON.parse(l.bookingId);
  if(ref[0]!=='work8g'||ref[1]!==l.actorId||!nat(ref[2])||ref[2]>l.start||ref[2]>w.minute||seen.has(l.bookingId)||!Array.isArray(recipe)||!recipe.length||q.production.input!==undefined)throw Error('Invalid freight production commitment');
  seen.add(l.bookingId);
  rows.push({id:JSON.stringify(['9d52-material',l.bookingId]),kind:'consume',minute:ref[2],businessId:q.businessId,inputs:recipe.map(x=>({productId:x.productId,units:x.units})),status:l.status,completedMinute:l.status==='completed'?l.end:null});
 }
 return rows.sort((a,b)=>a.minute-b.minute||(a.id<b.id?-1:a.id>b.id?1:0));
}
