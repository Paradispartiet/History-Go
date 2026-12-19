import test from 'node:test';
import assert from 'node:assert/strict';
import {replayFreight} from '../js/Civication/ai/business-freight.mjs';
import {planProductionSupply} from '../js/Civication/ai/production-supply-planner.mjs';
function cases(replayFreight,planProductionSupply,assert){
 const opening=[{businessId:'s1',productId:'fabric',units:27},{businessId:'s2',productId:'fabric',units:27},{businessId:'s1',productId:'thread',units:27}];
 const policy={synthetic:true,businessId:'buyer',targetBatches:27,inputs:[{productId:'fabric',unitsPerBatch:1,safetyStockUnits:0},{productId:'thread',unitsPerBatch:1,safetyStockUnits:0}]};
 const offer={synthetic:true,offerId:'f1',supplierId:'s1',carrierId:'c',productId:'fabric',unitPriceOre:3000,freightOre:15000,carrierReserveOre:10000,maxUnits:27,leadMinutes:35,validThroughMinute:100};
 const offers=[offer,{...offer,offerId:'f2',supplierId:'s2',unitPriceOre:3500},{...offer,offerId:'t1',productId:'thread',unitPriceOre:2000}];
 const cash={buyer:165000,c:20000};
 const order={id:'o',kind:'order',minute:0,shipmentId:'ship',supplierId:'s1',buyerId:'buyer',carrierId:'c',productId:'fabric',originPlaceId:'a',destinationPlaceId:'b',units:27,goodsOre:81000,freightOre:15000,durationMinutes:30};
 const dispatch={id:'d',kind:'dispatch',minute:5,shipmentId:'ship'};
 const deliver={id:'v',kind:'deliver',minute:40,shipmentId:'ship',placeId:'b'};
 const run=(events=[],minute=0,p=policy,o=offers,c=cash,stock=opening)=>planProductionSupply(replayFreight(stock,events,minute),p,o,c);
 return [
 ['two materials planned against shared buyer and carrier funding',()=>{const r=run();assert(r.orders.length===2&&r.orders.reduce((n,x)=>n+x.totalOre,0)===165000&&r.remainingHeadroomOre.buyer===0&&r.remainingHeadroomOre.c===0&&r.blockedBatches===27)}],
 ['cheapest feasible alternative supplier selected',()=>{const stock=opening.filter(x=>x.businessId!=='s1'||x.productId!=='fabric');const r=run([],0,policy,offers,{buyer:200000,c:20000},stock);assert(r.orders.find(x=>x.productId==='fabric').supplierId==='s2')}],
 ['pending shipment prevents duplicate procurement and cannot enable production',()=>{const r=run([order,dispatch],20);assert(r.orders.length===1&&r.orders[0].productId==='thread'&&r.feasibleBatches===0&&r.materials[0].pendingUnits===27)}],
 ['overdue delivery flagged without duplicate ordering',()=>{const r=run([order,dispatch],36);assert(r.overdueRisk&&r.materials[0].overdueUnits===27&&r.orders.every(x=>x.productId!=='fabric')&&r.blockedBatches===27)}],
 ['delivery alone insufficient for multi-input recipe',()=>{const r=run([order,dispatch,deliver],40);assert(r.materials[0].onHand===27&&r.feasibleBatches===0)}],
 ['both on-hand inputs enable target and no unnecessary order',()=>{const r=run([order,dispatch,deliver],40,policy,offers,cash,[...opening,{businessId:'buyer',productId:'thread',units:27}]);assert(r.okToProduceFullTarget&&r.feasibleBatches===27&&r.orders.length===0)}],
 ['partial stock enables only complete recipes',()=>{const r=run([],0,policy,[],cash,[...opening,{businessId:'buyer',productId:'fabric',units:20},{businessId:'buyer',productId:'thread',units:12}]);assert(r.feasibleBatches===12&&r.blockedBatches===15)}],
 ['cancelled shipment becomes eligible for replacement',()=>{const r=run([order,{id:'x',kind:'cancel',minute:1,shipmentId:'ship'}],1);assert(r.orders.some(x=>x.productId==='fabric')&&!r.overdueRisk)}],
 ['expired offer and insufficient carrier funding block purchases',()=>{const r=run([],101);assert(r.orders.length===0);const b=run([],0,policy,offers,{buyer:165000,c:9999});assert(b.orders.length===0&&b.materials.every(x=>x.reason==='insufficient-funding'))}],
 ['combined funding never promises more than available',()=>{const r=run([],0,policy,offers,{buyer:165000,c:10000});assert(r.orders.length===1&&r.remainingHeadroomOre.c===0)}],
 ['safety stock triggers proposal without blocking current production',()=>{const p={...policy,inputs:policy.inputs.map(x=>({...x,safetyStockUnits:5}))};const r=run([],0,p,offers,cash,[...opening,{businessId:'buyer',productId:'fabric',units:27},{businessId:'buyer',productId:'thread',units:27}]);assert(r.okToProduceFullTarget&&r.orders.length===2&&r.orders.every(x=>x.units===5))}],
 ['replayed snapshots deterministic and unchanged',()=>{const before=JSON.stringify({opening,policy,offers,cash});const a=run();const b=planProductionSupply(JSON.parse(JSON.stringify(replayFreight(opening,[],0))),JSON.parse(JSON.stringify(policy)),JSON.parse(JSON.stringify(offers)),JSON.parse(JSON.stringify(cash)));assert(JSON.stringify(a)===JSON.stringify(b)&&before===JSON.stringify({opening,policy,offers,cash}))}],
 ['invalid duplicate input and unsafe quantities rejected',()=>{assert.throws(()=>run([],0,{...policy,inputs:[policy.inputs[0],policy.inputs[0]]}));assert.throws(()=>run([],0,{...policy,targetBatches:Number.MAX_SAFE_INTEGER,inputs:[{...policy.inputs[0],unitsPerBatch:2}]}))}]
 ];
}
for(const [name,fn] of cases(replayFreight,planProductionSupply,assert))test('9D-50D '+name,fn);

