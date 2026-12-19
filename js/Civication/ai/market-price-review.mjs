// 9D-51D1: pure price review from an explicit production response row.
// Prices are per pack, in integer ore; costs are per unit. No quote, purchase,
// wage or catalog price is changed. A price proposal is not a binding offer.
export function reviewMarketPrice(e,p){
 const nat=n=>Number.isSafeInteger(n)&&n>=0,pos=n=>nat(n)&&n>0;
 const req=(x,msg)=>{if(!x)throw Error(msg)};
 const id=x=>typeof x==='string'&&x.length>0&&x.trim()===x;
 const safe=n=>{req(nat(n),'Unsafe market quantity or price');return n};
 req(e?.synthetic===true&&id(e.businessId)&&id(e.productId)&&nat(e.minute)&&typeof e.observed==='boolean'&&['priorSalesUnits','availableUnits','pendingProductionUnits','targetStockUnits'].every(k=>nat(e[k])),'Invalid production response evidence');
 req(p?.synthetic===true&&p.businessId===e.businessId&&p.productId===e.productId&&pos(p.currentPriceOre)&&pos(p.minPriceOre)&&pos(p.maxPriceOre)&&p.minPriceOre<=p.currentPriceOre&&p.currentPriceOre<=p.maxPriceOre&&pos(p.unitCostOre)&&pos(p.unitsPerPack)&&pos(p.stepBps)&&p.stepBps<=2000,'Invalid pricing policy');
 const projectedUnits=safe(e.availableUnits+e.pendingProductionUnits),costFloorOre=safe(p.unitCostOre*p.unitsPerPack);
 const stepOre=Math.floor(safe(p.currentPriceOre*p.stepBps)/10000);
 const floorOre=Math.max(p.minPriceOre,costFloorOre),lower=Math.max(floorOre,p.currentPriceOre-stepOre),upper=Math.min(p.maxPriceOre,safe(p.currentPriceOre+stepOre));
 const reason=!e.observed?'observe':projectedUnits<e.targetStockUnits&&e.priorSalesUnits>0?'scarcity':projectedUnits>e.targetStockUnits?'surplus':'stable';
 let proposedPriceOre=null;
 if(lower<=upper) {
  if(reason==='observe')proposedPriceOre=p.currentPriceOre>=floorOre?p.currentPriceOre:null;
  else {const raw=reason==='scarcity'?upper:reason==='surplus'?Math.max(0,p.currentPriceOre-stepOre):p.currentPriceOre;proposedPriceOre=Math.max(lower,Math.min(upper,raw));}
 }
 return {synthetic:true,authority:'proposal-only',businessId:e.businessId,productId:e.productId,minute:e.minute,reason:proposedPriceOre===null?'cost-floor-unreachable':reason,priorSalesUnits:e.priorSalesUnits,projectedUnits,targetStockUnits:e.targetStockUnits,currentPriceOre:p.currentPriceOre,costFloorOre,proposedPriceOre,changeOre:proposedPriceOre===null?null:proposedPriceOre-p.currentPriceOre,changesExistingContracts:false};
}
