// Phase 7B: isolated minute scheduler. Time zero = simulation Monday 00:00.
// Owns a separate snapshot; never run legacy society ticks against it concurrently.
const own=(o,k)=>Object.hasOwn(o??{},k);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const key=x=>typeof x==='string'&&x.length>0;
const overlap=(a,b)=>a.start<b.end&&b.start<a.end;
const week=10080;
const clone=structuredClone;
const fail=(world,reason)=>({world,ok:false,reason});
const order=(a,b)=>a.start-b.start||a.end-b.end||(a.id<b.id?-1:a.id>b.id?1:0);
const id=(...parts)=>JSON.stringify(parts);
function open(place,start,end){
 if(!place||!int(start)||!int(end)||end<=start||end-start>week)return false;
 for(let m=start;m<end;m++)if(!place.opening.some(([a,b])=>a<=m%week&&m%week<b))return false;
 return true;
}
export function buildCalendar(world,events){
 if(world.city?.version!==1||!int(world.hour)||!int(world.hour*60)||!Array.isArray(events))throw TypeError('Invalid calendar source');
 const places=Object.fromEntries(Object.entries(world.city.places).map(([k,p])=>[k,{...clone(p),opening:p.opening.map(([a,b])=>[a*60,b*60]),capacity:world.venues?.[k]?.capacity??0}]));
 const agents=Object.fromEntries(Object.entries(world.agents).map(([k,a])=>{
  if(!own(places,a.placeId)||!int(a.balanceOre)||!int(a.busyUntil)||a.busyUntil>world.hour)throw Error('Calendar requires settled, idle actors');
  return [k,{kind:a.kind,placeId:a.placeId,homeId:own(places,a.homeId)?a.homeId:a.placeId,balanceOre:a.balanceOre,modes:clone(a.mobilityPolicy?.modes??[]),interests:clone(a.interests??[]),memory:clone(a.memory??[])}];
 }));
 const catalog={};
 for(const e of events){
  if(!key(e.id)||own(catalog,e.id)||!own(places,e.placeId)||!int(e.durationMinutes)||!e.durationMinutes||e.durationMinutes>week||!int(e.priceOre)||!key(e.kind)||e.startMinute!=null&&!int(e.startMinute)||e.endMinute!=null&&!int(e.endMinute)||e.kind==='culture'&&e.admission!==true)throw TypeError('Invalid event');
  Object.defineProperty(catalog,e.id,{value:clone(e),enumerable:true,writable:true,configurable:true});
 }
 return {version:1,minute:world.hour*60,places,routes:clone(world.city.routes),agents,catalog,bookings:[],legs:[]};
}
function active(l){return l.status==='pending'||l.status==='active';}
function findRoute(w,actor,routeId,from,to){return w.routes.find(r=>r.id===routeId&&r.from===from&&r.to===to&&actor.modes.includes(r.mode));}
function project(w,actorId,extra=[]){
 const a=w.agents[actorId];let location=a.placeId,until=w.minute,spent=0;
 const legs=[...w.legs.filter(l=>l.actorId===actorId&&active(l)),...extra].sort(order);
 for(const l of legs){
  if(l.status==='active'){if(l.end<=w.minute)return false;until=l.end;location=l.to;continue;}
  if(l.start<until||l.from!==location)return false;
  until=l.end;location=l.to;spent+=l.priceOre;if(!int(spent)||spent>a.balanceOre)return false;
 }
 return true;
}
function fitsCapacity(w,place,start,end,count){
 const cap=w.places[place].capacity;if(!int(cap)||count>cap)return false;
 const rows=w.bookings.filter(b=>b.status!=='cancelled'&&b.placeId===place&&overlap(b,{start,end}));
 const times=[start,...rows.map(b=>Math.max(start,b.start))];
 return times.every(t=>count+rows.filter(b=>b.start<=t&&t<b.end).reduce((s,b)=>s+b.members.length,0)<=cap);
}
// A booking is atomic, including all outward and optional return legs.
// Every participant must explicitly accept; players are never automatically booked.

// Optional weekly food cash ceiling, charged by leg start, including pending
// commitments. Existing reservations are never cancelled to enforce a new cap.
const foodKinds=new Set(['meal','culture-meal','hosted-dinner','grocery']);
function fitsFoodBudget(w,actorId,event,legs){
 if(!foodKinds.has(event.kind)||!own(w.foodBudgetOre,actorId))return true;
 const limit=w.foodBudgetOre[actorId];if(!int(limit))return false;
 const added=new Map();
 for(const l of legs){const k=Math.floor(l.start/week);added.set(k,(added.get(k)??0)+l.priceOre);}
 const bookings=new Map(w.bookings.map(b=>[b.id,b]));
 for(const [k,cost] of added){
  if(!int(cost))return false;
  if(cost===0)continue;
  // Compacted midweek history has no food-specific subtotal; fail closed.
  if(w.archive&&k*week<w.archive.throughMinute)return false;
  let used=0;
  for(const l of w.legs){
   if(l.actorId!==actorId||l.status==='cancelled'||Math.floor(l.start/week)!==k)continue;
   const b=bookings.get(l.bookingId),e=b&&w.catalog[b.eventId];
   if(!e)return false;
   if(foodKinds.has(e.kind)){used+=l.priceOre;if(!int(used))return false;}
  }
  if(cost>limit-used)return false;
 }
 return true;
}