import {productionCapacityReview} from '../js/Civication/ai/production-supply-planner.mjs';
function capacityFixture(){
 const minute=10080,productId='finished',businessId='buyer';
 const place={opening:[[0,10080]],capacity:27};
 const w={version:1,minute,places:{factory:place},agents:Object.fromEntries(Array.from({length:108},(_,i)=>['a'+i,{kind:'npc',placeId:'factory'}])),catalog:{finished:{id:productId,priceOre:18000,businessProduct:{businessId,units:1}},work:{id:'work',placeId:'factory',durationMinutes:60,businessEmployment:{businessId,wageOrePerHour:12000,production:{eventId:productId,units:1}}}},bookings:[],legs:[]};
 for(let i=0;i<27;i++){
  const bookingId=JSON.stringify(['9d48-product',9000+i,'a'+i]);
  w.bookings.push({id:bookingId,eventId:productId,placeId:'factory',start:9000+i,end:9001+i,members:['a'+i],status:'completed'});
  w.legs.push({id:'sale'+i,bookingId,actorId:'a'+i,type:'event',status:'completed',start:9000+i,end:9001+i,priceOre:18000});
 }
 const policy={synthetic:true,businessId,outputEventId:productId,outputUnitsPerBatch:1,windowDays:7,horizonDays:7,baselineDailySales:3,finishedSafetyUnits:0,maxBatches:27,wageOrePerBatch:12000,workMinutesPerBatch:60,retailPriceOrePerUnit:18000,inputs:[{productId:'fabric',unitsPerBatch:1,safetyStockUnits:0},{productId:'thread',unitsPerBatch:1,safetyStockUnits:0}]};
 const opening=[{businessId,productId:'fabric',units:27},{businessId,productId:'thread',units:27}];
 const blocks=Array.from({length:27},(_,i)=>({synthetic:true,actorId:'a'+i,eventId:'work',start:minute+10,end:minute+70}));
 const finished={eventId:productId,available:0,sold:27},cash={buyer:324000};
 return {w,policy,opening,blocks,finished,cash};
}
const capacity=f=>productionCapacityReview(f.w,replayFreight(f.opening,[],f.w.minute),f.policy,[],f.cash,f.finished,f.blocks);
test('9D-50H completed sales drive 27 funded production blocks in 108 actor snapshot',()=>{
 const f=capacityFixture(),before=JSON.stringify(f),r=capacity(f);
 assert.equal(r.observedUnits,27);assert.equal(r.dailyUnits,4);assert.equal(r.requestedBatches,28);assert.equal(r.plannedBatches,27);assert.equal(r.plannedWageOre,324000);assert.equal(r.outputUnits,27);assert.equal(r.potentialSalesGapOre,18000);assert.equal(r.constraints.capacity,true);assert.equal(JSON.stringify(f),before);
});
test('9D-50H shortage limits production to complete material recipes',()=>{
 const f=capacityFixture();f.opening[1].units=12;const r=capacity(f);
 assert.equal(r.plannedBatches,12);assert.equal(r.blockedBatches,15);assert.equal(r.potentialSalesGapOre,288000);assert.equal(r.constraints.materials,true);
});
test('9D-50H insufficient wages limit funded production without changing employment',()=>{
 const f=capacityFixture();f.cash.buyer=120000;const r=capacity(f);
 assert.equal(r.affordableBatches,10);assert.equal(r.plannedBatches,10);assert.equal(r.plannedWageOre,120000);assert.equal(r.constraints.funding,true);assert.equal(r.supply.remainingHeadroomOre.buyer,0);
});
test('9D-50H busy workers and workplace capacity reduce feasible work blocks',()=>{
 const f=capacityFixture();f.w.places.factory.capacity=5;
 f.w.legs.push({id:'busy',actorId:'a0',type:'event',status:'pending',start:f.w.minute+10,end:f.w.minute+70});
 const r=capacity(f);assert.equal(r.laborBatches,5);assert.equal(r.plannedBatches,5);assert.equal(r.constraints.labor,true);assert.ok(r.proposedWork.every(b=>b.actorId!=='a0'));
});
test('9D-50H finished inventory and incomplete sales suppress excess production',()=>{
 const f=capacityFixture();f.finished.available=28;assert.equal(capacity(f).plannedBatches,0);
 f.finished.available=0;f.w.legs[0].status='active';assert.equal(capacity(f).observedUnits,26);
});
test('9D-50H closed workplace and duplicate work blocks fail safely',()=>{
 const f=capacityFixture();f.w.places.factory.opening=[];assert.equal(capacity(f).plannedBatches,0);
 f.blocks.push(f.blocks[0]);assert.throws(()=>capacity(f));
});
test('9D-50H forecast and production review survive serialized reload',()=>{
 const f=capacityFixture();assert.deepEqual(capacity(JSON.parse(JSON.stringify(f))),capacity(f));
});

