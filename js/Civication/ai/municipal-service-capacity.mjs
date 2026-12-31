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

// 9D-83C12: independent cash-flow forecast; no actual appropriation or ledger entry.
export function forecastMunicipalBudget(input){
 const {startMinute,days,openingAvailableOre,minimumReserveOre,protectedAssistanceOre=0,weeklyWageTaxOre,weeklyBusinessTaxOre,dailyAssistanceOre,weeklyEducationOre,weeklyPayrollOre,weeklyMaintenanceOre,investments=[],limits}=input;
 const int=(n,min=0,max=1000000000000)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 if(!int(startMinute,0,1000000000)||!int(days,1,365)||![openingAvailableOre,minimumReserveOre,protectedAssistanceOre,weeklyWageTaxOre,weeklyBusinessTaxOre,dailyAssistanceOre,weeklyEducationOre,weeklyPayrollOre,weeklyMaintenanceOre].every(n=>int(n))||!Array.isArray(investments)||investments.length>365||!limits||!['assistance','education','payroll','capital'].every(k=>int(limits[k])))throw Error('Invalid municipal budget forecast');
 const ids=new Set();
 for(const x of investments){if(typeof x?.id!=='string'||!x.id||ids.has(x.id)||!int(x.day,1,365)||!int(x.costOre,1))throw Error('Invalid forecast investment');ids.add(x.id);}
 let cash=openingAvailableOre,protectedOre=protectedAssistanceOre;
 const income={wageTax:0,businessTax:0},paid={assistance:0,education:0,payroll:0,maintenance:0,capital:0},unfunded={...paid},remaining={...limits},rows=[],capitalQueue=[];
 const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
 const pay=(kind,requested,bucket)=>{
  const floor=kind==='assistance'?minimumReserveOre:minimumReserveOre+protectedOre;
  const available=Math.max(0,cash-floor),cap=Math.min(available,remaining[bucket]);
  // All-or-nothing appropriations: no invented partial salary or grant payments.
  const amount=requested<=cap?requested:0;
  cash-=amount;remaining[bucket]-=amount;paid[kind]+=amount;unfunded[kind]+=requested-amount;
  if(kind==='assistance')protectedOre=Math.max(0,protectedOre-amount);
  return amount;
 };
 for(let day=1;day<=days;day++){
  const minute=startMinute+day*1440,weekly=Math.floor(minute/10080)>Math.floor((minute-1440)/10080);
  if(weekly){cash+=weeklyWageTaxOre+weeklyBusinessTaxOre;income.wageTax+=weeklyWageTaxOre;income.businessTax+=weeklyBusinessTaxOre;}
  pay('assistance',dailyAssistanceOre,'assistance');
  if(weekly){pay('education',weeklyEducationOre,'education');pay('payroll',weeklyPayrollOre,'payroll');pay('maintenance',weeklyMaintenanceOre,'payroll');}
  for(const x of investments.filter(x=>x.day===day).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0))capitalQueue.push({id:x.id,day,costOre:x.costOre,funded:pay('capital',x.costOre,'capital')===x.costOre});
  if(cash<0||cash!==openingAvailableOre+sum(income)-sum(paid)||Object.values(remaining).some(n=>n<0))throw Error('Unbalanced forecast treasury');
  rows.push({day,minute,cashOre:cash,protectedAssistanceOre:protectedOre,headroomOre:Math.max(0,cash-minimumReserveOre-protectedOre),incomeOre:sum(income),paidOre:sum(paid),unfundedOre:sum(unfunded)});
 }
 return {synthetic:true,authority:'read-only',days,openingAvailableOre,closingAvailableOre:cash,income,paid,unfunded,remaining,capitalQueue,rows,reconciled:true};
}

