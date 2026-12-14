// 9C-3: shared editorial interests and isolated, simulated culture invitations.
// No editorial event is executable without separately authored synthetic terms.
import {reserve} from './calendar-engine.mjs';
import {canSpendDiscretionary} from './household-economy.mjs';
import {effectiveInterests,relationship} from './social-psychology.mjs';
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
}
function ready(s,id,e){
 const a=s.calendar.agents[id],p=s.profiles[id],c=p?.culturePolicy,t=p?.socialPolicy;
 return a?.kind==='npc'&&a.placeId!==null&&c?.enabled===true&&unit(c.initiative)&&unit(c.willingness)&&unit(c.threshold)&&int(c.maxPriceOre)&&t?.enabled===true&&Array.isArray(t.blockedIds)&&own(s.economy?.accounts,id)&&p.needs.hunger<80&&p.needs.fatigue<80&&effectiveInterests(p).includes(e.topicId)&&!s.calendar.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status))&&!s.culture.invitations.some(q=>q.eventId===e.id&&q.members.includes(id));
}
function route(w,a,from,to){
 return w.routes.filter(r=>r.from===from&&r.to===to&&a.modes.includes(r.mode)&&int(r.costOre)&&int(r.minutes)&&r.minutes>0).sort((x,y)=>x.costOre-y.costOre||x.minutes-y.minutes||cmp(x.id,y.id))[0];
}
function trip(s,id,e,limit){
 const w=s.calendar,a=w.agents[id],out=a.placeId===e.placeId?null:route(w,a,a.placeId,e.placeId),back=a.homeId===e.placeId?null:route(w,a,e.placeId,a.homeId);
 if(a.placeId!==e.placeId&&!out||a.homeId!==e.placeId&&!back)return null;
 if(e.startMinute-(out?.minutes??0)<w.minute||e.startMinute+e.durationMinutes+(back?.minutes??0)>w.minute+limit)return null;
 const cost=e.priceOre+(out?.costOre??0)+(back?.costOre??0);
 if(!int(cost)||cost>s.profiles[id].culturePolicy.maxPriceOre||!canSpendDiscretionary(s,id,cost))return null;
 return {cost,travel:{...(out?{outRoute:out.id}:{}),...(back?{returnRoute:back.id}:{})}};
}
function compatible(s,a,b){
 if(s.profiles[a].socialPolicy.blockedIds.includes(b)||s.profiles[b].socialPolicy.blockedIds.includes(a))return false;
 return !s.culture.invitations.some(q=>q.status==='declined'&&q.members.includes(a)&&q.members.includes(b)&&s.calendar.minute-q.minute<2880);
}
export function planCulture(s,limit=120){
 initializeCulture(s);
 const w=s.calendar,now=w.minute,ids=Object.keys(w.agents).sort(cmp),used=new Set();
 // Bounded same-slot planning avoids blocking future work or study for days.
 const events=Object.values(w.catalog).filter(e=>e.kind==='culture'&&e.admission===true&&e.syntheticAdmission===true&&e.syntheticExactPrice===true&&int(e.priceOre)&&int(e.startMinute)&&int(e.durationMinutes)&&e.durationMinutes>0&&e.startMinute>=now&&e.startMinute+e.durationMinutes<=now+limit&&w.places[e.placeId]?.socialAllowed===true).sort((a,b)=>a.startMinute-b.startMinute||cmp(a.id,b.id));
 const offset=s.decisions%Math.max(1,ids.length);
 for(const a of [...ids.slice(offset),...ids.slice(0,offset)]){
  if(used.has(a))continue;
  for(const e of events){
   if(!ready(s,a,e)||s.profiles[a].culturePolicy.initiative<s.profiles[a].culturePolicy.threshold)continue;
   const ta=trip(s,a,e,limit);if(!ta)continue;
   const partners=ids.filter(b=>b!==a&&!used.has(b)&&ready(s,b,e)&&compatible(s,a,b)).map(b=>({b,trip:trip(s,b,e,limit),trust:relationship(s,a,b).trust})).filter(x=>x.trip).sort((x,y)=>y.trust-x.trust||x.trip.cost-y.trip.cost||cmp(x.b,y.b));
   if(!partners.length)continue;
   const {b,trip:tb}=partners[0],id=JSON.stringify(['culture9c',e.id,a,b]),members=[a,b],p=s.profiles[b].culturePolicy;
   used.add(a);used.add(b);
   const accepted=p.willingness>=p.threshold;
   const record={id,eventId:e.id,minute:now,members,approvals:accepted?members:[a],simulated:true};
   if(!accepted){s.culture.invitations.push({...record,status:'declined'});break;}
   const r=reserve(s.calendar,{bookingId:id,eventId:e.id,start:e.startMinute,members,accepted:members,travel:{[a]:ta.travel,[b]:tb.travel}});
   s.culture.invitations.push({...record,status:r.ok?'accepted':'unavailable',...(r.ok?{}:{reason:r.reason})});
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
  for(const id of q.members)s.calendar.agents[id].memory.push({eventId:JSON.stringify([q.id,id,'culture']),minute:b.end,kind:'culture',cultureEventId:q.eventId,partnerId:q.members.find(a=>a!==id),outcome:'completed'});
  s.culture.completed.push({id:q.id,eventId:q.eventId,members:[...q.members],minute:b.end,simulated:true});
 }
}
