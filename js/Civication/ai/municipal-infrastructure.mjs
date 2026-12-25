import {publicServiceReview} from './autonomous-pilot.mjs';

// 9D-82A: read-only municipal asset replay from completed service deliveries.
export function infrastructureFromServiceReview(review,assets){
 const integer=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 const str=x=>typeof x==='string'&&x.length>0;
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 const safe=n=>{if(!integer(n))throw Error('Unsafe infrastructure total');return n;};
 if(review?.synthetic!==true||review.authority!=='read-only'||!integer(review.minute)||!Array.isArray(review.rows)||!Array.isArray(assets)||assets.length>200)throw Error('Invalid infrastructure review');
 const rows=new Map();
 for(const row of review.rows){
  if(!str(row?.serviceId)||rows.has(row.serviceId)||!Array.isArray(row.deliveries))throw Error('Invalid service ledger');
  const seen=new Set();
  for(const d of row.deliveries){
   if(!str(d?.requestId)||!str(d.bookingId)||!integer(d.minute,0,review.minute)||!integer(d.units,1,1000))throw Error('Invalid service delivery');
   const key=JSON.stringify([d.requestId,d.bookingId]);
   if(seen.has(key))throw Error('Duplicate service delivery');seen.add(key);
  }
  if(row.deliveries.reduce((n,d)=>safe(n+d.units),0)!==row.servedUnits)throw Error('Unbalanced service delivery');
  rows.set(row.serviceId,row);
 }
 const ids=new Set(),assigned=new Set();
 for(const a of assets){
  if(a?.synthetic!==true||a.accepted!==true||!str(a.assetId)||ids.has(a.assetId)||!str(a.label)||!rows.has(a.serviceId)||!integer(a.commissionedMinute,0,review.minute)||!integer(a.openingConditionBps,0,10000)||!integer(a.dailyWearBps,0,10000)||!integer(a.wearPerServiceUnitBps,0,10000)||!integer(a.maintenanceThresholdBps,0,9999)||!integer(a.replacementThresholdBps,0,a.maintenanceThresholdBps)||!integer(a.replacementEstimateOre,1)||!Array.isArray(a.maintenanceRequests)||a.maintenanceRequests.length>1000)throw Error('Invalid municipal asset');
  ids.add(a.assetId);
  for(const m of a.maintenanceRequests){
   const key=JSON.stringify([m?.serviceId,m?.requestId]);
   if(!rows.has(m?.serviceId)||rows.get(m.serviceId).sector!=='infrastructure'||m.serviceId===a.serviceId||!str(m.requestId)||!integer(m.restorePerUnitBps,1,10000)||assigned.has(key))throw Error('Invalid or shared maintenance allocation');
   assigned.add(key);
  }
 }
 const results=assets.slice().sort((a,b)=>cmp(a.assetId,b.assetId)).map(a=>{
  const events=[];
  for(const d of rows.get(a.serviceId).deliveries)if(d.minute>=a.commissionedMinute)events.push({...d,kind:'use',delta:safe(d.units*a.wearPerServiceUnitBps)});
  for(const m of a.maintenanceRequests)for(const d of rows.get(m.serviceId).deliveries)if(d.requestId===m.requestId&&d.minute>=a.commissionedMinute)events.push({...d,kind:'maintenance',delta:safe(d.units*m.restorePerUnitBps)});
  events.sort((x,y)=>x.minute-y.minute||cmp(x.kind==='use'?'0':'1',y.kind==='use'?'0':'1')||cmp(x.bookingId,y.bookingId)||cmp(x.requestId,y.requestId));
  let condition=a.openingConditionBps,day=0,wearBps=0,restoredBps=0;
  const age=minute=>{
   const next=Math.floor((minute-a.commissionedMinute)/1440),loss=Math.min(condition,safe((next-day)*a.dailyWearBps));day=next;condition-=loss;wearBps=safe(wearBps+loss);
  };
  for(const e of events){
   age(e.minute);
   if(e.kind==='use'){const loss=Math.min(condition,e.delta);condition-=loss;wearBps=safe(wearBps+loss);}
   else{const gain=Math.min(10000-condition,e.delta);condition+=gain;restoredBps=safe(restoredBps+gain);}
  }
  age(review.minute);
  const status=condition<=a.replacementThresholdBps?'replacement-review':condition<=a.maintenanceThresholdBps?'maintenance-needed':'operational';
  const daysToMaintenance=condition<=a.maintenanceThresholdBps?0:a.dailyWearBps?Math.ceil((condition-a.maintenanceThresholdBps)/a.dailyWearBps):null;
  return {assetId:a.assetId,label:a.label,serviceId:a.serviceId,conditionBps:condition,wearBps,restoredBps,status,serviceUnits:events.filter(e=>e.kind==='use').reduce((n,e)=>safe(n+e.units),0),maintenanceUnits:events.filter(e=>e.kind==='maintenance').reduce((n,e)=>safe(n+e.units),0),daysToMaintenanceWithoutUse:daysToMaintenance,replacementEstimateOre:a.replacementEstimateOre};
 });
 return {synthetic:true,authority:'read-only',minute:review.minute,assets:results,maintenanceNeeded:results.filter(a=>a.status==='maintenance-needed').length,replacementReview:results.filter(a=>a.status==='replacement-review').length,indicativeReplacementOre:results.filter(a=>a.status==='replacement-review').reduce((n,a)=>safe(n+a.replacementEstimateOre),0),scope:'Explicit synthetic asset assumptions; completed service deliveries only. Time-only forecast, no automatic bookings, purchases, capacity reduction or accounting entries.'};
}

