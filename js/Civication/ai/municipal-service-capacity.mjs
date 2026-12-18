// 9D-83C7: explicit synthetic condition-to-capacity policy.
export function municipalBlockCapacity(baseUnits,conditionBps,policy){
 const int=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
 if(!int(baseUnits,1000000)||!int(conditionBps,10000)||policy?.synthetic!==true||policy.accepted!==true||!int(policy.outageThresholdBps,9999)||!int(policy.fullCapacityThresholdBps,10000)||policy.fullCapacityThresholdBps<=policy.outageThresholdBps)throw Error('Invalid municipal capacity policy');
 const span=policy.fullCapacityThresholdBps-policy.outageThresholdBps;
 const effective=Math.max(0,Math.min(span,conditionBps-policy.outageThresholdBps));
 return {baseUnits,capacityUnits:Math.floor(baseUnits*effective/span),conditionBps,outage:effective===0};
}

// 9D-83C10A: static queue-cost comparison, not a schedule or an appropriation.
export function municipalProductionOptions({backlogUnits,pendingBlocks,currentBlockCapacityUnits,workBlockWageOre,availableOre,repair=null}){
 const int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 if(![backlogUnits,pendingBlocks,currentBlockCapacityUnits,availableOre].every(n=>int(n))||!int(workBlockWageOre,1))throw Error('Invalid municipal production estimate');
 const safe=n=>{if(!int(n))throw Error('Unsafe municipal production estimate');return n;};
 const remainingUnits=Math.max(0,backlogUnits-safe(pendingBlocks*currentBlockCapacityUnits));
 const work=(capacity)=>{const blocks=remainingUnits===0?0:capacity?Math.ceil(remainingUnits/capacity):null;return {capacityUnits:capacity,blocks,workCostOre:blocks===null?null:safe(blocks*workBlockWageOre)};};
 const workforce=work(currentBlockCapacityUnits);
 workforce.affordable=workforce.workCostOre!==null&&workforce.workCostOre<=availableOre;
 let maintenance=null;
 if(repair!==null){
  if(!int(repair.units,1)||!int(repair.unitsPerBlock,1)||!int(repair.blockWageOre,1)||!int(repair.restoredBlockCapacityUnits))throw Error('Invalid municipal repair estimate');
  const after=work(repair.restoredBlockCapacityUnits),repairBlocks=Math.ceil(repair.units/repair.unitsPerBlock),repairCostOre=safe(repairBlocks*repair.blockWageOre);
  const totalCostOre=after.workCostOre===null?null:safe(after.workCostOre+repairCostOre);
  maintenance={...after,repairUnits:repair.units,repairBlocks,repairCostOre,totalCostOre,affordable:totalCostOre!==null&&totalCostOre<=availableOre,improvesCapacity:repair.restoredBlockCapacityUnits>currentBlockCapacityUnits};
 }
 const preferRepair=remainingUnits>0&&maintenance?.improvesCapacity&&maintenance.affordable&&(!workforce.affordable||maintenance.totalCostOre<workforce.workCostOre);
 const recommendation=!remainingUnits?'no-outstanding-demand':preferRepair?'repair-first':workforce.affordable?'staff-current-capacity':'unfunded-or-blocked';
 return {remainingUnits,workforce,maintenance,recommendation,estimatedSavingsOre:preferRepair&&workforce.workCostOre!==null?workforce.workCostOre-maintenance.totalCostOre:null};
}
