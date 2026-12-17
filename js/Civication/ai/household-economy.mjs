// 8G-1: synthetic household ledger, wages and assistance; not Norwegian benefit rules.
// All amounts are integer ore. The isolated calendar remains the balance authority.
import {reserve,employmentWageAt} from './calendar-engine.mjs';
const DAY=1440, own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const money=n=>Number.isSafeInteger(n)&&n>=0;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const sum=(a,b)=>{const n=a+b;if(!money(n))throw Error('Unsafe ledger amount');return n;};
function valid(p){
 if(!p||!['foodReserveOre','aidDailyCapOre','rentOre','fixedOre'].every(k=>money(p[k])))return false;
 const w=p.work;
 return w==null||typeof w.eventId==='string'&&money(w.wageOrePerHour)&&Array.isArray(w.weekdays)&&w.weekdays.length>0&&new Set(w.weekdays).size===w.weekdays.length&&w.weekdays.every(d=>Number.isInteger(d)&&d>=0&&d<7)&&Number.isInteger(w.startMinute)&&Number.isInteger(w.endMinute)&&w.startMinute>=0&&w.startMinute<w.endMinute&&w.endMinute<=DAY&&validBreak(w)&&validAfterWork(w)&&(w.continuousShift===undefined||w.continuousShift===false||w.continuousShift===true&&w.lunchBreak!==undefined);
}
// 9D-31: explicit co-residence contract. Existing personal rentOre/fixedOre
// are the agreed shares, not additional charges on top of the household bill.
function housingContracts(s){
 const groups=new Map();
 for(const [id,p] of Object.entries(s.profiles)){
  const e=p.economyPolicy,h=e?.sharedHousing;if(h===undefined)continue;
  if(!valid(e)||h?.synthetic!==true||typeof h.householdId!=='string'||!h.householdId.trim()||!Array.isArray(h.memberIds)||h.memberIds.length<2||h.memberIds.length>8||new Set(h.memberIds).size!==h.memberIds.length||!h.memberIds.includes(id)||!h.memberIds.every(x=>typeof x==='string'&&own(s.profiles,x))||!money(h.totalRentOre)||!money(h.totalFixedOre)||s.calendar.agents[id]?.kind!=='npc')throw Error('Invalid shared housing contract');
  const members=[...h.memberIds].sort(cmp),homeId=s.calendar.agents[id].homeId;
  const food=h.sharedFood;
  if(food!==undefined&&(food?.synthetic!==true||!money(food.weeklyBudgetOre)||!p.mealRhythm||!money(p.mealRhythm.weeklyBudgetOre)))throw Error('Invalid shared food budget');
  const pantry=food?.sharedPantry;
  if(pantry!==undefined&&(pantry?.synthetic!==true||!members.includes(pantry.custodianId)||!p.pantryPolicy||!p.cookingPolicy))throw Error('Invalid shared pantry policy');
  const mealIds=pantry?.mealEventIds;
  if(mealIds!==undefined&&(!Array.isArray(mealIds)||mealIds.length>40||new Set(mealIds).size!==mealIds.length||!mealIds.every(id=>typeof id==='string'&&id.trim())))throw Error('Invalid household meal consent');
  const record={householdId:h.householdId,homeId,members,totalRentOre:h.totalRentOre,totalFixedOre:h.totalFixedOre,...(food?{sharedFood:{weeklyBudgetOre:food.weeklyBudgetOre,...(pantry?{sharedPantry:{custodianId:pantry.custodianId,...(mealIds!==undefined?{mealEventIds:[...mealIds].sort(cmp)}:{})}}:{})}}:{})};
  const chores=h.chores;
  if(chores!==undefined){
   if(chores?.synthetic!==true||!Array.isArray(chores.eventIds)||chores.eventIds.length>40||new Set(chores.eventIds).size!==chores.eventIds.length||!chores.eventIds.every(x=>typeof x==='string'&&x.trim())||!Array.isArray(chores.acceptedEventIds)||new Set(chores.acceptedEventIds).size!==chores.acceptedEventIds.length||!chores.acceptedEventIds.every(x=>chores.eventIds.includes(x))||!money(chores.maxDailyMinutes)||chores.maxDailyMinutes>240||!money(chores.maxWeeklyMinutes)||chores.maxWeeklyMinutes>1680)throw Error('Invalid household chore policy');
   record.chores={eventIds:[...chores.eventIds].sort(cmp)};
   const needs=chores.needs;
   if(needs!==undefined){
    const tasks=['cleaning','dishes','laundry','tidying'];
    const fields=['opening','dailyIncrease','threshold','relief','openingSupplies','suppliesPerTask'];
    if(needs?.synthetic!==true||!fields.every(k=>needs[k]&&Object.keys(needs[k]).length===tasks.length&&tasks.every(t=>own(needs[k],t)&&money(needs[k][t])&&needs[k][t]<=100000))||tasks.some(t=>needs.threshold[t]===0||needs.relief[t]===0)||!money(needs.dishesPerHomeMeal)||needs.dishesPerHomeMeal>100)throw Error('Invalid household needs policy');
    record.chores.needs={...Object.fromEntries(fields.map(k=>[k,Object.fromEntries(tasks.map(t=>[t,needs[k][t]]))])),dishesPerHomeMeal:needs.dishesPerHomeMeal};
    const shopping=needs.shopping;
    if(shopping!==undefined){
     if(shopping?.synthetic!==true||!Array.isArray(shopping.eventIds)||!shopping.eventIds.length||shopping.eventIds.length>40||new Set(shopping.eventIds).size!==shopping.eventIds.length||!shopping.eventIds.every(x=>typeof x==='string'&&x.trim())||!Array.isArray(shopping.acceptedEventIds)||new Set(shopping.acceptedEventIds).size!==shopping.acceptedEventIds.length||!shopping.acceptedEventIds.every(x=>shopping.eventIds.includes(x))||!money(shopping.weeklyBudgetOre)||!money(shopping.personalWeeklyBudgetOre)||!money(shopping.maxTripOre)||!['reorderUnits','capacity'].every(k=>shopping[k]&&Object.keys(shopping[k]).length===tasks.length&&tasks.every(t=>own(shopping[k],t)&&money(shopping[k][t])&&shopping[k][t]<=100000))||tasks.some(t=>shopping.capacity[t]<needs.openingSupplies[t]||shopping.reorderUnits[t]>=shopping.capacity[t]))throw Error('Invalid household supply shopping policy');
     record.chores.needs.shopping={eventIds:[...shopping.eventIds].sort(cmp),weeklyBudgetOre:shopping.weeklyBudgetOre,reorderUnits:Object.fromEntries(tasks.map(t=>[t,shopping.reorderUnits[t]])),capacity:Object.fromEntries(tasks.map(t=>[t,shopping.capacity[t]]))};
    }
   }
  }
  const existing=groups.get(h.householdId);
  if(existing&&JSON.stringify(existing)!==JSON.stringify(record))throw Error('Inconsistent shared housing contract');
  groups.set(h.householdId,record);
 }
 const result=[...groups.values()].sort((a,b)=>cmp(a.householdId,b.householdId));
 for(const h of result){
  const shares=h.members.map(id=>{
   const p=s.profiles[id].economyPolicy;
   if(p?.sharedHousing?.householdId!==h.householdId||s.calendar.agents[id]?.homeId!==h.homeId)throw Error('Unconfirmed shared housing member');
   return {actorId:id,rentOre:p.rentOre,fixedOre:p.fixedOre};
  });
  if(shares.reduce((n,x)=>sum(n,x.rentOre),0)!==h.totalRentOre||shares.reduce((n,x)=>sum(n,x.fixedOre),0)!==h.totalFixedOre)throw Error('Shared housing shares must equal totals');
  if(h.sharedFood){
   const contributions=h.members.map(actorId=>({actorId,weeklyBudgetOre:s.profiles[actorId].mealRhythm.weeklyBudgetOre}));
   if(contributions.reduce((n,x)=>sum(n,x.weeklyBudgetOre),0)!==h.sharedFood.weeklyBudgetOre)throw Error('Shared food shares must equal budget');
   h.sharedFood.contributions=contributions;
   if(h.sharedFood.sharedPantry){
    const owner=h.sharedFood.sharedPantry.custodianId,p=s.profiles[owner],keys=Object.keys(p.pantryPolicy.openingStock).sort(cmp);
    for(const id of h.members){
     const q=s.profiles[id];
     if(JSON.stringify(Object.keys(q.pantryPolicy.openingStock).sort(cmp))!==JSON.stringify(keys)||q.pantryPolicy.maxUnits!==p.pantryPolicy.maxUnits||q.pantryPolicy.reorderUnits!==p.pantryPolicy.reorderUnits||keys.some(k=>q.cookingPolicy.shelfLifeMinutes[k]!==p.cookingPolicy.shelfLifeMinutes[k])||id!==owner&&Object.values(q.pantryPolicy.openingStock).some(n=>n!==0)||id!==owner&&Object.values(q.pantry.stock).some(n=>n!==0))throw Error('Inconsistent shared pantry inventory');
    }
    h.sharedFood.sharedPantry.capacity=p.pantryPolicy.maxUnits;
    h.sharedFood.sharedPantry.reorderUnits=p.pantryPolicy.reorderUnits;
    h.sharedFood.sharedPantry.shelfLifeMinutes=Object.fromEntries(keys.map(k=>[k,p.cookingPolicy.shelfLifeMinutes[k]]));
   }
  }
  if(h.chores)h.chores.preferences=h.members.map(actorId=>{
   const q=s.profiles[actorId].economyPolicy.sharedHousing.chores;
   return {actorId,acceptedEventIds:[...q.acceptedEventIds].sort(cmp),maxDailyMinutes:q.maxDailyMinutes,maxWeeklyMinutes:q.maxWeeklyMinutes};
  });
  if(h.chores?.needs?.shopping){
   const q=h.chores.needs.shopping;
   q.preferences=h.members.map(actorId=>{
    const p=s.profiles[actorId].economyPolicy.sharedHousing.chores.needs.shopping;
    return {actorId,acceptedEventIds:[...p.acceptedEventIds].sort(cmp),personalWeeklyBudgetOre:p.personalWeeklyBudgetOre,maxTripOre:p.maxTripOre};
   });
   if(q.preferences.reduce((n,x)=>sum(n,x.personalWeeklyBudgetOre),0)!==q.weeklyBudgetOre)throw Error('Household supply budgets must equal shares');
  }
  h.shares=shares;
 }
 return result;
}
export function initializeEconomy(s){
 if(s.synthetic!==true)throw Error('Synthetic economy only');
 const contracts=housingContracts(s);
 if(s.economy){
  if(JSON.stringify(contracts)!==JSON.stringify(s.economy.housingContracts??[]))throw Error('Shared housing contract changes require a new pilot');
  validatePersonalCredit(s);
  validateSavingsBanks(s);
  return;
 }
 const accounts=Object.create(null);
 for(const [id,p] of Object.entries(s.profiles)){
  if(p.economyPolicy==null)continue;
  if(!valid(p.economyPolicy)||!money(s.calendar.agents[id].balanceOre))throw Error('Invalid economy policy');
  accounts[id]={openingBalanceOre:s.calendar.agents[id].balanceOre,earnedOre:0,unpaidOre:0,paidWagesOre:0,aidOre:0,billsAssessedOre:0,billsPaidOre:0,arrearsOre:0,workMinutes:0,reservations:[],entries:[]};
 }
 s.economy={version:1,lastDay:Math.floor(s.calendar.minute/DAY),accounts,...(contracts.length?{housingContracts:contracts}:{}),...(contracts.some(h=>h.chores?.needs)?{householdNeedsStartedMinute:s.calendar.minute}:{})};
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

// 9D-15: optional authored unpaid lunch break. Work, lunch and commute share
// one atomic calendar chain per decision block. No wages accrue for the break.
function validBreak(w){
 const b=w.lunchBreak;
 return b===undefined||b?.synthetic===true&&Number.isSafeInteger(b.startMinute)&&Number.isSafeInteger(b.endMinute)&&b.startMinute>=660&&b.endMinute<=840&&b.startMinute>=w.startMinute&&b.endMinute<=w.endMinute&&b.endMinute-b.startMinute>=15&&b.endMinute-b.startMinute<=60;
}
// 9D-17: optional authored individual stop on the way home. Plan at shift
// reservation, not as proof of a spontaneous choice at the end of work.
function validAfterWork(w){
 const q=w.afterWork;
 return q===undefined||w.continuousShift===true&&q?.synthetic===true&&Array.isArray(q.eventIds)&&q.eventIds.length>0&&q.eventIds.length<=30&&q.eventIds.every(x=>typeof x==='string'&&x.trim())&&new Set(q.eventIds).size===q.eventIds.length&&money(q.maxSpendOre)&&Number.isSafeInteger(q.maxMinutes)&&q.maxMinutes>=15&&q.maxMinutes<=240&&Number.isFinite(q.maxFatigue)&&q.maxFatigue>=0&&q.maxFatigue<=100;
}
function afterWorkStop(s,id,w,planned,day,place,end,lastBookingId,groceryEligible){
 const q=w.afterWork,p=s.profiles[id],a=planned.agents[id],m=p.mealRhythm;
 if(!q||!validAfterWork(w)||Math.min(100,p.needs.fatigue+(end-planned.minute)/60*2)>q.maxFatigue)return planned;
 // The original complete shift (including home trip) is a safe fallback.
 const ret=planned.legs.find(l=>l.bookingId===lastBookingId&&l.actorId===id&&l.type==='travel-home'&&l.status==='pending'&&l.start===end&&l.from===place&&l.to===a.homeId);
 if(!ret)return planned;
 const base={...planned,legs:planned.legs.filter(l=>l.id!==ret.id)};
 const options=[];
 for(const eventId of q.eventIds){
  const e=own(base.catalog,eventId)?base.catalog[eventId]:null;
  if(!e||e.placeId===place||e.placeId===a.homeId||!money(e.priceOre)||!money(e.durationMinutes)||!e.durationMinutes)continue;
  const out=route(base,a,place,e.placeId),back=route(base,a,e.placeId,a.homeId);
  if(!out||!back)continue;
  const start=end+out.minutes,finish=start+e.durationMinutes,home=finish+back.minutes;
  if(home>end+q.maxMinutes||home>(day+1)*DAY||e.startMinute!=null&&e.startMinute!==start||e.endMinute!=null&&finish>e.endMinute)continue;
  const total=e.priceOre+out.costOre+back.costOre;
  if(!money(total)||total>q.maxSpendOre||e.kind!=='grocery'&&!canSpendDiscretionary({...s,calendar:base},id,total))continue;
  let priority=0;
  if(e.kind==='meal'){
   const d=e.dailyMeal;
   if(!m||d?.synthetic!==true||d.slot!=='dinner'||!['restaurant','cafe'].includes(d.setting)||e.pantryRecipe!==undefined||e.cookingRecipe!==undefined||!Array.isArray(d.foodTags)||d.foodTags.some(t=>typeof t!=='string'||!t.trim()||m.avoidTags.includes(t))||new Set(d.foodTags).size!==d.foodTags.length||d.weekdays!==undefined&&(!Array.isArray(d.weekdays)||!d.weekdays.length||new Set(d.weekdays).size!==d.weekdays.length||!d.weekdays.every(x=>money(x)&&x<7)||!d.weekdays.includes(day%7))||!Number.isFinite(e.relief)||e.relief<=0||e.relief>100||start<day*DAY+960||finish>day*DAY+1260||total>m.maxOutsideMealOre||a.memory.some(x=>x.kind==='daily-meal'&&x.outcome==='completed'&&x.day===day&&x.slot==='dinner'))continue;
   const setting=(day%7>=5?m.weekendPreferredSettings?.dinner:null)??m.preferredSettings.dinner;
   priority=30+d.foodTags.filter(t=>m.preferredTags.includes(t)).length*12+(setting===d.setting?25:0);
  }else if(e.kind==='grocery'){
   if(typeof groceryEligible!=='function'||!groceryEligible({...s,calendar:base},id,e,{day,finish,total}))continue;
   priority=45;
  }else if(e.kind==='interest'&&e.dailyMeal===undefined&&e.groceryBasket===undefined&&typeof e.topicId==='string'&&p.interests.includes(e.topicId)){
   priority=20;
  }else continue;
  priority-=Math.ceil(total/1000)*2+Math.ceil((out.minutes+back.minutes)/5);
  options.push({e,start,out,back,total,priority});
 }
 options.sort((a,b)=>b.priority-a.priority||a.total-b.total||cmp(a.e.id,b.e.id));
 for(const {e,start,out,back} of options){
  const r=reserve(base,{bookingId:JSON.stringify(['9d17-after-work',day,id]),eventId:e.id,start,members:[id],accepted:[id],travel:{[id]:{outRoute:out.id,returnRoute:back.id}}});
  if(r.ok)return r.world;
 }
 return planned;
}
function workWithLunch(s,id,w,e,limit,groceryEligible){
 const world=s.calendar,a=world.agents[id],p=s.profiles[id],q=p.mealRhythm,now=world.minute,day=Math.floor(now/DAY),base=day*DAY;
 if(!validBreak(w)||!q||q.workplaceId!==e.placeId||e.startMinute!=null||e.endMinute!=null)return false;
 const out=a.placeId===e.placeId?null:route(world,a,a.placeId,e.placeId),back=a.homeId===e.placeId?null:route(world,a,e.placeId,a.homeId);
 if(a.placeId!==e.placeId&&!out||a.homeId!==e.placeId&&!back)return false;
 const continuous=w.continuousShift===true;
 const depart=base+w.startMinute-(out?.minutes??0);
 // Reserve a full shift in the decision window containing its departure.
 // Do not invent late arrival, partial shifts or cross-midnight returns.
 if(continuous&&(depart<now||depart>=now+limit||base+w.endMinute+(back?.minutes??0)>(day+1)*DAY))return false;
 const start=continuous?base+w.startMinute:Math.max(now+(out?.minutes??0),base+w.startMinute),end=continuous?base+w.endMinute:Math.min(now+limit-(back?.minutes??0),base+w.endMinute);
 if(start>=end)return false;
 const bs=base+w.lunchBreak.startMinute,be=base+w.lunchBreak.endMinute;
 const intervals=[[start,Math.min(end,bs)],[Math.max(start,be),end]].filter(([x,y])=>y>x);
 const mealStart=Math.max(start,bs),mealEnd=Math.min(end,be);
 const already=a.memory.some(m=>m.kind==='daily-meal'&&m.outcome==='completed'&&m.day===day&&m.slot==='lunch');
 const tags=x=>Array.isArray(x)&&x.every(t=>typeof t==='string'&&t.trim())&&new Set(x).size===x.length;
 const lunchOptions=already||mealEnd<=mealStart?[]:Object.values(world.catalog).filter(m=>{
  const d=m.dailyMeal;
  return m.kind==='meal'&&d?.synthetic===true&&d.slot==='lunch'&&d.setting==='workplace'&&m.placeId===e.placeId&&m.pantryRecipe===undefined&&m.cookingRecipe===undefined&&tags(d.foodTags)&&!d.foodTags.some(t=>q.avoidTags.includes(t))&&(d.weekdays===undefined||Array.isArray(d.weekdays)&&d.weekdays.length>0&&new Set(d.weekdays).size===d.weekdays.length&&d.weekdays.every(x=>money(x)&&x<7)&&d.weekdays.includes(day%7))&&money(m.priceOre)&&m.priceOre<=q.maxOutsideMealOre&&money(m.durationMinutes)&&m.durationMinutes>0&&Number.isFinite(m.relief)&&m.relief>0&&m.relief<=100&&(m.startMinute==null||m.startMinute===mealStart)&&mealStart+m.durationMinutes<=Math.min(mealEnd,m.endMinute??mealEnd)&&canSpendDiscretionary(s,id,m.priceOre+(out?.costOre??0)+(back?.costOre??0));
 }).sort((x,y)=>y.dailyMeal.foodTags.filter(t=>q.preferredTags.includes(t)).length-x.dailyMeal.foodTags.filter(t=>q.preferredTags.includes(t)).length||x.priceOre-y.priceOre||cmp(x.id,y.id));
 for(const lunch of [...lunchOptions,null]){
  const pieces=intervals.map(([x,y])=>({start:x,end:y,work:true}));
  if(lunch)pieces.push({start:mealStart,end:mealStart+lunch.durationMinutes,event:lunch,work:false});
  // An unpaid break occupies the workplace even without an affordable meal.
  const restStart=mealStart+(lunch?.durationMinutes??0);
  if(continuous&&restStart<mealEnd)pieces.push({start:restStart,end:mealEnd,work:false,unpaidBreak:true});
  pieces.sort((x,y)=>x.start-y.start);
  if(!pieces.length)continue;
  let next=world;const wages=[];let ok=true;
  for(let i=0;i<pieces.length;i++){
   const z=pieces[i],duration=z.end-z.start;
   let event=z.event;
   if(z.work){
    const variant=JSON.stringify(['9d15-work',e.id,duration]);
    event={...e,id:variant,durationMinutes:duration,sourceWorkEventId:e.id};
    const prior=next.catalog[variant];
    if(prior&&(prior.kind!=='work'||prior.sourceWorkEventId!==e.id||prior.placeId!==e.placeId||prior.durationMinutes!==duration||prior.priceOre!==0)){ok=false;break;}
    if(!prior)next={...next,catalog:{...next.catalog,[variant]:event}};
   }
   if(z.unpaidBreak){
    const variant=JSON.stringify(['9d16-break',e.id,duration]);
    event={id:variant,kind:'work-break',placeId:e.placeId,durationMinutes:duration,priceOre:0,sourceWorkEventId:e.id};
    const prior=next.catalog[variant];
    if(prior&&(prior.kind!==event.kind||prior.sourceWorkEventId!==e.id||prior.placeId!==e.placeId||prior.durationMinutes!==duration||prior.priceOre!==0)){ok=false;break;}
    if(!prior)next={...next,catalog:{...next.catalog,[variant]:event}};
   }
   const bookingId=JSON.stringify([continuous?'9d16-shift':'9d15-shift',id,continuous?day:now,i]);
   const travel={...(i===0&&out?{outRoute:out.id}:{}),...(i===pieces.length-1&&back?{returnRoute:back.id}:{})};
   const result=reserve(next,{bookingId,eventId:event.id,start:z.start,members:[id],accepted:[id],travel:{[id]:travel}});
   if(!result.ok){ok=false;break;}
   next=result.world;
   if(z.work){
    const gross=w.wageOrePerHour*duration;
    if(!money(gross))throw Error('Unsafe wage');
    wages.push({bookingId,eventId:event.id,wageOre:Math.floor(gross/60),minutes:duration,credited:false});
   }
  }
  if(ok){
   if(continuous&&w.afterWork)next=afterWorkStop(s,id,w,next,day,e.placeId,end,JSON.stringify(['9d16-shift',id,day,pieces.length-1]),groceryEligible);
   s.calendar=next;account(s,id).reservations.push(...wages);return true;
  }
 }
 return false;
}

export function planWork(s,limit=120,groceryEligible,businessFunding=()=>false,onBusinessBooked=()=>{}){
 const now=s.calendar.minute,minute=now%DAY,weekday=Math.floor(now/DAY)%7;
 const ids=Object.keys(s.economy.accounts).sort(cmp),offset=s.decisions%Math.max(1,ids.length);
 for(const id of [...ids.slice(offset),...ids.slice(0,offset)]){
  const p=s.profiles[id].economyPolicy,w=p.work,a=s.calendar.agents[id],ledger=account(s,id);
  if(!w||!w.weekdays.includes(weekday)||(w.continuousShift!==true&&minute<w.startMinute)||minute>=w.endMinute||a.placeId===null||s.calendar.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status)))continue;
  const e=own(s.calendar.catalog,w.eventId)?s.calendar.catalog[w.eventId]:null;
  if(!e||e.kind!=='work'||e.priceOre!==0||!Number.isSafeInteger(e.durationMinutes)||e.durationMinutes<=0)continue;
  if(w.lunchBreak!==undefined){if(e.businessEmployment===undefined)workWithLunch(s,id,w,e,limit,groceryEligible);continue;}
  const out=a.placeId===e.placeId?null:route(s.calendar,a,a.placeId,e.placeId),back=a.homeId===e.placeId?null:route(s.calendar,a,e.placeId,a.homeId);
  if(a.placeId!==e.placeId&&!out||a.homeId!==e.placeId&&!back)continue;
  const start=now+(out?.minutes??0);
  if(start+e.durationMinutes>now-minute+w.endMinute||start+e.durationMinutes+(back?.minutes??0)>now+limit)continue;
  const rate=e.businessEmployment?employmentWageAt(s.calendar,e.id,id,now,w.wageOrePerHour):w.wageOrePerHour;
  const wage=Math.floor(rate*e.durationMinutes/60);
  if(!money(wage)||!Number.isSafeInteger(rate*e.durationMinutes))throw Error('Unsafe wage');
  const funding=(e.businessEmployment!==undefined||e.publicEmployment!==undefined)?businessFunding(s,id,e,wage):true;
  if(!funding)continue;
  const bookingId=JSON.stringify(['work8g',id,now]);
  const spec={...(out?{outRoute:out.id}:{}),...(back?{returnRoute:back.id}:{})};
  const result=reserve(s.calendar,{bookingId,eventId:e.id,start,members:[id],accepted:[id],travel:{[id]:spec}});
  if(result.ok){s.calendar=result.world;onBusinessBooked(s,bookingId,e,funding);ledger.reservations.push({bookingId,eventId:e.id,wageOre:wage,minutes:e.durationMinutes,credited:false});}
 }
}
function entry(a,kind,minute,amountOre,ref=null){a.entries.push({kind,minute,amountOre,ref});}
function wageTaxOre(s,grossOre){
 const p=s.publicFinance,bps=p?.wageTaxBps??0,brackets=p?.weeklyTaxBrackets;
 if(!money(grossOre)||!money(bps)||bps>10000)throw Error('Unsafe wage tax');
 if(brackets===undefined){if(!money(grossOre*bps))throw Error('Unsafe wage tax');return Math.floor(grossOre*bps/10000);}
 let numerator=0;
 for(let i=0;i<brackets.length;i++){
  const b=brackets[i],upper=brackets[i+1]?.fromOre??grossOre,portion=Math.max(0,Math.min(grossOre,upper)-b.fromOre);
  numerator=sum(numerator,portion*b.rateBps);
 }
 return Math.floor(numerator/10000);
}
function payrollTaxEvidence(s,l){
 const rows=l.entries.filter(e=>e.kind==='wage-tax'),payroll=l.entries.filter(e=>e.kind==='payroll');
 const expected=payroll.map(e=>({minute:e.minute,amountOre:wageTaxOre(s,e.amountOre)})).filter(e=>e.amountOre);
 if(rows.length!==expected.length||!expected.every(e=>rows.filter(r=>r.minute===e.minute&&r.amountOre===e.amountOre&&r.ref===null).length===1))throw Error('Unmatched wage tax');
 return rows.reduce((n,e)=>sum(n,e.amountOre),0);
}
export function publicHouseholdFlows(s){
 let taxOre=0,assistanceOre=0;
 for(const l of Object.values(s.economy.accounts)){
  taxOre=sum(taxOre,payrollTaxEvidence(s,l));
  const aid=l.entries.filter(e=>e.kind==='assistance').reduce((n,e)=>sum(n,e.amountOre),0);
  if(aid!==l.aidOre)throw Error('Unmatched public assistance');
  assistanceOre=sum(assistanceOre,aid);
 }
 return {taxOre,assistanceOre};
}
export function observeEconomy(s,publicAvailable=()=>Number.MAX_SAFE_INTEGER,stabilizationAvailable=()=>0){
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
   const n=l.unpaidOre,tax=wageTaxOre(s,n);a.balanceOre=sum(a.balanceOre,n-tax);l.paidWagesOre=sum(l.paidWagesOre,n);l.unpaidOre=0;entry(l,'payroll',now,n);if(tax)entry(l,'wage-tax',now,tax);
  }
 }
 const day=Math.floor(now/DAY);
 if(day>s.economy.lastDay)for(const [id,l] of Object.entries(s.economy.accounts)){
  const a=s.calendar.agents[id],p=s.profiles[id].economyPolicy,committed=pending(s.calendar,id);
  const need=Math.min(p.aidDailyCapOre,Math.max(0,p.foodReserveOre+committed-a.balanceOre));
  const support=need?Math.min(need,publicAvailable(s)):0;
  if(!money(support))throw Error('Invalid public assistance headroom');
  if(support){a.balanceOre=sum(a.balanceOre,support);l.aidOre=sum(l.aidOre,support);entry(l,'assistance',now,support);}
  const unmet=Math.max(0,p.foodReserveOre+committed-a.balanceOre);
  const supplement=unmet?Math.min(unmet,stabilizationAvailable(s,id)):0;
  if(!money(supplement))throw Error('Invalid stabilization assistance');
  if(supplement){a.balanceOre=sum(a.balanceOre,supplement);l.aidOre=sum(l.aidOre,supplement);entry(l,'assistance',now,supplement,'9d76-stabilization');}
  if(day%30===0){
   const due=sum(p.rentOre,p.fixedOre);l.billsAssessedOre=sum(l.billsAssessedOre,due);l.arrearsOre=sum(l.arrearsOre,due);entry(l,'bills-assessed',now,due,p.sharedHousing?JSON.stringify(['9d31-housing',p.sharedHousing.householdId,day]):null);
  }
  const paid=Math.min(l.arrearsOre,Math.max(0,a.balanceOre-p.foodReserveOre-committed));
  if(paid){a.balanceOre-=paid;l.billsPaidOre=sum(l.billsPaidOre,paid);l.arrearsOre-=paid;entry(l,'bills-paid',now,paid);}
 }
 if(Math.floor(now/DAY)>s.economy.lastDay&&s.calendar.personalLoans?.length)payDuePersonalLoans(s);
 if(Math.floor(now/DAY)>s.economy.lastDay&&now%10080===0&&s.calendar.savingsBanks?.length)closeSavingsBankWeek(s);
 if(Math.floor(now/DAY)>s.economy.lastDay&&s.calendar.savingsBanks?.length)payDueBankLoans(s);
 s.economy.lastDay=Math.floor(now/DAY);
}
// 9D-30: gifts are internal transfers, never wages, public assistance or
// calendar purchases. All accepted transfers are atomic paired ledger entries.
function giftTotal(l,kind,from=0){
 return l.entries.filter(e=>e.kind===kind&&e.minute>=from).reduce((n,e)=>sum(n,e.amountOre),0);
}
export function planFamilyCash(s,contactAllowed){
 if(s.synthetic!==true)return;
 const now=s.calendar.minute,day=Math.floor(now/DAY),today=day*DAY,week=Math.floor(day/7)*7*DAY;
 const ids=Object.keys(s.economy.accounts).sort(cmp);
 for(const h of ids){
  const p=s.profiles[h],q=p.familyPolicy?.cashSharing,l=account(s,h),a=s.calendar.agents[h];
  if(q?.synthetic!==true||p.familyPolicy.initiative<.5||p.familyPolicy.willingness<.5||!q.maxDailyGiftOre||!q.maxWeeklyGiftOre)continue;
  for(const g of [...q.recipientIds].sort(cmp)){
   const r=s.profiles[g],v=r?.familyPolicy?.cashSharing,m=account(s,g),b=s.calendar.agents[g];
   if(!m||!b||v?.synthetic!==true||r.familyPolicy.willingness<.5||!v.donorIds.includes(h)||!contactAllowed(s,h,g))continue;
   const ref=JSON.stringify(['9d30-gift',day,h,g]);
   if(l.entries.some(e=>e.ref===ref)||m.entries.some(e=>e.ref===ref))continue;
   // Preserve reserved costs, food, unpaid bills and the next full fixed-cost
   // cycle. Same-day receipts are not available to finance further gifts.
   const protectedOre=sum(sum(sum(p.economyPolicy.foodReserveOre,l.arrearsOre),p.economyPolicy.rentOre),p.economyPolicy.fixedOre);
   const surplus=a.balanceOre-pending(s.calendar,h)-protectedOre-giftTotal(l,'family-gift-received',today);
   const need=v.targetBalanceOre-(b.balanceOre-pending(s.calendar,g));
   const n=Math.min(surplus,need,q.maxDailyGiftOre-giftTotal(l,'family-gift-given',today),q.maxWeeklyGiftOre-giftTotal(l,'family-gift-given',week));
   if(!money(n)||n===0||!money(b.balanceOre+n))continue;
   a.balanceOre-=n;b.balanceOre=sum(b.balanceOre,n);
   l.entries.push({kind:'family-gift-given',minute:now,amountOre:n,ref,partnerId:g});
   m.entries.push({kind:'family-gift-received',minute:now,amountOre:n,ref,partnerId:h});
  }
 }
}
// 9D-43: settlement of a completed merchant acquisition. The caller
// validates the stock transfer and available merchant funds before credit.
export function creditOutfitSale(s,id,leg,listingId,amountOre){
 const l=account(s,id),a=s.calendar.agents[id];
 if(!l||!a||!money(amountOre)||!amountOre||leg.actorId!==id||leg.type!=='event'||leg.status!=='completed'||!leg.bookingId.startsWith('["9d43-sale",')||!s.calendar.legs.some(x=>x.id===leg.id&&x.status==='completed')||l.entries.some(e=>e.ref===leg.id)||!money(a.balanceOre+amountOre))throw Error('Invalid outfit sale settlement');
 a.balanceOre=sum(a.balanceOre,amountOre);
 l.entries.push({kind:'outfit-sale',minute:leg.end,amountOre,ref:leg.id,listingId});
}
export function reconcileEconomy(s,id){
 const l=account(s,id);if(!l)return null;
 const a=s.calendar.agents[id],spentOre=s.calendar.legs.filter(q=>q.actorId===id&&['active','completed'].includes(q.status)).reduce((n,q)=>sum(n,q.priceOre),0);
 const totalSpentOre=sum(spentOre,s.calendar.archive?.spentByActor?.[id]??0);
 const familyGivenOre=giftTotal(l,'family-gift-given'),familyReceivedOre=giftTotal(l,'family-gift-received');
 const gifts=l.entries.filter(e=>['family-gift-given','family-gift-received'].includes(e.kind));
 const paired=gifts.every(e=>typeof e.ref==='string'&&e.partnerId!==id&&money(e.amountOre)&&e.amountOre>0&&l.entries.filter(x=>x.ref===e.ref).length===1&&account(s,e.partnerId)?.entries.filter(x=>x.ref===e.ref&&x.partnerId===id&&x.minute===e.minute&&x.amountOre===e.amountOre&&x.kind===(e.kind==='family-gift-given'?'family-gift-received':'family-gift-given')).length===1);
 const sales=l.entries.filter(e=>e.kind==='outfit-sale'),outfitSaleOre=sales.reduce((n,e)=>sum(n,e.amountOre),0);
 const salesValid=sales.every(e=>{
  const leg=s.calendar.legs.find(x=>x.id===e.ref&&x.actorId===id&&x.type==='event'&&x.status==='completed'&&x.bookingId.startsWith('["9d43-sale",'));
  const event=s.calendar.catalog[s.calendar.bookings.find(b=>b.id===leg?.bookingId)?.eventId],q=event?.outfitSale;
  return !!leg&&event.kind==='outfit-sale'&&q?.synthetic===true&&q.listingId===e.listingId&&q.payoutOre===e.amountOre&&leg.end===e.minute&&l.entries.filter(x=>x.ref===e.ref).length===1;
 });
 const capital=l.entries.filter(e=>e.kind==='business-capital-contribution'),records=s.calendar.businessCapital??[];
 const capitalRows=records.filter(e=>e.actorId===id);
 const capitalValid=capital.length===capitalRows.length&&capital.every(e=>money(e.amountOre)&&e.amountOre>0&&l.entries.filter(x=>x.ref===e.ref).length===1&&capitalRows.filter(x=>x.ref===e.ref&&x.businessId===e.businessId&&x.amountOre===e.amountOre&&x.minute===e.minute).length===1);
 const capitalGivenOre=capital.reduce((n,e)=>sum(n,e.amountOre),0);
 const dividends=l.entries.filter(e=>e.kind==='business-dividend-received'),dividendRows=(s.calendar.businessDividends??[]).filter(e=>e.actorId===id);
 const dividendsValid=dividends.length===dividendRows.length&&dividends.every(e=>money(e.amountOre)&&e.amountOre>0&&l.entries.filter(x=>x.ref===e.ref).length===1&&dividendRows.filter(x=>x.ref===e.ref&&x.businessId===e.businessId&&x.amountOre===e.amountOre&&x.minute===e.minute).length===1);
 const dividendsReceivedOre=dividends.reduce((n,e)=>sum(n,e.amountOre),0);
 const equity=l.entries.filter(e=>['business-share-purchase','business-share-sale'].includes(e.kind));
 const equityRows=(s.calendar.businessShareTrades??[]).filter(e=>e.buyerId===id||e.sellerId===id);
 const equityValid=equity.length===equityRows.length&&equity.every(e=>money(e.amountOre)&&e.amountOre>0&&l.entries.filter(x=>x.ref===e.ref).length===1&&equityRows.filter(x=>x.ref===e.ref&&x.businessId===e.businessId&&x.priceOre===e.amountOre&&x.minute===e.minute&&(e.kind==='business-share-purchase'?x.buyerId===id&&x.sellerId===e.partnerId:x.sellerId===id&&x.buyerId===e.partnerId)&&x.units===e.units).length===1);
 const sharesPurchasedOre=equity.filter(e=>e.kind==='business-share-purchase').reduce((n,e)=>sum(n,e.amountOre),0);
 const sharesSoldOre=equity.filter(e=>e.kind==='business-share-sale').reduce((n,e)=>sum(n,e.amountOre),0);
 const credit=l.entries.filter(e=>['loan-principal-received','loan-principal-lent','loan-payment-given','loan-payment-received'].includes(e.kind));
 const expectedCredit=creditEntries(s.calendar,id);
 const creditValid=credit.length===expectedCredit.length&&credit.every(e=>l.entries.filter(x=>x.ref===e.ref).length===1&&expectedCredit.filter(x=>['kind','ref','partnerId','minute','amountOre','principalOre','interestOre'].every(k=>x[k]===e[k])).length===1);
 const received=credit.filter(e=>e.kind==='loan-principal-received').reduce((n,e)=>sum(n,e.amountOre),0),lent=credit.filter(e=>e.kind==='loan-principal-lent').reduce((n,e)=>sum(n,e.amountOre),0);
 const repaid=credit.filter(e=>e.kind==='loan-payment-given').reduce((n,e)=>sum(n,e.amountOre),0),collected=credit.filter(e=>e.kind==='loan-payment-received').reduce((n,e)=>sum(n,e.amountOre),0);
 const bank=l.entries.filter(e=>['bank-capital-given','bank-deposit','bank-withdrawal','bank-loan-received','bank-loan-payment'].includes(e.kind));
 const expectedBank=bankEntries(s.calendar,id);
 const bankValid=bank.length===expectedBank.length&&bank.every(e=>l.entries.filter(x=>x.ref===e.ref).length===1&&expectedBank.filter(x=>['kind','ref','bankId','minute','amountOre','principalOre','interestOre'].every(k=>x[k]===e[k])).length===1);
 const bankCapital=bank.filter(e=>e.kind==='bank-capital-given').reduce((n,e)=>sum(n,e.amountOre),0),deposited=bank.filter(e=>e.kind==='bank-deposit').reduce((n,e)=>sum(n,e.amountOre),0),withdrawn=bank.filter(e=>e.kind==='bank-withdrawal').reduce((n,e)=>sum(n,e.amountOre),0);
 const bankBorrowed=bank.filter(e=>e.kind==='bank-loan-received').reduce((n,e)=>sum(n,e.amountOre),0),bankRepaid=bank.filter(e=>e.kind==='bank-loan-payment').reduce((n,e)=>sum(n,e.amountOre),0);
 const estate=l.entries.filter(e=>e.kind==='estate-stock-purchase'),estateRows=(s.calendar.businessEstateSales??[]).filter(e=>e.buyerId===id);
 const estateValid=estate.length===estateRows.length&&estate.every(e=>money(e.amountOre)&&e.amountOre>0&&l.entries.filter(x=>x.ref===e.ref).length===1&&estateRows.filter(x=>['ref','businessId','productId','units','amountOre','minute','placeId'].every(k=>x[k]===e[k])).length===1);
 const estateSpentOre=estate.reduce((n,e)=>sum(n,e.amountOre),0);
 const wageTaxPaidOre=payrollTaxEvidence(s,l);
 const expected=l.openingBalanceOre+l.paidWagesOre-wageTaxPaidOre+l.aidOre+familyReceivedOre-familyGivenOre+outfitSaleOre-totalSpentOre-l.billsPaidOre-capitalGivenOre+dividendsReceivedOre-sharesPurchasedOre+sharesSoldOre+received-lent-repaid+collected-bankCapital-deposited+withdrawn+bankBorrowed-bankRepaid-estateSpentOre;
 return {balanceOre:a.balanceOre,spentOre:totalSpentOre,expectedBalanceOre:expected,...(s.publicFinance?{wageTaxPaidOre,netWagesOre:l.paidWagesOre-wageTaxPaidOre}:{}),earnedOre:l.earnedOre,paidWagesOre:l.paidWagesOre,unpaidOre:l.unpaidOre,aidOre:l.aidOre,arrearsOre:l.arrearsOre,billsPaidOre:l.billsPaidOre,workMinutes:l.workMinutes,...(gifts.length?{familyGivenOre,familyReceivedOre}:{}),...(sales.length?{outfitSaleOre}:{}),...(capital.length?{capitalGivenOre}:{}),...(dividends.length?{dividendsReceivedOre}:{}),...(equity.length?{sharesPurchasedOre,sharesSoldOre}:{}),...(credit.length?{loanReceivedOre:received,loanLentOre:lent,loanRepaidOre:repaid,loanCollectedOre:collected}:{}),...(bank.length?{bankCapitalOre:bankCapital,bankDepositedOre:deposited,bankWithdrawnOre:withdrawn,...(bankBorrowed||bankRepaid?{bankBorrowedOre:bankBorrowed,bankRepaidOre:bankRepaid}:{})}:{}),...(estate.length?{estateSpentOre}:{}),ok:paired&&salesValid&&capitalValid&&dividendsValid&&equityValid&&creditValid&&bankValid&&estateValid&&expected===a.balanceOre&&l.earnedOre===l.paidWagesOre+l.unpaidOre&&l.billsAssessedOre===l.billsPaidOre+l.arrearsOre};
}

