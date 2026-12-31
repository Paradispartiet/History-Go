import {municipalInvestmentPlan} from './municipal-investment.mjs';
// 9D-83C1: bridge existing treasury and infrastructure reviews, without spending.
export function municipalTreasuryInvestmentReview(treasury,infrastructure,policies,{capitalBudgetOre,capitalSpentOre=0,pendingOre=0,minimumTreasuryOre=0}={}){
 const int=x=>Number.isSafeInteger(x)&&x>=0;
 if(treasury?.synthetic!==true||![treasury.availableOre,capitalBudgetOre,capitalSpentOre,pendingOre,minimumTreasuryOre].every(int)||capitalSpentOre>capitalBudgetOre)throw Error('Invalid treasury capital inputs');
 const assistance=treasury.budget?.protectedAssistanceOre??0;
 if(!int(assistance)||!int(assistance+minimumTreasuryOre))throw Error('Invalid protected funds');
 const plan=municipalInvestmentPlan(infrastructure,policies,{availableOre:treasury.availableOre,protectedOre:assistance+minimumTreasuryOre,capitalBudgetOre:capitalBudgetOre-capitalSpentOre,pendingOre});
 return {...plan,treasuryAvailableOre:treasury.availableOre,protectedOre:assistance+minimumTreasuryOre,projectedAvailableOre:treasury.availableOre-plan.plannedOre,capitalSpentOre,scope:'Read-only shared treasury projection; no cash transaction or capacity change'};
}
