// Phase 8D: isolated browser-compatible pilot adapter to the ported 7B calendar.
// Scores, need growth and completion-based learning adapted from phase 7D.
// Only synthetic venues and actors may be supplied. Never writes player state.
import {advanceCalendar,reserve} from './calendar-engine.mjs';
import {initializeSocial,planSocial,observeSocial,observeInterest,effectiveInterests} from './social-psychology.mjs';
import {initializeGroups,planGroups,observeGroups} from './group-dynamics.mjs';
import {initializeEconomy,planWork,observeEconomy,canSpendDiscretionary} from './household-economy.mjs';
import {initializeCareer,runLaborMarket,planStudy,observeCareer} from './career-education.mjs';
import {initializeCulture,planCulture,observeCulture,planFutureCulture,settleFutureCulture} from './culture-invitations.mjs';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const clamp=n=>Math.min(100,Math.max(0,n));
const STEP=120;
const allowed=new Set(['meal','rest','interest','routine']);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function validate(s){
 if(s?.version!==1||s.authority!=='minute-calendar'||s.synthetic!==true||s.calendar?.version!==1||!int(s.calendar.minute)||!int(s.nextDecision)||s.nextDecision<s.calendar.minute||s.nextDecision-s.calendar.minute>STEP||!s.profiles)throw Error('Invalid isolated pilot');
}

// 9D-7: explicitly authored daily meal slots for the isolated synthetic pilot.
// Home food prices are authored preparation/food costs, not a grocery inventory.
// Historical menu rows cannot authorize bookings.
const mealWindows={breakfast:[360,600],lunch:[660,840],dinner:[960,1260]};
const mealSettings=['home','cafe','workplace','restaurant'];
const mealText=x=>typeof x==='string'&&x.trim().length>0;
const mealTags=x=>Array.isArray(x)&&x.every(mealText)&&new Set(x).size===x.length;
function validateMealPolicy(p){
 const q=p.mealRhythm;
 if(q==null)return;
 if(q.synthetic!==true||q.enabled!==true||!int(q.maxHomeMealOre)||!int(q.maxOutsideMealOre)||!mealTags(q.preferredTags)||!mealTags(q.avoidTags)||!q.preferredSettings||typeof q.preferredSettings!=='object'||Array.isArray(q.preferredSettings)||Object.keys(q.preferredSettings).some(k=>!own(mealWindows,k)||!mealSettings.includes(q.preferredSettings[k]))||q.workplaceId!=null&&!mealText(q.workplaceId)||!p.economyPolicy)throw Error('Invalid synthetic meal rhythm policy');
}
function mealDefinition(e){
 const m=e.dailyMeal;
 return e.kind==='meal'&&m?.synthetic===true&&own(mealWindows,m.slot)&&mealSettings.includes(m.setting)&&mealTags(m.foodTags)&&int(e.priceOre)&&int(e.durationMinutes)&&e.durationMinutes>0&&Number.isFinite(e.relief)&&e.relief>0;
}
function planDailyMeal(s,id,limit){
 const w=s.calendar,a=w.agents[id],p=s.profiles[id],q=p.mealRhythm;
 if(!q||a.placeId===null||p.needs.hunger<20||!own(s.economy.accounts,id))return false;
 const day=Math.floor(w.minute/1440),base=day*1440,candidates=[];
 const already=new Set(a.memory.filter(m=>m.kind==='daily-meal'&&m.outcome==='completed'&&m.day===day).map(m=>m.slot));
 for(const e of Object.values(w.catalog)){
  if(!mealDefinition(e))continue;
  const m=e.dailyMeal,window=mealWindows[m.slot];
  if(already.has(m.slot)||m.foodTags.some(t=>q.avoidTags.includes(t)))continue;
  if(m.setting==='home'&&e.placeId!==a.homeId||m.setting!=='home'&&e.placeId===a.homeId||m.setting==='workplace'&&e.placeId!==q.workplaceId)continue;
  const out=a.placeId===e.placeId?null:route(w,a,a.placeId,e.placeId),back=a.homeId===e.placeId?null:route(w,a,e.placeId,a.homeId);
  if(a.placeId!==e.placeId&&!out||a.homeId!==e.placeId&&!back)continue;
  const start=Math.max(w.minute+(out?.minutes??0),base+window[0],e.startMinute??0),end=start+e.durationMinutes;
  if(end>base+window[1]||end+(back?.minutes??0)>w.minute+limit||e.endMinute!=null&&end>e.endMinute)continue;
  const total=e.priceOre+(out?.costOre??0)+(back?.costOre??0);
  if(!int(total)||total>a.balanceOre||total>(m.setting==='home'?q.maxHomeMealOre:q.maxOutsideMealOre))continue;
  if(m.setting!=='home'&&!canSpendDiscretionary(s,id,total))continue;
  const taste=m.foodTags.filter(t=>q.preferredTags.includes(t)).length;
  const priority=taste*12+(q.preferredSettings[m.slot]===m.setting?25:0)-Math.ceil(total/1000)*2-Math.ceil(((out?.minutes??0)+(back?.minutes??0))/5);
  candidates.push({e,start,out,back,total,priority});
 }
 candidates.sort((a,b)=>b.priority-a.priority||a.total-b.total||cmp(a.e.id,b.e.id));
 for(const {e,start,out,back} of candidates){
  const travel={...(out?{outRoute:out.id}:{}),...(back?{returnRoute:back.id}:{})};
  const r=reserve(w,{bookingId:JSON.stringify(['9d7-meal',day,id,e.dailyMeal.slot]),eventId:e.id,start,members:[id],accepted:[id],travel:{[id]:travel}});
  if(r.ok){s.calendar=r.world;return true;}
 }
 return false;
}