// A view of the single agreed bill and separate personal contributions.
// Unpaid shares remain with their own actor; no implicit joint liability.
export function sharedHousingReview(s,id){
 const h=(s.economy?.housingContracts??[]).find(x=>x.members.includes(id));
 if(!h)return null;
 const members=h.shares.map(x=>{
  const l=account(s,x.actorId);
  return {...x,cycleShareOre:sum(x.rentOre,x.fixedOre),assessedOre:l.billsAssessedOre,paidOre:l.billsPaidOre,arrearsOre:l.arrearsOre};
 });
 const totals=Object.fromEntries(['cycleShareOre','assessedOre','paidOre','arrearsOre'].map(k=>[k,members.reduce((n,m)=>sum(n,m[k]),0)]));
 return {synthetic:true,householdId:h.householdId,homeId:h.homeId,totalRentOre:h.totalRentOre,totalFixedOre:h.totalFixedOre,members,totals,scope:'separate balances; 30-day housing costs; no joint liability'};
}

// 9D-32: aggregate the actual individual food debits, not a second wallet.
// The assigned budget is a ceiling, never a mandatory contribution.
export function sharedFoodReview(s,id,{week=Math.floor(s.calendar.minute/(7*DAY))}={}){
 const h=(s.economy?.housingContracts??[]).find(x=>x.members.includes(id)&&x.sharedFood);
 if(!h)return null;
 if(!money(week)||!money((week+1)*7*DAY))throw Error('Invalid shared food week');
 const from=week*7*DAY,to=from+7*DAY,w=s.calendar;
 if(w.archive&&from<w.archive.throughMinute)throw Error('Restore archived food history');
 const kinds=new Set(['meal','culture-meal','hosted-dinner','grocery']),bookings=new Map(w.bookings.map(b=>[b.id,b]));
 const members=h.sharedFood.contributions.map(x=>{
  let spentOre=0,reservedOre=0,groceryOre=0,otherFoodOre=0,transportOre=0;
  for(const l of w.legs){
   if(l.actorId!==x.actorId||l.status==='cancelled'||l.start<from||l.start>=to)continue;
   const e=w.catalog[bookings.get(l.bookingId)?.eventId];if(!e)throw Error('Missing shared food booking');
   if(!kinds.has(e.kind))continue;
   if(l.status==='pending')reservedOre=sum(reservedOre,l.priceOre);
   else if(l.status==='active'||l.status==='completed'){
    spentOre=sum(spentOre,l.priceOre);
    if(l.type!=='event')transportOre=sum(transportOre,l.priceOre);
    else if(e.kind==='grocery')groceryOre=sum(groceryOre,l.priceOre);
    else otherFoodOre=sum(otherFoodOre,l.priceOre);
   }
  }
  return {...x,spentOre,reservedOre,groceryOre,otherFoodOre,transportOre,remainingOre:x.weeklyBudgetOre-spentOre-reservedOre};
 });
 const totals=Object.fromEntries(['weeklyBudgetOre','spentOre','reservedOre','groceryOre','otherFoodOre','transportOre','remainingOre'].map(k=>[k,members.reduce((n,m)=>n+m[k],0)]));
 return {synthetic:true,householdId:h.householdId,week,members,totals,scope:'individual food budget shares; direct purchases and their travel; no pooled inventory or reimbursement'};
}

