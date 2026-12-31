import {freightBatchSettlementReview,freightWorkCommitments} from './freight-batch.mjs';
import {replayOperatingCash} from './operating-cash.mjs';
import {observeEconomy,reconcileEconomy} from './household-economy.mjs';
// 9D-50F: explicit funded batch adapter; no independent wallet. Caller provides canonical business event histories.
export function freightEventPlan(w,batch){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 req(batch?.synthetic===true,'Invalid freight batch');
 if(!batch.orders.length){req(!w.bookings.some(b=>b.id.startsWith('["9d50-freight",')),'Unmatched freight booking');return {events:{},wages:[],businessIds:[],tradeBalanced:true};}
 const review=freightBatchSettlementReview(w,batch.opening,batch.orders,batch.contracts,batch.accepted,batch.cancellations??[],freightWorkCommitments(w));
 const events=new Map(),wages=[],businessIds=new Set();
 const push=(id,e)=>{businessIds.add(id);if(!events.has(id))events.set(id,[]);events.get(id).push(e)};
 for(const s of review.projection.shipments){
  const accepted=batch.accepted.find(a=>a.demandId===s.shipmentId),c=batch.contracts.find(a=>a.shipmentId===s.shipmentId),q=accepted.quote;
  const buyerRef=JSON.stringify(['freight',s.shipmentId,'buyer']),carrierRef=JSON.stringify(['freight',s.shipmentId,'carrier']);
  businessIds.add(s.supplierId);
  req(q.buyerReserveOre===s.totalOre&&nat(q.carrierReserveOre)&&q.carrierReserveOre>0,'Invalid freight funding terms');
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
 return {events:Object.fromEntries(events),wages,businessIds:[...businessIds],tradeBalanced:review.tradeBalanced};
}
export function freightLedgerPlan(w,batch,accounts){
 if(!Array.isArray(accounts)||!accounts.every(a=>a?.contract?.operations&&typeof a.contract.businessId==='string'&&Array.isArray(a.ordinaryEvents)))throw Error('Invalid ledger inputs');
 const byId=new Map(accounts.map(a=>[a.contract.businessId,a])),plan=freightEventPlan(w,batch);
 if(byId.size!==accounts.length||plan.businessIds.some(id=>!byId.has(id)))throw Error('Missing or duplicate authoritative business');
 const businesses=accounts.map(a=>({businessId:a.contract.businessId,...replayOperatingCash(a.contract,[...a.ordinaryEvents,...(plan.events[a.contract.businessId]??[])])}));
 return {synthetic:true,authority:'funded-replay',minute:w.minute,businesses,wages:plan.wages,tradeBalanced:plan.tradeBalanced,events:plan.events};
}
export function recordFreightWages(s,wages){
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=(a,b)=>{const n=a+b;req(Number.isSafeInteger(n)&&n>=0,'Unsafe payroll');return n};
 req(s?.synthetic===true&&s.economy?.version===1,'Invalid synthetic economy');
 for(const wage of wages){
  const a=Object.hasOwn(s.economy.accounts,wage.actorId)?s.economy.accounts[wage.actorId]:null;
  const employment=s.profiles[wage.actorId]?.freightEmployment,f=s.calendar.freight;
  const hire=f?.driverHires?.find(r=>r.actorId===wage.actorId&&r.carrierId===wage.businessId),release=f?.driverReleases?.find(r=>r.actorId===wage.actorId&&r.carrierId===wage.businessId);
  const contract=hire&&f.contracts.find(c=>c.shipmentId===JSON.parse(wage.bookingId)[1]&&c.driverId===wage.actorId&&c.carrierId===wage.businessId);
  const historical=hire&&release&&contract&&hire.minute<=contract.departMinute&&contract.departMinute<=wage.minute&&wage.minute<=release.minute;
  req(a&&(employment?.synthetic===true&&employment.carrierId===wage.businessId||historical),'Missing driver employment contract');
  const existing=a.entries.filter(e=>e.ref===wage.bookingId);
  if(existing.length){req(existing.length===1&&existing[0].kind==='wage-earned'&&existing[0].amountOre===wage.amountOre&&existing[0].minute===wage.minute,'Changed or duplicate freight wage');continue}
  req(wage.payday> s.economy.lastDay*1440,'Missed payroll boundary');
  a.earnedOre=safe(a.earnedOre,wage.amountOre);a.unpaidOre=safe(a.unpaidOre,wage.amountOre);a.workMinutes=safe(a.workMinutes,wage.minutes);
  a.entries.push({kind:'wage-earned',minute:wage.minute,amountOre:wage.amountOre,ref:wage.bookingId});
 }
}
export function settleFreightPayroll(state,batch,accounts){
 const s=structuredClone(state),plan=freightLedgerPlan(s.calendar,batch,accounts);
 recordFreightWages(s,plan.wages);
 observeEconomy(s);
 for(const id of Object.keys(s.economy.accounts))if(!reconcileEconomy(s,id).ok)throw Error('Unreconciled personal account');
 return {state:s,plan};
}
