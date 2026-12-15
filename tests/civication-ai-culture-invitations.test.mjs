import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createGastronomicProfiles,gastronomicHistory,rankSyntheticRestaurants} from '../js/Civication/ai/gastronomic-habits.mjs';
import {reviewArchivedMenu,chooseSyntheticDish,reviewRestaurantMenuPages,reviewHistoricalAffordability,reviewOsloRestaurantArchive,compareHistoricalRestaurantBudgets} from '../js/Civication/ai/restaurant-intelligence.mjs';
import {buildCalendar,reserve} from '../js/Civication/ai/calendar-engine.mjs';
import {startPilot,advancePilot} from '../js/Civication/ai/autonomous-pilot.mjs';
import {reconcileEconomy} from '../js/Civication/ai/household-economy.mjs';
import {reviewCulture} from '../js/Civication/ai/culture-calendar-review.mjs';
import {discoverCulture} from '../js/Civication/ai/culture-interest-discovery.mjs';
import {detachCalendarHistory,restoreCalendarHistory} from '../js/Civication/ai/calendar-archive.mjs';
import {sharedCultureOptions,observeCulture} from '../js/Civication/ai/culture-invitations.mjs';
const prefix='docs/civication/character-candidates-108';
const load=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const original=load(prefix+'.culture-calendar-snapshot.json'),extra=load(prefix+'.culture-alternate-venues.json'),proposals=load(prefix+'.place-proposals.json'),source=load(prefix+'.json');
const expanded={...proposals,places:[...proposals.places,...extra.venueEvidence.filter(e=>!proposals.places.some(p=>p.place===e.place))]};
const discovery=()=>discoverCulture({source,review:reviewCulture({calendar:{version:1,events:[...original.events,...extra.events]},proposals:expanded,...extra.window})});
export function fixture(n=2,{capacity=n,price=4000,start=20,duration=60}={}){
 const agents=Object.fromEntries(Array.from({length:n},(_,i)=>['npc:'+i,{kind:'npc',placeId:'home',homeId:'home',balanceOre:20000,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
 const profiles=Object.fromEntries(Object.keys(agents).map(id=>[id,{needs:{hunger:0,fatigue:0},interests:['film'],socialPolicy:{enabled:true,initiative:1,openness:1,threshold:.3,receptivity:.8,blockedIds:[]},culturePolicy:{enabled:true,initiative:1,willingness:1,threshold:.5,maxPriceOre:10000},economyPolicy:{foodReserveOre:7000,aidDailyCapOre:0,rentOre:0,fixedOre:0,work:null}}]));
 const city={version:1,places:{home:{opening:[[0,168]]},cinema:{opening:[[0,168]],socialAllowed:true}},routes:[{id:'out',from:'home',to:'cinema',mode:'walk',minutes:10,costOre:100},{id:'back',from:'cinema',to:'home',mode:'walk',minutes:15,costOre:200}]};
 const e={id:'film-fixture',kind:'culture',placeId:'cinema',topicId:'film',startMinute:start,durationMinutes:duration,priceOre:price,admission:true,syntheticAdmission:true,syntheticExactPrice:true};
 return startPilot(buildCalendar({city,hour:0,agents,venues:{home:{capacity:n},cinema:{capacity}}},[e]),profiles,{synthetic:true});
}
test('actual discovery links shared interests without asserting friendship',()=>{const d=discovery(),before=JSON.stringify(d),r=sharedCultureOptions(d);assert.equal(JSON.stringify(d),before);assert.deepEqual(r.counts,{pairs:61,events:75,pairEventLinks:1093,activated:0});assert.ok(r.rows.every(q=>!q.friendshipConfirmed&&!q.activationAllowed&&q.candidateIds[0]!==q.candidateIds[1]));assert.equal(new Set(r.rows.map(q=>JSON.stringify(q.candidateIds))).size,r.counts.pairs);console.log('Culture pair proof: '+JSON.stringify(r.counts));});
test('duplicate or activated discovery input fails closed',()=>{const d=discovery();assert.throws(()=>sharedCultureOptions({...d,rows:[...d.rows,d.rows[0]]}));d.rows[0].options[0].activationAllowed=true;assert.throws(()=>sharedCultureOptions(d));});
test('autonomous invitation reserves two actors and exact travel without premature memory',()=>{const s=advancePilot(fixture(),15);assert.equal(s.culture.invitations.length,1);assert.equal(s.culture.invitations[0].status,'accepted');assert.equal(s.culture.completed.length,0);assert.ok(Object.values(s.calendar.agents).every(a=>a.placeId===null));assert.equal(s.calendar.bookings.length,1);});
test('completion after return records two separate culture memories and reconciles costs',()=>{const s=advancePilot(fixture(),120);assert.equal(s.culture.completed.length,1);assert.equal(s.calendar.legs.filter(l=>l.status==='completed'&&l.type!=='event').length,4);assert.ok(Object.keys(s.calendar.agents).every(id=>s.calendar.agents[id].placeId==='home'&&s.calendar.agents[id].balanceOre===15700&&s.calendar.agents[id].memory.filter(m=>m.kind==='culture').length===1&&reconcileEconomy(s,id).ok));});
test('declined invitation creates no booking, spend or culture memory',()=>{const s=fixture();s.profiles['npc:1'].culturePolicy.willingness=0;const t=advancePilot(s,120);assert.equal(t.culture.invitations[0].status,'declined');assert.equal(t.calendar.bookings.length,0);assert.equal(t.culture.completed.length,0);assert.ok(Object.values(t.calendar.agents).every(a=>a.balanceOre===20000));});
test('blocked contact and mismatched interests are excluded',()=>{for(const modify of [s=>s.profiles['npc:1'].socialPolicy.blockedIds=['npc:0'],s=>s.profiles['npc:1'].interests=['music'],s=>s.profiles['npc:1'].culturePolicy.enabled=false]){const s=fixture();modify(s);assert.equal(advancePilot(s,120).culture.invitations.length,0);}});
test('protected food reserve and missing route prevent invitation',()=>{for(const modify of [s=>s.calendar.agents['npc:1'].balanceOre=10000,s=>s.calendar.routes=s.calendar.routes.filter(r=>r.id!=='back')]){const s=fixture();modify(s);assert.equal(advancePilot(s,120).culture.invitations.length,0);}});
test('no automatic admission from ordinary culture catalog entries',()=>{for(const flag of ['syntheticAdmission','syntheticExactPrice']){const s=fixture();delete s.calendar.catalog['film-fixture'][flag];assert.equal(advancePilot(s,120).culture.invitations.length,0);}});
test('capacity rejection is atomic, no partial spending',()=>{const s=advancePilot(fixture(2,{capacity:1}),120);assert.equal(s.culture.invitations[0].status,'unavailable');assert.equal(s.culture.invitations[0].reason,'capacity');assert.equal(s.calendar.bookings.length,0);assert.equal(s.culture.completed.length,0);});
test('long event or insufficient travel time cannot reserve across decision window',()=>{assert.equal(advancePilot(fixture(2,{duration:125}),120).culture.invitations.length,0);assert.equal(advancePilot(fixture(2,{start:5}),120).culture.invitations.length,0);});
test('existing work takes priority over culture invitation',()=>{const s=fixture();s.calendar.catalog.work={id:'work',kind:'work',placeId:'home',priceOre:0,durationMinutes:60};s.profiles['npc:0'].economyPolicy.work={eventId:'work',wageOrePerHour:18000,weekdays:[0],startMinute:0,endMinute:120};const t=advancePilot(s,120);assert.equal(t.culture.invitations.length,0);assert.equal(reconcileEconomy(t,'npc:0').earnedOre,18000);});
test('reload during trip preserves calendar and culture records, no duplicate observation',()=>{const s=fixture(),a=advancePilot(s,120),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,15))),120);assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.culture,b.culture);const before=JSON.stringify(b);observeCulture(b);assert.equal(JSON.stringify(b),before);});
test('108-character synthetic pilot forms 54 pairs with exact spending and no duplicated actors',()=>{const s=advancePilot(fixture(108),120);assert.equal(s.culture.completed.length,54);assert.equal(new Set(s.culture.completed.flatMap(x=>x.members)).size,108);assert.equal(s.calendar.legs.filter(l=>l.status==='completed'&&l.type!=='event').length,216);assert.ok(Object.keys(s.calendar.agents).every(id=>reconcileEconomy(s,id).ok&&s.calendar.agents[id].balanceOre===15700));});

