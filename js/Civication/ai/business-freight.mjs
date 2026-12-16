// 9D-50: isolated synthetic freight replay candidate.
// Inventory and settlement requests are projections, not a second wallet.
// The authoritative calendar and business ledger must validate and apply them.
export function replayFreight(opening, events, throughMinute) {
 const int=n=>Number.isSafeInteger(n)&&n>=0;
 const pos=n=>int(n)&&n>0;
 const id=x=>typeof x==='string'&&x.trim()===x&&x.length>0;
 const require=(condition,message)=>{if(!condition)throw Error(message)};
 const add=(a,b)=>{const n=a+b;require(int(n),'Unsafe quantity or amount');return n};
 const key=(business,product)=>JSON.stringify([business,product]);
 require(int(throughMinute)&&Array.isArray(opening)&&Array.isArray(events),'Invalid freight replay');
 const stock=new Map(), shipments=new Map(), seen=new Set(), consumed=new Map(), postings=[];
 const get=(business,product)=>stock.get(key(business,product))??0;
 const put=(business,product,n)=>{require(int(n),'Insufficient stock');stock.set(key(business,product),n)};
 for(const x of opening){require(id(x.businessId)&&id(x.productId)&&int(x.units)&&!stock.has(key(x.businessId,x.productId)),'Invalid opening inventory');put(x.businessId,x.productId,x.units)}
 let last=0;
 for(const e of events){
  require(id(e.id)&&!seen.has(e.id)&&int(e.minute)&&e.minute>=last&&e.minute<=throughMinute,'Invalid event chronology or duplicate');
  seen.add(e.id);last=e.minute;
  if(e.kind==='order'){
   const {shipmentId,supplierId,buyerId,carrierId,productId,originPlaceId,destinationPlaceId,units,goodsOre,freightOre,durationMinutes}=e;
   require([shipmentId,supplierId,buyerId,carrierId,productId,originPlaceId,destinationPlaceId].every(id)&&new Set([supplierId,buyerId,carrierId]).size===3&&originPlaceId!==destinationPlaceId&&!shipments.has(shipmentId)&&pos(units)&&pos(goodsOre)&&pos(freightOre)&&pos(durationMinutes),'Invalid synthetic freight order');
   const totalOre=add(goodsOre,freightOre);
   put(supplierId,productId,get(supplierId,productId)-units);
   shipments.set(shipmentId,{shipmentId,supplierId,buyerId,carrierId,productId,originPlaceId,destinationPlaceId,units,goodsOre,freightOre,totalOre,durationMinutes,orderedMinute:e.minute,status:'reserved'});
   postings.push({ref:e.id,businessId:buyerId,kind:'reserve-request',amountOre:totalOre,minute:e.minute});
  }else if(e.kind==='consume'){
   require(id(e.businessId)&&Array.isArray(e.inputs)&&e.inputs.length>0,'Invalid production recipe');
   const unique=new Set();
   for(const x of e.inputs){require(id(x.productId)&&pos(x.units)&&!unique.has(x.productId)&&get(e.businessId,x.productId)>=x.units,'Missing production materials');unique.add(x.productId)}
   for(const x of e.inputs){put(e.businessId,x.productId,get(e.businessId,x.productId)-x.units);const k=key(e.businessId,x.productId);consumed.set(k,add(consumed.get(k)??0,x.units))}
  }else{
   const s=shipments.get(e.shipmentId);require(s,'Unknown shipment');
   if(e.kind==='dispatch'){
    require(s.status==='reserved','Shipment not available to dispatch');
    s.status='in-transit';s.dispatchedMinute=e.minute;s.expectedArrival=add(e.minute,s.durationMinutes);
   }else if(e.kind==='delay'){
    require(s.status==='in-transit'&&int(e.expectedArrival)&&e.expectedArrival>s.expectedArrival&&e.expectedArrival>e.minute,'Invalid delivery delay');
    s.expectedArrival=e.expectedArrival;
   }else if(e.kind==='deliver'){
    require(s.status==='in-transit'&&e.minute>=s.expectedArrival&&e.placeId===s.destinationPlaceId,'Delivery not yet available or wrong destination');
    s.status='delivered';s.deliveredMinute=e.minute;
    put(s.buyerId,s.productId,add(get(s.buyerId,s.productId),s.units));
    postings.push({ref:e.id,businessId:s.buyerId,kind:'settle-request',amountOre:-s.totalOre,minute:e.minute},{ref:e.id,businessId:s.supplierId,kind:'settle-request',amountOre:s.goodsOre,minute:e.minute},{ref:e.id,businessId:s.carrierId,kind:'settle-request',amountOre:s.freightOre,minute:e.minute});
   }else if(e.kind==='cancel'){
    require(s.status==='reserved','Only undispatched shipments can be cancelled');
    s.status='cancelled';s.cancelledMinute=e.minute;
    put(s.supplierId,s.productId,add(get(s.supplierId,s.productId),s.units));
    postings.push({ref:e.id,businessId:s.buyerId,kind:'release-request',amountOre:s.totalOre,minute:e.minute});
   }else throw Error('Unknown freight event');
  }
 }
 const rows=m=>[...m.entries()].map(([k,units])=>{const [businessId,productId]=JSON.parse(k);return {businessId,productId,units}});
 return {synthetic:true,authority:'proposal-only',throughMinute,availableStock:rows(stock),consumed:rows(consumed),shipments:[...shipments.values()].map(s=>({...s,overdue:s.status==='in-transit'&&throughMinute>s.expectedArrival})),postings};
}

