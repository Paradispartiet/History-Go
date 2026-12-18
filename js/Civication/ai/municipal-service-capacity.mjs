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

// 9D-83C11: isolated day-step scenarios with explicit synthetic assumptions.
export function forecastMunicipalProduction(input){
 const {days,initialBacklogUnits,openingConditionBps,baseUnits,dailyWearBps,wearPerServiceUnitBps,workBlocksPerDay,workBlockWageOre,operatingBudgetOre,dailyDemandUnits,policy,maintenance=null,replacement=null,capitalBudgetOre=0}=input;
 const int=(n,min=0,max=1000000000000)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 if(!int(days,1,365)||!int(initialBacklogUnits,0,1000000)||!int(openingConditionBps,0,10000)||!int(baseUnits,1,1000)||!int(dailyWearBps,0,10000)||!int(wearPerServiceUnitBps,0,10000)||!int(workBlocksPerDay,0,100)||!int(workBlockWageOre,1)||!int(operatingBudgetOre)||!int(capitalBudgetOre)||!int(dailyDemandUnits,0,1000000))throw Error('Invalid municipal forecast');
 municipalBlockCapacity(baseUnits,openingConditionBps,policy);
 if(maintenance!==null&&(!int(maintenance.thresholdBps,0,9999)||!int(maintenance.restoreBps,1,10000)||!int(maintenance.costOre,1)||!int(maintenance.minimumConditionBps??0,0,10000)))throw Error('Invalid maintenance forecast');
 if(replacement!==null&&(!int(replacement.thresholdBps,0,9999)||!int(replacement.costOre,1)||!int(replacement.commissioningDays,1,365)))throw Error('Invalid replacement forecast');
 const run=(allowMaintenance,allowReplacement)=>{
  let conditionBps=openingConditionBps,backlogUnits=initialBacklogUnits,servedUnits=0,workOre=0,repairOre=0,capitalOre=0,workBlocks=0,repairs=0,commissionDay=null,purchased=false,commissioned=false;
  const rows=[];
  for(let day=1;day<=days;day++){
   backlogUnits+=dailyDemandUnits;
   conditionBps=Math.max(0,conditionBps-dailyWearBps);
   if(commissionDay===day){conditionBps=10000;commissioned=true;}
   if(allowReplacement&&!purchased&&replacement&&conditionBps<=replacement.thresholdBps&&replacement.costOre<=capitalBudgetOre){
    purchased=true;capitalOre=replacement.costOre;commissionDay=day+replacement.commissioningDays;
   }
   if(allowMaintenance&&maintenance&&backlogUnits>0&&conditionBps<=maintenance.thresholdBps&&conditionBps>=(maintenance.minimumConditionBps??0)&&operatingBudgetOre-workOre-repairOre>=maintenance.costOre){
    conditionBps=Math.min(10000,conditionBps+maintenance.restoreBps);repairOre+=maintenance.costOre;repairs++;
   }
   let dailyServed=0;
   for(let b=0;b<workBlocksPerDay&&backlogUnits>0;b++){
    const capacity=municipalBlockCapacity(baseUnits,conditionBps,policy).capacityUnits;
    if(!capacity||operatingBudgetOre-workOre-repairOre<workBlockWageOre)break;
    const units=Math.min(backlogUnits,capacity);backlogUnits-=units;dailyServed+=units;servedUnits+=units;workOre+=workBlockWageOre;workBlocks++;
    conditionBps=Math.max(0,conditionBps-units*wearPerServiceUnitBps);
   }
   rows.push({day,conditionBps,backlogUnits,servedUnits,dailyServed,operatingSpentOre:workOre+repairOre,capitalSpentOre:capitalOre});
  }
  if(initialBacklogUnits+days*dailyDemandUnits!==servedUnits+backlogUnits)throw Error('Unbalanced forecast');
  return {servedUnits,backlogUnits,conditionBps,workBlocks,repairs,workOre,repairOre,capitalOre,totalCostOre:workOre+repairOre+capitalOre,operatingRemainingOre:operatingBudgetOre-workOre-repairOre,capitalRemainingOre:capitalBudgetOre-capitalOre,commissionDay,commissioned,rows};
 };
 return {synthetic:true,authority:'read-only',days,staffOnly:run(false,false),maintenance:maintenance?run(true,false):null,replacement:replacement?run(false,true):null};
}
