import {retailPriceAt,validateRetailPrices} from './calendar-engine.mjs';
// Read-only, deterministic longitudinal metrics for the synthetic pilot.
import {reconcileEconomy,personalCreditReview,savingsBankReview} from './household-economy.mjs';
import {jobCapacity} from './career-education.mjs';
import {settleBusinessShareTrade,businessOwnershipReview,businessEconomyReview,businessSupplyReview} from './autonomous-pilot.mjs';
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

// 9D-51A: measured sector accounts. No fictitious GDP, cash creation
// or extrapolation from retail prices to unsold inventory.
export function societyMacroReview(s){
 const nat=n=>Number.isSafeInteger(n)&&n>=0,req=(ok,msg)=>{if(!ok)throw Error(msg)},safe=n=>{req(Number.isSafeInteger(n),'Unsafe macro aggregate');return n},sum=(xs,f)=>xs.reduce((n,x)=>safe(n+f(x)),0),cmp=(a,b)=>a<b?-1:a>b?1:0;
 req(s?.synthetic===true&&s.authority==='minute-calendar'&&!s.calendar.archive&&nat(s.calendar.minute)&&s.economy?.accounts&&s.career,'Invalid macro context');
 const st=structuredClone(s),w=st.calendar,now=w.minute,people=Object.keys(st.economy.accounts).sort(cmp),accounts=people.map(id=>reconcileEconomy(st,id));
 req(accounts.every(a=>a?.ok),'Unreconciled household account');
 const contracts=st.businessContracts??[],firms=contracts.map(h=>businessEconomyReview(st,h.businessId));
 req(firms.every(x=>x?.ok),'Unreconciled business account');
 const supply=businessSupplyReview(st),banking=savingsBankReview(st),credit=personalCreditReview(st);
 req(supply.ok&&banking.ok&&credit.ok,'Unreconciled intersector account');
 const closed=new Set((w.businessLiquidations??[]).map(e=>e.businessId)),winding=new Set((w.businessWindDowns??[]).map(e=>e.businessId));
 const bookings=new Map(w.bookings.map(b=>[b.id,b])),sales=[];
 for(const l of w.legs){
  if(l.type!=='event'||l.status!=='completed')continue;
  const e=w.catalog[bookings.get(l.bookingId)?.eventId];
  if(!e)throw Error('Missing macro event');
  const isProduct=l.bookingId.startsWith('["9d48-product",'),isUsed=l.bookingId.startsWith('["9d40-outfit",')&&e.outfitPurchase?.secondhand?.business;
  if(!isProduct&&!isUsed)continue;
  const businessId=isProduct?e.businessProduct?.businessId:e.outfitPurchase.secondhand.business.id,units=isProduct?e.businessProduct?.units:e.outfitPurchase.count;
  req(contracts.some(h=>h.businessId===businessId&&(isProduct?h.products?.some(p=>p.eventId===e.id):h.listingIds.includes(e.id)))&&nat(units)&&units>0&&nat(l.priceOre)&&l.priceOre===(isProduct?retailPriceAt(w,e.id,JSON.parse(l.bookingId)[1]):e.priceOre)&&nat(l.end)&&l.end<=now,'Invalid completed retail transaction');
  sales.push({ref:l.id,actorId:l.actorId,businessId,productId:e.id,kind:isProduct?'produced':'secondhand',units,amountOre:l.priceOre,minute:l.end});
 }
 req(new Set(sales.map(x=>x.ref)).size===sales.length,'Duplicate retail evidence');
 const retail=sum(sales,x=>x.amountOre),gross=sum(firms,x=>x.receiptsOre),wholesale=supply.paidOre;
 req(gross-wholesale===retail,'Retail and wholesale receipts do not reconcile');
 const freightPaid=sum(firms,x=>x.freight?.paidOre??0),freightReceived=sum(firms,x=>x.freight?.receivedOre??0);
 req(freightPaid===freightReceived,'Unreconciled freight transfers');
 const producedSales=sum(sales.filter(x=>x.kind==='produced'),x=>x.amountOre),usedSales=retail-producedSales;
 const acquisition=sum(firms,x=>x.payoutOre),estate=sum(firms,x=>x.estateReceiptsOre??0);
 const investment=sum(firms,x=>x.equipmentInvestmentOre??0),depreciation=sum(firms,x=>x.depreciationOre??0),equipmentBookValueOre=sum(firms,x=>x.equipmentBookValueOre??0);
 req(investment===sum(w.businessEquipment??[],x=>x.costOre)&&investment===depreciation+equipmentBookValueOre,'Unreconciled equipment accounts');
 const maintenance=sum(firms,x=>x.maintenanceExpenseOre??0);
 req(maintenance===sum(w.equipmentMaintenance??[],x=>x.costOre),'Unreconciled equipment maintenance');
 const training=sum(firms,x=>x.trainingExpenseOre??0);
 req(training===sum(w.businessTrainingSponsorships??[],x=>x.tuitionOre),'Unreconciled training expenses');
 const capital=sum(firms,x=>x.contributedCapitalOre??0),dividends=sum(firms,x=>x.dividendsPaidOre??0),formation=sum(firms,x=>x.formationCostOre??0);
 req(capital===sum(w.businessCapital??[],x=>x.amountOre)&&dividends===sum(w.businessDividends??[],x=>x.amountOre)&&estate===sum(accounts,x=>x.estateSpentOre??0),'Unreconciled capital or estate flows');
 const wages=sum(firms,x=>x.payroll?.paidWageOre??0),earned=sum(firms,x=>x.payroll?.earnedWageOre??0);
 const householdWages=sum(accounts,x=>x.paidWagesOre),householdEarned=sum(accounts,x=>x.earnedOre);
 req(wages<=householdWages&&earned<=householdEarned,'Unreconciled sector wages');
 const cash=sum(accounts,x=>x.balanceOre),firmCash=sum(firms,x=>x.balanceOre),bankCash=banking.cashOre;
 const activeCareer=new Set(Object.entries(st.career.actors).filter(([,a])=>a.jobId!==null).map(([id])=>id));
 const fixed=new Set(people.filter(id=>{const work=st.profiles[id]?.economyPolicy?.work,b=w.catalog[work?.eventId]?.businessEmployment?.businessId;return !!work&&!Object.hasOwn(st.career.actors,id)&&!winding.has(b);}));
 const drivers=new Set(people.filter(id=>{const f=st.profiles[id]?.freightEmployment;return f?.synthetic===true&&!winding.has(f.carrierId);}));
 const employed=new Set([...activeCareer,...fixed,...drivers]),careerParticipants=Object.keys(st.career.actors).length,unemployed=careerParticipants-activeCareer.size;
 const outputs=firms.flatMap(f=>(f.production??[]).map(p=>({businessId:f.businessId,productId:p.eventId,produced:p.produced,retailSold:p.sold,wholesaleSold:p.wholesaleSold??0,estateSold:p.estateSold??0,available:p.available,reserved:p.reserved+(p.wholesaleReserved??0)})));
 req(outputs.every(p=>[p.produced,p.retailSold,p.wholesaleSold,p.estateSold,p.available,p.reserved].every(nat)&&p.produced===p.retailSold+p.wholesaleSold+p.estateSold+p.available+p.reserved),'Unreconciled output quantities');
 const householdSpent=sum(accounts,x=>x.spentOre),totalCash=safe(cash+firmCash+bankCash);
 return {synthetic:true,authority:'read-only',minute:now,population:Object.keys(w.agents).length,
  labor:{careerParticipants,careerEmployed:activeCareer.size,careerUnemployed:unemployed,careerUnemploymentRate:careerParticipants?unemployed/careerParticipants:null,observedEmployed:employed.size,fixedJobs:fixed.size,freightContracts:drivers.size,paidWorkMinutes:sum(accounts,x=>x.workMinutes)},
  businesses:{total:firms.length,operating:firms.filter(f=>!winding.has(f.businessId)).length,windingDown:firms.filter(f=>winding.has(f.businessId)&&!closed.has(f.businessId)).length,liquidated:closed.size,newlyEstablished:(w.businessFormations??[]).length},
  stocks:{householdCashOre:cash,businessCashOre:firmCash,bankCashOre:bankCash,observedCashOre:totalCash,bankDepositsOre:banking.depositLiabilityOre,bankEquityOre:banking.equityOre,bankLossAllowanceOre:sum(banking.banks,x=>x.lossAllowanceOre??0),bankLoanPrincipalOre:sum(banking.loans,x=>x.outstandingPrincipalOre),personalLoanPrincipalOre:credit.principalOutstandingOre,householdArrearsOre:sum(accounts,x=>x.arrearsOre),businessArrearsOre:sum(firms,x=>x.operations?.arrearsOre??0)},
  flows:{grossBusinessSalesOre:gross,intermediateWholesaleOre:wholesale,householdRetailOre:retail,producedRetailOre:producedSales,secondhandRetailOre:usedSales,intermediateFreightOre:freightPaid,usedGoodsAcquisitionOre:acquisition,estateProceedsOre:estate,householdCalendarDebitsOre:householdSpent,householdWagesOre:householdWages,householdEarnedOre:householdEarned,businessWagesOre:wages,businessEarnedOre:earned,aidOre:sum(accounts,x=>x.aidOre),paidInCapitalOre:capital,dividendsOre:dividends,formationExpenseOre:formation,...(training?{trainingExpenseOre:training}:{}),...(investment?{equipmentInvestmentOre:investment,depreciationOre:depreciation}:{}),...(maintenance?{maintenanceExpenseOre:maintenance}:{}),businessBillsPaidOre:sum(firms,x=>x.operations?.paidOre??0),householdBillsPaidOre:sum(accounts,x=>x.billsPaidOre)},
  enterpriseResults:firms.map(f=>({businessId:f.businessId,operatingCostsAssessedOre:f.operations?.assessedOre??0,formationExpenseOre:f.formationCostOre??0,...(f.trainingExpenseOre?{trainingExpenseOre:f.trainingExpenseOre}:{}),...(f.equipmentInvestmentOre?{equipmentInvestmentOre:f.equipmentInvestmentOre,depreciationOre:f.depreciationOre,equipmentBookValueOre:f.equipmentBookValueOre}:{}),...(f.maintenanceExpenseOre?{maintenanceExpenseOre:f.maintenanceExpenseOre}:{}),earnedWagesOre:f.payroll?.earnedWageOre??0,operatingResultOre:safe(f.receiptsOre-f.payoutOre-(f.operations?.assessedOre??0)-(f.payroll?.earnedWageOre??0)-(f.materials?.paidOre??0)+(f.freight?.receivedOre??0)-(f.freight?.paidOre??0)-(f.trainingExpenseOre??0)-(f.depreciationOre??0)-(f.maintenanceExpenseOre??0)),arrearsOre:f.operations?.arrearsOre??0,bankInterestPaidOre:f.financing?.loanInterestPaidOre??0,liquidated:closed.has(f.businessId)})),
  outputs,sales:sales.sort((a,b)=>a.minute-b.minute||cmp(a.ref,b.ref)),ok:true,scope:'Observed synthetic sector stocks and cumulative flows; retail turnover net of intermediate sales is not GDP; excludes unpriced inventory, external sectors and unobserved services. Career unemployment is not a population-wide official rate.'};
}
// Compare equal length, consecutive observed periods using three snapshots.
// Growth is measured retail turnover growth, never a GDP growth claim.
export function societyMacroPeriods(a,b,c){
 const req=(ok,msg)=>{if(!ok)throw Error(msg)},safe=n=>{req(Number.isSafeInteger(n),'Unsafe period delta');return n};
 req([a,b,c].every(x=>x?.synthetic===true&&x.authority==='read-only'&&x.ok&&Number.isSafeInteger(x.minute)&&x.flows&&Array.isArray(x.sales))&&a.minute<b.minute&&b.minute<c.minute&&b.minute-a.minute===c.minute-b.minute,'Equal consecutive observed periods required');
 const period=(start,end)=>{
  const old=new Map(start.sales.map(x=>[x.ref,x]));
  req(old.size===start.sales.length&&end.sales.filter(x=>old.has(x.ref)).length===old.size&&end.sales.every(x=>!old.has(x.ref)||JSON.stringify(old.get(x.ref))===JSON.stringify(x)),'Changed prior retail history');
  const rows=end.sales.filter(x=>!old.has(x.ref));
  req(rows.every(x=>x.minute>start.minute&&x.minute<=end.minute),'Invalid period retail chronology');
  const optional=['trainingExpenseOre','equipmentInvestmentOre','depreciationOre','maintenanceExpenseOre'];
  const keys=[...new Set([...Object.keys(start.flows),...optional.filter(k=>Object.hasOwn(end.flows,k))])];
  const flows=Object.fromEntries(keys.map(k=>{const v=safe(optional.includes(k)?(end.flows[k]??0)-(start.flows[k]??0):end.flows[k]-start.flows[k]);req(v>=0,'Reversed cumulative flow');return [k,v];}));
  req(rows.reduce((n,x)=>safe(n+x.amountOre),0)===flows.householdRetailOre,'Unreconciled period retail');
  return {fromMinute:start.minute,toMinute:end.minute,flows,sales:rows,employmentChange:end.labor.observedEmployed-start.labor.observedEmployed};
 };
 const first=period(a,b),second=period(b,c);
 const basket=rows=>{const m=new Map();for(const r of rows.filter(x=>x.kind==='produced')){const key=JSON.stringify([r.businessId,r.productId]),v=m.get(key)??{units:0,amountOre:0};v.units=safe(v.units+r.units);v.amountOre=safe(v.amountOre+r.amountOre);m.set(key,v);}return m;};
 const p=basket(first.sales),q=basket(second.sales);
 let baseValue=0,currentValue=0,baseAll=0,matched=0;
 for(const [key,v] of p){baseAll=safe(baseAll+v.amountOre);const w=q.get(key);if(!w||!w.units||!v.units)continue;matched++;baseValue=safe(baseValue+v.amountOre);currentValue+=v.units*w.amountOre/w.units;}
 const index=baseValue?100*currentValue/baseValue:null;
 return {synthetic:true,authority:'read-only',first,second,retailTurnoverGrowth:first.flows.householdRetailOre?second.flows.householdRetailOre/first.flows.householdRetailOre-1:null,matchedProducedPriceIndex:index,matchedPriceChange:index===null?null:index/100-1,matchedProducts:matched,baseBasketCoverage:baseAll?baseValue/baseAll:null,scope:'Matched produced-goods transaction prices weighted by first-period quantities; not a consumer price index. No observed common basket means no price-change estimate.'};
}