function futureFixture(n=2,opts={}){
 const s=fixture(n,{start:1460,...opts});for(const p of Object.values(s.profiles))p.culturePolicy.advancePlanning=true;return s;
}
function nextMorning(s){
 const t=advancePilot(s,1440);
 // Explicitly isolate the scheduling gate from accumulated hunger/fatigue.
 for(const p of Object.values(t.profiles))p.needs={hunger:0,fatigue:0};
 return t;
}
test('future intention does not reserve a leg, spend cash, or add a memory',()=>{const s=advancePilot(futureFixture(),120);assert.equal(s.culture.futurePlans.length,1);const p=s.culture.futurePlans[0];assert.equal(p.status,'tentative');assert.equal(p.startMinute,1460);assert.equal(p.reservationCreated,false);assert.equal(s.calendar.bookings.length,0);assert.equal(s.calendar.legs.length,0);assert.ok(Object.values(s.calendar.agents).every(a=>a.balanceOre===20000&&a.memory.length===0));});
test('advance planning is opt-in for both participants',()=>{const s=futureFixture();delete s.profiles['npc:1'].culturePolicy.advancePlanning;assert.equal(advancePilot(s,120).culture.futurePlans.length,0);});
test('seven-day horizon and no duplicate tentative plan',()=>{const s=futureFixture(2,{start:8*1440+20});assert.equal(advancePilot(s,120).culture.futurePlans.length,0);const t=nextMorning(futureFixture());assert.equal(t.culture.futurePlans.length,1);});
test('future intention is revalidated and converted to booking at the actual decision',()=>{const s=nextMorning(futureFixture()),t=advancePilot(s,1560),p=t.culture.futurePlans[0];assert.equal(p.status,'reserved');assert.equal(p.reservationCreated,true);assert.equal(t.culture.completed.length,1);assert.equal(p.bookingId,t.culture.completed[0].id);assert.ok(Object.keys(t.calendar.agents).every(id=>reconcileEconomy(t,id).ok&&t.calendar.agents[id].balanceOre===15700));});
test('work at event time overrides prior tentative culture plan',()=>{const s=nextMorning(futureFixture());s.calendar.catalog.work={id:'work',kind:'work',placeId:'home',priceOre:0,durationMinutes:60};s.profiles['npc:0'].economyPolicy.work={eventId:'work',wageOrePerHour:18000,weekdays:[1],startMinute:0,endMinute:120};const t=advancePilot(s,1560);assert.equal(t.culture.futurePlans[0].status,'expired');assert.equal(t.culture.completed.length,0);assert.equal(reconcileEconomy(t,'npc:0').earnedOre,18000);});
test('changed budget or missing return route expires plan without spending',()=>{for(const change of [s=>s.calendar.agents['npc:1'].balanceOre=8000,s=>s.calendar.routes=s.calendar.routes.filter(r=>r.id!=='back')]){const s=nextMorning(futureFixture());change(s);const t=advancePilot(s,1560);assert.equal(t.culture.futurePlans[0].status,'expired');assert.equal(t.calendar.bookings.length,0);}});
test('changed consent and cancelled event are revalidated',()=>{let s=nextMorning(futureFixture());s.profiles['npc:1'].culturePolicy.willingness=0;let t=advancePilot(s,1560);assert.equal(t.culture.futurePlans[0].status,'declined');assert.equal(t.calendar.bookings.length,0);s=nextMorning(futureFixture());delete s.calendar.catalog['film-fixture'];t=advancePilot(s,1560);assert.equal(t.culture.futurePlans[0].status,'withdrawn');assert.equal(t.calendar.bookings.length,0);});
test('reload preserves intended pair and completion without duplicate reservation',()=>{const s=nextMorning(futureFixture(4)),a=advancePilot(s,1560),b=advancePilot(JSON.parse(JSON.stringify(s)),1560);assert.deepEqual(a,b);assert.equal(a.culture.futurePlans.length,2);assert.ok(a.culture.futurePlans.every(p=>p.status==='reserved'));assert.equal(a.culture.completed.length,2);});
test('archive retains completed culture meetings and refuses unobserved completion',()=>{const t=advancePilot(advancePilot(fixture(),120),1440);const a=detachCalendarHistory(t);assert.deepEqual(restoreCalendarHistory(a.state,[a.segment]),t);const broken=structuredClone(t);broken.culture.completed=[];assert.throws(()=>detachCalendarHistory(broken));});

