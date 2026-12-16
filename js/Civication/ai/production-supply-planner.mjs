// 9D-50D: deterministic procurement proposals from a freight projection.
// No calendar reservation, ledger mutation or automatic second order for overdue stock.
export function planProductionSupply(projection,policy,offers,headroomOre){
 const nat=n=>Number.isSafeInteger(n)&&n>=0, pos=n=>nat(n)&&n>0;
 const id=x=>typeof x==='string'&&x.trim()===x&&x.length>0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=n=>{req(nat(n),'Unsafe procurement quantity or cost');return n};
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 const key=(b,p)=>JSON.stringify([b,p]);
 req(projection?.synthetic===true&&projection.authority==='proposal-only'&&nat(projection.throughMinute)&&Array.isArray(projection.availableStock)&&Array.isArray(projection.shipments),'Invalid freight projection');
 req(policy?.synthetic===true&&id(policy.businessId)&&pos(policy.targetBatches)&&Array.isArray(policy.inputs)&&policy.inputs.length>0&&Array.isArray(offers)&&headroomOre&&typeof headroomOre==='object','Invalid procurement policy');
 const business=policy.businessId,now=projection.throughMinute,stock=new Map(),cash=new Map(),seen=new Set(),shipmentIds=new Set(),offerIds=new Set(),inbound=new Map();
 for(const x of projection.availableStock){const k=key(x.businessId,x.productId);req(id(x.businessId)&&id(x.productId)&&nat(x.units)&&!stock.has(k),'Invalid stock projection');stock.set(k,x.units)}
 for(const [b,n] of Object.entries(headroomOre)){req(id(b)&&nat(n),'Invalid funding snapshot');cash.set(b,n)}
 req(cash.has(business),'Missing buyer funding');
 for(const s of projection.shipments){
  req(id(s.shipmentId)&&!shipmentIds.has(s.shipmentId)&&id(s.buyerId)&&id(s.productId)&&pos(s.units)&&['reserved','in-transit','delivered','cancelled'].includes(s.status),'Invalid shipment projection');shipmentIds.add(s.shipmentId);
  if(s.buyerId!==business||!['reserved','in-transit'].includes(s.status))continue;
  if(s.status==='in-transit')req(nat(s.expectedArrival),'Missing arrival evidence');
  const p=inbound.get(s.productId)??{units:0,overdueUnits:0};
  p.units=safe(p.units+s.units);
  if(s.status==='in-transit'&&s.expectedArrival<now)p.overdueUnits=safe(p.overdueUnits+s.units);
  inbound.set(s.productId,p);
 }
 for(const x of policy.inputs){req(id(x.productId)&&!seen.has(x.productId)&&pos(x.unitsPerBatch)&&nat(x.safetyStockUnits),'Invalid recipe or safety stock');seen.add(x.productId)}
 for(const o of offers){
  req(o?.synthetic===true&&id(o.offerId)&&!offerIds.has(o.offerId)&&id(o.supplierId)&&id(o.carrierId)&&id(o.productId)&&new Set([business,o.supplierId,o.carrierId]).size===3&&pos(o.unitPriceOre)&&pos(o.freightOre)&&nat(o.carrierReserveOre)&&pos(o.maxUnits)&&pos(o.leadMinutes)&&nat(o.validThroughMinute),'Invalid synthetic supplier offer');offerIds.add(o.offerId);
 }
 const materials=[],orders=[];
 let feasibleBatches=policy.targetBatches;
 for(const x of [...policy.inputs].sort((a,b)=>cmp(a.productId,b.productId))){
  const onHand=stock.get(key(business,x.productId))??0;
  const pending=inbound.get(x.productId)??{units:0,overdueUnits:0};
  const required=safe(policy.targetBatches*x.unitsPerBatch),target=safe(required+x.safetyStockUnits);
  const shortage=Math.max(0,required-onHand),orderUnits=Math.max(0,target-safe(onHand+pending.units));
  feasibleBatches=Math.min(feasibleBatches,Math.floor(onHand/x.unitsPerBatch));
  const row={productId:x.productId,onHand,required,target,shortage,pendingUnits:pending.units,overdueUnits:pending.overdueUnits,orderUnits,proposedUnits:0,reason:orderUnits?'no-feasible-offer':shortage?'awaiting-delivery':'sufficient'};
  if(orderUnits){
   const options=offers.filter(o=>o.productId===x.productId&&o.validThroughMinute>=now&&o.maxUnits>=orderUnits&&(stock.get(key(o.supplierId,x.productId))??0)>=orderUnits).map(o=>({...o,goodsOre:safe(o.unitPriceOre*orderUnits)})).map(o=>({...o,totalOre:safe(o.goodsOre+o.freightOre)})).sort((a,b)=>a.totalOre-b.totalOre||a.leadMinutes-b.leadMinutes||cmp(a.offerId,b.offerId));
   const chosen=options.find(o=>(cash.get(business)??0)>=o.totalOre&&cash.has(o.carrierId)&&cash.get(o.carrierId)>=o.carrierReserveOre);
   if(chosen){
    cash.set(business,cash.get(business)-chosen.totalOre);cash.set(chosen.carrierId,cash.get(chosen.carrierId)-chosen.carrierReserveOre);
    const k=key(chosen.supplierId,x.productId);stock.set(k,stock.get(k)-orderUnits);
    orders.push({offerId:chosen.offerId,buyerId:business,supplierId:chosen.supplierId,carrierId:chosen.carrierId,productId:x.productId,units:orderUnits,goodsOre:chosen.goodsOre,freightOre:chosen.freightOre,totalOre:chosen.totalOre,carrierReserveOre:chosen.carrierReserveOre,estimatedArrivalMinute:safe(now+chosen.leadMinutes)});
    row.proposedUnits=orderUnits;row.reason='purchase-proposed';
   }else if(options.length)row.reason='insufficient-funding';
  }
  materials.push(row);
 }
 return {synthetic:true,authority:'proposal-only',minute:now,businessId:business,targetBatches:policy.targetBatches,feasibleBatches,blockedBatches:policy.targetBatches-feasibleBatches,materials,orders,remainingHeadroomOre:Object.fromEntries(cash),overdueRisk:materials.some(x=>x.overdueUnits>0),okToProduceFullTarget:feasibleBatches===policy.targetBatches};
}