// 9D-51B: immutable chronological checkpoints and descriptive cycle signals.
// A checkpoint is an observation, not a stimulus to the economic engine.
// Missing observations and unmatched prices cannot be filled by forecasts.
export function recordSocietyMacroCheckpoint(s,history=[],{intervalMinutes=10080}={}){
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 req(Array.isArray(history)&&Number.isSafeInteger(intervalMinutes)&&intervalMinutes>0,'Invalid macro checkpoint interval');
 const current=societyMacroReview(s);
 for(let i=0;i<history.length;i++){
  const h=history[i];
  req(h?.synthetic===true&&h.authority==='read-only'&&h.ok&&Number.isSafeInteger(h.minute)&&h.minute>=0&&Array.isArray(h.outputs)&&Array.isArray(h.enterpriseResults)&&Array.isArray(h.sales)&&h.flows&&h.stocks&&h.labor,'Invalid historical checkpoint');
  if(i)req(h.minute-history[i-1].minute===intervalMinutes,'Missing or unordered historical checkpoint');
 }
 const last=history.at(-1);
 if(last&&last.minute===current.minute){
  req(JSON.stringify(last)===JSON.stringify(current),'Conflicting observation at same minute');
  return structuredClone(history);
 }
 if(last)req(current.minute-last.minute===intervalMinutes,'Next checkpoint must be exactly one interval later');
 const next=[...structuredClone(history),current];
 if(next.length>=3)societyCycleReview(next.slice(-3));
 return next;
}
export function societyCycleReview(history,{minimumBasketCoverage=.75,changeThreshold=.02}={}){
 const req=(ok,msg)=>{if(!ok)throw Error(msg)},nat=x=>Number.isSafeInteger(x)&&x>=0,safe=x=>{req(Number.isSafeInteger(x),'Unsafe cycle amount');return x},sum=(a,f)=>a.reduce((n,x)=>safe(n+f(x)),0);
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 req(Array.isArray(history)&&history.length>=3&&Number.isFinite(minimumBasketCoverage)&&minimumBasketCoverage>=0&&minimumBasketCoverage<=1&&Number.isFinite(changeThreshold)&&changeThreshold>=0&&changeThreshold<=1,'Invalid cycle parameters');
 const step=history[1].minute-history[0].minute;
 req(Number.isSafeInteger(step)&&step>0,'Invalid cycle interval');
 const key=r=>JSON.stringify([r.businessId,r.productId]);
 for(let i=0;i<history.length;i++){
  const h=history[i];
  req(h?.synthetic===true&&h.authority==='read-only'&&h.ok&&nat(h.minute)&&nat(h.population)&&h.labor&&h.stocks&&h.flows&&Array.isArray(h.outputs)&&Array.isArray(h.enterpriseResults)&&Array.isArray(h.sales),'Invalid cycle checkpoint');
  if(i)req(h.minute-history[i-1].minute===step&&h.population===history[0].population&&h.labor.careerParticipants===history[0].labor.careerParticipants,'Inconsistent time interval or population');
  req(new Set(h.outputs.map(key)).size===h.outputs.length&&h.outputs.every(p=>['produced','retailSold','wholesaleSold','estateSold','available','reserved'].every(k=>nat(p[k]))&&p.produced===p.retailSold+p.wholesaleSold+p.estateSold+p.available+p.reserved),'Invalid output history');
  req(new Set(h.enterpriseResults.map(x=>x.businessId)).size===h.enterpriseResults.length&&h.enterpriseResults.every(x=>Number.isSafeInteger(x.operatingResultOre)&&nat(x.arrearsOre)&&typeof x.liquidated==='boolean'),'Invalid enterprise history');
  req(['householdCashOre','bankDepositsOre','householdArrearsOre','businessArrearsOre','bankLossAllowanceOre'].every(k=>nat(h.stocks[k]))&&nat(h.labor.observedEmployed)&&h.labor.observedEmployed<=h.population&&nat(h.labor.careerUnemployed),'Invalid sector stocks');
  req(new Set(h.sales.map(x=>x.ref)).size===h.sales.length&&h.sales.every(x=>nat(x.minute)&&x.minute<=h.minute&&nat(x.units)&&x.units>0&&nat(x.amountOre)),'Invalid price history');
 }
 function outputPeriod(a,b){
  const old=new Map(a.outputs.map(x=>[key(x),x])),next=new Map(b.outputs.map(x=>[key(x),x]));
  req([...old.keys()].every(k=>next.has(k)),'Missing historical product');
  return [...next].sort(([x],[y])=>cmp(x,y)).map(([k,p])=>{
   const q=old.get(k)??{produced:0,retailSold:0,wholesaleSold:0,estateSold:0,available:0,reserved:0};
   const produced=safe(p.produced-q.produced),retail=safe(p.retailSold-q.retailSold),wholesale=safe(p.wholesaleSold-q.wholesaleSold),estate=safe(p.estateSold-q.estateSold);
   req([produced,retail,wholesale,estate].every(nat),'Reversed production history');
   const stockChange=safe(p.available+p.reserved-q.available-q.reserved);
   req(stockChange===produced-retail-wholesale-estate,'Unbalanced period inventory');
   return {businessId:p.businessId,productId:p.productId,produced,retailSold:retail,wholesaleSold:wholesale,estateSold:estate,stockChange,endingStock:p.available+p.reserved,commercialSales:retail+wholesale};
  });
 }
 function firmsPeriod(a,b){
  const old=new Map(a.enterpriseResults.map(x=>[x.businessId,x])),next=new Map(b.enterpriseResults.map(x=>[x.businessId,x]));
  req([...old.keys()].every(k=>next.has(k)),'Missing historical enterprise');
  const rows=[...next].sort(([x],[y])=>cmp(x,y)).map(([id,p])=>({businessId:id,resultOre:safe(p.operatingResultOre-(old.get(id)?.operatingResultOre??0)),arrearsOre:p.arrearsOre,liquidated:p.liquidated}));
  return {rows,resultOre:sum(rows,x=>x.resultOre),lossMaking:rows.filter(x=>x.resultOre<0).length,withArrears:rows.filter(x=>x.arrearsOre>0).length};
 }
 const growth=(a,b)=>a>0?b/a-1:null,signal=x=>x===null?null:x>changeThreshold?1:x< -changeThreshold?-1:0;
 const series=[];
 for(let i=2;i<history.length;i++){
  const a=history[i-2],b=history[i-1],c=history[i],m=societyMacroPeriods(a,b,c);
  const first=outputPeriod(a,b),second=outputPeriod(b,c),previous=new Map(first.map(x=>[key(x),x]));
  const products=second.map(p=>{
   const q=previous.get(key(p)),prior=q?.commercialSales??0;
   return {...p,previousCommercialSales:prior,salesGrowth:growth(prior,p.commercialSales),inventoryPressure:p.stockChange>0&&p.produced>p.commercialSales?'building':p.stockChange<0?'drawing-down':'stable'};
  });
  const priorFirms=firmsPeriod(a,b),currentFirms=firmsPeriod(b,c);
  const nominalWageGrowth=growth(m.first.flows.householdWagesOre,m.second.flows.householdWagesOre);
  const usablePrices=m.matchedProducedPriceIndex!==null&&m.matchedProducedPriceIndex>0&&m.baseBasketCoverage>=minimumBasketCoverage;
  const realWageGrowth=usablePrices&&nominalWageGrowth!==null?(1+nominalWageGrowth)/(m.matchedProducedPriceIndex/100)-1:null;
  const realRetailGrowth=usablePrices&&m.retailTurnoverGrowth!==null&&m.first.flows.secondhandRetailOre===0&&m.second.flows.secondhandRetailOre===0?(1+m.retailTurnoverGrowth)/(m.matchedProducedPriceIndex/100)-1:null;
  const employmentChange=c.labor.observedEmployed-b.labor.observedEmployed;
  const employmentSignal=employmentChange>0?1:employmentChange<0?-1:0;
  // Require two independent, directional observations. Nominal turnover
  // alone cannot establish a real economic expansion or recession.
  const direction=signal(realRetailGrowth),phase=direction===null?'insufficient-price-evidence':direction===1&&employmentSignal>=0?'expansion':direction===-1&&employmentSignal<=0?'contraction':direction===0&&employmentSignal===0?'stable':'mixed';
  const cashChange=safe(c.stocks.householdCashOre-b.stocks.householdCashOre),depositChange=safe(c.stocks.bankDepositsOre-b.stocks.bankDepositsOre);
  series.push({fromMinute:b.minute,toMinute:c.minute,phase,retailTurnoverGrowth:m.retailTurnoverGrowth,realRetailGrowth,nominalWageGrowth,realWageGrowth,matchedProducedPriceIndex:m.matchedProducedPriceIndex,baseBasketCoverage:m.baseBasketCoverage,priceEvidenceSufficient:usablePrices,employmentChange,careerUnemploymentRate:c.labor.careerUnemploymentRate,householdLiquidFundsChangeOre:safe(cashChange+depositChange),householdArrearsChangeOre:safe(c.stocks.householdArrearsOre-b.stocks.householdArrearsOre),businessArrearsChangeOre:safe(c.stocks.businessArrearsOre-b.stocks.businessArrearsOre),bankLossAllowanceChangeOre:safe(c.stocks.bankLossAllowanceOre-b.stocks.bankLossAllowanceOre),previousOperatingResultOre:priorFirms.resultOre,operatingResultOre:currentFirms.resultOre,lossMakingBusinesses:currentFirms.lossMaking,businessesWithArrears:currentFirms.withArrears,products,firmResults:currentFirms.rows});
 }
 return {synthetic:true,authority:'read-only',intervalMinutes:step,observations:history.length,minimumBasketCoverage,changeThreshold,series,latest:series.at(-1),scope:'Descriptive matched-produced-goods turnover and wage indicators, not GDP, CPI or statutory recession. Liquid funds changes include financing and transfers, not measured savings. Observations do not modify behavior or prices.'};
}


