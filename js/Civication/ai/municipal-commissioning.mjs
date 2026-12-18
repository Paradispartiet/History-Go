// 9D-83C6: deterministic physical commissioning projection, separate from cash.
export function municipalCommissioningReview(minute,assets,purchases,policies){
 const int=x=>Number.isSafeInteger(x)&&x>=0;
 if(!int(minute)||![assets,purchases,policies].every(Array.isArray))throw Error('Invalid commissioning input');
 const slots=new Map(assets.map(a=>[a.assetId,a])),rules=new Map(),seen=new Set(),ids=new Set();
 if(slots.size!==assets.length)throw Error('Duplicate physical slot');
 for(const p of policies){
  if(p?.synthetic!==true||p.accepted!==true||!slots.has(p.assetId)||rules.has(p.assetId)||!int(p.installationMinutes)||!int(p.openingConditionBps)||p.openingConditionBps>10000)throw Error('Invalid commissioning policy');
  rules.set(p.assetId,p);
 }
 const rows=[];
 for(const x of purchases){
  if(x?.automaticReplacement!==true)continue;
  const p=rules.get(x.slotId),a=slots.get(x.slotId);
  if(!p||!a||x.synthetic!==true||x.accepted!==true||typeof x.assetId!=='string'||!x.assetId||ids.has(x.assetId)||seen.has(x.slotId)||!int(x.minute)||x.minute>minute||!int(a.commissionedMinute)||x.minute<a.commissionedMinute||!int(x.minute+p.installationMinutes))throw Error('Invalid commissioning purchase');
  seen.add(x.slotId);ids.add(x.assetId);
  const commissionedMinute=x.minute+p.installationMinutes,ready=minute>=commissionedMinute;
  rows.push({slotId:x.slotId,previousAssetId:a.assetId,newAssetId:x.assetId,purchasedMinute:x.minute,commissionedMinute,status:ready?'commissioned':'awaiting-installation',retiredMinute:ready?commissionedMinute:null,activeAssetId:ready?x.assetId:a.assetId,openingConditionBps:ready?p.openingConditionBps:null});
 }
 return {synthetic:true,authority:'read-only',minute,rows};
}
