// 9D-83A: indicative capital allocation, never a treasury transaction.
/** @param {{availableOre:number, protectedOre?:number, capitalBudgetOre:number, pendingOre?:number}} [funds] */
export function municipalInvestmentPlan(review, policies, {availableOre, protectedOre=0, capitalBudgetOre, pendingOre=0}={availableOre:NaN,capitalBudgetOre:NaN}){
 const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 if(review?.synthetic!==true||review.authority!=='read-only'||!int(review.minute)||!Array.isArray(review.assets)||!Array.isArray(policies)||![availableOre,protectedOre,capitalBudgetOre,pendingOre].every(x=>int(x)))throw Error('Invalid capital planning input');
 const assets=new Map(review.assets.map(a=>[a.assetId,a])), seen=new Set();
 if(assets.size!==review.assets.length)throw Error('Duplicate asset');
 for(const p of policies){
  const a=assets.get(p?.assetId);
  if(!a||seen.has(p.assetId)||p.synthetic!==true||p.accepted!==true||!int(p.priority,0,100)||!int(p.usefulLifeDays,1,36500)||!int(a.conditionBps,0,10000)||!int(a.replacementEstimateOre,1))throw Error('Invalid capital policy');
  seen.add(p.assetId);
 }
 const ceiling=Math.max(0,Math.min(availableOre-protectedOre,capitalBudgetOre)-pendingOre);
 let remainingOre=ceiling;
 const proposals=[],deferred=[];
 for(const p of policies.slice().sort((a,b)=>b.priority-a.priority||assets.get(a.assetId).conditionBps-assets.get(b.assetId).conditionBps||(a.assetId<b.assetId?-1:1))){
  const a=assets.get(p.assetId);
  if(a.status!=='replacement-review')continue;
  const costOre=a.replacementEstimateOre;
  if(costOre>remainingOre){deferred.push({assetId:a.assetId,reason:'insufficient-capital',costOre});continue;}
  remainingOre-=costOre;
  proposals.push({assetId:a.assetId,serviceId:a.serviceId,costOre,usefulLifeDays:p.usefulLifeDays,status:'proposed'});
 }
 return {synthetic:true,authority:'read-only',minute:review.minute,proposals,deferred,plannedOre:ceiling-remainingOre,remainingOre};
}
