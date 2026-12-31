import {municipalCapitalLedger} from './municipal-capital-ledger.mjs';
// 9D-83C2: reconcile a proposed acquisition with the shared treasury snapshot.
export function municipalCapitalSettlement(treasury, ledgerInput, transaction, {minimumTreasuryOre=0}={}){
 const int=x=>Number.isSafeInteger(x)&&x>=0;
 if(treasury?.synthetic!==true||![treasury.balanceOre,treasury.availableOre,minimumTreasuryOre].every(int)||treasury.availableOre>treasury.balanceOre)throw Error('Invalid treasury snapshot');
 const protectedOre=minimumTreasuryOre+(treasury.budget?.protectedAssistanceOre??0);
 if(!int(protectedOre)||!int(transaction?.costOre)||transaction.costOre===0)throw Error('Invalid capital settlement');
 const before=municipalCapitalLedger(ledgerInput);
 if(transaction.minute!==ledgerInput.minute)throw Error('Acquisition must occur at settlement minute');
 if(transaction.costOre>treasury.availableOre-protectedOre)throw Error('Insufficient shared treasury funds');
 const after=municipalCapitalLedger({...ledgerInput,transactions:[...(ledgerInput.transactions??[]),transaction]});
 const paidOre=after.spentOre-before.spentOre;
 if(paidOre!==transaction.costOre)throw Error('Unbalanced acquisition');
 return {synthetic:true,authority:'settlement-preview',paidOre,balanceOre:treasury.balanceOre-paidOre,availableOre:treasury.availableOre-paidOre,ledger:after,transactionId:transaction.id};
}