// 9D-50Q: funded bilateral credit, not bank-created deposits. Equal principal
// installments, fixed weekly interest on scheduled opening principal.
// No extra default interest, collateral or automatic refinancing.
function creditSchedule(q){
 const out=[];let principal=q.principalOre;
 for(let i=1;i<=q.weeks;i++){
  const principalOre=i===q.weeks?principal:Math.floor(q.principalOre/q.weeks);
  const interestOre=Number(BigInt(principal)*BigInt(q.weeklyRateBps)/10000n);
  const dueMinute=sum(q.minute,i*10080);
  out.push({installment:i,dueMinute,principalOre,interestOre,amountOre:sum(principalOre,interestOre)});
  principal-=principalOre;
 }
 return out;
}
function creditEntries(w,id){
 const entries=[];
 for(const q of w.personalLoans??[])if(id===q.borrowerId||id===q.lenderId)entries.push({kind:id===q.borrowerId?'loan-principal-received':'loan-principal-lent',ref:JSON.stringify(['9d50-loan',q.loanId]),partnerId:id===q.borrowerId?q.lenderId:q.borrowerId,minute:q.minute,amountOre:q.principalOre,principalOre:q.principalOre,interestOre:0});
 for(const q of w.personalLoanPayments??[])if(id===q.borrowerId||id===q.lenderId)entries.push({kind:id===q.borrowerId?'loan-payment-given':'loan-payment-received',ref:JSON.stringify(['9d50-loan-pay',q.loanId,q.installment]),partnerId:id===q.borrowerId?q.lenderId:q.borrowerId,minute:q.minute,amountOre:q.amountOre,principalOre:q.principalOre,interestOre:q.interestOre});
 return entries;
}
function creditRecords(s){
 const w=s.calendar,loans=w.personalLoans??[],payments=w.personalLoanPayments??[],ids=new Map(),paid=new Map(),actors=new Set();
 if(!Array.isArray(loans)||!Array.isArray(payments)||(loans.length||payments.length)&&w.archive)throw Error('Restore personal credit history');
 for(const q of loans){
  if(q?.synthetic!==true||typeof q.loanId!=='string'||!q.loanId.trim()||ids.has(q.loanId)||q.borrowerId===q.lenderId||![q.borrowerId,q.lenderId].every(id=>account(s,id)&&w.agents[id]?.kind==='npc')||!money(q.minute)||q.minute>w.minute||!money(q.weeks)||q.weeks<1||q.weeks>52||!money(q.principalOre)||q.principalOre<q.weeks||!money(q.weeklyRateBps)||q.weeklyRateBps>100)throw Error('Invalid loan contract');
  const schedule=creditSchedule(q);ids.set(q.loanId,{q,schedule});actors.add(q.borrowerId);actors.add(q.lenderId);
 }
 for(const p of payments){
  const v=ids.get(p.loanId),q=v?.q,term=v?.schedule[p.installment-1],key=JSON.stringify([p.loanId,p.installment]);
  if(p?.synthetic!==true||!q||!term||paid.has(key)||p.borrowerId!==q.borrowerId||p.lenderId!==q.lenderId||!money(p.minute)||p.minute<term.dueMinute||p.minute>w.minute||['principalOre','interestOre','amountOre'].some(k=>p[k]!==term[k]))throw Error('Invalid loan payment');
  paid.set(key,p);
 }
 for(const {q,schedule} of ids.values()){
  let previous=-1,unpaid=false;
  for(const t of schedule){const p=paid.get(JSON.stringify([q.loanId,t.installment]));if(!p){unpaid=true;continue;}if(unpaid||p.minute<previous)throw Error('Loan payments out of order');previous=p.minute;}
 }
 return {ids,paid,actors};
}
function validatePersonalCredit(s){
 const v=creditRecords(s);
 for(const [id,l] of Object.entries(s.economy.accounts))if(l.entries.some(e=>['loan-principal-received','loan-principal-lent','loan-payment-given','loan-payment-received'].includes(e.kind)))v.actors.add(id);
 for(const id of v.actors)if(!reconcileEconomy(s,id)?.ok)throw Error('Unreconciled personal credit');
 return v;
}
export function personalCreditReview(s){
 if(s?.synthetic!==true||s.authority!=='minute-calendar')throw Error('Synthetic pilot required');
 const {ids,paid}=validatePersonalCredit(s),now=s.calendar.minute,loans=[];
 for(const {q,schedule} of ids.values()){
  const installments=schedule.map(t=>({...t,paidMinute:paid.get(JSON.stringify([q.loanId,t.installment]))?.minute??null}));
  const remaining=installments.filter(t=>t.paidMinute===null),due=remaining.filter(t=>t.dueMinute<=now);
  loans.push({...q,installments,outstandingPrincipalOre:remaining.reduce((n,t)=>sum(n,t.principalOre),0),dueOre:due.reduce((n,t)=>sum(n,t.amountOre),0),dueInterestOre:due.reduce((n,t)=>sum(n,t.interestOre),0),interestPaidOre:installments.filter(t=>t.paidMinute!==null).reduce((n,t)=>sum(n,t.interestOre),0),status:!remaining.length?'repaid':due.length?'overdue':'current'});
 }
 return {synthetic:true,minute:now,loans,principalOutstandingOre:loans.reduce((n,q)=>sum(n,q.outstandingPrincipalOre),0),overdueOre:loans.reduce((n,q)=>sum(n,q.dueOre),0),interestPaidOre:loans.reduce((n,q)=>sum(n,q.interestPaidOre),0),ok:true};
}
function creditFree(s,id){
 const l=account(s,id),p=s.profiles[id].economyPolicy,a=s.calendar.agents[id];
 const gifts=l.entries.filter(e=>e.kind==='family-gift-received'&&e.minute>=Math.floor(s.calendar.minute/DAY)*DAY).reduce((n,e)=>sum(n,e.amountOre),0);
 const protectedOre=[pending(s.calendar,id),p.foodReserveOre,p.rentOre,p.fixedOre,l.arrearsOre,gifts].reduce(sum,0);
 return Math.max(0,a.balanceOre-protectedOre);
}
export function settlePersonalLoan(s,terms){
 if(s?.synthetic!==true||s.authority!=='minute-calendar'||terms?.synthetic!==true||terms.borrowerAccepted!==true||terms.lenderAccepted!==true||!money(terms.maxDebtServiceBps)||terms.maxDebtServiceBps>10000)throw Error('Invalid accepted loan');
 const next=structuredClone(s),w=next.calendar,review=personalCreditReview(next),q={synthetic:true,loanId:terms.loanId,borrowerId:terms.borrowerId,lenderId:terms.lenderId,principalOre:terms.principalOre,weeks:terms.weeks,weeklyRateBps:terms.weeklyRateBps,minute:w.minute};
 w.personalLoans=[...(w.personalLoans??[]),q];
 const {ids}=creditRecords(next),schedule=ids.get(q.loanId).schedule,borrower=account(next,q.borrowerId);
 const recentWages=borrower.entries.filter(e=>e.kind==='payroll'&&e.minute>w.minute-40320&&e.minute<=w.minute).reduce((n,e)=>sum(n,e.amountOre),0);
 const weeklyCapacity=Number(BigInt(recentWages)*BigInt(terms.maxDebtServiceBps)/40000n);
 const active=[...review.loans,...bankLoanRows(bankReplay(next),w.minute)].filter(x=>x.borrowerId===q.borrowerId&&x.outstandingPrincipalOre>0);
 const existing=active.reduce((n,x)=>sum(n,Math.max(...x.installments.filter(t=>t.paidMinute===null).map(t=>t.amountOre))),0);
 const lenderDebt=[...review.loans,...bankLoanRows(bankReplay(next),w.minute)].filter(x=>x.borrowerId===q.lenderId&&x.status==='overdue');
 if(borrower.arrearsOre>0||active.some(x=>x.status==='overdue'||x.restructure)||lenderDebt.length||sum(existing,Math.max(...schedule.map(t=>t.amountOre)))>weeklyCapacity||q.principalOre>creditFree(next,q.lenderId))throw Error('Credit affordability or funding failed');
 w.agents[q.lenderId].balanceOre-=q.principalOre;w.agents[q.borrowerId].balanceOre=sum(w.agents[q.borrowerId].balanceOre,q.principalOre);
 for(const id of [q.borrowerId,q.lenderId])account(next,id).entries.push(creditEntries(w,id).find(e=>e.ref===JSON.stringify(['9d50-loan',q.loanId])));
 validatePersonalCredit(next);return next;
}
function payDuePersonalLoans(s){
 const review=personalCreditReview(s),w=s.calendar,headroom=new Map(),due=[];
 for(const q of review.loans)for(const t of q.installments)if(t.paidMinute===null&&t.dueMinute<=w.minute)due.push({q,t});
 due.sort((a,b)=>a.t.dueMinute-b.t.dueMinute||cmp(a.q.loanId,b.q.loanId)||a.t.installment-b.t.installment);
 const blocked=new Set();
 for(const {q,t} of due){
  if(blocked.has(q.loanId))continue;
  if(!headroom.has(q.borrowerId))headroom.set(q.borrowerId,creditFree(s,q.borrowerId));
  const free=Math.min(headroom.get(q.borrowerId),creditFree(s,q.borrowerId));
  if(t.amountOre>free){blocked.add(q.loanId);continue;}
  const p={synthetic:true,loanId:q.loanId,borrowerId:q.borrowerId,lenderId:q.lenderId,installment:t.installment,minute:w.minute,principalOre:t.principalOre,interestOre:t.interestOre,amountOre:t.amountOre};
  w.agents[q.borrowerId].balanceOre-=p.amountOre;w.agents[q.lenderId].balanceOre=sum(w.agents[q.lenderId].balanceOre,p.amountOre);
  (w.personalLoanPayments??=[]).push(p);headroom.set(q.borrowerId,headroom.get(q.borrowerId)-p.amountOre);
  for(const id of [q.borrowerId,q.lenderId])account(s,id).entries.push(creditEntries(w,id).find(e=>e.ref===JSON.stringify(['9d50-loan-pay',q.loanId,t.installment])));
 }
 validatePersonalCredit(s);
}

