import {reserve} from './calendar-engine.mjs';
import {replayFreight,freightCalendarRequest,freightCalendarEvidence} from './business-freight.mjs';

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
