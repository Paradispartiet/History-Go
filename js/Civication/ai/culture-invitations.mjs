// 9C-3: shared editorial interests and isolated, simulated culture invitations.
// No editorial event is executable without separately authored synthetic terms.
import {reserve} from './calendar-engine.mjs';
import {validSyntheticMenu,chooseSyntheticDish} from './restaurant-intelligence.mjs';
import {canSpendDiscretionary} from './household-economy.mjs';
import {effectiveInterests,relationship,colleagueLeisureEligible,observeColleagueLeisure,independentMeetEligible,observeIndependentMeeting,maintenanceMeetEligible,maintenancePriority} from './social-psychology.mjs';
const int=n=>Number.isSafeInteger(n)&&n>=0;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o??{},k);
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
const key=(a,b)=>JSON.stringify([a,b].sort(cmp));
export function sharedCultureOptions(discovery){
 if(discovery?.version!==1||!Array.isArray(discovery.rows))throw Error('Invalid culture discovery');
 const byEvent=new Map(),ids=new Set();
 for(const r of discovery.rows){
  if(typeof r.candidateId!=='string'||ids.has(r.candidateId)||!Array.isArray(r.options))throw Error('Invalid culture profile');
  ids.add(r.candidateId);const seen=new Set();
  for(const o of r.options){
   if(typeof o.eventId!=='string'||seen.has(o.eventId)||o.status!=='category_interest_only'||o.activationAllowed!==false||o.admissionConfirmed!==false||o.scheduleConfirmed!==false)throw Error('Invalid culture option');
   seen.add(o.eventId);if(!byEvent.has(o.eventId))byEvent.set(o.eventId,[]);byEvent.get(o.eventId).push(r.candidateId);
  }
 }
 const pairs=new Map();
 for(const [eventId,members] of byEvent){
  members.sort(cmp);
  for(let i=0;i<members.length;i++)for(let j=i+1;j<members.length;j++){
   const k=key(members[i],members[j]);if(!pairs.has(k))pairs.set(k,{candidateIds:[members[i],members[j]],eventIds:[],status:'shared_interest_only',friendshipConfirmed:false,activationAllowed:false});
   pairs.get(k).eventIds.push(eventId);
  }
 }
 const rows=[...pairs.values()].sort((a,b)=>cmp(key(...a.candidateIds),key(...b.candidateIds)));
 return {version:1,counts:{pairs:rows.length,events:new Set(rows.flatMap(r=>r.eventIds)).size,pairEventLinks:rows.reduce((n,r)=>n+r.eventIds.length,0),activated:0},rows};
}
export function initializeCulture(s){
 if(s.synthetic!==true||s.authority!=='minute-calendar')throw Error('Synthetic culture pilot only');
 s.culture??={version:1,invitations:[],completed:[]};
 s.culture.futurePlans??=[];
}
function ready(s,id,e){
 const a=s.calendar.agents[id],p=s.profiles[id],c=p?.culturePolicy,t=p?.socialPolicy;
 return a?.kind==='npc'&&a.placeId!==null&&c?.enabled===true&&unit(c.initiative)&&unit(c.willingness)&&unit(c.threshold)&&int(c.maxPriceOre)&&t?.enabled===true&&Array.isArray(t.blockedIds)&&own(s.economy?.accounts,id)&&p.needs.hunger<80&&p.needs.fatigue<80&&effectiveInterests(p).includes(e.topicId)&&!s.calendar.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status))&&!s.culture.invitations.some(q=>q.eventId===e.id&&q.members.includes(id));
}
function route(w,a,from,to){
 return w.routes.filter(r=>r.from===from&&r.to===to&&a.modes.includes(r.mode)&&int(r.costOre)&&int(r.minutes)&&r.minutes>0).sort((x,y)=>x.costOre-y.costOre||x.minutes-y.minutes||cmp(x.id,y.id))[0];
}
// Extended evenings are explicitly authored, opt-in, bounded to six hours and
// a single simulation day. Cross-venue meals require explicit opt-in.
function itinerary(w,e){
 if(e.syntheticEvening!==true)return {events:[e],start:e.startMinute,end:e.startMinute+e.durationMinutes,extended:false};
 const events=[e];
 for(const [field,before] of [['mealBeforeId',true],['mealAfterId',false]]){
  if(e[field]==null)continue;
  const m=own(w.catalog,e[field])?w.catalog[e[field]]:null;
  if(!m||m.kind!=='culture-meal'||m.syntheticMenu!==undefined&&!validSyntheticMenu(m)||m.syntheticExactPrice!==true||m.syntheticAdmission!==true||!own(w.places,m.placeId)||w.places[m.placeId].socialAllowed!==true||m.placeId!==e.placeId&&e.syntheticCityEvening!==true||!int(m.startMinute)||!int(m.durationMinutes)||!m.durationMinutes||!int(m.priceOre)||!Number.isFinite(m.relief)||m.relief<0||m.relief>100||before&&m.startMinute+m.durationMinutes>e.startMinute||!before&&m.startMinute<e.startMinute+e.durationMinutes)return null;
  events.push(m);
 }
 events.sort((a,b)=>a.startMinute-b.startMinute||cmp(a.id,b.id));
 const start=events[0].startMinute,end=events.at(-1).startMinute+events.at(-1).durationMinutes;
 if(!int(end)||end-start>360||Math.floor(start/1440)!==Math.floor((end-1)/1440))return null;
 return {events,start,end,extended:true};
}
function workConflict(s,id,start,end){
 const w=s.profiles[id].economyPolicy?.work,day=Math.floor(start/1440),base=day*1440;
 return w&&w.weekdays.includes(day%7)&&start<base+w.endMinute&&end>base+w.startMinute;
}
function trip(s,id,e,limit){
 const w=s.calendar,a=w.agents[id],p=s.profiles[id].culturePolicy,plan=itinerary(w,e);
 if(!plan)return null;
 const first=plan.events[0],last=plan.events.at(-1);
 const out=a.placeId===first.placeId?null:route(w,a,a.placeId,first.placeId),back=a.homeId===last.placeId?null:route(w,a,last.placeId,a.homeId);
 if(a.placeId!==first.placeId&&!out||a.homeId!==last.placeId&&!back)return null;
 const transfers=[];
 for(let i=1;i<plan.events.length;i++){
  const prev=plan.events[i-1],next=plan.events[i];
  const r=prev.placeId===next.placeId?null:route(w,a,prev.placeId,next.placeId);
  if(prev.placeId!==next.placeId&&!r||prev.startMinute+prev.durationMinutes+(r?.minutes??0)>next.startMinute)return null;
  transfers.push(r);
 }
 if(e.syntheticCityEvening===true&&p.cityEvening!==true)return null;
 const food=s.profiles[id].foodPreferences;
 if(food!=null){
  if(!Array.isArray(food.avoidTags)||!food.avoidTags.every(x=>typeof x==='string')||!Array.isArray(food.preferredTags)||!food.preferredTags.every(x=>typeof x==='string'))return null;
  if(plan.events.some(m=>m.kind==='culture-meal'&&m.syntheticMenu===undefined&&(!Array.isArray(m.foodTags)||m.foodTags.some(t=>food.avoidTags.includes(t)))))return null;
 }
 const depart=plan.start-(out?.minutes??0),finish=plan.end+(back?.minutes??0);
 if(depart<w.minute)return null;
 if(plan.extended){
  if(p.extendedEvening!==true||!int(p.maxEveningMinutes)||p.maxEveningMinutes<120||p.maxEveningMinutes>360||finish-depart>p.maxEveningMinutes||depart>=w.minute+limit||finish>Math.floor(w.minute/1440)*1440+1440||workConflict(s,id,depart,finish))return null;
  // A career participant must finish required studies before a multi-slot evening.
  const career=s.career?.actors?.[id];
  if(career&&s.career.catalog.courses.some(q=>effectiveInterests(s.profiles[id]).includes(q.topicId)&&!career.certificates.some(c=>c.certificate===q.certificate)))return null;
 }else if(finish>w.minute+limit||(e.syntheticCoworkerLeisure===true||e.syntheticIndependentMeeting===true)&&(workConflict(s,id,depart,finish)||Math.floor(depart/1440)!==Math.floor((finish-1)/1440)))return null;
 const fixedCost=plan.events.filter(x=>x.syntheticMenu===undefined).reduce((n,x)=>n+x.priceOre,0)+(out?.costOre??0)+(back?.costOre??0)+transfers.reduce((n,r)=>n+(r?.costOre??0),0);
 const menus=plan.events.filter(x=>x.syntheticMenu!==undefined),choices={};
 const min=menus.map(m=>chooseSyntheticDish(m,{avoidTags:food?.avoidTags??[],preferredTags:[]},Number.MAX_SAFE_INTEGER));
 if(min.some(d=>!d))return null;
 let cost=fixedCost;
 const ceiling=Math.min(p.maxPriceOre,a.balanceOre-s.profiles[id].economyPolicy.foodReserveOre);
 for(let i=0;i<menus.length;i++){
  const later=min.slice(i+1).reduce((n,d)=>n+d.priceOre,0);
  const dish=chooseSyntheticDish(menus[i],food,ceiling-cost-later,a.memory);
  if(!dish)return null;choices[menus[i].id]=dish.id;cost+=dish.priceOre;
 }
 if(!int(cost)||cost>p.maxPriceOre||!canSpendDiscretionary(s,id,cost))return null;
 return {cost,plan,out,back,transfers,choices,travel:{...(out?{outRoute:out.id}:{}),...(back?{returnRoute:back.id}:{})}};
}
// Reserve the complete chain on a temporary world. Any failure discards every
// component, so a sold-out synthetic meal cannot leave a paid show reservation.
function reserveEvening(w,e,id,members,trips){
 const plan=trips[0].plan;
 let world=w;const componentIds=[];
 for(let i=0;i<plan.events.length;i++){
  const item=plan.events[i],bookingId=item.id===e.id?id:JSON.stringify([id,'component',i]);
  const travel=Object.fromEntries(members.map((actor,j)=>[actor,{...((i===0?trips[j].out:trips[j].transfers[i-1])?{outRoute:(i===0?trips[j].out:trips[j].transfers[i-1]).id}:{}),...(i===plan.events.length-1&&trips[j].back?{returnRoute:trips[j].back.id}:{})}]));
  const dishChoices=item.syntheticMenu!==undefined?Object.fromEntries(members.map((actor,j)=>[actor,trips[j].choices[item.id]])):undefined;
  const r=reserve(world,{bookingId,eventId:item.id,start:item.startMinute,members,accepted:members,travel,...(dishChoices?{dishChoices}:{})});
  if(!r.ok)return {world:w,ok:false,reason:r.reason};
  world=r.world;componentIds.push(bookingId);
 }
 return {world,ok:true,componentIds};
}
function compatible(s,a,b,e){
 if(e?.syntheticCoworkerLeisure===true&&!colleagueLeisureEligible(s,a,b))return false;
 if(e?.syntheticIndependentMeeting===true&&!independentMeetEligible(s,a,b))return false;
 if(e?.syntheticFriendshipMaintenance===true&&(e.syntheticIndependentMeeting!==true||!maintenanceMeetEligible(s,a,b)))return false;
 if(s.profiles[a].socialPolicy.blockedIds.includes(b)||s.profiles[b].socialPolicy.blockedIds.includes(a))return false;
 return !s.culture.invitations.some(q=>q.status==='declined'&&q.members.includes(a)&&q.members.includes(b)&&s.calendar.minute-q.minute<2880);
}
// Tentative plans are not calendar reservations. They cannot spend money,
// guarantee future availability, or displace work/study at execution time.
// 9D-26: known conflicts are evidence, not proof of future availability.
// Future travel, fatigue, course schedules and affordability are rechecked at execution.
export function futureCultureCalendarReview(s,id,e){
 const w=s.calendar,p=s.profiles[id];
 if(!p||w.agents[id]?.kind!=='npc'||!e||e.kind!=='culture'||!int(e.startMinute)||!int(e.durationMinutes)||!e.durationMinutes)throw Error('Invalid future culture review');
 const plan=itinerary(w,e);
 if(!plan||!int(plan.start)||!int(plan.end)||plan.end<=plan.start||plan.start<w.minute||plan.start>w.minute+7*1440||plan.end-plan.start>360)return {status:'unreviewable',startMinute:null,endMinute:null,conflicts:[],reservationCreated:false};
 const conflicts=[];
 for(const l of w.legs){
  if(l.actorId===id&&['active','pending'].includes(l.status)&&l.start<plan.end&&l.end>plan.start)conflicts.push({kind:'calendar',id:l.id});
 }
 const work=p.economyPolicy?.work;
 if(work)for(let day=Math.floor(plan.start/1440);day<=Math.floor((plan.end-1)/1440);day++){
  const base=day*1440;
  if(work.weekdays.includes(day%7)&&plan.start<base+work.endMinute&&plan.end>base+work.startMinute)conflicts.push({kind:'work',day});
 }
 conflicts.sort((a,b)=>cmp(a.kind,b.kind)||cmp(a.id??String(a.day),b.id??String(b.day)));
 return {status:conflicts.length?'known-conflict':'no-known-conflict',startMinute:plan.start,endMinute:plan.end,conflicts,reservationCreated:false};
}
function futureEligible(s,id,e){
 const p=s.profiles[id],q=p?.culturePolicy,t=p?.socialPolicy;
 return s.calendar.agents[id]?.kind==='npc'&&q?.enabled===true&&q.advancePlanning===true&&unit(q.initiative)&&unit(q.willingness)&&unit(q.threshold)&&int(q.maxPriceOre)&&t?.enabled===true&&Array.isArray(t.blockedIds)&&own(s.economy?.accounts,id)&&effectiveInterests(p).includes(e.topicId)&&e.priceOre<=q.maxPriceOre&&(e.syntheticEvening!==true||q.extendedEvening===true)&&(e.syntheticCityEvening!==true||q.cityEvening===true)&&(q.calendarAwareAdvancePlanning!==true||futureCultureCalendarReview(s,id,e).status==='no-known-conflict');
}
export function planFutureCulture(s,limit=120){
 initializeCulture(s);
 const now=s.calendar.minute,day=Math.floor(now/1440);
 if(s.culture.lastFuturePlanDay===day)return;
 s.culture.lastFuturePlanDay=day;
 const plans=s.culture.futurePlans,used=new Set(plans.filter(q=>q.status==='tentative').flatMap(q=>q.members));
 const ids=Object.keys(s.calendar.agents).sort(cmp);
 const events=Object.values(s.calendar.catalog).filter(e=>e.kind==='culture'&&e.admission===true&&e.syntheticAdmission===true&&e.syntheticExactPrice===true&&int(e.priceOre)&&int(e.startMinute)&&int(e.durationMinutes)&&e.durationMinutes>0&&e.startMinute>=now+limit&&e.startMinute<=now+7*1440&&(e.syntheticEvening===true?itinerary(s.calendar,e)!==null:e.startMinute%limit+e.durationMinutes<=limit)&&s.calendar.places[e.placeId]?.socialAllowed===true).sort((a,b)=>a.startMinute-b.startMinute||cmp(a.id,b.id));
 for(const e of events)for(const a of ids){
  if(used.has(a)||!futureEligible(s,a,e)||s.profiles[a].culturePolicy.initiative<s.profiles[a].culturePolicy.threshold||plans.some(q=>q.eventId===e.id&&q.members.includes(a)))continue;
  const partner=ids.filter(b=>b!==a&&!used.has(b)&&futureEligible(s,b,e)&&compatible(s,a,b,e)&&s.profiles[b].culturePolicy.willingness>=s.profiles[b].culturePolicy.threshold&&!plans.some(q=>q.eventId===e.id&&q.members.includes(b))).sort((b,c)=>(e.syntheticFriendshipMaintenance===true?maintenancePriority(s,a,c)-maintenancePriority(s,a,b):0)||relationship(s,a,c).trust-relationship(s,a,b).trust||cmp(b,c))[0];
  if(!partner)continue;
  const members=[a,partner];used.add(a);used.add(partner);
  plans.push({id:JSON.stringify(['culture-intent',e.id,...members]),eventId:e.id,members,createdMinute:now,startMinute:e.startMinute,status:'tentative',costVerifiedForExecution:false,reservationCreated:false});
 }
}
function intendedPartner(s,id,e){
 const q=s.culture.futurePlans.find(q=>q.status==='tentative'&&q.eventId===e.id&&q.startMinute===e.startMinute&&q.members.includes(id));
 return q?q.members.find(b=>b!==id):null;
}
export function settleFutureCulture(s,limit=120){
 initializeCulture(s);const now=s.calendar.minute;
 for(const q of s.culture.futurePlans){
  if(q.status!=='tentative')continue;
  const e=own(s.calendar.catalog,q.eventId)?s.calendar.catalog[q.eventId]:null;
  if(!e||e.kind!=='culture'||e.admission!==true||e.syntheticAdmission!==true||e.syntheticExactPrice!==true||e.startMinute!==q.startMinute){
   q.status='withdrawn';q.resolvedMinute=now;continue;
  }
  const actual=s.culture.invitations.find(x=>x.eventId===q.eventId&&x.members.length===2&&q.members.every(id=>x.members.includes(id)));
  if(actual){q.status=actual.status==='accepted'?'reserved':actual.status;q.resolvedMinute=now;q.reservationCreated=actual.status==='accepted';q.bookingId=actual.status==='accepted'?actual.id:null;continue;}
  if(!q.members.every(id=>futureEligible(s,id,e))||!compatible(s,...q.members,e)){
   q.status='withdrawn';q.resolvedMinute=now;continue;
  }
  if((e.syntheticEvening===true?(itinerary(s.calendar,e)?.start??q.startMinute):q.startMinute)<now+limit){q.status='expired';q.resolvedMinute=now;}
 }
}
export function planCulture(s,limit=120){
 initializeCulture(s);
 const w=s.calendar,now=w.minute,ids=Object.keys(w.agents).sort(cmp),used=new Set();
 // Bounded same-slot planning avoids blocking future work or study for days.
 const events=Object.values(w.catalog).filter(e=>e.kind==='culture'&&e.admission===true&&e.syntheticAdmission===true&&e.syntheticExactPrice===true&&int(e.priceOre)&&int(e.startMinute)&&int(e.durationMinutes)&&e.durationMinutes>0&&e.startMinute>=now&&(e.syntheticEvening===true?itinerary(w,e)!==null:e.startMinute+e.durationMinutes<=now+limit)&&w.places[e.placeId]?.socialAllowed===true).sort((a,b)=>a.startMinute-b.startMinute||cmp(a.id,b.id));
 const offset=s.decisions%Math.max(1,ids.length);
 for(const a of [...ids.slice(offset),...ids.slice(0,offset)]){
  if(used.has(a))continue;
  for(const e of events){
   if(!ready(s,a,e)||s.profiles[a].culturePolicy.initiative<s.profiles[a].culturePolicy.threshold)continue;
   const ta=trip(s,a,e,limit);if(!ta)continue;
   const intended=intendedPartner(s,a,e);
   const partners=ids.filter(b=>b!==a&&!used.has(b)&&ready(s,b,e)&&compatible(s,a,b,e)&&(!intended||b===intended)&&(!intendedPartner(s,b,e)||intendedPartner(s,b,e)===a)).map(b=>({b,trip:trip(s,b,e,limit),trust:relationship(s,a,b).trust})).filter(x=>x.trip).sort((x,y)=>(e.syntheticFriendshipMaintenance===true?maintenancePriority(s,a,y.b)-maintenancePriority(s,a,x.b):0)||y.trust-x.trust||x.trip.cost-y.trip.cost||cmp(x.b,y.b));
   if(!partners.length)continue;
   const {b,trip:tb}=partners[0],id=JSON.stringify(['culture9c',e.id,a,b]),members=[a,b],p=s.profiles[b].culturePolicy;
   used.add(a);used.add(b);
   const accepted=p.willingness>=p.threshold;
   const record={id,eventId:e.id,minute:now,members,approvals:accepted?members:[a],simulated:true};
   if(!accepted){s.culture.invitations.push({...record,status:'declined'});break;}
   const r=ta.plan.extended?reserveEvening(s.calendar,e,id,members,[ta,tb]):reserve(s.calendar,{bookingId:id,eventId:e.id,start:e.startMinute,members,accepted:members,travel:{[a]:ta.travel,[b]:tb.travel}});
   s.culture.invitations.push({...record,status:r.ok?'accepted':'unavailable',...(r.ok?(r.componentIds?{componentIds:r.componentIds}:{}):{reason:r.reason})});
   if(r.ok)s.calendar=r.world;
   break;
  }
 }
}
export function observeCulture(s){
 initializeCulture(s);
 for(const q of s.culture.invitations){
  if(q.status!=='accepted'||s.culture.completed.some(x=>x.id===q.id))continue;
  const b=s.calendar.bookings.find(x=>x.id===q.id&&x.status==='completed');
  if(!b||b.eventId!==q.eventId||b.members.length!==2||!q.members.every(id=>q.approvals.includes(id)&&b.members.includes(id)&&s.calendar.legs.some(l=>l.bookingId===b.id&&l.actorId===id&&l.type==='event'&&l.status==='completed')))continue;
  const chain=q.componentIds??[q.id];
  if(!chain.every(id=>s.calendar.bookings.some(x=>x.id===id&&x.status==='completed')))continue;
  const finish=q.componentIds?Math.max(...s.calendar.legs.filter(l=>chain.includes(l.bookingId)).map(l=>l.end)):b.end;
  for(const id of q.members){
   const details=q.componentIds?{components:chain.map(k=>{const x=s.calendar.bookings.find(b=>b.id===k);return {eventId:x.eventId,placeId:x.placeId};}),spentOre:s.calendar.legs.filter(l=>l.actorId===id&&chain.includes(l.bookingId)).reduce((n,l)=>n+l.priceOre,0)}:{};
   s.calendar.agents[id].memory.push({eventId:JSON.stringify([q.id,id,'culture']),minute:finish,kind:'culture',cultureEventId:q.eventId,partnerId:q.members.find(a=>a!==id),outcome:'completed',...details});
  }
  observeColleagueLeisure(s,q,b,finish);
  observeIndependentMeeting(s,q,b,finish);
  s.culture.completed.push({id:q.id,eventId:q.eventId,members:[...q.members],minute:finish,simulated:true});
 }
}
