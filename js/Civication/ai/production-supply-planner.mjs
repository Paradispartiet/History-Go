import {retailPriceAt} from './calendar-engine.mjs';
import {reconcileEconomy} from './household-economy.mjs';

// 9D-50D: deterministic procurement proposals from a freight projection.
// No calendar reservation, ledger mutation or automatic second order for overdue stock.
export function planProductionSupply(projection,policy,offers,headroomOre){
 const nat=n=>Number.isSafeInteger(n)&&n>=0, pos=n=>nat(n)&&n>0;
 const id=x=>typeof x==='string'&&x.trim()===x&&x.length>0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=n=>{req(nat(n),'Unsafe procurement quantity or cost');return n};
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 const key=(b,p)=>JSON.stringify([b,p]);
 req(projection?.synthetic===true&&projection.authority==='proposal-only'&&nat(projection.throughMinute)&&Array.isArray(projection.availableStock)&&Array.isArray(projection.shipments),'Invalid freight projection');
 req(policy?.synthetic===true&&id(policy.businessId)&&pos(policy.targetBatches)&&Array.isArray(policy.inputs)&&policy.inputs.length>0&&Array.isArray(offers)&&headroomOre&&typeof headroomOre==='object','Invalid procurement policy');
 const business=policy.businessId,now=projection.throughMinute,stock=new Map(),cash=new Map(),seen=new Set(),shipmentIds=new Set(),offerIds=new Set(),inbound=new Map();
 for(const x of projection.availableStock){const k=key(x.businessId,x.productId);req(id(x.businessId)&&id(x.productId)&&nat(x.units)&&!stock.has(k),'Invalid stock projection');stock.set(k,x.units)}
 for(const [b,n] of Object.entries(headroomOre)){req(id(b)&&nat(n),'Invalid funding snapshot');cash.set(b,n)}
 req(cash.has(business),'Missing buyer funding');
 for(const s of projection.shipments){
  req(id(s.shipmentId)&&!shipmentIds.has(s.shipmentId)&&id(s.buyerId)&&id(s.productId)&&pos(s.units)&&['reserved','in-transit','delivered','cancelled'].includes(s.status),'Invalid shipment projection');shipmentIds.add(s.shipmentId);
  if(s.buyerId!==business||!['reserved','in-transit'].includes(s.status))continue;
  if(s.status==='in-transit')req(nat(s.expectedArrival),'Missing arrival evidence');
  const p=inbound.get(s.productId)??{units:0,overdueUnits:0};
  p.units=safe(p.units+s.units);
  if(s.status==='in-transit'&&s.expectedArrival<now)p.overdueUnits=safe(p.overdueUnits+s.units);
  inbound.set(s.productId,p);
 }
 for(const x of policy.inputs){req(id(x.productId)&&!seen.has(x.productId)&&pos(x.unitsPerBatch)&&nat(x.safetyStockUnits),'Invalid recipe or safety stock');seen.add(x.productId)}
 for(const o of offers){
  req(o?.synthetic===true&&id(o.offerId)&&!offerIds.has(o.offerId)&&id(o.supplierId)&&id(o.carrierId)&&id(o.productId)&&new Set([business,o.supplierId,o.carrierId]).size===3&&pos(o.unitPriceOre)&&pos(o.freightOre)&&nat(o.carrierReserveOre)&&pos(o.maxUnits)&&pos(o.leadMinutes)&&nat(o.validThroughMinute),'Invalid synthetic supplier offer');offerIds.add(o.offerId);
 }
 const materials=[],orders=[];
 let feasibleBatches=policy.targetBatches;
 for(const x of [...policy.inputs].sort((a,b)=>cmp(a.productId,b.productId))){
  const onHand=stock.get(key(business,x.productId))??0;
  const pending=inbound.get(x.productId)??{units:0,overdueUnits:0};
  const required=safe(policy.targetBatches*x.unitsPerBatch),target=safe(required+x.safetyStockUnits);
  const shortage=Math.max(0,required-onHand),orderUnits=Math.max(0,target-safe(onHand+pending.units));
  feasibleBatches=Math.min(feasibleBatches,Math.floor(onHand/x.unitsPerBatch));
  const row={productId:x.productId,onHand,required,target,shortage,pendingUnits:pending.units,overdueUnits:pending.overdueUnits,orderUnits,proposedUnits:0,reason:orderUnits?'no-feasible-offer':shortage?'awaiting-delivery':'sufficient'};
  if(orderUnits){
   const options=offers.filter(o=>o.productId===x.productId&&o.validThroughMinute>=now&&o.maxUnits>=orderUnits&&(stock.get(key(o.supplierId,x.productId))??0)>=orderUnits).map(o=>({...o,goodsOre:safe(o.unitPriceOre*orderUnits)})).map(o=>({...o,totalOre:safe(o.goodsOre+o.freightOre)})).sort((a,b)=>a.totalOre-b.totalOre||a.leadMinutes-b.leadMinutes||cmp(a.offerId,b.offerId));
   const chosen=options.find(o=>(cash.get(business)??0)>=o.totalOre&&cash.has(o.carrierId)&&cash.get(o.carrierId)>=o.carrierReserveOre);
   if(chosen){
    cash.set(business,cash.get(business)-chosen.totalOre);cash.set(chosen.carrierId,cash.get(chosen.carrierId)-chosen.carrierReserveOre);
    const k=key(chosen.supplierId,x.productId);stock.set(k,stock.get(k)-orderUnits);
    orders.push({offerId:chosen.offerId,buyerId:business,supplierId:chosen.supplierId,carrierId:chosen.carrierId,productId:x.productId,units:orderUnits,goodsOre:chosen.goodsOre,freightOre:chosen.freightOre,totalOre:chosen.totalOre,carrierReserveOre:chosen.carrierReserveOre,estimatedArrivalMinute:safe(now+chosen.leadMinutes)});
    row.proposedUnits=orderUnits;row.reason='purchase-proposed';
   }else if(options.length)row.reason='insufficient-funding';
  }
  materials.push(row);
 }
 return {synthetic:true,authority:'proposal-only',minute:now,businessId:business,targetBatches:policy.targetBatches,feasibleBatches,blockedBatches:policy.targetBatches-feasibleBatches,materials,orders,remainingHeadroomOre:Object.fromEntries(cash),overdueRisk:materials.some(x=>x.overdueUnits>0),okToProduceFullTarget:feasibleBatches===policy.targetBatches};
}

