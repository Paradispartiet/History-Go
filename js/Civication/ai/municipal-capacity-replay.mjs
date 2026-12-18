import {municipalBlockCapacity} from './municipal-service-capacity.mjs';
// Chronological single-asset replay. Capacity is measured before each block's wear.
export function replayMunicipalCapacity(asset,policy,events,minute,allocateWork){
 if(allocateWork!==undefined&&typeof allocateWork!=='function')throw Error('Invalid work allocator');
 const int=x=>Number.isSafeInteger(x)&&x>=0;
 if(asset?.synthetic!==true||asset.accepted!==true||![asset.commissionedMinute,asset.openingConditionBps,asset.dailyWearBps,asset.wearPerServiceUnitBps,minute].every(int)||asset.openingConditionBps>10000||minute<asset.commissionedMinute||!Array.isArray(events))throw Error('Invalid asset replay');
 let condition=asset.openingConditionBps,last=asset.commissionedMinute,day=0;
 const ids=new Set(),rows=[];
 const age=t=>{const d=Math.floor((t-asset.commissionedMinute)/1440);condition=Math.max(0,condition-(d-day)*asset.dailyWearBps);day=d;};
 for(const e of events){
  if(typeof e?.id!=='string'||!e.id||ids.has(e.id)||!int(e.minute)||e.minute<last||e.minute>minute||!int(e.units)||!['work','repair'].includes(e.kind))throw Error('Invalid chronological event');
  ids.add(e.id);age(e.minute);last=e.minute;
  const before=condition;
  if(e.kind==='work'){
   const cap=municipalBlockCapacity(e.units,condition,policy).capacityUnits;
   const deliveredUnits=allocateWork===undefined?e.deliveredUnits:allocateWork(e,cap);
   if(!int(deliveredUnits)||deliveredUnits>cap)throw Error('Delivery exceeds capacity');
   condition=Math.max(0,condition-deliveredUnits*asset.wearPerServiceUnitBps);
   rows.push({id:e.id,minute:e.minute,capacityUnits:cap,deliveredUnits,before,after:condition});
  }else{
   if(!int(e.restorePerUnitBps)||e.restorePerUnitBps>10000)throw Error('Invalid restoration');
   condition=Math.min(10000,condition+e.units*e.restorePerUnitBps);
   rows.push({id:e.id,minute:e.minute,before,after:condition});
  }
 }
 age(minute);
 return {synthetic:true,authority:'read-only',minute,conditionBps:condition,rows};
}
