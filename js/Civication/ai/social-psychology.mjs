// Minute-native adaptation of 7I personality, social initiative and directional trust.
// Synthetic pilot only. Never accesses the existing player relationship store.
import {reserve} from './calendar-engine.mjs';
import {validSyntheticMenu,chooseSyntheticDish} from './restaurant-intelligence.mjs';
import {canSpendDiscretionary} from './household-economy.mjs';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const clamp=n=>Math.max(0,Math.min(1,n));
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
const DAY=1440,DECLINE=2880,REPEAT=360,MAX_DRIFT=.15;
const pair=(a,b)=>JSON.stringify([a,b]);
const enabled=p=>p?.socialPolicy?.enabled===true&&['initiative','openness','threshold','receptivity'].every(k=>unit(p.socialPolicy[k]))&&Array.isArray(p.socialPolicy.blockedIds);
export function initializeSocial(s){
 s.social={version:1,initiatives:[],conversations:[],edges:{},observed:[]};
 for(const p of Object.values(s.profiles)){
  if(p.socialPolicy?.enabled===true&&!enabled(p))throw Error('Invalid social policy');
  p.development={confidence:0,curiosity:0,confidenceDay:-1,curiosityDay:-1,topics:{},habits:{}};
 }
}
// The index is derived entirely from authoritative logs. Old snapshots rebuild
// on first use; all new log appends update it in the same synchronous operation.
const undirected=(a,b)=>JSON.stringify([a,b].sort(cmp));
function pairEntry(index,a,b){
 const k=undirected(a,b);
 return index.pairs[k]??={lastInitiative:null,topics:{}};
}
function indexInitiative(index,q){pairEntry(index,q.actorId,q.partnerId).lastInitiative={minute:q.minute,status:q.status};}
function indexConversation(index,q){
 index.completed[JSON.stringify(q.id)]=true;
 if(q.participants.length===2&&q.topicId!==null)pairEntry(index,...q.participants).topics[JSON.stringify(q.topicId)]=q.minute;
}
export function rebuildSocialIndex(s){
 const index={version:1,pairs:{},completed:{},initiatives:s.social.initiatives.length,conversations:s.social.conversations.length};
 for(const q of s.social.initiatives)indexInitiative(index,q);
 for(const q of s.social.conversations)indexConversation(index,q);
 s.social.index=index;return index;
}
function socialIndex(s){
 const i=s.social.index;
 return i?.version===1&&i.initiatives===s.social.initiatives.length&&i.conversations===s.social.conversations.length?i:rebuildSocialIndex(s);
}
function recordInitiative(s,q){
 const i=socialIndex(s);s.social.initiatives.push(q);indexInitiative(i,q);i.initiatives++;
}
function recordConversation(s,q){
 const i=socialIndex(s);s.social.conversations.push(q);indexConversation(i,q);i.conversations++;
}
function requireSocial(s){if(s.synthetic!==true||s.social?.version!==1)throw Error('Invalid synthetic social state');}
function increase(d,k,day){if(day>d[k+'Day']){d[k]=Math.min(MAX_DRIFT,d[k]+.02);d[k+'Day']=day;}}
export function effectiveInterests(p){
 const learned=Object.entries(p.development?.topics??{}).filter(([,days])=>new Set(days).size>=3).map(([id])=>id);
 return [...new Set([...p.interests,...learned])];
}
export function observeInterest(s,actorId,event,leg){
 requireSocial(s);
 if(event.kind!=='interest'||leg.type!=='event'||leg.status!=='completed'||leg.actorId!==actorId||!s.calendar.legs.includes(leg)||s.social.observed.includes(leg.id))return;
 const p=s.profiles[actorId],d=p.development,day=Math.floor(leg.end/DAY);
 if(!d)return;
 const k=JSON.stringify(event.id);
 if(!own(d.habits,k))d.habits[k]={count:0,days:[]};
 const h=d.habits[k];h.count++;if(!h.days.includes(day))h.days.push(day);
 if(typeof event.topicId==='string'&&event.topicId.length){
  const t=event.topicId;if(!own(d.topics,t))Object.defineProperty(d.topics,t,{value:[],enumerable:true,writable:true,configurable:true});
  if(!d.topics[t].includes(day))d.topics[t].push(day);
  increase(d,'curiosity',day);
 }
 s.social.observed.push(leg.id);
}
export function relationship(s,a,b,minute=s.calendar.minute){
 requireSocial(s);
 const edge=own(s.social.edges,pair(a,b))?s.social.edges[pair(a,b)]:null;
 const rows=(edge?.events??[]).filter(e=>e.minute<=minute).sort((a,b)=>a.minute-b.minute);
 const days=new Map();let trust=0,last=null;
 const decay=(from,to)=>Math.floor(Math.max(0,to-from-7*DAY)/DAY)*.01;
 for(const e of rows){
  if(last!==null)trust=clamp(trust-decay(last,e.minute));
  const day=Math.floor(e.minute/DAY);if(!days.has(day)){days.set(day,true);trust=clamp(trust+e.step);}last=e.minute;
 }
 if(last!==null)trust=clamp(trust-decay(last,minute));
 return {trust,familiarity:clamp(days.size*.1),days:days.size,encounters:rows.length,lastMinute:last};
}
function similarity(a,b){
 const x=new Set(effectiveInterests(a)),y=new Set(effectiveInterests(b));
 return x.size&&y.size?[...x].filter(t=>y.has(t)).length/Math.max(x.size,y.size):0;
}
function rating(s,a,b,kind){
 const p=s.profiles[a],q=s.profiles[b],policy=p.socialPolicy;
 const base=kind==='initiate'?policy.initiative:policy.openness;
 const fatigue=clamp(p.needs.fatigue/100);
 return clamp(.5*clamp(base+p.development.confidence)+.25*similarity(p,q)+.15*relationship(s,a,b).trust+.1*(1-fatigue));
}
function eligible(s,id){
 const p=s.profiles[id],a=s.calendar.agents[id];
 return a?.kind==='npc'&&enabled(p)&&a.placeId!==null&&!s.calendar.legs.some(l=>l.actorId===id&&(l.status==='pending'||l.status==='active'));
}
function cooling(s,a,b){
 const last=socialIndex(s).pairs[undirected(a,b)]?.lastInitiative;
 return last&&s.calendar.minute-last.minute<(last.status==='declined'?DECLINE:REPEAT);
}
export function planSocial(s,limit=120){
 requireSocial(s);
 const minute=s.calendar.minute,ids=Object.keys(s.calendar.agents).sort(cmp),used=new Set();
 const offset=s.decisions%Math.max(1,ids.length);
 for(const a of [...ids.slice(offset),...ids.slice(0,offset)]){
  if(used.has(a)||!eligible(s,a))continue;
  const p=s.profiles[a],place=s.calendar.agents[a].placeId;
  if(s.calendar.places[place]?.socialAllowed!==true)continue;
  const event=Object.values(s.calendar.catalog).filter(e=>e.kind==='social'&&e.placeId===place&&e.priceOre===0&&Number.isSafeInteger(e.durationMinutes)&&e.durationMinutes>0&&e.durationMinutes<=limit).sort((x,y)=>cmp(x.id,y.id))[0];
  if(!event)continue;
  const candidates=ids.filter(b=>b!==a&&!used.has(b)&&eligible(s,b)&&s.calendar.agents[b].placeId===place&&!p.socialPolicy.blockedIds.includes(b)&&!s.profiles[b].socialPolicy.blockedIds.includes(a)&&!cooling(s,a,b)).map(b=>({b,score:rating(s,a,b,'initiate')})).filter(x=>x.score>=p.socialPolicy.threshold).sort((x,y)=>y.score-x.score||cmp(x.b,y.b));
  if(!candidates.length)continue;
  const b=candidates[0].b,accepted=rating(s,b,a,'reply')>=s.profiles[b].socialPolicy.threshold;
  const id=JSON.stringify(['social8e',minute,a,b]);
  used.add(a);used.add(b);
  if(!accepted){recordInitiative(s,{id,minute,actorId:a,partnerId:b,status:'declined'});continue;}
  const r=reserve(s.calendar,{bookingId:id,eventId:event.id,start:minute,members:[a,b],accepted:[a,b]});
  if(!r.ok){recordInitiative(s,{id,minute,actorId:a,partnerId:b,status:'unavailable',reason:r.reason});continue;}
  s.calendar=r.world;recordInitiative(s,{id,minute,actorId:a,partnerId:b,status:'accepted'});
 }
}
// Only a reserved, mutually accepted and fully completed two-person event can
// yield a transcript, two episodic memories or trust. Replay is a no-op.
export function observeSocial(s){
 requireSocial(s);
 for(const q of s.social.initiatives){
  if(q.status!=='accepted'||own(socialIndex(s).completed,JSON.stringify(q.id)))continue;
  const b=s.calendar.bookings.find(b=>b.id===q.id&&b.status==='completed');
  if(!b||b.members.length!==2||!b.members.includes(q.actorId)||!b.members.includes(q.partnerId)||s.calendar.catalog[b.eventId]?.kind!=='social')continue;
  const legs=s.calendar.legs.filter(l=>l.bookingId===q.id&&l.type==='event'&&l.status==='completed');
  if(legs.length!==2||!b.members.every(id=>legs.some(l=>l.actorId===id&&l.end===b.end&&l.to===b.placeId)))continue;
  const [a,z]=[q.actorId,q.partnerId],p=s.profiles[a],r=s.profiles[z];
  const shared=effectiveInterests(p).filter(t=>effectiveInterests(r).includes(t)).sort(cmp);
  const topics=socialIndex(s).pairs[undirected(a,z)]?.topics??{};
  shared.sort((x,y)=>(topics[JSON.stringify(x)]??-1)-(topics[JSON.stringify(y)]??-1)||cmp(x,y));
  const topic=shared[0]??null,minute=b.end,day=Math.floor(minute/DAY);
  const c={id:q.id,minute,participants:[a,z],placeId:b.placeId,topicId:topic,turns:[{actorId:a,intent:'open_topic',topicId:topic},{actorId:z,intent:'reply',topicId:topic}],simulated:true};
  for(const [from,to] of [[a,z],[z,a]]){
   const k=pair(from,to);s.social.edges[k]??={from,to,events:[]};
   s.social.edges[k].events.push({id:q.id,minute,step:.02+.06*s.profiles[from].socialPolicy.receptivity});
   increase(s.profiles[from].development,'confidence',day);
   s.calendar.agents[from].memory.push({eventId:JSON.stringify([q.id,from,'conversation']),minute,kind:'conversation',conversationId:q.id,partnerId:to,topicId:topic,outcome:'completed'});
  }
  recordConversation(s,c);
 }
}