test('rescheduled event withdraws the old intention rather than confirming it',()=>{const s=nextMorning(futureFixture());s.calendar.catalog['film-fixture'].startMinute=1580;const t=advancePilot(s,1560);assert.equal(t.culture.futurePlans[0].status,'withdrawn');assert.equal(t.calendar.bookings.length,0);});
test('108 actors create 54 distinct tentative pairs without reservations or costs',()=>{const t=advancePilot(futureFixture(108),120);assert.equal(t.culture.futurePlans.length,54);assert.equal(new Set(t.culture.futurePlans.flatMap(q=>q.members)).size,108);assert.equal(t.calendar.bookings.length,0);assert.ok(Object.keys(t.calendar.agents).every(id=>t.calendar.agents[id].balanceOre===20000&&reconcileEconomy(t,id).ok));});

function eveningFixture(n=2,{meals=true,start=80,duration=150}={}){
 const s=fixture(n,{start,duration});
 for(const p of Object.values(s.profiles)){p.culturePolicy.extendedEvening=true;p.culturePolicy.maxEveningMinutes=360;}
 const e=s.calendar.catalog['film-fixture'];e.syntheticEvening=true;
 if(meals){
  e.mealBeforeId='dinner';e.mealAfterId='dessert';
  s.calendar.catalog.dinner={id:'dinner',kind:'culture-meal',placeId:'cinema',startMinute:start-45,durationMinutes:30,priceOre:2000,relief:40,syntheticAdmission:true,syntheticExactPrice:true};
  s.calendar.catalog.dessert={id:'dessert',kind:'culture-meal',placeId:'cinema',startMinute:start+duration+10,durationMinutes:30,priceOre:1000,relief:20,syntheticAdmission:true,syntheticExactPrice:true};
 }
 return s;
}
test('extended show crosses decision windows with exact travel and completion',()=>{const s=eveningFixture(2,{meals:false});let t=advancePilot(s,120);assert.equal(t.culture.invitations[0].status,'accepted');assert.equal(t.culture.completed.length,0);assert.equal(t.calendar.legs.filter(l=>l.status==='active'&&l.type==='event').length,2);t=advancePilot(t,360);assert.equal(t.culture.completed.length,1);assert.ok(Object.keys(t.calendar.agents).every(id=>t.calendar.agents[id].placeId==='home'&&reconcileEconomy(t,id).spentOre===4300&&reconcileEconomy(t,id).ok));});
test('meal-show-meal chain reserves atomically and records culture only after return',()=>{const s=eveningFixture();let t=advancePilot(s,240);assert.equal(t.calendar.bookings.length,3);assert.equal(t.culture.completed.length,0);assert.equal(t.calendar.bookings.find(b=>b.eventId==='film-fixture').status,'completed');t=advancePilot(t,360);assert.equal(t.culture.completed.length,1);assert.equal(t.culture.completed[0].minute,285);assert.ok(Object.keys(t.calendar.agents).every(id=>t.calendar.agents[id].placeId==='home'&&reconcileEconomy(t,id).spentOre===7300&&reconcileEconomy(t,id).ok));});
test('missing meal terms or insufficient whole-evening budget prevents all reservations',()=>{for(const change of [s=>delete s.calendar.catalog.dinner.syntheticExactPrice,s=>s.profiles['npc:1'].culturePolicy.maxPriceOre=7000,s=>s.calendar.agents['npc:1'].balanceOre=14000]){const s=eveningFixture();change(s);const t=advancePilot(s,360);assert.equal(t.calendar.bookings.length,0);assert.equal(t.culture.completed.length,0);}});
test('later component capacity failure rolls back earlier dinner and show',()=>{const s=eveningFixture(3);s.calendar.places.cinema.capacity=2;s.profiles['npc:2'].culturePolicy.enabled=false;s.calendar.agents['npc:2'].placeId='cinema';s.calendar.agents['npc:2'].homeId='cinema';const r=reserve(s.calendar,{bookingId:'other',eventId:'dessert',start:240,members:['npc:2'],accepted:['npc:2']});assert.equal(r.ok,true);s.calendar=r.world;const t=advancePilot(s,360);assert.equal(t.culture.invitations[0].status,'unavailable');assert.equal(t.calendar.bookings.length,1);assert.ok(['npc:0','npc:1'].every(id=>reconcileEconomy(t,id).spentOre===0));});
test('later work window blocks an extended evening even before work begins',()=>{const s=eveningFixture();s.calendar.catalog.work={id:'work',kind:'work',placeId:'home',priceOre:0,durationMinutes:60};s.profiles['npc:0'].economyPolicy.work={eventId:'work',wageOrePerHour:18000,weekdays:[0],startMinute:120,endMinute:240};const t=advancePilot(s,360);assert.equal(t.culture.completed.length,0);assert.equal(reconcileEconomy(t,'npc:0').earnedOre,18000);});
test('both actors must opt in and six-hour cap is enforced',()=>{for(const change of [s=>delete s.profiles['npc:1'].culturePolicy.extendedEvening,s=>s.profiles['npc:0'].culturePolicy.maxEveningMinutes=200,s=>s.profiles['npc:0'].culturePolicy.maxEveningMinutes=480]){const s=eveningFixture();change(s);assert.equal(advancePilot(s,360).calendar.bookings.length,0);}});
test('reload mid-show preserves chain and costs, archive restores complete evening',()=>{const s=eveningFixture(),full=advancePilot(s,1440),reloaded=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,180))),1440);assert.deepEqual(reloaded,full);const a=detachCalendarHistory(full);assert.deepEqual(restoreCalendarHistory(a.state,[a.segment]),full);});
test('population evening: 108 characters, 54 complete chains, 324 activities and 216 travel legs',()=>{const t=advancePilot(eveningFixture(108),360);assert.equal(t.culture.completed.length,54);assert.equal(t.calendar.bookings.length,162);assert.equal(t.calendar.legs.filter(l=>l.type==='event'&&l.status==='completed').length,324);assert.equal(t.calendar.legs.filter(l=>l.type!=='event'&&l.status==='completed').length,216);assert.ok(Object.keys(t.calendar.agents).every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).spentOre===7300&&t.calendar.agents[id].placeId==='home'));});

