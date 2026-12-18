// 9D-83C7: explicit synthetic condition-to-capacity policy.
export function municipalBlockCapacity(baseUnits,conditionBps,policy){
 const int=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
 if(!int(baseUnits,1000000)||!int(conditionBps,10000)||policy?.synthetic!==true||policy.accepted!==true||!int(policy.outageThresholdBps,9999)||!int(policy.fullCapacityThresholdBps,10000)||policy.fullCapacityThresholdBps<=policy.outageThresholdBps)throw Error('Invalid municipal capacity policy');
 const span=policy.fullCapacityThresholdBps-policy.outageThresholdBps;
 const effective=Math.max(0,Math.min(span,conditionBps-policy.outageThresholdBps));
 return {baseUnits,capacityUnits:Math.floor(baseUnits*effective/span),conditionBps,outage:effective===0};
}