// 9D-11: completed, mutually accepted home dinners contribute directional trust.
// Same-day growth remains bounded by relationship(); never credit an invitation alone.
export function observeHostedDinner(s,actorId,event,leg){
 requireSocial(s);
 const h=event.hostedDinner;
 const b=s.calendar.bookings.find(b=>b.id===leg.bookingId);
 if(event.kind!=='hosted-dinner'||leg.actorId!==actorId||leg.status!=='completed'||leg.type!=='event'||!s.calendar.legs.includes(leg)||!b||b.eventId!==event.id||!b.members.includes(actorId)||!h||b.members.length!==h.guestIds.length+1||![h.hostId,...h.guestIds].every(id=>b.members.includes(id)&&s.calendar.legs.some(l=>l.bookingId===b.id&&l.actorId===id&&l.type==='event'&&l.status==='completed'&&l.end===leg.end)))return;
 if(!enabled(s.profiles[actorId]))return;
 for(const other of b.members){
  if(other===actorId||!enabled(s.profiles[other])||s.profiles[actorId].socialPolicy.blockedIds.includes(other)||s.profiles[other].socialPolicy.blockedIds.includes(actorId))continue;
  const k=pair(actorId,other),edge=s.social.edges[k]??={from:actorId,to:other,events:[]};
  if(edge.events.some(e=>e.id===b.id))continue;
  edge.events.push({id:b.id,minute:leg.end,step:.02+.06*s.profiles[actorId].socialPolicy.receptivity});
 }
}

