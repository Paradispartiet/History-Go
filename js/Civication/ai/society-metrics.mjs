// Read-only, deterministic longitudinal metrics for the synthetic pilot.
import {reconcileEconomy,personalCreditReview,savingsBankReview} from './household-economy.mjs';
import {jobCapacity} from './career-education.mjs';
import {settleBusinessShareTrade,businessOwnershipReview} from './autonomous-pilot.mjs';
export function societySnapshot(s){
 if(s.synthetic!==true||s.authority!=='minute-calendar')throw Error('Synthetic pilot required');
 const day=Math.floor(s.calendar.minute/1440);
 const accounts=Object.keys(s.economy.accounts).map(id=>reconcileEconomy(s,id));
 const actors=Object.values(s.career.actors);
 const balances=accounts.map(a=>a.balanceOre).sort((a,b)=>a-b);
 const total=balances.reduce((n,b)=>n+b,0);
 const gini=total===0?0:balances.reduce((n,b,i)=>n+(2*(i+1)-balances.length-1)*b,0)/(balances.length*total);
 const sum=k=>accounts.reduce((n,a)=>n+a[k],0);
 return {minute:s.calendar.minute,day,population:Object.keys(s.calendar.agents).length,careerParticipants:actors.length,employed:actors.filter(a=>a.jobId!==null).length,qualified:actors.filter(a=>a.certificates.length>0).length,certificates:actors.reduce((n,a)=>n+a.certificates.length,0),hires:s.career.hires.length,promotions:s.career.hires.filter(h=>h.previousJobId!==null).length,jobLosses:s.career.losses?.length??0,positions:s.career.catalog.jobs.reduce((n,j)=>n+jobCapacity(s.career,j,day),0),cashOre:total,earnedOre:sum('earnedOre'),paidWagesOre:sum('paidWagesOre'),aidOre:sum('aidOre'),arrearsOre:sum('arrearsOre'),spentOre:sum('spentOre'),cashGini:gini,accountCount:accounts.length,ledgerErrors:accounts.filter(a=>!a.ok).length,conversations:s.social.conversations.length,groupActivities:s.groups.completed.length,completedEvents:(s.calendar.archive?.completedEvents??0)+s.calendar.legs.filter(l=>l.type==='event'&&l.status==='completed').length};
}