function cityEveningFixture(n=2){
 const s=eveningFixture(n);const w=s.calendar;
 for(const p of Object.values(s.profiles)){p.culturePolicy.cityEvening=true;p.foodPreferences={avoidTags:[],preferredTags:['vegetarian']};}
 w.places.restaurant={opening:[[0,10080]],capacity:n,socialAllowed:true};
 w.places.cafe={opening:[[0,10080]],capacity:n,socialAllowed:true};
 w.catalog['film-fixture'].syntheticCityEvening=true;
 Object.assign(w.catalog.dinner,{placeId:'restaurant',foodTags:['vegetarian']});
 Object.assign(w.catalog.dessert,{placeId:'cafe',foodTags:['dairy']});
 w.routes=[
 {id:'home-dinner',from:'home',to:'restaurant',mode:'walk',minutes:10,costOre:100},
 {id:'dinner-film',from:'restaurant',to:'cinema',mode:'walk',minutes:15,costOre:200},
 {id:'film-cafe',from:'cinema',to:'cafe',mode:'walk',minutes:10,costOre:300},
 {id:'cafe-home',from:'cafe',to:'home',mode:'walk',minutes:15,costOre:200}];
 return s;
}
test('three-venue evening has four routes per actor and exact combined receipts',()=>{const t=advancePilot(cityEveningFixture(),360);assert.equal(t.culture.completed.length,1);assert.equal(t.calendar.bookings.length,3);assert.equal(t.calendar.legs.filter(l=>l.type!=='event').length,8);for(const id of Object.keys(t.calendar.agents)){const a=t.calendar.agents[id],m=a.memory.find(m=>m.kind==='culture');assert.equal(a.placeId,'home');assert.equal(m.spentOre,7800);assert.deepEqual(m.components.map(c=>c.placeId),['restaurant','cinema','cafe']);assert.equal(reconcileEconomy(t,id).spentOre,7800);assert.ok(reconcileEconomy(t,id).ok);}});
test('missing transfer or insufficient connection time rejects complete chain',()=>{for(const change of [s=>s.calendar.routes=s.calendar.routes.filter(r=>r.id!=='dinner-film'),s=>s.calendar.routes.find(r=>r.id==='dinner-film').minutes=16,s=>s.calendar.routes.find(r=>r.id==='film-cafe').minutes=11]){const s=cityEveningFixture();change(s);const t=advancePilot(s,360);assert.equal(t.calendar.bookings.length,0);assert.equal(t.culture.completed.length,0);}});
test('different budgets and transport modes protect both participants',()=>{for(const change of [s=>s.profiles['npc:1'].culturePolicy.maxPriceOre=7799,s=>s.calendar.agents['npc:1'].balanceOre=14799,s=>s.calendar.agents['npc:1'].modes=['bus']]){const s=cityEveningFixture();change(s);assert.equal(advancePilot(s,360).calendar.bookings.length,0);}});
test('food avoidance and missing food tags fail closed without inferred dietary safety',()=>{for(const change of [s=>s.profiles['npc:1'].foodPreferences.avoidTags=['dairy'],s=>delete s.calendar.catalog.dessert.foodTags]){const s=cityEveningFixture();change(s);assert.equal(advancePilot(s,360).calendar.bookings.length,0);}});
test('city itinerary requires event and actor opt-in and public meal venues',()=>{for(const change of [s=>delete s.calendar.catalog['film-fixture'].syntheticCityEvening,s=>delete s.profiles['npc:1'].culturePolicy.cityEvening,s=>s.calendar.places.restaurant.socialAllowed=false]){const s=cityEveningFixture();change(s);assert.equal(advancePilot(s,360).calendar.bookings.length,0);}});
test('city evening checkpoint mid-transfer preserves exact itinerary and memories',()=>{const s=cityEveningFixture(),mid=advancePilot(s,70);assert.ok(Object.values(mid.calendar.agents).every(a=>a.placeId===null));const t=advancePilot(JSON.parse(JSON.stringify(mid)),360);assert.deepEqual(t,advancePilot(s,360));});
test('108 characters complete 54 city evenings with 432 travel legs and exact ledgers',()=>{const t=advancePilot(cityEveningFixture(108),360);assert.equal(t.culture.completed.length,54);assert.equal(t.calendar.legs.filter(l=>l.type!=='event'&&l.status==='completed').length,432);assert.equal(t.calendar.legs.filter(l=>l.type==='event'&&l.status==='completed').length,324);assert.ok(Object.keys(t.calendar.agents).every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).spentOre===7800&&t.calendar.agents[id].placeId==='home'));});

