import test from 'node:test';
import {infrastructureFromServiceReview} from '../js/Civication/ai/municipal-infrastructure.mjs';

function runTests(reviewFn){
 const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Assertion failed: '+JSON.stringify([a,b]));};
 const throws=f=>{let caught=false;try{f();}catch{caught=true;}if(!caught)throw Error('Expected rejection');};
 const service=(serviceId,sector,deliveries)=>({serviceId,sector,deliveries,servedUnits:deliveries.reduce((n,d)=>n+d.units,0)});
 const d=(requestId,bookingId,minute,units)=>({requestId,bookingId,minute,units});
 const a={synthetic:true,accepted:true,assetId:'truck',label:'Renovasjonsbil',serviceId:'waste',commissionedMinute:0,openingConditionBps:9000,dailyWearBps:100,wearPerServiceUnitBps:200,maintenanceThresholdBps:8000,replacementThresholdBps:4000,replacementEstimateOre:120000000,maintenanceRequests:[{serviceId:'repair',requestId:'truck-repair',restorePerUnitBps:300}]};
 const r={synthetic:true,authority:'read-only',minute:2880,rows:[service('waste','sanitation',[d('household','w1',1000,4)]),service('repair','infrastructure',[d('truck-repair','m1',2000,2),d('other','m2',2500,10)])]};
 const before=JSON.stringify([r,a]);const result=reviewFn(r,[a]);
 eq(result.assets[0].conditionBps,8600);eq(result.assets[0].maintenanceUnits,2);eq(result.assets[0].serviceUnits,4);eq(result.assets[0].wearBps,1000);eq(result.assets[0].restoredBps,600);eq(JSON.stringify([r,a]),before);
 eq(reviewFn(JSON.parse(JSON.stringify(r)),[JSON.parse(JSON.stringify(a))]),result);
 const late={...r,minute:86400};
 eq(reviewFn(late,[a]).assets[0].status,'replacement-review');eq(reviewFn(late,[a]).indicativeReplacementOre,120000000);
 const noRepair={...a,maintenanceRequests:[]};eq(reviewFn(r,[noRepair]).assets[0].status,'maintenance-needed');
 const damaged={...a,openingConditionBps:0};eq(reviewFn(r,[damaged]).assets[0].conditionBps,500);
 const commissioned={...a,commissionedMinute:2100};eq(reviewFn(r,[commissioned]).assets[0].serviceUnits,0);eq(reviewFn(r,[commissioned]).assets[0].maintenanceUnits,0);
 throws(()=>reviewFn(r,[a,{...a,assetId:'truck2'}]));
 throws(()=>reviewFn({...r,rows:[service('waste','sanitation',[d('x','b',1000,1),d('x','b',1000,1)]),r.rows[1]]},[a]));
 throws(()=>reviewFn(r,[{...a,accepted:false}]));
 return 8;
}

test('9D-82A municipal asset condition, maintenance attribution, replay, investment estimate and invalid ledgers',()=>{runTests(infrastructureFromServiceReview);});