// 9D-50O: deterministic FIFO acquisition costs and last-trade marks.
// This is a read-only financial-assets view, not total household net worth.
// Unpriced holdings stay unpriced; acquisition cost is not a market quote.
export function societyWealthReview(s,{maxMarkAgeMinutes=30*1440}={}){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=n=>{req(Number.isSafeInteger(n),'Unsafe wealth amount');return n};
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 req(s?.synthetic===true&&s.authority==='minute-calendar'&&!s.calendar.archive&&nat(s.calendar.minute)&&nat(maxMarkAgeMinutes)&&s.economy?.accounts,'Invalid wealth context');
 const w=s.calendar,now=w.minute,rows=new Map(),lots=new Map(),marks=new Map(),issued=new Map(),events=[],refs=new Set();
 for(const id of Object.keys(s.economy.accounts).sort(cmp)){
  const a=reconcileEconomy(s,id);
  req(a?.ok,'Unreconciled wealth account');
  rows.set(id,{actorId:id,cashOre:a.balanceOre,arrearsOre:a.arrearsOre,paidWagesOre:a.paidWagesOre,dividendsReceivedOre:a.dividendsReceivedOre??0,realizedGainOre:0,holdings:[]});
 }
 const key=(a,b)=>JSON.stringify([a,b]);
 const add=(actor,business,units,costOre)=>{
  const k=key(actor,business),list=lots.get(k)??[];list.push({units,costOre});lots.set(k,list);
 };
 for(const e of w.businessCapital??[]){
  req(e?.synthetic===true&&rows.has(e.actorId)&&typeof e.businessId==='string'&&typeof e.ref==='string'&&!refs.has(e.ref)&&nat(e.minute)&&e.minute<=now&&nat(e.amountOre)&&e.amountOre>0,'Invalid capital evidence');
  refs.add(e.ref);events.push({kind:'capital',e});
 }
 for(const e of w.businessShareTrades??[]){
  req(e?.synthetic===true&&rows.has(e.buyerId)&&rows.has(e.sellerId)&&e.buyerId!==e.sellerId&&typeof e.businessId==='string'&&typeof e.ref==='string'&&!refs.has(e.ref)&&nat(e.minute)&&e.minute<=now&&nat(e.units)&&e.units>0&&nat(e.priceOre)&&e.priceOre>0,'Invalid trade evidence');
  refs.add(e.ref);events.push({kind:'trade',e});
 }
 events.sort((a,b)=>a.e.minute-b.e.minute||cmp(a.kind,b.kind)||cmp(a.e.ref,b.e.ref));
 for(const {kind,e} of events){
  if(kind==='capital'){
   issued.set(e.businessId,safe((issued.get(e.businessId)??0)+e.amountOre));add(e.actorId,e.businessId,e.amountOre,e.amountOre);continue;
  }
  const list=lots.get(key(e.sellerId,e.businessId))??[];
  let remaining=e.units,cost=0;
  while(remaining>0){
   req(list.length>0,'Oversold portfolio');
   const lot=list[0],take=Math.min(lot.units,remaining);
   const used=Number(BigInt(lot.costOre)*BigInt(take)/BigInt(lot.units));
   cost=safe(cost+used);lot.units-=take;lot.costOre-=used;remaining-=take;
   if(!lot.units)list.shift();
  }
  const seller=rows.get(e.sellerId);seller.realizedGainOre=safe(seller.realizedGainOre+e.priceOre-cost);
  add(e.buyerId,e.businessId,e.units,e.priceOre);
  marks.set(e.businessId,{minute:e.minute,units:e.units,priceOre:e.priceOre,ref:e.ref});
 }
 const companies=[];
 for(const [businessId,totalUnits] of [...issued].sort(([a],[b])=>cmp(a,b))){
  const owners=[];
  for(const [id,row] of rows){
   const list=lots.get(key(id,businessId))??[],units=list.reduce((n,l)=>safe(n+l.units),0),costOre=list.reduce((n,l)=>safe(n+l.costOre),0);
   if(units)owners.push({id,row,units,costOre});
  }
  req(owners.reduce((n,x)=>safe(n+x.units),0)===totalUnits,'Unbalanced portfolio units');
  const closed=(w.businessLiquidations??[]).some(e=>e.businessId===businessId);
  if(closed)req(businessOwnershipReview(s,businessId)?.ok,'Unverified closed ownership');
  const mark=marks.get(businessId),fresh=!closed&&!!mark&&now-mark.minute<=maxMarkAgeMinutes,priced=closed||fresh;
  const totalMarkOre=closed?0:fresh?safe(Number(BigInt(totalUnits)*BigInt(mark.priceOre)/BigInt(mark.units))):null;
  // Largest-remainder allocation preserves the aggregate mark exactly.
  const allocations=owners.map(x=>{
   const n=priced?BigInt(totalMarkOre)*BigInt(x.units):0n,d=BigInt(totalUnits);
   return {...x,marketValueOre:priced?Number(n/d):null,remainder:n%d};
  });
  if(priced){
   let left=totalMarkOre-allocations.reduce((n,x)=>n+x.marketValueOre,0);
   allocations.sort((a,b)=>a.remainder>b.remainder?-1:a.remainder<b.remainder?1:cmp(a.id,b.id));
   for(const x of allocations)if(left>0){x.marketValueOre++;left--;}
  }
  for(const x of allocations){
   if(closed)x.row.realizedGainOre=safe(x.row.realizedGainOre-x.costOre);
   x.row.holdings.push({businessId,units:x.units,costOre:x.costOre,marketValueOre:x.marketValueOre,unrealizedGainOre:closed?0:fresh?safe(x.marketValueOre-x.costOre):null,...(closed?{realizedLiquidationLossOre:x.costOre}:{}),markStatus:closed?'liquidated':fresh?'last-trade':mark?'stale':'unpriced'});
  }
  companies.push({businessId,totalUnits,marketValueOre:totalMarkOre,markMinute:closed?(w.businessLiquidations??[]).find(e=>e.businessId===businessId).minute:mark?.minute??null,markStatus:closed?'liquidated':fresh?'last-trade':mark?'stale':'unpriced'});
 }
 const credit=personalCreditReview(s),banking=savingsBankReview(s);
 const people=[...rows.values()].map(r=>{
  const priced=r.holdings.filter(h=>h.marketValueOre!==null),unpriced=r.holdings.filter(h=>h.marketValueOre===null);
  const markedAssetsOre=priced.reduce((n,h)=>safe(n+h.marketValueOre),0);
  const savingsDepositsOre=banking.banks.reduce((n,b)=>safe(n+(b.accounts.find(a=>a.actorId===r.actorId)?.balanceOre??0)),0);
  const savingsBankEquityOre=banking.banks.filter(b=>b.founderId===r.actorId).reduce((n,b)=>safe(n+b.equityOre),0);
  const bankLossAllowanceOre=banking.banks.filter(b=>b.founderId===r.actorId).reduce((n,b)=>safe(n+b.lossAllowanceOre),0);
  const riskAdjustedBankEquityOre=safe(savingsBankEquityOre-bankLossAllowanceOre);
  const receivablesOre=credit.loans.filter(q=>q.lenderId===r.actorId).reduce((n,q)=>safe(n+q.outstandingPrincipalOre+q.dueInterestOre),0);
  const bankLoanDebtOre=banking.loans.filter(q=>q.borrowerId===r.actorId).reduce((n,q)=>safe(n+q.outstandingPrincipalOre),0);
  const bankDueInterestOre=banking.loans.filter(q=>q.borrowerId===r.actorId).reduce((n,q)=>safe(n+q.dueInterestOre),0);
  const loanDebtOre=credit.loans.filter(q=>q.borrowerId===r.actorId).reduce((n,q)=>safe(n+q.outstandingPrincipalOre+q.dueInterestOre),bankLoanDebtOre);
  // Bank equity is valued at outstanding principal; unpaid bank interest is
  // disclosed separately until it is collected on a cash basis.
  const assetsOre=safe(r.cashOre+markedAssetsOre+savingsDepositsOre+riskAdjustedBankEquityOre+receivablesOre);
  return {...r,savingsDepositsOre,savingsBankEquityOre,bankLossAllowanceOre,riskAdjustedBankEquityOre,receivablesOre,loanDebtOre,bankLoanDebtOre,bankDueInterestOre,markedAssetsOre,unpricedCostOre:unpriced.reduce((n,h)=>safe(n+h.costOre),0),unpricedHoldings:unpriced.length,unrealizedGainOre:priced.reduce((n,h)=>safe(n+h.unrealizedGainOre),0),observedFinancialAssetsOre:assetsOre,observedNetFinancialPositionOre:safe(assetsOre-r.arrearsOre-loanDebtOre)};
 });
 const sum=k=>people.reduce((n,p)=>safe(n+p[k]),0);
 const gini=values=>{const a=[...values].sort((a,b)=>a-b),total=a.reduce((n,x)=>safe(n+x),0);if(!total)return 0;return a.reduce((n,x,i)=>n+(2*(i+1)-a.length-1)*x,0)/(a.length*total);};
 return {synthetic:true,authority:'read-only',minute:now,people,companies,totals:{cashOre:sum('cashOre'),savingsDepositsOre:sum('savingsDepositsOre'),savingsBankEquityOre:sum('savingsBankEquityOre'),bankLossAllowanceOre:sum('bankLossAllowanceOre'),riskAdjustedBankEquityOre:sum('riskAdjustedBankEquityOre'),receivablesOre:sum('receivablesOre'),loanDebtOre:sum('loanDebtOre'),bankLoanDebtOre:sum('bankLoanDebtOre'),bankDueInterestOre:sum('bankDueInterestOre'),observedNetFinancialPositionOre:sum('observedNetFinancialPositionOre'),markedAssetsOre:sum('markedAssetsOre'),unpricedCostOre:sum('unpricedCostOre'),realizedGainOre:sum('realizedGainOre'),unrealizedGainOre:sum('unrealizedGainOre'),dividendsReceivedOre:sum('dividendsReceivedOre'),paidWagesOre:sum('paidWagesOre'),observedFinancialAssetsOre:sum('observedFinancialAssetsOre')},cashGini:gini(people.map(p=>p.cashOre)),observedAssetsGini:people.some(p=>p.unpricedHoldings)?null:gini(people.map(p=>p.observedFinancialAssetsOre)),scope:'Personal cash, priced ownership units, cash-backed deposits, risk-adjusted bank equity and personal loan claims at contractual face value; excludes property, pensions, unpriced assets and other liabilities; last-trade marks and loan claims may be illiquid'};
}