function restaurantFixture(n=2){
 const s=cityEveningFixture(n),m=s.calendar.catalog.dinner;
 m.syntheticMenu=[{id:'veg',name:'Grønnsaksrett',priceOre:3000,foodTags:['vegetarian'],syntheticExactPrice:true},{id:'fish',name:'Fiskerett',priceOre:1800,foodTags:['fish'],syntheticExactPrice:true}];
 for(const [i,p] of Object.values(s.profiles).entries())p.foodPreferences={avoidTags:[],preferredTags:[i%2?'fish':'vegetarian']};
 return s;
}
test('same table separate orders and exact individual ledger',()=>{const s=advancePilot(restaurantFixture(),360),a=s.calendar.agents['npc:0'],b=s.calendar.agents['npc:1'];assert.equal(s.culture.completed.length,1);assert.equal(s.calendar.bookings.length,3);assert.equal(a.memory.find(m=>m.kind==='meal-choice').dishId,'veg');assert.equal(b.memory.find(m=>m.kind==='meal-choice').dishId,'fish');assert.equal(reconcileEconomy(s,'npc:0').spentOre,8800);assert.equal(reconcileEconomy(s,'npc:1').spentOre,7600);assert.ok(Object.keys(s.calendar.agents).every(id=>reconcileEconomy(s,id).ok));});
test('cheaper suitable dish selected when preferred dish exceeds full chain budget',()=>{const s=restaurantFixture();s.profiles['npc:0'].culturePolicy.maxPriceOre=7800;const t=advancePilot(s,360);assert.equal(t.culture.completed.length,1);assert.equal(t.calendar.agents['npc:0'].memory.find(m=>m.kind==='meal-choice').dishId,'fish');assert.equal(reconcileEconomy(t,'npc:0').spentOre,7600);});
test('no affordable or suitable dish means no partial reservation',()=>{for(const change of [s=>s.profiles['npc:0'].foodPreferences.avoidTags=['vegetarian','fish'],s=>s.profiles['npc:0'].culturePolicy.maxPriceOre=7599,s=>delete s.calendar.catalog.dinner.syntheticMenu[0].syntheticExactPrice]){const s=restaurantFixture();change(s);const t=advancePilot(s,360);assert.equal(t.calendar.bookings.length,0);}});
test('invalid dish ID cannot reserve a meal at the base price',()=>{const s=restaurantFixture();const r=reserve(s.calendar,{bookingId:'bad',eventId:'dinner',start:35,members:['npc:0'],accepted:['npc:0'],travel:{'npc:0':{outRoute:'home-dinner'}},dishChoices:{'npc:0':'missing'}});assert.equal(r.ok,false);assert.equal(r.reason,'invalid-dish-choice');});
test('completed meal memory influences future choice; no premature memory or reload duplicates',()=>{const s=restaurantFixture(),mid=advancePilot(s,50);assert.ok(Object.values(mid.calendar.agents).every(a=>a.memory.every(m=>m.kind!=='meal-choice')));const t=advancePilot(JSON.parse(JSON.stringify(mid)),360),full=advancePilot(s,360);assert.deepEqual(t.calendar,full.calendar);assert.deepEqual(t.culture,full.culture);assert.deepEqual(t.economy,full.economy);for(const id of Object.keys(t.profiles)){assert.equal(t.profiles[id].learning.dinner.completed,full.profiles[id].learning.dinner.completed);assert.ok(Math.abs(t.profiles[id].learning.dinner.value-full.profiles[id].learning.dinner.value)<1e-12);}const e=s.calendar.catalog.dinner;assert.equal(chooseSyntheticDish(e,{avoidTags:[],preferredTags:[]},5000,t.calendar.agents['npc:0'].memory).id,'veg');});
test('archived Fysen exact NOK price review stays historical; unsafe or ambiguous rows excluded',()=>{const d={name:'Testrett',priceMinor:19900,priceKind:'exact',currency:'NOK',restaurant:{slug:'test',city:'Oslo'},menu:{sourceUrl:'https://example.org/menu',observedAt:'2026-12-10'}};const rows=reviewArchivedMenu({source:'verified-menu-archive',realtime:false,archiveDate:'2026-12-12',results:[d,d,{...d,priceKind:'from'},{...d,currency:'SEK'},{...d,restaurant:{slug:'other',city:'Oslo'}},{...d,menu:{...d.menu,observedAt:'2026-12-15'}}]},{restaurantSlug:'test',asOfDate:'2026-12-14'});assert.equal(rows.length,1);assert.equal(rows[0].priceOre,19900);assert.equal(rows[0].availability,'unknown');assert.equal(rows[0].activationAllowed,false);});
test('108 character restaurant test preserves 108 distinct choices, receipts and return',()=>{const t=advancePilot(restaurantFixture(108),360);assert.equal(t.culture.completed.length,54);const memories=Object.values(t.calendar.agents).flatMap(a=>a.memory.filter(m=>m.kind==='meal-choice'));assert.equal(memories.length,108);assert.equal(memories.filter(m=>m.dishId==='veg').length,54);assert.equal(memories.filter(m=>m.dishId==='fish').length,54);assert.ok(Object.keys(t.calendar.agents).every(id=>reconcileEconomy(t,id).ok));assert.equal(Object.keys(t.calendar.agents).reduce((n,id)=>n+reconcileEconomy(t,id).spentOre,0),885600);});

