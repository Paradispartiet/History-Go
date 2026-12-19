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

import {publicMunicipalInvestmentReview} from '../js/Civication/ai/autonomous-pilot.mjs';
function investmentFixture({opening=100000,budget=36000,capitalBudget=60000,condition=3000}={}){
 const f=municipalFixture({opening,budget,condition});
 f.finance.publicEmployment.infrastructure.assets[0].replacementEstimateOre=60000;
 f.finance.capital={synthetic:true,accepted:true,budgetOre:capitalBudget,replacementRules:[{synthetic:true,accepted:true,assetId:'truck',priority:80,usefulLifeDays:100}]};
 return f;
}
test('9D-83C5 critical condition triggers single municipal acquisition, preserving payroll and replay',()=>{
 const a=start(investmentFixture()),before=JSON.stringify(a);
 assert.equal(publicMunicipalInvestmentReview(a).plannedOre,60000);
 const b=advance(a,120),r=publicFinanceReview(b);
 assert.equal(r.capitalPaidOre,60000);
 assert.equal(r.balanceOre,40000);
 assert.equal(b.municipalCapitalTransactions.length,1);
 assert.equal(b.municipalCapitalTransactions[0].slotId,'truck');
 assert.equal(publicMunicipalInvestmentReview(b).deferred[0].reason,'purchased-awaiting-commissioning');
 assert.equal(publicInfrastructureReview(b).replacementReview,1);
 const c=advance(JSON.parse(JSON.stringify(b)),2880),d=advance(a,2880);
 assert.deepEqual(publicFinanceReview(c),publicFinanceReview(d));
 assert.deepEqual(c.municipalCapitalTransactions,d.municipalCapitalTransactions);
 assert.equal(c.municipalCapitalTransactions.length,1);
 assert.equal(publicFinanceReview(c).capital.bookValueOre,58800);
 assert.equal(publicFinanceReview(c).publicPayroll.earnedOre,18000);
 assert.equal(JSON.stringify(a),before);
});
test('9D-83C5 protects outstanding service wages, assistance and separate capital limit',()=>{
 for(const f of [investmentFixture({opening:87000}),investmentFixture({capitalBudget:59999})]){
  const a=start(f),b=advance(a,1440);
  assert.equal(publicMunicipalInvestmentReview(a).deferred[0].reason,'insufficient-capital');
  assert.equal(b.municipalCapitalTransactions.length,0);
 }
 const f=investmentFixture();
 f.finance.spendingLimits={educationOre:0,assistanceOre:13000,protectedAssistanceOre:13000};
 const a=start(f);assert.equal(publicMunicipalInvestmentReview(a).plannedOre,0);
 assert.equal(advance(a,120).municipalCapitalTransactions.length,0);
});
test('9D-83C5 explicit maintenance takes precedence and ordinary condition does not authorize purchase',()=>{
 const f=investmentFixture();
 f.finance.publicEmployment.infrastructure.assets[0].maintenanceRequests=[{serviceId:'repair',requestId:'planned-repair',restorePerUnitBps:1000}];
 f.finance.publicEmployment.serviceRequests.push({synthetic:true,accepted:true,id:'planned-repair',serviceId:'repair',actorId:'npc:0',requestedMinute:1440,units:2});
 const a=start(f);
 assert.equal(publicMunicipalInvestmentReview(a).deferred[0].reason,'pending-maintenance');
 assert.equal(advance(a,120).municipalCapitalTransactions.length,0);
 const b=advance(start(investmentFixture({condition:9000})),120);
 assert.equal(b.municipalCapitalTransactions.length,0);
});
test('9D-83C5 immutable policy, invalid rule and forged acquisition fail closed',()=>{
 const a=start(investmentFixture()),b=advance(a,120);
 const bad=structuredClone(b);bad.publicFinance.capital.replacementRules[0].priority=0;
 assert.throws(()=>advance(bad,240),/Changed municipal capital contract/);
 const forged=structuredClone(b);forged.municipalCapitalTransactions[0].costOre=1;
 assert.throws(()=>publicFinanceReview(forged),/Invalid automatic municipal acquisition/);
 const f=investmentFixture();f.finance.capital.replacementRules[0].assetId='unknown';
 assert.throws(()=>start(f),/Invalid municipal replacement rule/);
 const x={synthetic:true,accepted:true,id:'manual',assetId:'manual',slotId:'truck',costOre:1,usefulLifeDays:1,minute:0};
 assert.throws(()=>recordMunicipalAcquisition(a,x),/Automatic municipal slot reserved/);
});

