// Minute-native adaptation of 7I personality, social initiative and directional trust.
// Synthetic pilot only. Never accesses the existing player relationship store.
import {reserve} from './calendar-engine.mjs';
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
 return enabled(p)&&q?.synthetic===true&&typeof q.teamId==='string'&&q.teamId.trim()&&Array.isArray(q.dinnerEventIds)&&q.dinnerEventIds.every(x=>typeof x==='string'&&x.trim())&&new Set(q.dinnerEventIds).size===q.dinnerEventIds.length&&p.economyPolicy?.work?.continuousShift===true?q:null;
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
