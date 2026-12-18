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

import assert from 'node:assert/strict';
import {fixture} from './civication-ai-career-fixture.mjs';
import {startPilot,advancePilot,publicInfrastructureReview,publicServiceReview,publicFinanceReview,publicEmploymentReview} from '../js/Civication/ai/autonomous-pilot.mjs';
import {reconcileEconomy} from '../js/Civication/ai/household-economy.mjs';
function municipalFixture({budget=36000,opening=100000,condition=7000,assets=null,enabled=true}={}){
 const {calendar,profiles,catalog}=fixture(4,{advanced:false,required:60});
 for(const p of Object.values(profiles)){p.economyPolicy.aidDailyCapOre=0;p.economyPolicy.foodReserveOre=0;}
 calendar.catalog.work.publicEmployment={synthetic:true,accepted:true};
 calendar.catalog.repair={...calendar.catalog.work,id:'repair'};
 catalog.jobs=[{...catalog.jobs[0],id:'sanitation',positions:2,endMinute:60,weekdays:[0,1,2,3,4,5,6]},{...catalog.jobs[0],id:'maintenance',eventId:'repair',positions:2,endMinute:60,weekdays:[0,1,2,3,4,5,6]}];
 const base={synthetic:true,accepted:true,assetId:'truck',label:'Renovasjonsbil',serviceId:'waste',commissionedMinute:0,openingConditionBps:condition,dailyWearBps:0,wearPerServiceUnitBps:200,maintenanceThresholdBps:8000,replacementThresholdBps:4000,replacementEstimateOre:120000000,maintenanceRequests:[]};
 const aa=assets??[base];
 const services=[{synthetic:true,accepted:true,serviceId:'waste',jobId:'sanitation',sector:'sanitation',unitsPerBlock:2,demandStaffing:true},{synthetic:true,accepted:true,serviceId:'repair',jobId:'maintenance',sector:'infrastructure',unitsPerBlock:2,demandStaffing:true}];
 const publicEmployment={synthetic:true,accepted:true,jobIds:['sanitation','maintenance'],budgetOre:budget,minimumTreasuryOre:10000,services,serviceRequests:[{synthetic:true,accepted:true,id:'ordinary-waste',serviceId:'waste',actorId:'npc:0',requestedMinute:0,units:2}],...(enabled?{infrastructure:{synthetic:true,accepted:true,assets:aa,maintenanceRules:aa.map(a=>({synthetic:true,accepted:true,assetId:a.assetId,serviceId:'repair',requesterId:'npc:0',restorePerUnitBps:1000,targetConditionBps:9000,maxUnits:10}))}}:{})};
 return {calendar,profiles,catalog,finance:{synthetic:true,accepted:true,openingCashOre:opening,wageTaxBps:0,publicEmployment}};
}
function start(f){return startPilot(f.calendar,f.profiles,{synthetic:true,careerCatalog:f.catalog,publicFinance:f.finance});}
function advance(s,end){while(s.calendar.minute<end)s=advancePilot(s,Math.min(end,s.calendar.minute+1440));return s;}
test('9D-82B priority, protected budget and existing order guard',async()=>{
 const {municipalMaintenancePlan}=await import('../js/Civication/ai/municipal-infrastructure.mjs');
 const a={synthetic:true,authority:'read-only',minute:1440,assets:[{assetId:'a',conditionBps:6000,status:'maintenance-needed'},{assetId:'b',conditionBps:7000,status:'maintenance-needed'},{assetId:'c',conditionBps:1000,status:'replacement-review'}]};
 const p=a.assets.map(x=>({synthetic:true,accepted:true,assetId:x.assetId,serviceId:'repair',restorePerUnitBps:1000,costPerUnitOre:10000,targetConditionBps:9000,maxUnits:10}));
 const r=municipalMaintenancePlan(a,p,{availableOre:45000,protectedOre:5000});
 assert.deepEqual(r.orders.map(x=>[x.assetId,x.units]),[['a',3],['b',1]]);
 assert.equal(r.estimatedCommitmentOre,40000);
 assert.equal(r.remainingOre,0);
 assert.ok(!municipalMaintenancePlan(a,p,{availableOre:45000,existingOrders:[{assetId:'a',status:'pending'}]}).orders.some(o=>o.assetId==='a'));
 assert.equal(municipalMaintenancePlan(a,p,{availableOre:0}).orders.length,0);
});
test('9D-82C automatic order uses existing service queue, hiring and completed work',()=>{
 const a=start(municipalFixture()),before=JSON.stringify(a);
 assert.equal(publicInfrastructureReview(a).orders.length,0);
 const b=advance(a,120);
 const r=publicInfrastructureReview(b);
 assert.equal(r.orders.length,1);assert.equal(r.orders[0].units,2);assert.equal(r.orders[0].servedUnits,0);
 assert.equal(publicServiceReview(b).rows.find(x=>x.serviceId==='repair').backlogUnits,2);
 assert.equal(publicEmploymentReview(b).committedOre,0);
 const c=advance(b,1500),out=publicInfrastructureReview(c),finance=publicFinanceReview(c);
 assert.equal(out.orders.length,1);assert.equal(out.orders[0].status,'completed');assert.equal(out.orders[0].servedUnits,2);
 assert.equal(out.assets[0].conditionBps,8600);assert.equal(out.assets[0].maintenanceUnits,2);assert.equal(out.assets[0].serviceUnits,2);
 assert.equal(finance.publicPayroll.earnedOre,36000);assert.equal(finance.publicPayroll.reservedOre,36000);
 assert.equal(finance.publicPayroll.paidOre,0);assert.equal(finance.availableOre,64000);
 assert.equal(JSON.stringify(a),before);
 assert.ok(Object.keys(c.profiles).every(id=>reconcileEconomy(c,id).ok));
 const d=advance(c,10080),pay=publicFinanceReview(d);
 assert.equal(pay.publicPayroll.paidOre,36000);assert.equal(pay.publicPayroll.reservedOre,0);assert.equal(pay.balanceOre,64000);
 assert.equal(publicInfrastructureReview(d).orders.length,1);
});
test('9D-82C partial run and restored state never duplicate pending orders or salary',()=>{
 const a=start(municipalFixture()),b=advance(a,120),c=advance(JSON.parse(JSON.stringify(b)),1500),d=advance(a,1500);
 assert.deepEqual(publicInfrastructureReview(c),publicInfrastructureReview(d));
 assert.deepEqual(publicFinanceReview(c),publicFinanceReview(d));
 assert.deepEqual(c.calendar,d.calendar);
});
test('9D-82C no repair order when ordinary demand exhausts budget or treasury floor',()=>{
 for(const f of [municipalFixture({budget:18000}),municipalFixture({opening:28000})]){
  const s=advance(start(f),120);assert.equal(publicInfrastructureReview(s).orders.length,0);
 }
});
test('9D-82C replacement threshold and non-opted pilots never generate repairs',()=>{
 const a=advance(start(municipalFixture({condition:3000})),120);assert.equal(publicInfrastructureReview(a).orders.length,0);assert.equal(publicInfrastructureReview(a).replacementReview,1);
 const b=advance(start(municipalFixture({enabled:false})),120);assert.equal(publicInfrastructureReview(b),null);assert.equal(b.municipalMaintenanceOrders,undefined);
});
test('9D-82C reject altered or duplicate generated orders and invalid service mapping',()=>{
 const b=advance(start(municipalFixture()),120);
 const c=structuredClone(b);c.municipalMaintenanceOrders.push(structuredClone(c.municipalMaintenanceOrders[0]));assert.throws(()=>advance(c,240),/Invalid municipal maintenance orders/);
 const d=structuredClone(b);d.municipalMaintenanceOrders[0].actorId='unknown';assert.throws(()=>advance(d,240),/Invalid municipal maintenance order/);
 const f=municipalFixture();f.finance.publicEmployment.infrastructure.maintenanceRules[0].serviceId='waste';assert.throws(()=>start(f),/Invalid municipal maintenance rule/);
});
test('9D-82C partial repair leaves an observable need but cannot create unfunded follow-up work',()=>{
 const a=advance(start(municipalFixture({condition:5000})),1500),r=publicInfrastructureReview(a);
 assert.equal(r.orders.length,1);assert.equal(r.orders[0].units,2);assert.equal(r.assets[0].conditionBps,6600);
 assert.equal(r.assets[0].status,'maintenance-needed');
 const b=advance(a,2881);
 assert.equal(publicInfrastructureReview(b).orders.length,1);
 assert.equal(publicEmploymentReview(b).remainingOre,0);
});