// 9D-19: explicitly authored coworkers, not inferred employment from geography.
// Shared completed work is acquaintance evidence; a meal requires bilateral
// simulated willingness and its own independently affordable reservation.
function workplacePolicy(p){
 const q=p?.socialPolicy?.workplace;
 return enabled(p)&&q?.synthetic===true&&typeof q.teamId==='string'&&q.teamId.trim()&&Array.isArray(q.dinnerEventIds)&&q.dinnerEventIds.every(x=>typeof x==='string'&&x.trim())&&new Set(q.dinnerEventIds).size===q.dinnerEventIds.length&&(q.dinnerWeekdays===undefined||Array.isArray(q.dinnerWeekdays)&&q.dinnerWeekdays.length>0&&new Set(q.dinnerWeekdays).size===q.dinnerWeekdays.length&&q.dinnerWeekdays.every(d=>Number.isSafeInteger(d)&&d>=0&&d<7))&&(q.weeklyTraditions===undefined||typeof q.weeklyTraditions==='boolean')&&p.economyPolicy?.work?.continuousShift===true?q:null;
}
function coworkers(s,a,b){
 const p=s.profiles[a],q=s.profiles[b],x=workplacePolicy(p),y=workplacePolicy(q);
 return x&&y&&x.teamId===y.teamId&&!p.socialPolicy.blockedIds.includes(b)&&!q.socialPolicy.blockedIds.includes(a);
}
function workplaceEvidence(s,a,b,key,minute,kind){
 for(const [from,to] of [[a,b],[b,a]]){
  const k=pair(from,to),edge=s.social.edges[k]??={from,to,events:[]};
  if(!edge.events.some(e=>e.id===key))edge.events.push({id:key,minute,kind,step:.02+.06*s.profiles[from].socialPolicy.receptivity});
 }
}
export function observeCoworkers(s){
 requireSocial(s);
 const day=Math.floor(s.calendar.minute/DAY),from=day*DAY,ids=Object.keys(s.profiles).filter(id=>workplacePolicy(s.profiles[id])).sort(cmp);
 if(ids.length<2)return;
 const byActor=new Map(ids.map(id=>[id,[]]));
 const bookings=new Map(s.calendar.bookings.map(b=>[b.id,b]));
 for(const l of s.calendar.legs){
  if(l.type!=='event'||l.status!=='completed'||l.start<from||!byActor.has(l.actorId))continue;
  const e=s.calendar.catalog[bookings.get(l.bookingId)?.eventId];
  if(e?.kind==='work'&&e.sourceWorkEventId===s.profiles[l.actorId].economyPolicy.work.eventId)byActor.get(l.actorId).push(l);
 }
 for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
  const a=ids[i],b=ids[j];if(!coworkers(s,a,b))continue;
  const key=JSON.stringify(['9d19-workplace',day,a,b]);
  const times=byActor.get(a).flatMap(x=>byActor.get(b).filter(y=>x.to===y.to&&Math.min(x.end,y.end)-Math.max(x.start,y.start)>=30).map(y=>Math.max(x.end,y.end)));
  if(times.length)workplaceEvidence(s,a,b,key,Math.min(...times),'coworker');
 }
 for(const b of s.calendar.bookings){
  if(!b.id.startsWith('["9d19-colleague-dinner",')||b.members.length!==2||!coworkers(s,...b.members))continue;
  const e=s.calendar.catalog[b.eventId];
  if(e?.colleagueDinner?.synthetic!==true)continue;
  if(b.members.every(id=>s.calendar.legs.some(l=>l.bookingId===b.id&&l.actorId===id&&l.type==='event'&&l.status==='completed'&&l.end===b.end)))workplaceEvidence(s,...b.members,b.id,b.end,'colleague-dinner');
 }
}