// 9D-50H: read-only production decision from demand, completed retail sales,
// usable materials, eligible work blocks and available payroll funding.
// The existing production planner remains responsible for purchasing proposals.
// No job, wage, product, or cash is created by this review.
export function productionCapacityReview(w,projection,policy,offers,headroomOre,finishedProduct,workBlocks){
 const nat=n=>Number.isSafeInteger(n)&&n>=0, pos=n=>nat(n)&&n>0;
 const id=x=>typeof x==='string'&&x.trim()===x&&x.length>0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=n=>{req(nat(n),'Unsafe production capacity');return n};
 req(w?.version===1&&!w.archive&&nat(w.minute)&&projection?.throughMinute===w.minute&&Array.isArray(w.legs)&&Array.isArray(w.bookings)&&policy?.synthetic===true&&id(policy.businessId)&&id(policy.outputEventId)&&pos(policy.outputUnitsPerBatch)&&pos(policy.windowDays)&&policy.windowDays<=90&&pos(policy.horizonDays)&&policy.horizonDays<=90&&nat(policy.baselineDailySales)&&nat(policy.finishedSafetyUnits)&&pos(policy.maxBatches)&&pos(policy.wageOrePerBatch)&&pos(policy.workMinutesPerBatch)&&pos(policy.retailPriceOrePerUnit)&&Array.isArray(workBlocks),'Invalid production review context');
 const product=w.catalog[policy.outputEventId];
 req(product?.businessProduct?.businessId===policy.businessId&&pos(product.businessProduct.units)&&nat(product.priceOre)&&product.priceOre===safe(policy.retailPriceOrePerUnit*product.businessProduct.units),'Invalid output catalog product');
 req(finishedProduct?.eventId===policy.outputEventId&&nat(finishedProduct.available)&&nat(finishedProduct.sold),'Invalid finished product review');
 const now=w.minute,window=policy.windowDays*1440,bookings=new Map(),seen=new Set();
 for(const b of w.bookings){req(id(b.id)&&!bookings.has(b.id),'Duplicate calendar booking');bookings.set(b.id,b);}
 let observedUnits=0,observations=0;
 for(const l of w.legs){
  if(l.type!=='event'||l.status!=='completed'||!l.bookingId.startsWith('["9d48-product",')||bookings.get(l.bookingId)?.eventId!==policy.outputEventId)continue;
  req(id(l.id)&&!seen.has(l.id)&&nat(l.end)&&l.end<=now&&l.priceOre===retailPriceAt(w,policy.outputEventId,JSON.parse(l.bookingId)[1]),'Invalid completed sales evidence');
  seen.add(l.id);
  if(l.end>now-window){observedUnits=safe(observedUnits+product.businessProduct.units);observations++;}
 }
 const dailyUnits=now>=window&&observations>0?Math.max(policy.baselineDailySales,Math.ceil(observedUnits/policy.windowDays)):policy.baselineDailySales;
 const demandUnits=safe(dailyUnits*policy.horizonDays),neededUnits=Math.max(0,safe(demandUnits+policy.finishedSafetyUnits)-finishedProduct.available);
 const requestedBatches=Math.ceil(neededUnits/policy.outputUnitsPerBatch),targetBatches=Math.min(policy.maxBatches,requestedBatches);
 const workers=new Set(),eligible=[];
 const horizonEnd=safe(now+policy.horizonDays*1440);
 for(const b of workBlocks){
  req(b?.synthetic===true&&id(b.actorId)&&id(b.eventId)&&nat(b.start)&&nat(b.end)&&b.end-b.start===policy.workMinutesPerBatch&&b.start>=now&&b.end<=horizonEnd,'Invalid production work block');
  const a=w.agents[b.actorId],e=w.catalog[b.eventId],key=JSON.stringify([b.actorId,b.start,b.end]);
  req(!workers.has(key),'Duplicate production work block');workers.add(key);
  req(a?.kind==='npc'&&e?.businessEmployment?.businessId===policy.businessId&&e.businessEmployment.production?.eventId===policy.outputEventId&&e.businessEmployment.production.units===policy.outputUnitsPerBatch&&e.durationMinutes===policy.workMinutesPerBatch&&e.businessEmployment.wageOrePerHour>0&&Math.floor(e.businessEmployment.wageOrePerHour*e.durationMinutes/60)===policy.wageOrePerBatch,'Invalid production employment evidence');
  if(a.placeId!==e.placeId||w.legs.some(l=>l.actorId===b.actorId&&['pending','active'].includes(l.status)))continue;
  eligible.push(b);
 }
 const chosen=[];
 for(const b of eligible.sort((a,b)=>a.start-b.start||a.end-b.end||(a.actorId<b.actorId?-1:a.actorId>b.actorId?1:0))){
  if(chosen.some(x=>x.actorId===b.actorId&&x.start<b.end&&b.start<x.end))continue;
  const e=w.catalog[b.eventId],place=w.places[e.placeId];
  if(!place||!nat(place.capacity)||place.capacity===0||!Array.isArray(place.opening))continue;
  let open=true;for(let m=b.start;m<b.end;m++)if(!place.opening.some(([a,z])=>a<=m%10080&&m%10080<z)){open=false;break}
  if(!open)continue;
  const overlapping=chosen.filter(x=>w.catalog[x.eventId].placeId===e.placeId&&x.start<b.end&&b.start<x.end);
  const booked=w.bookings.filter(x=>x.placeId===e.placeId&&x.status!=='cancelled'&&x.start<b.end&&b.start<x.end);
  const times=[b.start,...overlapping.map(x=>Math.max(b.start,x.start)),...booked.map(x=>Math.max(b.start,x.start))];
  if(times.some(t=>1+overlapping.filter(x=>x.start<=t&&t<x.end).length+booked.filter(x=>x.start<=t&&t<x.end).reduce((n,x)=>n+x.members.length,0)>place.capacity))continue;
  chosen.push(b);
 }
 req(headroomOre&&Object.hasOwn(headroomOre,policy.businessId)&&nat(headroomOre[policy.businessId]),'Missing production funding');
 const laborBatches=chosen.length,affordableBatches=Math.floor(headroomOre[policy.businessId]/policy.wageOrePerBatch);
 // Protect the intended payroll before generating additional purchase proposals.
 const payrollTarget=Math.min(targetBatches,laborBatches,affordableBatches);
 const protectedPayrollOre=safe(payrollTarget*policy.wageOrePerBatch);
 const procurementHeadroom={...headroomOre,[policy.businessId]:headroomOre[policy.businessId]-protectedPayrollOre};
 const supply=targetBatches?planProductionSupply(projection,{...policy,targetBatches},offers,procurementHeadroom):null;
 const materialBatches=supply?.feasibleBatches??0,plannedBatches=Math.min(payrollTarget,materialBatches);
 const blockedBatches=targetBatches-plannedBatches,outputUnits=safe(plannedBatches*policy.outputUnitsPerBatch);
 return {synthetic:true,authority:'proposal-only',minute:now,businessId:policy.businessId,observedUnits,observations,dailyUnits,demandUnits,neededUnits,requestedBatches,targetBatches,materialBatches,laborBatches,affordableBatches,plannedBatches,blockedBatches,outputUnits,protectedPayrollOre,plannedWageOre:safe(plannedBatches*policy.wageOrePerBatch),potentialSalesGapOre:safe(Math.max(0,demandUnits-finishedProduct.available-outputUnits)*policy.retailPriceOrePerUnit),constraints:{materials:materialBatches<targetBatches,labor:laborBatches<targetBatches,funding:affordableBatches<targetBatches,capacity:requestedBatches>targetBatches},proposedWork:chosen.slice(0,plannedBatches).map(b=>({...b})),supply};
}