// 9D-50R: a fully cash-backed savings institution. Founder funding and
// deposits are real transfers; deposits are liabilities, not bank income.
// Weekly interest is conditional on available bank equity, not guaranteed.
// Only the minimum balance held throughout the completed week earns interest.
function bankEntries(w,id){
 return (w.savingsBanks??[]).filter(b=>b.founderId===id).map(b=>({kind:'bank-capital-given',ref:JSON.stringify(['9d50-bank',b.bankId]),bankId:b.bankId,minute:b.minute,amountOre:b.capitalOre})).concat((w.savingsBankEvents??[]).filter(e=>e.actorId===id&&['deposit','withdrawal'].includes(e.kind)).map(e=>({kind:e.kind==='deposit'?'bank-deposit':'bank-withdrawal',ref:JSON.stringify(['9d50-bank-transfer',e.bankId,e.transferId]),bankId:e.bankId,minute:e.minute,amountOre:e.amountOre}))).concat((w.savingsBankEvents??[]).filter(e=>e.borrowerId===id&&['loan-open','loan-payment'].includes(e.kind)).map(e=>({kind:e.kind==='loan-open'?'bank-loan-received':'bank-loan-payment',ref:JSON.stringify(['9d50-bank-loan',e.bankId,e.loanId,e.kind==='loan-open'?0:e.installment]),bankId:e.bankId,minute:e.minute,amountOre:e.kind==='loan-open'?e.principalOre:e.amountOre,principalOre:e.principalOre,interestOre:e.kind==='loan-open'?0:e.interestOre})));
}
function bankReplay(s){
 const w=s.calendar,banks=w.savingsBanks??[],events=w.savingsBankEvents??[],states=new Map(),refs=new Set(),actors=new Set();
 if(!Array.isArray(banks)||!Array.isArray(events)||(banks.length||events.length)&&w.archive)throw Error('Restore bank history');
 for(const b of banks){
  if(b?.synthetic!==true||typeof b.bankId!=='string'||!b.bankId.trim()||states.has(b.bankId)||!account(s,b.founderId)||w.agents[b.founderId]?.kind!=='npc'||!money(b.capitalOre)||!b.capitalOre||!money(b.minute)||b.minute>w.minute||!money(b.weeklyRateBps)||b.weeklyRateBps>20)throw Error('Invalid savings institution');
  states.set(b.bankId,{b,cashOre:b.capitalOre,depositOre:0,interestOre:0,accounts:new Map(),floor:new Map(),lastMinute:b.minute,nextClose:Math.floor(b.minute/10080)*10080+10080,skippedWeeks:0,loans:new Map(),loanInterestOre:0,realizedCreditLossOre:0});actors.add(b.founderId);
 }
 for(const e of events){
  const v=states.get(e?.bankId);
  if(!v||e.synthetic!==true||!money(e.minute)||e.minute<v.lastMinute||e.minute>w.minute)throw Error('Invalid bank chronology');
  if(e.kind==='week-close'){
   if(e.minute!==v.nextClose)throw Error('Invalid bank weekly close');
   let due=0;const awards=[];
   for(const [actorId,minimum] of [...v.floor].sort(([a],[b])=>cmp(a,b))){
    const amountOre=Number(BigInt(minimum)*BigInt(v.b.weeklyRateBps)/10000n);
    if(amountOre){due=sum(due,amountOre);awards.push({actorId,amountOre});}
   }
   const funded=due<=v.cashOre-v.depositOre;
   if(e.funded!==funded||JSON.stringify(e.awards)!==JSON.stringify(funded?awards:[]))throw Error('Invalid bank interest evidence');
   if(funded)for(const a of awards){v.accounts.set(a.actorId,sum(v.accounts.get(a.actorId),a.amountOre));v.depositOre=sum(v.depositOre,a.amountOre);v.interestOre=sum(v.interestOre,a.amountOre);}
   else v.skippedWeeks++;
   v.floor=new Map(v.accounts);v.nextClose=sum(v.nextClose,10080);
  }else if(e.kind==='loan-open'||e.kind==='business-loan-open'){
   if(bankRiskAt(v,e.minute).some(q=>q.riskClass==='nonperforming')||e.minute>=v.nextClose||typeof e.loanId!=='string'||!e.loanId.trim()||v.loans.has(e.loanId)||(e.kind==='loan-open'?(e.borrowerId===v.b.founderId||!account(s,e.borrowerId)||w.agents[e.borrowerId]?.kind!=='npc'||e.businessId!==undefined):(!s.businessContracts?.some(h=>h.businessId===e.businessId&&h.operations)||e.borrowerId!==undefined))||!money(e.weeks)||e.weeks<1||e.weeks>52||!money(e.principalOre)||e.principalOre<e.weeks||!money(e.weeklyRateBps)||e.weeklyRateBps>100||e.principalOre>v.cashOre-v.depositOre)throw Error('Invalid or unfunded bank loan');
   v.loans.set(e.loanId,{q:e,schedule:creditSchedule(e),payments:[]});v.cashOre-=e.principalOre;if(e.kind==='loan-open')actors.add(e.borrowerId);
  }else if(e.kind==='loan-restructure'){
   const l=v.loans.get(e.loanId),first=l?.schedule[l.payments.length];
   if(e.minute>=v.nextClose||!first||l.closed||l.restructure||e.borrowerAccepted!==true||e.bankAccepted!==true||!money(e.deferWeeks)||e.deferWeeks<1||e.deferWeeks>4||e.minute-first.dueMinute<7*DAY)throw Error('Invalid or premature loan restructuring');
   const oldDue=first.dueMinute,delay=sum(e.minute,e.deferWeeks*10080)-oldDue;
   // Keep paid installments and all contractual amounts unchanged.
   l.schedule=l.schedule.map((t,i)=>i<l.payments.length?t:{...t,dueMinute:sum(t.dueMinute,delay)});
   l.restructure={minute:e.minute,deferWeeks:e.deferWeeks,originalFirstDueMinute:oldDue,allowanceFloorBps:e.minute-oldDue>=30*DAY?10000:2500};
  }else if(e.kind==='business-loan-close'){
   const l=v.loans.get(e.loanId),remaining=l?.schedule.slice(l.payments.length),principal=remaining?.reduce((n,t)=>sum(n,t.principalOre),0);
   const closure=(w.businessLiquidations??[]).find(x=>x.businessId===e.businessId&&x.minute===e.minute&&x.decisionId===e.decisionId);
   const claim=closure?.bankClaims?.find(x=>x.bankId===e.bankId&&x.loanId===e.loanId);
   const interest=remaining?.filter(t=>t.dueMinute<=e.minute).reduce((n,t)=>sum(n,t.interestOre),0);
   if(e.minute>=v.nextClose||!l||l.closed||l.q.kind!=='business-loan-open'||l.q.businessId!==e.businessId||!principal||!claim||!money(e.recoveryOre)||!money(e.writeOffOre)||sum(e.recoveryOre,e.writeOffOre)!==principal||e.interestWaivedOre!==interest||['recoveryOre','writeOffOre','interestWaivedOre'].some(k=>e[k]!==claim[k]))throw Error('Invalid bank liquidation settlement');
   l.closed={minute:e.minute,recoveryOre:e.recoveryOre,writeOffOre:e.writeOffOre,interestWaivedOre:e.interestWaivedOre};v.cashOre=sum(v.cashOre,e.recoveryOre);v.realizedCreditLossOre=sum(v.realizedCreditLossOre,e.writeOffOre);
  }else if(e.kind==='loan-payment'||e.kind==='business-loan-payment'){
   const l=v.loans.get(e.loanId),term=l?.schedule[l.payments.length];
   if(e.minute>=v.nextClose||!term||l.closed||e.kind!==(l.q.kind==='business-loan-open'?'business-loan-payment':'loan-payment')||e.borrowerId!==l.q.borrowerId||e.businessId!==l.q.businessId||e.installment!==term.installment||e.minute<term.dueMinute||['principalOre','interestOre','amountOre'].some(k=>e[k]!==term[k]))throw Error('Invalid bank loan repayment');
   l.payments.push(e);v.cashOre=sum(v.cashOre,e.amountOre);v.loanInterestOre=sum(v.loanInterestOre,e.interestOre);
  }else{
   if(!['deposit','withdrawal'].includes(e.kind)||typeof e.transferId!=='string'||!e.transferId.trim()||!account(s,e.actorId)||w.agents[e.actorId]?.kind!=='npc'||!money(e.amountOre)||!e.amountOre||e.minute>=v.nextClose)throw Error('Invalid savings transfer');
   const ref=JSON.stringify([e.bankId,e.transferId]);if(refs.has(ref))throw Error('Duplicate savings transfer');refs.add(ref);actors.add(e.actorId);
   const current=v.accounts.get(e.actorId)??0;
   if(e.kind==='deposit'){v.accounts.set(e.actorId,sum(current,e.amountOre));v.cashOre=sum(v.cashOre,e.amountOre);v.depositOre=sum(v.depositOre,e.amountOre);if(!v.floor.has(e.actorId))v.floor.set(e.actorId,0);}
   else {if(e.amountOre>current||e.amountOre>v.cashOre)throw Error('Insufficient savings');const remaining=current-e.amountOre;v.accounts.set(e.actorId,remaining);v.floor.set(e.actorId,Math.min(v.floor.get(e.actorId)??0,remaining));v.cashOre-=e.amountOre;v.depositOre-=e.amountOre;}
  }
  if(v.cashOre<v.depositOre||!money(v.cashOre)||!money(v.depositOre))throw Error('Unbacked deposits');
  v.lastMinute=e.minute;
 }
 return {states,actors};
}
function validateSavingsBanks(s){
 const r=bankReplay(s);
 for(const [id,l] of Object.entries(s.economy.accounts))if(l.entries.some(e=>['bank-capital-given','bank-deposit','bank-withdrawal','bank-loan-received','bank-loan-payment'].includes(e.kind)))r.actors.add(id);
 for(const id of r.actors)if(!reconcileEconomy(s,id)?.ok)throw Error('Unreconciled savings transfer');
 return r;
}
export function savingsBankReview(s){
 if(s?.synthetic!==true||s.authority!=='minute-calendar')throw Error('Synthetic pilot required');
 const {states}=validateSavingsBanks(s),loans=bankLoanRows({states},s.calendar.minute);
 const banks=[...states.values()].map(v=>({bankId:v.b.bankId,founderId:v.b.founderId,cashOre:v.cashOre,depositLiabilityOre:v.depositOre,equityOre:sum(v.cashOre-v.depositOre,loans.filter(q=>q.bankId===v.b.bankId).reduce((n,q)=>sum(n,q.outstandingPrincipalOre),0)),loanPrincipalOre:loans.filter(q=>q.bankId===v.b.bankId).reduce((n,q)=>sum(n,q.outstandingPrincipalOre),0),loanInterestReceivedOre:v.loanInterestOre,...bankRiskSummary(v,s.calendar.minute),liquidSurplusOre:v.cashOre-v.depositOre,interestCreditedOre:v.interestOre,weeklyRateBps:v.b.weeklyRateBps,skippedWeeks:v.skippedWeeks,nextCloseMinute:v.nextClose,accounts:[...v.accounts].sort(([a],[b])=>cmp(a,b)).map(([actorId,balanceOre])=>({actorId,balanceOre})),ok:true}));
 return {synthetic:true,minute:s.calendar.minute,banks,loans,cashOre:banks.reduce((n,b)=>sum(n,b.cashOre),0),depositLiabilityOre:banks.reduce((n,b)=>sum(n,b.depositLiabilityOre),0),equityOre:banks.reduce((n,b)=>sum(n,b.equityOre),0),ok:true,scope:'Cash-backed deposits; lending only from liquid surplus; loans at contractual principal plus separate prudential loss allowances; no deposit creation or legal debt forgiveness'};
}
export function openSavingsBank(s,terms){
 if(s?.synthetic!==true||s.authority!=='minute-calendar'||terms?.synthetic!==true||terms.accepted!==true)throw Error('Invalid accepted bank opening');
 const next=structuredClone(s),w=next.calendar,b={synthetic:true,bankId:terms.bankId,founderId:terms.founderId,capitalOre:terms.capitalOre,weeklyRateBps:terms.weeklyRateBps,minute:w.minute};
 validateSavingsBanks(next);w.savingsBanks=[...(w.savingsBanks??[]),b];bankReplay(next);
 if(b.capitalOre>creditFree(next,b.founderId))throw Error('Insufficient founder surplus');
 w.agents[b.founderId].balanceOre-=b.capitalOre;
 account(next,b.founderId).entries.push(bankEntries(w,b.founderId).find(x=>x.ref===JSON.stringify(['9d50-bank',b.bankId])));
 validateSavingsBanks(next);return next;
}
export function settleSavingsTransfer(s,terms){
 if(s?.synthetic!==true||s.authority!=='minute-calendar'||terms?.synthetic!==true||terms.accepted!==true)throw Error('Invalid accepted savings transfer');
 const next=structuredClone(s),w=next.calendar;
 validateSavingsBanks(next);
 const e={synthetic:true,bankId:terms.bankId,transferId:terms.transferId,actorId:terms.actorId,kind:terms.kind,amountOre:terms.amountOre,minute:w.minute};
 w.savingsBankEvents=[...(w.savingsBankEvents??[]),e];bankReplay(next);
 const a=w.agents[e.actorId];
 if(e.kind==='deposit'){if(e.amountOre>creditFree(next,e.actorId))throw Error('Insufficient depositor surplus');a.balanceOre-=e.amountOre;}
 else a.balanceOre=sum(a.balanceOre,e.amountOre);
 account(next,e.actorId).entries.push(bankEntries(w,e.actorId).find(x=>x.ref===JSON.stringify(['9d50-bank-transfer',e.bankId,e.transferId])));
 validateSavingsBanks(next);return next;
}
function closeSavingsBankWeek(s){
 const {states}=validateSavingsBanks(s),w=s.calendar;
 for(const v of states.values()){
  if(v.nextClose!==w.minute)throw Error('Missing bank weekly boundary');
  const awards=[...v.floor].sort(([a],[b])=>cmp(a,b)).map(([actorId,minimum])=>({actorId,amountOre:Number(BigInt(minimum)*BigInt(v.b.weeklyRateBps)/10000n)})).filter(a=>a.amountOre>0);
  const due=awards.reduce((n,a)=>sum(n,a.amountOre),0),funded=due<=v.cashOre-v.depositOre;
  (w.savingsBankEvents??=[]).push({synthetic:true,bankId:v.b.bankId,kind:'week-close',minute:w.minute,funded,awards:funded?awards:[]});
 }
 validateSavingsBanks(s);
}