// 9D-20: derive a weekday custom from matching completed directional evidence.
// A custom is a preference, not a future reservation or friendship status.
export function weeklyColleagueTraditions(s,id){
 requireSocial(s);
 const p=workplacePolicy(s.profiles[id]),now=s.calendar.minute,day=Math.floor(now/DAY),week=Math.floor(day/7);
 if(!p||p.weeklyTraditions!==true)return [];
 const rows=[];
 for(const other of Object.keys(s.profiles).sort(cmp)){
  if(other===id||!coworkers(s,id,other)||workplacePolicy(s.profiles[other]).weeklyTraditions!==true)continue;
  const reciprocal=new Set((s.social.edges[pair(other,id)]?.events??[]).filter(e=>e.kind==='colleague-dinner').map(e=>JSON.stringify([e.id,e.minute])));
  const days=new Map();
  for(const e of s.social.edges[pair(id,other)]?.events??[]){
   if(e.kind!=='colleague-dinner'||!Number.isSafeInteger(e.minute)||e.minute<0||e.minute>now||e.minute<now-28*DAY||!reciprocal.has(JSON.stringify([e.id,e.minute])))continue;
   const d=Math.floor(e.minute/DAY);
   days.set(d,Math.max(days.get(d)??0,e.minute));
  }
  for(let weekday=0;weekday<7;weekday++){
   if(p.dinnerWeekdays&&!p.dinnerWeekdays.includes(weekday)||workplacePolicy(s.profiles[other]).dinnerWeekdays&&!workplacePolicy(s.profiles[other]).dinnerWeekdays.includes(weekday))continue;
   const matching=[...days.keys()].filter(d=>d%7===weekday).sort((a,b)=>b-a),last=matching[0];
   if(last===undefined||!days.has(last-7)||week-Math.floor(last/7)>1)continue;
   let completedWeeks=2;while(days.has(last-completedWeeks*7))completedWeeks++;
   rows.push({partnerId:other,weekday,completedWeeks,lastMinute:days.get(last),due:day===last+7,status:'possible-not-reserved'});
  }
 }
 return rows;
}
function coworkerRoute(w,id,from,to){
 return w.routes.filter(r=>r.from===from&&r.to===to&&w.agents[id].modes.includes(r.mode)&&Number.isSafeInteger(r.minutes)&&r.minutes>0&&Number.isSafeInteger(r.costOre)&&r.costOre>=0).sort((a,b)=>a.costOre-b.costOre||a.minutes-b.minutes||cmp(a.id,b.id))[0];
}
export function planColleagueDinners(s){
 requireSocial(s);
 const now=s.calendar.minute,day=Math.floor(now/DAY),ids=Object.keys(s.profiles).filter(id=>workplacePolicy(s.profiles[id])).sort(cmp),used=new Set();
 const returns=new Map();
 for(const l of s.calendar.legs){
  if(l.type==='travel-home'&&l.status==='pending'&&l.bookingId.startsWith('["9d16-shift",')&&Math.floor(l.start/DAY)===day)returns.set(l.actorId,l);
 }
 for(const a of ids){
  const x=returns.get(a),p=s.profiles[a];
  if(!x||used.has(a)||workplacePolicy(p).dinnerWeekdays&&!workplacePolicy(p).dinnerWeekdays.includes(day%7))continue;
  const due=new Set(weeklyColleagueTraditions(s,a).filter(t=>t.due).map(t=>t.partnerId));
  const partners=ids.filter(b=>b!==a&&!used.has(b)&&coworkers(s,a,b)&&(!workplacePolicy(s.profiles[b]).dinnerWeekdays||workplacePolicy(s.profiles[b]).dinnerWeekdays.includes(day%7))&&returns.get(b)?.from===x.from&&returns.get(b)?.start===x.start&&(s.social.edges[pair(a,b)]?.events??[]).some(e=>e.kind==='coworker'&&e.minute<day*DAY)&&(s.social.edges[pair(b,a)]?.events??[]).some(e=>e.kind==='coworker'&&e.minute<day*DAY)&&!(s.social.edges[pair(a,b)]?.events??[]).some(e=>e.kind==='colleague-dinner'&&e.minute>=(day-1)*DAY)&&rating(s,a,b,'initiate')>=p.socialPolicy.threshold&&rating(s,b,a,'reply')>=s.profiles[b].socialPolicy.threshold).sort((b,c)=>Number(due.has(c))-Number(due.has(b))||relationship(s,a,c).trust-relationship(s,a,b).trust||cmp(b,c));
  for(const b of partners){
   const y=returns.get(b),q=s.profiles[b],base={...s.calendar,legs:s.calendar.legs.filter(l=>l.id!==x.id&&l.id!==y.id)};
   const options=workplacePolicy(p).dinnerEventIds.filter(e=>workplacePolicy(q).dinnerEventIds.includes(e)).sort(cmp);
   let booked=false;
   for(const eventId of options){
    const e=base.catalog[eventId];
    if(e?.colleagueDinner?.synthetic!==true||!validSyntheticMenu(e)||e.placeId===x.from||!Number.isSafeInteger(e.durationMinutes)||e.durationMinutes<=0||!Number.isFinite(e.relief)||e.relief<=0||e.relief>100)continue;
    const members=[a,b],routes={},choices={};let valid=true;
    for(const id of members){
     const profile=s.profiles[id],m=profile.mealRhythm,actor=base.agents[id],out=coworkerRoute(base,id,x.from,e.placeId),back=coworkerRoute(base,id,e.placeId,actor.homeId);
     if(!m||!out||!back||e.placeId===actor.homeId||Math.min(100,profile.needs.fatigue+(x.start-now)/60*2)>80||actor.memory.some(z=>z.kind==='daily-meal'&&z.day===day&&z.slot==='dinner'&&z.outcome==='completed')){valid=false;break;}
     routes[id]={out,back};
    }
    if(!valid)continue;
    // Staggered departure: individual routes converge at one meal start.
    // Waiting at the workplace is unpaid and bounded by authored opening.
    const longest=Math.max(...members.map(id=>routes[id].out.minutes));
    const start=x.start+longest,end=start+e.durationMinutes;
    const opening=base.places[x.from]?.opening??[];
    if(members.some(id=>{
     const wait=longest-routes[id].out.minutes;
     if(wait>30)return true;
     for(let minute=x.start;minute<x.start+wait;minute++)
      if(!opening.some(([from,to])=>from<=minute%10080&&minute%10080<to))return true;
     return false;
    }))continue;
    if(start<day*DAY+960||end>day*DAY+1260||members.some(id=>end+routes[id].back.minutes>x.start+240||end+routes[id].back.minutes>=(day+1)*DAY))continue;
    for(const id of members){
     const actor=base.agents[id],m=s.profiles[id].mealRhythm,{out,back}=routes[id],cost=out.costOre+back.costOre;
     const pending=base.legs.filter(l=>l.actorId===id&&l.status==='pending').reduce((n,l)=>n+l.priceOre,0);
     const cap=Math.min(m.maxOutsideMealOre,actor.balanceOre-pending-s.profiles[id].economyPolicy.foodReserveOre)-cost;
     const dish=chooseSyntheticDish(e,m,cap,actor.memory);
     if(!dish||!canSpendDiscretionary({...s,calendar:base},id,cost+dish.priceOre)){valid=false;break;}
     choices[id]=dish.id;
    }
    if(!valid)continue;
    const id=JSON.stringify(['9d19-colleague-dinner',day,a,b]);
    const travel=Object.fromEntries(members.map(id=>[id,{outRoute:routes[id].out.id,returnRoute:routes[id].back.id}]));
    const r=reserve(base,{bookingId:id,eventId,start,members,accepted:members,travel,dishChoices:choices});
    if(!r.ok)continue;
    s.calendar=r.world;used.add(a);used.add(b);booked=true;break;
   }
   if(booked)break;
  }
 }
}

// 9D-21: historical coworker connections survive a change of workplace.
// Both directions must attest to the same prior completed encounters.
function sharedEvidence(s,a,b,kind,minute=s.calendar.minute){
 const other=new Set((s.social.edges[pair(b,a)]?.events??[]).filter(e=>e.kind===kind).map(e=>JSON.stringify([e.id,e.minute])));
 return (s.social.edges[pair(a,b)]?.events??[]).filter(e=>e.kind===kind&&Number.isSafeInteger(e.minute)&&e.minute>=0&&e.minute<=minute&&other.has(JSON.stringify([e.id,e.minute])));
}
export function colleagueLeisureEligible(s,a,b){
 requireSocial(s);
 if(a===b||!enabled(s.profiles[a])||!enabled(s.profiles[b]))return false;
 const p=s.profiles[a],q=s.profiles[b];
 return p.culturePolicy?.coworkerLeisure===true&&q.culturePolicy?.coworkerLeisure===true&&!p.socialPolicy.blockedIds.includes(b)&&!q.socialPolicy.blockedIds.includes(a)&&sharedEvidence(s,a,b,'coworker').length>0&&sharedEvidence(s,a,b,'colleague-dinner').length>0;
}
export function colleagueLeisureNetwork(s,id){
 requireSocial(s);
 return Object.keys(s.profiles).filter(other=>colleagueLeisureEligible(s,id,other)).sort(cmp).map(other=>{
  const dinners=sharedEvidence(s,id,other,'colleague-dinner'),leisure=sharedEvidence(s,id,other,'colleague-leisure');
  return {partnerId:other,currentCoworker:!!coworkers(s,id,other),completedDinnerDays:new Set(dinners.map(e=>Math.floor(e.minute/DAY))).size,completedLeisureDays:new Set(leisure.map(e=>Math.floor(e.minute/DAY))).size,trust:relationship(s,id,other).trust,status:leisure.length?'outside-work-connection':'established-acquaintance'};
 });
}
export function observeColleagueLeisure(s,q,b,finish){
 requireSocial(s);
 const e=s.calendar.catalog[b.eventId];
 if(e?.syntheticCoworkerLeisure!==true||e.kind!=='culture'||q.status!=='accepted'||b.status!=='completed'||q.id!==b.id||q.eventId!==b.eventId||b.members.length!==2||q.members.length!==2||!q.members.every(id=>q.approvals.includes(id)&&b.members.includes(id))||!Number.isSafeInteger(finish)||finish>b.end&&e.syntheticEvening!==true||finish>s.calendar.minute||finish<b.end)return;
 const [a,z]=b.members;
 if(!colleagueLeisureEligible(s,a,z)||!b.members.every(id=>s.calendar.legs.some(l=>l.bookingId===b.id&&l.actorId===id&&l.type==='event'&&l.status==='completed'&&l.end===b.end)))return;
 if(!(q.componentIds??[b.id]).every(id=>s.calendar.bookings.some(x=>x.id===id&&x.status==='completed')))return;
 workplaceEvidence(s,a,z,b.id,finish,'colleague-leisure');
}

