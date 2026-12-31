// 9D-83B: isolated synthetic capital ledger; cash integration is separate.
export function municipalCapitalLedger({openingCashOre,capitalBudgetOre,protectedOre=0,minute,transactions=[]}){
 const int=(x,min=0)=>Number.isSafeInteger(x)&&x>=min;
 if(![openingCashOre,capitalBudgetOre,protectedOre,minute].every(x=>int(x))||!Array.isArray(transactions))throw Error('Invalid capital ledger');
 let cash=openingCashOre,spent=0,last=0;
 const assets=new Map(),active=new Map(),ids=new Set();
 const depreciation=(a,t)=>Number(BigInt(a.costOre)*BigInt(Math.min(a.usefulLifeDays,Math.floor((t-a.minute)/1440)))/BigInt(a.usefulLifeDays));
 for(const t of transactions){
  if(t?.synthetic!==true||t.accepted!==true||typeof t.id!=='string'||!t.id||ids.has(t.id)||!int(t.minute)||t.minute<last||t.minute>minute||typeof t.assetId!=='string'||!t.assetId||typeof t.slotId!=='string'||!t.slotId||assets.has(t.assetId)||!int(t.costOre,1)||!int(t.usefulLifeDays,1))throw Error('Invalid capital transaction');
  const old=active.get(t.slotId);
  if((t.replacesAssetId??null)!==(old??null))throw Error('Invalid replacement lineage');
  if(t.costOre>cash-protectedOre||t.costOre>capitalBudgetOre-spent)throw Error('Insufficient capital funds');
  if(old){const a=assets.get(old);a.retiredMinute=t.minute;}
  cash-=t.costOre;spent+=t.costOre;last=t.minute;ids.add(t.id);
  assets.set(t.assetId,{assetId:t.assetId,slotId:t.slotId,costOre:t.costOre,usefulLifeDays:t.usefulLifeDays,minute:t.minute,replacesAssetId:old??null,retiredMinute:null});
  active.set(t.slotId,t.assetId);
 }
 const rows=[...assets.values()].map(a=>{
  const accumulatedDepreciationOre=depreciation(a,a.retiredMinute??minute);
  const disposalLossOre=a.retiredMinute===null?0:a.costOre-accumulatedDepreciationOre;
  return {...a,accumulatedDepreciationOre,disposalLossOre,bookValueOre:a.costOre-accumulatedDepreciationOre-disposalLossOre,status:a.retiredMinute===null?'active':'retired'};
 });
 return {synthetic:true,authority:'isolated-capital-ledger',minute,cashOre:cash,spentOre:spent,remainingCapitalBudgetOre:capitalBudgetOre-spent,assets:rows,bookValueOre:rows.reduce((n,a)=>n+a.bookValueOre,0),depreciationOre:rows.reduce((n,a)=>n+a.accumulatedDepreciationOre,0),disposalLossOre:rows.reduce((n,a)=>n+a.disposalLossOre,0)};
}