export function reserve(w,request){
 const {bookingId,eventId,start,members,travel={},accepted=[],dishChoices}=request??{};
 if(!key(bookingId)||!key(eventId)||!int(start)||start<w.minute||!Array.isArray(members)||!members.length||new Set(members).size!==members.length||!Array.isArray(accepted))return fail(w,'invalid-request');
 if(w.archive?.bookingIds.includes(bookingId)||w.bookings.some(b=>b.id===bookingId))return fail(w,'duplicate-booking');
 const e=own(w.catalog,eventId)?w.catalog[eventId]:null;if(!e)return fail(w,'unknown-event');
 if(e.kind==='business-purchase'&&w.retailPriceHistory?.length)validateRetailPrices(w);
 const individual=e.kind==='culture-meal'&&e.syntheticAdmission===true&&e.syntheticExactPrice===true&&Array.isArray(e.syntheticMenu);
 if(individual&&(!dishChoices||Object.keys(dishChoices).length!==members.length||!members.every(id=>own(dishChoices,id)))||!individual&&dishChoices!==undefined)return fail(w,'invalid-dish-choice');
 const end=start+e.durationMinutes;
 if(!int(end)||e.startMinute!=null&&start!==e.startMinute||e.endMinute!=null&&end>e.endMinute||!open(w.places[e.placeId],start,end))return fail(w,'closed-or-wrong-time');
 if(!fitsCapacity(w,e.placeId,start,end,members.length))return fail(w,'capacity');
 const newLegs=[];
 for(const actorId of members){
  const a=own(w.agents,actorId)?w.agents[actorId]:null;
  if(!a||a.kind!=='npc'||!accepted.includes(actorId))return fail(w,'consent-required');
  const t=own(travel,actorId)?travel[actorId]:{};
  const make=(type,s,f,from,to,priceOre)=>({id:id(bookingId,actorId,type),bookingId,actorId,type,start:s,end:f,from,to,priceOre,status:'pending'});
  const legs=[];
  if(t.outRoute){const r=w.routes.find(r=>r.id===t.outRoute);const route=r&&findRoute(w,a,t.outRoute,r.from,e.placeId);if(!route)return fail(w,'invalid-route');
   const depart=start-route.minutes;if(!int(depart)||depart<w.minute)return fail(w,'insufficient-travel-time');
   legs.push(make('travel-out',depart,start,route.from,route.to,route.costOre));}
  const d=individual?e.syntheticMenu.find(d=>d.id===dishChoices[actorId]&&d.syntheticExactPrice===true&&int(d.priceOre)&&d.priceOre<=5000000&&typeof d.name==='string'&&d.name.trim()):null;
  if(individual&&!d)return fail(w,'invalid-dish-choice');
  const eventLeg=make('event',start,end,e.placeId,e.placeId,d?d.priceOre:e.kind==='business-purchase'?retailPriceAt(w,eventId,w.minute):e.priceOre);
  if(d)eventLeg.dish={id:d.id,name:d.name,priceOre:d.priceOre};
  legs.push(eventLeg);
  if(t.returnRoute){const r=findRoute(w,a,t.returnRoute,e.placeId,a.homeId);if(!r||!int(end+r.minutes))return fail(w,'invalid-return');legs.push(make('travel-home',end,end+r.minutes,r.from,r.to,r.costOre));}
  if(!fitsFoodBudget(w,actorId,e,legs))return fail(w,'weekly-food-budget');
  if(!project(w,actorId,legs))return fail(w,'schedule-location-or-budget');
  newLegs.push(...legs);
 }
 const next=clone(w);next.bookings.push({id:bookingId,eventId,placeId:e.placeId,start,end,members:[...members],status:'reserved'});next.legs.push(...newLegs);return {world:next,ok:true};
}
// Explicit future cancellation. Reject if removing it would strand subsequent bookings.
export function cancel(w,bookingId){
 const b=w.bookings.find(b=>b.id===bookingId);if(!b||b.status!=='reserved'||w.legs.some(l=>l.bookingId===bookingId&&l.status!=='pending'))return fail(w,'not-cancellable');
 const next=clone(w);next.bookings.find(b=>b.id===bookingId).status='cancelled';for(const l of next.legs)if(l.bookingId===bookingId)l.status='cancelled';
 if(!b.members.every(a=>project(next,a)))return fail(w,'dependent-booking');return {world:next,ok:true};
}
// Deterministic event boundaries; completion before departure at the same minute.
export function advanceCalendar(w,target){
 if(!int(target)||target<w.minute||target-w.minute>week)throw RangeError('Invalid advance');
 const n=clone(w);const times=[...new Set(n.legs.filter(active).flatMap(l=>[l.start,l.end]).filter(t=>t>=w.minute&&t<=target))].sort((a,b)=>a-b);
 // Index once per advance; leg objects remain shared with the cloned calendar.
 const legsByBooking=new Map();
 for(const l of n.legs){const rows=legsByBooking.get(l.bookingId);if(rows)rows.push(l);else legsByBooking.set(l.bookingId,[l]);}
 const openBookings=n.bookings.filter(b=>b.status==='reserved'||b.status==='in-progress');
 for(const t of times){n.minute=t;
  for(const l of n.legs.filter(l=>l.status==='active'&&l.end===t).sort(order)){
   const a=n.agents[l.actorId];a.placeId=l.to;l.status='completed';a.memory.push({eventId:l.id,minute:t,kind:l.type,bookingId:l.bookingId,priceOre:l.priceOre,outcome:'completed'});
  }
  for(const l of n.legs.filter(l=>l.status==='pending'&&l.start===t).sort(order)){
   const a=n.agents[l.actorId];if(a.placeId!==l.from||a.balanceOre<l.priceOre||n.legs.some(q=>q.actorId===l.actorId&&q.status==='active'))throw Error('Invalid calendar state at execution');
   a.balanceOre-=l.priceOre;if(l.type!=='event')a.placeId=null;l.status='active';
  }
  for(const b of openBookings){if(b.status!=='reserved'&&b.status!=='in-progress')continue;const legs=legsByBooking.get(b.id)??[];if(legs.every(l=>l.status==='completed'))b.status='completed';else if(legs.some(l=>l.status!=='pending'))b.status='in-progress';}
 }
 n.minute=target;return n;
}
export function dayPlan(w,actorId,day=Math.floor(w.minute/1440)){
 if(!own(w.agents,actorId)||!int(day)||!int(day*1440+1440))throw TypeError('Invalid day plan');
 if(w.archive&&day*1440<w.archive.throughMinute)throw Error('Restore archived calendar history before reading this day');
 return clone(w.legs.filter(l=>l.actorId===actorId&&l.status!=='cancelled'&&overlap(l,{start:day*1440,end:day*1440+1440})).sort(order));
}
// Host supplies candidate opportunities and explicit simulated acceptance.
// Returns first feasible choice in supplied priority order, without mutating rejected attempts.
export function chooseAppointment(w,candidates){for(const r of candidates){const result=reserve(w,r);if(result.ok)return {...result,chosen:r.bookingId};}return fail(w,'no-feasible-appointment');}