import {replayMunicipalCapacity} from '../js/Civication/ai/municipal-capacity-replay.mjs';
import {publicServiceStaffingReview} from '../js/Civication/ai/autonomous-pilot.mjs';
test('9D-83C9 FIFO allocation observes chronological wear and repair without rewriting work',()=>{
 const asset={synthetic:true,accepted:true,commissionedMinute:0,openingConditionBps:7000,dailyWearBps:0,wearPerServiceUnitBps:200};
 const policy={synthetic:true,accepted:true,outageThresholdBps:2000,fullCapacityThresholdBps:7000};
 const events=[{id:'w1',kind:'work',minute:60,units:10},{id:'w2',kind:'work',minute:120,units:10},{id:'r',kind:'repair',minute:180,units:4,restorePerUnitBps:800},{id:'w3',kind:'work',minute:240,units:10}];
 const before=JSON.stringify(events);
 const a=replayMunicipalCapacity(asset,policy,events.slice(0,2),120,(_e,cap)=>cap);
 const b=replayMunicipalCapacity(asset,policy,events,240,(_e,cap)=>cap);
 assert.deepEqual(b.rows.filter(x=>x.capacityUnits!==undefined).map(x=>x.capacityUnits),[10,6,10]);
 assert.deepEqual(b.rows.slice(0,2),a.rows);
 assert.equal(b.rows[2].after-b.rows[2].before,3200);
 assert.equal(b.rows.reduce((n,x)=>n+(x.deliveredUnits??0),0),26);
 assert.equal(JSON.stringify(events),before);
 assert.throws(()=>replayMunicipalCapacity(asset,policy,events,240,(_e,cap)=>cap+1),/Delivery exceeds capacity/);
});
function capacityFixture(options={}){
 const f=municipalFixture({opening:500000,budget:108000,...options});
 f.finance.publicEmployment.infrastructure.capacityPolicies=[{synthetic:true,accepted:true,assetId:'truck',outageThresholdBps:0,fullCapacityThresholdBps:10000}];
 return f;
}
test('9D-83C9 autonomous service queue, staffing and asset condition use the same completed work',()=>{
 const a=start(capacityFixture()),before=JSON.stringify(a);
 const initial=publicServiceReview(a).rows.find(x=>x.serviceId==='waste');
 assert.equal(initial.currentBlockCapacityUnits,1);
 const staffing=publicServiceStaffingReview(a).rows.find(x=>x.serviceId==='waste');
 assert.equal(staffing.neededBlocks,2);
 assert.equal(staffing.currentBlockCapacityUnits,1);
 const b=advance(a,1500),row=publicServiceReview(b).rows.find(x=>x.serviceId==='waste');
 assert.ok(row.completedBlocks>0);
 assert.equal(row.capacityHistory.find(x=>x.capacityUnits!==undefined).capacityUnits,1);
 assert.equal(row.capacityUnits,row.servedUnits+row.unusedUnits);
 assert.equal(row.requestedUnits,row.servedUnits+row.backlogUnits);
 assert.equal(row.assetConditionBps,publicInfrastructureReview(b).assets[0].conditionBps);
 const c=advance(JSON.parse(JSON.stringify(b)),2880),d=advance(a,2880);
 assert.deepEqual(publicServiceReview(c),publicServiceReview(d));
 assert.deepEqual(publicFinanceReview(c),publicFinanceReview(d));
 assert.deepEqual(publicServiceReview(c).rows.find(x=>x.serviceId==='waste').capacityHistory.slice(0,row.capacityHistory.length),row.capacityHistory);
 assert.ok(Object.keys(c.profiles).every(id=>reconcileEconomy(c,id).ok));
 assert.equal(JSON.stringify(a),before);
});
test('9D-83C9 zero capacity blocks ordinary hiring; legacy and immutable policy remain guarded',()=>{
 const f=capacityFixture({condition:3000});
 f.finance.publicEmployment.infrastructure.capacityPolicies[0].outageThresholdBps=4000;
 const a=start(f),row=publicServiceStaffingReview(a).rows.find(x=>x.serviceId==='waste');
 assert.equal(row.currentBlockCapacityUnits,0);
 assert.equal(row.blockedByCapacity,true);
 assert.equal(row.newWorkerLimit,0);
 assert.equal(row.remainingUnits,2);
 const b=advance(a,1500);
 assert.equal(publicServiceReview(b).rows.find(x=>x.serviceId==='waste').servedUnits,0);
 assert.equal(publicServiceReview(b).rows.find(x=>x.serviceId==='waste').completedBlocks,0);
 const legacy=start(municipalFixture());
 assert.equal(publicServiceReview(legacy).rows.find(x=>x.serviceId==='waste').currentBlockCapacityUnits,undefined);
 const changed=structuredClone(a);changed.publicFinance.publicEmployment.infrastructure.capacityPolicies[0].outageThresholdBps=2000;
 assert.throws(()=>publicServiceReview(changed),/Changed public employment contract/);
 const bad=capacityFixture();bad.finance.publicEmployment.infrastructure.capacityPolicies[0].assetId='unknown';
 assert.throws(()=>start(bad),/Unsupported municipal capacity asset/);
});

