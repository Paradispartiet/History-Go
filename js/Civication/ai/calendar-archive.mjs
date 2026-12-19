// 8I-2: detach settled calendar history without deleting episodic evidence.
const DAY=1440, own=(o,k)=>Object.prototype.hasOwnProperty.call(o??{},k);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const add=(a,b)=>{const v=a+b;check(int(v),'Unsafe archive sum');return v;};
function settled(s){
 check(s?.synthetic===true&&s.authority==='minute-calendar'&&s.calendar?.version===1&&int(s.calendar.minute)&&s.calendar.minute%DAY===0&&s.nextDecision===s.calendar.minute,'Archive requires a settled midnight');
 check(s.calendar.bookings.every(b=>['completed','cancelled'].includes(b.status))&&s.calendar.legs.every(l=>['completed','cancelled'].includes(l.status)),'Archive has active reservations');
 for(const a of Object.values(s.economy.accounts))check(a.reservations.every(r=>r.credited),'Uncredited work');
 for(const a of Object.values(s.career.actors))check(a.reservations.every(r=>r.credited),'Uncredited study');
 const socialIds=new Set(s.social.conversations.map(q=>q.id)),groupIds=new Set(s.groups.completed.map(q=>q.id));
 const completed=new Set(s.calendar.bookings.filter(b=>b.status==='completed').map(b=>b.id));
 check(s.social.initiatives.every(q=>q.status!=='accepted'||!completed.has(q.id)||socialIds.has(q.id)),'Unobserved conversation');
 check(s.groups.invitations.every(q=>q.status!=='accepted'||!completed.has(q.id)||groupIds.has(q.id)),'Unobserved group');
 const cultureIds=new Set((s.culture?.completed??[]).map(q=>q.id));
 check((s.culture?.invitations??[]).every(q=>q.status!=='accepted'||!completed.has(q.id)||cultureIds.has(q.id)),'Unobserved culture meeting');
}
function totals(bookings,legs,through,agents){
 const bookingIds=bookings.map(b=>b.id),ids=new Set(bookingIds),legIds=new Set();
 check(ids.size===bookingIds.length,'Duplicate archived booking');
 const spentByActor=Object.create(null);let completedEvents=0;
 for(const b of bookings)check(typeof b.id==='string'&&int(b.end)&&b.end<=through&&['completed','cancelled'].includes(b.status),'Invalid archived booking');
 for(const l of legs){
  check(typeof l.id==='string'&&!legIds.has(l.id)&&ids.has(l.bookingId)&&own(agents,l.actorId)&&int(l.priceOre)&&int(l.end)&&l.end<=through&&['completed','cancelled'].includes(l.status),'Invalid archived leg');legIds.add(l.id);
  if(l.status==='completed'){spentByActor[l.actorId]=add(spentByActor[l.actorId]??0,l.priceOre);if(l.type==='event')completedEvents++;}
 }
 return {bookingIds,spentByActor,completedEvents};
}
function append(old,next,through){
 const ids=[...(old?.bookingIds??[]),...next.bookingIds];
 check(new Set(ids).size===ids.length,'Duplicate archive history');
 const spent=Object.assign(Object.create(null),old?.spentByActor??{});
 for(const [id,v] of Object.entries(next.spentByActor))spent[id]=add(spent[id]??0,v);
 return {version:1,segments:(old?.segments??0)+1,throughMinute:through,bookingIds:ids,spentByActor:spent,completedEvents:add(old?.completedEvents??0,next.completedEvents)};
}
export function detachCalendarHistory(state){
 settled(state);
 const w=state.calendar,old=w.archive;
 check(!old||old.version===1&&old.throughMinute<w.minute,'Archive boundary must advance');
 check(w.bookings.length>0||w.legs.length===0,'Orphan legs');
 const segment={version:1,index:old?.segments??0,throughMinute:w.minute,bookings:structuredClone(w.bookings),legs:structuredClone(w.legs)};
 const report=totals(segment.bookings,segment.legs,segment.throughMinute,w.agents);
 const archive=append(old,report,w.minute);
 const compact=structuredClone({...state,calendar:{...w,bookings:[],legs:[],archive}});
 return {state:compact,segment};
}
// Caller supplies every detached segment in order. No implicit missing history.
export function restoreCalendarHistory(state,segments){
 const w=state.calendar,a=w.archive;
 check(a?.version===1&&Array.isArray(segments)&&segments.length===a.segments,'Incomplete calendar archive');
 let rebuilt=null;const bookings=[],legs=[];
 for(let i=0;i<segments.length;i++){
  const s=segments[i];
  check(s?.version===1&&s.index===i&&int(s.throughMinute)&&s.throughMinute%DAY===0&&s.throughMinute<=(w.minute)&&(!rebuilt||s.throughMinute>rebuilt.throughMinute),'Invalid archive sequence');
  rebuilt=append(rebuilt,totals(s.bookings,s.legs,s.throughMinute,w.agents),s.throughMinute);
  bookings.push(...s.bookings);legs.push(...s.legs);
 }
 const normalized=o=>JSON.stringify(Object.entries(o).sort(([a],[b])=>a<b?-1:a>b?1:0));
 check(rebuilt&&rebuilt.throughMinute===a.throughMinute&&rebuilt.completedEvents===a.completedEvents&&JSON.stringify(rebuilt.bookingIds)===JSON.stringify(a.bookingIds)&&normalized(rebuilt.spentByActor)===normalized(a.spentByActor),'Archive manifest mismatch');
 const ids=new Set(rebuilt.bookingIds);check(w.bookings.every(b=>!ids.has(b.id)),'Active booking collides with archive');
 const full=structuredClone({...state,calendar:{...w,bookings:[...bookings,...w.bookings],legs:[...legs,...w.legs]}});
 delete full.calendar.archive;
 return full;
}

// One envelope is saved atomically by the existing compressed checkpoint store.
// Keep the segments outside the live state after reading the envelope.
export function packCalendarArchive(state,segments){
 restoreCalendarHistory(state,segments);
 check(!own(state,'calendarArchiveSegments'),'Nested archive envelope');
 return {...state,calendarArchiveSegments:structuredClone(segments)};
}
export function unpackCalendarArchive(snapshot){
 check(Array.isArray(snapshot?.calendarArchiveSegments),'Missing calendar archive envelope');
 const {calendarArchiveSegments:segments,...state}=snapshot;
 restoreCalendarHistory(state,segments);
 return {state,segments};
}