// 9D-83C13: compare explicitly hypothetical policies on the SAME tax bases
// and service requests. No appropriation, tax assessment or political choice.
export function compareMunicipalBudgetPolicies(input){
 const {synthetic,accepted,startMinute,openingAvailableOre,minimumReserveOre,protectedAssistanceOre=0,weeklyHouseholds,weeklyBusinesses,policies,authorizationEnvelopeOre,dailyAssistanceOre,weeklyEducationOre,weeklyPayrollOre,weeklyMaintenanceOre,investments=[]}=input;
 const int=(n,min=0,max=1000000000000)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 const id=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
 const buckets=['assistance','education','payroll','capital'];
 const sum=values=>values.reduce((a,b)=>{if(!Number.isSafeInteger(a+b))throw Error('Unsafe municipal policy total');return a+b;},0);
 const uniqueRows=(rows,check)=>Array.isArray(rows)&&rows.length<=10000&&rows.every(r=>id(r?.id)&&check(r))&&new Set(rows.map(r=>r.id)).size===rows.length;
 if(synthetic!==true||accepted!==true||!int(authorizationEnvelopeOre)||!uniqueRows(weeklyHouseholds,r=>int(r.grossWageOre))||!uniqueRows(weeklyBusinesses,r=>int(r.profitOre,-1000000000000)&&int(r.taxCashHeadroomOre))||!Array.isArray(policies)||policies.length<2||policies.length>12||!uniqueRows(policies,()=>true))throw Error('Invalid municipal policy comparison');
 const knownBusinessIds=new Set(weeklyBusinesses.map(b=>b.id));
 const rate=n=>int(n,0,10000);
 const tax=(gross,brackets)=>Number(brackets.reduce((n,b,i)=>{
  const portion=Math.max(0,Math.min(gross,brackets[i+1]?.fromOre??gross)-b.fromOre);
  return n+BigInt(portion)*BigInt(b.rateBps);
 },0n)/10000n);
 const out=policies.map(p=>{
  const b=p.weeklyTaxBrackets;
  if(!rate(p.wageTaxBps)||!rate(p.businessTaxBps)||b!==undefined&&(!Array.isArray(b)||!b.length||b.length>20||p.wageTaxBps!==0||b[0]?.fromOre!==0||b.some((r,i)=>!int(r?.fromOre)||!rate(r.rateBps)||i>0&&(r.fromOre<=b[i-1].fromOre||r.rateBps<b[i-1].rateBps)))||!Array.isArray(p.taxableBusinessIds)||new Set(p.taxableBusinessIds).size!==p.taxableBusinessIds.length||p.taxableBusinessIds.some(x=>!knownBusinessIds.has(x))||p.businessTaxBps>0&&!p.taxableBusinessIds.length)throw Error('Invalid scenario tax policy');
  if(!p.limits||!buckets.every(k=>int(p.limits[k]))||Object.keys(p.limits).length!==buckets.length||sum(buckets.map(k=>p.limits[k]))>authorizationEnvelopeOre||p.limits.assistance<protectedAssistanceOre)throw Error('Invalid scenario spending authorization');
  const brackets=b??[{fromOre:0,rateBps:p.wageTaxBps}],taxed=new Set(p.taxableBusinessIds);
  const households=weeklyHouseholds.map(h=>{const taxOre=tax(h.grossWageOre,brackets);return {id:h.id,grossWageOre:h.grossWageOre,taxOre,netWageOre:h.grossWageOre-taxOre};});
  const businesses=weeklyBusinesses.map(h=>{const assessedOre=taxed.has(h.id)?tax(Math.max(0,h.profitOre),[{fromOre:0,rateBps:p.businessTaxBps}]):0;const paidOre=Math.min(assessedOre,h.taxCashHeadroomOre);return {id:h.id,profitOre:h.profitOre,taxCashHeadroomOre:h.taxCashHeadroomOre,assessedOre,paidOre,uncollectedOre:assessedOre-paidOre};});
  const weeklyWageTaxOre=sum(households.map(h=>h.taxOre)),weeklyBusinessTaxOre=sum(businesses.map(h=>h.paidOre));
  const forecast={startMinute,openingAvailableOre,minimumReserveOre,protectedAssistanceOre,weeklyWageTaxOre,weeklyBusinessTaxOre,dailyAssistanceOre,weeklyEducationOre,weeklyPayrollOre,weeklyMaintenanceOre,investments,limits:{...p.limits}};
  return {id:p.id,wageTaxBps:p.wageTaxBps,weeklyTaxBrackets:brackets.map(r=>({...r})),businessTaxBps:p.businessTaxBps,taxableBusinessIds:[...p.taxableBusinessIds],limits:{...p.limits},weeklyTax:{wageOre:weeklyWageTaxOre,businessAssessedOre:sum(businesses.map(h=>h.assessedOre)),businessCollectedOre:weeklyBusinessTaxOre,businessUncollectedOre:sum(businesses.map(h=>h.uncollectedOre)),households,businesses},horizons:[7,30,365].map(days=>forecastMunicipalBudget({...forecast,days}))};
 });
 const baseline=out[0];
 for(const p of out)p.comparedWithBaseline=p.horizons.map((h,i)=>{
  const a=baseline.horizons[i],delta=(x,y)=>Object.fromEntries(Object.keys(x).map(k=>[k,x[k]-y[k]]));
  return {days:h.days,closingCashDeltaOre:h.closingAvailableOre-a.closingAvailableOre,incomeDeltaOre:delta(h.income,a.income),paidDeltaOre:delta(h.paid,a.paid),unfundedDeltaOre:delta(h.unfunded,a.unfunded)};
 });
 return {synthetic:true,authority:'read-only',baselineId:baseline.id,authorizationEnvelopeOre,policies:out,scope:'Constant explicitly supplied weekly taxable wages and incremental business results; assumed cash-limited weekly business collections, not cumulative business tax replay or actual future tax assessments. All scenarios face identical spending requests and fixed reserves. Proposed authorizations are hypothetical; no ledger, employment, demand or production changes.'};
}