import {municipalProductionOptions} from '../js/Civication/ai/municipal-service-capacity.mjs';
import {publicMunicipalProductionReview} from '../js/Civication/ai/autonomous-pilot.mjs';
test('9D-83C10A static queue comparison chooses the cheaper feasible operating alternative',()=>{
 const base={backlogUnits:60,pendingBlocks:0,currentBlockCapacityUnits:5,workBlockWageOre:30000,availableOre:400000,repair:{units:2,unitsPerBlock:2,blockWageOre:30000,restoredBlockCapacityUnits:10}};
 const a=municipalProductionOptions(base);
 assert.deepEqual([a.workforce.workCostOre,a.maintenance.totalCostOre,a.recommendation,a.estimatedSavingsOre],[360000,210000,'repair-first',150000]);
 assert.equal(municipalProductionOptions({...base,backlogUnits:5}).recommendation,'staff-current-capacity');
 assert.equal(municipalProductionOptions({...base,currentBlockCapacityUnits:0}).recommendation,'repair-first');
 assert.equal(municipalProductionOptions({...base,availableOre:200000}).recommendation,'unfunded-or-blocked');
 assert.equal(municipalProductionOptions({...base,pendingBlocks:12}).recommendation,'no-outstanding-demand');
 for(const bad of [{workBlockWageOre:0},{pendingBlocks:Number.MAX_SAFE_INTEGER},{repair:{...base.repair,units:-1}}])assert.throws(()=>municipalProductionOptions({...base,...bad}));
});
test('9D-83C10A autonomous review uses actual queue, payroll headroom, and existing maintenance authority',()=>{
 const f=capacityFixture({condition:5000,budget:500000,opening:700000});
 f.finance.publicEmployment.services[0].unitsPerBlock=10;
 f.finance.publicEmployment.serviceRequests[0].units=60;
 const a=start(f),before=JSON.stringify(a),review=publicMunicipalProductionReview(a),row=review.rows[0];
 assert.equal(row.remainingUnits,60);
 assert.equal(row.workforce.capacityUnits,5);
 assert.equal(row.workforce.blocks,12);
 assert.equal(row.maintenance.capacityUnits,9);
 assert.equal(row.maintenance.blocks,7);
 assert.equal(row.maintenance.repairUnits,4);
 assert.equal(row.maintenance.repairBlocks,2);
 assert.equal(row.recommendation,'repair-first');
 assert.equal(row.estimatedSavingsOre,3*18000);
 assert.equal(row.investment.capacityCreditUnits,0);
 assert.equal(JSON.stringify(a),before);
 const b=advance(a,120),updated=publicMunicipalProductionReview(b).rows[0];
 assert.equal(publicInfrastructureReview(b).orders.length,1);
 assert.equal(updated.pendingMaintenance,true);
 assert.equal(updated.maintenance,null);
 assert.equal(publicMunicipalProductionReview(start(municipalFixture())),null);
});