test('9D-2 documented Fysen sample passes historical price review without activation',()=>{
 const s=load(prefix+'.fysen-menu-sample.json'),p=load(s.placeCandidate.path);
 const [name,slug,address,city,website]=s.restaurantRow,[restaurantIndex,sourceUrl,observedAt]=s.sourceRow;
 assert.equal(p.id,s.placeCandidate.placeId);
 assert.equal(p.address.street+' '+p.address.number+', '+p.address.postcode+' '+p.address.city,s.placeCandidate.canonicalAddress);
 assert.equal(address,s.placeCandidate.archiveAddress);
 assert.notEqual(address,s.placeCandidate.canonicalAddress);
 assert.ok(p.externalLinks.some(e=>e.url===website));
 assert.equal(s.placeCandidate.activationAllowed,false);
 assert.equal(s.provenance.sourceQuarantined,false);
 assert.equal(restaurantIndex,s.provenance.restaurantIndex);
 assert.ok(s.rows.every(r=>r[0]===s.provenance.sourceIndex&&r[4]==='exact'&&r[8]==='NOK'));
 const results=s.rows.map(r=>({name:r[1],priceMinor:r[3],priceKind:r[4],currency:r[8],restaurant:{name,slug,address,city},menu:{sourceUrl,observedAt}}));
 const reviewed=reviewArchivedMenu({source:'verified-menu-archive',realtime:false,archiveDate:s.provenance.archiveDate,results},{restaurantSlug:slug,asOfDate:s.asOfDate});
 assert.equal(reviewed.length,8);
 assert.deepEqual(reviewed.map(r=>r.priceOre),[37500,29500,29500,45500,87500,79500,87500,87500]);
 assert.ok(reviewed.every(r=>r.activationAllowed===false&&r.availability==='unknown'&&r.ingredients==='unknown'));
});

test('9D-3 108 neutral trial profiles are deterministic and detached from demographics',()=>{
 const profiles=createGastronomicProfiles(source),values=Object.values(profiles);
 assert.equal(values.length,108);assert.equal(new Set(values.map(p=>p.styleId)).size,4);
 assert.ok(values.every(p=>p.synthetic&&!p.activationAllowed&&p.avoidTags.length===0&&p.dietarySafety==='unknown'));
 const shuffled={batches:source.batches.slice().reverse().map(b=>({people:b.people.slice().reverse().map(p=>({candidate_id:p.candidate_id,name:'Changed',occupation:'Changed'}))}))};
 assert.deepEqual(createGastronomicProfiles(shuffled),profiles);
});
function restaurantReviewFixture(){
 const profile={synthetic:true,styleId:'habit',preferredTags:['fish'],avoidTags:[]};
 const make=(id,price,tag)=>({id,occasions:['everyday','social'],mealMinutes:30,startMinute:110,endMinute:180,event:{kind:'culture-meal',placeId:id,syntheticAdmission:true,syntheticExactPrice:true,syntheticMenu:[{id:'dish',name:tag,priceOre:price,foodTags:[tag],syntheticExactPrice:true}]},route:{synthetic:true,from:'home',to:id,returnTo:'home',outMinutes:5,backMinutes:5,outOre:100,backOre:100}});
 return {profile,actor:{placeId:'home',balanceOre:30000},options:[make('fish',7000,'fish'),make('veg',5000,'vegetarian')],memory:[],asOfMinute:100,occasion:'everyday',maxTotalOre:20000,protectedOre:10000,committedOre:0};
}
const gastronomicMeal=(id,placeId,minute=90)=>({eventId:id,kind:'meal-choice',outcome:'completed',placeId,dishId:'dish',minute,priceOre:5000});
test('9D-3 ranking uses individual preferences and exact round-trip costs',()=>{
 const f=restaurantReviewFixture(),a=rankSyntheticRestaurants(f);
 assert.equal(a.length,2);assert.equal(a[0].placeId,'fish');assert.equal(a[0].totalOre,7200);
 f.profile.preferredTags=['vegetarian'];assert.equal(rankSyntheticRestaurants(f)[0].placeId,'veg');
});
test('9D-3 protected reserves and committed costs constrain all restaurant alternatives',()=>{
 const f=restaurantReviewFixture();f.committedOre=14000;const r=rankSyntheticRestaurants(f);
 assert.equal(r.length,1);assert.equal(r[0].placeId,'veg');
 f.committedOre=15000;assert.equal(rankSyntheticRestaurants(f).length,0);
});
test('9D-3 only completed distinct recent meal records establish a habitual venue',()=>{
 const m=[gastronomicMeal('a','veg'),gastronomicMeal('b','veg'),gastronomicMeal('c','veg'),gastronomicMeal('a','veg'),gastronomicMeal('future','fish',101),{...gastronomicMeal('pending','fish'),outcome:'pending'},gastronomicMeal('conflict','fish'),gastronomicMeal('conflict','veg')];
 const h=gastronomicHistory(m,100);
 assert.equal(h.completedMeals,3);assert.deepEqual(h.habitualPlaces.map(v=>v.placeId),['veg']);
 assert.equal(gastronomicHistory(m,100000).completedMeals,0);
 const f=restaurantReviewFixture();f.memory=m;assert.equal(rankSyntheticRestaurants(f)[0].placeId,'veg');
});
test('9D-3 route, timing, occasion, authored avoid tags and source type fail closed',()=>{
 for(const mutate of [f=>f.options[0].route.synthetic=false,f=>f.options[0].route.returnTo='other',f=>f.options[0].startMinute=100,f=>f.options[0].endMinute=120,f=>f.options[0].occasions=['special'],f=>f.profile.avoidTags=['fish'],f=>f.options[0].event.syntheticAdmission=false,f=>f.options[0].event.syntheticMenu[0].priceOre=null]){
  const f=restaurantReviewFixture();mutate(f);assert.deepEqual(rankSyntheticRestaurants(f).map(x=>x.placeId),['veg']);
 }
});
test('9D-3 108 separate restaurant reviews preserve input, identity and budgets',()=>{
 const profiles=createGastronomicProfiles(source),choices=[];
 for(const p of Object.values(profiles)){
  const f=restaurantReviewFixture();f.profile=p;const before=JSON.stringify(f),r=rankSyntheticRestaurants(f);
  assert.equal(JSON.stringify(f),before);assert.ok(r.length>0&&r.every(x=>x.totalOre<=20000&&!x.activationAllowed));choices.push(r[0].placeId);
 }
 assert.equal(choices.length,108);assert.equal(new Set(choices).size,2);
});