// 9D-22: introductions require bilateral completed outside-work history with
// the host. Sharing a venue, interest or current employer alone is insufficient.
function introductionOptIn(s,id){
 const p=s.profiles[id];
 return enabled(p)&&p.groupPolicy?.enabled===true&&p.groupPolicy?.introductions===true;
}
function unblocked(s,a,b){
 return !s.profiles[a].socialPolicy.blockedIds.includes(b)&&!s.profiles[b].socialPolicy.blockedIds.includes(a);
}
export function canIntroduce(s,host,a,b,minute=s.calendar.minute){
 requireSocial(s);
 if(new Set([host,a,b]).size!==3||![host,a,b].every(id=>introductionOptIn(s,id)))return false;
 if(!unblocked(s,host,a)||!unblocked(s,host,b)||!unblocked(s,a,b))return false;
 const known=(x,y)=>sharedEvidence(s,x,y,'colleague-leisure',minute).length>0||sharedEvidence(s,x,y,'friend-introduction',minute).length>0;
 return known(host,a)&&known(host,b)&&relationship(s,a,b,minute).encounters===0&&relationship(s,b,a,minute).encounters===0;
}
export function observeIntroduction(s,q,b){
 requireSocial(s);
 const e=s.calendar.catalog[b.eventId],members=b.members;
 if(e?.syntheticIntroduction!==true||e.kind!=='group'||q.status!=='accepted'||b.status!=='completed'||q.id!==b.id||q.eventId!==b.eventId||members.length!==3||q.members.length!==3||q.introducedIds?.length!==2||!members.every(id=>q.members.includes(id)&&q.approvals.includes(id)&&s.calendar.legs.some(l=>l.bookingId===b.id&&l.actorId===id&&l.type==='event'&&l.status==='completed'&&l.end===b.end)))return;
 const [a,z]=q.introducedIds,host=q.hostId;
 if(![host,a,z].every(id=>members.includes(id))||!canIntroduce(s,host,a,z,q.minute))return;
 workplaceEvidence(s,a,z,b.id,b.end,'friend-introduction');
 for(const [from,to] of [[a,z],[z,a]])s.calendar.agents[from].memory.push({eventId:JSON.stringify([b.id,from,'introduction']),minute:b.end,kind:'friend-introduction',partnerId:to,introducedBy:host,placeId:e.placeId,outcome:'completed'});
}
export function introductionNetwork(s,id){
 requireSocial(s);
 if(!introductionOptIn(s,id))return [];
 return Object.keys(s.profiles).filter(other=>other!==id&&introductionOptIn(s,other)&&unblocked(s,id,other)).sort(cmp).flatMap(other=>{
  const events=sharedEvidence(s,id,other,'friend-introduction');
  if(!events.length)return [];
  return [{partnerId:other,introducedAt:Math.min(...events.map(e=>e.minute)),trust:relationship(s,id,other).trust,status:'introduced-acquaintance'}];
 });
}

// 9D-23: new acquaintances may independently meet on subsequent days. A
// completed introduction is necessary; the original host need not be present.
export function independentMeetEligible(s,a,b,minute=s.calendar.minute){
 requireSocial(s);
 if(a===b||!enabled(s.profiles[a])||!enabled(s.profiles[b])||!unblocked(s,a,b))return false;
 if(![a,b].every(id=>s.profiles[id].culturePolicy?.independentMeetings===true))return false;
 const day=Math.floor(minute/DAY),prior=sharedEvidence(s,a,b,'friend-introduction',minute);
 return prior.some(e=>Math.floor(e.minute/DAY)<day)&&!sharedEvidence(s,a,b,'independent-meeting',minute).some(e=>Math.floor(e.minute/DAY)===day);
}
export function independentSocialNetwork(s,id){
 requireSocial(s);
 if(!enabled(s.profiles[id])||s.profiles[id].culturePolicy?.independentMeetings!==true)return [];
 return Object.keys(s.profiles).filter(other=>other!==id&&enabled(s.profiles[other])&&s.profiles[other].culturePolicy?.independentMeetings===true&&unblocked(s,id,other)).sort(cmp).flatMap(other=>{
  const introduced=sharedEvidence(s,id,other,'friend-introduction');
  if(!introduced.length)return [];
  const meetings=sharedEvidence(s,id,other,'independent-meeting'),days=new Set(meetings.map(e=>Math.floor(e.minute/DAY))).size;
  const mutualTrust=Math.min(relationship(s,id,other).trust,relationship(s,other,id).trust);
  return [{partnerId:other,completedIndependentDays:days,mutualTrust,status:days>=3&&mutualTrust>=.3?'developing-friendship':days?'independent-acquaintance':'introduced-acquaintance'}];
 });
}
export function observeIndependentMeeting(s,q,b,finish){
 requireSocial(s);
 const e=s.calendar.catalog[b.eventId];
 if(e?.syntheticIndependentMeeting!==true||e.kind!=='culture'||q.status!=='accepted'||b.status!=='completed'||q.id!==b.id||q.eventId!==b.eventId||b.members.length!==2||q.members.length!==2||!q.members.every(id=>q.approvals.includes(id)&&b.members.includes(id))||!Number.isSafeInteger(finish)||finish>s.calendar.minute||finish<b.end)return;
 const [a,z]=b.members;
 if(!independentMeetEligible(s,a,z,q.minute)||!b.members.every(id=>s.calendar.legs.some(l=>l.bookingId===b.id&&l.actorId===id&&l.type==='event'&&l.status==='completed'&&l.end===b.end)))return;
 if(!(q.componentIds??[b.id]).every(id=>s.calendar.bookings.some(x=>x.id===id&&x.status==='completed')))return;
 if(sharedEvidence(s,a,z,'independent-meeting').some(e=>e.id===b.id))return;
 workplaceEvidence(s,a,z,b.id,finish,'independent-meeting');
 for(const [from,to] of [[a,z],[z,a]])s.calendar.agents[from].memory.push({eventId:JSON.stringify([b.id,from,'independent-meeting']),minute:finish,kind:'independent-meeting',partnerId:to,placeId:e.placeId,outcome:'completed'});
}