// 9D-51D5: fixed, explicitly authored basket of produced retail packs.
// Quoted prices and physical stock availability are different observations.
// Never claim this limited basket is a national or full household CPI.
export function retailPurchasingPowerReview(a,b,c,{synthetic,basket}={}){
 const nat=n=>Number.isSafeInteger(n)&&n>=0,req=(ok,msg)=>{if(!ok)throw Error(msg)},safe=n=>{req(nat(n),'Unsafe purchasing power aggregate');return n};
 req(synthetic===true&&Array.isArray(basket)&&basket.length>0&&basket.length<=100&&new Set(basket.map(x=>x?.productId)).size===basket.length&&basket.every(x=>typeof x?.productId==='string'&&x.productId.length&&nat(x.packs)&&x.packs>0&&x.packs<=10000),'Invalid fixed retail basket');
 const states=[a,b,c].map(s=>structuredClone(s)),macro=states.map(s=>societyMacroReview(s)),periods=societyMacroPeriods(...macro);
 const [first,base,current]=states,ids=Object.keys(base.economy.accounts).sort();
 req(states.every(s=>JSON.stringify(Object.keys(s.economy.accounts).sort())===JSON.stringify(ids)),'Changed household population');
 for(const s of states)validateRetailPrices(s.calendar);
 for(let i=1;i<states.length;i++){
  const older=states[i-1].calendar,newer=states[i].calendar,history=older.retailPriceHistory??[];
  req(JSON.stringify((newer.retailPriceHistory??[]).slice(0,history.length))===JSON.stringify(history)&&(newer.retailPriceHistory??[]).slice(history.length).every(q=>q.publishedMinute>=older.minute),'Rewritten price history');
 }
 const product=(s,id)=>s.calendar.catalog[id],firm=(s,id)=>s.businessContracts?.find(h=>h.businessId===id),active=(s,id)=>!(s.calendar.businessWindDowns??[]).some(q=>q.businessId===id)&&!(s.calendar.businessLiquidations??[]).some(q=>q.businessId===id);
 const rows=basket.map(({productId,packs})=>{
  const p=product(base,productId),q=product(current,productId),h=p?.businessProduct;
  req(p?.kind==='business-purchase'&&h?.synthetic===true&&firm(base,h.businessId)?.products.some(x=>x.eventId===productId)&&active(base,h.businessId),'Missing base basket product');
  const basePriceOre=retailPriceAt(base.calendar,productId,base.calendar.minute),baseCostOre=safe(basePriceOre*packs);
  const matched=q?.kind==='business-purchase'&&q.businessProduct?.synthetic===true&&q.businessProduct.businessId===h.businessId&&q.businessProduct.units===h.units&&q.priceOre===p.priceOre&&q.placeId===p.placeId&&firm(current,h.businessId)?.products.some(x=>x.eventId===productId)&&active(current,h.businessId);
  const priceOre=matched?retailPriceAt(current.calendar,productId,current.calendar.minute):null;
  const stock=macro[2].outputs.find(x=>x.productId===productId&&x.businessId===h.businessId);
  return {productId,businessId:h.businessId,packs,unitsPerPack:h.units,basePriceOre,priceOre,baseCostOre,costOre:priceOre===null?null:safe(priceOre*packs),available:matched===true&&!!stock&&stock.available>=safe(h.units*packs)};
 });
 const sum=(xs,f)=>xs.reduce((n,x)=>safe(n+f(x)),0),baseBasketOre=sum(rows,r=>r.baseCostOre),matched=rows.filter(r=>r.costOre!==null),coverage=sum(matched,r=>r.baseCostOre)/baseBasketOre;
 const basketOre=matched.length===rows.length?sum(rows,r=>r.costOre):null,priceIndex=basketOre===null?null:100*basketOre/baseBasketOre,priceChange=priceIndex===null?null:priceIndex/100-1;
 const households=ids.map(actorId=>{
  const [x,y,z]=states.map(s=>reconcileEconomy(s,actorId));
  req([x,y,z].every(r=>r.ok),'Unreconciled purchasing power account');
  const previousPaidOre=safe(y.paidWagesOre-x.paidWagesOre),paidOre=safe(z.paidWagesOre-y.paidWagesOre),previousEarnedOre=safe(y.earnedOre-x.earnedOre),earnedOre=safe(z.earnedOre-y.earnedOre);
  const nominalWageGrowth=previousEarnedOre?earnedOre/previousEarnedOre-1:null;
  return {actorId,previousPaidOre,paidOre,previousEarnedOre,earnedOre,nominalWageGrowth,realWageGrowth:priceIndex!==null&&nominalWageGrowth!==null?(1+nominalWageGrowth)/(priceIndex/100)-1:null,baseCashOre:y.balanceOre,cashOre:z.balanceOre,baseCashBaskets:y.balanceOre/baseBasketOre,cashBaskets:basketOre===null?null:z.balanceOre/basketOre,previousEarnedBaskets:previousEarnedOre/baseBasketOre,earnedBaskets:basketOre===null?null:earnedOre/basketOre};
 });
 const previousEarnedOre=sum(households,r=>r.previousEarnedOre),earnedOre=sum(households,r=>r.earnedOre),nominalWageGrowth=previousEarnedOre?earnedOre/previousEarnedOre-1:null;
 return {synthetic:true,authority:'read-only',fromMinute:base.calendar.minute,toMinute:current.calendar.minute,baseBasketOre,basketOre,priceIndex,priceChange,coverage,allItemsAvailable:rows.every(r=>r.available),rows,households,previousEarnedOre,earnedOre,nominalWageGrowth,realWageGrowth:priceIndex!==null&&nominalWageGrowth!==null?(1+nominalWageGrowth)/(priceIndex/100)-1:null,retailTurnoverGrowth:periods.retailTurnoverGrowth,scope:'Fixed produced-goods quoted-price basket, not full CPI. Earned wage totals include hours worked; not hourly wage rates. Cash baskets are theoretical gross cash purchasing power, not spendable budget or a purchase reservation.'};
}