function archivedPages(){
 const restaurant={name:'Example',slug:'example',address:'Example 1',city:'Oslo'};
 const row=(i)=>({name:'Testrett '+i,priceMinor:10000+i,priceKind:'exact',currency:'NOK',restaurant:{...restaurant},menu:{sourceUrl:'https://example.org/menu',observedAt:'2026-12-10'}});
 const base={source:'verified-menu-archive',realtime:false,archiveDate:'2026-12-12',lastRefreshAt:'2026-12-12',snapshotId:'a'.repeat(64),restaurant,count:52};
 return [{offset:0,response:{...base,items:Array.from({length:50},(_,i)=>row(i)),nextOffset:50}},{offset:50,response:{...base,items:[row(50),row(51)],nextOffset:null}}];
}
const reviewPages=p=>reviewRestaurantMenuPages(p,{restaurantSlug:'example',asOfDate:'2026-12-14'});
test('9D-4 complete restaurant-specific pages preserve exact NOK evidence',()=>{
 const pages=archivedPages(),r=reviewPages(pages);
 assert.equal(r.observedRows,52);assert.equal(r.reviewedRows,52);assert.equal(r.rows[51].priceOre,10051);assert.equal(r.activationAllowed,false);assert.equal(r.availability,'unknown');
});
test('9D-4 incomplete, repeated or reordered pages cannot become a complete menu',()=>{
 const p=archivedPages();
 for(const bad of [[p[0]],[p[1],p[0]],[p[0],p[0],p[1]]])assert.throws(()=>reviewPages(bad));
});
test('9D-4 changed snapshot, restaurant identity, or next offset fails closed',()=>{
 for(const mutate of [p=>p[1].response.snapshotId='b'.repeat(64),p=>p[1].response.restaurant={...p[1].response.restaurant,address:'Other 2'},p=>p[1].response.items[0].restaurant.slug='other',p=>p[0].response.nextOffset=49,p=>p[1].response.realtime=true]){
  const p=archivedPages();mutate(p);assert.throws(()=>reviewPages(p));
 }
});
test('9D-4 ambiguous prices and future observations excluded, zero retained only if explicit',()=>{
 const p=archivedPages();p[0].response.items[0].priceKind='from';p[0].response.items[1].priceMinor=null;p[0].response.items[2].menu.observedAt='2026-12-15';p[0].response.items[3].priceMinor=0;
 const r=reviewPages(p);assert.equal(r.reviewedRows,49);assert.equal(r.excludedOrDuplicateRows,3);assert.equal(r.rows[0].priceOre,0);assert.ok(r.rows.every(x=>!x.activationAllowed));
});

function verifiedEngebret(){
 const s=load(prefix+'.fysen-engebret-archive.json'),[name,slug,address,city]=s.restaurantRow,src=new Map(s.sourceRows.map(x=>[x.index,x.row]));
 const results=s.rows.map(r=>({name:r[1],priceMinor:r[3],priceKind:r[4],currency:r[8],restaurant:{name,slug,address,city},menu:{sourceUrl:src.get(r[0])[1],observedAt:src.get(r[0])[2]}}));
 return {s,rows:reviewArchivedMenu({source:'verified-menu-archive',realtime:false,archiveDate:s.provenance.archiveDate,results},{restaurantSlug:slug,asOfDate:s.asOfDate})};
}
test('9D-4 complete Engebret archived selection preserves all 15 exact prices and original sample',()=>{
 const {s,rows}=verifiedEngebret(),sample=load(prefix+'.fysen-menu-sample.json');
 assert.equal(s.provenance.sha256IndependentlyChecked,true);
 assert.equal(s.provenance.sha256,sample.provenance.manifestDeclaredSha256);
 assert.equal(s.provenance.indexBlob,sample.provenance.indexBlob);
 assert.equal(rows.length,15);
 assert.deepEqual(s.rows.slice(0,8),sample.rows);
 assert.deepEqual(rows.map(r=>r.priceOre),[37500,29500,29500,45500,87500,79500,87500,87500,79500,56500,56500,28500,24000,24000,24000]);
 assert.ok(rows.every(r=>r.activationAllowed===false));
});
test('9D-4 real historical prices can be compared to synthetic protected budgets without activation',()=>{
 const {rows}=verifiedEngebret(),budget={balanceOre:100000,protectedOre:40000,committedOre:10000,quotedTravelOre:2000,maxMealOre:50000};
 const r=reviewHistoricalAffordability(rows,budget);
 assert.equal(r.length,8);assert.ok(r.every(x=>x.priceOre<=48000&&x.totalEstimateOre<=50000&&!x.activationAllowed));
 assert.equal(reviewHistoricalAffordability(rows,{...budget,balanceOre:60000}).length,0);
 assert.throws(()=>reviewHistoricalAffordability(rows,{...budget,quotedTravelOre:undefined}));
 const main=rows.find(x=>x.priceOre===56500);
 assert.ok(!r.some(x=>x.id===main.id));
});