// 9D-24: individual desired contact intervals are preferences, not duties.
// Historical meetings remain recorded even when a connection becomes dormant.
function contactPolicy(p){
 const q=p?.culturePolicy?.friendshipMaintenance;
 return enabled(p)&&p.culturePolicy.independentMeetings===true&&q?.synthetic===true&&Number.isSafeInteger(q.preferredGapDays)&&q.preferredGapDays>=1&&q.preferredGapDays<=30&&Number.isSafeInteger(q.minGapDays)&&q.minGapDays>=1&&q.minGapDays<=q.preferredGapDays?q:null;
}
function maintenanceHistory(s,a,b,minute){
 const intro=sharedEvidence(s,a,b,'friend-introduction',minute),meetings=sharedEvidence(s,a,b,'independent-meeting',minute);
 return {intro,meetings,days:new Set(meetings.map(e=>Math.floor(e.minute/DAY))).size,last:Math.max(-1,...intro.map(e=>e.minute),...meetings.map(e=>e.minute))};
}
export function friendshipMaintenanceNetwork(s,id,minute=s.calendar.minute){
 requireSocial(s);
 const p=contactPolicy(s.profiles[id]);
 if(!p||!Number.isSafeInteger(minute)||minute<0||minute>s.calendar.minute)return [];
 return Object.keys(s.profiles).sort(cmp).flatMap(other=>{
  if(other===id||!contactPolicy(s.profiles[other])||!unblocked(s,id,other))return [];
  const h=maintenanceHistory(s,id,other,minute);
  if(!h.intro.length||!h.days)return [];
  const gapDays=Math.floor((minute-h.last)/DAY),trust=Math.min(relationship(s,id,other,minute).trust,relationship(s,other,id,minute).trust);
  const q=contactPolicy(s.profiles[other]);
  const status=gapDays>=Math.max(14,p.preferredGapDays*2,q.preferredGapDays*2)?'dormant':h.days>=6&&trust>=.6?'close-friendship':h.days>=3&&trust>=.3?'developing-friendship':'independent-acquaintance';
  return [{partnerId:other,completedIndependentDays:h.days,lastContactMinute:h.last,gapDays,mutualTrust:trust,status,contactDue:gapDays>=p.preferredGapDays,mutualContactWindow:gapDays>=Math.max(p.minGapDays,q.minGapDays)}];
 });
}
export function maintenanceMeetEligible(s,a,b,minute=s.calendar.minute){
 if(!independentMeetEligible(s,a,b,minute))return false;
 const p=contactPolicy(s.profiles[a]),q=contactPolicy(s.profiles[b]);
 if(!p||!q)return false;
 const h=maintenanceHistory(s,a,b,minute);
 return h.days>0&&Math.floor((minute-h.last)/DAY)>=Math.max(p.minGapDays,q.minGapDays);
}
export function maintenancePriority(s,a,b,minute=s.calendar.minute){
 const p=contactPolicy(s.profiles[a]),q=contactPolicy(s.profiles[b]);
 if(!p||!q)return 0;
 const h=maintenanceHistory(s,a,b,minute);
 if(!h.days)return 0;
 const gap=Math.floor((minute-h.last)/DAY);
 return Math.min(2,Math.max(0,gap/p.preferredGapDays-1))+.5*Math.min(2,Math.max(0,gap/q.preferredGapDays-1));
}