// 9D-50B: the existing minute calendar owns the driver's time and location.
// Zero personal route costs are explicitly authored; the business freight quote
// carries the company cost. No wage or cash is credited by this adapter.
export function freightCalendarRequest(w,shipment,contract) {
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 req(w?.version===1&&!w.archive&&nat(w.minute)&&shipment?.status==='reserved'&&contract?.synthetic===true,'Invalid freight calendar context');
 const {driverId,carrierId,routeId,unloadEventId,departMinute}=contract;
 const a=Object.hasOwn(w.agents,driverId)?w.agents[driverId]:null;
 const e=Object.hasOwn(w.catalog,unloadEventId)?w.catalog[unloadEventId]:null;
 const routes=w.routes.filter(r=>r.id===routeId),r=routes[0];
 req(a?.kind==='npc'&&carrierId===shipment.carrierId&&a.modes.includes(r?.mode)&&routes.length===1&&r.from===shipment.originPlaceId&&r.to===shipment.destinationPlaceId&&r.minutes===shipment.durationMinutes&&r.costOre===0&&nat(r.minutes)&&r.minutes>0,'Invalid company-funded freight route');
 req(e?.kind==='freight-unload'&&e.freight?.synthetic===true&&e.freight.carrierId===carrierId&&e.placeId===r.to&&e.priceOre===0&&nat(e.durationMinutes)&&e.durationMinutes>0,'Invalid unloading event');
 req(nat(departMinute)&&departMinute>=w.minute&&departMinute>=shipment.orderedMinute&&nat(departMinute+r.minutes+e.durationMinutes),'Invalid departure');
 return {bookingId:JSON.stringify(['9d50-freight',shipment.shipmentId,driverId]),eventId:unloadEventId,start:departMinute+r.minutes,members:[driverId],accepted:[driverId],travel:{[driverId]:{outRoute:routeId}}};
}

export function freightCalendarEvidence(w,shipment,contract) {
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 req(w?.version===1&&!w.archive&&nat(w.minute)&&contract?.synthetic===true,'Invalid freight calendar history');
 const id=JSON.stringify(['9d50-freight',shipment.shipmentId,contract.driverId]);
 const b=w.bookings.filter(b=>b.id===id);
 if(!b.length)return [];
 req(b.length===1,'Duplicate freight booking');
 const booking=b[0],e=w.catalog[booking.eventId],routes=w.routes.filter(r=>r.id===contract.routeId),r=routes[0];
 req(contract.carrierId===shipment.carrierId&&booking.eventId===contract.unloadEventId&&booking.members.length===1&&booking.members[0]===contract.driverId&&e?.kind==='freight-unload'&&e.freight?.synthetic===true&&e.freight.carrierId===shipment.carrierId&&e.priceOre===0&&e.placeId===shipment.destinationPlaceId&&routes.length===1&&r.from===shipment.originPlaceId&&r.to===shipment.destinationPlaceId&&r.minutes===shipment.durationMinutes&&r.costOre===0&&nat(contract.departMinute)&&contract.departMinute>=shipment.orderedMinute,'Freight booking contract mismatch');
 const legs=w.legs.filter(l=>l.bookingId===id),out=legs.find(l=>l.type==='travel-out'),unload=legs.find(l=>l.type==='event');
 req(legs.length===2&&out&&unload&&legs.every(l=>l.actorId===contract.driverId&&l.priceOre===0&&['pending','active','completed','cancelled'].includes(l.status))&&out.from===r.from&&out.to===r.to&&out.start===contract.departMinute&&out.end===out.start+r.minutes&&unload.from===r.to&&unload.to===r.to&&unload.start===out.end&&unload.end===unload.start+e.durationMinutes&&booking.start===unload.start&&booking.end===unload.end&&booking.placeId===r.to,'Invalid freight legs');
 if(booking.status==='cancelled'){req(legs.every(l=>l.status==='cancelled'),'Partial freight cancellation');return []}
 req(legs.every(l=>l.status!=='cancelled')&&legs.every(l=>l.status==='completed'?l.end<=w.minute:l.status==='active'?l.start<=w.minute&&w.minute<l.end:l.start>=w.minute),'Invalid freight leg timing');
 req(unload.status==='pending'||out.status==='completed','Unloading before arrival');
 req((booking.status==='completed')===(legs.every(l=>l.status==='completed')),'Freight completion mismatch');
 const result=[];
 if(out.status==='active'||out.status==='completed')result.push({id:id+':dispatch',kind:'dispatch',shipmentId:shipment.shipmentId,minute:out.start});
 if(booking.status==='completed')result.push({id:id+':deliver',kind:'deliver',shipmentId:shipment.shipmentId,minute:unload.end,placeId:r.to});
 return result;
}