import {businessCycleReview} from '../js/Civication/ai/production-supply-planner.mjs';
function cycleFixture(){
 const policy={synthetic:true,businessId:'buyer',periodMinutes:10080,minimumPeriods:3,stockCoverPeriods:1,holdingCostOrePerUnitPeriod:200,maxWorkBlocks:27,outputUnitsPerBlock:1};
 const sales=[27,18,9];let inventory=0;
 const periods=sales.map((soldUnits,i)=>{
  const openingUnits=inventory,producedUnits=27;inventory+=producedUnits-soldUnits;
  return {synthetic:true,closed:true,businessId:'buyer',start:i*10080,end:(i+1)*10080,openingUnits,producedUnits,soldUnits,closingUnits:inventory,salesOre:soldUnits*18000,costOfGoodsSoldOre:soldUnits*15000,fixedExpenseOre:20000,otherExpenseOre:0,workedBlocks:27};
 });
 return {policy,periods};
}
test('9D-50I falling sales accumulate inventory and reduce suggested work, not employment',()=>{
 const {policy,periods}=cycleFixture(),r=businessCycleReview(periods,policy);
 assert.equal(r.trend,'falling');assert.equal(r.averageSalesUnits,18);assert.equal(r.periods[2].closingUnits,27);
 assert.equal(r.recommendedBlocks,9);assert.equal(r.action,'reduce-planned-blocks');assert.deepEqual(r.employmentChanges,[]);
 assert.equal(r.totalOperatingResultOre,102000);assert.equal(r.totalHoldingEstimateOre,7200);
});
test('9D-50I holding estimate stays distinct from booked operating result',()=>{
 const {policy,periods}=cycleFixture(),r=businessCycleReview(periods,policy);
 assert.equal(r.periods[2].operatingResultOre,7000);assert.equal(r.periods[2].holdingCostOre,5400);assert.equal(r.periods[2].adjustedResultOre,1600);
});
test('9D-50I rising demand can recommend extra blocks within capacity',()=>{
 const {policy,periods}=cycleFixture();let stock=0;
 const rising=periods.map((p,i)=>{const openingUnits=stock,soldUnits=[9,12,15][i],producedUnits=soldUnits;stock+=producedUnits-soldUnits;return {...p,openingUnits,producedUnits,soldUnits,closingUnits:stock,workedBlocks:producedUnits,salesOre:soldUnits*18000,costOfGoodsSoldOre:soldUnits*15000}});
 const r=businessCycleReview(rising,policy);assert.equal(r.trend,'rising');assert.equal(r.recommendedBlocks,24);assert.equal(r.action,'review-additional-blocks');
});
test('9D-50I incomplete history does not issue labor adjustment',()=>{
 const {policy,periods}=cycleFixture(),r=businessCycleReview(periods.slice(0,1),policy);
 assert.equal(r.trend,'insufficient-history');assert.equal(r.action,'observe');
});
test('9D-50I invalid inventory, open periods and discontinuities rejected',()=>{
 const {policy,periods}=cycleFixture();
 for(const change of [p=>p[1].closingUnits++,p=>p[1].start++,p=>p[1].closed=false,p=>p[1].workedBlocks--]){const copy=JSON.parse(JSON.stringify(periods));change(copy);assert.throws(()=>businessCycleReview(copy,policy));}
});
test('9D-50I review is deterministic, including negative operating result',()=>{
 const {policy,periods}=cycleFixture();periods[2].fixedExpenseOre=30000;const before=JSON.stringify({policy,periods}),a=businessCycleReview(periods,policy);
 assert.equal(a.periods[2].operatingResultOre,-3000);assert.deepEqual(businessCycleReview(JSON.parse(JSON.stringify(periods)),policy),a);assert.equal(JSON.stringify({policy,periods}),before);
});