// 9D-50P: explicitly opted-in synthetic investor clearing.
// Existing settlement remains the money and ownership authority.
// Limits use historical acquisition cost, not speculative market values.
export function runInvestmentMarket(s,policies,offers){
 const nat=n=>Number.isSafeInteger(n)&&n>=0, pos=n=>nat(n)&&n>0;
 const id=x=>typeof x==='string'&&x.trim()===x&&x.length>0;
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=n=>{req(nat(n),'Unsafe investment amount');return n};
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 req(s?.synthetic===true&&s.authority==='minute-calendar'&&!s.calendar.archive&&Array.isArray(policies)&&Array.isArray(offers),'Invalid investment market');
 let state=structuredClone(s);
 const now=state.calendar.minute,weekStart=Math.floor(now/10080)*10080;
 const initial=societyWealthReview(state),rules=new Map(),headroom=new Map(),seen=new Set(),results=[];
 const cost=p=>p.holdings.reduce((n,h)=>safe(n+h.costOre),0);
 function householdHeadroom(st,actorId,rule){
  const l=st.economy.accounts[actorId],p=st.profiles[actorId]?.economyPolicy,a=st.calendar.agents[actorId];
  req(a?.kind==='npc'&&l&&p&&['foodReserveOre','rentOre','fixedOre'].every(k=>nat(p[k]))&&reconcileEconomy(st,actorId)?.ok,'Invalid investor account');
  const pending=st.calendar.legs.filter(q=>q.actorId===actorId&&q.status==='pending').reduce((n,q)=>safe(n+safe(q.priceOre)),0);
  const gifts=l.entries.filter(e=>e.kind==='family-gift-received'&&e.minute>=Math.floor(now/1440)*1440).reduce((n,e)=>safe(n+safe(e.amountOre)),0);
  const required=safe(pending+gifts+p.foodReserveOre+p.rentOre+p.fixedOre+l.arrearsOre+rule.savingsGoalOre);
  return {required,free:Math.max(0,a.balanceOre-required)};
 }
 for(const p of policies){
  req(p?.synthetic===true&&id(p.actorId)&&!rules.has(p.actorId)&&typeof p.enabled==='boolean'&&nat(p.savingsGoalOre)&&nat(p.maxWeeklySpendOre)&&nat(p.maxSinglePurchaseOre)&&nat(p.maxExposureBps)&&p.maxExposureBps<=10000&&pos(p.maxUnitPriceBps)&&Array.isArray(p.preferredBusinessIds)&&new Set(p.preferredBusinessIds).size===p.preferredBusinessIds.length&&p.preferredBusinessIds.every(id)&&typeof p.allowUnpriced==='boolean','Invalid investor policy');
  rules.set(p.actorId,p);
  const row=initial.people.find(x=>x.actorId===p.actorId);req(row,'Missing investor portfolio');
  const used=(state.calendar.businessShareTrades??[]).filter(x=>x.buyerId===p.actorId&&x.minute>=weekStart).reduce((n,x)=>safe(n+x.priceOre),0);
  const {free,required}=householdHeadroom(state,p.actorId,p);
  headroom.set(p.actorId,{initialFreeOre:free,protectedOre:required,remainingOre:free,weekRemainingOre:Math.max(0,p.maxWeeklySpendOre-used)});
 }
 for(const o of offers){
  req(o?.synthetic===true&&id(o.offerId)&&!seen.has(o.offerId)&&id(o.businessId)&&id(o.sellerId)&&pos(o.units)&&pos(o.priceOre)&&nat(o.minRetainedUnits)&&nat(o.validThroughMinute)&&typeof o.sellerAccepted==='boolean','Invalid investor offer');
  seen.add(o.offerId);
 }
 const occupied=new Set();
 for(const o of [...offers].sort((a,b)=>cmp(a.offerId,b.offerId))){
  const reject=reason=>results.push({offerId:o.offerId,status:'unfilled',reason});
  if(!o.sellerAccepted||o.validThroughMinute<now){reject('unaccepted-or-expired');continue;}
  if(occupied.has(o.businessId)||(state.calendar.businessCapital??[]).some(e=>e.businessId===o.businessId&&e.minute===now)||(state.calendar.businessDividends??[]).some(e=>e.businessId===o.businessId&&e.minute===now)||(state.calendar.businessShareTrades??[]).some(e=>e.businessId===o.businessId&&e.minute===now)){reject('ownership-minute-occupied');continue;}
  if((state.calendar.businessWindDowns??[]).some(e=>e.businessId===o.businessId)){reject('business-winding-down');continue;}
  const ownership=businessOwnershipReview(state,o.businessId);
  const sellerUnits=ownership?.owners.find(x=>x.actorId===o.sellerId)?.units??0;
  if(!ownership?.ok||sellerUnits-o.units<o.minRetainedUnits){reject('insufficient-seller-units');continue;}
  const wealth=societyWealthReview(state),company=wealth.companies.find(x=>x.businessId===o.businessId);
  const candidates=[];
  for(const [actorId,p] of rules){
   if(!p.enabled||actorId===o.sellerId||!p.preferredBusinessIds.includes(o.businessId)||!p.allowUnpriced&&company?.markStatus!=='last-trade')continue;
   const h=headroom.get(actorId),row=wealth.people.find(x=>x.actorId===actorId);
   if(o.priceOre>Math.min(h.remainingOre,h.weekRemainingOre,p.maxSinglePurchaseOre,householdHeadroom(state,actorId,p).free))continue;
   if(BigInt(o.priceOre)*10000n>BigInt(o.units)*BigInt(p.maxUnitPriceBps))continue;
   const existing=cost(row),total=safe(existing+row.cashOre);
   if(BigInt(safe(existing+o.priceOre))*10000n>BigInt(total)*BigInt(p.maxExposureBps))continue;
   candidates.push({actorId,rank:p.preferredBusinessIds.indexOf(o.businessId),existing});
  }
  candidates.sort((a,b)=>a.rank-b.rank||a.existing-b.existing||cmp(a.actorId,b.actorId));
  if(!candidates.length){reject('no-eligible-investor');continue;}
  const buyerId=candidates[0].actorId,tradeId=JSON.stringify(['9d50-auto-invest',now,o.offerId]);
  state=settleBusinessShareTrade(state,{synthetic:true,businessId:o.businessId,tradeId,buyerId,sellerId:o.sellerId,units:o.units,priceOre:o.priceOre,buyerAccepted:true,sellerAccepted:true});
  const h=headroom.get(buyerId);h.remainingOre-=o.priceOre;h.weekRemainingOre-=o.priceOre;
  occupied.add(o.businessId);
  results.push({offerId:o.offerId,status:'settled',businessId:o.businessId,tradeId,buyerId,sellerId:o.sellerId,units:o.units,priceOre:o.priceOre});
 }
 const final=societyWealthReview(state);
 req(initial.totals.cashOre===final.totals.cashOre,'Investment market created or destroyed personal cash');
 return {synthetic:true,authority:'settled-secondary-market',minute:now,state,results,investors:[...headroom].sort(([a],[b])=>cmp(a,b)).map(([actorId,h])=>({actorId,...h})),cashConserved:true};
}