// 9D-50I: closed accounting periods only. Economic recommendation, not an
// employment action or a new financial ledger. Inventory uses acquisition cost.
export function businessCycleReview(periods,policy){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=n=>{req(Number.isSafeInteger(n),'Unsafe cycle amount');return n};
 req(Array.isArray(periods)&&periods.length>0&&policy?.synthetic===true&&nat(policy.periodMinutes)&&policy.periodMinutes>0&&nat(policy.minimumPeriods)&&policy.minimumPeriods>=2&&nat(policy.stockCoverPeriods)&&policy.stockCoverPeriods>0&&nat(policy.holdingCostOrePerUnitPeriod)&&nat(policy.maxWorkBlocks)&&policy.maxWorkBlocks>0&&nat(policy.outputUnitsPerBlock)&&policy.outputUnitsPerBlock>0,'Invalid cycle policy');
 let previous=null;const rows=[];
 for(const p of periods){
  req(p?.synthetic===true&&p.closed===true&&p.businessId===policy.businessId&&typeof p.businessId==='string'&&p.businessId.length>0&&nat(p.start)&&nat(p.end)&&p.end-p.start===policy.periodMinutes&&(!previous||previous.end===p.start&&previous.closingUnits===p.openingUnits)&&['openingUnits','producedUnits','soldUnits','closingUnits','salesOre','costOfGoodsSoldOre','fixedExpenseOre','otherExpenseOre','workedBlocks'].every(k=>nat(p[k])),'Invalid or discontinuous accounting period');
  req(safe(p.openingUnits+p.producedUnits-p.soldUnits)===p.closingUnits,'Inventory not reconciled');
  req(p.producedUnits===safe(p.workedBlocks*policy.outputUnitsPerBlock),'Production and work mismatch');
  const holdingCostOre=safe(p.closingUnits*policy.holdingCostOrePerUnitPeriod);
  // costOfGoodsSoldOre includes production wages and materials attributable to sold goods.
  // Holding cost is a separate hypothetical management charge, not a booked cash expense.
  const operatingResultOre=safe(p.salesOre-p.costOfGoodsSoldOre-p.fixedExpenseOre-p.otherExpenseOre);
  rows.push({...p,holdingCostOre,operatingResultOre,adjustedResultOre:safe(operatingResultOre-holdingCostOre)});
  previous=p;
 }
 const recent=rows.slice(-policy.minimumPeriods),last=rows.at(-1),enough=rows.length>=policy.minimumPeriods;
 const averageSalesUnits=Math.ceil(recent.reduce((n,p)=>safe(n+p.soldUnits),0)/recent.length);
 const desiredStockUnits=safe(averageSalesUnits*policy.stockCoverPeriods);
 const desiredProductionUnits=Math.max(0,safe(averageSalesUnits+desiredStockUnits-last.closingUnits));
 const recommendedBlocks=Math.min(policy.maxWorkBlocks,Math.ceil(desiredProductionUnits/policy.outputUnitsPerBlock));
 const trend=!enough?'insufficient-history':last.soldUnits<recent[0].soldUnits?'falling':last.soldUnits>recent[0].soldUnits?'rising':'stable';
 const action=!enough?'observe':recommendedBlocks<last.workedBlocks?'reduce-planned-blocks':recommendedBlocks>last.workedBlocks?'review-additional-blocks':'maintain-planned-blocks';
 return {synthetic:true,authority:'proposal-only',businessId:policy.businessId,periods:rows,trend,averageSalesUnits,desiredStockUnits,recommendedBlocks,action,employmentChanges:[],totalOperatingResultOre:rows.reduce((n,p)=>safe(n+p.operatingResultOre),0),totalHoldingEstimateOre:rows.reduce((n,p)=>safe(n+p.holdingCostOre),0)};
}

