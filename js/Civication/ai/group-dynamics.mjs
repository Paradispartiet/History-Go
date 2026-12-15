// 8F: synthetic NPC groups. No player invitations, real reservations or payments.
import {reserve} from './calendar-engine.mjs';
import {effectiveInterests,relationship,canIntroduce,observeIntroduction} from './social-psychology.mjs';
import {canSpendDiscretionary} from './household-economy.mjs';
const DAY=1440,cmp=(a,b)=>a<b?-1:a>b?1:0,unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
const key=(a,b)=>JSON.stringify([a,b].sort(cmp));
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function policy(p){const g=p?.groupPolicy;return p?.socialPolicy?.enabled===true&&g?.enabled===true&&['willingness','assertiveness','repair'].every(k=>unit(g[k]))&&Number.isSafeInteger(g.maxPriceOre)&&g.maxPriceOre>=0;}
export function initializeGroups(s){s.groups??={version:1,invitations:[],completed:[],pairs:{}};}
function check(s){if(s.synthetic!==true||s.groups?.version!==1)throw Error('Invalid group pilot');}
function available(s,id,e){const p=s.profiles[id],a=s.calendar.agents[id];return a?.kind==='npc'&&a.placeId!==null&&policy(p)&&p.needs.hunger<80&&p.needs.fatigue<80&&e.priceOre<=p.groupPolicy.maxPriceOre&&effectiveInterests(p).includes(e.topicId)&&!s.calendar.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status));}
function route(w,a,from,to){return w.routes.filter(r=>r.from===from&&r.to===to&&a.modes.includes(r.mode)&&Number.isSafeInteger(r.minutes)&&r.minutes>0&&Number.isSafeInteger(r.costOre)&&r.costOre>=0).sort((x,y)=>x.costOre-y.costOre||x.minutes-y.minutes||cmp(x.id,y.id))[0];}
function travel(w,id,to){const a=w.agents[id],out=a.placeId===to?null:route(w,a,a.placeId,to),back=a.homeId===to?null:route(w,a,to,a.homeId);if(a.placeId!==to&&!out||a.homeId!==to&&!back)return null;return {out,back};}
export function groupRelationship(s,a,b){check(s);const p=own(s.groups.pairs,key(a,b))?s.groups.pairs[key(a,b)]:{cooperation:0,tension:0,conflicts:0,repairs:0};const ab=relationship(s,a,b),ba=relationship(s,b,a);return {...p,mutualTrust:Math.min(ab.trust,ba.trust),friendship:ab.trust>=.3&&ba.trust>=.3&&p.tension===0};}
function compatible(s,a,b){const p=s.profiles[a],q=s.profiles[b];return !p.socialPolicy.blockedIds.includes(b)&&!q.socialPolicy.blockedIds.includes(a);}
function recent(s,a,b){return s.groups.invitations.some(q=>q.minute>s.calendar.minute-360&&q.members.includes(a)&&q.members.includes(b));}
function accepted(s,a,members){const p=s.profiles[a];const tension=Math.max(0,...members.filter(b=>b!==a).map(b=>groupRelationship(s,a,b).tension));return p.groupPolicy.willingness>=.5+tension*.3;}
export function planGroups(s,limit=120){
 check(s);const now=s.calendar.minute,ids=Object.keys(s.calendar.agents).sort(cmp),used=new Set();
 const events=Object.values(s.calendar.catalog).filter(e=>e.kind==='group'&&typeof e.topicId==='string'&&Number.isSafeInteger(e.durationMinutes)&&e.durationMinutes>0&&e.durationMinutes<=limit&&Number.isSafeInteger(e.priceOre)&&e.priceOre>=0&&s.calendar.places[e.placeId]?.socialAllowed===true&&['cooperate','discussion','meal','culture'].includes(e.groupKind)&&(e.groupKind!=='culture'||e.admission===true)).sort((a,b)=>cmp(a.id,b.id));
 const offset=s.decisions%Math.max(1,ids.length);
 for(const host of [...ids.slice(offset),...ids.slice(0,offset)]){
  if(used.has(host))continue;
  for(const e of events){
   if(!available(s,host,e)||!accepted(s,host,[host]))continue;
   const h=travel(s.calendar,host,e.placeId);if(!h)continue;
   const members=[host],routes={[host]:h};
   if(e.syntheticIntroduction===true){
    // Introductions are exactly three people: host plus two strangers.
    if(e.admission!==true||e.syntheticAdmission!==true||e.syntheticExactPrice!==true||!['discussion','culture','cooperate'].includes(e.groupKind))continue;
    const candidates=ids.filter(id=>id!==host&&!used.has(id)&&available(s,id,e)&&!recent(s,host,id)).map(id=>({id,r:travel(s.calendar,id,e.placeId)})).filter(x=>x.r);
    let selected=null;
    for(let i=0;i<candidates.length&&!selected;i++)for(let j=i+1;j<candidates.length;j++){
     const a=candidates[i],b=candidates[j];
     if(!recent(s,a.id,b.id)&&canIntroduce(s,host,a.id,b.id)){selected=[a,b];break;}
    }
    if(!selected)continue;
    for(const {id,r} of selected){members.push(id);routes[id]=r;}
   }else for(const id of ids){
    if(members.length===4)break;
    if(id===host||used.has(id)||!available(s,id,e)||!members.every(b=>compatible(s,id,b)&&!recent(s,id,b)))continue;
    const r=travel(s.calendar,id,e.placeId);if(!r)continue;
    members.push(id);routes[id]=r;
   }
   if(members.length<3)continue;
   const id=JSON.stringify([e.syntheticIntroduction===true?'9d22-introduction':'group8f',now,host,e.id]);
   const introduction=e.syntheticIntroduction===true?{hostId:host,introducedIds:members.slice(1)}:{};
   const approvals=members.filter(a=>accepted(s,a,members));
   members.forEach(a=>used.add(a));
   if(approvals.length!==members.length){s.groups.invitations.push({id,minute:now,eventId:e.id,members,approvals,...introduction,status:'declined'});break;}
   const earliest=now+Math.max(...members.map(a=>routes[a].out?.minutes??0)),start=e.startMinute??earliest;
   if(start<earliest||start+e.durationMinutes+Math.max(...members.map(a=>routes[a].back?.minutes??0))>now+limit){s.groups.invitations.push({id,minute:now,eventId:e.id,members,approvals,...introduction,status:'unavailable'});break;}
   if(e.syntheticIntroduction===true&&members.some(a=>{
    const p=s.profiles[a],w=p.economyPolicy?.work,depart=start-(routes[a].out?.minutes??0),finish=start+e.durationMinutes+(routes[a].back?.minutes??0),day=Math.floor(depart/DAY);
    return Math.floor((finish-1)/DAY)!==day||e.priceOre+(routes[a].out?.costOre??0)+(routes[a].back?.costOre??0)>p.groupPolicy.maxPriceOre||w&&w.weekdays.includes(day%7)&&depart<day*DAY+w.endMinute&&finish>day*DAY+w.startMinute;
   })){s.groups.invitations.push({id,minute:now,eventId:e.id,members,approvals,...introduction,status:'unavailable',reason:'schedule-or-trip-budget'});break;}
   if(!members.every(a=>canSpendDiscretionary(s,a,e.priceOre+(routes[a].out?.costOre??0)+(routes[a].back?.costOre??0)))){s.groups.invitations.push({id,minute:now,eventId:e.id,members,approvals,...introduction,status:'unavailable',reason:'protected-food-reserve'});break;}
   const travelSpec=Object.fromEntries(members.map(a=>[a,{...(routes[a].out?{outRoute:routes[a].out.id}:{}),...(routes[a].back?{returnRoute:routes[a].back.id}:{})}]));
   const r=reserve(s.calendar,{bookingId:id,eventId:e.id,start,members,accepted:approvals,travel:travelSpec});
   s.groups.invitations.push({id,minute:now,eventId:e.id,members,approvals,...introduction,status:r.ok?'accepted':'unavailable',...(r.ok?{}:{reason:r.reason})});
   if(r.ok)s.calendar=r.world;
   break;
  }
 }
}
export function observeGroups(s){
 check(s);
 for(const q of s.groups.invitations){
  if(q.status!=='accepted'||s.groups.completed.some(c=>c.id===q.id))continue;
  const b=s.calendar.bookings.find(b=>b.id===q.id&&b.status==='completed'),e=s.calendar.catalog[q.eventId];
  if(!b||e?.kind!=='group'||b.members.length!==q.members.length||!q.members.every(a=>b.members.includes(a)&&q.approvals.includes(a)&&s.calendar.legs.some(l=>l.bookingId===q.id&&l.actorId===a&&l.type==='event'&&l.status==='completed'&&l.end===b.end)))continue;
  const outcomes=[];
  for(let i=0;i<b.members.length;i++)for(let j=i+1;j<b.members.length;j++){
   const a=b.members[i],z=b.members[j],k=key(a,z),p=s.profiles[a].groupPolicy,r=s.profiles[z].groupPolicy;
   const v=s.groups.pairs[k]??={cooperation:0,tension:0,conflicts:0,repairs:0};
   let outcome='cooperation';
   if(e.groupKind==='discussion'&&Math.abs(p.assertiveness-r.assertiveness)>=.7){v.tension=Math.min(1,v.tension+.25);v.conflicts++;outcome='disagreement';}
   else if(v.tension>0&&p.repair>=.6&&r.repair>=.6&&e.groupKind==='cooperate'){v.tension=Math.max(0,v.tension-.25);v.repairs++;v.cooperation++;outcome='repair';}
   else v.cooperation++;
   outcomes.push({a,z,outcome});
  }
  for(const a of b.members)s.calendar.agents[a].memory.push({eventId:JSON.stringify([q.id,a,'group']),minute:b.end,kind:'group',groupId:q.id,participants:b.members.filter(z=>z!==a),topicId:e.topicId,outcome:'completed'});
  if(e.syntheticIntroduction===true)observeIntroduction(s,q,b);
  s.groups.completed.push({id:q.id,minute:b.end,members:[...b.members],placeId:b.placeId,kind:e.groupKind,outcomes,...(q.introducedIds?{hostId:q.hostId,introducedIds:[...q.introducedIds]}:{})});
 }
}
export function socialNetwork(s){check(s);return Object.entries(s.groups.pairs).map(([id,p])=>({members:JSON.parse(id),...p})).sort((a,b)=>cmp(key(...a.members),key(...b.members)));}
