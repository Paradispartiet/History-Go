// Shared authoritative operating-cash reducer; freight events are opt-in.
export function replayOperatingCash(h,events){
 const int=n=>Number.isSafeInteger(n)&&n>=0;
 const q=h.operations;
 if(!q||!int(h.openingCashOre)||!int(q.cashReserveOre)||!Array.isArray(events))throw Error('Invalid operating account');
 let receiptsOre=0,payoutOre=0,reservedPayoutOre=0,acquired=0,reservedWageOre=0,earnedWageOre=0,paidWageOre=0,materialReservedOre=0,materialPaidOre=0,wholesaleReceiptsOre=0,consumedUnits=0;
 let freightReservedOre=0,freightPaidOre=0,freightReceivedOre=0;
 const freightRefs=new Map(),freightCredits=new Set(),capitalRefs=new Set(),dividendRefs=new Set();
 let contributedCapitalOre=0,dividendsPaidOre=0,loanPrincipalOre=0,loanInterestPaidOre=0,loanPrincipalPaidOre=0,loanReceivedOre=0;
 const loanRefs=new Map(),loanPayments=new Set();
 let loanWrittenOffOre=0,billsWrittenOffOre=0,liquidated=false,estateReceiptsOre=0;
 const estateRefs=new Set();
 let businessTaxPaidOre=0,businessTaxTargetOre=0;const taxWeeks=new Set();
 let educationGrantOre=0,educationTuitionOre=0,educationExpenseOre=0,formationCostOre=0,trainingExpenseOre=0,equipmentInvestmentOre=0,depreciationOre=0,maintenanceExpenseOre=0;
 const maintenanceRefs=new Set();
 const equipmentValues=new Map();
 const trainingRefs=new Set(),educationRefs=new Set(),tuitionRefs=new Set(),grantRefs=new Set();
 events=[...events].sort((a,b)=>a.minute-b.minute||a.order-b.order);
 let balanceOre=h.openingCashOre,assessedOre=0,paidOre=0,arrearsOre=0;
 for(const e of events){
  if(liquidated)throw Error('Operating event after liquidation');
  if(e.kind==='receipt'||e.kind==='wholesale-receipt'){balanceOre+=e.amount;receiptsOre+=e.amount;if(e.kind==='wholesale-receipt')wholesaleReceiptsOre+=e.amount;}
  else if(e.kind==='reserve'||e.kind==='wage-reserve'||e.kind==='material-reserve'){if(e.amount>balanceOre-reservedPayoutOre-reservedWageOre-materialReservedOre-freightReservedOre-arrearsOre-q.cashReserveOre)throw Error('Unfunded business commitment');if(e.kind==='reserve')reservedPayoutOre+=e.amount;else if(e.kind==='wage-reserve')reservedWageOre+=e.amount;else materialReservedOre+=e.amount;continue;}
  else if(e.kind==='freight-reserve'){
   if(!int(e.amount)||e.amount===0||typeof e.ref!=='string'||freightRefs.has(e.ref)||e.amount>balanceOre-reservedPayoutOre-reservedWageOre-materialReservedOre-freightReservedOre-arrearsOre-q.cashReserveOre)throw Error('Unfunded or duplicate freight commitment');
   freightRefs.set(e.ref,e.amount);freightReservedOre+=e.amount;
   if(!int(freightReservedOre))throw Error('Unsafe freight reservation');
   continue;
  }
  else if(e.kind==='freight-debit'||e.kind==='freight-release'){
   const remaining=freightRefs.get(e.ref);
   if(!int(e.amount)||e.amount===0||!int(remaining)||remaining<e.amount)throw Error('Unfunded or duplicate freight settlement');
   freightRefs.set(e.ref,remaining-e.amount);freightReservedOre-=e.amount;
   if(e.kind==='freight-debit'){balanceOre-=e.amount;freightPaidOre+=e.amount;}
  }
  else if(e.kind==='freight-credit'){
   if(!int(e.amount)||e.amount===0||typeof e.ref!=='string'||freightCredits.has(e.ref))throw Error('Invalid or duplicate freight receipt');
   freightCredits.add(e.ref);balanceOre+=e.amount;freightReceivedOre+=e.amount;
  }
  else if(e.kind==='capital-credit'){
   if(!int(e.amount)||e.amount===0||typeof e.ref!=='string'||capitalRefs.has(e.ref))throw Error('Invalid or duplicate capital contribution');
   capitalRefs.add(e.ref);balanceOre+=e.amount;contributedCapitalOre+=e.amount;
   if(!int(contributedCapitalOre))throw Error('Unsafe contributed capital');
  }
  else if(e.kind==='business-loan-credit'){
   if(!int(e.amount)||!e.amount||typeof e.ref!=='string'||loanRefs.has(e.ref))throw Error('Invalid business loan credit');
   loanRefs.set(e.ref,e.amount);balanceOre+=e.amount;loanPrincipalOre+=e.amount;loanReceivedOre+=e.amount;
  }
  else if(e.kind==='business-loan-debit'){
   const remaining=loanRefs.get(e.loanRef),free=balanceOre-reservedPayoutOre-reservedWageOre-materialReservedOre-freightReservedOre-arrearsOre-q.cashReserveOre;
   if(!int(remaining)||!int(e.principalOre)||!e.principalOre||e.principalOre>remaining||!int(e.interestOre)||!int(e.amount)||e.amount!==e.principalOre+e.interestOre||typeof e.ref!=='string'||loanPayments.has(e.ref)||e.amount>free)throw Error('Unfunded or duplicate business loan repayment');
   loanPayments.add(e.ref);loanRefs.set(e.loanRef,remaining-e.principalOre);balanceOre-=e.amount;loanPrincipalOre-=e.principalOre;loanPrincipalPaidOre+=e.principalOre;loanInterestPaidOre+=e.interestOre;
  }
  else if(e.kind==='formation-cost'){
   if(formationCostOre||!int(e.amount)||!e.amount||e.amount>balanceOre||!capitalRefs.size)throw Error('Unfunded formation expense');
   formationCostOre=e.amount;balanceOre-=e.amount;
  }
  else if(e.kind==='education-grant-receipt'){
   if(!int(e.amount)||!e.amount||typeof e.ref!=='string'||!educationRefs.has(e.ref)||grantRefs.has(e.ref))throw Error('Invalid or duplicate education grant');
   grantRefs.add(e.ref);balanceOre+=e.amount;receiptsOre+=e.amount;educationGrantOre+=e.amount;
   if(!int(educationGrantOre))throw Error('Unsafe education grants');
  }
  else if(e.kind==='education-tuition-receipt'){
   if(!int(e.amount)||!e.amount||typeof e.ref!=='string'||!educationRefs.has(e.ref)||tuitionRefs.has(e.ref))throw Error('Invalid or duplicate tuition receipt');
   tuitionRefs.add(e.ref);balanceOre+=e.amount;receiptsOre+=e.amount;educationTuitionOre+=e.amount;
   if(!int(educationTuitionOre))throw Error('Unsafe tuition receipts');
  }
  else if(e.kind==='education-session-debit'){
   const free=balanceOre-reservedPayoutOre-reservedWageOre-materialReservedOre-freightReservedOre-arrearsOre-q.cashReserveOre;
   if(!int(e.amount)||!e.amount||typeof e.ref!=='string'||educationRefs.has(e.ref)||e.amount>free)throw Error('Unfunded or duplicate education expense');
   educationRefs.add(e.ref);balanceOre-=e.amount;educationExpenseOre+=e.amount;
   if(!int(educationExpenseOre))throw Error('Unsafe education expenses');
  }
  else if(e.kind==='training-debit'){
   const free=balanceOre-reservedPayoutOre-reservedWageOre-materialReservedOre-freightReservedOre-arrearsOre-q.cashReserveOre;
   if(!int(e.amount)||!e.amount||typeof e.ref!=='string'||trainingRefs.has(e.ref)||e.amount>free)throw Error('Unfunded or duplicate training expense');
   trainingRefs.add(e.ref);balanceOre-=e.amount;trainingExpenseOre+=e.amount;
   if(!int(trainingExpenseOre))throw Error('Unsafe training expenses');
  }
  else if(e.kind==='equipment-debit'){
   const free=balanceOre-reservedPayoutOre-reservedWageOre-materialReservedOre-freightReservedOre-arrearsOre-q.cashReserveOre;
   if(!int(e.amount)||!e.amount||typeof e.ref!=='string'||equipmentValues.has(e.ref)||e.amount>free)throw Error('Unfunded or duplicate equipment investment');
   equipmentValues.set(e.ref,e.amount);balanceOre-=e.amount;equipmentInvestmentOre+=e.amount;
   if(!int(equipmentInvestmentOre))throw Error('Unsafe equipment investment');
  }
  else if(e.kind==='equipment-maintenance'){
   const free=balanceOre-reservedPayoutOre-reservedWageOre-materialReservedOre-freightReservedOre-arrearsOre-q.cashReserveOre;
   if(!equipmentValues.has(e.assetId)||!int(e.amount)||!e.amount||typeof e.ref!=='string'||maintenanceRefs.has(e.ref)||e.amount>free)throw Error('Unfunded or duplicate equipment maintenance');
   maintenanceRefs.add(e.ref);balanceOre-=e.amount;maintenanceExpenseOre+=e.amount;
   if(!int(maintenanceExpenseOre))throw Error('Unsafe maintenance expense');
  }
  else if(e.kind==='equipment-depreciation'){
   const remaining=equipmentValues.get(e.ref);
   if(!int(e.amount)||!e.amount||!int(remaining)||e.amount>remaining)throw Error('Invalid equipment depreciation');
   equipmentValues.set(e.ref,remaining-e.amount);depreciationOre+=e.amount;
   if(!int(depreciationOre))throw Error('Unsafe equipment depreciation');
   continue;
  }
  else if(e.kind==='estate-receipt'){
   if(!int(e.amount)||!e.amount||typeof e.ref!=='string'||estateRefs.has(e.ref))throw Error('Invalid estate proceeds');
   estateRefs.add(e.ref);balanceOre+=e.amount;estateReceiptsOre+=e.amount;
  }
  else if(e.kind==='business-loan-close'){
   const remaining=loanRefs.get(e.loanRef);
   if(!int(remaining)||!remaining||!int(e.recoveryOre)||!int(e.writeOffOre)||e.recoveryOre+e.writeOffOre!==remaining||e.recoveryOre>balanceOre||reservedPayoutOre||reservedWageOre||materialReservedOre||freightReservedOre||arrearsOre&&e.recoveryOre)throw Error('Invalid liquidation loan settlement');
   loanRefs.set(e.loanRef,0);balanceOre-=e.recoveryOre;loanPrincipalOre-=remaining;loanPrincipalPaidOre+=e.recoveryOre;loanWrittenOffOre+=e.writeOffOre;
  }
  else if(e.kind==='liquidation-close'){
   if(balanceOre||loanPrincipalOre||reservedPayoutOre||reservedWageOre||materialReservedOre||freightReservedOre||equipmentInvestmentOre!==depreciationOre||!int(e.billsWrittenOffOre)||e.billsWrittenOffOre!==arrearsOre)throw Error('Unsettled liquidation account');
   billsWrittenOffOre=arrearsOre;arrearsOre=0;liquidated=true;
  }
  else if(e.kind==='business-tax-checkpoint'){
   if(!int(e.minute)||e.minute%10080!==0||!int(e.rateBps)||e.rateBps>10000||taxWeeks.has(e.minute))throw Error('Invalid business tax checkpoint');
   taxWeeks.add(e.minute);
   const profit=receiptsOre-payoutOre-assessedOre-earnedWageOre-materialPaidOre+freightReceivedOre-freightPaidOre-freightReservedOre-loanInterestPaidOre-formationCostOre-trainingExpenseOre-educationExpenseOre-depreciationOre-maintenanceExpenseOre;
   if(!Number.isSafeInteger(profit))throw Error('Unsafe taxable operating result');
   businessTaxTargetOre=Number(BigInt(Math.max(0,profit))*BigInt(e.rateBps)/10000n);
   const headroom=Math.max(0,balanceOre-reservedPayoutOre-reservedWageOre-materialReservedOre-freightReservedOre-arrearsOre-q.cashReserveOre);
   const amount=Math.min(headroom,Math.max(0,businessTaxTargetOre-businessTaxPaidOre));
   balanceOre-=amount;businessTaxPaidOre+=amount;
   if(!int(businessTaxPaidOre))throw Error('Unsafe business tax');
  }
  else if(e.kind==='dividend-debit'){
   // Conservative cash distribution limit: cover accrued costs, committed
   // freight and wages, existing cash reserve and all paid-in principal.
   const profit=receiptsOre-payoutOre-assessedOre-earnedWageOre-materialPaidOre+freightReceivedOre-freightPaidOre-freightReservedOre-dividendsPaidOre-businessTaxPaidOre-loanInterestPaidOre-formationCostOre-trainingExpenseOre-educationExpenseOre-depreciationOre-maintenanceExpenseOre;
   const headroom=balanceOre-reservedPayoutOre-reservedWageOre-materialReservedOre-freightReservedOre-arrearsOre-q.cashReserveOre;
   const principalFloor=balanceOre-h.openingCashOre-contributedCapitalOre;
   if(!int(e.amount)||e.amount===0||typeof e.ref!=='string'||dividendRefs.has(e.ref)||arrearsOre>0||loanPrincipalOre>0||e.amount>Math.min(profit,headroom,principalFloor))throw Error('Unfunded or duplicate dividend');
   dividendRefs.add(e.ref);balanceOre-=e.amount;dividendsPaidOre+=e.amount;
   if(!int(dividendsPaidOre))throw Error('Unsafe dividends');
  }
  else if(e.kind==='material-pay'){balanceOre-=e.amount;materialReservedOre-=e.amount;materialPaidOre+=e.amount;consumedUnits+=e.units;}
  else if(e.kind==='wage-earned'){earnedWageOre+=e.amount;continue;}
  else if(e.kind==='wage-pay'){balanceOre-=e.amount;reservedWageOre-=e.amount;paidWageOre+=e.amount;}
  else if(e.kind==='payout'){balanceOre-=e.amount;reservedPayoutOre-=e.amount;payoutOre+=e.amount;acquired++;}
  else if(e.kind==='bill'){assessedOre+=e.amount;arrearsOre+=e.amount;}else throw Error('Unknown operating ledger event');
  const payment=Math.min(arrearsOre,Math.max(0,balanceOre-reservedPayoutOre-reservedWageOre-materialReservedOre-freightReservedOre));
  balanceOre-=payment;paidOre+=payment;arrearsOre-=payment;
  if(![balanceOre,reservedPayoutOre,reservedWageOre,earnedWageOre,paidWageOre,materialReservedOre,materialPaidOre,wholesaleReceiptsOre,consumedUnits,assessedOre,paidOre,arrearsOre,freightReservedOre,freightPaidOre,freightReceivedOre,loanPrincipalOre,loanInterestPaidOre,loanPrincipalPaidOre,loanReceivedOre,loanWrittenOffOre,billsWrittenOffOre,estateReceiptsOre].every(int))throw Error('Unsafe business settlement');
 }
 const availableOre=Math.max(0,balanceOre-reservedPayoutOre-reservedWageOre-materialReservedOre-freightReservedOre-arrearsOre-q.cashReserveOre);

 const distributableOre=liquidated||arrearsOre>0||loanPrincipalOre>0?0:Math.max(0,Math.min(availableOre,balanceOre-h.openingCashOre-contributedCapitalOre,receiptsOre-payoutOre-assessedOre-earnedWageOre-materialPaidOre+freightReceivedOre-freightPaidOre-freightReservedOre-dividendsPaidOre-businessTaxPaidOre-loanInterestPaidOre-formationCostOre-trainingExpenseOre-educationExpenseOre-depreciationOre-maintenanceExpenseOre));
 if(!int(distributableOre))throw Error('Unsafe dividend headroom');
 return {...(taxWeeks.size?{businessTaxPaidOre,businessTaxTargetOre}:{}),...(grantRefs.size?{educationGrantOre}:{}),...(tuitionRefs.size?{educationTuitionOre}:{}),...(educationRefs.size?{educationExpenseOre}:{}),...(maintenanceRefs.size?{maintenanceExpenseOre}:{}),...(equipmentValues.size?{equipmentInvestmentOre,depreciationOre,equipmentBookValueOre:equipmentInvestmentOre-depreciationOre}:{}),...(trainingRefs.size?{trainingExpenseOre}:{}),...(formationCostOre?{formationCostOre}:{}),...(estateRefs.size?{estateReceiptsOre}:{}),...(liquidated?{liquidation:{loanWrittenOffOre,billsWrittenOffOre}}:{}),...(loanRefs.size?{loanPrincipalOre,loanInterestPaidOre,loanPrincipalPaidOre,loanReceivedOre}:{}),...(capitalRefs.size?{contributedCapitalOre,distributableOre,dividendsPaidOre}:{}),receiptsOre,payoutOre,reservedPayoutOre,acquired,reservedWageOre,earnedWageOre,paidWageOre,materialReservedOre,materialPaidOre,wholesaleReceiptsOre,consumedUnits,balanceOre,assessedOre,paidOre,arrearsOre,availableOre,freightReservedOre,freightPaidOre,freightReceivedOre};
}