// 9D-51D2: append-only retail price history; base catalog price is unchanged.
// A quote becomes effective one minute after publication, never retroactively.
export function validateRetailPrices(w){
 const rows=w.retailPriceHistory??[];
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore retail price history');
 const latest=new Map();
 for(const q of rows){
  const e=own(w.catalog,q?.productId)?w.catalog[q.productId]:null,prev=latest.get(q?.productId);
  if(q?.synthetic!==true||e?.kind!=='business-purchase'||e.businessProduct?.businessId!==q.businessId||!int(q.publishedMinute)||q.publishedMinute>w.minute||!int(q.effectiveMinute)||q.effectiveMinute!==q.publishedMinute+1||!int(q.periodStart)||q.periodStart>q.publishedMinute||!int(q.priceOre)||q.priceOre<1||q.previousPriceOre!==(prev?.priceOre??e.priceOre)||prev&&(prev.effectiveMinute>q.publishedMinute||prev.periodStart>=q.periodStart))throw Error('Invalid retail price history');
  latest.set(q.productId,q);
 }
}
export function retailPriceAt(w,eventId,minute){
 const e=own(w.catalog,eventId)?w.catalog[eventId]:null;
 if(!e||!int(minute)||minute>w.minute)throw Error('Invalid retail price lookup');
 let price=e.priceOre;
 for(const q of w.retailPriceHistory??[])if(q.productId===eventId&&q.effectiveMinute<=minute)price=q.priceOre;
 return price;
}


// 9D-51E2: individually accepted prospective wage terms for ordinary
// career roles. Lookup at the reservation minute, not completion or payday.
export function employmentWageAt(w,eventId,actorId,minute,baseWageOrePerHour){
 if(!int(minute)||minute>w.minute||!int(baseWageOrePerHour))throw Error('Invalid wage lookup');
 const rows=w.businessWageAgreements??[];
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore wage agreement history');
 const q=rows.find(x=>x.eventId===eventId&&x.actorId===actorId&&x.effectiveMinute<=minute);
 return q?q.wageOrePerHour:baseWageOrePerHour;
}