export function municipalInfrastructureReview(pilot,assets){
 const review=publicServiceReview(pilot);
 if(!review)throw Error('Municipal service configuration required');
 return infrastructureFromServiceReview(review,assets);
}

// 9D-82B: deterministic, budget-limited maintenance proposals.
/** @param {{availableOre:number, protectedOre?:number, existingOrders?:Array<{assetId:string,status:string}>}} [funds] */
export function municipalMaintenancePlan(infrastructure,policies,{availableOre,protectedOre=0,existingOrders=[]}={availableOre:NaN}){
 const int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 if(infrastructure?.synthetic!==true||infrastructure.authority!=='read-only'||!int(infrastructure.minute)||!Array.isArray(infrastructure.assets)||!Array.isArray(policies)||!int(availableOre)||!int(protectedOre)||!Array.isArray(existingOrders))throw Error('Invalid maintenance planning input');
 const assets=new Map(infrastructure.assets.map(a=>[a.assetId,a])),seen=new Set(),pending=new Set();
 if(assets.size!==infrastructure.assets.length)throw Error('Duplicate asset');
 for(const o of existingOrders){if(!assets.has(o?.assetId)||!['pending','completed','cancelled'].includes(o.status))throw Error('Invalid existing order');if(o.status==='pending'){if(pending.has(o.assetId))throw Error('Duplicate pending order');pending.add(o.assetId);}}
 for(const p of policies){if(p?.synthetic!==true||p.accepted!==true||!assets.has(p.assetId)||seen.has(p.assetId)||typeof p.serviceId!=='string'||!p.serviceId||!int(p.restorePerUnitBps,1,10000)||!int(p.costPerUnitOre,1)||!int(p.targetConditionBps,1,10000)||!int(p.maxUnits,1,1000))throw Error('Invalid maintenance policy');seen.add(p.assetId);}
 let remainingOre=Math.max(0,availableOre-protectedOre);
 const orders=[],deferred=[];
 for(const p of policies.slice().sort((a,b)=>assets.get(a.assetId).conditionBps-assets.get(b.assetId).conditionBps||(a.assetId<b.assetId?-1:1))){
  const a=assets.get(p.assetId);
  if(!int(a.conditionBps,0,10000)||!['operational','maintenance-needed','replacement-review'].includes(a.status))throw Error('Invalid asset condition');
  if(a.status==='operational')continue;
  if(a.status==='replacement-review'||pending.has(a.assetId)){deferred.push({assetId:a.assetId,reason:a.status==='replacement-review'?'replacement-review':'existing-order'});continue;}
  const needed=Math.min(p.maxUnits,Math.max(0,Math.ceil((p.targetConditionBps-a.conditionBps)/p.restorePerUnitBps)));
  if(!needed)throw Error('Maintenance target must exceed current condition');
  const units=Math.min(needed,Math.floor(remainingOre/p.costPerUnitOre));
  if(!units){deferred.push({assetId:a.assetId,reason:'insufficient-budget'});continue;}
  const estimatedOre=units*p.costPerUnitOre;remainingOre-=estimatedOre;
  orders.push({id:JSON.stringify(['9d82-maintenance',a.assetId,infrastructure.minute]),assetId:a.assetId,serviceId:p.serviceId,units,estimatedOre,restorePerUnitBps:p.restorePerUnitBps,requestedMinute:infrastructure.minute,status:'proposed'});
  if(units<needed)deferred.push({assetId:a.assetId,reason:'partial-budget',remainingUnits:needed-units});
 }
 return {synthetic:true,authority:'read-only',minute:infrastructure.minute,orders,deferred,estimatedCommitmentOre:Math.max(0,availableOre-protectedOre)-remainingOre,remainingOre,scope:'Planning estimates only; no treasury reservation or service queue mutation.'};
}