import {businessLifecycleReview} from '../js/Civication/ai/production-supply-planner.mjs';
import {replayOperatingCash} from '../js/Civication/ai/operating-cash.mjs';
function lifecycleFixture(){
 const {policy:cyclePolicy,periods:base}=cycleFixture();
 const periods=base.map((p,i)=>{const n=[9,12,15][i];return {...p,openingUnits:0,closingUnits:0,producedUnits:n,soldUnits:n,workedBlocks:n,salesOre:n*18000,costOfGoodsSoldOre:n*15000,closingArrearsOre:0}});
 const policy={synthetic:true,businessId:'buyer',lossPeriods:2,arrearsPeriods:2,minimumExpansionPeriods:3,protectedOperatingOre:50000,currentWorkCapacity:15};
 const investments=[{synthetic:true,id:'equipment',costOre:50000,additionalWorkBlocks:9,extraFixedOrePerPeriod:1000,expectedContributionOrePerBlock:3000,maxPaybackPeriods:4}];
 const cashFor=(openingCashOre=200000,events=[])=>({synthetic:true,businessId:'buyer',ok:true,minute:periods.at(-1).end,...replayOperatingCash({openingCashOre,operations:{cashReserveOre:20000}},events)});
 return {cyclePolicy,periods,policy,investments,cashFor};
}
const lifecycle=f=>businessLifecycleReview(f.periods,f.cyclePolicy,f.cashFor(),f.policy,f.investments);
test('9D-50J rising profitable business proposes affordable capacity investment',()=>{
 const f=lifecycleFixture(),r=lifecycle(f);
 assert.equal(r.action,'review-funded-investment');assert.equal(r.profits,3);assert.equal(r.availableInvestmentOre,130000);assert.equal(r.options[0].projectedIncrementOre,26000);assert.equal(r.options[0].paybackPeriods,2);assert.equal(r.investmentProposal.capacityAfter,24);
});
test('9D-50J authoritative cash commitments protect wages and freight from investment',()=>{
 const f=lifecycleFixture(),cash=f.cashFor(200000,[{minute:1,order:1,kind:'wage-reserve',amount:90000},{minute:2,order:1,kind:'freight-reserve',amount:20000,ref:'existing'}]);
 const r=businessLifecycleReview(f.periods,f.cyclePolicy,cash,f.policy,f.investments);
 assert.equal(r.commitmentsOre,110000);assert.equal(r.availableInvestmentOre,20000);assert.equal(r.investmentProposal,null);
});
test('9D-50J persistent losses prompt restructuring without dismissal or closure',()=>{
 const f=lifecycleFixture();f.periods[1].fixedExpenseOre=100000;f.periods[2].fixedExpenseOre=100000;
 const r=lifecycle(f);assert.equal(r.losses,2);assert.equal(r.action,'review-restructuring');assert.deepEqual(r.employmentChanges,[]);assert.equal(r.closureAuthorized,false);assert.equal(r.newBusinessAuthorized,false);
});
test('9D-50J overdue obligations override expansion plans',()=>{
 const f=lifecycleFixture();f.periods[2].closingArrearsOre=10000;
 const cash=f.cashFor(10000,[{minute:1,order:0,kind:'bill',amount:20000}]);
 const r=businessLifecycleReview(f.periods,f.cyclePolicy,cash,f.policy,f.investments);
 assert.equal(r.arrears,1);assert.equal(r.action,'protect-existing-obligations');assert.equal(r.investmentProposal,null);
 f.periods[1].closingArrearsOre=10000;assert.equal(businessLifecycleReview(f.periods,f.cyclePolicy,cash,f.policy,f.investments).action,'review-restructuring');
});
test('9D-50J expansion is rejected on capacity, demand or payback constraints',()=>{
 for(const change of [f=>f.investments[0].additionalWorkBlocks=13,f=>f.policy.currentWorkCapacity=24,f=>f.investments[0].maxPaybackPeriods=1]){
  const f=lifecycleFixture();change(f);assert.equal(lifecycle(f).investmentProposal,null);
 }
});
test('9D-50J inconsistent or stale cash evidence and duplicate investment rejected',()=>{
 const f=lifecycleFixture(),cash=f.cashFor();
 for(const invalid of [{...cash,minute:0},{...cash,availableOre:cash.balanceOre+1},{...cash,arrearsOre:1}]){
  assert.throws(()=>businessLifecycleReview(f.periods,f.cyclePolicy,invalid,f.policy,f.investments));
 }
 f.investments.push(f.investments[0]);assert.throws(()=>lifecycle(f));
});

