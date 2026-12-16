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
