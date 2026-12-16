import {freightBatchSettlementReview} from './freight-batch.mjs';
import {replayOperatingCash} from './operating-cash.mjs';
import {observeEconomy,reconcileEconomy} from './household-economy.mjs';
// 9D-50F: explicit funded batch adapter; no independent wallet. Caller provides canonical business event histories.
export function freightLedgerPlan(w,batch,accounts){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 req(batch?.synthetic===true&&Array.isArray(accounts)&&accounts.every(a=>a?.contract?.operations&&typeof a.contract.businessId==='string'&&Array.isArray(a.ordinaryEvents)),'Invalid ledger inputs');
 const byId=new Map(accounts.map(a=>[a.contract.businessId,a]));
 req(byId.size===accounts.length,'Duplicate business account');
 const review=freightBatchSettlementReview(w,batch.opening,batch.orders,batch.contracts,batch.accepted,batch.cancellations??[]);
 const events=new Map(),wages=[];
 const push=(id,e)=>{req(byId.has(id),'Missing authoritative business');if(!events.has(id))events.set(id,[]);events.get(id).push(e)};
 for(const s of review.projection.shipments){
  const accepted=batch.accepted.find(a=>a.demandId===s.shipmentId),c=batch.contracts.find(a=>a.shipmentId===s.shipmentId),q=accepted.quote;
  const buyerRef=JSON.stringify(['freight',s.shipmentId,'buyer']),carrierRef=JSON.stringify(['freight',s.shipmentId,'carrier']);
  req(byId.has(s.supplierId)&&q.buyerReserveOre===s.totalOre&&nat(q.carrierReserveOre)&&q.carrierReserveOre>0,'Invalid freight funding terms');
  const event=(minute,order,kind,amount,ref)=>({minute,order,kind,amount,ref});
  push(s.buyerId,event(s.orderedMinute,3,'freight-reserve',s.totalOre,buyerRef));
  push(s.carrierId,event(s.orderedMinute,3,'freight-reserve',q.carrierReserveOre,carrierRef));
  const obligation=kind=>review.operatingObligations.find(o=>o.kind===kind&&o.ref===JSON.stringify(['9d50-freight',s.shipmentId,c.driverId])+ (kind==='fuel-expense-request'?':fuel':':wage'));
  const fuel=obligation('fuel-expense-request'),wage=obligation('wage-earned-request');
  if(s.status==='cancelled'){
   const minute=s.cancelledMinute,order=minute===s.orderedMinute?4:1;
   push(s.buyerId,event(minute,order,'freight-release',s.totalOre,buyerRef));
   push(s.carrierId,event(minute,order,'freight-release',q.carrierReserveOre,carrierRef));
   continue;
  }
  if(fuel)push(s.carrierId,event(fuel.minute,fuel.minute===s.orderedMinute?4:1,'freight-debit',fuel.amountOre,carrierRef));
  if(s.status==='delivered'){
   push(s.buyerId,event(s.deliveredMinute,1,'freight-debit',s.totalOre,buyerRef));
   push(s.supplierId,event(s.deliveredMinute,0,'freight-credit',s.goodsOre,buyerRef));
   push(s.carrierId,event(s.deliveredMinute,0,'freight-credit',s.freightOre,buyerRef));
  }
  if(wage){
   req(wage.actorId===c.driverId&&wage.amountOre===q.wageOre&&wage.businessId===s.carrierId,'Wage evidence mismatch');
   wages.push({...wage,minutes:q.minutes,bookingId:JSON.stringify(['9d50-freight',s.shipmentId,c.driverId])});
   if(wage.payday<=w.minute)push(s.carrierId,event(wage.payday,1,'freight-debit',wage.amountOre,carrierRef));
  }
 }
 const businesses=accounts.map(a=>({businessId:a.contract.businessId,...replayOperatingCash(a.contract,[...a.ordinaryEvents,...(events.get(a.contract.businessId)??[])])}));
 return {synthetic:true,authority:'funded-replay',minute:w.minute,businesses,wages,tradeBalanced:review.tradeBalanced,events:Object.fromEntries(events)};
}
export function settleFreightPayroll(state,batch,accounts){
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=(a,b)=>{const n=a+b;req(Number.isSafeInteger(n)&&n>=0,'Unsafe payroll');return n};
 req(state?.synthetic===true&&state.economy?.version===1,'Invalid synthetic economy');
 const s=structuredClone(state),plan=freightLedgerPlan(s.calendar,batch,accounts);
 for(const wage of plan.wages){
  const a=Object.hasOwn(s.economy.accounts,wage.actorId)?s.economy.accounts[wage.actorId]:null;
  req(a&&s.profiles[wage.actorId]?.freightEmployment?.synthetic===true&&s.profiles[wage.actorId].freightEmployment.carrierId===wage.businessId,'Missing driver employment contract');
  const existing=a.entries.filter(e=>e.ref===wage.bookingId);
  if(existing.length){req(existing.length===1&&existing[0].kind==='wage-earned'&&existing[0].amountOre===wage.amountOre&&existing[0].minute===wage.minute,'Changed or duplicate freight wage');continue}
  req(wage.payday> s.economy.lastDay*1440,'Missed payroll boundary');
  a.earnedOre=safe(a.earnedOre,wage.amountOre);a.unpaidOre=safe(a.unpaidOre,wage.amountOre);a.workMinutes=safe(a.workMinutes,wage.minutes);
  a.entries.push({kind:'wage-earned',minute:wage.minute,amountOre:wage.amountOre,ref:wage.bookingId});
 }
 observeEconomy(s);
 for(const id of Object.keys(s.economy.accounts))req(reconcileEconomy(s,id).ok,'Unreconciled personal account');
 return {state:s,plan};
}