// 9D-50J: business lifecycle advice from closed periods and the existing
// operating-cash reducer's review. Investment is an explicitly funded
// proposal; no new company, bankruptcy, dismissal or ledger debit occurs.
export function businessLifecycleReview(periods,cyclePolicy,cash,policy,investments=[]){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const pos=n=>nat(n)&&n>0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=n=>{req(Number.isSafeInteger(n),'Unsafe lifecycle amount');return n};
 const cycle=businessCycleReview(periods,cyclePolicy),last=cycle.periods.at(-1);
 req(policy?.synthetic===true&&policy.businessId===cycle.businessId&&pos(policy.lossPeriods)&&pos(policy.arrearsPeriods)&&pos(policy.minimumExpansionPeriods)&&nat(policy.protectedOperatingOre)&&nat(policy.currentWorkCapacity)&&policy.currentWorkCapacity<=cyclePolicy.maxWorkBlocks&&Array.isArray(investments),'Invalid lifecycle policy');
 req(cash?.synthetic===true&&cash.businessId===cycle.businessId&&cash.ok===true&&cash.minute===last.end&&['balanceOre','availableOre','arrearsOre','reservedPayoutOre','reservedWageOre','materialReservedOre','freightReservedOre'].every(k=>nat(cash[k])),'Missing current reconciled cash review');
 const commitmentsOre=safe(cash.reservedPayoutOre+cash.reservedWageOre+cash.materialReservedOre+cash.freightReservedOre);
 req(safe(cash.availableOre+commitmentsOre)<=cash.balanceOre&&!(cash.arrearsOre>0&&cash.availableOre>0),'Cash review contradicts commitments');
 // Only completed periods with explicit arrears snapshots qualify as evidence
 // of persistence. Current liquidity is separately checked.
 let losses=0,arrears=0,profits=0;
 for(let i=cycle.periods.length-1;i>=0&&cycle.periods[i].operatingResultOre<0;i--)losses++;
 for(let i=cycle.periods.length-1;i>=0&&cycle.periods[i].operatingResultOre>0;i--)profits++;
 for(const p of cycle.periods)req(nat(p.closingArrearsOre),'Missing period closing arrears');
 req(last.closingArrearsOre===cash.arrearsOre,'Closing arrears mismatch');
 for(let i=cycle.periods.length-1;i>=0&&cycle.periods[i].closingArrearsOre>0;i--)arrears++;
 const availableInvestmentOre=Math.max(0,cash.availableOre-policy.protectedOperatingOre);
 const seen=new Set(),options=[];
 for(const x of investments){
  req(x?.synthetic===true&&typeof x.id==='string'&&x.id.length>0&&!seen.has(x.id)&&pos(x.costOre)&&pos(x.additionalWorkBlocks)&&nat(x.extraFixedOrePerPeriod)&&pos(x.expectedContributionOrePerBlock)&&pos(x.maxPaybackPeriods),'Invalid investment offer');
  seen.add(x.id);
  const newCapacity=safe(policy.currentWorkCapacity+x.additionalWorkBlocks);
  const usableBlocks=Math.min(x.additionalWorkBlocks,Math.max(0,cycle.recommendedBlocks-policy.currentWorkCapacity));
  const projectedIncrementOre=safe(usableBlocks*x.expectedContributionOrePerBlock-x.extraFixedOrePerPeriod);
  const paybackPeriods=projectedIncrementOre>0?Math.ceil(x.costOre/projectedIncrementOre):null;
  const eligible=profits>=policy.minimumExpansionPeriods&&cycle.trend==='rising'&&cash.arrearsOre===0&&newCapacity<=cyclePolicy.maxWorkBlocks&&x.costOre<=availableInvestmentOre&&paybackPeriods!==null&&paybackPeriods<=x.maxPaybackPeriods;
  options.push({id:x.id,costOre:x.costOre,newCapacity,usableBlocks,projectedIncrementOre,paybackPeriods,eligible});
 }
 options.sort((a,b)=>a.costOre-b.costOre||(a.id<b.id?-1:a.id>b.id?1:0));
 const best=options.filter(x=>x.eligible).sort((a,b)=>a.paybackPeriods-b.paybackPeriods||a.costOre-b.costOre||(a.id<b.id?-1:a.id>b.id?1:0))[0]??null;
 const persistent=losses>=policy.lossPeriods||arrears>=policy.arrearsPeriods;
 const action=persistent?'review-restructuring':cash.arrearsOre>0?'protect-existing-obligations':best?'review-funded-investment':cycle.action==='reduce-planned-blocks'?'reduce-uncommitted-production':'continue-monitoring';
 const proposal=action==='review-funded-investment'?{investmentId:best.id,amountOre:best.costOre,capacityAfter:best.newCapacity}:null;
 return {synthetic:true,authority:'proposal-only',businessId:cycle.businessId,minute:last.end,losses,arrears,profits,commitmentsOre,availableInvestmentOre,action,options,investmentProposal:proposal,employmentChanges:[],closureAuthorized:false,newBusinessAuthorized:false,cycle};
}

