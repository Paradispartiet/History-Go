// 8G-1: synthetic household ledger, wages and assistance; not Norwegian benefit rules.
// All amounts are integer ore. The isolated calendar remains the balance authority.
import {reserve} from './calendar-engine.mjs';
const DAY=1440, own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const money=n=>Number.isSafeInteger(n)&&n>=0;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const sum=(a,b)=>{const n=a+b;if(!money(n))throw Error('Unsafe ledger amount');return n;};
function valid(p){
 if(!p||!['foodReserveOre','aidDailyCapOre','rentOre','fixedOre'].every(k=>money(p[k])))return false;
 const w=p.work;
 return w==null||typeof w.eventId==='string'&&money(w.wageOrePerHour)&&Array.isArray(w.weekdays)&&w.weekdays.length>0&&new Set(w.weekdays).size===w.weekdays.length&&w.weekdays.every(d=>Number.isInteger(d)&&d>=0&&d<7)&&Number.isInteger(w.startMinute)&&Number.isInteger(w.endMinute)&&w.startMinute>=0&&w.startMinute<w.endMinute&&w.endMinute<=DAY;
}
export function initializeEconomy(s){
 if(s.synthetic!==true)throw Error('Synthetic economy only');
 if(s.economy)return;
 const accounts=Object.create(null);
 for(const [id,p] of Object.entries(s.profiles)){
  if(p.economyPolicy==null)continue;
  if(!valid(p.economyPolicy)||!money(s.calendar.agents[id].balanceOre))throw Error('Invalid economy policy');
  accounts[id]={openingBalanceOre:s.calendar.agents[id].balanceOre,earnedOre:0,unpaidOre:0,paidWagesOre:0,aidOre:0,billsAssessedOre:0,billsPaidOre:0,arrearsOre:0,workMinutes:0,reservations:[],entries:[]};
 }
 s.economy={version:1,lastDay:Math.floor(s.calendar.minute/DAY),accounts};
}
function account(s,id){return own(s.economy?.accounts??{},id)?s.economy.accounts[id]:null;}
function pending(w,id){return w.legs.filter(l=>l.actorId===id&&l.status==='pending').reduce((n,l)=>sum(n,l.priceOre),0);}
// For optional leisure, preserve the configured cash floor as well as all existing reservations.
export function canSpendDiscretionary(s,id,extraOre){
 if(!money(extraOre))return false;
 const a=account(s,id);if(!a)return true;
 return s.calendar.agents[id].balanceOre-pending(s.calendar,id)-extraOre>=s.profiles[id].economyPolicy.foodReserveOre;
}
function route(w,a,from,to){
 return w.routes.filter(r=>r.from===from&&r.to===to&&a.modes.includes(r.mode)&&money(r.costOre)&&Number.isSafeInteger(r.minutes)&&r.minutes>0).sort((a,b)=>a.costOre-b.costOre||a.minutes-b.minutes||cmp(a.id,b.id))[0];
}
export function planWork(s,limit=120){
 const now=s.calendar.minute,minute=now%DAY,weekday=Math.floor(now/DAY)%7;
 const ids=Object.keys(s.economy.accounts).sort(cmp),offset=s.decisions%Math.max(1,ids.length);
 for(const id of [...ids.slice(offset),...ids.slice(0,offset)]){
  const p=s.profiles[id].economyPolicy,w=p.work,a=s.calendar.agents[id],ledger=account(s,id);
  if(!w||!w.weekdays.includes(weekday)||minute<w.startMinute||minute>=w.endMinute||a.placeId===null||s.calendar.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status)))continue;
  const e=own(s.calendar.catalog,w.eventId)?s.calendar.catalog[w.eventId]:null;
  if(!e||e.kind!=='work'||e.priceOre!==0||!Number.isSafeInteger(e.durationMinutes)||e.durationMinutes<=0)continue;
  const out=a.placeId===e.placeId?null:route(s.calendar,a,a.placeId,e.placeId),back=a.homeId===e.placeId?null:route(s.calendar,a,e.placeId,a.homeId);
  if(a.placeId!==e.placeId&&!out||a.homeId!==e.placeId&&!back)continue;
  const start=now+(out?.minutes??0);
  if(start+e.durationMinutes>now-minute+w.endMinute||start+e.durationMinutes+(back?.minutes??0)>now+limit)continue;
  const wage=Math.floor(w.wageOrePerHour*e.durationMinutes/60);
  if(!money(wage)||!Number.isSafeInteger(w.wageOrePerHour*e.durationMinutes))throw Error('Unsafe wage');
  const bookingId=JSON.stringify(['work8g',id,now]);
  const spec={...(out?{outRoute:out.id}:{}),...(back?{returnRoute:back.id}:{})};
  const result=reserve(s.calendar,{bookingId,eventId:e.id,start,members:[id],accepted:[id],travel:{[id]:spec}});
  if(result.ok){s.calendar=result.world;ledger.reservations.push({bookingId,eventId:e.id,wageOre:wage,minutes:e.durationMinutes,credited:false});}
 }
}
function entry(a,kind,minute,amountOre,ref=null){a.entries.push({kind,minute,amountOre,ref});}
export function observeEconomy(s){
 const now=s.calendar.minute;
 for(const [id,l] of Object.entries(s.economy.accounts)){
  const a=s.calendar.agents[id],p=s.profiles[id].economyPolicy;
  for(const r of l.reservations){
   if(r.credited)continue;
   const b=s.calendar.bookings.find(b=>b.id===r.bookingId&&b.eventId===r.eventId&&b.members.length===1&&b.members[0]===id);
   const leg=b&&s.calendar.legs.find(q=>q.bookingId===b.id&&q.actorId===id&&q.type==='event'&&q.status==='completed'&&q.end-q.start===r.minutes);
   if(!leg)continue;
   l.earnedOre=sum(l.earnedOre,r.wageOre);l.unpaidOre=sum(l.unpaidOre,r.wageOre);l.workMinutes=sum(l.workMinutes,r.minutes);r.credited=true;
   entry(l,'wage-earned',leg.end,r.wageOre,r.bookingId);
  }
  const day=Math.floor(now/DAY);
  if(day<=s.economy.lastDay)continue;
  if(now%DAY!==0||day!==s.economy.lastDay+1)throw Error('Economy requires daily settlement boundaries');
  if(day%7===0&&l.unpaidOre){
   const n=l.unpaidOre;a.balanceOre=sum(a.balanceOre,n);l.paidWagesOre=sum(l.paidWagesOre,n);l.unpaidOre=0;entry(l,'payroll',now,n);
  }
  const committed=pending(s.calendar,id);
  const support=Math.min(p.aidDailyCapOre,Math.max(0,p.foodReserveOre+committed-a.balanceOre));
  if(support){a.balanceOre=sum(a.balanceOre,support);l.aidOre=sum(l.aidOre,support);entry(l,'assistance',now,support);}
  if(day%30===0){
   const due=sum(p.rentOre,p.fixedOre);l.billsAssessedOre=sum(l.billsAssessedOre,due);l.arrearsOre=sum(l.arrearsOre,due);entry(l,'bills-assessed',now,due);
  }
  const paid=Math.min(l.arrearsOre,Math.max(0,a.balanceOre-p.foodReserveOre-committed));
  if(paid){a.balanceOre-=paid;l.billsPaidOre=sum(l.billsPaidOre,paid);l.arrearsOre-=paid;entry(l,'bills-paid',now,paid);}
 }
 s.economy.lastDay=Math.floor(now/DAY);
}
export function reconcileEconomy(s,id){
 const l=account(s,id);if(!l)return null;
 const a=s.calendar.agents[id],spentOre=s.calendar.legs.filter(q=>q.actorId===id&&['active','completed'].includes(q.status)).reduce((n,q)=>sum(n,q.priceOre),0);
 const totalSpentOre=sum(spentOre,s.calendar.archive?.spentByActor?.[id]??0);
 const expected=l.openingBalanceOre+l.paidWagesOre+l.aidOre-totalSpentOre-l.billsPaidOre;
 return {balanceOre:a.balanceOre,spentOre:totalSpentOre,expectedBalanceOre:expected,earnedOre:l.earnedOre,paidWagesOre:l.paidWagesOre,unpaidOre:l.unpaidOre,aidOre:l.aidOre,arrearsOre:l.arrearsOre,billsPaidOre:l.billsPaidOre,workMinutes:l.workMinutes,ok:expected===a.balanceOre&&l.earnedOre===l.paidWagesOre+l.unpaidOre&&l.billsAssessedOre===l.billsPaidOre+l.arrearsOre};
}