// 9D-50S: bank loans share the existing schedule and household affordability
// rules. Cash is lent only from surplus above 100% deposit coverage.
function bankLoanRows(replay,now){
 const out=[];
 for(const v of replay.states.values())for(const l of v.loans.values()){
  const installments=l.schedule.map((t,i)=>({...t,paidMinute:l.payments[i]?.minute??null}));
  const remaining=l.closed?[]:installments.filter(t=>t.paidMinute===null),due=remaining.filter(t=>t.dueMinute<=now);
  out.push({...l.q,...(l.closed?{liquidation:{...l.closed}}:{}),...(l.restructure?{restructure:{...l.restructure}}:{}),installments,outstandingPrincipalOre:remaining.reduce((n,t)=>sum(n,t.principalOre),0),dueOre:due.reduce((n,t)=>sum(n,t.amountOre),0),dueInterestOre:due.reduce((n,t)=>sum(n,t.interestOre),0),interestPaidOre:l.payments.reduce((n,t)=>sum(n,t.interestOre),0),status:l.closed?'liquidated':!remaining.length?'repaid':due.length?'overdue':'current'});
 }
 return out;
}
export function settleBankLoan(s,terms){
 if(s?.synthetic!==true||s.authority!=='minute-calendar'||terms?.synthetic!==true||terms.borrowerAccepted!==true||terms.bankAccepted!==true||!money(terms.maxDebtServiceBps)||terms.maxDebtServiceBps>10000)throw Error('Invalid bank loan consent');
 const next=structuredClone(s),w=next.calendar,banking=savingsBankReview(next),personal=personalCreditReview(next);
 const q={synthetic:true,kind:'loan-open',bankId:terms.bankId,loanId:terms.loanId,borrowerId:terms.borrowerId,principalOre:terms.principalOre,weeks:terms.weeks,weeklyRateBps:terms.weeklyRateBps,minute:w.minute};
 (w.savingsBankEvents??=[]).push(q);
 bankReplay(next);
 const borrower=account(next,q.borrowerId),recent=borrower.entries.filter(e=>e.kind==='payroll'&&e.minute>w.minute-40320&&e.minute<=w.minute).reduce((n,e)=>sum(n,e.amountOre),0);
 const capacity=Number(BigInt(recent)*BigInt(terms.maxDebtServiceBps)/40000n);
 const active=[...banking.loans,...personal.loans].filter(x=>x.borrowerId===q.borrowerId&&x.outstandingPrincipalOre>0);
 const existing=active.reduce((n,x)=>sum(n,Math.max(...x.installments.filter(t=>t.paidMinute===null).map(t=>t.amountOre))),0);
 if(borrower.arrearsOre>0||active.some(x=>x.status==='overdue'||x.restructure)||sum(existing,Math.max(...creditSchedule(q).map(t=>t.amountOre)))>capacity)throw Error('Bank credit affordability failed');
 w.agents[q.borrowerId].balanceOre=sum(w.agents[q.borrowerId].balanceOre,q.principalOre);
 borrower.entries.push(bankEntries(w,q.borrowerId).find(e=>e.ref===JSON.stringify(['9d50-bank-loan',q.bankId,q.loanId,0])));
 validateSavingsBanks(next);return next;
}
function payDueBankLoans(s){
 const review=savingsBankReview(s),w=s.calendar,due=[],blocked=new Set();
 for(const q of review.loans.filter(q=>q.kind==='loan-open'&&q.status!=='liquidated'))for(const t of q.installments)if(t.paidMinute===null&&t.dueMinute<=w.minute)due.push({q,t});
 due.sort((a,b)=>a.t.dueMinute-b.t.dueMinute||cmp(a.q.bankId,b.q.bankId)||cmp(a.q.loanId,b.q.loanId)||a.t.installment-b.t.installment);
 for(const {q,t} of due){
  const key=JSON.stringify([q.bankId,q.loanId]);
  if(blocked.has(key))continue;
  if(t.amountOre>creditFree(s,q.borrowerId)){blocked.add(key);continue;}
  const e={synthetic:true,kind:'loan-payment',bankId:q.bankId,loanId:q.loanId,borrowerId:q.borrowerId,installment:t.installment,minute:w.minute,principalOre:t.principalOre,interestOre:t.interestOre,amountOre:t.amountOre};
  w.agents[q.borrowerId].balanceOre-=e.amountOre;w.savingsBankEvents.push(e);
  account(s,q.borrowerId).entries.push(bankEntries(w,q.borrowerId).find(x=>x.ref===JSON.stringify(['9d50-bank-loan',q.bankId,q.loanId,t.installment])));
 }
 validateSavingsBanks(s);
}