function osloArchiveFixture(){
 const snapshot=load(prefix+'.fysen-oslo-restaurant-archive.json'),places=snapshot.restaurants.filter(r=>r.placeCandidate.placeId).map(r=>load(r.placeCandidate.path));
 return {snapshot,places};
}
test('9D-5 three restaurant selections preserve source counts, prices and mapping status',()=>{
 const {snapshot,places}=osloArchiveFixture(),r=reviewOsloRestaurantArchive(snapshot,places);
 assert.equal(r.length,3);assert.deepEqual(r.map(x=>x.archiveRows),[25,32,14]);assert.deepEqual(r.map(x=>x.reviewedRows),[25,29,14]);
 assert.deepEqual(r.map(x=>x.placeId),['frognerseteren',null,'ekebergrestauranten']);
 assert.deepEqual(r.map(x=>x.mapping),['venue_address_match_subvenue_review','canonical_place_unresolved','address_and_official_domain_match']);
 assert.ok(r.every(x=>!x.activationAllowed&&x.rows.every(d=>!d.activationAllowed&&d.availability==='unknown')));
});
test('9D-5 foreign source ownership and duplicate restaurant identifiers are rejected',()=>{
 for(const change of [s=>s.restaurants[0].rows[0][0]=s.restaurants[1].sourceRows[0].index,s=>s.restaurants[0].sourceRows[0].row[0]=s.restaurants[1].restaurantIndex,s=>s.restaurants.push(s.restaurants[0])]){
  const {snapshot,places}=osloArchiveFixture();change(snapshot);assert.throws(()=>reviewOsloRestaurantArchive(snapshot,places));
 }
});
test('9D-5 canonical restaurant binding rejects altered addresses, domains and coordinates',()=>{
 for(const change of [p=>p[0].address.number='999',p=>p[0].externalLinks=[],p=>p[0].lat=0]){
  const {snapshot,places}=osloArchiveFixture();change(places);assert.throws(()=>reviewOsloRestaurantArchive(snapshot,places));
 }
});
test('9D-5 separate historical affordability estimates do not fabricate routes or reservations',()=>{
 const {snapshot,places}=osloArchiveFixture(),r=reviewOsloRestaurantArchive(snapshot,places),budget={balanceOre:100000,protectedOre:40000,committedOre:10000,maxMealOre:50000,quotedTravelOre:2000};
 for(const restaurant of r){const affordable=reviewHistoricalAffordability(restaurant.rows,budget);assert.ok(affordable.every(x=>x.priceOre<=48000&&x.restaurantSlug===restaurant.slug&&!x.activationAllowed));}
 assert.throws(()=>reviewHistoricalAffordability(r[0].rows,{...budget,quotedTravelOre:undefined}));
});

function everydayArchiveFixture(){
 const snapshot=load(prefix+'.fysen-everyday-archive.json');
 return {snapshot,review:reviewOsloRestaurantArchive(snapshot,[])};
}
test('9D-6 six distinct everyday archive selections preserve all raw and exact NOK counts',()=>{
 const {snapshot,review}=everydayArchiveFixture();
 assert.equal(snapshot.provenance.sha256IndependentlyChecked,true);
 assert.equal(review.length,6);assert.deepEqual(review.map(r=>r.archiveRows),[48,10,16,12,30,81]);
 assert.deepEqual(review.map(r=>r.reviewedRows),[48,9,16,11,30,81]);
 assert.ok(review.every(r=>r.placeId===null&&r.mapping==='canonical_place_unresolved'&&!r.activationAllowed));
 const earlier=load(prefix+'.fysen-oslo-restaurant-archive.json');
 const first=load(prefix+'.fysen-engebret-archive.json');
 assert.equal(new Set([...snapshot.restaurants,...earlier.restaurants,first].map(r=>r.restaurantRow[1])).size,10);
});
test('9D-6 everyday prices broaden historical item affordability without asserting complete meals',()=>{
 const {review}=everydayArchiveFixture(),travelQuotes=review.map(r=>({restaurantSlug:r.slug,priceOre:0,synthetic:true}));
 const budget={balanceOre:30000,protectedOre:10000,committedOre:5000,maxMealOre:15000,travelQuotes};
 const r=compareHistoricalRestaurantBudgets(review,budget);
 assert.deepEqual(r.map(x=>x.affordableItems),[10,0,15,11,15,41]);
 assert.equal(r.reduce((n,x)=>n+x.affordableItems,0),92);
 assert.ok(r.every(x=>x.mealCoverage==='unknown'&&x.availability==='unknown'&&!x.activationAllowed));
 assert.ok(r.flatMap(x=>x.items).every(x=>x.priceOre<=15000&&!x.activationAllowed));
});
test('9D-6 missing transport is unknown; explicit transport and reserves reduce affordability',()=>{
 const {review}=everydayArchiveFixture(),budget={balanceOre:30000,protectedOre:10000,committedOre:5000,maxMealOre:15000,travelQuotes:[]};
 const absent=compareHistoricalRestaurantBudgets(review,budget);
 assert.ok(absent.every(x=>x.status==='travel_quote_missing'&&x.affordableItems===null));
 const r=compareHistoricalRestaurantBudgets(review,{...budget,travelQuotes:[{restaurantSlug:review[2].slug,priceOre:3000,synthetic:true}]});
 assert.equal(r[2].status,'historical_item_budget_estimate_only');
 assert.ok(r[2].items.every(x=>x.totalEstimateOre<=15000&&x.priceOre<=12000));
 assert.ok(r[0].affordableItems===null);
});
test('9D-6 duplicate quotes, mixed restaurant identities and non-synthetic transport rejected',()=>{
 const {review}=everydayArchiveFixture(),q={restaurantSlug:review[0].slug,priceOre:0,synthetic:true},b={balanceOre:30000,protectedOre:10000,maxMealOre:15000,travelQuotes:[q]};
 assert.throws(()=>compareHistoricalRestaurantBudgets(review,{...b,travelQuotes:[q,q]}));
 assert.throws(()=>compareHistoricalRestaurantBudgets(review,{...b,travelQuotes:[{...q,synthetic:false}]}));
 assert.throws(()=>compareHistoricalRestaurantBudgets([...review,review[0]],b));
 review[0].rows[0].restaurantSlug=review[1].slug;
 assert.throws(()=>compareHistoricalRestaurantBudgets(review,b));
});