import {forecastMunicipalProduction} from '../js/Civication/ai/municipal-service-capacity.mjs';
import {publicMunicipalLongTermReview} from '../js/Civication/ai/autonomous-pilot.mjs';
test('9D-83C11 forecast horizons reconcile demand and budget and preserve chronological prefixes',()=>{
 const input={initialBacklogUnits:0,openingConditionBps:10000,baseUnits:10,dailyWearBps:100,wearPerServiceUnitBps:30,workBlocksPerDay:2,workBlockWageOre:30000,operatingBudgetOre:2500000,dailyDemandUnits:10,policy:{synthetic:true,accepted:true,outageThresholdBps:2000,fullCapacityThresholdBps:9000},maintenance:{thresholdBps:6000,restoreBps:4000,costOre:30000},replacement:{thresholdBps:4000,costOre:300000,commissioningDays:3},capitalBudgetOre:300000};
 const before=JSON.stringify(input),h=[7,30,365].map(days=>forecastMunicipalProduction({...input,days}));
 for(const r of h)for(const key of ['staffOnly','maintenance','replacement']){
  const a=r[key];assert.equal(a.servedUnits+a.backlogUnits,r.days*10);assert.ok(a.operatingRemainingOre>=0&&a.capitalRemainingOre>=0);assert.equal(a.rows.length,r.days);
  assert.deepEqual(a.rows,h[2][key].rows.slice(0,r.days));
 }
 assert.deepEqual([h[1].staffOnly.servedUnits,h[1].maintenance.servedUnits,h[1].replacement.servedUnits],[165,300,296]);
 assert.equal(h[1].replacement.commissionDay,20);
 assert.equal(forecastMunicipalProduction({...input,days:30,operatingBudgetOre:0}).maintenance.servedUnits,0);
 assert.equal(forecastMunicipalProduction({...input,days:30,capitalBudgetOre:0}).replacement.commissioned,false);
 assert.equal(forecastMunicipalProduction({...input,days:1,openingConditionBps:1000}).replacement.commissioned,false);
 assert.equal(forecastMunicipalProduction({...input,days:1,openingConditionBps:1000}).replacement.capitalOre,300000);
 assert.equal(forecastMunicipalProduction({...input,days:1,openingConditionBps:1000,maintenance:{...input.maintenance,minimumConditionBps:4001}}).maintenance.repairs,0);
 assert.equal(JSON.stringify(input),before);
 assert.throws(()=>forecastMunicipalProduction({...input,days:366}));
});
test('9D-83C11 live review uses explicit demand and shared budget without changing calendar or treasury',()=>{
 const f=capacityFixture({condition:5000,budget:500000,opening:700000});
 f.finance.publicEmployment.services[0].unitsPerBlock=10;
 f.finance.publicEmployment.serviceRequests[0].units=60;
 const s=start(f),before=JSON.stringify(s);
 const args={synthetic:true,accepted:true,assetId:'truck',dailyDemandUnits:10,workBlocksPerDay:2,operatingBudgetOre:300000};
 const r=publicMunicipalLongTermReview(s,args);
 assert.deepEqual(r.horizons.map(h=>h.days),[7,30,365]);
 assert.ok(r.horizons.every(h=>h.staffOnly.servedUnits+h.staffOnly.backlogUnits===60+h.days*10));
 assert.ok(r.horizons.every(h=>h.maintenance!==null&&h.replacement===null));
 assert.equal(JSON.stringify(s),before);
 assert.throws(()=>publicMunicipalLongTermReview(s,{...args,operatingBudgetOre:9999999}),/Invalid municipal forecast allocation/);
 assert.throws(()=>publicMunicipalLongTermReview(s,{...args,capitalBudgetOre:1}),/Forecast exceeds shared treasury/);
 assert.equal(publicMunicipalLongTermReview(start(municipalFixture()),args),null);
});