// 9D-26: explicitly authored adult kinship, independent of friendship.
export function validateFamily(s){
 const ids=Object.keys(s.profiles),pol=id=>s.profiles[id]?.familyPolicy;
 for(const id of ids){
  const p=pol(id);if(p==null)continue;
  if(p.synthetic!==true||p.adult!==true||!['parentIds','visitEventIds','blockedIds'].every(k=>Array.isArray(p[k])&&new Set(p[k]).size===p[k].length&&p[k].every(x=>typeof x==='string'&&x.trim()))||p.parentIds.some(x=>x===id||!ids.includes(x)||pol(x)?.synthetic!==true||pol(x)?.adult!==true)||p.blockedIds.some(x=>x===id||!ids.includes(x))||!unit(p.initiative)||!unit(p.willingness)||!Number.isSafeInteger(p.maxTripOre)||p.maxTripOre<0)throw Error('Invalid adult family policy');
 }
 for(const id of ids){
  const q=pol(id)?.support;
  if(q==null)continue;
  if(q.synthetic!==true||!['offerEventIds','requestEventIds'].every(k=>Array.isArray(q[k])&&new Set(q[k]).size===q[k].length&&q[k].every(x=>typeof x==='string'&&x.trim()))||!Number.isSafeInteger(q.maxDailyHelpMinutes)||q.maxDailyHelpMinutes<15||q.maxDailyHelpMinutes>180)throw Error('Invalid family support policy');
 }
 for(const id of ids){
  const q=pol(id)?.cashSharing;
  if(q==null)continue;
  if(q.synthetic!==true||!['donorIds','recipientIds'].every(k=>Array.isArray(q[k])&&new Set(q[k]).size===q[k].length&&q[k].every(x=>x!==id&&ids.includes(x)))||!['maxDailyGiftOre','maxWeeklyGiftOre','targetBalanceOre'].every(k=>Number.isSafeInteger(q[k])&&q[k]>=0))throw Error('Invalid family cash policy');
 }
 const visiting=new Set(),done=new Set();
 function visit(id){
  if(visiting.has(id))throw Error('Cyclic family parentage');
  if(done.has(id))return;
  visiting.add(id);for(const p of pol(id)?.parentIds??[])visit(p);
  visiting.delete(id);done.add(id);
 }
 for(const id of ids)visit(id);
}
function kinship(s,a,b){
 const p=s.profiles[a]?.familyPolicy,q=s.profiles[b]?.familyPolicy;
 if(a===b||!p||!q)return [];
 const kinds=[];
 if(p.parentIds.includes(b))kinds.push('parent');
 if(q.parentIds.includes(a))kinds.push('adult-child');
 if(p.parentIds.some(x=>q.parentIds.includes(x)))kinds.push('sibling');
 return kinds;
}
export function familyContactAllowed(s,a,b){
 const p=s.profiles[a],q=s.profiles[b];
 return kinship(s,a,b).length>0&&!p.familyPolicy.blockedIds.includes(b)&&!q.familyPolicy.blockedIds.includes(a)&&!(p.socialPolicy?.blockedIds??[]).includes(b)&&!(q.socialPolicy?.blockedIds??[]).includes(a);
}
// 9D-27: family meals use the existing hosted-dinner planner, with additional
// explicit family authorization and per-person travel ceilings.
export function familyDinnerAllowed(s,e,day){
 const h=e.hostedDinner,f=h?.familyDinner;
 if(f?.synthetic!==true||h.autonomousGenerated===true||!Array.isArray(h.guestIds)||!h.guestIds.length||!Array.isArray(f.weekdays)||!f.weekdays.length||new Set(f.weekdays).size!==f.weekdays.length||!f.weekdays.every(d=>Number.isSafeInteger(d)&&d>=0&&d<7)||!f.weekdays.includes(day%7))return false;
 const members=[h.hostId,...h.guestIds],host=s.profiles[h.hostId]?.familyPolicy;
 if(!host||host.initiative<.5)return false;
 return members.every(id=>{
  const p=s.profiles[id]?.familyPolicy;
  return p?.synthetic===true&&p.adult===true&&p.willingness>=.5&&p.visitEventIds.includes(e.id)&&members.every(other=>other===id||familyContactAllowed(s,id,other));
 });
}
export function familyNetwork(s,id){
 requireSocial(s);validateFamily(s);
 if(!s.profiles[id]?.familyPolicy)return [];
 return Object.keys(s.profiles).sort(cmp).flatMap(other=>{
  const relations=kinship(s,id,other);
  if(!relations.length)return [];
  const visits=s.calendar.agents[id].memory.filter(m=>m.kind==='family-visit'&&m.partnerId===other&&m.outcome==='completed'&&m.minute<=s.calendar.minute);
  const dinners=s.calendar.agents[id].memory.filter(m=>m.kind==='hosted-dinner'&&m.familyDinner===true&&m.outcome==='completed'&&m.participants.includes(other)&&m.minute<=s.calendar.minute);
  const support=s.calendar.agents[id].memory.filter(m=>m.kind==='family-support'&&m.partnerId===other&&m.outcome==='completed'&&m.minute<=s.calendar.minute);
  const cash=s.economy?.accounts?.[id]?.entries??[];
  const gifts=cash.filter(e=>['family-gift-given','family-gift-received'].includes(e.kind)&&e.partnerId===other&&e.minute<=s.calendar.minute);
  return [{partnerId:other,relations,cashGivenOre:gifts.filter(e=>e.kind==='family-gift-given').reduce((n,e)=>n+e.amountOre,0),cashReceivedOre:gifts.filter(e=>e.kind==='family-gift-received').reduce((n,e)=>n+e.amountOre,0),helpGivenMinutes:support.filter(m=>m.role==='helper').reduce((n,m)=>n+m.durationMinutes,0),helpReceivedMinutes:support.filter(m=>m.role==='recipient').reduce((n,m)=>n+m.durationMinutes,0),contactAllowed:familyContactAllowed(s,id,other),completedVisits:new Set(visits.map(m=>m.bookingId)).size,lastVisitMinute:visits.length?Math.max(...visits.map(m=>m.minute)):null,completedDinners:new Set(dinners.map(m=>m.eventId)).size,lastDinnerMinute:dinners.length?Math.max(...dinners.map(m=>m.minute)):null}];
 });
}
export function planFamilyVisits(s,limit=120){
 requireSocial(s);
 const now=s.calendar.minute,day=Math.floor(now/DAY),w=s.calendar;
 const events=Object.values(w.catalog).filter(e=>e.kind==='family-visit'&&e.familyVisit?.synthetic===true&&Number.isSafeInteger(e.durationMinutes)&&e.durationMinutes>=15&&e.durationMinutes<=limit&&Number.isSafeInteger(e.priceOre)&&e.priceOre>=0).sort((a,b)=>cmp(a.id,b.id));
 const used=new Set();
 for(const e of events){
  const {hostId:h,guestId:g}=e.familyVisit,p=s.profiles[h],q=s.profiles[g],host=s.calendar.agents[h],guest=s.calendar.agents[g];
  if(!p?.familyPolicy||!q?.familyPolicy||!host||!guest||h===g||used.has(h)||used.has(g)||!familyContactAllowed(s,h,g)||p.familyPolicy.initiative<.5||q.familyPolicy.willingness<.5||p.familyPolicy.willingness<.5||!p.familyPolicy.visitEventIds.includes(e.id)||!q.familyPolicy.visitEventIds.includes(e.id)||e.placeId!==host.homeId)continue;
  if([h,g].some(id=>s.profiles[id].needs.fatigue>=80||s.profiles[id].needs.hunger>=80||s.calendar.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status))))continue;
  if(s.calendar.bookings.some(b=>b.id.startsWith('["9d26-family",')&&b.members.includes(h)&&b.members.includes(g)&&b.status!=='cancelled'&&Math.floor(b.start/DAY)===day))continue;
  const travel={},routes={};let valid=true;
  for(const id of [h,g]){
   const a=s.calendar.agents[id],out=a.placeId===e.placeId?null:coworkerRoute(s.calendar,id,a.placeId,e.placeId),back=a.homeId===e.placeId?null:coworkerRoute(s.calendar,id,e.placeId,a.homeId);
   if(a.placeId===null||a.placeId!==e.placeId&&!out||a.homeId!==e.placeId&&!back){valid=false;break;}
   const total=e.priceOre+(out?.costOre??0)+(back?.costOre??0);
   if(!Number.isSafeInteger(total)||total>s.profiles[id].familyPolicy.maxTripOre||!canSpendDiscretionary(s,id,total)){valid=false;break;}
   routes[id]={out,back};travel[id]={...(out?{outRoute:out.id}:{}),...(back?{returnRoute:back.id}:{})};
  }
  if(!valid)continue;
  const start=e.startMinute??now+Math.max(...[h,g].map(id=>routes[id].out?.minutes??0)),end=start+e.durationMinutes;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end>Math.min(now+limit,(day+1)*DAY)||[h,g].some(id=>{
   const depart=start-(routes[id].out?.minutes??0),finish=end+(routes[id].back?.minutes??0),job=s.profiles[id].economyPolicy?.work;
   return depart<now||finish>Math.min(now+limit,(day+1)*DAY)||job&&job.weekdays.includes(day%7)&&depart<day*DAY+job.endMinute&&finish>day*DAY+job.startMinute;
  }))continue;
  const bookingId=JSON.stringify(['9d26-family',day,e.id,h,g]);
  const r=reserve(s.calendar,{bookingId,eventId:e.id,start,members:[h,g],accepted:[h,g],travel});
  if(r.ok){s.calendar=r.world;used.add(h);used.add(g);}
 }
}
export function observeFamilyVisits(s){
 requireSocial(s);
 for(const b of s.calendar.bookings){
  if(b.status!=='completed'||!b.id.startsWith('["9d26-family",')||b.members.length!==2)continue;
  const e=s.calendar.catalog[b.eventId],q=e?.familyVisit;
  if(e?.kind!=='family-visit'||q?.synthetic!==true||!b.members.includes(q.hostId)||!b.members.includes(q.guestId)||!kinship(s,q.hostId,q.guestId).length||!b.members.every(id=>s.calendar.legs.some(l=>l.bookingId===b.id&&l.actorId===id&&l.type==='event'&&l.status==='completed'&&l.end===b.end)))continue;
  for(const id of b.members){
   const a=s.calendar.agents[id],partnerId=b.members.find(x=>x!==id);
   if(a.memory.some(m=>m.kind==='family-visit'&&m.bookingId===b.id))continue;
   a.memory.push({eventId:JSON.stringify([b.id,id,'family-visit']),bookingId:b.id,minute:b.end,kind:'family-visit',partnerId,relations:kinship(s,id,partnerId),placeId:b.placeId,outcome:'completed'});
  }
 }
}