import {recordMunicipalAcquisition} from '../js/Civication/ai/autonomous-pilot.mjs';
test('9D-83C acquisition debits shared treasury once and survives replay',()=>{
 const f=municipalFixture({enabled:false,opening:1000000,budget:36000});
 f.finance.capital={synthetic:true,accepted:true,budgetOre:500000};
 const a=start(f),x={synthetic:true,accepted:true,id:'purchase-1',assetId:'truck-1',slotId:'truck',minute:0,costOre:200000,usefulLifeDays:100};
 const b=recordMunicipalAcquisition(a,x),r=publicFinanceReview(b);
 assert.equal(r.balanceOre,800000);assert.equal(r.capitalPaidOre,200000);assert.equal(r.capital.bookValueOre,200000);
 assert.equal(publicFinanceReview(a).balanceOre,1000000);
 assert.throws(()=>recordMunicipalAcquisition(b,x));
 const c=advance(JSON.parse(JSON.stringify(b)),1440),d=advance(b,1440);
 assert.deepEqual(publicFinanceReview(c),publicFinanceReview(d));
 assert.equal(publicFinanceReview(c).capital.bookValueOre,198000);
 assert.equal(publicFinanceReview(c).capitalPaidOre,200000);
});
test('9D-83C acquisition respects capital budget and treasury reserve',()=>{
 const f=municipalFixture({enabled:false,opening:100000,budget:36000});
 f.finance.capital={synthetic:true,accepted:true,budgetOre:95000};
 const a=start(f),x={synthetic:true,accepted:true,id:'purchase-1',assetId:'truck-1',slotId:'truck',minute:0,costOre:91000,usefulLifeDays:100};
 assert.throws(()=>recordMunicipalAcquisition(a,x));
 assert.equal(publicFinanceReview(a).balanceOre,100000);
 assert.throws(()=>recordMunicipalAcquisition(start(municipalFixture()),x));
});