import {forecastMunicipalBudget} from '../js/Civication/ai/municipal-service-capacity.mjs';
import {publicMunicipalBudgetForecast} from '../js/Civication/ai/autonomous-pilot.mjs';
test('9D-83C12 budget forecast reconciles dated receipts, protected cash and shared payroll limits',()=>{
 const x={startMinute:0,days:30,openingAvailableOre:100000,minimumReserveOre:10000,protectedAssistanceOre:10000,weeklyWageTaxOre:50000,weeklyBusinessTaxOre:10000,dailyAssistanceOre:1000,weeklyEducationOre:2000,weeklyPayrollOre:20000,weeklyMaintenanceOre:5000,investments:[{id:'truck',day:14,costOre:70000}],limits:{assistance:1000000,education:1000000,payroll:1000000,capital:1000000}};
 const before=JSON.stringify(x),a=forecastMunicipalBudget(x),b=forecastMunicipalBudget({...x,days:365});
 assert.deepEqual(a.income,{wageTax:200000,businessTax:40000});
 assert.deepEqual(a.paid,{assistance:30000,education:8000,payroll:80000,maintenance:20000,capital:70000});
 assert.equal(a.closingAvailableOre,132000);assert.equal(a.capitalQueue[0].funded,true);
 assert.deepEqual(a.rows,b.rows.slice(0,30));assert.equal(b.reconciled,true);
 assert.equal(b.unfunded.payroll+b.unfunded.maintenance,300000);
 const c=forecastMunicipalBudget({...x,openingAvailableOre:10000,weeklyWageTaxOre:0,weeklyBusinessTaxOre:0});
 assert.equal(c.closingAvailableOre,10000);assert.equal(c.paid.capital,0);
 const d=forecastMunicipalBudget({...x,limits:{...x.limits,payroll:20000}});
 assert.equal(d.paid.payroll,20000);assert.equal(d.paid.maintenance,0);
 assert.equal(forecastMunicipalBudget({...x,startMinute:8640,days:1}).income.wageTax,50000);
 assert.throws(()=>forecastMunicipalBudget({...x,investments:[x.investments[0],x.investments[0]]}));
 assert.equal(JSON.stringify(x),before);
});
test('9D-83C12 treasury adapter respects existing reservations, tax policy and spending authorizations',()=>{
 const f=capacityFixture({condition:5000,budget:500000,opening:700000});
 f.finance.wageTaxBps=2000;
 const s=start(f),before=JSON.stringify(s);
 const args={synthetic:true,accepted:true,weeklyWageTaxOre:50000,weeklyBusinessTaxOre:0,dailyAssistanceOre:0,weeklyEducationOre:0,weeklyPayrollOre:20000,weeklyMaintenanceOre:5000,limits:{assistance:0,education:0,payroll:300000,capital:0}};
 const r=publicMunicipalBudgetForecast(s,args);
 assert.deepEqual(r.horizons.map(h=>h.days),[7,30,365]);
 assert.equal(r.observed.availableOre,700000);
 assert.equal(r.horizons[0].income.wageTax,50000);
 assert.equal(r.horizons[0].closingAvailableOre,725000);
 assert.equal(r.horizons[2].remaining.payroll,0);
 assert.equal(JSON.stringify(s),before);
 assert.throws(()=>publicMunicipalBudgetForecast(s,{...args,limits:{...args.limits,payroll:500001}}),/spending authorization/);
 assert.throws(()=>publicMunicipalBudgetForecast(s,{...args,weeklyBusinessTaxOre:1}),/lacks tax policy/);
 assert.throws(()=>publicMunicipalBudgetForecast(start(capacityFixture({budget:500000})),args),/lacks tax policy/);
});