import {enterpriseFormationReview} from '../js/Civication/ai/production-supply-planner.mjs';
import {initializeEconomy} from '../js/Civication/ai/household-economy.mjs';
function enterpriseFixture(){
 const ids=['founder-a','founder-b'],profiles=Object.fromEntries(ids.map(id=>[id,{economyPolicy:{foodReserveOre:200000,rentOre:800000,fixedOre:100000,aidDailyCapOre:0,work:null}}]));
 const s={synthetic:true,calendar:{version:1,minute:10080,agents:Object.fromEntries(ids.map((id,i)=>[id,{kind:'npc',balanceOre:i?1600000:2100000}])),places:{shop:{capacity:8,opening:[[0,10080]]},second:{capacity:4,opening:[[0,10080]]}},legs:[],bookings:[],catalog:{}},profiles,businessContracts:[],career:{actors:{'founder-a':{certificates:[{certificate:'retail-basic',minute:100}]},'founder-b':{certificates:[]}}}};
 initializeEconomy(s);
 const p={synthetic:true,businessId:'new-shop',placeId:'shop',founders:[{synthetic:true,actorId:ids[0],contributionOre:800000,accepted:true},{synthetic:true,actorId:ids[1],contributionOre:400000,accepted:true}],requiredCertificates:['retail-basic'],equipmentOre:300000,setupOre:100000,workingCapitalOre:800000,firstPayrollOre:300000,firstMaterialOre:250000,firstFixedOre:150000,observedDemandUnits:40,minimumDemandUnits:20,outputCapacityUnits:40};
 return {s,p};
}
test('9D-50K founding capital is sourced from reconciled household cash and equity is proportional',()=>{
 const {s,p}=enterpriseFixture(),before=JSON.stringify(s),r=enterpriseFormationReview(s,[p]),a=r.plans[0];
 assert.equal(a.eligible,true);assert.equal(a.capitalOre,1200000);assert.equal(a.openingCashProposalOre,800000);assert.equal(a.operatingNeedOre,700000);
 assert.equal(a.ownership[0].shareNumerator,800000);assert.equal(a.ownership[0].shareDenominator,1200000);assert.equal(r.remainingHeadroomOre['founder-a'],200000);assert.equal(r.remainingHeadroomOre['founder-b'],100000);
 assert.equal(a.capitalTransferProposals.reduce((n,x)=>n+x.amountOre,0),a.capitalOre);assert.equal(a.companyCreated,false);assert.equal(JSON.stringify(s),before);
});
test('9D-50K commitments and protected household costs constrain startup financing',()=>{
 const {s,p}=enterpriseFixture();s.calendar.legs.push({actorId:'founder-a',status:'pending',priceOre:250000});
 const r=enterpriseFormationReview(s,[p]);assert.equal(r.plans[0].constraints.funding,false);assert.equal(r.plans[0].capitalTransferProposals.length,0);
});
test('9D-50K founder funds cannot be allocated twice across competing ventures',()=>{
 const {s,p}=enterpriseFixture(),q={...p,businessId:'z-shop',placeId:'second'};
 const r=enterpriseFormationReview(s,[q,p]);assert.equal(r.plans[0].eligible,true);assert.equal(r.plans[1].constraints.funding,false);
 assert.deepEqual(enterpriseFormationReview(s,[p,q]),r);
});
test('9D-50K consent, certificate, market and operating budget each gate formation',()=>{
 const cases=[['consent',p=>p.founders[0].accepted=false],['competence',p=>p.requiredCertificates=['missing']],['demand',p=>p.observedDemandUnits=0],['capital',p=>p.workingCapitalOre=600000]];
 for(const [key,mutate] of cases){const {s,p}=enterpriseFixture();mutate(p);const a=enterpriseFormationReview(s,[p]).plans[0];assert.equal(a.constraints[key],false);assert.equal(a.eligible,false);}
});
test('9D-50K occupied premises and duplicate company IDs fail safely',()=>{
 const {s,p}=enterpriseFixture();s.businessContracts.push({businessId:'existing',placeId:'shop'});assert.equal(enterpriseFormationReview(s,[p]).plans[0].constraints.venue,false);
 assert.throws(()=>enterpriseFormationReview(s,[{...p,businessId:'existing'}]));assert.throws(()=>enterpriseFormationReview(s,[p,p]));
});
test('9D-50K unreconciled funds and future certificates cannot finance an enterprise',()=>{
 const {s,p}=enterpriseFixture();s.calendar.agents['founder-a'].balanceOre++;assert.throws(()=>enterpriseFormationReview(s,[p]));
 s.calendar.agents['founder-a'].balanceOre--;s.career.actors['founder-a'].certificates[0].minute=s.calendar.minute+1;assert.equal(enterpriseFormationReview(s,[p]).plans[0].constraints.competence,false);
});