// 9D-50K: founder financing proposal using existing personal reconciliation.
// No debit, new company account, job or ownership is committed in this review.
// Cash contributions buy equity; unpaid wages and future credit are not cash.
export function enterpriseFormationReview(s,plans){
 const nat=n=>Number.isSafeInteger(n)&&n>=0, pos=n=>nat(n)&&n>0;
 const id=x=>typeof x==='string'&&x.trim()===x&&x.length>0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=n=>{req(nat(n),'Unsafe formation amount');return n};
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 req(s?.synthetic===true&&s.calendar?.version===1&&!s.calendar.archive&&nat(s.calendar.minute)&&s.economy?.version===1&&Array.isArray(s.businessContracts)&&Array.isArray(plans),'Invalid enterprise formation context');
 const now=s.calendar.minute,used=new Set(s.businessContracts.map(b=>b.businessId)),seenPlans=new Set(),usedVenues=new Set(s.businessContracts.map(b=>b.placeId)),headroom=new Map(),founders=new Map(),rows=[];
 for(const p of plans){
  req(p?.synthetic===true&&id(p.businessId)&&!used.has(p.businessId)&&!seenPlans.has(p.businessId)&&id(p.placeId)&&Object.hasOwn(s.calendar.places,p.placeId)&&Array.isArray(p.founders)&&p.founders.length>0&&Array.isArray(p.requiredCertificates)&&new Set(p.requiredCertificates).size===p.requiredCertificates.length&&p.requiredCertificates.every(id)&&pos(p.equipmentOre)&&nat(p.setupOre)&&pos(p.workingCapitalOre)&&nat(p.firstPayrollOre)&&nat(p.firstMaterialOre)&&nat(p.firstFixedOre)&&nat(p.observedDemandUnits)&&pos(p.minimumDemandUnits)&&pos(p.outputCapacityUnits),'Invalid enterprise plan');
  seenPlans.add(p.businessId);
  const fids=new Set();
  for(const f of p.founders){
   req(f?.synthetic===true&&id(f.actorId)&&!fids.has(f.actorId)&&pos(f.contributionOre)&&typeof f.accepted==='boolean','Invalid founder commitment');fids.add(f.actorId);
   if(founders.has(f.actorId))continue;
   const a=Object.hasOwn(s.calendar.agents,f.actorId)?s.calendar.agents[f.actorId]:null;
   const l=Object.hasOwn(s.economy.accounts,f.actorId)?s.economy.accounts[f.actorId]:null,p=s.profiles[f.actorId]?.economyPolicy;
   req(a?.kind==='npc'&&l&&p&&['foodReserveOre','rentOre','fixedOre'].every(k=>nat(p[k]))&&nat(l.arrearsOre)&&nat(a.balanceOre)&&reconcileEconomy(s,f.actorId)?.ok,'Unreconciled or ineligible founder');
   const pending=s.calendar.legs.filter(q=>q.actorId===f.actorId&&q.status==='pending').reduce((n,q)=>safe(n+safe(q.priceOre)),0);
   const receivedToday=l.entries.filter(e=>e.kind==='family-gift-received'&&e.minute>=Math.floor(now/1440)*1440).reduce((n,e)=>safe(n+safe(e.amountOre)),0);
   const protectedOre=safe(pending+p.foodReserveOre+p.rentOre+p.fixedOre+l.arrearsOre+receivedToday);
   const availableOre=Math.max(0,a.balanceOre-protectedOre);
   headroom.set(f.actorId,availableOre);
   founders.set(f.actorId,{actorId:f.actorId,balanceOre:a.balanceOre,protectedOre,availableOre});
  }
 }
 for(const p of [...plans].sort((a,b)=>cmp(a.businessId,b.businessId))){
  const owners=[...p.founders].sort((a,b)=>cmp(a.actorId,b.actorId));
  const capitalOre=owners.reduce((n,f)=>safe(n+f.contributionOre),0);
  const operatingNeedOre=safe(p.firstPayrollOre+p.firstMaterialOre+p.firstFixedOre);
  const openingCostOre=safe(p.equipmentOre+p.setupOre),requiredCapitalOre=safe(openingCostOre+p.workingCapitalOre);
  const certified=p.requiredCertificates.every(c=>owners.some(f=>s.career?.actors?.[f.actorId]?.certificates?.some(x=>x.certificate===c&&nat(x.minute)&&x.minute<=now)));
  const venue=s.calendar.places[p.placeId];
  const venueAvailable=!usedVenues.has(p.placeId)&&pos(venue.capacity)&&Array.isArray(venue.opening)&&venue.opening.some(x=>Array.isArray(x)&&nat(x[0])&&nat(x[1])&&x[1]>x[0]);
  const constraints={consent:owners.every(f=>f.accepted),funding:owners.every(f=>headroom.get(f.actorId)>=f.contributionOre),capital:capitalOre>=requiredCapitalOre&&p.workingCapitalOre>=operatingNeedOre,competence:certified,venue:venueAvailable,demand:p.observedDemandUnits>=p.minimumDemandUnits&&p.outputCapacityUnits>=p.minimumDemandUnits};
  const eligible=Object.values(constraints).every(Boolean);
  const ownership=owners.map(f=>({actorId:f.actorId,contributionOre:f.contributionOre,shareNumerator:f.contributionOre,shareDenominator:capitalOre}));
  if(eligible){
   usedVenues.add(p.placeId);
   for(const f of owners)headroom.set(f.actorId,headroom.get(f.actorId)-f.contributionOre);
  }
  rows.push({businessId:p.businessId,placeId:p.placeId,eligible,constraints,capitalOre,requiredCapitalOre,openingCostOre,operatingNeedOre,openingCashProposalOre:eligible?capitalOre-openingCostOre:0,ownership,capitalTransferProposals:eligible?owners.map(f=>({ref:JSON.stringify(['9d50-founder',p.businessId,f.actorId]),actorId:f.actorId,businessId:p.businessId,amountOre:f.contributionOre,minute:now})):[],companyCreated:false});
 }
 return {synthetic:true,authority:'proposal-only',minute:now,founders:[...founders.values()].sort((a,b)=>cmp(a.actorId,b.actorId)),plans:rows,remainingHeadroomOre:Object.fromEntries([...headroom].sort(([a],[b])=>cmp(a,b)))};
}