// 9D-28: voluntary, non-medical practical assistance at an adult relative's
// home. A joint booking is not a legal duty or an inferred dependency.
export function planFamilySupport(s,limit=120,foodTransferEligible=()=>false){
 requireSocial(s);
 const now=s.calendar.minute,day=Math.floor(now/DAY),used=new Set();
 const events=Object.values(s.calendar.catalog).filter(e=>e.kind==='family-support'&&e.familySupport?.synthetic===true&&['household-help','practical-errand','companionship','food-delivery'].includes(e.familySupport.task)&&Number.isSafeInteger(e.durationMinutes)&&e.durationMinutes>=15&&e.durationMinutes<=limit&&e.priceOre===0).sort((a,b)=>cmp(a.id,b.id));
 for(const e of events){
  const w=s.calendar,{helperId:h,recipientId:g}=e.familySupport,p=s.profiles[h],q=s.profiles[g],helper=w.agents[h],recipient=w.agents[g],hp=p?.familyPolicy, gp=q?.familyPolicy;
  if(!hp?.support||!gp?.support||!helper||!recipient||h===g||used.has(h)||used.has(g)||!familyContactAllowed(s,h,g)||hp.willingness<.5||gp.willingness<.5||hp.initiative<.5||!hp.support.offerEventIds.includes(e.id)||!gp.support.requestEventIds.includes(e.id)||e.placeId!==recipient.homeId)continue;
  if([h,g].some(id=>s.profiles[id].needs.fatigue>=80||s.profiles[id].needs.hunger>=80||w.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status))))continue;
  if(w.bookings.some(b=>b.eventId===e.id&&b.status!=='cancelled'&&Math.floor(b.start/DAY)===day))continue;
  const already=w.legs.filter(l=>l.actorId===h&&l.type==='event'&&l.status!=='cancelled'&&Math.floor(l.start/DAY)===day&&w.catalog[w.bookings.find(b=>b.id===l.bookingId)?.eventId]?.familySupport?.helperId===h).reduce((n,l)=>n+l.end-l.start,0);
  if(already+e.durationMinutes>hp.support.maxDailyHelpMinutes)continue;
  const trips={},travel={};let valid=true;
  for(const id of [h,g]){
   const a=w.agents[id],out=a.placeId===e.placeId?null:coworkerRoute(w,id,a.placeId,e.placeId),back=a.homeId===e.placeId?null:coworkerRoute(w,id,e.placeId,a.homeId),total=(out?.costOre??0)+(back?.costOre??0);
   if(a.placeId===null||a.placeId!==e.placeId&&!out||a.homeId!==e.placeId&&!back||!Number.isSafeInteger(total)||total>s.profiles[id].familyPolicy.maxTripOre||!canSpendDiscretionary(s,id,total)){valid=false;break;}
   trips[id]={out,back};travel[id]={...(out?{outRoute:out.id}:{}),...(back?{returnRoute:back.id}:{})};
  }
  if(!valid)continue;
  const start=e.startMinute??now+Math.max(...[h,g].map(id=>trips[id].out?.minutes??0)),end=start+e.durationMinutes;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end>Math.min(now+limit,(day+1)*DAY)||[h,g].some(id=>{
   const depart=start-(trips[id].out?.minutes??0),finish=end+(trips[id].back?.minutes??0),job=s.profiles[id].economyPolicy?.work;
   return depart<now||finish>Math.min(now+limit,(day+1)*DAY)||job&&job.weekdays.includes(day%7)&&depart<day*DAY+job.endMinute&&finish>day*DAY+job.startMinute;
  }))continue;
  if(e.familySupport.task==='food-delivery'&&!foodTransferEligible(s,e,end))continue;
  const bookingId=JSON.stringify(['9d28-support',day,e.id,h,g]);
  const r=reserve(w,{bookingId,eventId:e.id,start,members:[h,g],accepted:[h,g],travel});
  if(r.ok){s.calendar=r.world;used.add(h);used.add(g);}
 }
}
export function observeFamilySupport(s){
 requireSocial(s);
 for(const b of s.calendar.bookings){
  if(b.status!=='completed'||!b.id.startsWith('["9d28-support",')||b.members.length!==2)continue;
  const e=s.calendar.catalog[b.eventId],q=e?.familySupport;
  if(e?.kind!=='family-support'||q?.synthetic!==true||!b.members.includes(q.helperId)||!b.members.includes(q.recipientId)||!kinship(s,q.helperId,q.recipientId).length||!b.members.every(id=>s.calendar.legs.some(l=>l.bookingId===b.id&&l.actorId===id&&l.type==='event'&&l.status==='completed'&&l.end===b.end)))continue;
  for(const id of b.members){
   const a=s.calendar.agents[id];
   if(a.memory.some(m=>m.kind==='family-support'&&m.bookingId===b.id))continue;
   a.memory.push({eventId:JSON.stringify([b.id,id,'family-support']),bookingId:b.id,minute:b.end,kind:'family-support',partnerId:b.members.find(x=>x!==id),role:id===q.helperId?'helper':'recipient',task:q.task,durationMinutes:b.end-b.start,placeId:b.placeId,outcome:'completed'});
  }
 }
}