// 9D-50T: shared bank journal, validated by the existing bank replay.
// Business cash is independently replayed by the authoritative operating ledger.
export function validateBankBusinessJournal(s){validateSavingsBanks(s);}

// 9D-50U: prudential impairment, separate from contractual outstanding debt.
// Fixed synthetic policy: 25% allowance after 7 days past due, 100% after 30.
// No cash event, debt cancellation, or claim that this is regulatory IFRS.
function bankRiskAt(v,now){
 const rows=[];
 for(const l of v.loans.values()){
  const remaining=l.closed?[]:l.schedule.slice(l.payments.length),principalOre=remaining.reduce((n,t)=>sum(n,t.principalOre),0);
  const first=remaining[0]?.dueMinute??null;
  const overdueDays=first===null?0:Math.max(0,Math.floor((now-first)/DAY));
  const floor=l.restructure?.allowanceFloorBps??0;
  const riskClass=l.closed?'liquidated':!principalOre?'repaid':overdueDays>=30||floor===10000?'nonperforming':overdueDays>=7?'impaired':floor>0?'restructured':first<=now?'past-due':'performing';
  const allowanceBps=riskClass==='nonperforming'?10000:['impaired','restructured'].includes(riskClass)?2500:0;
  const allowanceOre=Number(BigInt(principalOre)*BigInt(allowanceBps)/10000n);
  rows.push({bankId:v.b.bankId,loanId:l.q.loanId,...(l.q.businessId!==undefined?{businessId:l.q.businessId}:{borrowerId:l.q.borrowerId}),principalOre,overdueDays,riskClass,allowanceBps,allowanceOre,carryingValueOre:principalOre-allowanceOre});
 }
 return rows;
}
function bankRiskSummary(v,now){
 const creditRisk=bankRiskAt(v,now),grossPrincipalOre=creditRisk.reduce((n,q)=>sum(n,q.principalOre),0),lossAllowanceOre=creditRisk.reduce((n,q)=>sum(n,q.allowanceOre),0);
 const nonperformingPrincipalOre=creditRisk.filter(q=>q.riskClass==='nonperforming').reduce((n,q)=>sum(n,q.principalOre),0);
 const riskAdjustedEquityOre=sum(v.cashOre-v.depositOre,grossPrincipalOre-lossAllowanceOre);
 return {creditRisk,realizedCreditLossOre:v.realizedCreditLossOre,lossAllowanceOre,riskAdjustedEquityOre,nonperformingPrincipalOre,nonperformingLoanRatioBps:grossPrincipalOre?Number(BigInt(nonperformingPrincipalOre)*10000n/BigInt(grossPrincipalOre)):0,creditRestricted:nonperformingPrincipalOre>0,netInterestOre:v.loanInterestOre-v.interestOre};
}