import {reviewMarketPrice} from '../js/Civication/ai/market-price-review.mjs';
const priceEvidence={synthetic:true,businessId:'b',productId:'p',minute:1440,observed:true,priorSalesUnits:8,availableUnits:2,pendingProductionUnits:1,targetStockUnits:8};
const pricePolicy={synthetic:true,businessId:'b',productId:'p',currentPriceOre:18000,minPriceOre:10000,maxPriceOre:25000,unitCostOre:12000,unitsPerPack:1,stepBps:500};
test('9D-51D1 observed scarcity increases the next proposed pack price by at most five percent',()=>{
 assert.equal(reviewMarketPrice(priceEvidence,pricePolicy).proposedPriceOre,18900);
});
test('9D-51D1 surplus reduces price within bounds',()=>{
 assert.equal(reviewMarketPrice({...priceEvidence,availableUnits:20},pricePolicy).proposedPriceOre,17100);
});
test('9D-51D1 committed production reduces scarcity signal',()=>{
 assert.equal(reviewMarketPrice({...priceEvidence,pendingProductionUnits:6},pricePolicy).proposedPriceOre,18000);
});
test('9D-51D1 explicit pack cost floor protects cost coverage',()=>{
 assert.equal(reviewMarketPrice({...priceEvidence,availableUnits:20},{...pricePolicy,unitCostOre:17500}).proposedPriceOre,17500);
});
test('9D-51D1 infeasible cost floor produces no offer proposal',()=>{
 assert.equal(reviewMarketPrice(priceEvidence,{...pricePolicy,unitCostOre:20000}).proposedPriceOre,null);
});
test('9D-51D1 unobserved bootstrap does not trigger a speculative price change',()=>{
 assert.equal(reviewMarketPrice({...priceEvidence,observed:false},pricePolicy).proposedPriceOre,18000);
});
test('9D-51D1 no observed sales does not imply scarcity pricing',()=>{
 assert.equal(reviewMarketPrice({...priceEvidence,priorSalesUnits:0},pricePolicy).proposedPriceOre,18000);
});
test('9D-51D1 price review does not mutate source evidence or policy',()=>{
 const before=JSON.stringify([priceEvidence,pricePolicy]);const result=reviewMarketPrice(priceEvidence,pricePolicy);
 assert.equal(JSON.stringify([priceEvidence,pricePolicy]),before);
 assert.equal(result.changesExistingContracts,false);assert.equal(result.authority,'proposal-only');
});
test('9D-51D1 evidence and policy must describe the same product',()=>{
 assert.throws(()=>reviewMarketPrice(priceEvidence,{...pricePolicy,productId:'other'}));
});
test('9D-51D1 configured maximum limits scarcity increases',()=>{
 assert.equal(reviewMarketPrice(priceEvidence,{...pricePolicy,maxPriceOre:18100}).proposedPriceOre,18100);
});