export function startPilot(calendar,profiles,{synthetic=false,careerCatalog=null}={}){
 if(!synthetic||calendar?.version!==1||!int(calendar.minute)||calendar.minute%STEP||calendar.legs.length||calendar.bookings.length||Object.keys(calendar.agents).length!==Object.keys(profiles).length)throw Error('Settled synthetic pilot required');
 const copy=structuredClone(profiles);
 for(const [id,a] of Object.entries(calendar.agents)){
  const p=own(copy,id)?copy[id]:null;
  if(a.kind!=='npc'||!p||!Array.isArray(p.interests)||!['hunger','fatigue'].every(k=>Number.isFinite(p.needs?.[k])&&p.needs[k]>=0&&p.needs[k]<=100))throw Error('Invalid pilot actor');
  validateMealPolicy(p);
  p.learning={};
 }
 const s={version:1,authority:'minute-calendar',synthetic:true,calendar:structuredClone(calendar),profiles:copy,nextDecision:calendar.minute,decisions:0};
 initializeSocial(s);initializeGroups(s);initializeEconomy(s);initializeCareer(s,careerCatalog);initializeCulture(s);return s;
}
function route(w,a,from,to){
 return w.routes.filter(r=>r.from===from&&r.to===to&&a.modes.includes(r.mode)&&int(r.costOre)&&Number.isSafeInteger(r.minutes)&&r.minutes>0).sort((a,b)=>a.costOre-b.costOre||a.minutes-b.minutes||cmp(a.id,b.id))[0];
}
function score(p,e){
 const base=e.kind==='meal'?.20+p.needs.hunger/125:e.kind==='rest'?.15+p.needs.fatigue/125:e.kind==='routine'?.25:effectiveInterests(p).includes(e.topicId)?.78:.32;
 return Math.min(1,Math.max(0,base+(own(p.learning,e.id)?p.learning[e.id].value:0)*.20));
}
function choose(s){
 runLaborMarket(s);
 planWork(s,STEP);
 planStudy(s,STEP);
 planCulture(s,STEP);
 settleFutureCulture(s,STEP);
 planFutureCulture(s,STEP);
 planGroups(s,STEP);
 planSocial(s,STEP);
 const w=s.calendar,ids=Object.keys(w.agents).sort(cmp);
 const offset=s.decisions%Math.max(1,ids.length);
 for(const id of [...ids.slice(offset),...ids.slice(0,offset)]){
  const a=s.calendar.agents[id],p=s.profiles[id];
  if(s.calendar.legs.some(l=>l.actorId===id&&['active','pending'].includes(l.status)))continue;
  if(planDailyMeal(s,id,STEP))continue;
  const candidates=Object.values(w.catalog).filter(e=>e.dailyMeal===undefined&&(!p.mealRhythm||e.kind!=='meal')&&allowed.has(e.kind)&&int(e.priceOre)&&int(e.durationMinutes)&&e.durationMinutes>0&&(!['meal','rest'].includes(e.kind)||Number.isFinite(e.relief)&&e.relief>=0)).sort((a,b)=>score(p,b)-score(p,a)||cmp(a.id,b.id));
  for(const e of candidates){
   const out=a.placeId===e.placeId?null:route(w,a,a.placeId,e.placeId);
   const back=a.homeId===e.placeId?null:route(w,a,e.placeId,a.homeId);
   if(a.placeId!==e.placeId&&!out||a.homeId!==e.placeId&&!back)continue;
   const start=w.minute+(out?.minutes??0);
   if(start+e.durationMinutes+(back?.minutes??0)>w.minute+STEP)continue;
   if(!['meal','rest'].includes(e.kind)&&!canSpendDiscretionary(s,id,e.priceOre+(out?.costOre??0)+(back?.costOre??0)))continue;
   const travel={...(out?{outRoute:out.id}:{}),...(back?{returnRoute:back.id}:{})};
   const r=reserve(s.calendar,{bookingId:JSON.stringify(['8d',w.minute,id]),eventId:e.id,start,members:[id],accepted:[id],travel:{[id]:travel}});
   if(r.ok){s.calendar=r.world;break;}
  }
 }
 s.decisions++;s.nextDecision+=STEP;
}
function grow(p,n){p.needs.hunger=clamp(p.needs.hunger+n/60*4);p.needs.fatigue=clamp(p.needs.fatigue+n/60*2);}
function settle(s,target){
 const before=s.calendar.minute;
 const done=new Set(s.calendar.legs.filter(l=>l.status==='completed').map(l=>l.id));
 s.calendar=advanceCalendar(s.calendar,target);
 const events=s.calendar.legs.filter(l=>l.type==='event'&&l.status==='completed'&&!done.has(l.id));
 for(const [id,p] of Object.entries(s.profiles)){
  let t=before;
  for(const l of events.filter(l=>l.actorId===id).sort((a,b)=>a.end-b.end)){
   grow(p,l.end-t);t=l.end;
   const e=s.calendar.catalog[s.calendar.bookings.find(b=>b.id===l.bookingId).eventId];
   let signal=.1;
   if(e.kind==='meal'||e.kind==='culture-meal'||e.kind==='rest'){
    const k=e.kind==='rest'?'fatigue':'hunger',prev=p.needs[k];
    p.needs[k]=clamp(prev-e.relief);signal=(prev-p.needs[k])/100;
   }
   if(!own(p.learning,e.id))Object.defineProperty(p.learning,e.id,{value:{completed:0,value:0},enumerable:true,writable:true,configurable:true});
   const q=p.learning[e.id];q.completed++;q.value+=.2*(signal-q.value);
   if(p.mealRhythm&&mealDefinition(e))s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'daily-meal']),kind:'daily-meal',day:Math.floor(l.start/1440),slot:e.dailyMeal.slot,setting:e.dailyMeal.setting,placeId:e.placeId,minute:l.end,priceOre:l.priceOre,outcome:'completed'});
   if(e.kind==='culture-meal'&&l.dish)s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'dish']),kind:'meal-choice',dishId:l.dish.id,dishName:l.dish.name,placeId:e.placeId,minute:l.end,priceOre:l.dish.priceOre,outcome:'completed'});
   observeInterest(s,id,e,l);
  }
  grow(p,target-t);
 }
 observeSocial(s);
 observeGroups(s);
 observeEconomy(s);
 observeCareer(s);
 observeCulture(s);
}
export function advancePilot(state,target){
 validate(state);
 if(!int(target)||target<state.calendar.minute||target-state.calendar.minute>1440)throw Error('Invalid pilot clock advance');
 const s=structuredClone(state);
 for(const p of Object.values(s.profiles))validateMealPolicy(p);
 if(!s.social)initializeSocial(s);
 initializeGroups(s);initializeEconomy(s);initializeCareer(s);initializeCulture(s);
 while(s.calendar.minute<target){
  if(s.calendar.minute===s.nextDecision)choose(s);
  settle(s,Math.min(target,s.nextDecision));
 }
 return s;
}
// Existing Civication clock is read only. No timer, independent clock or wallet.
export function advanceFromGameClock(state,clock){
 if(!Number.isSafeInteger(clock?.dayIndex)||clock.dayIndex<1||!int(clock.currentMinutes)||clock.currentMinutes>=1440)throw Error('Invalid game clock');
 return advancePilot(state,(clock.dayIndex-1)*1440+clock.currentMinutes);
}
export function publicStatus(s,id){
 validate(s);
 if(!own(s.calendar.agents,id))return null;
 const a=s.calendar.agents[id],leg=s.calendar.legs.find(l=>l.actorId===id&&l.status==='active');
 return {actorId:id,minute:s.calendar.minute,placeId:a.placeId,status:leg?(leg.type==='event'?'activity':'travelling'):'idle',simulated:true,synthetic:true};
}