// 9D-50U extension: one consensual payment deferral for an overdue bank
// loan. No new money, debt forgiveness, additional interest or erasure of
// impairment. A new decision is required after the rescheduled term.
export function restructureBankLoan(s,terms){
 if(s?.synthetic!==true||s.authority!=='minute-calendar'||terms?.synthetic!==true||terms.borrowerAccepted!==true||terms.bankAccepted!==true)throw Error('Invalid restructuring consent');
 const next=structuredClone(s),w=next.calendar,before=savingsBankReview(next);
 const q=before.loans.find(x=>x.bankId===terms.bankId&&x.loanId===terms.loanId);
 if(!q||q.status!=='overdue'||q.restructure)throw Error('Missing eligible overdue loan');
 (w.savingsBankEvents??=[]).push({synthetic:true,kind:'loan-restructure',bankId:q.bankId,loanId:q.loanId,minute:w.minute,deferWeeks:terms.deferWeeks,borrowerAccepted:true,bankAccepted:true});
 const after=savingsBankReview(next),r=after.loans.find(x=>x.bankId===q.bankId&&x.loanId===q.loanId);
 if(after.cashOre!==before.cashOre||after.depositLiabilityOre!==before.depositLiabilityOre||after.equityOre!==before.equityOre||r.outstandingPrincipalOre!==q.outstandingPrincipalOre||r.interestPaidOre!==q.interestPaidOre)throw Error('Unbalanced restructuring');
 return next;
}

 // Funded estate purchases use the same protected cash as credit transactions.
export function estatePurchaseHeadroom(s,id){
 if(!account(s,id)||!reconcileEconomy(s,id)?.ok)return 0;
 return creditFree(s,id);
}