import {compareMunicipalBudgetPolicies} from '../js/Civication/ai/municipal-service-capacity.mjs';
import {publicMunicipalPolicyComparison} from '../js/Civication/ai/autonomous-pilot.mjs';
function policyComparisonFixture(){
 return {synthetic:true,accepted:true,startMinute:0,openingAvailableOre:700000,minimumReserveOre:10000,protectedAssistanceOre:100000,authorizationEnvelopeOre:1000000,
  weeklyHouseholds:[{id:'low',grossWageOre:500000},{id:'high',grossWageOre:1000000}],
  weeklyBusinesses:[{id:'profit',profitOre:100000,taxCashHeadroomOre:5000},{id:'loss',profitOre:-100000,taxCashHeadroomOre:20000}],
  dailyAssistanceOre:10000,weeklyEducationOre:40000,weeklyPayrollOre:150000,weeklyMaintenanceOre:50000,investments:[{id:'truck',day:14,costOre:250000}],
  policies:[{id:'baseline',wageTaxBps:2000,businessTaxBps:1000,taxableBusinessIds:['profit','loss'],limits:{assistance:100000,education:100000,payroll:500000,capital:300000}},{id:'services',wageTaxBps:0,weeklyTaxBrackets:[{fromOre:0,rateBps:1000},{fromOre:600000,rateBps:3000}],businessTaxBps:2500,taxableBusinessIds:['profit','loss'],limits:{assistance:100000,education:200000,payroll:600000,capital:100000}}]};
}
test('9D-83C13 common tax bases, cash-limited business receipts and equal spending envelope expose policy tradeoffs',()=>{
 const x=policyComparisonFixture(),before=JSON.stringify(x),r=compareMunicipalBudgetPolicies(x),[base,alt]=r.policies;
 assert.equal(r.baselineId,'baseline');
 assert.deepEqual(base.weeklyTax.households.map(h=>h.taxOre),[100000,200000]);
 assert.deepEqual(alt.weeklyTax.households.map(h=>h.taxOre),[50000,180000]);
 assert.deepEqual(alt.weeklyTax.households.map(h=>h.netWageOre),[450000,820000]);
 assert.equal(base.weeklyTax.businessAssessedOre,10000);
 assert.equal(alt.weeklyTax.businessAssessedOre,25000);
 assert.equal(alt.weeklyTax.businessUncollectedOre,20000);
 assert.equal(alt.weeklyTax.businessCollectedOre,5000);
 assert.equal(alt.weeklyTax.businesses[1].assessedOre,0);
 const a=base.horizons[1],b=alt.horizons[1],d=alt.comparedWithBaseline[1];
 assert.equal(a.closingAvailableOre,990000);
 assert.equal(b.closingAvailableOre,780000);
 assert.deepEqual(a.paid,{assistance:100000,education:80000,payroll:300000,maintenance:200000,capital:250000});
 assert.deepEqual(b.paid,{assistance:100000,education:160000,payroll:450000,maintenance:150000,capital:0});
 assert.equal(d.closingCashDeltaOre,-210000);
 assert.equal(d.unfundedDeltaOre.payroll,-150000);
 assert.equal(d.unfundedDeltaOre.maintenance,50000);
 assert.equal(d.unfundedDeltaOre.capital,250000);
 for(const p of r.policies)for(const h of p.horizons){assert.equal(h.reconciled,true);assert.deepEqual(h.rows,p.horizons[2].rows.slice(0,h.days));}
 assert.ok(base.comparedWithBaseline.every(d=>d.closingCashDeltaOre===0));
 assert.equal(JSON.stringify(x),before);
});
test('9D-83C13 reject duplicate, unknown or unsafe bases, invalid progressive rates, and unauthorized hypothetical allocations',()=>{
 const x=policyComparisonFixture(),a=x.policies[1],replace=p=>({...x,policies:[x.policies[0],{...a,...p}]});
 for(const y of [
  {...x,accepted:false},{...x,weeklyHouseholds:[x.weeklyHouseholds[0],x.weeklyHouseholds[0]]},
  {...x,weeklyBusinesses:[{id:'profit',profitOre:1,taxCashHeadroomOre:-1}]},
  replace({taxableBusinessIds:['unknown']}),replace({id:'baseline'}),
  replace({weeklyTaxBrackets:[{fromOre:0,rateBps:3000},{fromOre:600000,rateBps:1000}]}),
  replace({wageTaxBps:1000}),replace({limits:{...a.limits,capital:100001}}),
  replace({limits:{...a.limits,assistance:99999}}),replace({limits:{...a.limits,extra:1}})
 ])assert.throws(()=>compareMunicipalBudgetPolicies(y));
 const exact={...x,weeklyHouseholds:[{id:'odd',grossWageOre:3}],weeklyBusinesses:[],policies:x.policies.map(p=>({...p,taxableBusinessIds:[],businessTaxBps:0,wageTaxBps:0,weeklyTaxBrackets:[{fromOre:0,rateBps:5000},{fromOre:1,rateBps:7500}]}))};
 assert.equal(compareMunicipalBudgetPolicies(exact).policies[0].weeklyTax.wageOre,2);
});
test('9D-83C13 pilot comparison fixes observed treasury and baseline policy without enacting alternatives',()=>{
 const f=capacityFixture({condition:5000,budget:500000,opening:700000});f.finance.wageTaxBps=2000;
 f.finance.spendingLimits={educationOre:100000,assistanceOre:100000,protectedAssistanceOre:30000};
 const s=start(f),before=JSON.stringify(s);
 const args={synthetic:true,accepted:true,authorizationEnvelopeOre:700000,weeklyHouseholds:[{id:'npc:0',grossWageOre:500000},{id:'npc:1',grossWageOre:1000000}],weeklyBusinesses:[],
  baselineLimits:{assistance:100000,education:100000,payroll:500000,capital:0},
  dailyAssistanceOre:2000,weeklyEducationOre:10000,weeklyPayrollOre:50000,weeklyMaintenanceOre:10000,
  alternatives:[{id:'maintenance',wageTaxBps:2500,businessTaxBps:0,taxableBusinessIds:[],limits:{assistance:100000,education:50000,payroll:550000,capital:0}}]};
 const r=publicMunicipalPolicyComparison(s,args);
 assert.equal(r.baselineId,'current-policy');
 assert.equal(r.observed.availableOre,700000);
 assert.equal(r.observed.protectedAssistanceOre,30000);
 assert.deepEqual(r.policies.map(p=>p.weeklyTax.wageOre),[300000,375000]);
 assert.deepEqual(r.policies.map(p=>p.limits.payroll),[500000,550000]);
 assert.equal(JSON.stringify(s),before);
 assert.throws(()=>publicMunicipalPolicyComparison(s,{...args,baselineLimits:{...args.baselineLimits,payroll:500001}}),/Baseline exceeds/);
 assert.throws(()=>publicMunicipalPolicyComparison(s,{...args,weeklyHouseholds:[{id:'unknown',grossWageOre:1000}]}),/Unknown scenario tax base/);
 assert.throws(()=>publicMunicipalPolicyComparison(s,{...args,weeklyBusinesses:[{id:'unknown',profitOre:1000,taxCashHeadroomOre:100}]}),/Unknown scenario tax base/);
 const progressive=capacityFixture({condition:5000,budget:500000,opening:700000});progressive.finance.weeklyTaxBrackets=[{fromOre:0,rateBps:1000},{fromOre:600000,rateBps:3000}];
 progressive.finance.spendingLimits=f.finance.spendingLimits;
 assert.equal(publicMunicipalPolicyComparison(start(progressive),args).policies[0].weeklyTax.wageOre,230000);
});
