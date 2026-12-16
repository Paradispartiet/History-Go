// Read-only, deterministic longitudinal metrics for the synthetic pilot.
import {reconcileEconomy} from './household-economy.mjs';
import {jobCapacity} from './career-education.mjs';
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
  const mark=marks.get(businessId),fresh=!!mark&&now-mark.minute<=maxMarkAgeMinutes;
  const totalMarkOre=fresh?safe(Number(BigInt(totalUnits)*BigInt(mark.priceOre)/BigInt(mark.units))):null;
  // Largest-remainder allocation preserves the aggregate mark exactly.
  const allocations=owners.map(x=>{
   const n=fresh?BigInt(totalMarkOre)*BigInt(x.units):0n,d=BigInt(totalUnits);
   return {...x,marketValueOre:fresh?Number(n/d):null,remainder:n%d};
  });
  if(fresh){
   let left=totalMarkOre-allocations.reduce((n,x)=>n+x.marketValueOre,0);
   allocations.sort((a,b)=>a.remainder>b.remainder?-1:a.remainder<b.remainder?1:cmp(a.id,b.id));
   for(const x of allocations)if(left>0){x.marketValueOre++;left--;}
  }
  for(const x of allocations)x.row.holdings.push({businessId,units:x.units,costOre:x.costOre,marketValueOre:x.marketValueOre,unrealizedGainOre:fresh?safe(x.marketValueOre-x.costOre):null,markStatus:fresh?'last-trade':mark?'stale':'unpriced'});
  companies.push({businessId,totalUnits,marketValueOre:totalMarkOre,markMinute:mark?.minute??null,markStatus:fresh?'last-trade':mark?'stale':'unpriced'});
 }
 const people=[...rows.values()].map(r=>{
  const priced=r.holdings.filter(h=>h.marketValueOre!==null),unpriced=r.holdings.filter(h=>h.marketValueOre===null);
  const markedAssetsOre=priced.reduce((n,h)=>safe(n+h.marketValueOre),0);
  return {...r,markedAssetsOre,unpricedCostOre:unpriced.reduce((n,h)=>safe(n+h.costOre),0),unpricedHoldings:unpriced.length,unrealizedGainOre:priced.reduce((n,h)=>safe(n+h.unrealizedGainOre),0),observedFinancialAssetsOre:safe(r.cashOre+markedAssetsOre),observedNetFinancialPositionOre:safe(r.cashOre+markedAssetsOre-r.arrearsOre)};
 });
 const sum=k=>people.reduce((n,p)=>safe(n+p[k]),0);
 const gini=values=>{const a=[...values].sort((a,b)=>a-b),total=a.reduce((n,x)=>safe(n+x),0);if(!total)return 0;return a.reduce((n,x,i)=>n+(2*(i+1)-a.length-1)*x,0)/(a.length*total);};
 return {synthetic:true,authority:'read-only',minute:now,people,companies,totals:{cashOre:sum('cashOre'),markedAssetsOre:sum('markedAssetsOre'),unpricedCostOre:sum('unpricedCostOre'),realizedGainOre:sum('realizedGainOre'),unrealizedGainOre:sum('unrealizedGainOre'),dividendsReceivedOre:sum('dividendsReceivedOre'),paidWagesOre:sum('paidWagesOre'),observedFinancialAssetsOre:sum('observedFinancialAssetsOre')},cashGini:gini(people.map(p=>p.cashOre)),observedAssetsGini:people.some(p=>p.unpricedHoldings)?null:gini(people.map(p=>p.observedFinancialAssetsOre)),scope:'Personal cash and priced paid-in-capital units only; excludes property, pensions, unpriced assets and other liabilities; last-trade marks are indicative and illiquid'};
}
