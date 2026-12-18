import test from 'node:test';
import {futureCultureCalendarReview,planFutureCulture} from '../js/Civication/ai/culture-invitations.mjs';
import assert from 'node:assert/strict';
import {relationship,weeklyColleagueTraditions,colleagueLeisureNetwork,introductionNetwork,independentSocialNetwork,friendshipMaintenanceNetwork,maintenancePriority,familyNetwork} from '../js/Civication/ai/social-psychology.mjs';
import {reconcileEconomy,sharedHousingReview,sharedFoodReview} from '../js/Civication/ai/household-economy.mjs';
import {buildCalendar,reserve,cancel} from '../js/Civication/ai/calendar-engine.mjs';
import {startPilot,advancePilot,advanceFromGameClock,publicStatus,weeklyDinnerTraditions,gastronomicWeek,socialWeek,sharedPantryReview,householdWorkReview,householdNeedsReview,householdSupplyReview,personalCareReview,wardrobeReview,wardrobeShoppingReview,secondhandMarketReview,wardrobeDonationReview,wardrobeSaleReview,businessEconomyReview,businessLaborReview,businessDemandReview,businessSupplyReview} from '../js/Civication/ai/autonomous-pilot.mjs';
function fixture(count=2){
 const places={home:{opening:[[0,168]]},park:{opening:[[0,168]]}};
 const routes=[{id:'out',from:'home',to:'park',mode:'walk',minutes:10,costOre:0},{id:'back',from:'park',to:'home',mode:'walk',minutes:15,costOre:0}];
 const agents=Object.fromEntries(Array.from({length:count},(_,i)=>['npc:'+i,{kind:'npc',placeId:'home',homeId:'home',balanceOre:10000,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
 const profiles=Object.fromEntries(Object.keys(agents).map((id,i)=>[id,{needs:{hunger:i%2?0:95,fatigue:0},interests:['nature']}]));
 const c=buildCalendar({city:{version:1,places,routes},hour:0,agents,venues:{home:{capacity:count},park:{capacity:count}}},[{id:'meal',kind:'meal',placeId:'home',durationMinutes:30,priceOre:3500,relief:70},{id:'rest',kind:'rest',placeId:'home',durationMinutes:60,priceOre:0,relief:60},{id:'walk',kind:'interest',placeId:'park',durationMinutes:30,priceOre:0,topicId:'nature'}]);
 return {c,profiles,state:startPilot(c,profiles,{synthetic:true})};
}
test('explicit synthetic opt-in only',()=>{const {c,profiles}=fixture();assert.throws(()=>startPilot(c,profiles));c.agents['npc:0'].kind='player';assert.throws(()=>startPilot(c,profiles,{synthetic:true}));});
test('different needs lead to independent choices',()=>{const s=advancePilot(fixture().state,1);assert.equal(s.calendar.bookings.find(b=>b.members[0]==='npc:0').eventId,'meal');assert.equal(s.calendar.bookings.find(b=>b.members[0]==='npc:1').eventId,'walk');});
test('real travel status with no false location',()=>{const s=advancePilot(fixture().state,1);assert.equal(publicStatus(s,'npc:1').status,'travelling');assert.equal(publicStatus(s,'npc:1').placeId,null);assert.equal(publicStatus(advancePilot(s,10),'npc:1').placeId,'park');});
test('learning only after completed event',()=>{const s=advancePilot(fixture().state,1);assert.deepEqual(s.profiles['npc:0'].learning,{});const t=advancePilot(s,30);assert.equal(t.profiles['npc:0'].learning.meal.completed,1);assert.equal(t.calendar.agents['npc:0'].balanceOre,6500);assert.equal(t.calendar.agents['npc:0'].memory.length,1);});
test('input unchanged and reload mid-travel exact',()=>{const s=fixture().state,before=JSON.stringify(s);const a=advancePilot(s,120),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,11))),120);assert.equal(JSON.stringify(s),before);assert.deepEqual(a.calendar,b.calendar);for(const k of Object.keys(a.profiles)){for(const need of ['hunger','fatigue'])assert.ok(Math.abs(a.profiles[k].needs[need]-b.profiles[k].needs[need])<1e-9);assert.deepEqual(a.profiles[k].learning,b.profiles[k].learning);}});
test('clock is read-only and cannot roll back',()=>{const c={dayIndex:1,currentMinutes:60};const s=advanceFromGameClock(fixture().state,c);assert.equal(s.calendar.minute,60);assert.deepEqual(c,{dayIndex:1,currentMinutes:60});assert.throws(()=>advanceFromGameClock(s,{dayIndex:1,currentMinutes:59}));assert.deepEqual(advanceFromGameClock(s,c),s);});
test('unaffordable meal falls back without negative balance',()=>{const s=fixture().state;s.calendar.agents['npc:0'].balanceOre=0;const t=advancePilot(s,120);assert.equal(t.calendar.agents['npc:0'].balanceOre,0);assert.notEqual(t.calendar.bookings.find(b=>b.members[0]==='npc:0').eventId,'meal');});
test('capacity prevents overlapping bookings at park',()=>{const s=fixture().state;s.profiles['npc:0'].needs.hunger=0;s.calendar.places.park.capacity=1;const t=advancePilot(s,120);assert.equal(t.calendar.bookings.filter(b=>b.eventId==='walk').length,1);});
test('unknown actor not projected',()=>assert.equal(publicStatus(fixture().state,'missing'),null));
test('108 synthetic agents execute and balance their own activities',()=>{const s=fixture(108).state,t=advancePilot(s,120);assert.equal(t.calendar.bookings.length,108);assert.equal(t.calendar.legs.filter(l=>l.status==='completed'&&l.type==='event').length,108);assert.equal(t.calendar.legs.filter(l=>l.status==='completed'&&l.type!=='event').length,108);for(const [id,a] of Object.entries(t.calendar.agents)){assert.equal(a.placeId,'home');assert.equal(a.balanceOre+t.calendar.legs.filter(l=>l.actorId===id).reduce((n,l)=>n+l.priceOre,0),10000);assert.equal(Object.values(t.profiles[id].learning).reduce((n,q)=>n+q.completed,0),1);}});

function rhythmFixture(count=2){
 const places={home:{opening:[[0,168]]},cafe:{opening:[[0,168]]},office:{opening:[[0,168]]}};
 const routes=[{id:'out',from:'home',to:'cafe',mode:'walk',minutes:10,costOre:500},{id:'back',from:'cafe',to:'home',mode:'walk',minutes:10,costOre:500}];
 const agents=Object.fromEntries(Array.from({length:count},(_,i)=>['npc:'+i,{kind:'npc',placeId:'home',homeId:'home',balanceOre:50000,busyUntil:6,mobilityPolicy:{modes:['walk']}}]));
 const profiles=Object.fromEntries(Object.keys(agents).map((id,i)=>[id,{needs:{hunger:60,fatigue:0},interests:[],economyPolicy:{foodReserveOre:20000,aidDailyCapOre:0,rentOre:0,fixedOre:0},mealRhythm:{synthetic:true,enabled:true,maxHomeMealOre:5000,maxOutsideMealOre:15000,preferredTags:['grain'],avoidTags:[],preferredSettings:{breakfast:'home',lunch:i%2?'cafe':'home',dinner:'home'}}}]));
 const events=['breakfast','lunch','dinner'].flatMap(slot=>['home','cafe'].map(setting=>({id:slot+'-'+setting,kind:'meal',placeId:setting,durationMinutes:30,priceOre:setting==='home'?3000:8000,relief:50,dailyMeal:{synthetic:true,slot,setting,foodTags:['grain']}})));
 events.push({id:'generic-meal',kind:'meal',placeId:'home',durationMinutes:30,priceOre:1,relief:100});
 const c=buildCalendar({city:{version:1,places,routes},hour:6,agents,venues:{home:{capacity:count},cafe:{capacity:count},office:{capacity:count}}},events);
 return {c,profiles,state:startPilot(c,profiles,{synthetic:true})};
}
const dailyMeals=(s,id)=>s.calendar.agents[id].memory.filter(m=>m.kind==='daily-meal');
test('9D-7 opted-in profiles choose breakfast lunch dinner within their own meal windows',()=>{
 const t=advancePilot(rhythmFixture().state,1260);
 for(const id of Object.keys(t.profiles)){
  const m=dailyMeals(t,id);
  assert.deepEqual(m.map(x=>x.slot),['breakfast','lunch','dinner']);
  assert.ok(m[0].minute<=600&&m[1].minute<=840&&m[2].minute<=1260);
  assert.equal(m[1].setting,id==='npc:0'?'home':'cafe');
  assert.equal(t.calendar.agents[id].placeId,'home');
  assert.ok(reconcileEconomy(t,id).ok);
 }
 assert.equal(t.calendar.agents['npc:0'].balanceOre,41000);
 assert.equal(t.calendar.agents['npc:1'].balanceOre,35000);
});
test('9D-7 protected reserves constrain outside meals but home food can use the food reserve',()=>{
 const {c,profiles}=rhythmFixture(1);c.agents['npc:0'].balanceOre=23000;profiles['npc:0'].mealRhythm.preferredSettings.lunch='cafe';
 const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.deepEqual(dailyMeals(t,'npc:0').map(x=>x.setting),['home','home','home']);
 assert.equal(t.calendar.agents['npc:0'].balanceOre,14000);assert.ok(reconcileEconomy(t,'npc:0').ok);
});
test('9D-7 completion only and mid-meal save reload never duplicate meals or debits',()=>{
 const s=rhythmFixture().state,a=advancePilot(s,1260),partial=advancePilot(s,370);
 assert.equal(dailyMeals(partial,'npc:0').length,0);
 const b=advancePilot(JSON.parse(JSON.stringify(partial)),1260);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
 for(const id of Object.keys(a.profiles))assert.equal(dailyMeals(b,id).length,3);
});
test('9D-7 invalid or avoided dishes and unaffordable meal caps fail closed without generic meal fallback',()=>{
 const {c,profiles}=rhythmFixture(1);profiles['npc:0'].mealRhythm.avoidTags=['grain'];
 const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.equal(dailyMeals(t,'npc:0').length,0);assert.equal(t.calendar.bookings.length,0);
 profiles['npc:0'].mealRhythm.avoidTags=[];profiles['npc:0'].mealRhythm.maxHomeMealOre=0;profiles['npc:0'].mealRhythm.maxOutsideMealOre=0;
 const q=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.equal(q.calendar.bookings.length,0);
 profiles['npc:0'].mealRhythm.synthetic=false;assert.throws(()=>startPilot(c,profiles,{synthetic:true}));
});
test('9D-7 108 independent daily rhythms reconcile all individual accounts',()=>{
 const t=advancePilot(rhythmFixture(108).state,1260),ids=Object.keys(t.profiles);
 assert.equal(ids.length,108);assert.equal(ids.flatMap(id=>dailyMeals(t,id)).length,324);
 assert.equal(ids.flatMap(id=>dailyMeals(t,id)).filter(m=>m.setting==='cafe').length,54);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
 assert.equal(ids.reduce((sum,id)=>sum+reconcileEconomy(t,id).spentOre,0),1296000);
});

test('9D-7 existing non-opted profiles never book authored daily meals',()=>{
 const {c,profiles}=rhythmFixture(1);delete profiles['npc:0'].mealRhythm;
 const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.ok(t.calendar.bookings.length>0);
 assert.ok(t.calendar.bookings.every(b=>b.eventId==='generic-meal'));
 assert.equal(dailyMeals(t,'npc:0').length,0);
});
test('9D-7 existing work commitments take priority and a missed lunch is not fabricated',()=>{
 const {c,profiles}=rhythmFixture(1);
 c.catalog.work={id:'work',kind:'work',placeId:'home',durationMinutes:120,priceOre:0};
 profiles['npc:0'].economyPolicy.work={eventId:'work',weekdays:[0],startMinute:600,endMinute:960,wageOrePerHour:20000};
 const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.equal(t.calendar.bookings.filter(b=>b.eventId==='work').length,3);
 assert.deepEqual(dailyMeals(t,'npc:0').map(m=>m.slot),['breakfast','dinner']);
 assert.ok(reconcileEconomy(t,'npc:0').ok);
});
test('9D-7 daily meal slots reset at day boundary without duplicating previous meals',()=>{
 const a=advancePilot(rhythmFixture(1).state,1440),b=advancePilot(a,2700);
 const meals=dailyMeals(b,'npc:0');
 assert.deepEqual(meals.map(m=>[m.day,m.slot]),[[0,'breakfast'],[0,'lunch'],[0,'dinner'],[1,'breakfast'],[1,'lunch'],[1,'dinner']]);
 assert.equal(new Set(meals.map(m=>m.eventId)).size,6);
 assert.ok(reconcileEconomy(b,'npc:0').ok);
});

function pantryFixture(count=1){
 const {c,profiles}=rhythmFixture(count);
 c.places.shop={opening:[[0,10080]],capacity:count};
 c.routes.push({id:'shop-out',from:'home',to:'shop',mode:'walk',minutes:10,costOre:500},{id:'shop-back',from:'shop',to:'home',mode:'walk',minutes:10,costOre:500});
 for(const p of Object.values(profiles)){
  p.mealRhythm.preferredSettings.lunch='home';
  p.pantryPolicy={synthetic:true,openingStock:{grain:1},maxUnits:6,reorderUnits:0,maxTripOre:7000,dailyBudgetOre:7000};
 }
 for(const e of Object.values(c.catalog))if(e.dailyMeal?.setting==='home'){
  e.priceOre=0;e.pantryRecipe={synthetic:true,units:{grain:1}};
 }
 c.catalog.shop={id:'shop',kind:'grocery',placeId:'shop',durationMinutes:20,priceOre:6000,groceryBasket:{synthetic:true,units:{grain:3}}};
 return {c,profiles,state:startPilot(c,profiles,{synthetic:true})};
}
const groceryMem=(s,id)=>s.calendar.agents[id].memory.filter(m=>m.kind==='grocery-purchase');
const consumedMem=(s,id)=>s.calendar.agents[id].memory.filter(m=>m.kind==='pantry-consumption');
test('9D-8 grocery basket paid once, home meals consume purchased portions without double debit',()=>{
 const t=advancePilot(pantryFixture().state,1260),id='npc:0';
 assert.equal(groceryMem(t,id).length,1);assert.equal(groceryMem(t,id)[0].tripOre,7000);
 assert.equal(consumedMem(t,id).length,3);assert.equal(t.profiles[id].pantry.stock.grain,1);
 assert.ok(dailyMeals(t,id).every(m=>m.setting==='home'&&m.priceOre===0));
 assert.equal(t.calendar.agents[id].balanceOre,43000);assert.equal(reconcileEconomy(t,id).spentOre,7000);assert.ok(reconcileEconomy(t,id).ok);
});
test('9D-8 stock added only at grocery completion and reloading mid-purchase preserves ledger and stock',()=>{
 const s=pantryFixture().state,p=advancePilot(s,500),id='npc:0';
 assert.equal(p.profiles[id].pantry.stock.grain,0);assert.equal(groceryMem(p,id).length,0);
 const a=advancePilot(s,1260),b=advancePilot(JSON.parse(JSON.stringify(p)),1260);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(a.profiles[id].pantry,b.profiles[id].pantry);
});
test('9D-8 insufficient budget or missing return route never creates stock',()=>{
 const {c,profiles}=pantryFixture();profiles['npc:0'].pantryPolicy.dailyBudgetOre=6999;
 const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1260),id='npc:0';
 assert.equal(groceryMem(t,id).length,0);assert.equal(consumedMem(t,id).length,1);assert.equal(t.profiles[id].pantry.stock.grain,0);
 profiles[id].pantryPolicy.dailyBudgetOre=7000;c.routes=c.routes.filter(r=>r.id!=='shop-back');
 const u=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.equal(groceryMem(u,id).length,0);assert.equal(u.profiles[id].pantry.stock.grain,0);
});
test('9D-8 non-opted profiles cannot eat free pantry recipes and invalid stock is rejected',()=>{
 const {c,profiles}=pantryFixture(),id='npc:0';delete profiles[id].pantryPolicy;
 const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.equal(consumedMem(t,id).length,0);assert.ok(dailyMeals(t,id).every(m=>m.setting!=='home'));assert.equal(groceryMem(t,id).length,0);
 const s=pantryFixture().state;s.profiles[id].pantry.stock.grain=-1;assert.throws(()=>advancePilot(s,361));
});
test('9D-8 108 separate pantries balance purchases, consumption and accounts',()=>{
 const t=advancePilot(pantryFixture(108).state,1260),ids=Object.keys(t.profiles);
 assert.equal(ids.flatMap(id=>groceryMem(t,id)).length,108);
 assert.equal(ids.flatMap(id=>consumedMem(t,id)).length,324);
 assert.ok(ids.every(id=>t.profiles[id].pantry.stock.grain===1&&reconcileEconomy(t,id).ok));
 assert.equal(ids.reduce((n,id)=>n+reconcileEconomy(t,id).spentOre,0),756000);
});

test('9D-8 two-day food inventory conserves portions and resets daily grocery ceiling',()=>{
 const a=advancePilot(pantryFixture().state,1440),b=advancePilot(a,2700),id='npc:0';
 const bought=groceryMem(b,id),used=consumedMem(b,id);
 assert.equal(bought.length,2);assert.deepEqual(bought.map(m=>m.day),[0,1]);
 assert.equal(used.length,6);assert.equal(b.profiles[id].pantry.stock.grain,1);
 assert.equal(1+bought.reduce((n,m)=>n+m.units.grain,0)-used.reduce((n,m)=>n+m.units.grain,0),b.profiles[id].pantry.stock.grain);
 assert.equal(reconcileEconomy(b,id).spentOre,14000);assert.ok(reconcileEconomy(b,id).ok);
});
test('9D-8 households with different opening stock do not share purchases or debit',()=>{
 const {c,profiles}=pantryFixture(2),a='npc:0',b='npc:1';
 profiles[b].pantryPolicy.openingStock.grain=5;
 const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.equal(groceryMem(t,a).length,1);assert.equal(groceryMem(t,b).length,0);
 assert.equal(t.profiles[a].pantry.stock.grain,1);assert.equal(t.profiles[b].pantry.stock.grain,2);
 assert.equal(reconcileEconomy(t,a).spentOre,7000);assert.equal(reconcileEconomy(t,b).spentOre,0);
 assert.ok(reconcileEconomy(t,a).ok&&reconcileEconomy(t,b).ok);
});
test('9D-8 oversized and unknown ingredient baskets fail closed',()=>{
 for(const basket of [{grain:7},{unknown:3}]){
  const {c,profiles}=pantryFixture(),id='npc:0';c.catalog.shop.groceryBasket.units=basket;
  const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
  assert.equal(groceryMem(t,id).length,0);assert.equal(t.profiles[id].pantry.stock.grain,0);
  assert.ok(reconcileEconomy(t,id).ok);
 }
});

function cookingFixture(count=1){
 const {c,profiles}=pantryFixture(count);
 for(const p of Object.values(profiles))p.cookingPolicy={synthetic:true,initialSkill:10,skillGain:2,shelfLifeMinutes:{grain:1440}};
 for(const e of Object.values(c.catalog))if(e.pantryRecipe)e.cookingRecipe={synthetic:true,id:e.dailyMeal.slot,minimumSkill:10};
 return {c,profiles,state:startPilot(c,profiles,{synthetic:true})};
}
const cookingMem=(s,id)=>s.calendar.agents[id].memory.filter(m=>m.kind==='cooking');
test('9D-9 completed home cooking improves skill and records repertoire without extra cost',()=>{
 const t=advancePilot(cookingFixture().state,1260),id='npc:0',c=t.profiles[id].cooking;
 assert.equal(c.skill,16);assert.deepEqual(c.recipes,{breakfast:1,lunch:1,dinner:1});
 assert.equal(cookingMem(t,id).length,3);assert.equal(c.lots.reduce((n,l)=>n+l.units,0),1);
 assert.equal(reconcileEconomy(t,id).spentOre,7000);assert.ok(reconcileEconomy(t,id).ok);
});
test('9D-9 expired opening portions are wasted once and cannot authorize a later meal',()=>{
 const {c,profiles}=cookingFixture(),id='npc:0';profiles[id].cookingPolicy.shelfLifeMinutes.grain=20;
 const s=startPilot(c,profiles,{synthetic:true}),t=advancePilot(s,390);
 assert.equal(t.profiles[id].pantry.stock.grain,0);assert.equal(t.profiles[id].cooking.wastedUnits,1);
 assert.equal(cookingMem(t,id).length,0);
 const u=advancePilot(JSON.parse(JSON.stringify(t)),400);
 assert.equal(u.calendar.agents[id].memory.filter(m=>m.kind==='food-waste').length,1);
});
test('9D-9 skill thresholds exclude advanced recipes until practice unlocks them',()=>{
 const {c,profiles}=cookingFixture();c.catalog['lunch-home'].cookingRecipe.minimumSkill=12;c.catalog['dinner-home'].cookingRecipe.minimumSkill=14;
 const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.deepEqual(cookingMem(t,'npc:0').map(m=>m.skillAfter),[12,14,16]);
 c.catalog['lunch-home'].cookingRecipe.minimumSkill=90;
 const u=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.ok(!cookingMem(u,'npc:0').some(m=>m.recipeId==='lunch'));
});
test('9D-9 108 individual cooking repertoires and ingredient balances reconcile',()=>{
 const t=advancePilot(cookingFixture(108).state,1260),ids=Object.keys(t.profiles);
 assert.equal(ids.flatMap(id=>cookingMem(t,id)).length,324);
 assert.ok(ids.every(id=>t.profiles[id].cooking.skill===16&&t.profiles[id].pantry.stock.grain===1&&reconcileEconomy(t,id).ok));
});
test('9D-9 cooking skill and stock survive reload, invalid inventory rejected',()=>{
 const s=cookingFixture().state,a=advancePilot(s,1260),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,375))),1260);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.profiles['npc:0'].cooking,b.profiles['npc:0'].cooking);
 const broken=cookingFixture().state;broken.profiles['npc:0'].cooking.lots[0].units=2;
 assert.throws(()=>advancePilot(broken,361));
});

test('9D-9 cooking skill is capped at 100 without losing repertoire history',()=>{
 const {c,profiles}=cookingFixture(),id='npc:0';profiles[id].cookingPolicy.initialSkill=99;
 const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.equal(t.profiles[id].cooking.skill,100);
 assert.equal(cookingMem(t,id).length,3);
 assert.ok(cookingMem(t,id).every(m=>m.skillAfter===100));
});
test('9D-9 expiry across day boundaries conserves purchased portions and does not debit cash twice',()=>{
 const {c,profiles}=cookingFixture(),id='npc:0';profiles[id].cookingPolicy.shelfLifeMinutes.grain=600;
 const s=startPilot(c,profiles,{synthetic:true}),a=advancePilot(s,1440),b=advancePilot(a,2700),p=b.profiles[id];
 const purchased=groceryMem(b,id).reduce((n,m)=>n+m.units.grain,0),consumed=consumedMem(b,id).reduce((n,m)=>n+m.units.grain,0);
 const wasted=b.calendar.agents[id].memory.filter(m=>m.kind==='food-waste').reduce((n,m)=>n+(m.units.grain??0),0);
 assert.ok(wasted>0);
 assert.equal(1+purchased-consumed-wasted,p.pantry.stock.grain);
 assert.equal(p.cooking.wastedUnits,wasted);
 assert.ok(reconcileEconomy(b,id).ok);
 const split=advancePilot(advancePilot(a,2000),2700);
 assert.deepEqual(split.profiles[id].cooking,p.cooking);
});
test('9D-9 cooking policy cannot introduce unknown or nonpositive shelf lives',()=>{
 const {c,profiles}=cookingFixture(),id='npc:0';
 for(const value of [{grain:0},{grain:100,unknown:10},{grain:-1},{}]){
  profiles[id].cookingPolicy.shelfLifeMinutes=value;
  assert.throws(()=>startPilot(c,profiles,{synthetic:true}));
 }
});

function hostedFixture(pairs=1){
 const places={},venues={},routes=[],agents={},profiles={},events=[];
 for(let i=0;i<pairs;i++){
  const host='host:'+i,guest='guest:'+i,home='home:'+i,guestHome='guest-home:'+i;
  for(const place of [home,guestHome]){places[place]={opening:[[0,168]]};venues[place]={capacity:2};}
  routes.push({id:'out:'+i,from:guestHome,to:home,mode:'walk',minutes:10,costOre:500},{id:'back:'+i,from:home,to:guestHome,mode:'walk',minutes:10,costOre:500});
  for(const [id,place] of [[host,home],[guest,guestHome]]){
   agents[id]={kind:'npc',placeId:place,homeId:place,balanceOre:50000,busyUntil:16,mobilityPolicy:{modes:['walk']}};
   profiles[id]={needs:{hunger:60,fatigue:0},interests:[],economyPolicy:{foodReserveOre:20000,aidDailyCapOre:0,rentOre:0,fixedOre:0},mealRhythm:{synthetic:true,enabled:true,maxHomeMealOre:5000,maxOutsideMealOre:15000,preferredTags:['grain'],avoidTags:[],preferredSettings:{dinner:'home'}},hostingPolicy:{synthetic:true,invitedGuestIds:id===host?[guest]:[],acceptedHostIds:id===guest?[host]:[],maxTravelOre:1000}};
  }
  profiles[host].pantryPolicy={synthetic:true,openingStock:{grain:3},maxUnits:6,reorderUnits:0,maxTripOre:7000,dailyBudgetOre:7000};
  profiles[host].cookingPolicy={synthetic:true,initialSkill:10,skillGain:2,shelfLifeMinutes:{grain:1440}};
  events.push({id:'hosted:'+i,kind:'hosted-dinner',placeId:home,durationMinutes:40,priceOre:0,relief:60,hostedDinner:{synthetic:true,hostId:host,guestIds:[guest],foodTags:['grain'],portionUnits:{grain:1},recipe:{synthetic:true,id:'shared-dinner',minimumSkill:10}}});
 }
 const c=buildCalendar({city:{version:1,places,routes},hour:16,agents,venues},events);
 return {c,profiles,state:startPilot(c,profiles,{synthetic:true})};
}
const hostedMem=(s,id)=>s.calendar.agents[id].memory.filter(m=>m.kind==='hosted-dinner');
test('9D-10 host cooks two portions, guest pays only round trip and both remember dinner',()=>{
 const t=advancePilot(hostedFixture().state,1080),a='host:0',b='guest:0';
 assert.equal(t.profiles[a].pantry.stock.grain,1);assert.equal(t.profiles[a].cooking.skill,12);
 assert.equal(hostedMem(t,a)[0].role,'host');assert.equal(hostedMem(t,b)[0].role,'guest');
 assert.equal(t.profiles[a].needs.hunger,t.profiles[b].needs.hunger);
 assert.equal(dailyMeals(t,a).length,1);assert.equal(dailyMeals(t,b).length,1);
 assert.equal(reconcileEconomy(t,a).spentOre,0);assert.equal(reconcileEconomy(t,b).spentOre,1000);
 assert.ok(reconcileEconomy(t,a).ok&&reconcileEconomy(t,b).ok);
 assert.equal(t.calendar.agents[b].placeId,'guest-home:0');
});
test('9D-10 explicit refusal, avoidance, insufficient stock, route and reserve block dinner atomically',()=>{
 for(const change of [(c,p)=>p['guest:0'].hostingPolicy.acceptedHostIds=[],(c,p)=>p['guest:0'].mealRhythm.avoidTags=['grain'],(c,p)=>p['host:0'].pantryPolicy.openingStock.grain=1,(c,p)=>c.routes.pop(),(c,p)=>c.agents['guest:0'].balanceOre=20000,(c,p)=>p['host:0'].hostingPolicy.invitedGuestIds=[]]){
  const {c,profiles}=hostedFixture();change(c,profiles);const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1080);
  assert.equal(t.calendar.bookings.length,0);assert.equal(hostedMem(t,'host:0').length,0);assert.equal(reconcileEconomy(t,'guest:0').spentOre,0);
 }
});
test('9D-10 mid-dinner reload conserves inventory, memories and expense without a second dinner',()=>{
 const s=hostedFixture().state,partial=advancePilot(s,990),a=advancePilot(s,1260),b=advancePilot(JSON.parse(JSON.stringify(partial)),1260);
 assert.equal(partial.profiles['host:0'].pantry.stock.grain,3);
 assert.equal(hostedMem(partial,'guest:0').length,0);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.profiles['host:0'].cooking,b.profiles['host:0'].cooking);assert.deepEqual(a.economy,b.economy);
 assert.equal(hostedMem(b,'guest:0').length,1);assert.equal(b.calendar.bookings.length,1);
});
test('9D-10 54 separate host households and 54 guests settle all 108 accounts',()=>{
 const t=advancePilot(hostedFixture(54).state,1080),ids=Object.keys(t.profiles);
 assert.equal(t.calendar.bookings.length,54);assert.equal(ids.flatMap(id=>hostedMem(t,id)).length,108);
 assert.ok(ids.filter(id=>id.startsWith('host:')).every(id=>t.profiles[id].pantry.stock.grain===1&&t.profiles[id].cooking.skill===12));
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
 assert.equal(ids.reduce((n,id)=>n+reconcileEconomy(t,id).spentOre,0),54000);
});

test('9D-10 four-person dinner consumes four portions at the host only and respects room capacity',()=>{
 const {c,profiles}=hostedFixture(),host='host:0',home='home:0',e=c.catalog['hosted:0'];
 for(let i=1;i<=2;i++){
  const id='extra:'+i,place='extra-home:'+i;
  c.places[place]={opening:[[0,10080]],capacity:1};
  c.agents[id]={...c.agents['guest:0'],placeId:place,homeId:place,memory:[]};
  profiles[id]=JSON.parse(JSON.stringify(profiles['guest:0']));
  e.hostedDinner.guestIds.push(id);profiles[host].hostingPolicy.invitedGuestIds.push(id);
  c.routes.push({id:'extra-out:'+i,from:place,to:home,mode:'walk',minutes:10,costOre:500},{id:'extra-back:'+i,from:home,to:place,mode:'walk',minutes:10,costOre:500});
 }
 profiles[host].pantryPolicy.openingStock.grain=5;c.places[home].capacity=4;
 const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1080);
 assert.equal(t.calendar.bookings[0].members.length,4);
 assert.equal(t.profiles[host].pantry.stock.grain,1);
 assert.equal(consumedMem(t,host)[0].units.grain,4);
 assert.ok(Object.keys(t.profiles).every(id=>hostedMem(t,id).length===1&&reconcileEconomy(t,id).ok));
 c.places[home].capacity=3;
 const u=advancePilot(startPilot(c,profiles,{synthetic:true}),1080);
 assert.equal(u.calendar.bookings.length,0);assert.equal(u.profiles[host].pantry.stock.grain,5);
});
test('9D-10 hosted dinner occupies the regular daily dinner slot for both participants',()=>{
 const {c,profiles}=hostedFixture();
 c.catalog['guest-ordinary']={id:'guest-ordinary',kind:'meal',placeId:'guest-home:0',durationMinutes:30,priceOre:3000,relief:50,dailyMeal:{synthetic:true,slot:'dinner',setting:'home',foodTags:['grain']}};
 c.catalog['host-ordinary']={id:'host-ordinary',kind:'meal',placeId:'home:0',durationMinutes:30,priceOre:0,relief:50,dailyMeal:{synthetic:true,slot:'dinner',setting:'home',foodTags:['grain']},pantryRecipe:{synthetic:true,units:{grain:1}},cookingRecipe:{synthetic:true,id:'ordinary-dinner',minimumSkill:10}};
 const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.equal(t.calendar.bookings.length,1);
 assert.ok(Object.keys(t.profiles).every(id=>dailyMeals(t,id).length===1));
});
test('9D-10 expiry before shared dinner completion and a blocked participant prevent the invitation',()=>{
 const {c,profiles}=hostedFixture(),host='host:0',guest='guest:0';
 profiles[host].cookingPolicy.shelfLifeMinutes.grain=40;
 const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1080);
 assert.equal(t.calendar.bookings.length,0);assert.equal(t.profiles[host].cooking.wastedUnits,3);
 profiles[host].cookingPolicy.shelfLifeMinutes.grain=1440;
 profiles[guest].socialPolicy={enabled:true,initiative:0,openness:0,threshold:1,receptivity:0,blockedIds:[host]};
 const u=advancePilot(startPilot(c,profiles,{synthetic:true}),1080);
 assert.equal(u.calendar.bookings.length,0);assert.equal(u.profiles[host].pantry.stock.grain,3);
});

function spontaneousFixture(pairs=1){
 const {c,profiles}=hostedFixture(pairs);
 for(const [id,p] of Object.entries(profiles)){
  p.hostingPolicy.invitedGuestIds=[];p.hostingPolicy.acceptedHostIds=[];
  p.hostingPolicy.autonomous={synthetic:true,minTrust:.05,initiative:1,willingness:1};
  p.socialPolicy={enabled:true,initiative:0,openness:0,threshold:1,receptivity:1,blockedIds:[]};
  p.interests=['food'];
 }
 for(const e of Object.values(c.catalog)){e.kind='hosted-dinner-template';delete e.hostedDinner.guestIds;}
 const s=startPilot(c,profiles,{synthetic:true});
 // Authored prior acquaintance evidence, not a claim that the earlier encounter was simulated here.
 for(let i=0;i<pairs;i++)for(const [a,b] of [['host:'+i,'guest:'+i],['guest:'+i,'host:'+i]])s.social.edges[JSON.stringify([a,b])]={from:a,to:b,events:[{id:'prior:'+i,minute:0,step:.08}]};
 return s;
}
test('9D-11 spontaneous home dinner selects a mutually familiar willing guest and learns only after completion',()=>{
 const s=spontaneousFixture(),a='host:0',b='guest:0',p=advancePilot(s,990);
 assert.equal(p.calendar.bookings.length,1);assert.equal(hostedMem(p,a).length,0);assert.equal(relationship(p,a,b).trust,.08);
 const t=advancePilot(p,1080);
 assert.equal(hostedMem(t,b).length,1);assert.equal(relationship(t,a,b).encounters,2);
 assert.equal(relationship(t,b,a).trust,.08); // prior meeting and dinner same simulation day
 assert.equal(t.calendar.bookings.length,1);assert.ok(reconcileEconomy(t,a).ok&&reconcileEconomy(t,b).ok);
});
test('9D-11 unknown or unwilling guests and absent shared interests are never automatically invited',()=>{
 for(const mutate of [s=>s.social.edges={},s=>s.profiles['guest:0'].hostingPolicy.autonomous.willingness=0,s=>s.profiles['guest:0'].interests=['film'],s=>s.profiles['guest:0'].socialPolicy.blockedIds=['host:0'],s=>delete s.profiles['guest:0'].hostingPolicy.autonomous]){
  const s=spontaneousFixture();mutate(s);const t=advancePilot(s,1080);
  assert.equal(t.calendar.bookings.length,0);assert.equal(Object.values(t.calendar.catalog).length,1);
 }
});
test('9D-11 spontaneous dinner reload preserves generated event and directional encounter once',()=>{
 const s=spontaneousFixture(),a=advancePilot(s,1080),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,990))),1080);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.social,b.social);
 assert.equal(relationship(b,'host:0','guest:0').encounters,2);
 assert.equal(Object.values(b.calendar.catalog).filter(e=>e.hostedDinner?.autonomousGenerated).length,1);
});
test('9D-11 54 familiar pairs autonomously share dinner and reconcile 108 personal accounts',()=>{
 const t=advancePilot(spontaneousFixture(54),1080),ids=Object.keys(t.profiles);
 assert.equal(t.calendar.bookings.length,54);assert.equal(ids.flatMap(id=>hostedMem(t,id)).length,108);
 assert.equal(Object.values(t.social.edges).filter(e=>e.events.length===2).length,108);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
});

test('9D-11 trust grows after a shared dinner on a different day but not before completion',()=>{
 const seed=spontaneousFixture(),a='host:0',b='guest:0';
 const s=startPilot({...seed.calendar,minute:2400},seed.profiles,{synthetic:true});
 s.social.edges=JSON.parse(JSON.stringify(seed.social.edges));
 const partial=advancePilot(s,2430);
 assert.equal(relationship(partial,a,b).trust,.08);
 const completed=advancePilot(partial,2520);
 for(const [x,y] of [[a,b],[b,a]]){
  assert.ok(Math.abs(relationship(completed,x,y).trust-.16)<1e-9);
  assert.equal(relationship(completed,x,y).days,2);
 }
});
test('9D-11 bilateral acquaintance is required; recent dinners inhibit repetition',()=>{
 const s=spontaneousFixture();
 delete s.social.edges[JSON.stringify(['guest:0','host:0'])];
 assert.equal(advancePilot(s,1080).calendar.bookings.length,0);
 const seed=spontaneousFixture(),host='host:0';
 seed.profiles[host].pantryPolicy.openingStock.grain=6;
 seed.profiles[host].cookingPolicy.shelfLifeMinutes.grain=10080;
 const fresh=startPilot(seed.calendar,seed.profiles,{synthetic:true});fresh.social.edges=seed.social.edges;
 const day0=advancePilot(fresh,1440),day1=advancePilot(day0,2700);
 assert.equal(hostedMem(day1,host).length,1);
 assert.equal(day1.profiles[host].pantry.stock.grain,4);
 const midnight=advancePilot(day1,2880);
 // Isolate invitation cooldown from fatigue in this test-only setup.
 for(const p of Object.values(midnight.profiles))p.needs.fatigue=0;
 const day2=advancePilot(midnight,4140);
 assert.equal(hostedMem(day2,host).length,2);
 assert.equal(day2.profiles[host].pantry.stock.grain,2);
 assert.ok(reconcileEconomy(day2,host).ok);
});

function traditionFixture(pairs=1){
 const seed=spontaneousFixture(pairs),s=startPilot({...seed.calendar,minute:18*1440+960},seed.profiles,{synthetic:true});
 for(const p of Object.values(s.profiles))p.hostingPolicy.autonomous.weeklyTraditions=true;
 for(let i=0;i<pairs;i++){
  const a='host:'+i,b='guest:'+i,place='home:'+i;
  for(const [x,y] of [[a,b],[b,a]])s.social.edges[JSON.stringify([x,y])]={from:x,to:y,events:[{id:'prior:'+i,minute:11*1440,step:.08}]};
  for(const day of [4,11])for(const [id,other,role] of [[a,b,'host'],[b,a,'guest']])s.calendar.agents[id].memory.push({eventId:JSON.stringify(['fixture-dinner',day,id]),kind:'hosted-dinner',role,hostId:a,participants:[other],recipeId:'shared-dinner',placeId:place,minute:day*1440+1010,priceOre:0,outcome:'completed'});
 }
 return s;
}
test('9D-12 matching completed dinners on two consecutive Fridays derive a due weekly custom',()=>{
 const s=traditionFixture(),a='host:0',b='guest:0',now=s.calendar.minute;
 const before=JSON.stringify(s),r=weeklyDinnerTraditions(s,a);
 assert.equal(r.length,1);assert.equal(r[0].weekday,4);assert.equal(r[0].partnerId,b);assert.equal(r[0].completedWeeks,2);assert.equal(r[0].due,true);
 assert.equal(JSON.stringify(s),before);
 const t=advancePilot(s,now+120);
 assert.equal(t.calendar.bookings.length,1);assert.equal(hostedMem(t,a).at(-1).traditionWeekday,4);assert.equal(hostedMem(t,b).at(-1).traditionWeekday,4);
 assert.equal(weeklyDinnerTraditions(t,a)[0].completedWeeks,3);assert.equal(weeklyDinnerTraditions(t,a)[0].due,false);
 assert.ok(reconcileEconomy(t,a).ok&&reconcileEconomy(t,b).ok);
});
test('9D-12 duplicate, unilateral, future or mismatched memories cannot invent a custom',()=>{
 for(const change of [s=>s.calendar.agents['guest:0'].memory.pop(),s=>{s.calendar.agents['host:0'].memory[1].minute=s.calendar.minute+1;},s=>{s.calendar.agents['guest:0'].memory[1].recipeId='other';},s=>{for(const id of ['host:0','guest:0'])s.calendar.agents[id].memory[1].minute=s.calendar.agents[id].memory[0].minute;}]){
  const s=traditionFixture();change(s);assert.equal(weeklyDinnerTraditions(s,'host:0').length,0);
 }
});
test('9D-12 a tradition does not override current willingness or valid food inventory',()=>{
 for(const change of [s=>s.profiles['guest:0'].hostingPolicy.autonomous.willingness=0,s=>s.profiles['guest:0'].mealRhythm.avoidTags=['grain'],s=>s.profiles['guest:0'].socialPolicy.blockedIds=['host:0']]){
  const s=traditionFixture();change(s);const t=advancePilot(s,s.calendar.minute+120);
  assert.equal(t.calendar.bookings.length,0);assert.equal(weeklyDinnerTraditions(t,'host:0')[0].due,true);
  assert.equal(t.profiles['host:0'].pantry.stock.grain,3);
 }
});
test('9D-12 only bilateral tradition opt-in labels a recurring invitation; reload is exact',()=>{
 const s=traditionFixture(),n=s.calendar.minute,a=advancePilot(s,n+120),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,n+30))),n+120);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.social,b.social);
 const c=traditionFixture();delete c.profiles['guest:0'].hostingPolicy.autonomous.weeklyTraditions;
 const t=advancePilot(c,n+120);assert.equal(t.calendar.bookings.length,1);assert.equal(hostedMem(t,'host:0').at(-1).traditionWeekday,undefined);
});
test('9D-12 54 weekly customs yield 108 completed recurring-dinner memories and reconciled accounts',()=>{
 const s=traditionFixture(54),t=advancePilot(s,s.calendar.minute+120),ids=Object.keys(t.profiles);
 assert.equal(t.calendar.bookings.length,54);
 assert.equal(ids.flatMap(id=>hostedMem(t,id)).filter(m=>m.traditionWeekday===4).length,108);
 assert.ok(ids.every(id=>weeklyDinnerTraditions(t,id)[0].completedWeeks===3&&reconcileEconomy(t,id).ok));
});

function competingGuest(s){
 const host='host:0',guest='guest:0',other='alternate:0',place='alternate-home:0';
 s.calendar.places[place]={opening:[[0,10080]],capacity:1};
 s.calendar.agents[other]={...s.calendar.agents[guest],homeId:place,placeId:place,memory:[]};
 s.profiles[other]=JSON.parse(JSON.stringify(s.profiles[guest]));
 s.economy.accounts[other]=JSON.parse(JSON.stringify(s.economy.accounts[guest]));
 s.calendar.routes.push({id:'alternate-out',from:place,to:'home:0',mode:'walk',minutes:10,costOre:500},{id:'alternate-back',from:'home:0',to:place,mode:'walk',minutes:10,costOre:500});
 for(const [a,b] of [[host,other],[other,host]])s.social.edges[JSON.stringify([a,b])]={from:a,to:b,events:[{id:'alternate-prior',minute:s.calendar.minute-1440,step:.5}]};
 return other;
}
test('9D-12 due bilateral weekly custom takes precedence over a stronger alternate acquaintance',()=>{
 const s=traditionFixture(),other=competingGuest(s),n=s.calendar.minute;
 assert.ok(relationship(s,'host:0',other).trust>relationship(s,'host:0','guest:0').trust);
 const t=advancePilot(s,n+120);
 assert.ok(t.calendar.bookings[0].members.includes('guest:0'));
 assert.ok(!t.calendar.bookings[0].members.includes(other));
 assert.equal(hostedMem(t,'host:0').at(-1).traditionWeekday,4);
 const u=traditionFixture(),alt=competingGuest(u);
 delete u.profiles['guest:0'].hostingPolicy.autonomous.weeklyTraditions;
 const v=advancePilot(u,n+120);
 assert.ok(v.calendar.bookings[0].members.includes(alt));
});
test('9D-12 stale weekly memories expire without creating a future commitment',()=>{
 const s=traditionFixture();
 for(const a of Object.values(s.calendar.agents))for(const m of a.memory)m.minute-=35*1440;
 assert.equal(weeklyDinnerTraditions(s,'host:0').length,0);
 assert.equal(s.calendar.bookings.length,0);
});
test('9D-11 reciprocal hosting history wins over trust alone when no tradition is due',()=>{
 const s=traditionFixture(),alt=competingGuest(s),host='host:0',guest='guest:0';
 for(const p of Object.values(s.profiles))delete p.hostingPolicy.autonomous.weeklyTraditions;
 s.calendar.agents[host].memory=[{eventId:'reciprocal-host',kind:'hosted-dinner',role:'guest',hostId:guest,participants:[guest],recipeId:'shared-dinner',placeId:'guest-home:0',minute:s.calendar.minute-7*1440,outcome:'completed'}];
 s.calendar.agents[guest].memory=[{eventId:'reciprocal-guest',kind:'hosted-dinner',role:'host',hostId:guest,participants:[host],recipeId:'shared-dinner',placeId:'guest-home:0',minute:s.calendar.minute-7*1440,outcome:'completed'}];
 const t=advancePilot(s,s.calendar.minute+120);
 assert.ok(t.calendar.bookings[0].members.includes(guest));
 assert.ok(!t.calendar.bookings[0].members.includes(alt));
});

test('9D-13 weekly view counts grocery debits once and prepaid meals at zero cash cost',()=>{
 const t=advancePilot(pantryFixture().state,1260),before=JSON.stringify(t),r=gastronomicWeek(t,'npc:0',{weeklyBudgetOre:20000});
 assert.equal(r.days.length,7);assert.equal(r.totals.completedMeals,3);assert.equal(r.totals.completedShopping,1);
 assert.equal(r.totals.spentOre,7000);assert.equal(r.totals.foodOre,6000);assert.equal(r.totals.transportOre,1000);
 assert.equal(r.budget.remainingOre,13000);assert.equal(r.budget.currentBalanceOre,43000);assert.equal(r.pantry.grain,1);
 assert.deepEqual(r.days[0].mealWindows.map(m=>m.status),['completed','completed','completed']);
 assert.ok(r.days.slice(1).every(d=>d.activities.length===0&&d.mealWindows.every(m=>m.status==='possible')));
 assert.equal(JSON.stringify(t),before);assert.equal(reconcileEconomy(t,'npc:0').spentOre,r.totals.spentOre);
});
test('9D-13 active and reserved legs distinguish paid from committed funds during a grocery trip',()=>{
 const t=advancePilot(pantryFixture().state,495),r=gastronomicWeek(t,'npc:0',{weeklyBudgetOre:10000});
 assert.equal(r.totals.spentOre,6500);assert.equal(r.totals.reservedOre,500);assert.equal(r.budget.remainingOre,3000);
 assert.equal(r.totals.completedShopping,0);assert.equal(r.days[0].activities.find(a=>a.kind==='grocery').status,'active');
 assert.equal(r.budget.allPendingOre,500);assert.equal(r.budget.uncommittedBalanceOre,43000);
 const u=advancePilot(t,1260),v=gastronomicWeek(u,'npc:0');
 assert.equal(v.totals.spentOre,7000);assert.equal(v.totals.reservedOre,0);assert.equal(v.budget.remainingOre,null);
});
test('9D-13 hosted meals appear once for each actor with only personal transport charged',()=>{
 const t=advancePilot(hostedFixture().state,1080);
 const a=gastronomicWeek(t,'host:0'),b=gastronomicWeek(t,'guest:0');
 assert.equal(a.totals.completedMeals,1);assert.equal(b.totals.completedMeals,1);
 assert.equal(a.totals.spentOre,0);assert.equal(b.totals.spentOre,1000);
 assert.equal(a.days[0].activities[0].setting,'home');assert.equal(b.days[0].activities[0].setting,'guest-home');
 assert.deepEqual(b.days[0].activities[0].participants,['host:0']);
});
test('9D-13 customary Friday remains possible until a real calendar reservation exists',()=>{
 const s=traditionFixture(),id='host:0',n=s.calendar.minute;
 const r=gastronomicWeek(s,id),d=r.days[4].mealWindows.find(m=>m.slot==='dinner');
 assert.equal(d.status,'possible');assert.equal(d.traditions[0].status,'possible-not-reserved');assert.equal(r.days[4].activities.length,0);
 const p=advancePilot(s,n+1),q=gastronomicWeek(p,id);
 assert.equal(q.days[4].mealWindows.find(m=>m.slot==='dinner').status,'reserved');
 const t=advancePilot(p,n+120),v=gastronomicWeek(t,id);
 assert.equal(v.days[4].mealWindows.find(m=>m.slot==='dinner').status,'completed');
});
test('9D-13 108 weekly household projections reconcile without sharing balances',()=>{
 const t=advancePilot(pantryFixture(108).state,1260),ids=Object.keys(t.profiles),rows=ids.map(id=>gastronomicWeek(t,id));
 assert.equal(rows.reduce((n,r)=>n+r.totals.spentOre,0),756000);
 assert.equal(rows.reduce((n,r)=>n+r.totals.completedMeals,0),324);
 assert.equal(rows.reduce((n,r)=>n+r.totals.completedShopping,0),108);
 assert.ok(rows.every(r=>r.totals.spentOre===reconcileEconomy(t,r.actorId).spentOre&&r.days.length===7));
});
test('9D-13 invalid actor, week, budget and compacted history fail closed',()=>{
 const s=pantryFixture().state;
 assert.throws(()=>gastronomicWeek(s,'unknown'));
 assert.throws(()=>gastronomicWeek(s,'npc:0',{week:-1}));
 assert.throws(()=>gastronomicWeek(s,'npc:0',{weeklyBudgetOre:-1}));
 s.calendar.archive={throughMinute:360};
 assert.throws(()=>gastronomicWeek(s,'npc:0'));
 assert.equal(gastronomicWeek(s,'npc:0',{week:1}).totals.spentOre,0);
});

test('9D-13 seven continuous simulation days conserve food and weekly spending',()=>{
 let s=pantryFixture().state;
 for(let day=1;day<=6;day++)s=advancePilot(s,day*1440);
 s=advancePilot(s,6*1440+1260);
 const r=gastronomicWeek(s,'npc:0',{weeklyBudgetOre:50000});
 assert.equal(r.totals.completedMeals,21);assert.equal(r.totals.completedShopping,7);
 assert.equal(r.totals.spentOre,49000);assert.equal(r.totals.foodOre,42000);assert.equal(r.totals.transportOre,7000);
 assert.equal(r.budget.remainingOre,1000);assert.equal(r.budget.currentBalanceOre,1000);
 assert.equal(r.pantry.grain,1);assert.ok(r.days.every(d=>d.completedMeals===3&&d.completedShopping===1));
 assert.ok(reconcileEconomy(s,'npc:0').ok);
});
test('9D-13 work appears on the week plan without charging wages or inventing a lunch',()=>{
 const {c,profiles}=rhythmFixture(1);
 c.catalog.work={id:'work',kind:'work',placeId:'home',durationMinutes:120,priceOre:0};
 profiles['npc:0'].economyPolicy.work={eventId:'work',weekdays:[0],startMinute:600,endMinute:960,wageOrePerHour:20000};
 const s=advancePilot(startPilot(c,profiles,{synthetic:true}),1260),r=gastronomicWeek(s,'npc:0');
 assert.equal(r.days[0].activities.filter(a=>a.kind==='work').length,3);
 assert.equal(r.days[0].mealWindows.find(m=>m.slot==='lunch').status,'elapsed-unfilled');
 assert.equal(r.totals.completedMeals,2);assert.equal(r.totals.spentOre,6000);
 assert.equal(reconcileEconomy(s,'npc:0').earnedOre,120000);
});
test('9D-13 cancelled meal is absent, pending nonfood commitments affect only cash headroom',()=>{
 const s=rhythmFixture(1).state,id='npc:0';
 s.calendar.catalog.study={id:'study',kind:'study',placeId:'home',durationMinutes:60,priceOre:7000};
 let r=reserve(s.calendar,{bookingId:'future-study',eventId:'study',start:900,members:[id],accepted:[id]});
 assert.ok(r.ok);s.calendar=r.world;
 r=reserve(s.calendar,{bookingId:'cancelled-dinner',eventId:'dinner-home',start:1020,members:[id],accepted:[id]});
 assert.ok(r.ok);s.calendar=cancel(r.world,'cancelled-dinner').world;
 const w=gastronomicWeek(s,id,{weeklyBudgetOre:10000});
 assert.equal(w.totals.reservedOre,0);assert.equal(w.budget.allPendingOre,7000);assert.equal(w.budget.uncommittedBalanceOre,43000);
 assert.equal(w.days[0].mealWindows.find(m=>m.slot==='dinner').status,'possible');
 assert.ok(w.days[0].activities.every(a=>a.bookingId!=='cancelled-dinner'));
});

test('9D-14 weekly ceiling limits new grocery costs while already paid pantry meals remain free',()=>{
 const {c,profiles}=pantryFixture(),id='npc:0';profiles[id].mealRhythm.weeklyBudgetOre=7000;
 let s=startPilot(c,profiles,{synthetic:true});s=advancePilot(s,1440);s=advancePilot(s,2700);
 const r=gastronomicWeek(s,id);
 assert.equal(r.totals.spentOre,7000);assert.equal(r.budget.remainingOre,0);assert.equal(r.totals.completedMeals,4);
 assert.equal(groceryMem(s,id).length,1);assert.equal(s.profiles[id].pantry.stock.grain,0);
 assert.ok(reconcileEconomy(s,id).ok);
});
test('9D-14 pending food commitments count toward weekly ceiling; cancellation releases them',()=>{
 const {c,profiles}=rhythmFixture(1),id='npc:0';profiles[id].mealRhythm.weeklyBudgetOre=3000;
 const s=startPilot(c,profiles,{synthetic:true}),req={eventId:'breakfast-home',start:480,members:[id],accepted:[id]};
 const a=reserve(s.calendar,{...req,bookingId:'first'});assert.ok(a.ok);
 const b=reserve(a.world,{...req,bookingId:'second',eventId:'lunch-home',start:720});
 assert.equal(b.ok,false);assert.equal(b.reason,'weekly-food-budget');
 const released=cancel(a.world,'first');assert.ok(released.ok);
 assert.ok(reserve(released.world,{...req,bookingId:'second',eventId:'lunch-home',start:720}).ok);
});
test('9D-14 a new simulation week resets food ceiling but preserves old cash debits',()=>{
 const {c,profiles}=rhythmFixture(1),id='npc:0';profiles[id].mealRhythm.weeklyBudgetOre=3000;
 const s=startPilot(c,profiles,{synthetic:true}),a=reserve(s.calendar,{bookingId:'week0',eventId:'breakfast-home',start:480,members:[id],accepted:[id]});
 assert.ok(a.ok);
 const b=reserve(a.world,{bookingId:'week1',eventId:'breakfast-home',start:10080+480,members:[id],accepted:[id]});assert.ok(b.ok);
 assert.equal(gastronomicWeek({...s,calendar:b.world},id,{week:0}).totals.reservedOre,3000);
 assert.equal(gastronomicWeek({...s,calendar:b.world},id,{week:1}).totals.reservedOre,3000);
});
test('9D-14 culture meal individual dish price is included in weekly food cap',()=>{
 const {c,profiles}=rhythmFixture(1),id='npc:0';profiles[id].mealRhythm.weeklyBudgetOre=5000;
 c.catalog['show-meal']={id:'show-meal',kind:'culture-meal',placeId:'home',durationMinutes:30,priceOre:0,relief:40,syntheticAdmission:true,syntheticExactPrice:true,syntheticMenu:[{id:'dish',name:'Test dish',priceOre:6000,syntheticExactPrice:true}]};
 const s=startPilot(c,profiles,{synthetic:true});
 const a=reserve(s.calendar,{bookingId:'culture-meal',eventId:'show-meal',start:480,members:[id],accepted:[id],dishChoices:{[id]:'dish'}});
 assert.equal(a.ok,false);assert.equal(a.reason,'weekly-food-budget');
});
test('9D-14 weekend cafe preference and Sunday-only lunch option do not affect weekdays',()=>{
 const {c,profiles}=rhythmFixture(1),id='npc:0';
 profiles[id].mealRhythm.weekendPreferredSettings={lunch:'cafe'};
 c.catalog['lunch-cafe'].dailyMeal.weekdays=[6];
 const weekday=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 assert.equal(dailyMeals(weekday,id).find(m=>m.slot==='lunch').setting,'home');
 const saturday=advancePilot(startPilot({...c,minute:5*1440+360},profiles,{synthetic:true}),5*1440+1260);
 assert.equal(dailyMeals(saturday,id).find(m=>m.slot==='lunch').setting,'home');
 const sunday=advancePilot(startPilot({...c,minute:6*1440+360},profiles,{synthetic:true}),6*1440+1260);
 assert.equal(dailyMeals(sunday,id).find(m=>m.slot==='lunch').setting,'cafe');
 assert.equal(gastronomicWeek(sunday,id).days[6].mealWindows.find(m=>m.slot==='lunch').preferredSetting,'cafe');
});
test('9D-14 household food cap blocks guest transport atomically and does not change host stock',()=>{
 const {c,profiles}=hostedFixture();profiles['guest:0'].mealRhythm.weeklyBudgetOre=999;
 const s=advancePilot(startPilot(c,profiles,{synthetic:true}),1080);
 assert.equal(s.calendar.bookings.length,0);assert.equal(s.profiles['host:0'].pantry.stock.grain,3);
});
test('9D-14 compacted midweek history fails closed for positive food costs but allows zero cost meals',()=>{
 const {c,profiles}=pantryFixture(),id='npc:0';profiles[id].mealRhythm.weeklyBudgetOre=7000;
 const s=startPilot(c,profiles,{synthetic:true});s.calendar.archive={throughMinute:360,bookingIds:[]};
 const a=reserve(s.calendar,{bookingId:'paid',eventId:'lunch-cafe',start:720,members:[id],accepted:[id],travel:{[id]:{outRoute:'out',returnRoute:'back'}}});
 assert.equal(a.ok,false);assert.equal(a.reason,'weekly-food-budget');
 const b=reserve(s.calendar,{bookingId:'free',eventId:'breakfast-home',start:480,members:[id],accepted:[id]});assert.ok(b.ok);
});

test('9D-14 108 distinct food ceilings produce separate consumption and cash balances',()=>{
 const {c,profiles}=pantryFixture(108),ids=Object.keys(profiles);
 for(let i=0;i<ids.length;i++)profiles[ids[i]].mealRhythm.weeklyBudgetOre=i%2?7000:0;
 const s=advancePilot(startPilot(c,profiles,{synthetic:true}),1260);
 const rows=ids.map(id=>gastronomicWeek(s,id));
 assert.equal(rows.reduce((n,r)=>n+r.totals.spentOre,0),378000);
 assert.equal(rows.reduce((n,r)=>n+r.totals.completedShopping,0),54);
 assert.equal(rows.reduce((n,r)=>n+r.totals.completedMeals,0),216);
 assert.ok(rows.every(r=>r.budget.remainingOre===0&&reconcileEconomy(s,r.actorId).ok));
});
test('9D-14 nonfood reservations remain subject to ordinary cash rules, not the food cap',()=>{
 const {c,profiles}=rhythmFixture(1),id='npc:0';profiles[id].mealRhythm.weeklyBudgetOre=0;
 c.catalog.study={id:'study',kind:'study',placeId:'home',durationMinutes:60,priceOre:7000};
 const s=startPilot(c,profiles,{synthetic:true});
 const r=reserve(s.calendar,{bookingId:'study',eventId:'study',start:480,members:[id],accepted:[id]});assert.ok(r.ok);
 assert.equal(gastronomicWeek({...s,calendar:r.world},id).totals.reservedOre,0);
 assert.equal(gastronomicWeek({...s,calendar:r.world},id).budget.allPendingOre,7000);
});
test('9D-14 lowering a configured limit preserves existing commitments and rejects new paid food reservations',()=>{
 const {c,profiles}=rhythmFixture(1),id='npc:0';profiles[id].mealRhythm.weeklyBudgetOre=6000;
 let s=startPilot(c,profiles,{synthetic:true});
 const a=reserve(s.calendar,{bookingId:'prior',eventId:'breakfast-home',start:480,members:[id],accepted:[id]});
 assert.ok(a.ok);s.calendar=a.world;s.profiles[id].mealRhythm.weeklyBudgetOre=1000;
 s=advancePilot(s,481);
 assert.equal(s.calendar.bookings.find(b=>b.id==='prior').status,'in-progress');
 assert.equal(gastronomicWeek(s,id).budget.remainingOre,-2000);
 const b=reserve(s.calendar,{bookingId:'new',eventId:'lunch-home',start:720,members:[id],accepted:[id]});
 assert.equal(b.ok,false);assert.equal(b.reason,'weekly-food-budget');
});

function workLunchFixture(count=1){
 const {c,profiles}=rhythmFixture(count);
 c.routes.push({id:'office-out',from:'home',to:'office',mode:'walk',minutes:10,costOre:0},{id:'office-back',from:'office',to:'home',mode:'walk',minutes:10,costOre:0});
 c.catalog.work={id:'work',kind:'work',placeId:'office',durationMinutes:120,priceOre:0};
 c.catalog['office-lunch']={id:'office-lunch',kind:'meal',placeId:'office',durationMinutes:30,priceOre:4000,relief:50,dailyMeal:{synthetic:true,slot:'lunch',setting:'workplace',foodTags:['grain'],weekdays:[0,1,2,3,4]}};
 for(const p of Object.values(profiles)){
  p.mealRhythm.workplaceId='office';p.mealRhythm.preferredSettings.lunch='workplace';
  p.economyPolicy.work={eventId:'work',weekdays:[0,1,2,3,4],startMinute:600,endMinute:960,wageOrePerHour:20000,lunchBreak:{synthetic:true,startMinute:750,endMinute:780}};
 }
 return {c,profiles,state:startPilot(c,profiles,{synthetic:true})};
}
test('9D-15 real unpaid workplace lunch between two work segments with no intervening commute',()=>{
 const t=advancePilot(workLunchFixture().state,1260),id='npc:0',r=gastronomicWeek(t,id);
 const lunch=r.days[0].activities.find(e=>e.eventId==='office-lunch');
 assert.equal(lunch.start,750);assert.equal(lunch.end,780);assert.equal(lunch.setting,'workplace');
 assert.equal(r.days[0].mealWindows.find(m=>m.slot==='lunch').status,'completed');
 const mid=r.days[0].activities.filter(e=>e.kind==='work'&&e.start>=720&&e.end<=840);
 assert.deepEqual(mid.map(e=>[e.start,e.end]),[[730,750],[780,830]]);
 assert.equal(t.calendar.legs.filter(l=>l.actorId===id&&l.type!=='event'&&l.start>=730&&l.end<=830).length,0);
 assert.equal(reconcileEconomy(t,id).workMinutes,270);assert.equal(reconcileEconomy(t,id).earnedOre,89998);assert.ok(reconcileEconomy(t,id).ok);
 assert.equal(t.calendar.agents[id].placeId,'home');
 assert.equal(dailyMeals(t,id).length,3);assert.equal(r.totals.spentOre,10000);
});
test('9D-15 unaffordable or avoided lunch preserves unpaid break and paid work',()=>{
 for(const mutate of [p=>p.mealRhythm.weeklyBudgetOre=3000,p=>p.mealRhythm.avoidTags=['grain']]){
  const {c,profiles}=workLunchFixture();mutate(profiles['npc:0']);
  const t=advancePilot(startPilot(c,profiles,{synthetic:true}),1260),id='npc:0';
  assert.equal(dailyMeals(t,id).filter(m=>m.slot==='lunch').length,0);
  assert.equal(reconcileEconomy(t,id).workMinutes,270);assert.equal(reconcileEconomy(t,id).earnedOre,89998);assert.ok(reconcileEconomy(t,id).ok);
 }
});
test('9D-15 reload during lunch keeps wages, meal debit and calendar exact',()=>{
 const s=workLunchFixture().state,a=advancePilot(s,1260),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,760))),1260);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
 assert.equal(dailyMeals(b,'npc:0').filter(m=>m.setting==='workplace').length,1);
});
test('9D-15 no scheduled shift or workplace lunch on Sunday',()=>{
 const {c,profiles}=workLunchFixture(),t=advancePilot(startPilot({...c,minute:6*1440+360},profiles,{synthetic:true}),6*1440+1260);
 assert.equal(reconcileEconomy(t,'npc:0').workMinutes,0);
 assert.equal(dailyMeals(t,'npc:0').find(m=>m.slot==='lunch').setting,'home');
});
test('9D-15 invalid lunch breaks fail closed and existing work policies retain old scheduling',()=>{
 const {c,profiles}=workLunchFixture();
 profiles['npc:0'].economyPolicy.work.lunchBreak.endMinute=900;
 assert.throws(()=>startPilot(c,profiles,{synthetic:true}));
 const {c:legacy,profiles:old}=rhythmFixture(1);
 legacy.catalog.work={id:'work',kind:'work',placeId:'home',durationMinutes:120,priceOre:0};
 old['npc:0'].economyPolicy.work={eventId:'work',weekdays:[0],startMinute:600,endMinute:960,wageOrePerHour:20000};
 const t=advancePilot(startPilot(legacy,old,{synthetic:true}),1260);
 assert.equal(reconcileEconomy(t,'npc:0').workMinutes,360);
});
test('9D-15 108 workplace lunch calendars preserve independent wages and balances',()=>{
 const t=advancePilot(workLunchFixture(108).state,1260),ids=Object.keys(t.profiles);
 assert.equal(ids.flatMap(id=>dailyMeals(t,id)).filter(m=>m.setting==='workplace').length,108);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).workMinutes===270));
 assert.equal(ids.reduce((n,id)=>n+reconcileEconomy(t,id).earnedOre,0),9719784);
});

function continuousShiftFixture(count=1,mutate=()=>{}){
 const {c,profiles}=workLunchFixture(count);
 for(const p of Object.values(profiles))p.economyPolicy.work.continuousShift=true;
 mutate(c,profiles);
 return startPilot(c,profiles,{synthetic:true});
}
test('9D-16 full workplace shift has one commute each way, exact work minutes and unpaid meal',()=>{
 const id='npc:0',t=advancePilot(continuousShiftFixture(),1260),r=gastronomicWeek(t,id);
 const work=r.days[0].activities.filter(e=>e.kind==='work');
 assert.deepEqual(work.map(e=>[e.start,e.end]),[[600,750],[780,960]]);
 const travel=t.calendar.legs.filter(l=>l.actorId===id&&l.type!=='event'&&(l.from==='office'||l.to==='office'));
 assert.deepEqual(travel.map(l=>[l.from,l.to,l.start,l.end]),[['home','office',590,600],['office','home',960,970]]);
 assert.equal(reconcileEconomy(t,id).workMinutes,330);assert.equal(reconcileEconomy(t,id).earnedOre,110000);
 assert.equal(dailyMeals(t,id).filter(m=>m.setting==='workplace').length,1);
 assert.equal(dailyMeals(t,id).length,3);assert.equal(r.totals.spentOre,10000);
 assert.ok(reconcileEconomy(t,id).ok);assert.equal(t.calendar.agents[id].placeId,'home');
});
test('9D-16 no affordable lunch reserves a zero-price unpaid break without changing wages',()=>{
 const id='npc:0',t=advancePilot(continuousShiftFixture(1,(_c,p)=>{p[id].mealRhythm.weeklyBudgetOre=3000;}),1260);
 const r=gastronomicWeek(t,id),b=r.days[0].activities.filter(e=>e.kind==='work-break');
 assert.deepEqual(b.map(e=>[e.start,e.end,e.priceOre]),[[750,780,0]]);
 assert.equal(dailyMeals(t,id).filter(m=>m.slot==='lunch').length,0);
 assert.equal(reconcileEconomy(t,id).workMinutes,330);assert.equal(reconcileEconomy(t,id).earnedOre,110000);
 assert.ok(reconcileEconomy(t,id).ok);
});
test('9D-16 a short lunch does not release the remainder of the unpaid break',()=>{
 const t=advancePilot(continuousShiftFixture(1,c=>{c.catalog['office-lunch'].durationMinutes=15;}),1260),id='npc:0';
 const r=gastronomicWeek(t,id);
 assert.deepEqual(r.days[0].activities.filter(e=>e.kind==='work-break').map(e=>[e.start,e.end]),[[765,780]]);
 assert.equal(reconcileEconomy(t,id).workMinutes,330);
});
test('9D-16 reload during commute, work, lunch and return preserves calendar and ledger',()=>{
 const s=continuousShiftFixture(),a=advancePilot(s,1260);
 for(const minute of [595,670,760,965]){
  const p=advancePilot(s,minute),b=advancePilot(JSON.parse(JSON.stringify(p)),1260);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
 }
});
test('9D-16 missing return route or inadequate venue capacity leaves no partial shift or wage',()=>{
 for(const mutate of [c=>{c.routes=c.routes.filter(r=>r.id!=='office-back');},c=>{c.places.office.capacity=0;}]){
  const t=advancePilot(continuousShiftFixture(1,mutate),1260),id='npc:0';
  assert.equal(reconcileEconomy(t,id).workMinutes,0);
  assert.equal(t.calendar.legs.filter(l=>l.from==='office'||l.to==='office').length,0);
  assert.equal(t.economy.accounts[id].reservations.length,0);
  assert.ok(reconcileEconomy(t,id).ok);
 }
});
test('9D-16 108 full shifts retain independent accounts and eliminate block commutes',()=>{
 const t=advancePilot(continuousShiftFixture(108),1260),ids=Object.keys(t.profiles);
 assert.equal(ids.flatMap(id=>dailyMeals(t,id)).filter(m=>m.setting==='workplace').length,108);
 assert.equal(t.calendar.legs.filter(l=>l.type!=='event'&&(l.from==='office'||l.to==='office')).length,216);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).workMinutes===330&&reconcileEconomy(t,id).earnedOre===110000));
});

function afterWorkFixture(count=1,mutate=()=>{}){
 return continuousShiftFixture(count,(c,profiles)=>{
  c.places.restaurant={opening:[[0,10080]],capacity:count};
  c.routes.push({id:'office-restaurant',from:'office',to:'restaurant',mode:'walk',minutes:15,costOre:1000},{id:'restaurant-home',from:'restaurant',to:'home',mode:'walk',minutes:20,costOre:500});
  c.catalog['after-work-dinner']={id:'after-work-dinner',kind:'meal',placeId:'restaurant',durationMinutes:45,priceOre:9000,relief:50,dailyMeal:{synthetic:true,slot:'dinner',setting:'restaurant',foodTags:['grain']}};
  c.catalog['after-work-reading']={id:'after-work-reading',kind:'interest',topicId:'literature',placeId:'restaurant',durationMinutes:45,priceOre:2000};
  for(const p of Object.values(profiles)){
   p.interests=['literature'];
   p.mealRhythm.preferredSettings.dinner='restaurant';
   p.economyPolicy.work.afterWork={synthetic:true,eventIds:['after-work-dinner'],maxSpendOre:12000,maxMinutes:120,maxFatigue:100};
  }
  mutate(c,profiles);
 });
}
test('9D-17 workplace to dinner to home is one continuous itinerary, not a double commute',()=>{
 const id='npc:0',t=advancePilot(afterWorkFixture(),1260);
 const legs=t.calendar.legs.filter(l=>l.actorId===id&&l.type!=='event');
 assert.deepEqual(legs.map(l=>[l.from,l.to,l.start,l.end]),[['home','office',590,600],['office','restaurant',960,975],['restaurant','home',1020,1040]]);
 assert.deepEqual(dailyMeals(t,id).map(m=>m.setting),['home','workplace','restaurant']);
 assert.equal(reconcileEconomy(t,id).earnedOre,110000);assert.equal(reconcileEconomy(t,id).spentOre,17500);
 assert.equal(gastronomicWeek(t,id).totals.spentOre,17500);assert.ok(reconcileEconomy(t,id).ok);
});
test('9D-17 missing route, fatigue ceiling, closed venue and spending cap preserve the original workday',()=>{
 const id='npc:0';
 for(const mutate of [
  c=>{c.routes=c.routes.filter(r=>r.id!=='office-restaurant');},
  c=>{c.routes=c.routes.filter(r=>r.id!=='restaurant-home');},
  (_c,p)=>{p[id].economyPolicy.work.afterWork.maxFatigue=0;},
  c=>{c.places.restaurant.opening=[];},
  (_c,p)=>{p[id].economyPolicy.work.afterWork.maxSpendOre=10000;},
  (_c,p)=>{p[id].mealRhythm.weeklyBudgetOre=10000;}
 ]){
  const t=advancePilot(afterWorkFixture(1,mutate),1260);
  assert.equal(t.calendar.bookings.filter(b=>b.eventId==='after-work-dinner').length,0);
  assert.ok(t.calendar.legs.some(l=>l.from==='office'&&l.to==='home'&&l.status==='completed'));
  assert.equal(reconcileEconomy(t,id).earnedOre,110000);assert.ok(reconcileEconomy(t,id).ok);
 }
});
test('9D-17 protected cash includes committed lunch and commute; unearned wages cannot finance dinner',()=>{
 const id='npc:0',t=advancePilot(afterWorkFixture(1,c=>{c.agents[id].balanceOre=35000;}),1260);
 assert.equal(t.calendar.bookings.filter(b=>b.eventId==='after-work-dinner').length,0);
 assert.ok(t.calendar.legs.some(l=>l.from==='office'&&l.to==='home'&&l.status==='completed'));
 assert.equal(reconcileEconomy(t,id).unpaidOre,110000);assert.ok(reconcileEconomy(t,id).ok);
});
test('9D-17 individual preference, food avoidance and interests select only authored alternatives',()=>{
 const t=advancePilot(afterWorkFixture(2,(_c,p)=>{
  for(const x of Object.values(p))x.economyPolicy.work.afterWork.eventIds.push('after-work-reading');
  p['npc:1'].mealRhythm.avoidTags=['grain'];
 }),1260);
 const b=t.calendar.bookings.filter(x=>x.eventId.startsWith('after-work-'));
 assert.deepEqual(b.map(x=>[x.eventId,x.members[0]]).sort(),[['after-work-dinner','npc:0'],['after-work-reading','npc:1']]);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-17 reload in transit and dinner does not duplicate spending or memories',()=>{
 const s=afterWorkFixture(),a=advancePilot(s,1260);
 for(const minute of [965,990,1030]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),1260);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
 }
});
test('9D-17 venue capacity failure keeps the original return route for other workers',()=>{
 const t=advancePilot(afterWorkFixture(2,c=>{c.places.restaurant.capacity=1;}),1260);
 assert.equal(t.calendar.bookings.filter(b=>b.eventId==='after-work-dinner').length,1);
 assert.equal(t.calendar.legs.filter(l=>l.from==='office'&&l.to==='home').length,1);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-17 108 individual after-work itineraries retain wages and independent accounts',()=>{
 const t=advancePilot(afterWorkFixture(108),1260),ids=Object.keys(t.profiles);
 assert.equal(t.calendar.bookings.filter(b=>b.eventId==='after-work-dinner'&&b.status==='completed').length,108);
 assert.equal(t.calendar.legs.filter(l=>l.type!=='event').length,324);
 assert.equal(t.calendar.legs.filter(l=>l.from==='office'&&l.to==='home').length,0);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).earnedOre===110000&&reconcileEconomy(t,id).spentOre===17500));
});

function commuteGroceryFixture(count=1,mutate=()=>{}){
 return afterWorkFixture(count,(c,profiles)=>{
  c.places.shop={opening:[[0,10080]],capacity:count};
  c.routes.push({id:'office-shop',from:'office',to:'shop',mode:'walk',minutes:15,costOre:1000},{id:'shop-home',from:'shop',to:'home',mode:'walk',minutes:20,costOre:500});
  c.catalog.shop={id:'shop',kind:'grocery',placeId:'shop',durationMinutes:20,priceOre:6000,groceryBasket:{synthetic:true,units:{grain:3}}};
  for(const p of Object.values(profiles)){
   p.economyPolicy.work.afterWork.eventIds=['shop'];
   p.pantryPolicy={synthetic:true,openingStock:{grain:1},maxUnits:6,reorderUnits:0,maxTripOre:8000,dailyBudgetOre:8000};
   p.mealRhythm.preferredSettings.dinner='home';
  }
  for(const e of Object.values(c.catalog))if(e.dailyMeal?.setting==='home'){
   e.priceOre=0;e.pantryRecipe={synthetic:true,units:{grain:1}};
  }
  mutate(c,profiles);
 });
}
test('9D-18 direct grocery stop supplies prepaid dinner without home detour or duplicate charge',()=>{
 const id='npc:0',t=advancePilot(commuteGroceryFixture(),1260);
 assert.deepEqual(t.calendar.legs.filter(l=>l.type!=='event').map(l=>[l.from,l.to,l.start,l.end]),[['home','office',590,600],['office','shop',960,975],['shop','home',995,1015]]);
 assert.equal(groceryMem(t,id).length,1);assert.equal(groceryMem(t,id)[0].tripOre,7500);
 assert.equal(consumedMem(t,id).length,2);assert.equal(t.profiles[id].pantry.stock.grain,2);
 assert.equal(dailyMeals(t,id).find(m=>m.slot==='dinner').priceOre,0);
 assert.equal(reconcileEconomy(t,id).earnedOre,110000);assert.equal(reconcileEconomy(t,id).spentOre,11500);
 assert.equal(gastronomicWeek(t,id).totals.spentOre,11500);assert.ok(reconcileEconomy(t,id).ok);
});
test('9D-18 stock sufficient for allowed recipes does not trigger needless grocery stop',()=>{
 const id='npc:0',t=advancePilot(commuteGroceryFixture(1,(_c,p)=>{p[id].pantryPolicy.openingStock.grain=5;}),1260);
 assert.equal(groceryMem(t,id).length,0);assert.equal(t.profiles[id].pantry.stock.grain,3);
 assert.ok(t.calendar.legs.some(l=>l.from==='office'&&l.to==='home'));assert.ok(reconcileEconomy(t,id).ok);
});
test('9D-18 invalid basket, full pantry, daily cap, food cap and missing route preserve direct return',()=>{
 const id='npc:0';
 for(const mutate of [
  c=>{c.catalog.shop.groceryBasket.units={unknown:3};},
  c=>{c.catalog.shop.groceryBasket.units={grain:7};},
  (_c,p)=>{p[id].pantryPolicy.dailyBudgetOre=7499;},
  (_c,p)=>{p[id].mealRhythm.weeklyBudgetOre=11000;},
  c=>{c.routes=c.routes.filter(r=>r.id!=='shop-home');},
  (_c,p)=>{delete p[id].pantryPolicy;}
 ]){
  const t=advancePilot(commuteGroceryFixture(1,mutate),1260);
  assert.equal(groceryMem(t,id).length,0);assert.ok(t.calendar.legs.some(l=>l.from==='office'&&l.to==='home'));
  assert.equal(reconcileEconomy(t,id).earnedOre,110000);assert.ok(reconcileEconomy(t,id).ok);
 }
});
test('9D-18 compares basket and route cost across explicitly authored shops',()=>{
 const id='npc:0',t=advancePilot(commuteGroceryFixture(1,(c,p)=>{
  c.places.shop2={opening:[[0,10080]],capacity:1};
  c.routes.push({id:'office-shop2',from:'office',to:'shop2',mode:'walk',minutes:10,costOre:500},{id:'shop2-home',from:'shop2',to:'home',mode:'walk',minutes:10,costOre:500});
  c.catalog.shop2={...c.catalog.shop,id:'shop2',placeId:'shop2',priceOre:5500};
  p[id].economyPolicy.work.afterWork.eventIds.push('shop2');
 }),1260);
 assert.equal(groceryMem(t,id)[0].placeId,'shop2');assert.equal(groceryMem(t,id)[0].tripOre,6500);
 assert.ok(reconcileEconomy(t,id).ok);
});
test('9D-18 no inventory credited before purchase completion; reload in shop and return preserves state',()=>{
 const s=commuteGroceryFixture(),a=advancePilot(s,1260),id='npc:0';
 const pending=advancePilot(s,985);assert.equal(pending.profiles[id].pantry.stock.grain,0);assert.equal(groceryMem(pending,id).length,0);
 for(const minute of [965,985,1005]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),1260);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(a.profiles[id].pantry,b.profiles[id].pantry);
 }
});
test('9D-18 forecasts authored expiry during shift but credits stock only at completed purchase',()=>{
 const id='npc:0',s=commuteGroceryFixture(1,(c,p)=>{
  p[id].pantryPolicy.openingStock.grain=3;
  p[id].cookingPolicy={synthetic:true,initialSkill:10,skillGain:2,shelfLifeMinutes:{grain:500}};
  for(const e of Object.values(c.catalog))if(e.pantryRecipe)e.cookingRecipe={synthetic:true,id:e.id,minimumSkill:0};
 });
 const t=advancePilot(s,1260);
 assert.equal(t.profiles[id].cooking.wastedUnits,2);assert.equal(groceryMem(t,id).length,1);
 assert.equal(t.profiles[id].pantry.stock.grain,2);assert.equal(t.profiles[id].cooking.skill,14);
 assert.ok(reconcileEconomy(t,id).ok);
});
test('9D-18 108 commuting households independently reconcile stock, work and food budget',()=>{
 const t=advancePilot(commuteGroceryFixture(108),1260),ids=Object.keys(t.profiles);
 assert.equal(ids.flatMap(id=>groceryMem(t,id)).length,108);assert.equal(ids.flatMap(id=>consumedMem(t,id)).length,216);
 assert.equal(t.calendar.legs.filter(l=>l.type!=='event').length,324);
 assert.ok(ids.every(id=>t.profiles[id].pantry.stock.grain===2&&reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).earnedOre===110000&&reconcileEconomy(t,id).spentOre===11500));
});

function coworkerFixture(count=2,mutate=()=>{}){
 return afterWorkFixture(count,(c,profiles)=>{
  c.catalog['colleague-dinner']={id:'colleague-dinner',kind:'culture-meal',placeId:'restaurant',durationMinutes:45,priceOre:0,relief:50,syntheticAdmission:true,syntheticExactPrice:true,colleagueDinner:{synthetic:true},syntheticMenu:[
   {id:'fish',name:'Fish',priceOre:6000,foodTags:['fish'],syntheticExactPrice:true},
   {id:'grain',name:'Grain',priceOre:4000,foodTags:['grain'],syntheticExactPrice:true}]};
  Object.entries(profiles).forEach(([id,p],i)=>{
   delete p.economyPolicy.work.afterWork;
   p.socialPolicy={enabled:true,initiative:1,openness:1,threshold:.1,receptivity:1,blockedIds:[],workplace:{synthetic:true,teamId:'team:'+Math.floor(i/2),dinnerEventIds:['colleague-dinner']}};
   p.mealRhythm.preferredTags=[i%2?'fish':'grain'];
   c.agents[id].balanceOre=100000;
  });
  mutate(c,profiles);
 });
}
const coworkerMeals=s=>s.calendar.bookings.filter(b=>b.eventId==='colleague-dinner');
test('9D-19 coworker acquaintance requires completed overlapping shifts and shared team',()=>{
 const s=coworkerFixture(4),a=advancePilot(s,650),b=advancePilot(s,760);
 assert.equal(relationship(a,'npc:0','npc:1').days,0);
 assert.equal(relationship(b,'npc:0','npc:1').days,1);
 assert.equal(relationship(b,'npc:0','npc:2').days,0);
 assert.equal(coworkerMeals(b).length,0);
});
test('9D-19 familiar coworkers travel together after the next shift and choose individual dishes',()=>{
 const s=advancePilot(coworkerFixture(),1440),t=advancePilot(s,2700);
 const b=coworkerMeals(t);assert.equal(b.length,1);assert.equal(b[0].status,'completed');
 const legs=t.calendar.legs.filter(l=>l.bookingId===b[0].id&&l.type==='event');
 assert.deepEqual(legs.map(l=>[l.actorId,l.dish.id,l.priceOre]),[['npc:0','grain',4000],['npc:1','fish',6000]]);
 assert.ok(b[0].members.every(id=>dailyMeals(t,id).filter(m=>m.day===1&&m.slot==='dinner').length===1&&reconcileEconomy(t,id).earnedOre===220000&&reconcileEconomy(t,id).ok));
 assert.equal(t.calendar.legs.filter(l=>l.bookingId===b[0].id&&l.type!=='event').length,4);
 assert.ok(t.social.edges[JSON.stringify(['npc:0','npc:1'])].events.some(e=>e.kind==='colleague-dinner'));
});
test('9D-19 refusal, blocking and separate teams prevent shared dinner',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:1'].socialPolicy.threshold=1;},
  (_c,p)=>{p['npc:1'].socialPolicy.blockedIds=['npc:0'];},
  (_c,p)=>{p['npc:1'].socialPolicy.workplace.teamId='other';}
 ]){
  const t=advancePilot(advancePilot(coworkerFixture(2,mutate),1440),2700);
  assert.equal(coworkerMeals(t).length,0);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 }
});
test('9D-19 unaffordable dish or insufficient restaurant capacity retains both home journeys',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:1'].mealRhythm.maxOutsideMealOre=4000;},
  c=>{c.places.restaurant.capacity=1;}
 ]){
  const t=advancePilot(advancePilot(coworkerFixture(2,mutate),1440),2700);
  assert.equal(coworkerMeals(t).length,0);
  assert.equal(t.calendar.legs.filter(l=>l.from==='office'&&l.to==='home'&&l.start>=1440).length,2);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 }
});
test('9D-19 save during second-day meal or return preserves calendar and directional evidence',()=>{
 const s=advancePilot(coworkerFixture(),1440),a=advancePilot(s,2700);
 for(const minute of [2405,2430,2470]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),2700);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(a.social,b.social);
 }
});
test('9D-19 108 workers in 54 explicit teams complete 54 shared dinners with distinct bills',()=>{
 const t=advancePilot(advancePilot(coworkerFixture(108),1440),2700),ids=Object.keys(t.profiles);
 assert.equal(coworkerMeals(t).filter(b=>b.status==='completed').length,54);
 assert.equal(t.calendar.legs.filter(l=>l.type==='event'&&l.bookingId.startsWith('["9d19-colleague-dinner",')).length,108);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).earnedOre===220000));
 assert.equal(Object.keys(t.social.edges).length,108);
});

function fridayFixture(count=2,day=18,mutate=()=>{}){
 const s=coworkerFixture(count,(c,p)=>{
  c.minute=day*1440+360;
  for(const x of Object.values(p)){x.socialPolicy.workplace.dinnerWeekdays=[4];x.socialPolicy.workplace.weeklyTraditions=true;}
  mutate(c,p);
 });
 return s;
}
function seedColleagueHistory(s,a,b,days=[4,11]){
 for(const [from,to] of [[a,b],[b,a]]){
  const events=[{id:JSON.stringify(['fixture-work',a,b]),minute:3*1440+750,kind:'coworker',step:.08},...days.map(d=>({id:JSON.stringify(['fixture-dinner',d,a,b]),minute:d*1440+1020,kind:'colleague-dinner',step:.08}))];
  s.social.edges[JSON.stringify([from,to])]={from,to,events};
 }
}
test('9D-20 matching consecutive Friday dinners derive a read-only possible custom, not a booking',()=>{
 const s=fridayFixture();seedColleagueHistory(s,'npc:0','npc:1');
 const before=JSON.stringify(s);
 assert.deepEqual(weeklyColleagueTraditions(s,'npc:0'),[{partnerId:'npc:1',weekday:4,completedWeeks:2,lastMinute:11*1440+1020,due:true,status:'possible-not-reserved'}]);
 assert.equal(JSON.stringify(s),before);assert.equal(s.calendar.bookings.length,0);
 const d=gastronomicWeek(s,'npc:0').days[4].mealWindows.find(x=>x.slot==='dinner');
 assert.equal(d.colleagueTraditions[0].partnerId,'npc:1');assert.equal(d.status,'possible');
});
test('9D-20 duplicate, nonconsecutive, future and unilateral evidence cannot establish a custom',()=>{
 for(const [days,mutate] of [
  [[11,11],()=>{}],[[4,10],()=>{}],[[4,18],()=>{}],[[4,11],s=>{delete s.social.edges[JSON.stringify(['npc:1','npc:0'])];}],[[4,11],s=>{s.profiles['npc:1'].socialPolicy.workplace.weeklyTraditions=false;}]
 ]){
  const s=fridayFixture();seedColleagueHistory(s,'npc:0','npc:1',days);mutate(s);assert.equal(weeklyColleagueTraditions(s,'npc:0').length,0);
 }
});
test('9D-20 due Friday custom completes a third week, with individual bills and no duplicate dinner',()=>{
 const s=fridayFixture();seedColleagueHistory(s,'npc:0','npc:1');
 const t=advancePilot(s,18*1440+1260);
 assert.equal(coworkerMeals(t).length,1);
 assert.equal(weeklyColleagueTraditions(t,'npc:0')[0].completedWeeks,3);
 assert.equal(weeklyColleagueTraditions(t,'npc:0')[0].due,false);
 assert.ok(Object.keys(t.profiles).every(id=>dailyMeals(t,id).filter(m=>m.day===18&&m.slot==='dinner').length===1&&reconcileEconomy(t,id).ok));
});
test('9D-20 weekday preferences and current consent override a previously established tradition',()=>{
 for(const [day,mutate] of [[17,()=>{}],[18,s=>{s.profiles['npc:1'].socialPolicy.threshold=1;}],[18,s=>{s.profiles['npc:1'].socialPolicy.blockedIds=['npc:0'];}],[18,s=>{s.profiles['npc:1'].mealRhythm.weeklyBudgetOre=0;}] ]){
  const s=fridayFixture(2,day);seedColleagueHistory(s,'npc:0','npc:1');mutate(s);
  const t=advancePilot(s,day*1440+1260);assert.equal(coworkerMeals(t).length,0);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 }
});
test('9D-20 due custom prioritizes familiar partner over alternative with stronger trust',()=>{
 const s=fridayFixture(3,18,(_c,p)=>{p['npc:2'].socialPolicy.workplace.teamId='team:0';});
 seedColleagueHistory(s,'npc:0','npc:1');
 seedColleagueHistory(s,'npc:0','npc:2',[]);
 for(const [a,b] of [['npc:0','npc:2'],['npc:2','npc:0']])s.social.edges[JSON.stringify([a,b])].events.push(...Array.from({length:10},(_,i)=>({id:'extra:'+i,minute:(7+i)*1440+750,kind:'coworker',step:.08})));
 assert.ok(relationship(s,'npc:0','npc:2').trust>relationship(s,'npc:0','npc:1').trust);
 const t=advancePilot(s,18*1440+1260);
 assert.deepEqual(coworkerMeals(t).map(b=>b.members),[['npc:0','npc:1']]);
});
test('9D-20 save during recurring dinner preserves social history, calendar and ledgers',()=>{
 const s=fridayFixture();seedColleagueHistory(s,'npc:0','npc:1');
 const a=advancePilot(s,18*1440+1260),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,18*1440+990))),18*1440+1260);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.social,b.social);assert.deepEqual(a.economy,b.economy);
});
test('9D-20 108 coworkers with authored prior evidence complete 54 independent Friday customs',()=>{
 const s=fridayFixture(108),ids=Object.keys(s.profiles);
 for(let i=0;i<108;i+=2)seedColleagueHistory(s,'npc:'+i,'npc:'+(i+1));
 const t=advancePilot(s,18*1440+1260);
 assert.equal(coworkerMeals(t).filter(b=>b.status==='completed').length,54);
 assert.ok(ids.every(id=>weeklyColleagueTraditions(t,id)[0].completedWeeks===3&&reconcileEconomy(t,id).ok));
});

function formerColleagueFixture(count=2,mutate=()=>{}){
 const day=19;
 const s=coworkerFixture(count,(c,p)=>{
  c.minute=day*1440+360;
  c.places.cafe.socialAllowed=true;
  c.catalog['weekend-exhibition']={id:'weekend-exhibition',kind:'culture',topicId:'literature',placeId:'cafe',startMinute:day*1440+420,durationMinutes:30,priceOre:5000,admission:true,syntheticAdmission:true,syntheticExactPrice:true,syntheticCoworkerLeisure:true};
  for(const [id,x] of Object.entries(p)){
   x.interests=['literature'];x.culturePolicy={enabled:true,initiative:1,willingness:1,threshold:.2,maxPriceOre:10000,coworkerLeisure:true,advancePlanning:true};
   if(Number(id.split(':')[1])%2===1){delete x.economyPolicy.work;x.socialPolicy.workplace.teamId='new-team:'+id;}
  }
  mutate(c,p);
 });
 for(let i=0;i<count;i+=2)if(i+1<count)seedColleagueHistory(s,'npc:'+i,'npc:'+(i+1));
 return s;
}
const leisureInvites=s=>s.culture.invitations.filter(q=>q.eventId==='weekend-exhibition');
test('9D-21 former colleagues remain eligible after leaving their common workplace',()=>{
 const s=formerColleagueFixture(),before=JSON.stringify(s);
 assert.equal(colleagueLeisureNetwork(s,'npc:0')[0].currentCoworker,false);
 assert.equal(colleagueLeisureNetwork(s,'npc:0')[0].status,'established-acquaintance');
 assert.equal(JSON.stringify(s),before);
 const t=advancePilot(s,19*1440+480);
 assert.equal(leisureInvites(t).length,1);assert.equal(leisureInvites(t)[0].status,'accepted');
 assert.equal(t.culture.completed.length,1);
 assert.equal(colleagueLeisureNetwork(t,'npc:0')[0].status,'outside-work-connection');
 assert.equal(colleagueLeisureNetwork(t,'npc:1')[0].completedLeisureDays,1);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).workMinutes===0&&reconcileEconomy(t,id).spentOre===6000));
});
test('9D-21 accepted reservation alone does not increase relationship evidence',()=>{
 const s=formerColleagueFixture(),t=advancePilot(s,19*1440+430);
 assert.equal(leisureInvites(t)[0].status,'accepted');assert.equal(t.culture.completed.length,0);
 assert.equal(colleagueLeisureNetwork(t,'npc:0')[0].completedLeisureDays,0);
 assert.equal(relationship(t,'npc:0','npc:1').encounters,relationship(s,'npc:0','npc:1').encounters);
});
test('9D-21 bilateral history, opt-in, shared interests and no blocking are required',()=>{
 for(const mutate of [
  s=>{delete s.social.edges[JSON.stringify(['npc:1','npc:0'])];},
  s=>{s.profiles['npc:1'].culturePolicy.coworkerLeisure=false;},
  s=>{s.profiles['npc:1'].socialPolicy.blockedIds=['npc:0'];},
  s=>{s.profiles['npc:1'].interests=[];},
  s=>{for(const e of Object.values(s.social.edges))e.events=e.events.filter(x=>x.kind!=='colleague-dinner');}
 ]){
  const s=formerColleagueFixture();mutate(s);const t=advancePilot(s,19*1440+480);
  assert.equal(leisureInvites(t).length,0);assert.equal(t.culture.completed.length,0);
 }
});
test('9D-21 refusal, price ceiling and capacity failure cannot create leisure evidence',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:1'].culturePolicy.willingness=0;p['npc:1'].culturePolicy.initiative=0;},
  (_c,p)=>{p['npc:1'].culturePolicy.maxPriceOre=5999;},
  c=>{c.places.cafe.capacity=1;}
 ]){
  const t=advancePilot(formerColleagueFixture(2,mutate),19*1440+480);
  assert.equal(t.culture.completed.length,0);assert.equal(colleagueLeisureNetwork(t,'npc:0')[0].completedLeisureDays,0);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
  assert.equal(t.calendar.bookings.filter(b=>b.eventId==='weekend-exhibition').length,0);
 }
});
test('9D-21 future invitation remains tentative and is withdrawn when historical partner opts out',()=>{
 const s=formerColleagueFixture(2,c=>{c.catalog['weekend-exhibition'].startMinute=20*1440+420;});
 const t=advancePilot(s,19*1440+361);
 assert.equal(t.culture.futurePlans.length,1);assert.equal(t.culture.futurePlans[0].status,'tentative');
 assert.equal(t.calendar.bookings.filter(b=>b.eventId==='weekend-exhibition').length,0);
 t.profiles['npc:1'].culturePolicy.coworkerLeisure=false;
 const u=advancePilot(t,19*1440+481);assert.equal(u.culture.futurePlans[0].status,'withdrawn');
 assert.equal(colleagueLeisureNetwork(u,'npc:0').length,0);
});
test('9D-21 save during cultural outing preserves independent relationship evidence and costs',()=>{
 const s=formerColleagueFixture(),a=advancePilot(s,19*1440+480);
 for(const minute of [415,430,455]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,19*1440+minute))),19*1440+480);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.social,b.social);assert.deepEqual(a.culture,b.culture);assert.deepEqual(a.economy,b.economy);
 }
});
test('9D-21 108 current and former colleagues complete 54 independent weekend culture outings',()=>{
 const s=formerColleagueFixture(108),t=advancePilot(s,19*1440+480),ids=Object.keys(t.profiles);
 assert.equal(t.culture.completed.length,54);
 assert.ok(ids.every(id=>colleagueLeisureNetwork(t,id).length===1&&colleagueLeisureNetwork(t,id)[0].currentCoworker===false&&colleagueLeisureNetwork(t,id)[0].completedLeisureDays===1&&reconcileEconomy(t,id).ok));
});

function staggeredCoworkerFixture(minutes=30,mutate=()=>{}){
 return coworkerFixture(2,(c,p)=>{
  c.agents['npc:1'].modes.push('bus');
  c.routes.push({id:'office-restaurant-bus',from:'office',to:'restaurant',mode:'bus',minutes,costOre:500});
  mutate(c,p);
 });
}
test('different coworker transport durations synchronize dinner without additional wages or detour',()=>{
 const t=advancePilot(advancePilot(staggeredCoworkerFixture(),1440),2700);
 const b=coworkerMeals(t)[0];assert.ok(b);assert.equal(b.status,'completed');assert.equal(b.start,2430);
 const legs=t.calendar.legs.filter(l=>l.bookingId===b.id&&l.type==='travel-out');
 assert.deepEqual(legs.map(l=>[l.actorId,l.start,l.end,l.priceOre]),[['npc:0',2415,2430,1000],['npc:1',2400,2430,500]]);
 assert.ok(b.members.every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).earnedOre===220000&&dailyMeals(t,id).filter(m=>m.day===1&&m.slot==='dinner').length===1));
 assert.equal(t.calendar.legs.filter(l=>l.from==='office'&&l.to==='home'&&l.start>=1440).length,0);
});
test('excessive coworker waiting or closed workplace preserves original return journeys',()=>{
 for(const s of [staggeredCoworkerFixture(46),staggeredCoworkerFixture(30,c=>{c.places.office.opening=[[0,960],[1440,2400]];})]){
  const t=advancePilot(advancePilot(s,1440),2700);
  assert.equal(coworkerMeals(t).length,0);
  assert.equal(t.calendar.legs.filter(l=>l.from==='office'&&l.to==='home'&&l.start>=1440).length,2);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 }
});
test('reload during staggered coworker departure preserves calendar, wages and social evidence',()=>{
 const s=advancePilot(staggeredCoworkerFixture(),1440),a=advancePilot(s,2700);
 for(const minute of [2405,2418,2435]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),2700);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(a.social,b.social);
 }
});

function introductionFixture(count=3,mutate=()=>{}){
 const day=19;
 const s=coworkerFixture(count,(c,p)=>{
  c.minute=day*1440+360;
  c.places.cafe.socialAllowed=true;
  c.catalog['group-exhibition']={id:'group-exhibition',kind:'group',groupKind:'culture',topicId:'literature',placeId:'cafe',startMinute:day*1440+420,durationMinutes:30,priceOre:5000,admission:true,syntheticAdmission:true,syntheticExactPrice:true,syntheticIntroduction:true};
  for(const [id,x] of Object.entries(p)){
   delete x.economyPolicy.work;
   x.interests=['literature'];x.groupPolicy={enabled:true,willingness:1,assertiveness:.4,repair:1,maxPriceOre:10000,introductions:true};
   x.socialPolicy.workplace.teamId='separate:'+id;
  }
  mutate(c,p);
 });
 for(let i=0;i+2<count;i+=3)for(const j of [i+1,i+2]){
  const host='npc:'+i,guest='npc:'+j,minute=18*1440+450,id=JSON.stringify(['fixture-leisure',host,guest]);
  for(const [from,to] of [[host,guest],[guest,host]])s.social.edges[JSON.stringify([from,to])]={from,to,events:[{id,minute,kind:'colleague-leisure',step:.08}]};
 }
 return s;
}
const introductions=s=>s.groups.invitations.filter(q=>q.eventId==='group-exhibition');
test('9D-22 common host introduces two strangers only after actual three-person outing',()=>{
 const s=introductionFixture(),before=JSON.stringify(s);
 assert.equal(introductionNetwork(s,'npc:1').length,0);
 const p=advancePilot(s,19*1440+430);
 assert.equal(introductions(p).length,1);assert.equal(introductions(p)[0].status,'accepted');
 assert.equal(introductionNetwork(p,'npc:1').length,0);
 assert.equal(JSON.stringify(s),before);
 const t=advancePilot(p,19*1440+480);
 assert.equal(t.groups.completed.length,1);assert.equal(introductions(t)[0].hostId,'npc:0');
 assert.deepEqual(introductions(t)[0].introducedIds,['npc:1','npc:2']);
 assert.deepEqual(introductionNetwork(t,'npc:1'),[{partnerId:'npc:2',introducedAt:19*1440+450,trust:.08,status:'introduced-acquaintance'}]);
 assert.equal(introductionNetwork(t,'npc:2')[0].partnerId,'npc:1');
 assert.equal(introductionNetwork(t,'npc:0').length,0);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).spentOre===6000));
});
test('9D-22 missing reciprocal history, opt-out, blocks or prior acquaintance prevent introduction',()=>{
 for(const mutate of [
  s=>{delete s.social.edges[JSON.stringify(['npc:2','npc:0'])];},
  s=>{s.profiles['npc:2'].groupPolicy.introductions=false;},
  s=>{s.profiles['npc:2'].socialPolicy.blockedIds=['npc:1'];},
  s=>{s.profiles['npc:2'].interests=[];},
  s=>{s.social.edges[JSON.stringify(['npc:1','npc:2'])]={from:'npc:1',to:'npc:2',events:[{id:'already-met',minute:18*1440+750,step:.08}]};}
 ]){
  const s=introductionFixture();mutate(s);const t=advancePilot(s,19*1440+480);
  assert.equal(introductions(t).length,0);assert.equal(t.groups.completed.length,0);
  assert.equal(introductionNetwork(t,'npc:1').length,0);
 }
});
test('9D-22 refusal, trip ceiling, capacity and missing return preserve independent accounts',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:2'].groupPolicy.willingness=0;},
  (_c,p)=>{p['npc:2'].groupPolicy.maxPriceOre=5999;},
  c=>{c.places.cafe.capacity=2;},
  c=>{c.routes=c.routes.filter(r=>r.id!=='back');}
 ]){
  const t=advancePilot(introductionFixture(3,mutate),19*1440+480);
  assert.equal(t.groups.completed.length,0);assert.equal(introductionNetwork(t,'npc:1').length,0);
  assert.equal(t.calendar.bookings.filter(b=>b.eventId==='group-exhibition').length,0);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 }
});
test('9D-22 introduction evidence is idempotent and records the actual host in guest memories',()=>{
 const t=advancePilot(introductionFixture(),19*1440+480),u=advancePilot(t,19*1440+600);
 for(const [id,partner] of [['npc:1','npc:2'],['npc:2','npc:1']]){
  const m=u.calendar.agents[id].memory.filter(m=>m.kind==='friend-introduction');
  assert.equal(m.length,1);assert.equal(m[0].introducedBy,'npc:0');assert.equal(m[0].partnerId,partner);
  assert.equal(relationship(u,id,partner).encounters,1);
 }
 assert.equal(u.groups.completed.length,1);
});
test('9D-22 reload during trip, event and return preserves calendar, social and group evidence',()=>{
 const s=introductionFixture(),a=advancePilot(s,19*1440+480);
 for(const minute of [415,430,455]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,19*1440+minute))),19*1440+480);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.social,b.social);assert.deepEqual(a.groups,b.groups);assert.deepEqual(a.economy,b.economy);
 }
});
test('9D-22 108 participants complete 36 independent introductions and 72 new directional edges',()=>{
 const s=introductionFixture(108),t=advancePilot(s,19*1440+480),ids=Object.keys(t.profiles);
 assert.equal(t.groups.completed.length,36);
 assert.equal(ids.reduce((n,id)=>n+introductionNetwork(t,id).length,0),72);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).spentOre===6000));
 assert.equal(t.calendar.bookings.filter(b=>b.eventId==='group-exhibition'&&b.status==='completed').length,36);
});

function independentFixture(count=3,mutate=()=>{}){
 return introductionFixture(count,(c,p)=>{
  for(const x of Object.values(p)){
   x.culturePolicy={enabled:true,initiative:1,willingness:1,threshold:.2,maxPriceOre:10000,independentMeetings:true,advancePlanning:true};
  }
  for(let d=20;d<=22;d++)c.catalog['independent:'+d]={id:'independent:'+d,kind:'culture',topicId:'literature',placeId:'cafe',startMinute:d*1440+420,durationMinutes:30,priceOre:5000,admission:true,syntheticAdmission:true,syntheticExactPrice:true,syntheticIndependentMeeting:true};
  mutate(c,p);
 });
}
function advanceTo(s,target){
 while(s.calendar.minute<target)s=advancePilot(s,Math.min(target,s.calendar.minute+1440));
 return s;
}
const independentInvites=s=>s.culture.invitations.filter(q=>q.eventId.startsWith('independent:'));
test('9D-23 actually introduced guests meet independently next day without their host',()=>{
 const s=independentFixture(),a=advanceTo(s,19*1440+480);
 assert.equal(independentSocialNetwork(a,'npc:1')[0].status,'introduced-acquaintance');
 const t=advanceTo(a,20*1440+480);
 const q=independentInvites(t);assert.equal(q.length,1);assert.equal(q[0].status,'accepted');
 assert.deepEqual([...q[0].members].sort(),['npc:1','npc:2']);
 assert.equal(independentSocialNetwork(t,'npc:1')[0].completedIndependentDays,1);
 assert.equal(independentSocialNetwork(t,'npc:1')[0].status,'independent-acquaintance');
 assert.equal(independentSocialNetwork(t,'npc:0').length,0);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-23 three real independent days and bilateral trust derive developing friendship',()=>{
 const s=independentFixture(3,c=>{c.catalog.rest={id:'rest',kind:'rest',placeId:'home',durationMinutes:60,priceOre:0,relief:60};});
 const t=advanceTo(s,22*1440+480);
 assert.ok(t.calendar.bookings.some(b=>b.eventId==='rest'&&b.status==='completed'));
 assert.equal(t.culture.completed.filter(q=>q.eventId.startsWith('independent:')).length,3);
 for(const id of ['npc:1','npc:2']){
  const r=independentSocialNetwork(t,id)[0];
  assert.equal(r.completedIndependentDays,3);assert.equal(r.status,'developing-friendship');assert.ok(r.mutualTrust>=.3);
  assert.equal(t.calendar.agents[id].memory.filter(m=>m.kind==='independent-meeting').length,3);
 }
 assert.equal(independentSocialNetwork(t,'npc:0').length,0);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-23 pending reservation is not a completed meeting or trust gain',()=>{
 const s=advanceTo(independentFixture(),19*1440+480),t=advanceTo(s,20*1440+430);
 assert.equal(independentInvites(t)[0].status,'accepted');
 assert.equal(independentSocialNetwork(t,'npc:1')[0].completedIndependentDays,0);
 assert.equal(relationship(s,'npc:1','npc:2',19*1440+480).encounters,relationship(t,'npc:1','npc:2').encounters);
});
test('9D-23 individual opt-out, blocked partner and unilateral introduction disallow meetings',()=>{
 for(const mutate of [
  s=>{s.profiles['npc:2'].culturePolicy.independentMeetings=false;},
  s=>{s.profiles['npc:2'].socialPolicy.blockedIds=['npc:1'];},
  s=>{delete s.social.edges[JSON.stringify(['npc:2','npc:1'])];},
  s=>{s.profiles['npc:2'].interests=[];}
 ]){
  const s=advanceTo(independentFixture(),19*1440+480);mutate(s);
  const t=advanceTo(s,20*1440+480);assert.equal(independentInvites(t).length,0);
 }
});
test('9D-23 refusal and affordability are rechecked after actual introduction',()=>{
 for(const mutate of [
  s=>{s.profiles['npc:2'].culturePolicy.willingness=0;s.profiles['npc:2'].culturePolicy.initiative=0;},
  s=>{s.profiles['npc:2'].culturePolicy.maxPriceOre=5999;},
  s=>{s.calendar.places.cafe.capacity=1;}
 ]){
  const s=advanceTo(independentFixture(),19*1440+480);mutate(s);
  const t=advanceTo(s,20*1440+480);
  assert.equal(t.culture.completed.filter(q=>q.eventId.startsWith('independent:')).length,0);
  assert.equal(independentSocialNetwork(t,'npc:1')[0].completedIndependentDays,0);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 }
});
test('9D-23 reload during independent outing preserves social evidence and costs',()=>{
 const s=advanceTo(independentFixture(),19*1440+480),a=advanceTo(s,20*1440+480);
 for(const minute of [415,430,455]){
  const b=advanceTo(JSON.parse(JSON.stringify(advanceTo(s,20*1440+minute))),20*1440+480);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.social,b.social);assert.deepEqual(a.culture,b.culture);assert.deepEqual(a.economy,b.economy);
 }
});
test('9D-23 108 participants produce 36 independent pairs through real introductions',()=>{
 const s=advanceTo(independentFixture(108),19*1440+480),t=advanceTo(s,20*1440+480),ids=Object.keys(t.profiles);
 assert.equal(t.groups.completed.length,36);assert.equal(t.culture.completed.filter(q=>q.eventId.startsWith('independent:')).length,36);
 assert.equal(ids.filter(id=>independentSocialNetwork(t,id).some(r=>r.completedIndependentDays===1)).length,72);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
});

function maintenanceFixture(count=3,mutate=()=>{}){
 return independentFixture(count,(c,p)=>{
  for(const x of Object.values(p))x.culturePolicy.friendshipMaintenance={synthetic:true,preferredGapDays:3,minGapDays:1};
  c.catalog.rest={id:'rest',kind:'rest',placeId:'home',durationMinutes:60,priceOre:0,relief:60};
  c.catalog['maintenance:23']={id:'maintenance:23',kind:'culture',topicId:'literature',placeId:'cafe',startMinute:23*1440+540,durationMinutes:30,priceOre:5000,admission:true,syntheticAdmission:true,syntheticExactPrice:true,syntheticIndependentMeeting:true,syntheticFriendshipMaintenance:true};
  mutate(c,p);
 });
}
test('9D-24 maintenance derives current contact gap from actual independent meetings',()=>{
 const t=advanceTo(maintenanceFixture(),22*1440+480),before=JSON.stringify(t);
 const r=friendshipMaintenanceNetwork(t,'npc:1')[0];
 assert.equal(r.completedIndependentDays,3);assert.equal(r.status,'developing-friendship');assert.equal(r.gapDays,0);assert.equal(r.contactDue,false);assert.equal(r.mutualContactWindow,false);
 assert.equal(JSON.stringify(t),before);
});
test('9D-24 both individual minimum contact intervals are respected',()=>{
 const s=advanceTo(maintenanceFixture(),22*1440+480);
 s.profiles['npc:2'].culturePolicy.friendshipMaintenance.minGapDays=3;
 const t=advanceTo(s,23*1440+600);
 assert.equal(t.culture.completed.filter(q=>q.eventId==='maintenance:23').length,0);
 assert.equal(friendshipMaintenanceNetwork(t,'npc:1')[0].mutualContactWindow,false);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-24 maintenance event completes through existing independent meeting observer',()=>{
 const t=advanceTo(maintenanceFixture(),23*1440+600);
 assert.equal(t.culture.completed.filter(q=>q.eventId==='maintenance:23').length,1);
 assert.equal(friendshipMaintenanceNetwork(t,'npc:1')[0].completedIndependentDays,4);
 assert.equal(friendshipMaintenanceNetwork(t,'npc:1')[0].gapDays,0);
 assert.equal(t.calendar.agents['npc:1'].memory.filter(m=>m.kind==='independent-meeting').length,4);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
function quietMaintenance(){
 const t=advanceTo(maintenanceFixture(),22*1440+480);
 delete t.calendar.catalog['maintenance:23'];
 for(const id of Object.keys(t.profiles)){
  t.calendar.agents[id].balanceOre+=500000;
  t.economy.accounts[id].openingBalanceOre+=500000;
 }
 return t;
}
test('9D-24 inactivity weakens trust and makes a historically established connection dormant',()=>{
 const s=quietMaintenance(),prior=friendshipMaintenanceNetwork(s,'npc:1')[0];
 const t=advanceTo(s,39*1440+480),r=friendshipMaintenanceNetwork(t,'npc:1')[0];
 assert.equal(r.completedIndependentDays,3);assert.equal(r.status,'dormant');assert.equal(r.contactDue,true);assert.ok(r.mutualTrust<prior.mutualTrust);
 assert.equal(r.lastContactMinute,prior.lastContactMinute);assert.ok(r.gapDays>=14);
});
test('9D-24 dormant relationship can reconnect without discarding its prior history',()=>{
 const s=advanceTo(quietMaintenance(),39*1440+360),prior=friendshipMaintenanceNetwork(s,'npc:1')[0];
 s.calendar.catalog.reconnect={id:'reconnect',kind:'culture',topicId:'literature',placeId:'cafe',startMinute:39*1440+420,durationMinutes:30,priceOre:5000,admission:true,syntheticAdmission:true,syntheticExactPrice:true,syntheticIndependentMeeting:true,syntheticFriendshipMaintenance:true};
 const t=advanceTo(s,39*1440+480),r=friendshipMaintenanceNetwork(t,'npc:1')[0];
 assert.equal(t.culture.completed.filter(q=>q.eventId==='reconnect').length,1);
 assert.equal(r.completedIndependentDays,4);assert.ok(r.mutualTrust>prior.mutualTrust);assert.equal(r.gapDays,0);assert.equal(r.contactDue,false);assert.ok(r.status!=='dormant');
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-24 contact preference is directional and overdue contact never overrides blocking',()=>{
 const s=advanceTo(quietMaintenance(),26*1440+480);
 s.profiles['npc:2'].culturePolicy.friendshipMaintenance.preferredGapDays=10;
 assert.equal(friendshipMaintenanceNetwork(s,'npc:1')[0].contactDue,true);
 assert.equal(friendshipMaintenanceNetwork(s,'npc:2')[0].contactDue,false);
 s.profiles['npc:2'].socialPolicy.blockedIds=['npc:1'];
 assert.equal(friendshipMaintenanceNetwork(s,'npc:1').length,0);
 assert.equal(friendshipMaintenanceNetwork(s,'npc:2').length,0);
});
test('9D-24 maintenance decisions and social history survive reload mid-outing',()=>{
 const s=advanceTo(maintenanceFixture(),22*1440+480),a=advanceTo(s,23*1440+600);
 const b=advanceTo(JSON.parse(JSON.stringify(advanceTo(s,23*1440+550))),23*1440+600);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.social,b.social);assert.deepEqual(a.culture,b.culture);assert.deepEqual(a.economy,b.economy);
});

test('9D-24 seven actual independent meeting days and mutual trust derive close friendship',()=>{
 const s=maintenanceFixture(3,(c,p)=>{
  for(const a of Object.values(c.agents))a.balanceOre=300000;
  for(let d=24;d<=30;d+=2)c.catalog['maintenance:'+d]={...c.catalog['maintenance:23'],id:'maintenance:'+d,startMinute:d*1440+660};
 });
 const t=advanceTo(s,30*1440+840),r=friendshipMaintenanceNetwork(t,'npc:1')[0];
 assert.ok(r.completedIndependentDays>=7);assert.ok(r.mutualTrust>=.6);assert.equal(r.status,'close-friendship');
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-24 overdue contact priority favors the less recently seen acquaintance without inventing trust',()=>{
 const s=advanceTo(quietMaintenance(),30*1440+360);
 // Fixture-only history for a second independent acquaintance.
 for(const [a,b] of [['npc:1','npc:0'],['npc:0','npc:1']]){
  s.social.edges[JSON.stringify([a,b])]={from:a,to:b,events:[
   {id:'other-intro',kind:'friend-introduction',minute:23*1440+450,step:.08},
   ...[24,25,26,27,28].map(d=>({id:'other:'+d,kind:'independent-meeting',minute:d*1440+450,step:.08}))
  ]};
 }
 assert.ok(relationship(s,'npc:1','npc:0').trust>relationship(s,'npc:1','npc:2').trust);
 assert.ok(maintenancePriority(s,'npc:1','npc:2')>maintenancePriority(s,'npc:1','npc:0'));
 assert.equal(friendshipMaintenanceNetwork(s,'npc:1').find(r=>r.partnerId==='npc:2').contactDue,true);
});

test('9D-25 social week combines actual introduction, independent culture and distinct personal contexts',()=>{
 const t=advanceTo(maintenanceFixture(),20*1440+480),before=JSON.stringify(t),r=socialWeek(t,'npc:1',{week:2});
 assert.equal(r.days.length,7);
 assert.equal(r.days[5].socialMinutes,30);assert.equal(r.days[6].socialMinutes,30);
 assert.equal(r.totals.socialMinutes,60);
 assert.equal(r.network.find(p=>p.partnerId==='npc:2').completedSharedMinutes,60);
 assert.equal(r.network.find(p=>p.partnerId==='npc:2').status,'independent-acquaintance');
 assert.deepEqual(r.network.find(p=>p.partnerId==='npc:2').contexts,['culture','group','independent']);
 assert.equal(r.network.find(p=>p.partnerId==='npc:0').completedSharedMinutes,30);
 assert.equal(JSON.stringify(t),before);
});
test('9D-25 weekly occupation and actual debits reconcile to individual calendar legs',()=>{
 const t=advanceTo(maintenanceFixture(),20*1440+480),id='npc:1',r=socialWeek(t,id,{week:2});
 const legs=t.calendar.legs.filter(l=>l.actorId===id&&l.status!=='cancelled'&&l.start>=14*1440&&l.start<21*1440);
 assert.equal(r.totals.occupiedMinutes,legs.reduce((n,l)=>n+l.end-l.start,0));
 assert.equal(r.totals.spentOre,legs.filter(l=>l.status==='completed'||l.status==='active').reduce((n,l)=>n+l.priceOre,0));
 assert.equal(r.totals.reservedOre,legs.filter(l=>l.status==='pending').reduce((n,l)=>n+l.priceOre,0));
 assert.equal(r.totals.occupiedMinutes+r.totals.unallocatedMinutes,10080);
 assert.ok(r.days.every(d=>d.occupiedMinutes+d.unallocatedMinutes===1440));
 assert.ok(reconcileEconomy(t,id).ok);
});
test('9D-25 tentative culture plan occupies no minutes or budget',()=>{
 const t=advanceTo(maintenanceFixture(),20*1440+1),id='npc:1',r=socialWeek(t,id,{week:2});
 const q=r.days[6].tentative.find(q=>q.eventId==='independent:20');assert.ok(q);assert.equal(q.status,'tentative-not-reserved');
 assert.equal(r.days[6].activities.filter(a=>a.eventId==='independent:20').length,0);
 assert.equal(r.days[6].socialMinutes,0);
});
test('9D-25 reserved social activity is separated from completed shared time',()=>{
 const t=advanceTo(maintenanceFixture(),20*1440+361),r=socialWeek(t,'npc:1',{week:2});
 const p=r.network.find(p=>p.partnerId==='npc:2');
 assert.equal(p.completedSharedMinutes,30);assert.equal(p.bookedSharedMinutes,30);
 assert.ok(r.days[6].activities.some(a=>a.eventId==='independent:20'&&a.status==='pending'));
});
test('9D-25 work, travel and rest are separate from social activity and unallocated time',()=>{
 const t=advancePilot(continuousShiftFixture(),1260),r=socialWeek(t,'npc:0');
 assert.equal(r.days[0].workMinutes,330);assert.equal(r.days[0].travelMinutes,20);assert.equal(r.days[0].socialMinutes,0);
 assert.equal(r.totals.occupiedMinutes+r.totals.unallocatedMinutes,10080);
 assert.equal(r.network.length,0);
});
test('9D-25 blocked partner hidden from network without deleting completed calendar evidence',()=>{
 const t=advanceTo(maintenanceFixture(),20*1440+480);
 t.profiles['npc:2'].socialPolicy.blockedIds=['npc:1'];
 const r=socialWeek(t,'npc:1',{week:2});
 assert.ok(!r.network.some(p=>p.partnerId==='npc:2'));assert.equal(r.totals.socialMinutes,60);
 assert.ok(r.days[6].activities.some(a=>a.participants.includes('npc:2')));
});
test('9D-25 invalid week or actor is rejected and projection survives JSON reload',()=>{
 const t=advanceTo(maintenanceFixture(),20*1440+480);
 assert.throws(()=>socialWeek(t,'missing'));assert.throws(()=>socialWeek(t,'npc:1',{week:-1}));
 assert.deepEqual(socialWeek(t,'npc:1'),socialWeek(JSON.parse(JSON.stringify(t)),'npc:1'));
});
test('9D-25 personal social weeks for 108 participants never duplicate individual accounting',()=>{
 const t=advanceTo(independentFixture(108),20*1440+480),ids=Object.keys(t.profiles);
 const rows=ids.map(id=>socialWeek(t,id,{week:2}));
 assert.equal(rows.reduce((n,r)=>n+r.totals.socialMinutes,0),5400);
 assert.equal(rows.filter(r=>r.network.some(p=>p.status==='independent-acquaintance')).length,72);
 assert.ok(rows.every(r=>r.totals.occupiedMinutes+r.totals.unallocatedMinutes===10080&&reconcileEconomy(t,r.actorId).ok));
});

function futureCalendarFixture(){
 const w={minute:0,agents:{a:{kind:'npc'},b:{kind:'npc'}},legs:[],catalog:{},places:{cafe:{socialAllowed:true}}};
 const profiles={a:{economyPolicy:{work:{weekdays:[1],startMinute:540,endMinute:960}}},b:{economyPolicy:{}}};
 const e={id:'future',kind:'culture',placeId:'cafe',startMinute:1440+600,durationMinutes:30,priceOre:1000};
 return {s:{calendar:w,profiles},e};
}
test('9D-26 future work conflict is directional and does not create reservations',()=>{
 const {s,e}=futureCalendarFixture(),before=JSON.stringify(s);
 const a=futureCultureCalendarReview(s,'a',e),b=futureCultureCalendarReview(s,'b',e);
 assert.equal(a.status,'known-conflict');assert.deepEqual(a.conflicts,[{kind:'work',day:1}]);
 assert.equal(b.status,'no-known-conflict');assert.equal(b.reservationCreated,false);assert.equal(JSON.stringify(s),before);
});
test('9D-26 pending and active calendar legs conflict, cancelled and touching legs do not',()=>{
 const {s,e}=futureCalendarFixture();
 s.calendar.legs=[
  {actorId:'b',id:'pending',status:'pending',start:e.startMinute-1,end:e.startMinute+1},
  {actorId:'b',id:'active',status:'active',start:e.startMinute,end:e.startMinute+30},
  {actorId:'b',id:'cancelled',status:'cancelled',start:e.startMinute,end:e.startMinute+30},
  {actorId:'b',id:'touch',status:'pending',start:e.startMinute+30,end:e.startMinute+60},
  {actorId:'a',id:'other',status:'pending',start:e.startMinute,end:e.startMinute+30}];
 assert.deepEqual(futureCultureCalendarReview(s,'b',e).conflicts,[{kind:'calendar',id:'active'},{kind:'calendar',id:'pending'}]);
});
test('9D-26 extended evening includes meal intervals in conflict review',()=>{
 const {s,e}=futureCalendarFixture();
 e.syntheticEvening=true;e.startMinute=1440+1000;e.mealBeforeId='dinner';
 s.calendar.catalog.dinner={id:'dinner',kind:'culture-meal',placeId:'cafe',startMinute:1440+930,durationMinutes:30,priceOre:2000,syntheticExactPrice:true,syntheticAdmission:true,relief:40};
 const r=futureCultureCalendarReview(s,'a',e);
 assert.equal(r.startMinute,1440+930);assert.equal(r.endMinute,1440+1030);assert.equal(r.status,'known-conflict');
});
test('9D-26 past or invalid extended plan is not interpreted as free time',()=>{
 const {s,e}=futureCalendarFixture();s.calendar.minute=e.startMinute+1;
 assert.equal(futureCultureCalendarReview(s,'b',e).status,'unreviewable');
 s.calendar.minute=0;e.syntheticEvening=true;e.mealBeforeId='missing';
 assert.equal(futureCultureCalendarReview(s,'b',e).status,'unreviewable');
});
test('9D-26 work conflict at midnight checks the actual next weekday',()=>{
 const {s,e}=futureCalendarFixture();s.profiles.a.economyPolicy.work={weekdays:[1],startMinute:0,endMinute:60};
 e.startMinute=1430;e.durationMinutes=40;
 assert.deepEqual(futureCultureCalendarReview(s,'a',e).conflicts,[{kind:'work',day:1}]);
});
test('9D-26 opt-in planner avoids known work conflicts without reserving money or time',()=>{
 const s=advanceTo(maintenanceFixture(),19*1440+480);
 const e=s.calendar.catalog['independent:20'];
 assert.ok(e);
 // Clear existing intentions in the test fixture, then exercise the real planner.
 s.culture.futurePlans=[];delete s.culture.lastFuturePlanDay;
 for(const id of ['npc:1','npc:2']){
  const p=s.profiles[id];p.culturePolicy.advancePlanning=true;p.culturePolicy.calendarAwareAdvancePlanning=true;
  p.economyPolicy.work={weekdays:[20%7],startMinute:0,endMinute:1440};
 }
 const before=JSON.stringify(s.calendar);
 planFutureCulture(s);
 assert.ok(!s.culture.futurePlans.some(q=>q.eventId===e.id&&q.members.includes('npc:1')));
 assert.equal(JSON.stringify(s.calendar),before);
});

function familyFixture(count=2,mutate=()=>{}){
 const {c,profiles}=rhythmFixture(count);
 c.places.guesthome={opening:[[0,10080]],capacity:count};
 c.routes.push({id:'family-out',from:'guesthome',to:'home',mode:'walk',minutes:15,costOre:500},{id:'family-back',from:'home',to:'guesthome',mode:'walk',minutes:20,costOre:700});
 for(let i=0;i<count;i++){
  const id='npc:'+i,p=profiles[id],host='npc:'+(i-i%2),eventId='family:'+Math.floor(i/2);
  p.familyPolicy={synthetic:true,adult:true,parentIds:i%2?[host]:[],visitEventIds:[eventId],blockedIds:[],initiative:1,willingness:1,maxTripOre:5000};
  if(i%2){c.agents[id].homeId='guesthome';c.agents[id].placeId='guesthome';}
  else if(i+1<count)c.catalog[eventId]={id:eventId,kind:'family-visit',placeId:'home',startMinute:420,durationMinutes:30,priceOre:0,familyVisit:{synthetic:true,hostId:id,guestId:'npc:'+(i+1)}};
 }
 mutate(c,profiles);
 return startPilot(c,profiles,{synthetic:true});
}
const familyBookings=s=>s.calendar.bookings.filter(b=>b.id.startsWith('["9d26-family",'));
test('9D-26 adult family parent and sibling roles derive from one authored parent graph',()=>{
 const s=familyFixture(3,(_c,p)=>{p['npc:2'].familyPolicy.parentIds=['npc:0'];});
 const a=familyNetwork(s,'npc:0'),b=familyNetwork(s,'npc:1');
 assert.deepEqual(a.map(r=>[r.partnerId,r.relations]),[['npc:1',['adult-child']],['npc:2',['adult-child']]]);
 assert.deepEqual(b.map(r=>[r.partnerId,r.relations]),[['npc:0',['parent']],['npc:2',['sibling']]]);
 assert.equal(relationship(s,'npc:0','npc:1').trust,0);
 assert.equal(a[0].completedVisits,0);
});
test('9D-26 invalid or cyclic parentage, missing adult opt-in and duplicate parents fail closed',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:1'].familyPolicy.parentIds=['npc:9'];},
  (_c,p)=>{p['npc:0'].familyPolicy.parentIds=['npc:1'];},
  (_c,p)=>{p['npc:1'].familyPolicy.adult=false;},
  (_c,p)=>{p['npc:1'].familyPolicy.parentIds=['npc:0','npc:0'];}
 ])assert.throws(()=>familyFixture(2,mutate));
});
test('9D-26 actual family home visit preserves kinship, personal travel and independent trust',()=>{
 const s=familyFixture(),t=advancePilot(s,480);
 assert.equal(familyBookings(t).length,1);assert.equal(familyBookings(t)[0].status,'completed');
 const b=familyBookings(t)[0],legs=t.calendar.legs.filter(l=>l.bookingId===b.id&&l.actorId==='npc:1');
 assert.deepEqual(legs.map(l=>[l.type,l.start,l.end,l.priceOre]),[['travel-out',405,420,500],['event',420,450,0],['travel-home',450,470,700]]);
 assert.equal(t.calendar.agents['npc:1'].placeId,'guesthome');
 assert.equal(familyNetwork(t,'npc:1')[0].completedVisits,1);assert.equal(familyNetwork(t,'npc:0')[0].completedVisits,1);
 assert.equal(relationship(t,'npc:0','npc:1').trust,0);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 const r=socialWeek(t,'npc:1');assert.equal(r.days[0].socialMinutes,30);assert.equal(r.days[0].familyMinutes,30);assert.equal(r.totals.familyMinutes,30);assert.equal(r.family[0].relations[0],'parent');
});
test('9D-26 accepted family reservation does not count as completed visit before return',()=>{
 const t=advancePilot(familyFixture(),460);
 assert.equal(familyBookings(t)[0].status,'in-progress');
 assert.equal(familyNetwork(t,'npc:1')[0].completedVisits,0);
});
test('9D-26 kinship never overrides refusal, family blocking, affordability or route availability',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:1'].familyPolicy.willingness=0;},
  (_c,p)=>{p['npc:1'].familyPolicy.blockedIds=['npc:0'];},
  (_c,p)=>{p['npc:1'].familyPolicy.maxTripOre=1199;},
  c=>{c.routes=c.routes.filter(r=>r.id!=='family-back');},
  c=>{c.places.home.capacity=1;},
  (_c,p)=>{p['npc:1'].familyPolicy.visitEventIds=[];}
 ]){
  const t=advancePilot(familyFixture(2,mutate),480);
  assert.equal(familyBookings(t).length,0);assert.equal(familyNetwork(t,'npc:1')[0].completedVisits,0);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 }
});
test('9D-26 family memories replay exactly and kinship survives blocked contact',()=>{
 const s=familyFixture(),a=advancePilot(s,480);
 for(const minute of [410,430,460]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),480);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(familyNetwork(a,'npc:1'),familyNetwork(b,'npc:1'));
 }
 a.profiles['npc:1'].familyPolicy.blockedIds=['npc:0'];
 assert.equal(familyNetwork(a,'npc:1')[0].contactAllowed,false);
 assert.equal(familyNetwork(a,'npc:1')[0].completedVisits,1);
});
test('9D-26 108 adult characters complete 54 family visits with separate personal accounts',()=>{
 const t=advancePilot(familyFixture(108),480),ids=Object.keys(t.profiles);
 assert.equal(familyBookings(t).filter(b=>b.status==='completed').length,54);
 assert.ok(ids.every(id=>familyNetwork(t,id).length===1&&familyNetwork(t,id)[0].completedVisits===1&&reconcileEconomy(t,id).ok));
 assert.equal(ids.reduce((n,id)=>n+reconcileEconomy(t,id).spentOre,0),64800);
});

function familyDinnerFixture(pairs=1,mutate=()=>{},day=6){
 const {c,profiles}=hostedFixture(pairs);c.minute=day*1440+960;
 for(let i=0;i<pairs;i++){
  const h='host:'+i,g='guest:'+i,eventId='hosted:'+i;
  for(const id of [h,g])profiles[id].familyPolicy={synthetic:true,adult:true,parentIds:id===g?[h]:[],visitEventIds:[eventId],blockedIds:[],initiative:1,willingness:1,maxTripOre:1000};
  c.catalog[eventId].hostedDinner.familyDinner={synthetic:true,weekdays:[6]};
 }
 mutate(c,profiles);
 return startPilot(c,profiles,{synthetic:true});
}
test('9D-27 Sunday family dinner uses host portions, guest travel and one dinner per person',()=>{
 const s=familyDinnerFixture(),t=advancePilot(s,s.calendar.minute+120),h='host:0',g='guest:0';
 assert.equal(t.calendar.bookings.length,1);assert.equal(t.calendar.bookings[0].status,'completed');
 assert.equal(t.profiles[h].pantry.stock.grain,1);assert.equal(t.profiles[h].cooking.skill,12);
 assert.equal(dailyMeals(t,h).length,1);assert.equal(dailyMeals(t,g).length,1);
 assert.equal(hostedMem(t,h)[0].familyDinner,true);assert.equal(hostedMem(t,g)[0].familyDinner,true);
 assert.equal(familyNetwork(t,h)[0].completedDinners,1);assert.equal(familyNetwork(t,g)[0].completedDinners,1);
 assert.equal(familyNetwork(t,h)[0].completedVisits,0);
 assert.equal(reconcileEconomy(t,h).spentOre,0);assert.equal(reconcileEconomy(t,g).spentOre,1000);
 const r=socialWeek(t,g);assert.equal(r.totals.familyMinutes,40);assert.equal(r.totals.socialMinutes,40);assert.equal(r.totals.travelMinutes,20);
 assert.ok([h,g].every(id=>reconcileEconomy(t,id).ok));
});
test('9D-27 family dinner requires both family and existing hosting permissions and food preferences',()=>{
 for(const mutate of [
  (_c,p)=>{p['guest:0'].familyPolicy.willingness=0;},
  (_c,p)=>{p['guest:0'].familyPolicy.blockedIds=['host:0'];},
  (_c,p)=>{p['guest:0'].familyPolicy.parentIds=[];},
  (_c,p)=>{p['guest:0'].familyPolicy.visitEventIds=[];},
  (_c,p)=>{p['guest:0'].hostingPolicy.acceptedHostIds=[];},
  (_c,p)=>{p['guest:0'].mealRhythm.avoidTags=['grain'];},
  (_c,p)=>{p['guest:0'].familyPolicy.maxTripOre=999;},
  (_c,p)=>{p['host:0'].pantryPolicy.openingStock.grain=1;},
  c=>{c.routes.pop();},
  c=>{c.places['home:0'].capacity=1;}
 ]){
  const s=familyDinnerFixture(1,mutate),t=advancePilot(s,s.calendar.minute+120);
  assert.equal(t.calendar.bookings.length,0);
  assert.equal(hostedMem(t,'host:0').length,0);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 }
});
test('9D-27 authored family weekday blocks dinner on Saturday',()=>{
 const s=familyDinnerFixture(1,()=>{},5),t=advancePilot(s,s.calendar.minute+120);
 assert.equal(t.calendar.bookings.length,0);assert.equal(t.profiles['host:0'].pantry.stock.grain,3);
});
test('9D-27 family meal replay preserves portions, expenses and episodic memories',()=>{
 const s=familyDinnerFixture(),now=s.calendar.minute,a=advancePilot(s,now+120);
 for(const delta of [5,25,55]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,now+delta))),now+120);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(a.profiles['host:0'].pantry,b.profiles['host:0'].pantry);
 }
});
test('9D-27 two matching family Sunday memories derive a possible third dinner, not a reservation',()=>{
 const s=familyDinnerFixture(1,()=>{},20),h='host:0',g='guest:0';
 for(const day of [6,13])for(const [id,other,role] of [[h,g,'host'],[g,h,'guest']])s.calendar.agents[id].memory.push({eventId:JSON.stringify(['fixture-family',day,id]),kind:'hosted-dinner',role,hostId:h,participants:[other],recipeId:'shared-dinner',placeId:'home:0',minute:day*1440+1010,priceOre:0,familyDinner:true,outcome:'completed'});
 const before=JSON.stringify(s),r=weeklyDinnerTraditions(s,h,{familyOnly:true});
 assert.equal(r.length,1);assert.equal(r[0].completedWeeks,2);assert.equal(r[0].due,true);
 assert.equal(gastronomicWeek(s,h).days[6].mealWindows.find(m=>m.slot==='dinner').familyTraditions[0].partnerId,g);
 assert.equal(JSON.stringify(s),before);assert.equal(s.calendar.bookings.length,0);
 const t=advancePilot(s,s.calendar.minute+120);
 assert.equal(t.calendar.bookings.length,1);assert.equal(weeklyDinnerTraditions(t,h,{familyOnly:true})[0].completedWeeks,3);
});
test('9D-27 ordinary dinner history does not create a family tradition',()=>{
 const s=familyDinnerFixture(1,()=>{},20),h='host:0',g='guest:0';
 for(const day of [6,13])for(const [id,other,role] of [[h,g,'host'],[g,h,'guest']])s.calendar.agents[id].memory.push({eventId:JSON.stringify(['fixture-ordinary',day,id]),kind:'hosted-dinner',role,hostId:h,participants:[other],recipeId:'shared-dinner',placeId:'home:0',minute:day*1440+1010,priceOre:0,outcome:'completed'});
 assert.equal(weeklyDinnerTraditions(s,h).length,1);assert.equal(weeklyDinnerTraditions(s,h,{familyOnly:true}).length,0);
});
test('9D-27 108 adults complete 54 Sunday family dinners and reconcile their own expenses',()=>{
 const s=familyDinnerFixture(54),t=advancePilot(s,s.calendar.minute+120),ids=Object.keys(t.profiles);
 assert.equal(t.calendar.bookings.filter(b=>b.status==='completed').length,54);
 assert.ok(ids.every(id=>dailyMeals(t,id).length===1&&familyNetwork(t,id)[0].completedDinners===1&&reconcileEconomy(t,id).ok));
 assert.equal(ids.reduce((n,id)=>n+reconcileEconomy(t,id).spentOre,0),54000);
 assert.equal(ids.reduce((n,id)=>n+socialWeek(t,id).totals.familyMinutes,0),4320);
});

function familySupportFixture(count=2,mutate=()=>{}){
 return familyFixture(count,(c,p)=>{
  for(let i=0;i<count;i++){
   const id='npc:'+i,eventId='family:'+Math.floor(i/2),policy=p[id].familyPolicy;
   policy.visitEventIds=[];
   policy.support={synthetic:true,offerEventIds:i%2?[eventId]:[],requestEventIds:i%2?[]:[eventId],maxDailyHelpMinutes:60};
   if(i%2===0&&i+1<count){
    const e=c.catalog[eventId];
    e.kind='family-support';delete e.familyVisit;
    e.familySupport={synthetic:true,helperId:'npc:'+(i+1),recipientId:id,task:'household-help'};
   }
  }
  mutate(c,p);
 });
}
const supportBookings=s=>s.calendar.bookings.filter(b=>b.id.startsWith('["9d28-support",'));
test('9D-28 adult offspring provides actual practical help with personal travel and directional memories',()=>{
 const t=advancePilot(familySupportFixture(),480),h='npc:1',r='npc:0';
 assert.equal(supportBookings(t).length,1);assert.equal(supportBookings(t)[0].status,'completed');
 assert.equal(familyNetwork(t,h)[0].helpGivenMinutes,30);
 assert.equal(familyNetwork(t,r)[0].helpReceivedMinutes,30);
 assert.equal(familyNetwork(t,r)[0].completedVisits,0);
 assert.equal(relationship(t,h,r).trust,0);
 assert.equal(reconcileEconomy(t,h).spentOre,1200);assert.equal(reconcileEconomy(t,r).spentOre,0);
 assert.ok([h,r].every(id=>reconcileEconomy(t,id).ok));
 const w=socialWeek(t,h);assert.equal(w.totals.careGivenMinutes,30);assert.equal(w.totals.careReceivedMinutes,0);assert.equal(w.totals.familyMinutes,30);assert.equal(w.totals.socialMinutes,30);assert.equal(w.totals.travelMinutes,35);
 assert.equal(socialWeek(t,r).totals.careReceivedMinutes,30);
});
test('9D-28 support reservation does not credit assistance before completed journey',()=>{
 const t=advancePilot(familySupportFixture(),460);
 assert.equal(supportBookings(t)[0].status,'in-progress');
 assert.equal(familyNetwork(t,'npc:1')[0].helpGivenMinutes,0);
});
test('9D-28 family help requires explicit offer, request, willingness, budget and feasible route',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:1'].familyPolicy.support.offerEventIds=[];},
  (_c,p)=>{p['npc:0'].familyPolicy.support.requestEventIds=[];},
  (_c,p)=>{p['npc:0'].familyPolicy.willingness=0;},
  (_c,p)=>{p['npc:1'].familyPolicy.blockedIds=['npc:0'];},
  (_c,p)=>{p['npc:1'].familyPolicy.maxTripOre=1199;},
  (_c,p)=>{p['npc:1'].familyPolicy.support.maxDailyHelpMinutes=15;},
  c=>{c.routes=c.routes.filter(r=>r.id!=='family-back');},
  c=>{c.catalog['family:0'].familySupport.task='medical-treatment';},
  c=>{c.catalog['family:0'].priceOre=100;},
  c=>{c.places.home.capacity=1;}
 ]){
  const t=advancePilot(familySupportFixture(2,mutate),480);
  assert.equal(supportBookings(t).length,0);
  assert.equal(familyNetwork(t,'npc:1')[0].helpGivenMinutes,0);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 }
});
test('9D-28 invalid support policy fails closed',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:1'].familyPolicy.support.maxDailyHelpMinutes=181;},
  (_c,p)=>{p['npc:1'].familyPolicy.support.offerEventIds=['family:0','family:0'];},
  (_c,p)=>{p['npc:0'].familyPolicy.support.synthetic=false;}
 ])assert.throws(()=>familySupportFixture(2,mutate));
});
test('9D-28 cumulative daily assistance ceiling prevents second otherwise available task',()=>{
 const s=familySupportFixture(2,(c,p)=>{
  c.catalog.second={...c.catalog['family:0'],id:'second',startMinute:540,durationMinutes:45};
  p['npc:1'].familyPolicy.support.offerEventIds.push('second');
  p['npc:0'].familyPolicy.support.requestEventIds.push('second');
 });
 const t=advancePilot(s,600);
 assert.equal(supportBookings(t).length,1);
 assert.equal(familyNetwork(t,'npc:1')[0].helpGivenMinutes,30);
});
test('9D-28 replay at each trip segment preserves family support and individual accounts',()=>{
 const s=familySupportFixture(),a=advancePilot(s,480);
 for(const minute of [410,430,460]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),480);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
  assert.deepEqual(familyNetwork(a,'npc:1'),familyNetwork(b,'npc:1'));
 }
});
test('9D-28 108 adults complete 54 support tasks and reconcile separate care roles and costs',()=>{
 const t=advancePilot(familySupportFixture(108),480),ids=Object.keys(t.profiles);
 assert.equal(supportBookings(t).filter(b=>b.status==='completed').length,54);
 assert.equal(ids.reduce((n,id)=>n+socialWeek(t,id).totals.careGivenMinutes,0),1620);
 assert.equal(ids.reduce((n,id)=>n+socialWeek(t,id).totals.careReceivedMinutes,0),1620);
 assert.equal(ids.reduce((n,id)=>n+reconcileEconomy(t,id).spentOre,0),64800);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
});

function foodSupportFixture(count=2,mutate=()=>{}){
 return familySupportFixture(count,(c,p)=>{
  for(let i=0;i<count;i++){
   const id='npc:'+i,q=p[id];
   q.pantryPolicy={synthetic:true,openingStock:{grain:i%2?5:1},maxUnits:8,reorderUnits:0,maxTripOre:1000,dailyBudgetOre:1000};
   q.cookingPolicy={synthetic:true,initialSkill:10,skillGain:1,shelfLifeMinutes:{grain:i%2?720:1440}};
   q.familyPolicy.support.foodSharing={synthetic:true,minRetainedUnits:2,maxDailyGiftUnits:2};
   if(i%2===0&&i+1<count)Object.assign(c.catalog['family:'+Math.floor(i/2)].familySupport,{task:'food-delivery',foodUnits:{grain:2},foodTags:['grain']});
  }
  mutate(c,p);
 });
}
const transfers=(s,id)=>s.calendar.agents[id].memory.filter(m=>m.kind==='family-food-transfer');
test('9D-29 actual food delivery moves dated lots without creating stock or cash',()=>{
 const t=advancePilot(foodSupportFixture(),480),h='npc:1',r='npc:0';
 assert.equal(supportBookings(t).length,1);
 assert.equal(t.profiles[h].pantry.stock.grain,3);assert.equal(t.profiles[r].pantry.stock.grain,3);
 assert.equal(transfers(t,h).length,1);assert.equal(transfers(t,r).length,1);
 assert.equal(transfers(t,h)[0].role,'donor');assert.equal(transfers(t,r)[0].role,'recipient');
 assert.deepEqual(transfers(t,r)[0].lots,[{ingredient:'grain',units:2,expires:1080}]);
 assert.equal(reconcileEconomy(t,h).spentOre,1200);assert.equal(reconcileEconomy(t,r).spentOre,0);
 assert.ok([h,r].every(id=>reconcileEconomy(t,id).ok));
});
test('9D-29 food is not transferred during reservation or outward travel',()=>{
 const t=advancePilot(foodSupportFixture(),430);
 assert.equal(t.profiles['npc:1'].pantry.stock.grain,5);assert.equal(t.profiles['npc:0'].pantry.stock.grain,1);
 assert.equal(transfers(t,'npc:1').length,0);
});
test('9D-29 retained stock, daily cap, expiry, capacity, preference and mutual permission prevent invalid gifts',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:1'].familyPolicy.support.foodSharing.minRetainedUnits=4;},
  (_c,p)=>{p['npc:1'].familyPolicy.support.foodSharing.maxDailyGiftUnits=1;},
  (_c,p)=>{p['npc:1'].cookingPolicy.shelfLifeMinutes.grain=90;},
  (_c,p)=>{p['npc:0'].pantryPolicy.maxUnits=2;},
  (_c,p)=>{p['npc:0'].mealRhythm.avoidTags=['grain'];},
  (_c,p)=>{delete p['npc:0'].familyPolicy.support.foodSharing;},
  c=>{c.catalog['family:0'].familySupport.foodUnits={unknown:1};}
 ]){
  const t=advancePilot(foodSupportFixture(2,mutate),480);
  assert.equal(supportBookings(t).length,0);assert.equal(transfers(t,'npc:1').length,0);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 }
});
test('9D-29 gifted inventory retains original expiry instead of resetting shelf life',()=>{
 const t=advancePilot(foodSupportFixture(),480),u=advancePilot(t,1080);
 assert.equal(u.profiles['npc:0'].cooking.wastedUnits,2);
 assert.equal(u.profiles['npc:0'].pantry.stock.grain,1);
 assert.equal(u.profiles['npc:1'].cooking.wastedUnits,3);
});
test('9D-29 gift replay across travel and delivery keeps both inventories and accounts identical',()=>{
 const s=foodSupportFixture(),a=advancePilot(s,480);
 for(const minute of [410,430,460]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),480);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
  for(const id of Object.keys(a.profiles)){assert.deepEqual(a.profiles[id].pantry,b.profiles[id].pantry);assert.deepEqual(a.profiles[id].cooking,b.profiles[id].cooking);}
 }
});
test('9D-29 108 adults transfer 108 existing food units through 54 completed deliveries',()=>{
 const t=advancePilot(foodSupportFixture(108),480),ids=Object.keys(t.profiles);
 assert.equal(supportBookings(t).filter(b=>b.status==='completed').length,54);
 assert.equal(ids.reduce((n,id)=>n+t.profiles[id].pantry.stock.grain,0),324);
 assert.equal(ids.filter(id=>transfers(t,id).length===1).length,108);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
 assert.equal(ids.reduce((n,id)=>n+reconcileEconomy(t,id).spentOre,0),64800);
});

function cashFamilyFixture(count=2,mutate=()=>{}){
 return familyFixture(count,(c,p)=>{
  for(let i=0;i<count;i++){
   const id='npc:'+i,donor=i%2===1,partner='npc:'+(donor?i-1:i+1),q=p[id];
   q.familyPolicy.visitEventIds=[];
   q.familyPolicy.cashSharing={synthetic:true,donorIds:donor?[]:[partner],recipientIds:donor?[partner]:[],maxDailyGiftOre:5000,maxWeeklyGiftOre:12000,targetBalanceOre:20000};
   Object.assign(q.economyPolicy,{foodReserveOre:10000,rentOre:5000,fixedOre:2000,aidDailyCapOre:0});
   c.agents[id].balanceOre=donor?30000:10000;
  }
  mutate(c,p);
 });
}
const giftsOf=(s,id)=>s.economy.accounts[id].entries.filter(e=>e.kind.startsWith('family-gift-'));
test('9D-30 family gift is a paired internal transfer and not wage or public assistance',()=>{
 const s=cashFamilyFixture(),t=advancePilot(s,s.calendar.minute+1),h='npc:1',g='npc:0';
 assert.equal(giftsOf(t,h).length,1);assert.equal(giftsOf(t,g).length,1);
 const a=giftsOf(t,h)[0],b=giftsOf(t,g)[0];assert.equal(a.amountOre,5000);assert.equal(b.amountOre,5000);assert.equal(a.ref,b.ref);
 assert.equal(a.kind,'family-gift-given');assert.equal(b.kind,'family-gift-received');
 assert.equal(reconcileEconomy(t,h).familyGivenOre,5000);assert.equal(reconcileEconomy(t,g).familyReceivedOre,5000);
 assert.equal(reconcileEconomy(t,g).aidOre,0);assert.equal(reconcileEconomy(t,g).earnedOre,0);
 assert.equal(familyNetwork(t,h)[0].cashGivenOre,5000);assert.equal(familyNetwork(t,g)[0].cashReceivedOre,5000);
 assert.ok([h,g].every(id=>reconcileEconomy(t,id).ok));
 assert.equal(Object.keys(t.profiles).reduce((n,id)=>n+t.calendar.agents[id].balanceOre+reconcileEconomy(t,id).spentOre,0),40000);
});
test('9D-30 donor protects food floor, arrears and next fixed-cost cycle',()=>{
 const s=cashFamilyFixture(2,c=>{c.agents['npc:1'].balanceOre=19000;});
 const l=s.economy.accounts['npc:1'];l.billsAssessedOre=1000;l.arrearsOre=1000;
 const t=advancePilot(s,s.calendar.minute+1);
 assert.equal(giftsOf(t,'npc:1')[0].amountOre,1000);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-30 target need limits gift rather than exhausting allowed budget',()=>{
 const s=cashFamilyFixture(2,c=>{c.agents['npc:0'].balanceOre=19000;});
 const t=advancePilot(s,s.calendar.minute+1);
 assert.equal(giftsOf(t,'npc:0')[0].amountOre,1000);
});
test('9D-30 refusal, missing consent, unrelated recipient and protected budget prevent gifts',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:0'].familyPolicy.willingness=0;},
  (_c,p)=>{p['npc:0'].familyPolicy.cashSharing.donorIds=[];},
  (_c,p)=>{p['npc:1'].familyPolicy.blockedIds=['npc:0'];},
  (_c,p)=>{p['npc:1'].familyPolicy.parentIds=[];},
  c=>{c.agents['npc:1'].balanceOre=17000;},
  c=>{c.agents['npc:0'].balanceOre=20000;},
  (_c,p)=>{p['npc:1'].familyPolicy.cashSharing.maxWeeklyGiftOre=0;}
 ]){
  const s=cashFamilyFixture(2,mutate),t=advancePilot(s,s.calendar.minute+1);
  assert.equal(giftsOf(t,'npc:1').length,0);assert.equal(giftsOf(t,'npc:0').length,0);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 }
});
test('9D-30 daily and weekly gift ceilings bind across decisions and days',()=>{
 const s=cashFamilyFixture(2,(c,p)=>{c.agents['npc:1'].balanceOre=100000;p['npc:0'].familyPolicy.cashSharing.targetBalanceOre=50000;});
 const a=advanceTo(s,s.calendar.minute+120);
 const b=advanceTo(a,3*1440+480);
 assert.deepEqual(giftsOf(b,'npc:1').map(e=>e.amountOre),[5000,5000,2000]);
 assert.equal(reconcileEconomy(b,'npc:1').familyGivenOre,12000);
 assert.ok(Object.keys(b.profiles).every(id=>reconcileEconomy(b,id).ok));
});
test('9D-30 paired ledger reconciliation rejects missing or modified counterpart',()=>{
 const s=cashFamilyFixture(),t=advancePilot(s,s.calendar.minute+1);
 giftsOf(t,'npc:0')[0].amountOre++;
 assert.equal(reconcileEconomy(t,'npc:1').ok,false);assert.equal(reconcileEconomy(t,'npc:0').ok,false);
});
test('9D-30 saved state preserves gift idempotency and accounts',()=>{
 const s=cashFamilyFixture(),now=s.calendar.minute,a=advancePilot(s,now+120);
 const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,now+1))),now+120);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
 assert.equal(giftsOf(b,'npc:1').length,1);
});
test('9D-30 108 adults transfer 2700 kroner in 54 balanced internal gifts',()=>{
 const s=cashFamilyFixture(108),t=advancePilot(s,s.calendar.minute+1),ids=Object.keys(t.profiles);
 assert.equal(ids.reduce((n,id)=>n+(reconcileEconomy(t,id).familyGivenOre??0),0),270000);
 assert.equal(ids.reduce((n,id)=>n+(reconcileEconomy(t,id).familyReceivedOre??0),0),270000);
 assert.equal(Object.keys(t.profiles).reduce((n,id)=>n+t.calendar.agents[id].balanceOre+reconcileEconomy(t,id).spentOre,0),2160000);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok&&giftsOf(t,id).length===1));
});

function housingFixture(count=2,mutate=()=>{}){
 const {c,profiles}=rhythmFixture(count);
 c.minute=29*1440+1320;c.catalog={};
 for(let i=0;i<count;i++){
  const id='npc:'+i,j=i-i%2,members=['npc:'+j,'npc:'+(j+1)],p=profiles[id];
  c.agents[id].balanceOre=1000000;
  p.economyPolicy={foodReserveOre:10000,aidDailyCapOre:0,rentOre:i%2?400000:600000,fixedOre:i%2?40000:60000,sharedHousing:{synthetic:true,householdId:'household:'+j,memberIds:members,totalRentOre:1000000,totalFixedOre:100000}};
 }
 mutate(c,profiles);
 return startPilot(c,profiles,{synthetic:true});
}
test('9D-31 shared housing assesses one 11000 kr bill across two personal accounts',()=>{
 const s=housingFixture(),t=advancePilot(s,30*1440),r=sharedHousingReview(t,'npc:0');
 assert.equal(r.totals.cycleShareOre,1100000);assert.equal(r.totals.assessedOre,1100000);assert.equal(r.totals.paidOre,1100000);assert.equal(r.totals.arrearsOre,0);
 assert.equal(t.calendar.agents['npc:0'].balanceOre,340000);assert.equal(t.calendar.agents['npc:1'].balanceOre,560000);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 assert.deepEqual(sharedHousingReview(t,'npc:1'),r);
 const before=JSON.stringify(t);sharedHousingReview(t,'npc:0');assert.equal(JSON.stringify(t),before);
});
test('9D-31 unpaid personal housing share does not become the other residents debt',()=>{
 const t=advancePilot(housingFixture(2,c=>{c.agents['npc:1'].balanceOre=200000;}),30*1440),r=sharedHousingReview(t,'npc:0');
 assert.equal(r.members[0].paidOre,660000);assert.equal(r.members[0].arrearsOre,0);
 assert.equal(r.members[1].paidOre,190000);assert.equal(r.members[1].arrearsOre,250000);
 assert.equal(t.calendar.agents['npc:1'].balanceOre,10000);assert.equal(r.totals.assessedOre,r.totals.paidOre+r.totals.arrearsOre);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-31 inconsistent totals, membership and home fail closed',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:1'].economyPolicy.rentOre++;},
  (_c,p)=>{p['npc:1'].economyPolicy.sharedHousing.totalFixedOre++;},
  (_c,p)=>{delete p['npc:1'].economyPolicy.sharedHousing;},
  (_c,p)=>{p['npc:0'].economyPolicy.sharedHousing.memberIds=['npc:0','npc:0'];},
  c=>{c.agents['npc:1'].homeId='different';}
 ])assert.throws(()=>housingFixture(2,mutate));
});
test('9D-31 same address alone does not infer shared housing',()=>{
 const s=housingFixture(2,(_c,p)=>{for(const x of Object.values(p))delete x.economyPolicy.sharedHousing;});
 assert.equal(sharedHousingReview(s,'npc:0'),null);
});
test('9D-31 persisted contract rejects unilateral changes and keeps exact replay',()=>{
 const s=housingFixture(),a=advancePilot(s,30*1440);
 const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,30*1440-1))),30*1440);
 assert.deepEqual(a.economy,b.economy);assert.deepEqual(a.calendar,b.calendar);
 const c=JSON.parse(JSON.stringify(s));c.profiles['npc:0'].economyPolicy.rentOre--;
 c.profiles['npc:1'].economyPolicy.rentOre++;
 assert.throws(()=>advancePilot(c,30*1440));
});
test('9D-31 two 30-day cycles assess each housing share exactly once',()=>{
 const s=housingFixture(2,c=>{for(const a of Object.values(c.agents))a.balanceOre=3000000;});
 const t=advanceTo(s,60*1440),r=sharedHousingReview(t,'npc:0');
 assert.equal(r.totals.assessedOre,2200000);assert.equal(r.totals.paidOre,2200000);
 assert.equal(t.economy.accounts['npc:0'].entries.filter(e=>e.kind==='bills-assessed').length,2);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-31 108 residents reconcile 54 housing contracts without duplicate bills',()=>{
 const t=advancePilot(housingFixture(108),30*1440),ids=Object.keys(t.profiles);
 assert.equal(t.economy.housingContracts.length,54);
 assert.equal(ids.reduce((n,id)=>n+t.economy.accounts[id].billsAssessedOre,0),59400000);
 assert.equal(ids.reduce((n,id)=>n+reconcileEconomy(t,id).billsPaidOre,0),59400000);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
});

function sharedFoodFixture(count=2,mutate=()=>{}){
 const {c,profiles}=pantryFixture(count);
 for(let i=0;i<count;i++){
  const id='npc:'+i,j=i-i%2,p=profiles[id];
  p.economyPolicy.sharedHousing={synthetic:true,householdId:'food-household:'+j,memberIds:['npc:'+j,'npc:'+(j+1)],totalRentOre:0,totalFixedOre:0,sharedFood:{synthetic:true,weeklyBudgetOre:14000}};
  p.mealRhythm.weeklyBudgetOre=7000;
 }
 mutate(c,profiles);
 return startPilot(c,profiles,{synthetic:true});
}
test('9D-32 agreed food budget shares fund two separate grocery purchases without double debit',()=>{
 const s=sharedFoodFixture(),t=advancePilot(s,1260),r=sharedFoodReview(t,'npc:0');
 assert.equal(r.totals.weeklyBudgetOre,14000);assert.equal(r.totals.spentOre,14000);
 assert.equal(r.totals.groceryOre,12000);assert.equal(r.totals.transportOre,2000);assert.equal(r.totals.remainingOre,0);
 for(const m of r.members){
  assert.equal(m.spentOre,7000);assert.equal(groceryMem(t,m.actorId).length,1);
  assert.equal(consumedMem(t,m.actorId).length,3);assert.ok(reconcileEconomy(t,m.actorId).ok);
 }
 assert.deepEqual(sharedFoodReview(t,'npc:1'),r);
 const before=JSON.stringify(t);sharedFoodReview(t,'npc:0');assert.equal(JSON.stringify(t),before);
});
test('9D-32 pending grocery legs use the same household food allowance as completed legs',()=>{
 const t=advancePilot(sharedFoodFixture(),481),r=sharedFoodReview(t,'npc:0');
 assert.equal(r.totals.spentOre+r.totals.reservedOre,14000);
 assert.ok(r.totals.reservedOre>0);assert.equal(r.totals.remainingOre,0);
});
test('9D-32 unequal food shares bind independently without automatic financial liability',()=>{
 const s=sharedFoodFixture(2,(_c,p)=>{
  p['npc:0'].mealRhythm.weeklyBudgetOre=8000;
  p['npc:1'].mealRhythm.weeklyBudgetOre=6000;
 });
 const t=advancePilot(s,1260),r=sharedFoodReview(t,'npc:1');
 assert.equal(r.members[0].spentOre,7000);assert.equal(r.members[1].spentOre,0);
 assert.equal(r.totals.remainingOre,7000);
 assert.equal(groceryMem(t,'npc:1').length,0);
 assert.ok(r.members.every(m=>reconcileEconomy(t,m.actorId).ok));
});
test('9D-32 shared food budget requires every resident to agree and shares sum exactly',()=>{
 for(const mutate of [
  (_c,p)=>{delete p['npc:1'].economyPolicy.sharedHousing.sharedFood;},
  (_c,p)=>{p['npc:1'].economyPolicy.sharedHousing.sharedFood.weeklyBudgetOre++;},
  (_c,p)=>{p['npc:1'].mealRhythm.weeklyBudgetOre++;},
  (_c,p)=>{delete p['npc:1'].mealRhythm.weeklyBudgetOre;}
 ])assert.throws(()=>sharedFoodFixture(2,mutate));
});
test('9D-32 food shares are immutable across saved-state reload and weekly totals replay exactly',()=>{
 const s=sharedFoodFixture(),a=advancePilot(s,1260),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,500))),1260);
 assert.deepEqual(sharedFoodReview(a,'npc:0'),sharedFoodReview(b,'npc:0'));
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
 const bad=JSON.parse(JSON.stringify(s));bad.profiles['npc:0'].mealRhythm.weeklyBudgetOre++;bad.profiles['npc:1'].mealRhythm.weeklyBudgetOre--;
 assert.throws(()=>advancePilot(bad,480));
});
test('9D-32 shared food week resets allowance without erasing earlier purchases',()=>{
 const s=sharedFoodFixture(),a=advancePilot(s,1260),r=sharedFoodReview(a,'npc:0',{week:1});
 assert.equal(r.totals.spentOre,0);assert.equal(r.totals.reservedOre,0);assert.equal(r.totals.remainingOre,14000);
 assert.equal(sharedFoodReview(a,'npc:0',{week:0}).totals.spentOre,14000);
});
test('9D-32 108 residents in 54 contracts reconcile separate grocery spending and household budgets',()=>{
 const t=advancePilot(sharedFoodFixture(108),1260),ids=Object.keys(t.profiles),reviews=t.economy.housingContracts.map(h=>sharedFoodReview(t,h.members[0]));
 assert.equal(reviews.length,54);
 assert.equal(reviews.reduce((n,r)=>n+r.totals.spentOre,0),756000);
 assert.equal(reviews.reduce((n,r)=>n+r.totals.remainingOre,0),0);
 assert.ok(ids.every(id=>groceryMem(t,id).length===1&&reconcileEconomy(t,id).ok));
});

function sharedPantryFixture(count=2,mutate=()=>{}){
 const {c,profiles}=pantryFixture(count);
 for(let i=0;i<count;i++){
  const id='npc:'+i,j=i-i%2,p=profiles[id];
  p.economyPolicy.sharedHousing={synthetic:true,householdId:'pantry-household:'+j,memberIds:['npc:'+j,'npc:'+(j+1)],totalRentOre:0,totalFixedOre:0,sharedFood:{synthetic:true,weeklyBudgetOre:14000,sharedPantry:{synthetic:true,custodianId:'npc:'+j}}};
  p.mealRhythm.weeklyBudgetOre=7000;
  p.pantryPolicy.openingStock={grain:i%2?0:1};
  p.cookingPolicy={synthetic:true,initialSkill:10,skillGain:1,shelfLifeMinutes:{grain:2880}};
 }
 for(const e of Object.values(c.catalog))if(e.pantryRecipe)e.cookingRecipe={synthetic:true,id:'grain-meal',minimumSkill:0};
 mutate(c,profiles);
 return startPilot(c,profiles,{synthetic:true});
}
test('9D-33 shared pantry has one canonical opening stock and identical read-only resident views',()=>{
 const s=sharedPantryFixture(),a=sharedPantryReview(s,'npc:0'),b=sharedPantryReview(s,'npc:1');
 assert.deepEqual(a,b);assert.equal(a.stock.grain,1);assert.equal(s.profiles['npc:1'].pantry.stock.grain,0);
 a.stock.grain=999;assert.equal(sharedPantryReview(s,'npc:0').stock.grain,1);
});
test('9D-33 one opening portion cannot be simultaneously consumed by two residents',()=>{
 const s=sharedPantryFixture(),t=advancePilot(s,361);
 assert.equal(t.calendar.legs.filter(l=>l.type==='event'&&l.bookingId.includes('9d7-meal')&&l.priceOre===0).length,1);
 assert.equal(sharedPantryReview(t,'npc:1').pendingOperation,true);
 assert.equal(sharedPantryReview(t,'npc:1').stock.grain,1);
 const u=advancePilot(t,390);assert.equal(sharedPantryReview(u,'npc:1').stock.grain,0);
});
test('9D-33 actual resident purchases and meals conserve common stock and preserve individual skill and charges',()=>{
 const s=sharedPantryFixture(),t=advancePilot(s,1260),ids=Object.keys(t.profiles);
 const bought=ids.reduce((n,id)=>n+groceryMem(t,id).reduce((v,m)=>v+m.units.grain,0),0);
 const eaten=ids.reduce((n,id)=>n+consumedMem(t,id).reduce((v,m)=>v+m.units.grain,0),0);
 const r=sharedPantryReview(t,'npc:1');
 assert.ok(bought>0&&eaten>1);assert.equal(r.stock.grain,1+bought-eaten);
 assert.equal(t.profiles['npc:1'].pantry.stock.grain,0);
 assert.equal(r.lots.reduce((n,l)=>n+l.units,0),r.stock.grain);
 for(const id of ids){assert.equal(t.profiles[id].cooking.skill,10+consumedMem(t,id).length);assert.ok(reconcileEconomy(t,id).ok);}
 assert.equal(gastronomicWeek(t,'npc:1').pantry.grain,r.stock.grain);
});
test('9D-33 shared pantry requires unanimous designation, one opening inventory and matching lot policies',()=>{
 for(const mutate of [
  (_c,p)=>{delete p['npc:1'].economyPolicy.sharedHousing.sharedFood.sharedPantry;},
  (_c,p)=>{p['npc:1'].economyPolicy.sharedHousing.sharedFood.sharedPantry.custodianId='npc:1';},
  (_c,p)=>{p['npc:1'].pantryPolicy.openingStock.grain=1;},
  (_c,p)=>{p['npc:1'].pantryPolicy.maxUnits=7;},
  (_c,p)=>{p['npc:1'].cookingPolicy.shelfLifeMinutes.grain=100;}
 ])assert.throws(()=>sharedPantryFixture(2,mutate));
});
test('9D-33 shared pantry survives serialized reload with exact inventory and personal accounts',()=>{
 const s=sharedPantryFixture(),a=advancePilot(s,1260);
 for(const minute of [361,390,500,750]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),1260);
  assert.deepEqual(sharedPantryReview(a,'npc:0'),sharedPantryReview(b,'npc:0'));
  assert.deepEqual(a.economy,b.economy);assert.deepEqual(a.calendar,b.calendar);
 }
});
test('9D-33 expired shared inventory is counted once for the entire household',()=>{
 const s=sharedPantryFixture(2,(c,p)=>{c.catalog={};for(const q of Object.values(p))q.cookingPolicy.shelfLifeMinutes.grain=60;});
 const t=advancePilot(s,480),a=sharedPantryReview(t,'npc:0');
 assert.equal(a.stock.grain,0);assert.equal(a.wastedUnits,1);
 assert.equal(t.profiles['npc:1'].cooking.wastedUnits,0);
});
test('9D-33 108 residents conserve inventory across 54 separate shared pantry contracts',()=>{
 const t=advancePilot(sharedPantryFixture(108),1260),ids=Object.keys(t.profiles);
 assert.equal(t.economy.housingContracts.length,54);
 for(const h of t.economy.housingContracts){
  const bought=h.members.reduce((n,id)=>n+groceryMem(t,id).reduce((v,m)=>v+m.units.grain,0),0);
  const eaten=h.members.reduce((n,id)=>n+consumedMem(t,id).reduce((v,m)=>v+m.units.grain,0),0);
  assert.equal(sharedPantryReview(t,h.members[0]).stock.grain,1+bought-eaten);
 }
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
});

function householdMealFixture(count=2,mutate=()=>{}){
 return sharedPantryFixture(count,(c,p)=>{
  for(const [id,q] of Object.entries(p)){
   q.economyPolicy.sharedHousing.sharedFood.sharedPantry.mealEventIds=['shared-breakfast','shared-dinner'];
   if(Number(id.split(':')[1])%2===0)q.pantryPolicy.openingStock.grain=4;
  }
  for(const slot of ['breakfast','dinner']){
   const id='shared-'+slot;
   c.catalog[id]={...c.catalog[slot+'-home'],id,householdMeal:{synthetic:true}};
  }
  // Isolate the shared meal schedule; no individual lunch or outside food.
  c.catalog=Object.fromEntries(Object.entries(c.catalog).filter(([id])=>id.startsWith('shared-')));
  mutate(c,p);
 });
}
const commonMeals=s=>s.calendar.bookings.filter(b=>b.id.startsWith('["9d34-household-meal",'));
const commonMem=(s,id)=>s.calendar.agents[id].memory.filter(m=>m.kind==='household-meal');
test('9D-34 common breakfast and dinner consume four portions once and alternate the cook',()=>{
 const t=advancePilot(householdMealFixture(),1260),ids=Object.keys(t.profiles);
 assert.equal(commonMeals(t).length,2);assert.ok(commonMeals(t).every(b=>b.status==='completed'&&b.members.length===2));
 assert.equal(sharedPantryReview(t,'npc:0').stock.grain,0);
 for(const id of ids){
  assert.deepEqual(dailyMeals(t,id).map(m=>m.slot),['breakfast','dinner']);
  assert.equal(commonMem(t,id).filter(m=>m.role==='cook').length,1);
  assert.equal(t.profiles[id].cooking.skill,11);
  assert.equal(consumedMem(t,id).reduce((n,m)=>n+m.units.grain,0),2);
  assert.ok(reconcileEconomy(t,id).ok);
 }
 assert.equal(socialWeek(t,'npc:0').totals.socialMinutes,60);
});
test('9D-34 insufficient common stock cannot produce a partial or duplicate meal',()=>{
 const t=advancePilot(householdMealFixture(2,(_c,p)=>{p['npc:0'].pantryPolicy.openingStock.grain=1;}),1260);
 assert.equal(commonMeals(t).length,0);assert.equal(sharedPantryReview(t,'npc:1').stock.grain,1);
 assert.ok(Object.keys(t.profiles).every(id=>dailyMeals(t,id).length===0));
});
test('9D-34 all residents must authorize shared meals and respect their food preferences',()=>{
 assert.throws(()=>householdMealFixture(2,(_c,p)=>{p['npc:1'].economyPolicy.sharedHousing.sharedFood.sharedPantry.mealEventIds=[];}));
 const t=advancePilot(householdMealFixture(2,(_c,p)=>{p['npc:1'].mealRhythm.avoidTags=['grain'];}),1260);
 assert.equal(commonMeals(t).length,0);assert.equal(sharedPantryReview(t,'npc:0').stock.grain,4);
});
test('9D-34 cooking qualification determines the cook rather than inventory custody',()=>{
 const t=advancePilot(householdMealFixture(2,(c,p)=>{p['npc:0'].cookingPolicy.initialSkill=0;for(const e of Object.values(c.catalog))e.cookingRecipe.minimumSkill=5;}),1260);
 assert.equal(commonMeals(t).length,2);assert.equal(commonMem(t,'npc:1').filter(m=>m.role==='cook').length,2);
 assert.equal(t.profiles['npc:0'].cooking.skill,0);assert.equal(t.profiles['npc:1'].cooking.skill,12);
});
test('9D-34 shared meal reservation does not consume stock before event completion and reload is exact',()=>{
 const s=householdMealFixture(),a=advancePilot(s,1260),mid=advancePilot(s,361);
 assert.equal(sharedPantryReview(mid,'npc:1').stock.grain,4);assert.equal(commonMem(mid,'npc:0').length,0);
 for(const minute of [361,380,390,970]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),1260);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(sharedPantryReview(a,'npc:0'),sharedPantryReview(b,'npc:0'));
 }
});
test('9D-34 household meals cannot exceed venue capacity or use expired stock',()=>{
 for(const mutate of [
  c=>{c.places.home.capacity=1;},
  (_c,p)=>{for(const q of Object.values(p))q.cookingPolicy.shelfLifeMinutes.grain=20;}
 ]){
  const t=advancePilot(householdMealFixture(2,mutate),1260);assert.equal(commonMeals(t).length,0);
 }
});
test('9D-34 108 residents in 54 households share 108 meals and consume 216 portions once',()=>{
 const t=advancePilot(householdMealFixture(108),1260),ids=Object.keys(t.profiles);
 assert.equal(commonMeals(t).filter(b=>b.status==='completed').length,108);
 assert.equal(ids.reduce((n,id)=>n+consumedMem(t,id).reduce((v,m)=>v+m.units.grain,0),0),216);
 assert.ok(ids.every(id=>dailyMeals(t,id).length===2&&commonMem(t,id).filter(m=>m.role==='cook').length===1&&reconcileEconomy(t,id).ok));
 assert.ok(t.economy.housingContracts.every(h=>sharedPantryReview(t,h.members[0]).stock.grain===0));
});

function choreFixture(count=2,mutate=()=>{}){
 const {c,profiles}=rhythmFixture(count);c.catalog={};
 for(const [i,task] of ['dishes','cleaning','laundry','tidying'].entries()){
  c.catalog[task]={id:task,kind:'household-chore',placeId:'home',durationMinutes:30,priceOre:0,householdChore:{synthetic:true,task,weekdays:[0],minuteOfDay:420+120*i}};
 }
 for(let i=0;i<count;i++){
  const id='npc:'+i,j=i-i%2,p=profiles[id];p.needs.hunger=0;
  p.economyPolicy.sharedHousing={synthetic:true,householdId:'chore-household:'+j,memberIds:['npc:'+j,'npc:'+(j+1)],totalRentOre:0,totalFixedOre:0,chores:{synthetic:true,eventIds:Object.keys(c.catalog),acceptedEventIds:Object.keys(c.catalog),maxDailyMinutes:90,maxWeeklyMinutes:120}};
 }
 mutate(c,profiles);return startPilot(c,profiles,{synthetic:true});
}
const choresOf=s=>s.calendar.bookings.filter(b=>b.id.startsWith('["9d35-chore",'));
test('9D-35 four unpaid household tasks distributed by actual weekly workload',()=>{
 const t=advancePilot(choreFixture(),840),r=householdWorkReview(t,'npc:0');
 assert.equal(choresOf(t).length,4);assert.ok(choresOf(t).every(b=>b.status==='completed'));
 assert.equal(r.totals.completedMinutes,120);assert.equal(r.totals.completedTasks,4);
 assert.deepEqual(r.members.map(m=>m.completedMinutes),[60,60]);
 for(const id of Object.keys(t.profiles)){
  assert.equal(socialWeek(t,id).totals.houseworkMinutes,60);
  assert.equal(reconcileEconomy(t,id).spentOre,0);assert.equal(reconcileEconomy(t,id).earnedOre,0);assert.ok(reconcileEconomy(t,id).ok);
  assert.equal(t.calendar.agents[id].memory.filter(m=>m.kind==='household-chore').length,2);
 }
 assert.deepEqual(householdWorkReview(t,'npc:1'),r);
});
test('9D-35 reservations are not completed household work',()=>{
 const t=advancePilot(choreFixture(),361),r=householdWorkReview(t,'npc:0');
 assert.equal(r.totals.completedMinutes,0);assert.equal(r.totals.reservedMinutes,30);
 assert.equal(r.totals.completedTasks,0);
});
test('9D-35 daily and weekly caps prevent additional assignments',()=>{
 const t=advancePilot(choreFixture(2,(_c,p)=>{p['npc:0'].economyPolicy.sharedHousing.chores.maxDailyMinutes=30;p['npc:1'].economyPolicy.sharedHousing.chores.maxWeeklyMinutes=30;}),840);
 assert.equal(choresOf(t).length,2);assert.equal(householdWorkReview(t,'npc:0').totals.completedMinutes,60);
});
test('9D-35 preference and fatigue restrict household work without creating compulsory assignments',()=>{
 const t=advancePilot(choreFixture(2,(_c,p)=>{p['npc:0'].economyPolicy.sharedHousing.chores.acceptedEventIds=['dishes'];p['npc:1'].needs.fatigue=90;}),840);
 assert.equal(choresOf(t).length,1);assert.equal(choresOf(t)[0].members[0],'npc:0');
});
test('9D-35 contract rejects missing consent and invalid limits',()=>{
 for(const mutate of [
  (_c,p)=>{delete p['npc:1'].economyPolicy.sharedHousing.chores;},
  (_c,p)=>{p['npc:1'].economyPolicy.sharedHousing.chores.acceptedEventIds=['unagreed'];},
  (_c,p)=>{p['npc:1'].economyPolicy.sharedHousing.chores.maxDailyMinutes=241;}
 ])assert.throws(()=>choreFixture(2,mutate));
});
test('9D-35 saved tasks replay exactly and next week shows no completed work',()=>{
 const s=choreFixture(),a=advancePilot(s,840),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,435))),840);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(householdWorkReview(a,'npc:0'),householdWorkReview(b,'npc:0'));
 assert.equal(householdWorkReview(a,'npc:0',{week:1}).totals.completedMinutes,0);
});
test('9D-35 108 residents complete 216 chores with 6480 minutes and no duplicated payments',()=>{
 const t=advancePilot(choreFixture(108),840),ids=Object.keys(t.profiles);
 assert.equal(choresOf(t).filter(b=>b.status==='completed').length,216);
 assert.equal(t.economy.housingContracts.reduce((n,h)=>n+householdWorkReview(t,h.members[0]).totals.completedMinutes,0),6480);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).spentOre===0&&socialWeek(t,id).totals.houseworkMinutes===60));
});

function needsFixture(count=2,mutate=()=>{}){
 return choreFixture(count,(c,p)=>{
  const row=n=>Object.fromEntries(['cleaning','dishes','laundry','tidying'].map(k=>[k,n]));
  for(const q of Object.values(p))q.economyPolicy.sharedHousing.chores.needs={synthetic:true,opening:row(3),dailyIncrease:row(2),threshold:row(3),relief:row(3),openingSupplies:row(2),suppliesPerTask:row(1),dishesPerHomeMeal:1};
  mutate(c,p);
 });
}
const needTask=(s,id,task)=>householdNeedsReview(s,id).tasks.find(x=>x.task===task);
test('9D-36 completed chores reduce need and supplies exactly once, not at reservation',()=>{
 const s=needsFixture(),pending=advancePilot(s,361);
 assert.equal(needTask(pending,'npc:0','dishes').needUnits,3);
 assert.equal(needTask(pending,'npc:0','dishes').supplies,2);
 assert.equal(needTask(pending,'npc:0','dishes').reservedTasks,1);
 const t=advancePilot(pending,840);
 assert.equal(choresOf(t).length,4);
 for(const q of householdNeedsReview(t,'npc:1').tasks){
  assert.equal(q.needUnits,0);assert.equal(q.supplies,1);assert.equal(q.due,false);
 }
 assert.deepEqual(householdNeedsReview(t,'npc:0'),householdNeedsReview(t,'npc:1'));
});
test('9D-36 clean household skips scheduled opportunities when needs are below thresholds',()=>{
 const s=needsFixture(2,(_c,p)=>{for(const q of Object.values(p))for(const k of Object.keys(q.economyPolicy.sharedHousing.chores.needs.opening))q.economyPolicy.sharedHousing.chores.needs.opening[k]=0;});
 const t=advancePilot(s,840);
 assert.equal(choresOf(t).length,0);
 assert.ok(householdNeedsReview(t,'npc:0').tasks.every(q=>q.supplies===2&&!q.due));
 const u=advanceTo(t,2*1440);
 assert.ok(householdNeedsReview(u,'npc:0').tasks.every(q=>q.needUnits===4&&q.due));
});
test('9D-36 missing consumables prevent otherwise due chores without phantom spending',()=>{
 const t=advancePilot(needsFixture(2,(_c,p)=>{for(const q of Object.values(p))q.economyPolicy.sharedHousing.chores.needs.openingSupplies.dishes=0;}),840);
 assert.equal(choresOf(t).length,3);
 assert.equal(needTask(t,'npc:0','dishes').needUnits,3);
 assert.equal(needTask(t,'npc:0','dishes').suppliesAvailable,false);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).spentOre===0));
});
test('9D-36 two task opportunities cannot reserve the same household need simultaneously',()=>{
 const s=needsFixture(2,(c,p)=>{
  c.catalog['dishes-second']={...c.catalog.dishes,id:'dishes-second',householdChore:{...c.catalog.dishes.householdChore,minuteOfDay:425}};
  for(const q of Object.values(p)){q.economyPolicy.sharedHousing.chores.eventIds.push('dishes-second');q.economyPolicy.sharedHousing.chores.acceptedEventIds.push('dishes-second');}
 });
 const t=advancePilot(s,840);
 assert.equal(choresOf(t).filter(b=>b.eventId.startsWith('dishes')).length,1);
 assert.equal(needTask(t,'npc:0','dishes').supplies,1);
});
test('9D-36 home meal completions create dishwashing need without counting reservations',()=>{
 const s=needsFixture(2,(c,p)=>{
  c.catalog={breakfast:{id:'breakfast',kind:'meal',placeId:'home',durationMinutes:30,priceOre:0,relief:50,dailyMeal:{synthetic:true,slot:'breakfast',setting:'home',foodTags:['grain']}}};
  for(const q of Object.values(p)){
   const policy=q.economyPolicy.sharedHousing.chores;
   policy.eventIds=[];policy.acceptedEventIds=[];policy.needs.opening.dishes=0;q.needs.hunger=60;
  }
 });
 const t=advancePilot(s,361);
 assert.equal(needTask(t,'npc:0','dishes').needUnits,0);
 const u=advancePilot(t,390);
 assert.equal(dailyMeals(u,'npc:0').length+dailyMeals(u,'npc:1').length,2);
 assert.equal(needTask(u,'npc:0','dishes').needUnits,2);
});
test('9D-36 needs policy rejects inconsistent household consent and invalid thresholds',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:0'].economyPolicy.sharedHousing.chores.needs.threshold.dishes=4;},
  (_c,p)=>{for(const q of Object.values(p))q.economyPolicy.sharedHousing.chores.needs.threshold.dishes=0;},
  (_c,p)=>{for(const q of Object.values(p))q.economyPolicy.sharedHousing.chores.needs.openingSupplies.dishes=-1;}
 ])assert.throws(()=>needsFixture(2,mutate));
});
test('9D-36 saved state preserves household needs and supplies, review is read only',()=>{
 const s=needsFixture(),a=advancePilot(s,840),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,435))),840);
 const before=JSON.stringify(a);
 assert.deepEqual(householdNeedsReview(a,'npc:0'),householdNeedsReview(b,'npc:0'));
 assert.equal(JSON.stringify(a),before);
 assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
});
test('9D-36 54 households complete 216 needed tasks with 216 consumed supply units',()=>{
 const t=advancePilot(needsFixture(108),840);
 assert.equal(choresOf(t).filter(b=>b.status==='completed').length,216);
 const reviews=t.economy.housingContracts.map(h=>householdNeedsReview(t,h.members[0]));
 assert.equal(reviews.length,54);
 assert.ok(reviews.every(r=>r.tasks.every(q=>q.needUnits===0&&q.supplies===1)));
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});

function supplyFixture(count=2,mutate=()=>{}){
 return needsFixture(count,(c,p)=>{
  const row=n=>Object.fromEntries(['cleaning','dishes','laundry','tidying'].map(k=>[k,n]));
  c.places.supplyshop={opening:[[0,10080]],capacity:count};
  c.routes.push({id:'supply-out',from:'home',to:'supplyshop',mode:'walk',minutes:10,costOre:500},{id:'supply-back',from:'supplyshop',to:'home',mode:'walk',minutes:10,costOre:500});
  c.catalog.supply={id:'supply',kind:'household-supply',placeId:'supplyshop',durationMinutes:20,priceOre:4000,householdSupply:{synthetic:true,units:{dishes:3}}};
  c.catalog.dishes.householdChore.minuteOfDay=540;
  // Isolate the dishwashing need and the supply shopping trip.
  c.catalog={dishes:c.catalog.dishes,supply:c.catalog.supply};
  for(const q of Object.values(p)){
   const policy=q.economyPolicy.sharedHousing.chores;
   policy.eventIds=['dishes'];policy.acceptedEventIds=['dishes'];
   policy.needs.openingSupplies.dishes=0;
   policy.needs.shopping={synthetic:true,eventIds:['supply'],acceptedEventIds:['supply'],weeklyBudgetOre:10000,personalWeeklyBudgetOre:5000,maxTripOre:5000,reorderUnits:row(0),capacity:row(6)};
  }
  mutate(c,p);
 });
}
const supplyBookings=s=>s.calendar.bookings.filter(b=>b.id.startsWith('["9d37-supply",'));
test('9D-37 actual supply purchase replenishes stock and later enables dishwashing',()=>{
 const s=supplyFixture(),t=advancePilot(s,600),r=householdSupplyReview(t,'npc:0');
 assert.equal(supplyBookings(t).length,1);assert.equal(supplyBookings(t)[0].status,'completed');
 assert.equal(choresOf(t).length,1);assert.equal(choresOf(t)[0].status,'completed');
 assert.equal(r.stock.dishes,2);assert.equal(needTask(t,'npc:0','dishes').needUnits,0);
 assert.equal(r.totals.spentOre,5000);assert.equal(r.totals.completedPurchases,1);assert.equal(r.totals.remainingOre,5000);
 assert.equal(r.members[0].spentOre,5000);assert.equal(r.members[1].spentOre,0);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 assert.equal(reconcileEconomy(t,'npc:0').spentOre,5000);
 assert.equal(reconcileEconomy(t,'npc:1').spentOre,0);
});
test('9D-37 pending supply reservations do not create supplies and reserve the full trip cost',()=>{
 const t=advancePilot(supplyFixture(),361),r=householdSupplyReview(t,'npc:0');
 assert.equal(r.stock.dishes,0);assert.equal(r.totals.completedPurchases,0);
 assert.equal(r.totals.spentOre+r.totals.reservedOre,5000);
 assert.equal(supplyBookings(t).length,1);assert.equal(choresOf(t).length,0);
});
test('9D-37 trip limits, consent, route, capacity and protected cash prevent unsafe supply purchases',()=>{
 for(const mutate of [
  (_c,p)=>{for(const q of Object.values(p))q.economyPolicy.sharedHousing.chores.needs.shopping.maxTripOre=4999;},
  (_c,p)=>{for(const q of Object.values(p))q.economyPolicy.sharedHousing.chores.needs.shopping.acceptedEventIds=[];},
  c=>{c.routes=c.routes.filter(r=>r.id!=='supply-back');},
  (_c,p)=>{for(const q of Object.values(p))q.economyPolicy.sharedHousing.chores.needs.shopping.capacity.dishes=2;},
  (c,p)=>{for(const [id,a] of Object.entries(c.agents))a.balanceOre=p[id].economyPolicy.foodReserveOre;}
 ]){
  const t=advancePilot(supplyFixture(2,mutate),600);
  assert.equal(supplyBookings(t).length,0);assert.equal(choresOf(t).length,0);
  assert.equal(householdSupplyReview(t,'npc:0').stock.dishes,0);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 }
});
test('9D-37 sufficient household supplies prevent redundant shopping',()=>{
 const t=advancePilot(supplyFixture(2,(_c,p)=>{for(const q of Object.values(p))q.economyPolicy.sharedHousing.chores.needs.openingSupplies.dishes=3;}),600);
 assert.equal(supplyBookings(t).length,0);assert.equal(choresOf(t).length,1);
 assert.equal(householdSupplyReview(t,'npc:0').stock.dishes,2);
});
test('9D-37 household supply contracts reject unequal totals and unilateral changes',()=>{
 assert.throws(()=>supplyFixture(2,(_c,p)=>{p['npc:1'].economyPolicy.sharedHousing.chores.needs.shopping.personalWeeklyBudgetOre--;}));
 const s=supplyFixture();s.profiles['npc:1'].economyPolicy.sharedHousing.chores.needs.shopping.maxTripOre--;
 assert.throws(()=>advancePilot(s,600));
});
test('9D-37 replay during travel and shopping preserves stock and separate weekly ledger',()=>{
 const s=supplyFixture(),a=advancePilot(s,600);
 for(const minute of [361,375,390,395]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),600);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
  assert.deepEqual(householdSupplyReview(a,'npc:0'),householdSupplyReview(b,'npc:1'));
 }
 assert.equal(householdSupplyReview(a,'npc:0',{week:1}).totals.spentOre,0);
});
test('9D-37 108 residents in 54 households replenish supplies and reconcile 54 purchase trips',()=>{
 const t=advancePilot(supplyFixture(108),600),ids=Object.keys(t.profiles),reviews=t.economy.housingContracts.map(h=>householdSupplyReview(t,h.members[0]));
 assert.equal(supplyBookings(t).filter(b=>b.status==='completed').length,54);
 assert.equal(choresOf(t).filter(b=>b.status==='completed').length,54);
 assert.equal(reviews.reduce((n,r)=>n+r.totals.spentOre,0),270000);
 assert.equal(reviews.reduce((n,r)=>n+r.stock.dishes,0),108);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
});

function personalCareFixture(count=2,mutate=()=>{}){
 const {c,profiles}=rhythmFixture(count);c.catalog={};
 const row=n=>({shower:n,teeth:n,clothes:n});
 for(const [id,task,slot,start,end,duration] of [
  ['shower','shower','morning',360,480,15],
  ['morning-teeth','teeth','morning',480,600,5],
  ['clothes','clothes','morning',600,720,10],
  ['evening-teeth','teeth','evening',1200,1320,5]
 ])c.catalog[id]={id,kind:'personal-care',placeId:'home',durationMinutes:duration,priceOre:0,personalCare:{synthetic:true,task,slot,windowStart:start,windowEnd:end}};
 for(const p of Object.values(profiles)){
  p.needs.hunger=0;
  p.personalCarePolicy={synthetic:true,eventIds:Object.keys(c.catalog),openingNeed:row(3),increasePer120Minutes:row(1),threshold:row(3),relief:row(6),openingSupplies:row(4),unitsPerUse:row(1),maxDailyMinutes:45};
 }
 mutate(c,profiles);
 return startPilot(c,profiles,{synthetic:true});
}
const careBookings=s=>s.calendar.bookings.filter(b=>b.id.startsWith('["9d38-care",'));
const careTask=(s,id,task)=>personalCareReview(s,id).tasks.find(q=>q.task===task);
test('9D-38 completed personal care routines consume individual supplies and record actual minutes',()=>{
 const t=advancePilot(personalCareFixture(),1320);
 assert.equal(careBookings(t).length,8);
 for(const id of Object.keys(t.profiles)){
  const r=personalCareReview(t,id);
  assert.equal(r.completedRoutines,4);assert.equal(r.completedMinutes,35);assert.equal(r.reservedMinutes,0);
  assert.equal(careTask(t,id,'shower').supplies,3);assert.equal(careTask(t,id,'teeth').supplies,2);assert.equal(careTask(t,id,'clothes').supplies,3);
  assert.equal(socialWeek(t,id).totals.personalCareMinutes,35);
  assert.equal(t.calendar.agents[id].memory.filter(m=>m.kind==='personal-care').length,4);
  assert.equal(reconcileEconomy(t,id).spentOre,0);assert.ok(reconcileEconomy(t,id).ok);
 }
});
test('9D-38 active routine does not reduce need or use supplies until completion',()=>{
 const t=advancePilot(personalCareFixture(),361);
 assert.equal(personalCareReview(t,'npc:0').completedMinutes,0);assert.equal(personalCareReview(t,'npc:0').reservedMinutes,15);
 assert.equal(careTask(t,'npc:0','shower').needUnits,3);assert.equal(careTask(t,'npc:0','shower').supplies,4);
 const u=advancePilot(t,375);
 assert.equal(careTask(u,'npc:0','shower').needUnits,0);assert.equal(careTask(u,'npc:0','shower').supplies,3);
 assert.equal(personalCareReview(u,'npc:0').completedMinutes,15);
});
test('9D-38 hygiene supplies remain personal and missing supplies block only the affected resident',()=>{
 const t=advancePilot(personalCareFixture(2,(_c,p)=>{p['npc:0'].personalCarePolicy.openingSupplies.shower=0;}),1320);
 assert.equal(careTask(t,'npc:0','shower').supplies,0);
 assert.equal(careTask(t,'npc:1','shower').supplies,3);
 assert.equal(personalCareReview(t,'npc:0').completedRoutines,3);
 assert.equal(personalCareReview(t,'npc:1').completedRoutines,4);
});
test('9D-38 accepted routines, daily minute ceiling and need threshold restrict bookings',()=>{
 const t=advancePilot(personalCareFixture(2,(_c,p)=>{
  p['npc:0'].personalCarePolicy.maxDailyMinutes=15;
  p['npc:1'].personalCarePolicy.eventIds=['shower'];
  p['npc:1'].personalCarePolicy.openingNeed.shower=0;
 }),1320);
 assert.equal(personalCareReview(t,'npc:0').completedMinutes,15);
 assert.equal(personalCareReview(t,'npc:1').completedMinutes,0);
});
test('9D-38 malformed or changed private routine policy is rejected',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:0'].personalCarePolicy.threshold.teeth=0;},
  (_c,p)=>{p['npc:0'].personalCarePolicy.openingSupplies.clothes=-1;},
  (_c,p)=>{p['npc:0'].personalCarePolicy.maxDailyMinutes=181;}
 ])assert.throws(()=>personalCareFixture(2,mutate));
 const s=personalCareFixture();s.profiles['npc:0'].personalCarePolicy.openingSupplies.teeth++;
 assert.throws(()=>advancePilot(s,480));
});
test('9D-38 private care state reconstructs exactly after reload and respects capacity',()=>{
 const s=personalCareFixture(),a=advancePilot(s,1320);
 for(const minute of [361,375,482,605,1202]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),1320);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
  assert.deepEqual(personalCareReview(a,'npc:0'),personalCareReview(b,'npc:0'));
 }
 const c=advancePilot(personalCareFixture(2,c=>{c.places.home.capacity=1;}),480);
 assert.equal(careBookings(c).length,1);
});
test('9D-38 108 residents complete 432 private routines and reconcile time and supplies',()=>{
 const t=advancePilot(personalCareFixture(108),1320),ids=Object.keys(t.profiles);
 assert.equal(careBookings(t).filter(b=>b.status==='completed').length,432);
 assert.equal(ids.reduce((n,id)=>n+personalCareReview(t,id).completedMinutes,0),3780);
 assert.ok(ids.every(id=>personalCareReview(t,id).completedRoutines===4&&reconcileEconomy(t,id).ok));
 assert.ok(ids.every(id=>personalCareReview(t,id).tasks.reduce((n,q)=>n+q.supplies,0)===8));
});

function wardrobeFixture(count=2,mutate=()=>{}){
 return needsFixture(count,(c,p)=>{
  const row=n=>({shower:n,teeth:n,clothes:n});
  c.catalog={laundry:c.catalog.laundry};
  c.catalog.laundry.householdChore.minuteOfDay=540;
  c.catalog.laundry.householdChore.wardrobeLaundry={synthetic:true,capacity:2};
  for(const [id,slot,start,end,kind] of [['work-change','morning',360,480,'work'],['casual-change','evening',1200,1320,'casual']]){
   c.catalog[id]={id,kind:'personal-care',placeId:'home',durationMinutes:10,priceOre:0,personalCare:{synthetic:true,task:'clothes',slot,windowStart:start,windowEnd:end,outfitKind:kind}};
  }
  for(const q of Object.values(p)){
   const policy=q.economyPolicy.sharedHousing.chores;
   policy.eventIds=['laundry'];policy.acceptedEventIds=['laundry'];
   policy.needs.opening.laundry=0;policy.needs.dailyIncrease.laundry=0;policy.needs.threshold.laundry=2;
   q.personalCarePolicy={synthetic:true,eventIds:['work-change','casual-change'],openingNeed:row(3),increasePer120Minutes:row(1),threshold:row(3),relief:row(6),openingSupplies:{...row(4),clothes:0},unitsPerUse:{...row(1),clothes:0},maxDailyMinutes:30};
   q.wardrobePolicy={synthetic:true,openingClean:{casual:0,work:1,formal:1},openingWorn:'casual',laundryEventIds:['laundry'],acceptedKinds:['casual','work','formal']};
  }
  mutate(c,p);
 });
}
test('9D-39 wardrobe preserves ownership through clothing changes and actual shared laundry',()=>{
 const s=wardrobeFixture(),t=advancePilot(s,1320);
 assert.equal(choresOf(t).length,1);assert.equal(careBookings(t).length,4);
 for(const id of Object.keys(t.profiles)){
  const r=wardrobeReview(t,id);
  assert.equal(r.totalOwned,3);assert.equal(r.worn,'casual');assert.deepEqual(r.clean,{casual:0,work:0,formal:1});
  assert.deepEqual(r.dirty,{casual:0,work:1,formal:0});assert.equal(r.changes,2);assert.equal(r.washed,1);
  assert.equal(personalCareReview(t,id).completedRoutines,2);assert.ok(reconcileEconomy(t,id).ok);
 }
 assert.equal(needTask(t,'npc:0','laundry').needUnits,2);
 assert.equal(needTask(t,'npc:0','laundry').supplies,1);
});
test('9D-39 pending change and laundry do not change clothing ownership or clean stock',()=>{
 const s=wardrobeFixture(),a=advancePilot(s,361);
 assert.equal(wardrobeReview(a,'npc:0').worn,'casual');assert.equal(wardrobeReview(a,'npc:0').changes,0);
 const b=advancePilot(s,541);
 assert.equal(wardrobeReview(b,'npc:0').dirty.casual,1);assert.equal(wardrobeReview(b,'npc:0').washed,0);
 const c=advancePilot(b,570);
 assert.equal(wardrobeReview(c,'npc:0').clean.casual,1);assert.equal(wardrobeReview(c,'npc:0').washed,1);
});
test('9D-39 laundry capacity and consent restrict restoration without transferring clothes',()=>{
 for(const mutate of [
  c=>{c.catalog.laundry.householdChore.wardrobeLaundry.capacity=1;},
  (_c,p)=>{p['npc:1'].wardrobePolicy.laundryEventIds=[];}
 ]){
  const t=advancePilot(wardrobeFixture(2,mutate),1320),a=wardrobeReview(t,'npc:0'),b=wardrobeReview(t,'npc:1');
  assert.equal(a.washed,1);assert.equal(b.washed,0);assert.equal(b.worn,'work');
  assert.equal(b.dirty.casual,1);assert.equal(b.changes,1);assert.equal(a.totalOwned+b.totalOwned,6);
 }
});
test('9D-39 wardrobe respects outfit availability and accepted categories',()=>{
 const t=advancePilot(wardrobeFixture(2,(_c,p)=>{
  p['npc:0'].wardrobePolicy.openingClean.work=0;
  p['npc:1'].wardrobePolicy.acceptedKinds=['casual'];
 }),480);
 assert.equal(careBookings(t).length,0);assert.equal(wardrobeReview(t,'npc:0').worn,'casual');
});
test('9D-39 depleted laundry supplies prevent clothing restoration',()=>{
 const t=advancePilot(wardrobeFixture(2,(_c,p)=>{for(const q of Object.values(p))q.economyPolicy.sharedHousing.chores.needs.openingSupplies.laundry=0;}),1320);
 assert.equal(choresOf(t).length,0);assert.equal(careBookings(t).length,2);
 assert.ok(Object.keys(t.profiles).every(id=>wardrobeReview(t,id).dirty.casual===1&&wardrobeReview(t,id).washed===0));
});
test('9D-39 invalid opening wardrobes and changed policy fail closed',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:0'].wardrobePolicy.openingClean.work=-1;},
  (_c,p)=>{p['npc:0'].wardrobePolicy.openingWorn='unknown';},
  (_c,p)=>{p['npc:0'].personalCarePolicy.unitsPerUse.clothes=1;}
 ])assert.throws(()=>wardrobeFixture(2,mutate));
 const s=wardrobeFixture();s.profiles['npc:0'].wardrobePolicy.openingClean.work++;
 assert.throws(()=>advancePilot(s,480));
});
test('9D-39 exact wardrobe reconstruction across saved changes and washing',()=>{
 const s=wardrobeFixture(),a=advancePilot(s,1320);
 for(const minute of [361,370,541,569,1205]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),1320);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
  assert.deepEqual(wardrobeReview(a,'npc:0'),wardrobeReview(b,'npc:0'));
 }
});
test('9D-39 108 residents conserve 324 outfits through 216 changes and 54 laundry tasks',()=>{
 const t=advancePilot(wardrobeFixture(108),1320),ids=Object.keys(t.profiles),r=ids.map(id=>wardrobeReview(t,id));
 assert.equal(choresOf(t).filter(b=>b.status==='completed').length,54);
 assert.equal(r.reduce((n,q)=>n+q.totalOwned,0),324);assert.equal(r.reduce((n,q)=>n+q.changes,0),216);
 assert.equal(r.reduce((n,q)=>n+q.washed,0),108);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
});

function outfitShopFixture(count=2,mutate=()=>{}){
 return wardrobeFixture(count,(c,p)=>{
  c.catalog={};
  c.places.clothingshop={opening:[[0,10080]],capacity:count};
  c.routes.push({id:'clothing-out',from:'home',to:'clothingshop',mode:'walk',minutes:10,costOre:500},{id:'clothing-back',from:'clothingshop',to:'home',mode:'walk',minutes:10,costOre:500});
  c.catalog['buy-work']={id:'buy-work',kind:'outfit-purchase',placeId:'clothingshop',durationMinutes:20,priceOre:24000,outfitPurchase:{synthetic:true,kind:'work',count:1}};
  for(const q of Object.values(p)){
   const policy=q.economyPolicy.sharedHousing.chores;policy.eventIds=[];policy.acceptedEventIds=[];
   q.personalCarePolicy.eventIds=[];
   q.wardrobePolicy.laundryEventIds=[];
   q.wardrobePolicy.shopping={synthetic:true,eventIds:['buy-work'],weeklyBudgetOre:25000,maxTripOre:25000,maxOwned:4,targetOwned:{casual:1,work:2,formal:1}};
  }
  mutate(c,p);
 });
}
const outfitBookings=s=>s.calendar.bookings.filter(b=>b.id.startsWith('["9d40-outfit",'));
test('9D-40 completed clothing purchases increase durable ownership and debit actual trip costs',()=>{
 const t=advancePilot(outfitShopFixture(),600);
 assert.equal(outfitBookings(t).length,2);assert.ok(outfitBookings(t).every(b=>b.status==='completed'));
 for(const id of Object.keys(t.profiles)){
  const r=wardrobeShoppingReview(t,id);
  assert.equal(r.spentOre,25000);assert.equal(r.remainingOre,0);assert.equal(r.completedPurchases,1);assert.equal(r.purchasedOutfits,1);
  assert.equal(r.ownedByKind.work,2);assert.equal(wardrobeReview(t,id).totalOwned,4);assert.equal(wardrobeReview(t,id).clean.work,2);
  assert.equal(reconcileEconomy(t,id).spentOre,25000);assert.ok(reconcileEconomy(t,id).ok);
 }
});
test('9D-40 purchase reservations reserve money but create no clothes before completion',()=>{
 const s=outfitShopFixture(),a=advancePilot(s,361);
 assert.equal(wardrobeReview(a,'npc:0').totalOwned,3);assert.equal(wardrobeShoppingReview(a,'npc:0').completedPurchases,0);
 assert.equal(wardrobeShoppingReview(a,'npc:0').spentOre+wardrobeShoppingReview(a,'npc:0').reservedOre,25000);
 const b=advancePilot(a,390);assert.equal(wardrobeReview(b,'npc:0').totalOwned,4);assert.equal(wardrobeShoppingReview(b,'npc:0').completedPurchases,1);
});
test('9D-40 insufficient cash, weekly allowance, trip ceiling, consent and missing routes prevent purchases',()=>{
 for(const mutate of [
  (c,p)=>{for(const [id,a] of Object.entries(c.agents))a.balanceOre=p[id].economyPolicy.foodReserveOre;},
  (_c,p)=>{for(const q of Object.values(p))q.wardrobePolicy.shopping.weeklyBudgetOre=24999;},
  (_c,p)=>{for(const q of Object.values(p))q.wardrobePolicy.shopping.maxTripOre=24999;},
  (_c,p)=>{for(const q of Object.values(p))q.wardrobePolicy.shopping.eventIds=[];},
  c=>{c.routes=c.routes.filter(r=>r.id!=='clothing-back');},
  c=>{c.catalog['buy-work'].outfitPurchase.count=2;}
 ]){
  const t=advancePilot(outfitShopFixture(2,mutate),600);assert.equal(outfitBookings(t).length,0);
  assert.ok(Object.keys(t.profiles).every(id=>wardrobeReview(t,id).totalOwned===3&&reconcileEconomy(t,id).ok));
 }
});
test('9D-40 ownership targets include worn outfits and do not trigger unnecessary spending',()=>{
 const s=outfitShopFixture(2,(_c,p)=>{for(const q of Object.values(p))q.wardrobePolicy.shopping.targetOwned.work=1;});
 const t=advancePilot(s,600);assert.equal(outfitBookings(t).length,0);
 assert.ok(Object.keys(t.profiles).every(id=>wardrobeShoppingReview(t,id).ownedByKind.casual===1));
});
test('9D-40 invalid or changed wardrobe budgets fail closed',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:0'].wardrobePolicy.shopping.maxOwned=2;},
  (_c,p)=>{p['npc:0'].wardrobePolicy.shopping.weeklyBudgetOre=-1;},
  (_c,p)=>{p['npc:0'].wardrobePolicy.shopping.targetOwned.work=3;}
 ])assert.throws(()=>outfitShopFixture(2,mutate));
 const s=outfitShopFixture();s.profiles['npc:0'].wardrobePolicy.shopping.maxTripOre--;
 assert.throws(()=>advancePilot(s,480));
});
test('9D-40 exact replay of trip and outfit ownership across saved states',()=>{
 const s=outfitShopFixture(),a=advancePilot(s,600);
 for(const minute of [361,375,390,395]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),600);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
  assert.deepEqual(wardrobeReview(a,'npc:0'),wardrobeReview(b,'npc:0'));
  assert.deepEqual(wardrobeShoppingReview(a,'npc:0'),wardrobeShoppingReview(b,'npc:0'));
 }
 assert.equal(wardrobeShoppingReview(a,'npc:0',{week:1}).spentOre,0);
});
test('9D-40 108 residents purchase 108 outfits with fully reconciled individual accounts',()=>{
 const t=advancePilot(outfitShopFixture(108),600),ids=Object.keys(t.profiles);
 assert.equal(outfitBookings(t).filter(b=>b.status==='completed').length,108);
 assert.equal(ids.reduce((n,id)=>n+wardrobeReview(t,id).totalOwned,0),432);
 assert.equal(ids.reduce((n,id)=>n+wardrobeShoppingReview(t,id).spentOre,0),2700000);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok&&wardrobeShoppingReview(t,id).purchasedOutfits===1));
});

function lifecycleFixture(count=2,mutate=()=>{}){
 return wardrobeFixture(count,(c,p)=>{
  c.catalog.repair={id:'repair',kind:'outfit-repair',placeId:'home',durationMinutes:20,priceOre:0,outfitRepair:{synthetic:true,kind:'casual'}};
  for(const q of Object.values(p))q.wardrobePolicy.lifecycle={synthetic:true,maximumCondition:10,openingWornCondition:4,minutesPerWearUnit:60,repairThreshold:3,repairGain:4,repairEventIds:['repair']};
  mutate(c,p);
 });
}
const repairBookings=s=>s.calendar.bookings.filter(b=>b.id.startsWith('["9d41-repair",'));
test('9D-41 elapsed wear survives laundering and completed repair restores only bounded condition',()=>{
 const s=lifecycleFixture(),a=advancePilot(s,570),b=advancePilot(a,620);
 assert.equal(wardrobeReview(a,'npc:0').lifecycle.cleanCondition.casual[0],3);
 assert.equal(wardrobeReview(a,'npc:0').lifecycle.repairs,0);
 for(const id of Object.keys(b.profiles)){
  const r=wardrobeReview(b,id);
  assert.equal(r.lifecycle.cleanCondition.casual[0],7);assert.equal(r.lifecycle.repairs,1);
  assert.equal(r.totalOwned,3);assert.ok(reconcileEconomy(b,id).ok);
 }
});
test('9D-41 retirement follows a completed change and never creates dirty inventory or laundry need',()=>{
 const s=lifecycleFixture(2,(_c,p)=>{for(const q of Object.values(p))q.wardrobePolicy.lifecycle.openingWornCondition=1;});
 const a=advancePilot(s,361),b=advancePilot(a,480);
 assert.equal(wardrobeReview(a,'npc:0').totalOwned,3);assert.equal(wardrobeReview(a,'npc:0').lifecycle.retired,0);
 for(const id of Object.keys(b.profiles)){
  const r=wardrobeReview(b,id);
  assert.equal(r.totalOwned,2);assert.equal(r.lifecycle.retired,1);assert.equal(r.dirty.casual,0);
 }
 assert.equal(needTask(b,'npc:0','laundry').needUnits,0);
});
test('9D-41 retired outfit creates actual replacement deficit, purchase reconciles inventory and cash',()=>{
 const s=lifecycleFixture(2,(c,p)=>{
  c.places.clothingshop={opening:[[0,10080]],capacity:2};
  c.routes.push({id:'life-out',from:'home',to:'clothingshop',mode:'walk',minutes:10,costOre:500},{id:'life-back',from:'clothingshop',to:'home',mode:'walk',minutes:10,costOre:500});
  c.catalog['buy-casual']={id:'buy-casual',kind:'outfit-purchase',placeId:'clothingshop',durationMinutes:20,priceOre:24000,outfitPurchase:{synthetic:true,kind:'casual',count:1}};
  for(const q of Object.values(p)){
   q.wardrobePolicy.lifecycle.openingWornCondition=1;
   q.wardrobePolicy.shopping={synthetic:true,eventIds:['buy-casual'],weeklyBudgetOre:25000,maxTripOre:25000,maxOwned:3,targetOwned:{casual:1,work:1,formal:1}};
  }
 });
 const t=advancePilot(s,600);
 assert.equal(outfitBookings(t).length,2);
 for(const id of Object.keys(t.profiles)){
  const r=wardrobeReview(t,id);
  assert.equal(r.totalOwned,3);assert.equal(r.lifecycle.retired,1);assert.equal(r.lifecycle.cleanCondition.casual[0],10);
  assert.equal(wardrobeShoppingReview(t,id).purchasedOutfits,1);
  assert.equal(reconcileEconomy(t,id).spentOre,25000);assert.ok(reconcileEconomy(t,id).ok);
 }
});
test('9D-41 unaccepted repair opportunities do not silently restore condition',()=>{
 const t=advancePilot(lifecycleFixture(2,(_c,p)=>{p['npc:1'].wardrobePolicy.lifecycle.repairEventIds=[];}),620);
 assert.equal(repairBookings(t).length,1);
 assert.equal(wardrobeReview(t,'npc:0').lifecycle.cleanCondition.casual[0],7);
 assert.equal(wardrobeReview(t,'npc:1').lifecycle.cleanCondition.casual[0],3);
});
test('9D-41 repair is incomplete until its calendar event completes',()=>{
 const s=lifecycleFixture(),a=advancePilot(s,601),b=advancePilot(a,620);
 assert.equal(wardrobeReview(a,'npc:0').lifecycle.repairs,0);assert.equal(wardrobeReview(a,'npc:0').lifecycle.cleanCondition.casual[0],3);
 assert.equal(wardrobeReview(b,'npc:0').lifecycle.repairs,1);
});
test('9D-41 invalid or modified condition policies fail closed',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:0'].wardrobePolicy.lifecycle.minutesPerWearUnit=0;},
  (_c,p)=>{p['npc:0'].wardrobePolicy.lifecycle.openingWornCondition=11;},
  (_c,p)=>{p['npc:0'].wardrobePolicy.lifecycle.repairThreshold=10;}
 ])assert.throws(()=>lifecycleFixture(2,mutate));
 const s=lifecycleFixture();s.profiles['npc:0'].wardrobePolicy.lifecycle.repairGain--;
 assert.throws(()=>advancePilot(s,480));
});
test('9D-41 exact condition history after reloading during change, wash and repair',()=>{
 const s=lifecycleFixture(),a=advancePilot(s,1320);
 for(const minute of [361,541,601,619,1205]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),1320);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
  assert.deepEqual(wardrobeReview(a,'npc:0'),wardrobeReview(b,'npc:0'));
 }
});
test('9D-41 population repairs 108 outfits and accounts for 108 retired outfits without disappearance',()=>{
 const t=advancePilot(lifecycleFixture(108),1320),ids=Object.keys(t.profiles),r=ids.map(id=>wardrobeReview(t,id));
 assert.equal(repairBookings(t).filter(b=>b.status==='completed').length,108);
 assert.equal(r.reduce((n,v)=>n+v.lifecycle.retired,0),108);
 assert.equal(r.reduce((n,v)=>n+v.totalOwned,0),216);
 assert.equal(r.reduce((n,v)=>n+v.totalOwned+v.lifecycle.retired,0),324);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
});

function secondhandFixture(count=2,mutate=()=>{}){
 return outfitShopFixture(count,(c,p)=>{
  c.catalog['used-work']={...c.catalog['buy-work'],id:'used-work',priceOre:12000,outfitPurchase:{synthetic:true,kind:'work',count:1,secondhand:{synthetic:true,stock:count,conditionPercent:60,referencePriceOre:24000}}};
  for(const q of Object.values(p)){
   q.wardrobePolicy.lifecycle={synthetic:true,maximumCondition:10,openingWornCondition:10,minutesPerWearUnit:1440,repairThreshold:3,repairGain:4,repairEventIds:[]};
   q.wardrobePolicy.shopping.eventIds=['buy-work','used-work'];
   q.wardrobePolicy.shopping.secondhand={synthetic:true,minimumConditionPercent:50,preferUsed:true};
  }
  mutate(c,p);
 });
}
test('9D-42 completed used purchases retain condition, reduce finite stock and debit lower price',()=>{
 const t=advancePilot(secondhandFixture(),600),market=secondhandMarketReview(t);
 assert.equal(market.length,1);assert.equal(market[0].sold,2);assert.equal(market[0].available,0);
 for(const id of Object.keys(t.profiles)){
  const v=wardrobeReview(t,id),r=wardrobeShoppingReview(t,id);
  assert.equal(v.totalOwned,4);assert.deepEqual(v.lifecycle.cleanCondition.work,[10,6]);
  assert.equal(r.purchasedUsedOutfits,1);assert.equal(r.spentOre,13000);assert.equal(r.remainingOre,12000);
  assert.ok(reconcileEconomy(t,id).ok);
 }
});
test('9D-42 reservations hold finite stock without creating outfits or duplicate sales',()=>{
 const s=secondhandFixture(2,c=>{c.catalog['used-work'].outfitPurchase.secondhand.stock=1;});
 const a=advancePilot(s,361),r=secondhandMarketReview(a)[0];
 assert.equal(r.reserved,1);assert.equal(r.sold,0);assert.equal(r.available,0);
 assert.ok(Object.keys(a.profiles).every(id=>wardrobeReview(a,id).totalOwned===3));
 const b=advancePilot(a,600);
 assert.equal(secondhandMarketReview(b)[0].sold,1);
 assert.equal(Object.keys(b.profiles).reduce((n,id)=>n+wardrobeShoppingReview(b,id).purchasedUsedOutfits,0),1);
 assert.equal(outfitBookings(b).length,2);
 assert.ok(Object.keys(b.profiles).every(id=>wardrobeReview(b,id).totalOwned===4&&reconcileEconomy(b,id).ok));
});
test('9D-42 individual minimum condition and opt-in govern purchase choice',()=>{
 const t=advancePilot(secondhandFixture(2,(_c,p)=>{
  p['npc:0'].wardrobePolicy.shopping.secondhand.minimumConditionPercent=80;
  delete p['npc:1'].wardrobePolicy.shopping.secondhand;
 }),600);
 assert.equal(secondhandMarketReview(t)[0].sold,0);
 assert.ok(Object.keys(t.profiles).every(id=>wardrobeReview(t,id).lifecycle.cleanCondition.work.every(n=>n===10)&&reconcileEconomy(t,id).spentOre===25000));
});
test('9D-42 invalid condition, excess reference price and zero inventory prevent used sales',()=>{
 for(const mutate of [
  e=>{e.outfitPurchase.secondhand.conditionPercent=100;},
  e=>{e.priceOre=14401;},
  e=>{e.outfitPurchase.secondhand.stock=0;}
 ]){
  const t=advancePilot(secondhandFixture(2,c=>mutate(c.catalog['used-work'])),600);
  assert.equal(secondhandMarketReview(t).length,0);
  assert.ok(Object.keys(t.profiles).every(id=>wardrobeShoppingReview(t,id).purchasedUsedOutfits===0&&reconcileEconomy(t,id).ok));
 }
});
test('9D-42 reuse preference can prioritize a used listing within individual budget',()=>{
 const t=advancePilot(secondhandFixture(2,(c,p)=>{
  c.catalog['buy-work'].priceOre=10000;
  p['npc:1'].wardrobePolicy.shopping.secondhand.preferUsed=false;
 }),600);
 assert.equal(wardrobeShoppingReview(t,'npc:0').purchasedUsedOutfits,1);
 assert.equal(wardrobeShoppingReview(t,'npc:1').purchasedUsedOutfits,0);
 assert.equal(reconcileEconomy(t,'npc:1').spentOre,11000);
});
test('9D-42 invalid secondhand preferences or changed policy fail closed',()=>{
 for(const mutate of [
  p=>{p.wardrobePolicy.shopping.secondhand.minimumConditionPercent=0;},
  p=>{delete p.wardrobePolicy.lifecycle;},
  p=>{p.wardrobePolicy.shopping.secondhand.preferUsed='yes';}
 ])assert.throws(()=>secondhandFixture(2,(_c,p)=>mutate(p['npc:0'])));
 const s=secondhandFixture();s.profiles['npc:0'].wardrobePolicy.shopping.secondhand.minimumConditionPercent++;
 assert.throws(()=>advancePilot(s,600));
});
test('9D-42 exact secondhand inventory, ownership and accounts after saved-state reload',()=>{
 const s=secondhandFixture(),a=advancePilot(s,600);
 for(const minute of [361,375,390,395]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),600);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);
  assert.deepEqual(secondhandMarketReview(a),secondhandMarketReview(b));
  assert.deepEqual(wardrobeReview(a,'npc:0'),wardrobeReview(b,'npc:0'));
 }
});
test('9D-42 108 residents compete for 54 used outfits, remaining purchases new, stock and accounts reconcile',()=>{
 const t=advancePilot(secondhandFixture(108,c=>{c.catalog['used-work'].outfitPurchase.secondhand.stock=54;}),600),ids=Object.keys(t.profiles);
 assert.equal(secondhandMarketReview(t)[0].sold,54);assert.equal(secondhandMarketReview(t)[0].available,0);
 assert.equal(outfitBookings(t).length,108);
 assert.equal(ids.reduce((n,id)=>n+wardrobeShoppingReview(t,id).purchasedUsedOutfits,0),54);
 assert.equal(ids.reduce((n,id)=>n+wardrobeShoppingReview(t,id).spentOre,0),2052000);
 assert.equal(ids.reduce((n,id)=>n+wardrobeReview(t,id).totalOwned,0),432);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
});

function donationFixture(count=2,mutate=()=>{}){
 return secondhandFixture(count,(c,p)=>{
  c.catalog['used-work'].outfitPurchase.secondhand={synthetic:true,stock:0,conditionPercent:60,referencePriceOre:24000,acceptsDonations:true};
  c.catalog.donate={id:'donate',kind:'outfit-donation',placeId:'clothingshop',durationMinutes:20,priceOre:0,outfitDonation:{synthetic:true,listingId:'used-work'}};
  // Donors wash the previously worn work outfit at 09:00. At completion
  // it has 60% condition and can be contributed to the empty listing.
  c.catalog.change={id:'change',kind:'personal-care',placeId:'home',durationMinutes:10,priceOre:0,personalCare:{synthetic:true,task:'clothes',slot:'morning',windowStart:360,windowEnd:480,outfitKind:'casual'}};
  c.catalog.laundry={id:'laundry',kind:'household-chore',placeId:'home',durationMinutes:30,priceOre:0,householdChore:{synthetic:true,task:'laundry',weekdays:[0],minuteOfDay:540,wardrobeLaundry:{synthetic:true,capacity:2}}};
  for(const [id,q] of Object.entries(p)){
   const donor=Number(id.split(':')[1])%2===0,policy=q.economyPolicy.sharedHousing.chores;
   policy.eventIds=['laundry'];policy.acceptedEventIds=['laundry'];policy.needs.opening.laundry=0;policy.needs.threshold.laundry=1;
   q.wardrobePolicy.lifecycle.openingWornCondition=donor?7:10;
   q.wardrobePolicy.lifecycle.minutesPerWearUnit=60;
   if(donor){
    q.wardrobePolicy.openingWorn='work';q.wardrobePolicy.openingClean={casual:1,work:1,formal:1};
    q.wardrobePolicy.shopping.eventIds=[];q.wardrobePolicy.shopping.targetOwned={casual:1,work:1,formal:1};
    q.wardrobePolicy.laundryEventIds=['laundry'];q.personalCarePolicy.eventIds=['change'];
    q.wardrobePolicy.donation={synthetic:true,eventIds:['donate'],maxTripOre:1000,maxWeeklyDonations:1,minRetained:{casual:1,work:1,formal:1}};
   }else{
    q.wardrobePolicy.shopping.eventIds=['used-work'];
    q.wardrobePolicy.shopping.targetOwned={casual:1,work:2,formal:1};
   }
  }
  mutate(c,p);
 });
}
const donationBookings=s=>s.calendar.bookings.filter(b=>b.id.startsWith('["9d42-donation",'));
test('9D-42B donated outfit is subsequently purchased with its original condition and owner accounting',()=>{
 const t=advancePilot(donationFixture(),900);
 const r=secondhandMarketReview(t)[0];
 assert.equal(r.openingStock,0);assert.equal(r.donated,1);assert.equal(r.sold,1);assert.equal(r.available,0);
 assert.equal(wardrobeDonationReview(t,'npc:0').donatedOutfits,1);assert.equal(wardrobeReview(t,'npc:0').totalOwned,3);
 assert.deepEqual(wardrobeReview(t,'npc:1').lifecycle.cleanCondition.work,[10,6]);assert.equal(wardrobeReview(t,'npc:1').totalOwned,4);
 assert.equal(reconcileEconomy(t,'npc:0').spentOre,1000);assert.equal(reconcileEconomy(t,'npc:1').spentOre,13000);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-42B pending donation neither removes an outfit nor adds market availability',()=>{
 const s=donationFixture(),a=advancePilot(s,601);
 assert.equal(donationBookings(a).length,1);assert.equal(secondhandMarketReview(a)[0].donated,0);
 assert.equal(wardrobeReview(a,'npc:0').totalOwned,4);assert.equal(wardrobeDonationReview(a,'npc:0').donatedOutfits,0);
 const b=advancePilot(a,630);assert.equal(secondhandMarketReview(b)[0].available,1);assert.equal(wardrobeReview(b,'npc:0').totalOwned,3);
});
test('9D-42B surplus, explicit consent, exact condition, routes and trip budget guard donations',()=>{
 for(const mutate of [
  (_c,p)=>{p['npc:0'].wardrobePolicy.donation.minRetained.work=2;},
  (_c,p)=>{p['npc:0'].wardrobePolicy.donation.eventIds=[];},
  c=>{c.catalog['used-work'].outfitPurchase.secondhand.conditionPercent=70;},
  c=>{c.routes=c.routes.filter(r=>r.id!=='clothing-back');},
  (_c,p)=>{p['npc:0'].wardrobePolicy.donation.maxTripOre=999;},
  (_c,p)=>{p['npc:0'].wardrobePolicy.donation.maxWeeklyDonations=0;}
 ]){
  const t=advancePilot(donationFixture(2,mutate),900);assert.equal(donationBookings(t).length,0);assert.equal(outfitBookings(t).length,0);
 }
});
test('9D-42B exact donation and resale replay preserves market stock and both accounts',()=>{
 const s=donationFixture(),a=advancePilot(s,900);
 for(const minute of [601,615,630,635,725]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),900);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(secondhandMarketReview(a),secondhandMarketReview(b));
  assert.deepEqual(wardrobeReview(a,'npc:1'),wardrobeReview(b,'npc:1'));
 }
});
test('9D-42B 54 donated outfits circulate to 54 buyers while total ownership and accounts reconcile',()=>{
 const t=advancePilot(donationFixture(108),900),ids=Object.keys(t.profiles),r=secondhandMarketReview(t)[0];
 assert.equal(r.donated,54);assert.equal(r.sold,54);assert.equal(r.available,0);
 assert.equal(ids.reduce((n,id)=>n+wardrobeReview(t,id).totalOwned,0),378);
 assert.equal(ids.reduce((n,id)=>n+reconcileEconomy(t,id).spentOre,0),756000);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
});

function saleFixture(count=2,mutate=()=>{}){
 return donationFixture(count,(c,p)=>{
  const listing=c.catalog['used-work'].outfitPurchase.secondhand;
  listing.acceptsSales=true;listing.openingCashOre=count/2*8000;
  c.catalog.sell={...c.catalog.donate,id:'sell',kind:'outfit-sale',outfitSale:{synthetic:true,listingId:'used-work',payoutOre:8000}};
  delete c.catalog.sell.outfitDonation;
  for(const q of Object.values(p))if(q.wardrobePolicy.donation){
   const d=q.wardrobePolicy.donation;
   q.wardrobePolicy.sale={synthetic:true,eventIds:['sell'],maxTripOre:d.maxTripOre,maxWeeklySales:1,minRetained:{...d.minRetained}};
   delete q.wardrobePolicy.donation;
  }
  mutate(c,p);
 });
}
const saleBookings=s=>s.calendar.bookings.filter(b=>b.id.startsWith('["9d43-sale",'));
test('9D-43 completed sale and resale preserve condition and reconcile merchant and seller cash',()=>{
 const t=advancePilot(saleFixture(),900),r=secondhandMarketReview(t)[0],v=wardrobeSaleReview(t,'npc:0');
 assert.equal(r.merchant.acquired,1);assert.equal(r.sold,1);assert.equal(r.available,0);
 assert.equal(r.merchant.openingCashOre,8000);assert.equal(r.merchant.payoutOre,8000);assert.equal(r.merchant.receiptsOre,12000);assert.equal(r.merchant.balanceOre,12000);
 assert.equal(v.soldOutfits,1);assert.equal(v.proceedsOre,8000);assert.equal(v.travelSpentOre,1000);
 assert.equal(wardrobeReview(t,'npc:0').totalOwned,3);assert.deepEqual(wardrobeReview(t,'npc:1').lifecycle.cleanCondition.work,[10,6]);
 assert.equal(reconcileEconomy(t,'npc:0').outfitSaleOre,8000);assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-43 pending acquisition reserves merchant cash without paying seller or creating stock',()=>{
 const s=saleFixture(),a=advancePilot(s,601),r=secondhandMarketReview(a)[0];
 assert.equal(saleBookings(a).length,1);assert.equal(r.merchant.reservedPayoutOre,8000);assert.equal(r.merchant.availableOre,0);assert.equal(r.available,0);
 assert.equal(wardrobeSaleReview(a,'npc:0').proceedsOre,0);assert.equal(wardrobeReview(a,'npc:0').totalOwned,4);
 const b=advancePilot(a,630);assert.equal(wardrobeSaleReview(b,'npc:0').proceedsOre,8000);assert.equal(secondhandMarketReview(b)[0].available,1);
});
test('9D-43 insufficient merchant cash and invalid margins prevent sale reservations',()=>{
 for(const mutate of [
  c=>{c.catalog['used-work'].outfitPurchase.secondhand.openingCashOre=7999;},
  c=>{c.catalog.sell.outfitSale.payoutOre=12000;},
  (_c,p)=>{p['npc:0'].wardrobePolicy.sale.minRetained.work=2;},
  (_c,p)=>{p['npc:0'].wardrobePolicy.sale.eventIds=[];}
 ]){
  const t=advancePilot(saleFixture(2,mutate),900);assert.equal(saleBookings(t).length,0);assert.equal(outfitBookings(t).length,0);assert.ok(reconcileEconomy(t,'npc:0').ok);
 }
});
test('9D-43 simultaneous sellers cannot reserve the same merchant funds',()=>{
 const t=advancePilot(saleFixture(4,c=>{c.catalog['used-work'].outfitPurchase.secondhand.openingCashOre=8000;}),601);
 assert.equal(saleBookings(t).length,1);assert.equal(secondhandMarketReview(t)[0].merchant.availableOre,0);
});
test('9D-43 reload across sale settlement cannot duplicate seller income',()=>{
 const s=saleFixture(),a=advancePilot(s,900);
 for(const minute of [601,615,630,635,725]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),900);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(secondhandMarketReview(a),secondhandMarketReview(b));
  assert.deepEqual(wardrobeSaleReview(a,'npc:0'),wardrobeSaleReview(b,'npc:0'));
 }
});
test('9D-43 54 funded acquisitions and resales conserve inventory and reconcile 108 personal accounts',()=>{
 const t=advancePilot(saleFixture(108),900),ids=Object.keys(t.profiles),r=secondhandMarketReview(t)[0];
 assert.equal(r.merchant.acquired,54);assert.equal(r.sold,54);assert.equal(r.available,0);
 assert.equal(r.merchant.payoutOre,432000);assert.equal(r.merchant.receiptsOre,648000);assert.equal(r.merchant.balanceOre,648000);
 assert.equal(ids.reduce((n,id)=>n+wardrobeReview(t,id).totalOwned,0),378);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
});

function businessFixture(count=4,mutate=()=>{}){
 return saleFixture(count,(c,p)=>{
  const listing=c.catalog['used-work'],q=listing.outfitPurchase.secondhand;
  delete q.openingCashOre;
  q.business={synthetic:true,id:'reuse-store',openingCashOre:count/2*8000};
  c.catalog['used-work-b']={...structuredClone(listing),id:'used-work-b'};
  c.catalog['sell-b']={...structuredClone(c.catalog.sell),id:'sell-b',outfitSale:{synthetic:true,listingId:'used-work-b',payoutOre:8000}};
  for(const [id,r] of Object.entries(p)){
   const n=Number(id.split(':')[1]);
   if(Math.floor(n/2)%2===1){
    if(n%2===0)r.wardrobePolicy.sale.eventIds=['sell-b'];
    else r.wardrobePolicy.shopping.eventIds=['used-work-b'];
   }
  }
  mutate(c,p);
 });
}
test('9D-44 two listings share one opening balance and reconcile aggregate inventory and trading cash',()=>{
 const t=advancePilot(businessFixture(),900),r=businessEconomyReview(t,'reuse-store');
 assert.equal(r.openingCashOre,16000);assert.equal(r.payoutOre,16000);assert.equal(r.receiptsOre,24000);
 assert.equal(r.balanceOre,24000);assert.equal(r.availableOre,24000);assert.equal(r.netTradingCashOre,8000);
 assert.deepEqual(r.inventory,{openingStock:0,donated:0,sold:2,reserved:0,available:0,acquired:2});assert.equal(r.ok,true);
 assert.equal(r.listingIds.length,2);assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-44 pending acquisitions across separate listings cannot double reserve shared cash',()=>{
 const s=businessFixture(4,c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=8000;});
 const a=advancePilot(s,601),r=businessEconomyReview(a,'reuse-store');
 assert.equal(saleBookings(a).length,1);assert.equal(r.reservedPayoutOre,8000);assert.equal(r.availableOre,0);assert.equal(r.inventory.acquired,0);
 assert.equal(wardrobeSaleReview(a,'npc:0').proceedsOre+wardrobeSaleReview(a,'npc:2').proceedsOre,0);
});
test('9D-44 receipts from one listing finance later acquisition in another without new capital',()=>{
 const s=businessFixture(4,c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=8000;});
 const t=advancePilot(s,1140),r=businessEconomyReview(t,'reuse-store');
 assert.equal(r.openingCashOre,8000);assert.equal(r.payoutOre,16000);assert.equal(r.receiptsOre,24000);
 assert.equal(r.balanceOre,16000);assert.equal(r.inventory.sold,2);assert.ok(r.ok);
 const sales=saleBookings(t);assert.equal(sales.length,2);
 const firstResale=outfitBookings(t).find(b=>b.eventId==='used-work');
 const laterSale=sales.find(b=>b.eventId==='sell-b');
 assert.ok(firstResale&&laterSale&&firstResale.end<=laterSale.start);
});
test('9D-44 businesses at the same location do not share cash without explicit identity',()=>{
 const t=advancePilot(businessFixture(4,c=>{
  c.catalog['used-work'].outfitPurchase.secondhand.business.openingCashOre=8000;
  c.catalog['used-work-b'].outfitPurchase.secondhand.business={synthetic:true,id:'separate-store',openingCashOre:0};
 }),1140);
 const a=businessEconomyReview(t,'reuse-store'),b=businessEconomyReview(t,'separate-store');
 assert.equal(a.inventory.sold,1);assert.equal(b.inventory.sold,0);assert.equal(b.balanceOre,0);assert.equal(b.payoutOre,0);
 assert.equal(businessEconomyReview(t,'unknown'),null);
});
test('9D-44 inconsistent duplicate capital and contract changes fail closed',()=>{
 assert.throws(()=>businessFixture(4,c=>{c.catalog['used-work-b'].outfitPurchase.secondhand.business.openingCashOre++;}));
 assert.throws(()=>businessFixture(4,c=>{c.catalog['used-work-b'].outfitPurchase.secondhand.openingCashOre=8000;}));
 const s=businessFixture();s.calendar.catalog['used-work'].outfitPurchase.secondhand.business.openingCashOre++;
 assert.throws(()=>advancePilot(s,600));
});
test('9D-44 shared cash and all accounts replay exactly across saved transactions',()=>{
 const s=businessFixture(),a=advancePilot(s,900);
 for(const minute of [601,615,630,635,725]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),900);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(businessEconomyReview(a,'reuse-store'),businessEconomyReview(b,'reuse-store'));
 }
});
test('9D-44 108 residents trade across two listings with one shared merchant account',()=>{
 const t=advancePilot(businessFixture(108),900),r=businessEconomyReview(t,'reuse-store'),ids=Object.keys(t.profiles);
 assert.equal(r.openingCashOre,432000);assert.equal(r.payoutOre,432000);assert.equal(r.receiptsOre,648000);assert.equal(r.balanceOre,648000);
 assert.equal(r.inventory.acquired,54);assert.equal(r.inventory.sold,54);assert.equal(r.inventory.available,0);assert.ok(r.ok);
 assert.equal(ids.reduce((n,id)=>n+wardrobeReview(t,id).totalOwned,0),378);assert.ok(ids.every(id=>reconcileEconomy(t,id).ok));
});

test('9D-44 merchant payout reconciliation detects missing, duplicated and altered seller credits',()=>{
 const t=advancePilot(businessFixture(),900);
 assert.equal(businessEconomyReview(t,'reuse-store').payoutsOk,true);
 for(const mutate of [
  a=>{a.entries=a.entries.filter(e=>e.kind!=='outfit-sale');},
  a=>{a.entries.push(structuredClone(a.entries.find(e=>e.kind==='outfit-sale')));},
  a=>{a.entries.find(e=>e.kind==='outfit-sale').amountOre++;}
 ]){
  const copy=structuredClone(t);mutate(copy.economy.accounts['npc:0']);
  const r=businessEconomyReview(copy,'reuse-store');
  assert.equal(r.inventoryOk,true);assert.equal(r.payoutsOk,false);assert.equal(r.ok,false);
 }
});

function operatingFixture(count=4,mutate=()=>{}){
 return businessFixture(count,(c,p)=>{
  for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.operations={synthetic:true,cycleDays:1,rentOre:2000,utilitiesOre:500,otherOre:500,cashReserveOre:0};
  mutate(c,p);
 });
}
test('9D-45 assessed fixed costs are charged once per business not per listing',()=>{
 const s=operatingFixture(),a=advancePilot(s,900),t=advancePilot(a,1440),r=businessEconomyReview(t,'reuse-store');
 assert.equal(businessEconomyReview(a,'reuse-store').operations.assessedOre,0);
 assert.equal(r.operations.cycles,1);assert.equal(r.operations.rentAssessedOre,2000);assert.equal(r.operations.utilitiesAssessedOre,500);
 assert.equal(r.operations.assessedOre,3000);assert.equal(r.operations.paidOre,3000);assert.equal(r.operations.arrearsOre,0);
 assert.equal(r.balanceOre,21000);assert.equal(r.operations.netCashFlowOre,5000);assert.ok(r.ok);
});
test('9D-45 insufficient operating cash creates arrears without negative balance or new capital',()=>{
 const s=operatingFixture(4,c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=1000;});
 const t=advancePilot(s,1440),r=businessEconomyReview(t,'reuse-store');
 assert.equal(saleBookings(t).length,0);assert.equal(r.balanceOre,0);assert.equal(r.operations.paidOre,1000);
 assert.equal(r.operations.arrearsOre,2000);assert.equal(r.operations.liquidity,'arrears');assert.equal(r.availableOre,0);
 const u=advancePilot(t,2880),v=businessEconomyReview(u,'reuse-store');
 assert.equal(v.operations.assessedOre,6000);assert.equal(v.operations.paidOre,1000);assert.equal(v.operations.arrearsOre,5000);
});
test('9D-45 operating reserve limits acquisition commitments across listings',()=>{
 const t=advancePilot(operatingFixture(4,c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.operations.cashReserveOre=9000;}),601);
 const r=businessEconomyReview(t,'reuse-store');assert.equal(r.availableOre,7000);assert.equal(saleBookings(t).length,0);
});
test('9D-45 future bills are not assessed before the agreed cycle boundary',()=>{
 const s=operatingFixture(4,c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.operations.cycleDays=2;});
 const t=advancePilot(s,1440),u=advancePilot(t,2880);
 assert.equal(businessEconomyReview(t,'reuse-store').operations.assessedOre,0);
 assert.equal(businessEconomyReview(u,'reuse-store').operations.assessedOre,3000);
});
test('9D-45 inconsistent or modified operating contracts fail closed',()=>{
 assert.throws(()=>operatingFixture(4,c=>{c.catalog['used-work-b'].outfitPurchase.secondhand.business.operations.rentOre++;}));
 assert.throws(()=>operatingFixture(4,c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.operations.cycleDays=0;}));
 const s=operatingFixture();s.calendar.catalog['used-work'].outfitPurchase.secondhand.business.operations.otherOre++;
 assert.throws(()=>advancePilot(s,900));
});
test('9D-45 replay across trade and operating cycle is deterministic',()=>{
 const s=operatingFixture(),a=advancePilot(s,1440);
 for(const minute of [601,630,725,1439]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),1440);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(businessEconomyReview(a,'reuse-store'),businessEconomyReview(b,'reuse-store'));
 }
});
test('9D-45 108 residents and shared business reconcile after fixed expenses',()=>{
 const t=advancePilot(operatingFixture(108),1440),r=businessEconomyReview(t,'reuse-store');
 assert.equal(r.receiptsOre,648000);assert.equal(r.payoutOre,432000);assert.equal(r.operations.paidOre,3000);
 assert.equal(r.balanceOre,645000);assert.equal(r.operations.netCashFlowOre,213000);assert.ok(r.ok);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});

test('9D-45 later merchant receipts settle outstanding operating arrears before freeing capital',()=>{
 const s=operatingFixture(4,(c,p)=>{
  c.minute=1320;
  for(const id of ['used-work','used-work-b']){
   const e=c.catalog[id];e.outfitPurchase.secondhand.business.openingCashOre=1000;
   e.outfitPurchase.secondhand.stock=id==='used-work'?1:0;
   e.startMinute=1570;
  }
  for(const q of Object.values(p))if(q.wardrobePolicy.sale)q.wardrobePolicy.sale.eventIds=[];
 });
 const a=advancePilot(s,1440),r=businessEconomyReview(a,'reuse-store');
 assert.equal(r.operations.arrearsOre,2000);assert.equal(r.balanceOre,0);
 const t=advancePilot(a,1680),v=businessEconomyReview(t,'reuse-store');
 assert.equal(v.receiptsOre,12000);assert.equal(v.operations.paidOre,3000);assert.equal(v.operations.arrearsOre,0);
 assert.equal(v.balanceOre,10000);assert.equal(v.availableOre,10000);assert.ok(v.ok);
});

function payrollFixture(count=2,mutate=()=>{}){
 return operatingFixture(count,(c,p)=>{
  c.minute=6*1440+360;
  for(const id of ['used-work','used-work-b']){
   c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=count*20000;
  }
  c.catalog['store-work']={id:'store-work',kind:'work',placeId:'clothingshop',durationMinutes:60,priceOre:0,businessEmployment:{synthetic:true,businessId:'reuse-store',wageOrePerHour:12000}};
  for(const q of Object.values(p)){
   q.economyPolicy.work={eventId:'store-work',wageOrePerHour:12000,weekdays:[6],startMinute:360,endMinute:480};
   q.economyPolicy.sharedHousing.chores.eventIds=[];q.economyPolicy.sharedHousing.chores.acceptedEventIds=[];
   q.personalCarePolicy.eventIds=[];q.wardrobePolicy.laundryEventIds=[];q.wardrobePolicy.shopping.eventIds=[];
   if(q.wardrobePolicy.sale)q.wardrobePolicy.sale.eventIds=[];
  }
  mutate(c,p);
 });
}
const fundedWork=s=>s.calendar.bookings.filter(b=>b.eventId==='store-work');
test('9D-46 employer reserves wages before work and pays exactly the existing weekly payroll',()=>{
 const s=payrollFixture(),a=advancePilot(s,9001),b=advancePilot(a,9120),t=advancePilot(b,10080);
 const pending=businessEconomyReview(a,'reuse-store'),earned=businessEconomyReview(b,'reuse-store'),paid=businessEconomyReview(t,'reuse-store');
 assert.equal(fundedWork(a).length,2);assert.equal(pending.payroll.reservedWageOre,24000);assert.equal(pending.payroll.earnedWageOre,0);
 assert.equal(pending.availableOre,16000);assert.equal(earned.payroll.earnedWageOre,24000);assert.equal(earned.payroll.unpaidWageOre,24000);
 assert.equal(earned.payroll.paidWageOre,0);assert.equal(paid.payroll.paidWageOre,24000);assert.equal(paid.payroll.reservedWageOre,0);
 assert.equal(paid.balanceOre,13000);assert.equal(paid.operations.paidOre,3000);assert.equal(paid.payrollOk,true);assert.ok(paid.ok);
 for(const id of Object.keys(t.profiles)){assert.equal(reconcileEconomy(t,id).paidWagesOre,12000);assert.equal(reconcileEconomy(t,id).workMinutes,60);assert.ok(reconcileEconomy(t,id).ok);}
});
test('9D-46 simultaneous applicants cannot reserve the same employer wage funds',()=>{
 const t=advancePilot(payrollFixture(2,c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=12000;}),9001);
 const r=businessEconomyReview(t,'reuse-store');
 assert.equal(fundedWork(t).length,1);assert.equal(r.payroll.reservedWageOre,12000);assert.equal(r.availableOre,0);
});
test('9D-46 insufficient funding or protected operating reserve prevents work and phantom wages',()=>{
 for(const mutate of [
  c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=11999;},
  c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.operations.cashReserveOre=28001;}
 ]){
  const t=advancePilot(payrollFixture(2,mutate),10080),r=businessEconomyReview(t,'reuse-store');
  assert.equal(fundedWork(t).length,0);assert.equal(r.payroll.earnedWageOre,0);assert.equal(r.payroll.paidWageOre,0);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).paidWagesOre===0&&reconcileEconomy(t,id).ok));
 }
});
test('9D-46 immutable employer contracts reject wrong employer, wage or unsupported continuous shift',()=>{
 assert.throws(()=>payrollFixture(2,c=>{c.catalog['store-work'].businessEmployment.businessId='unknown';}));
 assert.throws(()=>payrollFixture(2,(_c,p)=>{p['npc:0'].economyPolicy.work.wageOrePerHour++;}));
 const s=payrollFixture();s.profiles['npc:0'].economyPolicy.work.endMinute++;
 assert.throws(()=>advancePilot(s,9120));
});
test('9D-46 payroll survives reload and audit detects altered employee earnings',()=>{
 const s=payrollFixture(),a=advancePilot(s,10080);
 for(const minute of [9001,9030,9070,10079]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),10080);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(businessEconomyReview(a,'reuse-store'),businessEconomyReview(b,'reuse-store'));
 }
 const b=structuredClone(a);b.economy.accounts['npc:0'].entries.find(e=>e.kind==='wage-earned').amountOre++;
 assert.equal(businessEconomyReview(b,'reuse-store').payrollOk,false);
});
test('9D-46 population employer pays 108 actual workers with fully reconciled wages and fixed costs',()=>{
 const t=advancePilot(payrollFixture(108),10080),r=businessEconomyReview(t,'reuse-store'),ids=Object.keys(t.profiles);
 assert.equal(fundedWork(t).length,108);assert.equal(r.payroll.paidWageOre,1296000);assert.equal(r.payroll.reservedWageOre,0);
 assert.equal(r.openingCashOre,2160000);assert.equal(r.balanceOre,861000);assert.ok(r.ok);
 assert.ok(ids.every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).paidWagesOre===12000));
});

function businessCareerFixture(count=4,mutate=()=>{}){
 const {c,profiles}=rhythmFixture(count);c.minute=5*1440+360;c.catalog={};
 c.places.clothingshop={opening:[[0,10080]],capacity:count};
 c.routes.push({id:'career-store-out',from:'home',to:'clothingshop',mode:'walk',minutes:10,costOre:500},{id:'career-store-back',from:'clothingshop',to:'home',mode:'walk',minutes:10,costOre:500});
 c.catalog['used-stock']={id:'used-stock',kind:'outfit-purchase',placeId:'clothingshop',durationMinutes:20,priceOre:12000,outfitPurchase:{synthetic:true,kind:'work',count:1,secondhand:{synthetic:true,stock:0,conditionPercent:60,referencePriceOre:24000,acceptsSales:true,business:{synthetic:true,id:'career-store',openingCashOre:count*12000+6000,operations:{synthetic:true,cycleDays:1,rentOre:2000,utilitiesOre:500,otherOre:500,cashReserveOre:0}}}}};
 c.catalog['retail-study']={id:'retail-study',kind:'study',placeId:'home',durationMinutes:60,priceOre:0};
 c.catalog['retail-work']={id:'retail-work',kind:'work',placeId:'clothingshop',durationMinutes:60,priceOre:0,businessEmployment:{synthetic:true,businessId:'career-store',wageOrePerHour:12000}};
 for(const p of Object.values(profiles)){p.interests=['retail'];p.needs.hunger=0;p.careerPolicy={enabled:true,aptitude:1};}
 const catalog={courses:[{id:'retail-course',eventId:'retail-study',certificate:'retail-cert',topicId:'retail',requiredMinutes:60,prerequisites:[],questions:Array.from({length:4},(_,i)=>({id:'q'+i,prompt:'Synthetic retail question '+i,options:['Correct','Wrong A','Wrong B'],correct:0})),passCount:3}],jobs:[{id:'retail-job',eventId:'retail-work',topicId:'retail',requires:['retail-cert'],positions:count,wageOrePerHour:12000,weekdays:[6],startMinute:360,endMinute:480,opensDay:6}]};
 mutate(c,profiles,catalog);return startPilot(c,profiles,{synthetic:true,careerCatalog:catalog});
}
test('9D-47 completed study and exam qualify real applicants for funded jobs and weekly payroll',()=>{
 const s=businessCareerFixture(),a=advanceTo(s,8640),t=advanceTo(a,10080),r=businessLaborReview(t,'career-store'),b=businessEconomyReview(t,'career-store');
 assert.equal(Object.values(a.career.actors).filter(x=>x.certificates.length===1).length,4);
 assert.equal(a.career.hires.length,0);assert.equal(r.hires.length,4);assert.equal(r.jobs[0].employed.length,4);
 assert.equal(b.payroll.paidWageOre,48000);assert.equal(b.payrollOk,true);assert.ok(b.ok);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok&&reconcileEconomy(t,id).paidWagesOre===12000));
});
test('9D-47 available capital caps admissions and unqualified candidates remain unemployed',()=>{
 const t=advanceTo(businessCareerFixture(4,(c,p)=>{
  c.catalog['used-stock'].outfitPurchase.secondhand.business.openingCashOre=27000;
  p['npc:0'].interests=[];
 }),9120),r=businessLaborReview(t,'career-store');
 assert.equal(r.jobs[0].latestFunding.fundedPositions,2);assert.equal(r.hires.length,2);
 assert.ok(!r.hires.some(x=>x.actorId==='npc:0'));assert.equal(businessEconomyReview(t,'career-store').payroll.earnedWageOre,24000);
});
test('9D-47 funded vacancies share business capital across distinct job roles',()=>{
 const t=advanceTo(businessCareerFixture(4,(c,p,k)=>{
  c.catalog['used-stock'].outfitPurchase.secondhand.business.openingCashOre=27000;
  c.catalog['retail-work-b']={...structuredClone(c.catalog['retail-work']),id:'retail-work-b'};
  k.jobs[0].positions=1;k.jobs.push({...structuredClone(k.jobs[0]),id:'retail-job-b',eventId:'retail-work-b',positions:3});
 }),9120),r=businessLaborReview(t,'career-store');
 assert.equal(r.hires.length,2);assert.equal(r.jobs[0].employed.length,1);assert.equal(r.jobs[1].latestFunding.fundedPositions,1);
 assert.equal(businessEconomyReview(t,'career-store').payroll.earnedWageOre,24000);
});
test('9D-47 demand reduction retains historical wages and does not erase former employees',()=>{
 const s=businessCareerFixture(4,(_c,_p,k)=>{k.marketChanges=[{jobId:'retail-job',day:7,positions:2}];});
 const t=advanceTo(s,10081),r=businessLaborReview(t,'career-store'),b=businessEconomyReview(t,'career-store');
 assert.equal(r.losses.length,2);assert.equal(r.jobs[0].employed.length,2);assert.equal(b.payroll.paidWageOre,48000);assert.ok(b.payrollOk);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-47 invalid employer wage and changed market contract fail closed',()=>{
 assert.throws(()=>businessCareerFixture(4,(_c,_p,k)=>{k.jobs[0].wageOrePerHour++;}));
 const s=businessCareerFixture();s.career.catalog.jobs[0].positions++;
 assert.throws(()=>advancePilot(s,s.calendar.minute+1));
});
test('9D-47 career, funding, wage and employment evidence replay deterministically',()=>{
 const s=businessCareerFixture(),a=advanceTo(s,10081);
 for(const minute of [7570,8641,9010,9070,10079]){
  const b=advanceTo(JSON.parse(JSON.stringify(advanceTo(s,minute))),10081);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(a.career,b.career);
  assert.deepEqual(businessLaborReview(a,'career-store'),businessLaborReview(b,'career-store'));
  assert.deepEqual(businessEconomyReview(a,'career-store'),businessEconomyReview(b,'career-store'));
 }
});
test('9D-47 108 applicants complete exams and 54 funded vacancies produce reconciled payroll',()=>{
 const t=advanceTo(businessCareerFixture(108,(_c,_p,k)=>{k.jobs[0].positions=54;}),10080),r=businessLaborReview(t,'career-store'),b=businessEconomyReview(t,'career-store');
 assert.equal(Object.values(t.career.actors).filter(x=>x.certificates.length===1).length,108);
 assert.equal(r.hires.length,54);assert.equal(b.payroll.paidWageOre,648000);assert.ok(b.ok);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});

function productionFixture(count=4,mutate=()=>{}){
 return payrollFixture(count,(c,p)=>{
  c.catalog['store-work'].businessEmployment.production={synthetic:true,eventId:'repaired-kit',units:1};
  c.catalog['repaired-kit']={id:'repaired-kit',kind:'business-purchase',placeId:'clothingshop',durationMinutes:20,priceOre:18000,businessProduct:{synthetic:true,businessId:'reuse-store',units:1}};
  for(const [id,q] of Object.entries(p)){
   if(Number(id.split(':')[1])%2===1){
    delete q.economyPolicy.work;
    q.businessDemand={synthetic:true,eventIds:['repaired-kit'],weeklyBudgetOre:19000,maxTripOre:19000,maxWeeklyPurchases:1};
   }
  }
  mutate(c,p);
 });
}
const productBookings=s=>s.calendar.bookings.filter(b=>b.id.startsWith('["9d48-product",'));
test('9D-48 completed funded work creates inventory and actual sales create revenue',()=>{
 const s=productionFixture(),a=advancePilot(s,9001),b=advancePilot(a,9070),c=advancePilot(b,9121),t=advancePilot(c,10080);
 assert.equal(businessEconomyReview(a,'reuse-store').production[0].produced,0);
 assert.equal(productBookings(a).length,0);
 assert.deepEqual(businessEconomyReview(b,'reuse-store').production[0],{eventId:'repaired-kit',produced:2,sold:0,reserved:0,available:2,receiptsOre:0});
 assert.equal(businessEconomyReview(c,'reuse-store').production[0].reserved,2);
 assert.equal(businessEconomyReview(c,'reuse-store').receiptsOre,0);
 const r=businessEconomyReview(t,'reuse-store');
 assert.equal(r.production[0].sold,2);assert.equal(r.production[0].available,0);
 assert.equal(r.receiptsOre,36000);assert.equal(r.payroll.paidWageOre,24000);assert.equal(r.balanceOre,89000);
 assert.equal(businessDemandReview(t,'npc:1',{week:0}).spentOre,19000);
 assert.equal(businessDemandReview(t,'npc:1',{week:0}).purchases,1);
 assert.ok(r.ok&&Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-48 finite production prevents competing buyers from reserving duplicate stock',()=>{
 const t=advancePilot(productionFixture(4,(_c,p)=>{delete p['npc:2'].economyPolicy.work;p['npc:2'].businessDemand=structuredClone(p['npc:1'].businessDemand);}),9121);
 const r=businessEconomyReview(t,'reuse-store').production[0];
 assert.equal(r.produced,1);assert.equal(r.reserved,1);assert.equal(r.available,0);assert.equal(productBookings(t).length,1);
});
test('9D-48 unfunded work or absent affordable demand does not create fictional revenue',()=>{
 const a=advancePilot(productionFixture(4,c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=0;}),10080);
 assert.equal(businessEconomyReview(a,'reuse-store').production[0].produced,0);assert.equal(productBookings(a).length,0);
 const b=advancePilot(productionFixture(4,(_c,p)=>{for(const q of Object.values(p))if(q.businessDemand)q.businessDemand.weeklyBudgetOre=18999;}),10080);
 const r=businessEconomyReview(b,'reuse-store');assert.equal(r.production[0].available,2);assert.equal(r.receiptsOre,0);assert.equal(productBookings(b).length,0);
});
test('9D-48 mismatched production target or changed demand fails closed',()=>{
 assert.throws(()=>productionFixture(4,c=>{c.catalog['store-work'].businessEmployment.production.eventId='missing';}));
 assert.throws(()=>productionFixture(4,c=>{c.catalog['repaired-kit'].businessProduct.businessId='unknown';}));
 const s=productionFixture();s.profiles['npc:1'].businessDemand.weeklyBudgetOre++;
 assert.throws(()=>advancePilot(s,9001));
});
test('9D-48 reload across work, product reservation and sale preserves stock and accounts',()=>{
 const s=productionFixture(),a=advancePilot(s,10080);
 for(const minute of [9001,9069,9070,9121,9149,9150,10079]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),10080);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(businessEconomyReview(a,'reuse-store'),businessEconomyReview(b,'reuse-store'));
 }
});
test('9D-48 54 employees produce 54 purchased units for 54 customers with reconciled cash',()=>{
 const t=advancePilot(productionFixture(108),10080),r=businessEconomyReview(t,'reuse-store'),ids=Object.keys(t.profiles);
 assert.equal(r.production[0].produced,54);assert.equal(r.production[0].sold,54);assert.equal(r.production[0].available,0);
 assert.equal(r.receiptsOre,972000);assert.equal(r.payroll.paidWageOre,648000);assert.equal(r.balanceOre,2481000);
 assert.ok(r.ok&&ids.every(id=>reconcileEconomy(t,id).ok));
});

function supplyChainFixture(count=4,mutate=()=>{}){
 return productionFixture(count,(c,p)=>{
  c.catalog['raw-stock']={...structuredClone(c.catalog['used-work']),id:'raw-stock'};
  c.catalog['raw-stock'].outfitPurchase.secondhand.business={synthetic:true,id:'supplier',openingCashOre:count*20000,operations:{synthetic:true,cycleDays:1,rentOre:2000,utilitiesOre:500,otherOre:500,cashReserveOre:0}};
  c.catalog['raw-material']={id:'raw-material',kind:'business-purchase',placeId:'clothingshop',durationMinutes:20,priceOre:5000,businessProduct:{synthetic:true,businessId:'supplier',units:1}};
  c.catalog['supplier-work']={id:'supplier-work',kind:'work',placeId:'clothingshop',durationMinutes:60,priceOre:0,businessEmployment:{synthetic:true,businessId:'supplier',wageOrePerHour:3000,production:{synthetic:true,eventId:'raw-material',units:1}}};
  c.catalog['store-work'].businessEmployment.production.input={synthetic:true,eventId:'raw-material',packs:1};
  for(const [id,q] of Object.entries(p)){
   const i=Number(id.split(':')[1]);
   if(i%4===0){
    q.economyPolicy.work={eventId:'supplier-work',wageOrePerHour:3000,weekdays:[6],startMinute:360,endMinute:480};
    delete q.businessDemand;
   }else if(i%4===2){
    q.economyPolicy.work={eventId:'store-work',wageOrePerHour:12000,weekdays:[6],startMinute:480,endMinute:600};
    delete q.businessDemand;
   }else if(i%4===1)delete q.businessDemand;
  }
  mutate(c,p);
 });
}
test('9D-49 supplier stock and buyer cash are reserved and transferred only on completed work',()=>{
 const s=supplyChainFixture(),a=advancePilot(s,9120),b=advancePilot(a,9121),c=advancePilot(b,9190),t=advancePilot(c,10080);
 assert.equal(businessEconomyReview(a,'supplier').production[0].available,1);
 assert.equal(businessSupplyReview(a).completed.length,0);
 const pending=businessSupplyReview(b);
 assert.equal(pending.pending.length,1);assert.equal(pending.reservedOre,5000);assert.equal(pending.paidOre,0);assert.ok(pending.ok);
 assert.equal(businessEconomyReview(b,'supplier').production[0].wholesaleReserved,1);
 assert.equal(businessEconomyReview(b,'reuse-store').production[0].produced,0);
 const r=businessSupplyReview(c);
 assert.equal(r.completed.length,1);assert.equal(r.paidOre,5000);assert.equal(r.receivedOre,5000);assert.equal(r.consumedUnits,1);assert.ok(r.ok);
 assert.equal(businessEconomyReview(c,'supplier').production[0].available,0);
 const buyer=businessEconomyReview(t,'reuse-store'),supplier=businessEconomyReview(t,'supplier');
 assert.equal(buyer.production[0].sold,1);assert.equal(buyer.receiptsOre,18000);assert.equal(buyer.materials.paidOre,5000);
 assert.equal(buyer.balanceOre,78000);assert.equal(supplier.balanceOre,79000);
 assert.ok(buyer.ok&&supplier.ok&&Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-49 scarce inputs prevent concurrent producers from consuming the same supplier stock',()=>{
 const t=advancePilot(supplyChainFixture(4,(_c,p)=>{p['npc:1'].economyPolicy.work=structuredClone(p['npc:2'].economyPolicy.work);}),9121);
 assert.equal(fundedWork(t).length,1);assert.equal(businessSupplyReview(t).pending.length,1);
 assert.equal(businessEconomyReview(t,'supplier').production[0].available,0);
});
test('9D-49 unfunded raw production or insufficient combined wages and inputs block downstream work',()=>{
 for(const mutate of [
  c=>{c.catalog['raw-stock'].outfitPurchase.secondhand.business.openingCashOre=0;},
  c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=16999;}
 ]){
  const t=advancePilot(supplyChainFixture(4,mutate),10080);
  assert.equal(fundedWork(t).length,0);assert.equal(businessSupplyReview(t).paidOre,0);
  assert.equal(businessEconomyReview(t,'reuse-store').production[0].produced,0);
  assert.ok(businessSupplyReview(t).ok);
 }
});
test('9D-49 retail and wholesale customers compete for the same finite supplier inventory',()=>{
 const t=advancePilot(supplyChainFixture(4,(_c,p)=>{
  delete p['npc:2'].economyPolicy.work;p['npc:2'].businessDemand={synthetic:true,eventIds:['raw-material'],weeklyBudgetOre:6000,maxTripOre:6000,maxWeeklyPurchases:1};
 }),10080);
 const r=businessEconomyReview(t,'supplier').production[0];
 assert.equal(r.sold,1);assert.equal(r.wholesaleSold,0);assert.equal(r.available,0);assert.ok(businessSupplyReview(t).ok);
});
test('9D-49 malformed supplier dependencies and cycles are rejected',()=>{
 assert.throws(()=>supplyChainFixture(4,c=>{c.catalog['store-work'].businessEmployment.production.input.eventId='missing';}));
 assert.throws(()=>supplyChainFixture(4,c=>{c.catalog['store-work'].businessEmployment.production.input.eventId='repaired-kit';}));
 assert.throws(()=>supplyChainFixture(4,c=>{c.catalog['supplier-work'].businessEmployment.production.input={synthetic:true,eventId:'repaired-kit',packs:1};}));
 const s=supplyChainFixture();s.calendar.catalog['raw-material'].priceOre++;
 assert.throws(()=>advancePilot(s,9001));
});
test('9D-49 saved state replays supply chain reservations and settlements without double payment',()=>{
 const s=supplyChainFixture(),a=advancePilot(s,10080);
 for(const minute of [9001,9070,9121,9189,9190,9241,10079]){
  const b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,minute))),10080);
  assert.deepEqual(a.calendar,b.calendar);assert.deepEqual(a.economy,b.economy);assert.deepEqual(businessSupplyReview(a),businessSupplyReview(b));
  for(const id of ['supplier','reuse-store'])assert.deepEqual(businessEconomyReview(a,id),businessEconomyReview(b,id));
 }
});
test('9D-49 population 27 supplier workers and 27 downstream workers conserve all wholesale payments and units',()=>{
 const t=advancePilot(supplyChainFixture(108),10080),r=businessSupplyReview(t),buyer=businessEconomyReview(t,'reuse-store'),supplier=businessEconomyReview(t,'supplier');
 assert.equal(r.completed.length,27);assert.equal(r.consumedUnits,27);assert.equal(r.wholesaleUnits,27);assert.equal(r.paidOre,135000);assert.equal(r.receivedOre,135000);assert.ok(r.ok);
 assert.equal(supplier.production[0].produced,27);assert.equal(supplier.production[0].available,0);assert.equal(buyer.production[0].sold,27);
 assert.equal(buyer.receiptsOre,486000);assert.ok(buyer.ok&&supplier.ok&&Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});

import {settleBusinessCapital,businessCapitalReview} from '../js/Civication/ai/autonomous-pilot.mjs';
function capitalFixture(count=2){
 return payrollFixture(count,(c,p)=>{
  for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=0;
  for(const id of Object.keys(p)){
   c.agents[id].balanceOre=100000;
   Object.assign(p[id].economyPolicy,{foodReserveOre:10000,rentOre:20000,fixedOre:10000,aidDailyCapOre:0});
   delete p[id].economyPolicy.sharedHousing;
  }
 });
}
const round=(amounts=[30000,15000],roundId='r1')=>({synthetic:true,businessId:'reuse-store',roundId,contributions:amounts.map((amountOre,i)=>({synthetic:true,accepted:true,actorId:'npc:'+i,amountOre}))});
test('9D-50L atomic capital contribution is company equity, not revenue or wages',()=>{
 const s=capitalFixture(),before=JSON.stringify(s),t=settleBusinessCapital(s,round()),r=businessEconomyReview(t,'reuse-store'),e=businessCapitalReview(t,'reuse-store');
 assert.equal(r.balanceOre,45000);assert.equal(r.contributedCapitalOre,45000);assert.equal(r.receiptsOre,0);assert.equal(r.operations.netCashFlowOre,0);
 assert.equal(t.calendar.agents['npc:0'].balanceOre,70000);assert.equal(t.calendar.agents['npc:1'].balanceOre,85000);
 assert.equal(e.totalOre,45000);assert.equal(e.owners[0].shareNumerator,30000);assert.equal(e.owners[0].shareDenominator,45000);
 assert.ok(e.ok&&Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.equal(JSON.stringify(s),before);
});
test('9D-50L owner capital can actually finance existing calendar work',()=>{
 const s=capitalFixture(),t=settleBusinessCapital(s,round([40000,20000])),end=advancePilot(t,10080),r=businessEconomyReview(end,'reuse-store');
 assert.equal(r.contributedCapitalOre,60000);assert.ok(r.payroll.paidWageOre>0);assert.ok(fundedWork(end).length>0);
 assert.ok(Object.keys(end.profiles).every(id=>reconcileEconomy(end,id).ok));
});
test('9D-50L invalid or unfunded joint round is atomic and cannot be replayed',()=>{
 const s=capitalFixture(),before=JSON.stringify(s);
 assert.throws(()=>settleBusinessCapital(s,round([30000,60001])));
 const declined=round();declined.contributions[1].accepted=false;assert.throws(()=>settleBusinessCapital(s,declined));
 assert.equal(JSON.stringify(s),before);const t=settleBusinessCapital(s,round());assert.throws(()=>settleBusinessCapital(t,round()));
});
test('9D-50L additional capital rounds accumulate shares and survive reload',()=>{
 const t=settleBusinessCapital(capitalFixture(),round()),u=settleBusinessCapital(t,round([10000,10000],'r2')),r=businessCapitalReview(u,'reuse-store');
 assert.equal(r.totalOre,65000);assert.equal(r.owners[0].contributionOre,40000);assert.equal(r.owners[1].contributionOre,25000);
 assert.deepEqual(businessCapitalReview(JSON.parse(JSON.stringify(u)),'reuse-store'),r);
});
test('9D-50L forged capital receipt or missing owner debit cannot reconcile',()=>{
 const t=settleBusinessCapital(capitalFixture(),round()),a=structuredClone(t),b=structuredClone(t);
 a.calendar.businessCapital[0].amountOre++;assert.throws(()=>businessCapitalReview(a,'reuse-store'));
 b.economy.accounts['npc:0'].entries=[];assert.equal(reconcileEconomy(b,'npc:0').ok,false);assert.throws(()=>advancePilot(b,b.calendar.minute+1));
});

test('9D-50L population capitalization funds 108 actual workers from 27 owner accounts',()=>{
 const s=capitalFixture(108),t=settleBusinessCapital(s,round(Array(27).fill(60000))),end=advancePilot(t,10080),r=businessEconomyReview(end,'reuse-store'),e=businessCapitalReview(end,'reuse-store');
 assert.equal(e.owners.length,27);assert.equal(e.totalOre,1620000);assert.equal(r.contributedCapitalOre,1620000);
 assert.equal(fundedWork(end).length,108);assert.equal(r.payroll.paidWageOre,1296000);assert.equal(r.balanceOre,321000);
 assert.ok(e.ok&&r.ok&&Object.keys(end.profiles).every(id=>reconcileEconomy(end,id).ok));
});

import {settleBusinessDividend,businessDividendReview} from '../js/Civication/ai/autonomous-pilot.mjs';
function dividendFixture(){
 const s=productionFixture(4,(c,p)=>{
  for(const id of Object.keys(p)){
   c.agents[id].balanceOre=100000;
   Object.assign(p[id].economyPolicy,{foodReserveOre:10000,rentOre:20000,fixedOre:10000,aidDailyCapOre:0});
   delete p[id].economyPolicy.sharedHousing;
  }
 });
 return settleBusinessCapital(s,round([30000,15000]));
}
const dividend=(amountOre=3001,roundId='div1')=>({synthetic:true,businessId:'reuse-store',roundId,amountOre,acceptedActorIds:['npc:0','npc:1']});
test('9D-50M paid-in principal cannot be distributed as profit',()=>{
 const s=dividendFixture(),t=advancePilot(s,s.calendar.minute+1);
 assert.equal(businessDividendReview(t,'reuse-store').distributableOre,0);
 assert.throws(()=>settleBusinessDividend(t,dividend(1)));
});
test('9D-50M completed trade funds proportional dividend and reconciles household accounts',()=>{
 const s=advancePilot(dividendFixture(),10080),before=JSON.stringify(s),cash=businessEconomyReview(s,'reuse-store');
 assert.ok(cash.distributableOre>=3001);
 const t=settleBusinessDividend(s,dividend()),r=businessDividendReview(t,'reuse-store'),after=businessEconomyReview(t,'reuse-store');
 assert.equal(r.paidOre,3001);assert.equal(r.records[0].amountOre,2001);assert.equal(r.records[1].amountOre,1000);
 assert.equal(after.balanceOre,cash.balanceOre-3001);assert.equal(after.receiptsOre,cash.receiptsOre);assert.equal(after.contributedCapitalOre,45000);
 assert.equal(reconcileEconomy(t,'npc:0').dividendsReceivedOre,2001);assert.equal(reconcileEconomy(t,'npc:1').dividendsReceivedOre,1000);
 assert.ok(r.ok&&after.ok&&Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.equal(JSON.stringify(s),before);
});
test('9D-50M excess distribution, missing consent and repeated round rejected atomically',()=>{
 const s=advancePilot(dividendFixture(),10080),before=JSON.stringify(s),limit=businessDividendReview(s,'reuse-store').distributableOre;
 assert.throws(()=>settleBusinessDividend(s,dividend(limit+1)));
 assert.throws(()=>settleBusinessDividend(s,{...dividend(1),acceptedActorIds:['npc:0']}));
 assert.equal(JSON.stringify(s),before);
 const t=settleBusinessDividend(s,dividend(1));assert.throws(()=>settleBusinessDividend(t,dividend(1)));
});
test('9D-50M paid distribution is conserved across reload and future settlement',()=>{
 const s=advancePilot(dividendFixture(),10080),t=settleBusinessDividend(s,dividend(3000)),u=advancePilot(JSON.parse(JSON.stringify(t)),11520);
 assert.equal(businessDividendReview(u,'reuse-store').paidOre,3000);
 assert.ok(Object.keys(u.profiles).every(id=>reconcileEconomy(u,id).ok));
 assert.deepEqual(businessDividendReview(JSON.parse(JSON.stringify(u)),'reuse-store'),businessDividendReview(u,'reuse-store'));
});
test('9D-50M tampered dividend evidence or allocation fails closed',()=>{
 const s=settleBusinessDividend(advancePilot(dividendFixture(),10080),dividend()),t=structuredClone(s);
 t.calendar.businessDividends[0].amountOre++;
 assert.throws(()=>businessDividendReview(t,'reuse-store'));
 const u=structuredClone(s);u.calendar.businessDividends[0].amountOre++;u.calendar.businessDividends[1].amountOre--;
 for(const [id,delta] of [['npc:0',1],['npc:1',-1]]){
  u.calendar.agents[id].balanceOre+=delta;u.economy.accounts[id].entries.find(e=>e.kind==='business-dividend-received').amountOre+=delta;
 }
 assert.throws(()=>businessDividendReview(u,'reuse-store'));
});

import {settleBusinessShareTrade,businessOwnershipReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const shareTrade=(overrides={})=>({synthetic:true,businessId:'reuse-store',tradeId:'share1',sellerId:'npc:0',buyerId:'npc:1',units:15000,priceOre:10000,buyerAccepted:true,sellerAccepted:true,...overrides});
test('9D-50N secondary purchase transfers units and cash without changing company account',()=>{
 const s=advancePilot(dividendFixture(),10080),before=JSON.stringify(s),cash=businessEconomyReview(s,'reuse-store');
 const t=settleBusinessShareTrade(s,shareTrade()),r=businessOwnershipReview(t,'reuse-store');
 assert.equal(r.totalUnits,45000);assert.equal(r.owners[0].units,15000);assert.equal(r.owners[1].units,30000);
 assert.equal(r.lastTradeImpliedValueOre,30000);
 assert.equal(t.calendar.agents['npc:0'].balanceOre,s.calendar.agents['npc:0'].balanceOre+10000);
 assert.equal(t.calendar.agents['npc:1'].balanceOre,s.calendar.agents['npc:1'].balanceOre-10000);
 assert.deepEqual(businessEconomyReview(t,'reuse-store'),cash);
 assert.equal(reconcileEconomy(t,'npc:0').sharesSoldOre,10000);assert.equal(reconcileEconomy(t,'npc:1').sharesPurchasedOre,10000);
 assert.ok(r.ok&&Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.equal(JSON.stringify(s),before);
});
test('9D-50N future dividend follows transferred units while historical dividend remains unchanged',()=>{
 const s=settleBusinessDividend(advancePilot(dividendFixture(),10080),dividend(3000));
 const t=settleBusinessShareTrade(advancePilot(s,10081),shareTrade()),u=settleBusinessDividend(advancePilot(t,10082),dividend(3000,'div2'));
 const records=businessDividendReview(u,'reuse-store').records;
 assert.equal(records[0].amountOre,2000);assert.equal(records[1].amountOre,1000);
 assert.equal(records[2].amountOre,1000);assert.equal(records[3].amountOre,2000);
 assert.equal(reconcileEconomy(u,'npc:0').dividendsReceivedOre,3000);assert.equal(reconcileEconomy(u,'npc:1').dividendsReceivedOre,3000);
 assert.ok(businessOwnershipReview(u,'reuse-store').ok);
});
test('9D-50N third investor can enter and full seller exit updates dividend consent',()=>{
 const s=advancePilot(dividendFixture(),10080),t=settleBusinessShareTrade(s,shareTrade({buyerId:'npc:2',units:30000,priceOre:10000}));
 const r=businessOwnershipReview(t,'reuse-store');assert.equal(r.owners.length,2);assert.equal(r.owners[0].actorId,'npc:1');assert.equal(r.owners[1].actorId,'npc:2');
 const u=advancePilot(t,10081);
 assert.throws(()=>settleBusinessDividend(u,dividend(3000)));
 const v=settleBusinessDividend(u,{...dividend(3000),acceptedActorIds:['npc:1','npc:2']});
 assert.equal(businessDividendReview(v,'reuse-store').records[1].amountOre,2000);
});
test('9D-50N rejects excess units, unaffordable prices, missing consent and same-minute trades',()=>{
 const s=advancePilot(dividendFixture(),10080),before=JSON.stringify(s);
 for(const change of [{units:30001},{priceOre:1000000},{buyerAccepted:false},{sellerAccepted:false},{buyerId:'npc:0'}])assert.throws(()=>settleBusinessShareTrade(s,shareTrade(change)));
 assert.equal(JSON.stringify(s),before);
 const t=settleBusinessShareTrade(s,shareTrade());assert.throws(()=>settleBusinessShareTrade(t,shareTrade({tradeId:'share2'})));
 assert.throws(()=>settleBusinessDividend(t,dividend(100)));
 const u=advancePilot(t,10081);assert.throws(()=>settleBusinessShareTrade(u,shareTrade()));
});
test('9D-50N capital increase and secondary shares remain distinct across reload',()=>{
 const s=settleBusinessShareTrade(advancePilot(dividendFixture(),10080),shareTrade());
 const t=settleBusinessCapital(advancePilot(s,10081),round([5000,5000],'r2')),r=businessOwnershipReview(t,'reuse-store');
 assert.equal(r.totalUnits,55000);assert.equal(r.owners[0].units,20000);assert.equal(r.owners[1].units,35000);
 assert.equal(businessCapitalReview(t,'reuse-store').totalOre,55000);
 assert.deepEqual(businessOwnershipReview(JSON.parse(JSON.stringify(t)),'reuse-store'),r);
});
test('9D-50N altered trade evidence and missing paired payment rejected',()=>{
 const s=settleBusinessShareTrade(advancePilot(dividendFixture(),10080),shareTrade()),a=structuredClone(s),b=structuredClone(s);
 a.calendar.businessShareTrades[0].units++;assert.throws(()=>businessOwnershipReview(a,'reuse-store'));
 b.economy.accounts['npc:1'].entries=b.economy.accounts['npc:1'].entries.filter(e=>e.kind!=='business-share-purchase');assert.throws(()=>businessOwnershipReview(b,'reuse-store'));
});

import {societyWealthReview} from '../js/Civication/ai/society-metrics.mjs';
test('9D-50O capital without an observed trade is recorded at cost but not marked as wealth',()=>{
 const s=dividendFixture(),before=JSON.stringify(s),r=societyWealthReview(s);
 assert.equal(r.totals.unpricedCostOre,45000);assert.equal(r.totals.markedAssetsOre,0);
 assert.equal(r.companies[0].marketValueOre,null);assert.equal(r.observedAssetsGini,null);
 assert.equal(r.people.find(x=>x.actorId==='npc:0').holdings[0].costOre,30000);
 assert.equal(JSON.stringify(s),before);
});
test('9D-50O secondary sale distinguishes realized loss, acquisition cost and unrealized loss',()=>{
 const s=settleBusinessShareTrade(advancePilot(dividendFixture(),10080),shareTrade()),r=societyWealthReview(s);
 const a=r.people.find(x=>x.actorId==='npc:0'),b=r.people.find(x=>x.actorId==='npc:1');
 assert.equal(a.realizedGainOre,-5000);assert.equal(a.holdings[0].costOre,15000);assert.equal(a.markedAssetsOre,10000);assert.equal(a.unrealizedGainOre,-5000);
 assert.equal(b.realizedGainOre,0);assert.equal(b.holdings[0].costOre,25000);assert.equal(b.markedAssetsOre,20000);assert.equal(b.unrealizedGainOre,-5000);
 assert.equal(r.totals.markedAssetsOre,30000);assert.equal(r.totals.realizedGainOre,-5000);assert.equal(r.totals.unrealizedGainOre,-10000);
 assert.ok(r.observedAssetsGini>=0&&r.observedAssetsGini<=1);
});
test('9D-50O FIFO uses original units before later acquired units',()=>{
 const s=settleBusinessShareTrade(advancePilot(dividendFixture(),10080),shareTrade());
 const t=settleBusinessShareTrade(advancePilot(s,10081),shareTrade({tradeId:'share2',sellerId:'npc:1',buyerId:'npc:2',units:20000,priceOre:20000}));
 const r=societyWealthReview(t),b=r.people.find(x=>x.actorId==='npc:1');
 assert.equal(b.holdings[0].units,10000);assert.equal(b.holdings[0].costOre,6667);assert.equal(b.realizedGainOre,1667);
 assert.equal(r.totals.markedAssetsOre,45000);
});
test('9D-50O stale quotes are omitted and historical paid dividends remain separate from gain',()=>{
 const s=settleBusinessDividend(advancePilot(dividendFixture(),10080),dividend(3000));
 const t=settleBusinessShareTrade(advancePilot(s,10081),shareTrade()),u=advancePilot(t,10082);
 const fresh=societyWealthReview(u),stale=societyWealthReview(u,{maxMarkAgeMinutes:0});
 assert.equal(fresh.totals.dividendsReceivedOre,3000);assert.equal(fresh.totals.paidWagesOre,24000);
 assert.equal(stale.companies[0].markStatus,'stale');assert.equal(stale.totals.markedAssetsOre,0);assert.equal(stale.totals.unpricedCostOre,40000);assert.equal(stale.observedAssetsGini,null);
 assert.equal(stale.totals.realizedGainOre,-5000);
});
test('9D-50O quote rounding conserves aggregate valuation exactly and replay is deterministic',()=>{
 const s=settleBusinessShareTrade(advancePilot(dividendFixture(),10080),shareTrade({units:7,priceOre:5}));
 const r=societyWealthReview(s);
 assert.equal(r.totals.markedAssetsOre,32142);
 assert.equal(r.people.reduce((n,p)=>n+p.markedAssetsOre,0),r.companies[0].marketValueOre);
 assert.deepEqual(societyWealthReview(JSON.parse(JSON.stringify(s))),r);
});
test('9D-50O unreconciled personal cash or altered equity records block wealth calculations',()=>{
 const s=settleBusinessShareTrade(advancePilot(dividendFixture(),10080),shareTrade()),a=structuredClone(s),b=structuredClone(s);
 a.calendar.agents['npc:0'].balanceOre++;assert.throws(()=>societyWealthReview(a));
 b.calendar.businessShareTrades[0].units++;assert.throws(()=>societyWealthReview(b));
});

import {runInvestmentMarket} from '../js/Civication/ai/society-metrics.mjs';
const investorRule=(actorId='npc:1',overrides={})=>({synthetic:true,actorId,enabled:true,savingsGoalOre:5000,maxWeeklySpendOre:20000,maxSinglePurchaseOre:15000,maxExposureBps:6000,maxUnitPriceBps:10000,preferredBusinessIds:['reuse-store'],allowUnpriced:true,...overrides});
const investorOffer=(overrides={})=>({synthetic:true,offerId:'offer1',businessId:'reuse-store',sellerId:'npc:0',units:15000,priceOre:10000,minRetainedUnits:10000,validThroughMinute:10080,sellerAccepted:true,...overrides});
test('9D-50P opted-in investor settles trade with conserved cash and savings',()=>{
 const s=advancePilot(dividendFixture(),10080),before=JSON.stringify(s),r=runInvestmentMarket(s,[investorRule()],[investorOffer()]);
 assert.equal(r.results[0].status,'settled');assert.equal(r.results[0].buyerId,'npc:1');assert.equal(r.cashConserved,true);
 assert.equal(r.investors[0].weekRemainingOre,10000);assert.equal(businessOwnershipReview(r.state,'reuse-store').owners[1].units,30000);
 assert.ok(r.state.calendar.agents['npc:1'].balanceOre>=r.investors[0].protectedOre);assert.equal(JSON.stringify(s),before);
});
test('9D-50P savings goal, exposure, price, budget and opt-in independently prevent purchase',()=>{
 const s=advancePilot(dividendFixture(),10080);
 for(const change of [{savingsGoalOre:1000000},{maxExposureBps:1},{maxUnitPriceBps:100},{maxWeeklySpendOre:9999},{maxSinglePurchaseOre:9999},{enabled:false},{preferredBusinessIds:[]},{allowUnpriced:false}]){
  const r=runInvestmentMarket(s,[investorRule('npc:1',change)],[investorOffer()]);
  assert.equal(r.results[0].status,'unfilled');assert.equal(JSON.stringify(r.state),JSON.stringify(s));
 }
});
test('9D-50P seller consent, expiry and retained units gate the market',()=>{
 const s=advancePilot(dividendFixture(),10080);
 for(const change of [{sellerAccepted:false},{validThroughMinute:10079},{minRetainedUnits:16000}]){
  const r=runInvestmentMarket(s,[investorRule()],[investorOffer(change)]);assert.equal(r.results[0].status,'unfilled');
 }
});
test('9D-50P deterministic matching prefers lower existing exposure and prevents repeat fills',()=>{
 const s=advancePilot(dividendFixture(),10080),p=[investorRule('npc:1'),investorRule('npc:2')],o=[investorOffer(),investorOffer({offerId:'offer2'})];
 const a=runInvestmentMarket(s,p,o),b=runInvestmentMarket(s,[...p].reverse(),[...o].reverse());
 assert.equal(a.results[0].buyerId,'npc:2');assert.equal(a.results[1].reason,'ownership-minute-occupied');
 assert.deepEqual(a.results,b.results);assert.deepEqual(a.state,b.state);
 const again=runInvestmentMarket(a.state,p,o);assert.ok(again.results.every(x=>x.status==='unfilled'));
});
test('9D-50P existing weekly purchases reduce subsequent budget and fresh price permits opted-in buyer',()=>{
 const s=runInvestmentMarket(advancePilot(dividendFixture(),10080),[investorRule()],[investorOffer()]).state;
 const t=advancePilot(s,10081),offer=investorOffer({offerId:'offer2',units:5000,priceOre:4000,minRetainedUnits:5000,validThroughMinute:10081});
 const blocked=runInvestmentMarket(t,[investorRule('npc:1',{maxWeeklySpendOre:13000,allowUnpriced:false})],[offer]);
 assert.equal(blocked.results[0].status,'unfilled');
 const r=runInvestmentMarket(t,[investorRule('npc:1',{maxWeeklySpendOre:14000,allowUnpriced:false})],[offer]);
 assert.equal(r.results[0].status,'settled');assert.equal(r.investors[0].weekRemainingOre,0);
});
test('9D-50P duplicate policies and offers are rejected before settlement',()=>{
 const s=advancePilot(dividendFixture(),10080);
 assert.throws(()=>runInvestmentMarket(s,[investorRule(),investorRule()],[investorOffer()]));
 assert.throws(()=>runInvestmentMarket(s,[investorRule()],[investorOffer(),investorOffer()]));
});

import {settlePersonalLoan,personalCreditReview} from '../js/Civication/ai/household-economy.mjs';
function creditFixture(){
 return advancePilot(settleBusinessCapital(capitalFixture(),round([40000,20000])),10080);
}
const loanTerms=(overrides={})=>({synthetic:true,loanId:'loan1',borrowerId:'npc:0',lenderId:'npc:1',principalOre:2000,weeks:2,weeklyRateBps:25,maxDebtServiceBps:5000,borrowerAccepted:true,lenderAccepted:true,...overrides});
test('9D-50Q funded credit transfers existing cash without creating income',()=>{
 const s=creditFixture(),before=JSON.stringify(s),t=settlePersonalLoan(s,loanTerms()),r=personalCreditReview(t);
 assert.equal(r.principalOutstandingOre,2000);assert.equal(r.loans[0].installments[0].amountOre,1005);assert.equal(r.loans[0].installments[1].amountOre,1002);
 assert.equal(t.calendar.agents['npc:0'].balanceOre,s.calendar.agents['npc:0'].balanceOre+2000);
 assert.equal(t.calendar.agents['npc:1'].balanceOre,s.calendar.agents['npc:1'].balanceOre-2000);
 assert.equal(reconcileEconomy(t,'npc:0').loanReceivedOre,2000);assert.equal(reconcileEconomy(t,'npc:1').loanLentOre,2000);
 assert.equal(reconcileEconomy(t,'npc:0').paidWagesOre,reconcileEconomy(s,'npc:0').paidWagesOre);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.equal(JSON.stringify(s),before);
});
test('9D-50Q ordinary calendar settles installments and interest exactly once',()=>{
 const s=settlePersonalLoan(creditFixture(),loanTerms()),a=advanceTo(s,20159),b=advancePilot(a,20160),t=advanceTo(b,30240),r=personalCreditReview(t);
 assert.equal(personalCreditReview(a).principalOutstandingOre,2000);
 assert.equal(personalCreditReview(b).principalOutstandingOre,1000);
 assert.equal(r.principalOutstandingOre,0);assert.equal(r.interestPaidOre,7);assert.equal(r.loans[0].status,'repaid');
 assert.equal(reconcileEconomy(t,'npc:0').loanRepaidOre,2007);assert.equal(reconcileEconomy(t,'npc:1').loanCollectedOre,2007);
 assert.equal(t.calendar.personalLoanPayments.length,2);assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 assert.deepEqual(personalCreditReview(JSON.parse(JSON.stringify(t))),r);
});
test('9D-50Q credit affordability and consent reject excessive commitments',()=>{
 const s=creditFixture(),before=JSON.stringify(s);
 for(const q of [{principalOre:10000},{maxDebtServiceBps:0},{borrowerAccepted:false},{lenderAccepted:false},{weeklyRateBps:101},{lenderId:'npc:0'}])assert.throws(()=>settlePersonalLoan(s,loanTerms(q)));
 const t=settlePersonalLoan(s,loanTerms());assert.throws(()=>settlePersonalLoan(t,loanTerms()));
 assert.throws(()=>settlePersonalLoan(t,loanTerms({loanId:'loan2'})));assert.equal(JSON.stringify(s),before);
});
test('9D-50Q overdue installment preserves essentials and is retried at next daily boundary',()=>{
 const s=settlePersonalLoan(creditFixture(),loanTerms());s.profiles['npc:0'].economyPolicy.foodReserveOre=200000;
 const t=advanceTo(s,20160),r=personalCreditReview(t);
 assert.equal(r.overdueOre,1005);assert.equal(r.principalOutstandingOre,2000);assert.equal(r.loans[0].status,'overdue');
 assert.throws(()=>settlePersonalLoan(t,loanTerms({loanId:'loan2',principalOre:100})));
 t.profiles['npc:0'].economyPolicy.foodReserveOre=10000;
 const u=advancePilot(t,21600),paid=personalCreditReview(u);
 assert.equal(paid.overdueOre,0);assert.equal(paid.principalOutstandingOre,1000);assert.equal(paid.loans[0].installments[0].paidMinute,21600);
 assert.ok(Object.keys(u.profiles).every(id=>reconcileEconomy(u,id).ok));
});
test('9D-50Q lending cannot spend protected household reserves',()=>{
 const s=creditFixture();s.profiles['npc:1'].economyPolicy.foodReserveOre=200000;
 assert.throws(()=>settlePersonalLoan(s,loanTerms()));
});
test('9D-50Q tampered loan contracts and paired repayment entries are rejected',()=>{
 const t=settlePersonalLoan(creditFixture(),loanTerms()),a=structuredClone(t);
 a.calendar.personalLoans[0].principalOre++;assert.throws(()=>personalCreditReview(a));
 const u=advanceTo(t,20160),b=structuredClone(u);b.economy.accounts['npc:1'].entries=b.economy.accounts['npc:1'].entries.filter(e=>e.kind!=='loan-payment-received');
 assert.throws(()=>personalCreditReview(b));assert.throws(()=>advancePilot(b,b.calendar.minute+1));
});

import {openSavingsBank,settleSavingsTransfer,savingsBankReview} from '../js/Civication/ai/household-economy.mjs';
const bankTerms=(overrides={})=>({synthetic:true,bankId:'bank1',founderId:'npc:0',capitalOre:10000,weeklyRateBps:20,accepted:true,...overrides});
const depositTerms=(overrides={})=>({synthetic:true,bankId:'bank1',transferId:'deposit1',actorId:'npc:1',kind:'deposit',amountOre:20000,accepted:true,...overrides});
function savingsFixture(){return settleSavingsTransfer(openSavingsBank(creditFixture(),bankTerms()),depositTerms());}
test('9D-50R founder capitalization and deposits transfer cash without creating money',()=>{
 const s=creditFixture(),before=JSON.stringify(s),t=settleSavingsTransfer(openSavingsBank(s,bankTerms()),depositTerms()),r=savingsBankReview(t),w=societyWealthReview(t);
 assert.equal(r.cashOre,30000);assert.equal(r.depositLiabilityOre,20000);assert.equal(r.equityOre,10000);
 assert.equal(t.calendar.agents['npc:0'].balanceOre,s.calendar.agents['npc:0'].balanceOre-10000);
 assert.equal(t.calendar.agents['npc:1'].balanceOre,s.calendar.agents['npc:1'].balanceOre-20000);
 assert.equal(w.totals.cashOre+r.cashOre,societyWealthReview(s).totals.cashOre);
 assert.equal(w.totals.savingsDepositsOre,20000);assert.equal(w.totals.savingsBankEquityOre,10000);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.equal(JSON.stringify(s),before);
});
test('9D-50R weekly interest is funded from equity after a full eligible week',()=>{
 const s=savingsFixture(),a=advanceTo(s,20160),t=advanceTo(a,30240),r=savingsBankReview(t);
 assert.equal(savingsBankReview(a).banks[0].interestCreditedOre,0);
 assert.equal(r.banks[0].interestCreditedOre,40);assert.equal(r.depositLiabilityOre,20040);assert.equal(r.cashOre,30000);assert.equal(r.equityOre,9960);
 const u=settleSavingsTransfer(t,depositTerms({kind:'withdrawal',transferId:'withdraw1',amountOre:20040})),v=savingsBankReview(u);
 assert.equal(v.cashOre,9960);assert.equal(v.depositLiabilityOre,0);
 assert.equal(reconcileEconomy(u,'npc:1').bankWithdrawnOre,20040);
 assert.ok(Object.keys(u.profiles).every(id=>reconcileEconomy(u,id).ok));assert.deepEqual(savingsBankReview(JSON.parse(JSON.stringify(u))),v);
});
test('9D-50R midweek withdrawals lower interest base and late deposits do not inflate it',()=>{
 const a=advanceTo(savingsFixture(),20160),b=advancePilot(a,20161);
 const c=settleSavingsTransfer(b,depositTerms({kind:'withdrawal',transferId:'w1',amountOre:10000}));
 const d=settleSavingsTransfer(c,depositTerms({transferId:'d2',amountOre:10000}));
 const r=savingsBankReview(advanceTo(d,30240));assert.equal(r.banks[0].interestCreditedOre,20);assert.equal(r.depositLiabilityOre,20020);
});
test('9D-50R interest cannot exceed bank equity or create unbacked deposits',()=>{
 const s=settleSavingsTransfer(openSavingsBank(creditFixture(),bankTerms({capitalOre:1})),depositTerms());
 const r=savingsBankReview(advanceTo(s,30240));assert.equal(r.banks[0].skippedWeeks,1);assert.equal(r.equityOre,1);assert.equal(r.depositLiabilityOre,20000);assert.equal(r.cashOre,20001);
});
test('9D-50R rejects unfunded deposits, withdrawals, repeated IDs and altered evidence',()=>{
 const s=savingsFixture(),before=JSON.stringify(s);
 for(const q of [{transferId:'d2',amountOre:1000000},{kind:'withdrawal',transferId:'w2',amountOre:20001},{accepted:false},{}])assert.throws(()=>settleSavingsTransfer(s,depositTerms(q)));
 assert.throws(()=>openSavingsBank(s,bankTerms()));assert.equal(JSON.stringify(s),before);
 const t=structuredClone(s);t.calendar.savingsBankEvents[0].amountOre++;assert.throws(()=>savingsBankReview(t));
});
test('9D-50R loan debt and receivables balance in wealth accounts without counting borrowed funds as net wealth',()=>{
 const s=creditFixture(),before=societyWealthReview(s),t=settlePersonalLoan(s,loanTerms()),after=societyWealthReview(t);
 assert.equal(after.totals.receivablesOre,2000);assert.equal(after.totals.loanDebtOre,2000);
 assert.equal(after.totals.observedNetFinancialPositionOre,before.totals.observedNetFinancialPositionOre);
 assert.equal(after.people.find(x=>x.actorId==='npc:0').observedNetFinancialPositionOre,before.people.find(x=>x.actorId==='npc:0').observedNetFinancialPositionOre);
});

import {settleBankLoan} from '../js/Civication/ai/household-economy.mjs';
const bankLoanTerms=(overrides={})=>({synthetic:true,bankId:'bank1',loanId:'bl1',borrowerId:'npc:1',principalOre:2000,weeks:2,weeklyRateBps:25,maxDebtServiceBps:5000,borrowerAccepted:true,bankAccepted:true,...overrides});
test('9D-50S bank lends existing cash without using deposit backing or increasing net wealth',()=>{
 const s=savingsFixture(),before=JSON.stringify(s),t=settleBankLoan(s,bankLoanTerms()),r=savingsBankReview(t),w=societyWealthReview(t);
 assert.equal(r.cashOre,28000);assert.equal(r.depositLiabilityOre,20000);assert.equal(r.equityOre,10000);assert.equal(r.banks[0].loanPrincipalOre,2000);
 assert.equal(w.totals.bankLoanDebtOre,2000);assert.equal(w.totals.observedNetFinancialPositionOre,societyWealthReview(s).totals.observedNetFinancialPositionOre);
 assert.equal(w.totals.cashOre+r.cashOre,societyWealthReview(s).totals.cashOre+savingsBankReview(s).cashOre);
 assert.equal(reconcileEconomy(t,'npc:1').bankBorrowedOre,2000);assert.equal(JSON.stringify(s),before);
});
test('9D-50S weekly installments replenish cash and bank equity increases only by net interest',()=>{
 const s=settleBankLoan(savingsFixture(),bankLoanTerms()),t=advanceTo(s,30240),r=savingsBankReview(t);
 assert.equal(r.loans[0].status,'repaid');assert.equal(r.banks[0].loanPrincipalOre,0);assert.equal(r.banks[0].loanInterestReceivedOre,7);
 assert.equal(r.banks[0].interestCreditedOre,40);assert.equal(r.cashOre,30007);assert.equal(r.equityOre,9967);
 assert.equal(reconcileEconomy(t,'npc:1').bankRepaidOre,2007);assert.deepEqual(savingsBankReview(JSON.parse(JSON.stringify(t))),r);
});
test('9D-50S inadequate bank liquidity or borrower capacity prevents lending',()=>{
 const s=savingsFixture();
 for(const q of [{principalOre:10001},{principalOre:10000},{bankAccepted:false},{borrowerAccepted:false},{borrowerId:'npc:0'}])assert.throws(()=>settleBankLoan(s,bankLoanTerms(q)));
 const t=settleBankLoan(s,bankLoanTerms());
 assert.throws(()=>settleBankLoan(t,bankLoanTerms()));assert.throws(()=>settleBankLoan(t,bankLoanTerms({loanId:'bl2'})));
});
test('9D-50S deposit withdrawal remains fully backed while bank loans are outstanding',()=>{
 const s=settleBankLoan(savingsFixture(),bankLoanTerms()),t=settleSavingsTransfer(s,depositTerms({kind:'withdrawal',transferId:'w1'})),r=savingsBankReview(t);
 assert.equal(r.cashOre,8000);assert.equal(r.depositLiabilityOre,0);assert.equal(r.equityOre,10000);assert.equal(r.loans[0].outstandingPrincipalOre,2000);
});
test('9D-50S delinquency protects household essentials and blocks fresh credit',()=>{
 const s=settleBankLoan(savingsFixture(),bankLoanTerms());s.profiles['npc:1'].economyPolicy.foodReserveOre=200000;
 const t=advanceTo(s,20160),r=savingsBankReview(t);assert.equal(r.loans[0].dueOre,1005);assert.equal(r.loans[0].status,'overdue');
 assert.throws(()=>settleBankLoan(t,bankLoanTerms({loanId:'bl2',principalOre:100})));
 t.profiles['npc:1'].economyPolicy.foodReserveOre=10000;
 const u=advancePilot(t,21600);assert.equal(savingsBankReview(u).loans[0].outstandingPrincipalOre,1000);
 assert.ok(Object.keys(u.profiles).every(id=>reconcileEconomy(u,id).ok));
});
test('9D-50S tampered bank credit evidence fails reconciliation',()=>{
 const s=settleBankLoan(savingsFixture(),bankLoanTerms()),a=structuredClone(s);
 a.calendar.savingsBankEvents.find(e=>e.kind==='loan-open').principalOre++;assert.throws(()=>savingsBankReview(a));
});

import {settleBusinessBankLoan,businessCreditReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const businessLoanTerms=(overrides={})=>({synthetic:true,bankId:'bank1',loanId:'enterprise1',businessId:'reuse-store',principalOre:2000,weeks:2,weeklyRateBps:25,maxDebtServiceBps:5000,businessAccepted:true,bankAccepted:true,...overrides});
function businessCreditFixture(){
 const s=advancePilot(dividendFixture(),10080);
 return openSavingsBank(s,bankTerms({founderId:'npc:0'}));
}
test('9D-50T operating business receives bank funds as debt rather than revenue or equity',()=>{
 const s=businessCreditFixture(),before=JSON.stringify(s),a=businessEconomyReview(s,'reuse-store'),b=savingsBankReview(s);
 const t=settleBusinessBankLoan(s,businessLoanTerms()),r=businessEconomyReview(t,'reuse-store'),bank=savingsBankReview(t);
 assert.equal(r.balanceOre,a.balanceOre+2000);assert.equal(r.receiptsOre,a.receiptsOre);assert.equal(r.contributedCapitalOre,a.contributedCapitalOre);
 assert.equal(r.operations.netTradingLessAssessedOre,a.operations.netTradingLessAssessedOre);
 assert.equal(r.financing.loanPrincipalOre,2000);assert.equal(bank.cashOre,b.cashOre-2000);assert.equal(bank.equityOre,b.equityOre);
 assert.equal(r.distributableOre,0);assert.equal(JSON.stringify(s),before);
});
test('9D-50T loan repayments reconcile bank and company on ordinary calendar',()=>{
 const s=settleBusinessBankLoan(businessCreditFixture(),businessLoanTerms()),t=advanceTo(s,30240),r=businessCreditReview(t,'reuse-store'),b=savingsBankReview(t);
 assert.equal(r.principalOutstandingOre,0);assert.equal(r.principalPaidOre,2000);assert.equal(r.interestPaidOre,7);assert.equal(b.banks[0].loanInterestReceivedOre,7);assert.equal(b.loans[0].status,'repaid');
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 assert.deepEqual(businessCreditReview(JSON.parse(JSON.stringify(t)),'reuse-store'),r);
});
test('9D-50T credit approval requires genuine operating income and available bank funds',()=>{
 const s=businessCreditFixture();
 for(const q of [{principalOre:10001},{principalOre:10000},{maxDebtServiceBps:0},{businessAccepted:false},{bankAccepted:false}])assert.throws(()=>settleBusinessBankLoan(s,businessLoanTerms(q)));
 const t=settleBusinessBankLoan(s,businessLoanTerms());assert.throws(()=>settleBusinessBankLoan(t,businessLoanTerms()));
 assert.throws(()=>settleBusinessDividend(t,dividend(1)));
});
test('9D-50T combined existing business debt service limits additional lending',()=>{
 const s=settleBusinessBankLoan(businessCreditFixture(),businessLoanTerms({principalOre:6000}));
 assert.throws(()=>settleBusinessBankLoan(s,businessLoanTerms({loanId:'enterprise2',principalOre:4000})));
});
test('9D-50T loan evidence is replayed consistently and cannot be duplicated',()=>{
 const s=settleBusinessBankLoan(businessCreditFixture(),businessLoanTerms()),t=structuredClone(s);
 t.calendar.savingsBankEvents.push({...t.calendar.savingsBankEvents.find(e=>e.kind==='business-loan-open')});
 assert.throws(()=>businessCreditReview(t,'reuse-store'));
 const u=advanceTo(s,20160),a=structuredClone(u);
 a.calendar.savingsBankEvents.find(e=>e.kind==='business-loan-payment').amountOre++;
 assert.throws(()=>businessCreditReview(a,'reuse-store'));
});

function distressedBankFixture(){
 const s=settleBankLoan(savingsFixture(),bankLoanTerms());
 s.profiles['npc:1'].economyPolicy.foodReserveOre=200000;
 return s;
}
test('9D-50U bank recognizes staged losses without cancelling contractual debt',()=>{
 const s=distressedBankFixture(),t=advanceTo(s,20160+7*1440),r=savingsBankReview(t),b=r.banks[0];
 assert.equal(b.creditRisk[0].riskClass,'impaired');assert.equal(b.lossAllowanceOre,500);
 assert.equal(b.riskAdjustedEquityOre,b.equityOre-500);assert.equal(r.loans[0].outstandingPrincipalOre,2000);
 const w=societyWealthReview(t);assert.equal(w.totals.bankLossAllowanceOre,500);assert.equal(w.totals.bankLoanDebtOre,2000);
 assert.ok(b.cashOre>=b.depositLiabilityOre);
});
test('9D-50U prolonged delinquency triggers full allowance and credit restriction',()=>{
 const s=advanceTo(distressedBankFixture(),20160+30*1440),r=savingsBankReview(s),b=r.banks[0];
 assert.equal(b.creditRisk[0].riskClass,'nonperforming');assert.equal(b.lossAllowanceOre,2000);
 assert.equal(b.nonperformingLoanRatioBps,10000);assert.equal(b.creditRestricted,true);
 assert.equal(b.riskAdjustedEquityOre,b.equityOre-2000);
 assert.throws(()=>settleBankLoan(s,bankLoanTerms({loanId:'another',principalOre:100})));
 assert.deepEqual(savingsBankReview(JSON.parse(JSON.stringify(s))),r);
});
test('9D-50U recovery reverses impairment when actual payments clear the overdue schedule',()=>{
 const t=advanceTo(distressedBankFixture(),20160+7*1440);
 t.profiles['npc:1'].economyPolicy.foodReserveOre=0;t.profiles['npc:1'].economyPolicy.rentOre=0;t.profiles['npc:1'].economyPolicy.fixedOre=0;
 const u=advanceTo(t,20160+8*1440),r=savingsBankReview(u);
 assert.equal(r.loans[0].status,'repaid');assert.equal(r.banks[0].lossAllowanceOre,0);
 assert.equal(r.banks[0].riskAdjustedEquityOre,r.banks[0].equityOre);
 assert.equal(r.banks[0].loanInterestReceivedOre,7);
 assert.ok(Object.keys(u.profiles).every(id=>reconcileEconomy(u,id).ok));
});
test('9D-50U risk review is read-only and exposes realized bank interest margin',()=>{
 const s=advanceTo(settleBankLoan(savingsFixture(),bankLoanTerms()),30240),before=JSON.stringify(s),r=savingsBankReview(s);
 assert.equal(r.banks[0].netInterestOre,-33);assert.equal(r.banks[0].creditRisk[0].riskClass,'repaid');assert.equal(JSON.stringify(s),before);
});

import {restructureBankLoan} from '../js/Civication/ai/household-economy.mjs';
const workoutTerms=(overrides={})=>({synthetic:true,bankId:'bank1',loanId:'bl1',deferWeeks:1,borrowerAccepted:true,bankAccepted:true,...overrides});
test('9D-50U agreed workout defers due dates without changing cash, debt or contractual interest',()=>{
 const s=advanceTo(distressedBankFixture(),20160+7*1440),before=JSON.stringify(s),b=savingsBankReview(s);
 const t=restructureBankLoan(s,workoutTerms()),r=savingsBankReview(t),q=r.loans[0];
 assert.equal(q.status,'current');assert.equal(q.outstandingPrincipalOre,2000);
 assert.equal(q.installments[0].dueMinute,s.calendar.minute+10080);assert.equal(q.installments[1].dueMinute,s.calendar.minute+20160);
 assert.deepEqual(q.installments.map(x=>x.amountOre),[1005,1002]);
 assert.equal(r.cashOre,b.cashOre);assert.equal(r.depositLiabilityOre,b.depositLiabilityOre);assert.equal(r.equityOre,b.equityOre);
 assert.equal(r.banks[0].creditRisk[0].riskClass,'restructured');assert.equal(r.banks[0].lossAllowanceOre,500);
 assert.equal(JSON.stringify(s),before);
 assert.throws(()=>settleBankLoan(t,bankLoanTerms({loanId:'after-workout',principalOre:100})));
});
test('9D-50U restructured installment uses the normal daily settlement and reverses allowance after repayment',()=>{
 const s=restructureBankLoan(advanceTo(distressedBankFixture(),30240),workoutTerms());
 s.profiles['npc:1'].economyPolicy.foodReserveOre=0;s.profiles['npc:1'].economyPolicy.rentOre=0;s.profiles['npc:1'].economyPolicy.fixedOre=0;
 const a=advanceTo(s,40319);assert.equal(savingsBankReview(a).loans[0].outstandingPrincipalOre,2000);
 const b=advancePilot(a,40320);assert.equal(savingsBankReview(b).loans[0].outstandingPrincipalOre,1000);assert.equal(savingsBankReview(b).banks[0].lossAllowanceOre,250);
 const t=advanceTo(b,50400),r=savingsBankReview(t);
 assert.equal(r.loans[0].status,'repaid');assert.equal(r.banks[0].lossAllowanceOre,0);assert.equal(r.loans[0].interestPaidOre,7);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.deepEqual(savingsBankReview(JSON.parse(JSON.stringify(t))),r);
});
test('9D-50U workout cannot disguise nonperforming credit or reopen bank lending',()=>{
 const s=advanceTo(distressedBankFixture(),20160+30*1440),t=restructureBankLoan(s,workoutTerms()),r=savingsBankReview(t);
 assert.equal(r.loans[0].status,'current');assert.equal(r.banks[0].creditRisk[0].riskClass,'nonperforming');assert.equal(r.banks[0].lossAllowanceOre,2000);assert.equal(r.banks[0].creditRestricted,true);
 assert.throws(()=>settleBankLoan(t,bankLoanTerms({loanId:'new',principalOre:100})));
});
test('9D-50U workout rejects premature, repeated or unaccepted deferral',()=>{
 const early=advanceTo(distressedBankFixture(),20160+6*1440);assert.throws(()=>restructureBankLoan(early,workoutTerms()));
 const s=advanceTo(early,30240),before=JSON.stringify(s);
 for(const q of [{borrowerAccepted:false},{bankAccepted:false},{deferWeeks:0},{deferWeeks:5}])assert.throws(()=>restructureBankLoan(s,workoutTerms(q)));
 const t=restructureBankLoan(s,workoutTerms());assert.throws(()=>restructureBankLoan(t,workoutTerms()));assert.equal(JSON.stringify(s),before);
 const u=structuredClone(t);u.calendar.savingsBankEvents.find(x=>x.kind==='loan-restructure').deferWeeks=5;assert.throws(()=>savingsBankReview(u));
});

import {beginBusinessWindDown,businessWindDownReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const windDownTerms=(overrides={})=>({synthetic:true,businessId:'career-store',decisionId:'wind1',accepted:true,...overrides});
test('9D-50V distressed career employer stops new work and releases employees without erasing past wages',()=>{
 const s=advanceTo(businessCareerFixture(),11520),before=JSON.stringify(s),cash=businessEconomyReview(s,'career-store');
 assert.ok(cash.operations.arrearsOre>0);
 const t=beginBusinessWindDown(s,windDownTerms()),r=businessWindDownReview(t,'career-store');
 assert.equal(r.status,'winding-down');assert.equal(r.remainingCareerEmployees.length,0);assert.equal(r.employmentLosses.length,4);
 assert.equal(r.decision.reason,'persistent-arrears');assert.equal(r.liquidationComplete,false);
 assert.equal(businessEconomyReview(t,'career-store').payroll.paidWageOre,48000);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok&&t.career.actors[id].certificates.length===1));
 assert.equal(JSON.stringify(s),before);
 const u=advanceTo(t,20160);assert.equal(businessLaborReview(u,'career-store').jobs[0].employed.length,0);
 assert.equal(businessEconomyReview(u,'career-store').payroll.paidWageOre,48000);assert.equal(businessWindDownReview(u,'career-store').employmentLosses.length,4);
});
test('9D-50V controlled wind-down preserves arrears and existing cash instead of inventing liquidation proceeds',()=>{
 const s=advanceTo(operatingFixture(4,c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=1000;}),2880);
 const t=beginBusinessWindDown(s,windDownTerms({businessId:'reuse-store'})),r=businessWindDownReview(t,'reuse-store');
 assert.equal(r.cashOre,0);assert.equal(r.knownClaimsOre,5000);assert.equal(r.uncoveredClaimsOre,5000);assert.equal(r.liquidationComplete,false);
 const u=advanceTo(t,4320);assert.equal(businessWindDownReview(u,'reuse-store').knownClaimsOre,8000);
 assert.deepEqual(businessWindDownReview(JSON.parse(JSON.stringify(u)),'reuse-store'),businessWindDownReview(u,'reuse-store'));
});
test('9D-50V healthy business or absent consent cannot initiate wind-down',()=>{
 const s=advanceTo(dividendFixture(),10080),before=JSON.stringify(s);
 assert.throws(()=>beginBusinessWindDown(s,windDownTerms({businessId:'reuse-store'})));
 assert.throws(()=>beginBusinessWindDown(s,windDownTerms({businessId:'reuse-store',accepted:false})));
 assert.equal(JSON.stringify(s),before);
 const t=beginBusinessWindDown(advanceTo(businessCareerFixture(),11520),windDownTerms());
 assert.throws(()=>beginBusinessWindDown(t,windDownTerms()));const a=structuredClone(t);a.calendar.businessWindDowns[0].minute=a.calendar.minute+1;assert.throws(()=>businessWindDownReview(a,'career-store'));
});
test('9D-50V fixed employment commitments remain authored but no new work or purchases begin during wind-down',()=>{
 const s=productionFixture(4,c=>{for(const id of ['used-work','used-work-b']){const b=c.catalog[id].outfitPurchase.secondhand.business;b.openingCashOre=24000;b.operations.rentOre=50000;}});
 const a=advanceTo(s,11520),before=businessEconomyReview(a,'reuse-store'),t=beginBusinessWindDown(a,windDownTerms({businessId:'reuse-store'}));
 const r=businessWindDownReview(t,'reuse-store');assert.equal(r.fixedEmployees.length,2);assert.equal(r.liquidationComplete,false);
 const u=advanceTo(t,20160),after=businessEconomyReview(u,'reuse-store');
 assert.equal(after.payroll.earnedWageOre,before.payroll.earnedWageOre);assert.equal(after.receiptsOre,before.receiptsOre);assert.ok(after.ok);
});

import {settleBusinessLiquidation} from '../js/Civication/ai/autonomous-pilot.mjs';
const closeTerms=(overrides={})=>({synthetic:true,businessId:'reuse-store',decisionId:'close1',creditorsAccepted:true,...overrides});
function cashEstateFixture(){
 const s=advanceTo(operatingFixture(4,c=>{for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=1000;}),2880);
 return beginBusinessWindDown(s,windDownTerms({businessId:'reuse-store'}));
}
function bankEstateFixture(){
 let s=productionFixture(4,(c,p)=>{
  for(const id of ['used-work','used-work-b']){const b=c.catalog[id].outfitPurchase.secondhand.business;b.openingCashOre=24000;b.operations.rentOre=8000;}
  for(const id of Object.keys(p)){c.agents[id].balanceOre=100000;Object.assign(p[id].economyPolicy,{foodReserveOre:10000,rentOre:20000,fixedOre:10000,aidDailyCapOre:0});delete p[id].economyPolicy.sharedHousing;}
 });
 s=openSavingsBank(advanceTo(s,10080),bankTerms({founderId:'npc:0'}));
 s=settleBusinessBankLoan(s,businessLoanTerms({principalOre:6000,weeks:8}));
 return beginBusinessWindDown(advanceTo(s,15840),windDownTerms({businessId:'reuse-store'}));
}
test('9D-50W consensual zero-cash estate closes and stops new operating costs',()=>{
 const s=cashEstateFixture(),before=JSON.stringify(s),t=settleBusinessLiquidation(s,closeTerms()),r=businessWindDownReview(t,'reuse-store');
 assert.equal(r.status,'liquidated');assert.equal(r.liquidationComplete,true);assert.equal(r.liquidation.billsWrittenOffOre,5000);assert.equal(r.knownClaimsOre,0);
 const u=advanceTo(t,4320),cash=businessEconomyReview(u,'reuse-store');
 assert.equal(cash.operations.assessedOre,6000);assert.equal(cash.operations.paidOre,1000);assert.equal(cash.operations.arrearsOre,0);
 assert.equal(JSON.stringify(s),before);assert.deepEqual(businessWindDownReview(JSON.parse(JSON.stringify(u)),'reuse-store'),businessWindDownReview(u,'reuse-store'));
});
test('9D-50W final bank loss reduces equity and closes debt without fabricating repayment',()=>{
 const s=bankEstateFixture(),before=savingsBankReview(s),t=settleBusinessLiquidation(s,closeTerms()),r=savingsBankReview(t),c=businessCreditReview(t,'reuse-store');
 assert.equal(r.cashOre,before.cashOre);assert.equal(r.equityOre,before.equityOre-6000);assert.equal(r.banks[0].realizedCreditLossOre,6000);
 assert.equal(r.loans[0].status,'liquidated');assert.equal(r.loans[0].liquidation.recoveryOre,0);assert.equal(c.principalOutstandingOre,0);assert.equal(c.principalPaidOre,0);
 assert.equal(businessWindDownReview(t,'reuse-store').liquidation.billsWrittenOffOre,3000);
 const u=advanceTo(t,30240);assert.equal(savingsBankReview(u).banks[0].realizedCreditLossOre,6000);
 assert.ok(Object.keys(u.profiles).every(id=>reconcileEconomy(u,id).ok));
});
test('9D-50W rejects missing consent, repeated closure and tampered paired loss records',()=>{
 const s=bankEstateFixture();assert.throws(()=>settleBusinessLiquidation(s,closeTerms({creditorsAccepted:false})));
 const t=settleBusinessLiquidation(s,closeTerms());assert.throws(()=>settleBusinessLiquidation(t,closeTerms()));
 const u=structuredClone(t);u.calendar.businessLiquidations[0].bankClaims[0].writeOffOre++;assert.throws(()=>businessCreditReview(u,'reuse-store'));
});
test('9D-50W inventory remains a hard blocker to cash-only liquidation',()=>{
 const s=settleBusinessBankLoan(businessCreditFixture(),businessLoanTerms({principalOre:6000,weeks:8}));
 const t=beginBusinessWindDown(advanceTo(s,35*1440),windDownTerms({businessId:'reuse-store'}));
 assert.ok(businessEconomyReview(t,'reuse-store').production[0].available>0);
 assert.throws(()=>settleBusinessLiquidation(t,closeTerms()));
});

import {settleEstateStockSale,estateStockReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const estateSale=(overrides={})=>({synthetic:true,businessId:'reuse-store',saleId:'sale1',productId:'repaired-kit',buyerId:'npc:3',units:2,amountOre:3000,buyerAccepted:true,estateAccepted:true,...overrides});
function stockEstateFixture(withCapital=false){
 let s=productionFixture(4,(c,p)=>{
  for(const id of ['used-work','used-work-b']){const b=c.catalog[id].outfitPurchase.secondhand.business;b.openingCashOre=24000;b.operations.rentOre=8000;}
  for(const id of Object.keys(p)){c.agents[id].balanceOre=100000;Object.assign(p[id].economyPolicy,{foodReserveOre:10000,rentOre:20000,fixedOre:10000,aidDailyCapOre:0});delete p[id].economyPolicy.sharedHousing;delete p[id].businessDemand;}
  c.agents['npc:3'].placeId='clothingshop';c.agents['npc:3'].homeId='clothingshop';
 });
 if(withCapital)s=settleBusinessCapital(s,round([1000,1000]));
 return beginBusinessWindDown(advanceTo(s,11520),windDownTerms({businessId:'reuse-store'}));
}
test('9D-50X estate proceeds transfer actual cash and produced goods rather than trading revenue',()=>{
 const s=stockEstateFixture(),before=JSON.stringify(s),b=businessEconomyReview(s,'reuse-store'),t=settleEstateStockSale(s,estateSale()),r=businessEconomyReview(t,'reuse-store');
 assert.equal(r.production[0].estateSold,2);assert.equal(r.production[0].available,0);assert.equal(r.estateReceiptsOre,3000);
 assert.equal(r.receiptsOre,b.receiptsOre);assert.equal(r.operations.arrearsOre,b.operations.arrearsOre-3000);
 assert.equal(reconcileEconomy(t,'npc:3').estateSpentOre,3000);assert.equal(t.calendar.agents['npc:3'].balanceOre,s.calendar.agents['npc:3'].balanceOre-3000);
 assert.equal(estateStockReview(t,'reuse-store').sales[0].placeId,'clothingshop');assert.equal(JSON.stringify(s),before);
});
test('9D-50X partial sales cannot close estate until produced inventory is resolved',()=>{
 const s=stockEstateFixture(),t=settleEstateStockSale(s,estateSale({units:1,amountOre:1500}));
 assert.equal(estateStockReview(t,'reuse-store').availableProducts[0].units,1);
 assert.throws(()=>settleBusinessLiquidation(t,closeTerms()));
 const u=settleEstateStockSale(t,estateSale({saleId:'sale2',units:1,amountOre:1500})),v=settleBusinessLiquidation(u,closeTerms());
 assert.equal(businessWindDownReview(v,'reuse-store').status,'liquidated');assert.equal(businessWindDownReview(v,'reuse-store').liquidation.billsWrittenOffOre,15000);
 assert.equal(estateStockReview(v,'reuse-store').proceedsOre,3000);
 assert.deepEqual(estateStockReview(JSON.parse(JSON.stringify(v)),'reuse-store'),estateStockReview(v,'reuse-store'));
});
test('9D-50X stock sales reject remote buyers, excessive quantities, missing consent and duplicate sale IDs',()=>{
 const s=stockEstateFixture(),before=JSON.stringify(s);
 for(const q of [{buyerId:'npc:1'},{units:3},{amountOre:1000000},{buyerAccepted:false},{estateAccepted:false},{productId:'unknown'}])assert.throws(()=>settleEstateStockSale(s,estateSale(q)));
 const t=settleEstateStockSale(s,estateSale({units:1}));assert.throws(()=>settleEstateStockSale(t,estateSale({units:1})));
 assert.equal(JSON.stringify(s),before);
 const a=structuredClone(t);a.calendar.businessEstateSales[0].amountOre++;assert.throws(()=>estateStockReview(a,'reuse-store'));
});
test('9D-50X closed estate realizes historical equity acquisition costs as losses, not unrealized marks',()=>{
 const s=stockEstateFixture(true),t=settleEstateStockSale(s,estateSale()),u=settleBusinessLiquidation(t,closeTerms()),r=societyWealthReview(u);
 assert.equal(r.companies.find(x=>x.businessId==='reuse-store').markStatus,'liquidated');assert.equal(r.totals.markedAssetsOre,0);assert.equal(r.totals.realizedGainOre,-2000);
 assert.equal(r.totals.unrealizedGainOre,0);assert.equal(r.totals.unpricedCostOre,0);
 assert.equal(r.people.find(x=>x.actorId==='npc:0').holdings[0].realizedLiquidationLossOre,1000);
 assert.throws(()=>settleEstateStockSale(u,estateSale({saleId:'later'})));
 assert.deepEqual(societyWealthReview(JSON.parse(JSON.stringify(u))),r);
});

import {businessRecoveryReview} from '../js/Civication/ai/autonomous-pilot.mjs';
function recoveryFixture(count=4,positions=2,opensDay=9,mutate=()=>{}){
 return businessCareerFixture(count,(c,p,k)=>{
  c.catalog['recovery-stock']=structuredClone(c.catalog['used-stock']);
  c.catalog['recovery-stock'].id='recovery-stock';
  const b=c.catalog['recovery-stock'].outfitPurchase.secondhand.business;
  b.id='recovery-store';b.openingCashOre=count*30000;b.operations.rentOre=500;
  c.catalog['recovery-work']={...structuredClone(c.catalog['retail-work']),id:'recovery-work',businessEmployment:{synthetic:true,businessId:'recovery-store',wageOrePerHour:13000}};
  k.jobs.push({...structuredClone(k.jobs[0]),id:'recovery-job',eventId:'recovery-work',positions,opensDay,wageOrePerHour:13000});
  mutate(c,p,k);
 });
}
test('9D-50Y workers move to distinct funded employers after controlled wind-down',()=>{
 const s=advanceTo(recoveryFixture(),11520),t=beginBusinessWindDown(s,windDownTerms()),r=businessRecoveryReview(t);
 assert.equal(r.affected,4);assert.equal(r.reemployed,0);assert.equal(r.seekingWork,4);
 const u=advanceTo(t,9*1440+1),v=businessRecoveryReview(u);
 assert.equal(v.reemployed,2);assert.equal(v.seekingWork,2);
 assert.ok(v.rows.filter(x=>x.status==='reemployed').every(x=>x.oldBusinessId==='career-store'&&x.businessId==='recovery-store'&&x.daysToReemployment===1&&x.certificates.includes('retail-cert')));
 assert.equal(businessLaborReview(u,'career-store').jobs[0].employed.length,0);
 assert.equal(businessLaborReview(u,'recovery-store').jobs[0].employed.length,2);
 const end=advanceTo(u,20160),e=businessRecoveryReview(end);
 assert.equal(e.rows.reduce((n,x)=>n+x.recoveryPaidOre,0),26000);
 assert.equal(businessEconomyReview(end,'career-store').payroll.paidWageOre,48000);
 assert.equal(businessEconomyReview(end,'recovery-store').payroll.paidWageOre,26000);
 assert.ok(businessEconomyReview(end,'career-store').payrollOk&&businessEconomyReview(end,'recovery-store').payrollOk);
 assert.ok(Object.keys(end.profiles).every(id=>reconcileEconomy(end,id).ok));
});
test('9D-50Y reemployment capacity scales and leaves no duplicate assignments',()=>{
 const s=advanceTo(recoveryFixture(12,6),11520),t=beginBusinessWindDown(s,windDownTerms()),u=advanceTo(t,20160),r=businessRecoveryReview(u);
 assert.equal(r.affected,12);assert.equal(r.reemployed,6);assert.equal(r.seekingWork,6);
 assert.equal(r.rows.reduce((n,x)=>n+x.recoveryPaidOre,0),78000);
 assert.equal(businessEconomyReview(u,'career-store').payroll.paidWageOre,144000);
 assert.equal(businessEconomyReview(u,'recovery-store').payroll.paidWageOre,78000);
 assert.equal(businessLaborReview(u,'career-store').jobs[0].employed.length,0);
 assert.ok(Object.keys(u.profiles).every(id=>reconcileEconomy(u,id).ok));
});
test('9D-50Y reemployment preserves closed employer history across reload and repeated decisions',()=>{
 const s=beginBusinessWindDown(advanceTo(recoveryFixture(),11520),windDownTerms());
 const t=advanceTo(s,20160),u=advanceTo(JSON.parse(JSON.stringify(advanceTo(s,13000))),20160);
 assert.deepEqual(businessRecoveryReview(t),businessRecoveryReview(u));
 assert.deepEqual(businessLaborReview(t,'career-store'),businessLaborReview(u,'career-store'));
 assert.deepEqual(businessLaborReview(t,'recovery-store'),businessLaborReview(u,'recovery-store'));
 assert.equal(businessRecoveryReview(t).rows.length,4);
 assert.equal(t.career.losses.filter(x=>x.reason==='business-wind-down').length,4);
});
test('9D-50Y historical payroll is attributed to the correct employer after a job change',()=>{
 const s=advanceTo(recoveryFixture(4,2,7),10081),a=businessEconomyReview(s,'career-store'),b=businessEconomyReview(s,'recovery-store');
 assert.equal(a.payroll.paidWageOre,48000);assert.equal(b.payroll.paidWageOre,0);
 assert.equal(businessLaborReview(s,'recovery-store').jobs[0].employed.length,2);
 assert.ok(a.payrollOk&&b.payrollOk);
 const t=advanceTo(s,20160),x=businessEconomyReview(t,'career-store'),y=businessEconomyReview(t,'recovery-store');
 assert.ok(x.payrollOk&&y.payrollOk);assert.equal(y.payroll.paidWageOre,26000);
});

test('9D-50Y two employers in one pay week reconcile a single combined household payment',()=>{
 const s=businessCareerFixture(4,(c,p,k)=>{
  c.minute=4*1440+360;
  k.jobs[0].opensDay=5;k.jobs[0].weekdays=[5];
  c.catalog['recovery-stock']=structuredClone(c.catalog['used-stock']);c.catalog['recovery-stock'].id='recovery-stock';
  const b=c.catalog['recovery-stock'].outfitPurchase.secondhand.business;b.id='recovery-store';b.openingCashOre=120000;b.operations.rentOre=500;
  c.catalog['recovery-work']={...structuredClone(c.catalog['retail-work']),id:'recovery-work',businessEmployment:{synthetic:true,businessId:'recovery-store',wageOrePerHour:13000}};
  k.jobs.push({...structuredClone(k.jobs[0]),id:'recovery-job',eventId:'recovery-work',positions:2,opensDay:6,weekdays:[6],wageOrePerHour:13000});
 });
 const before=advanceTo(s,10079),a=businessEconomyReview(before,'career-store'),b=businessEconomyReview(before,'recovery-store');
 assert.equal(a.payroll.unpaidWageOre,48000);assert.equal(b.payroll.unpaidWageOre,26000);assert.ok(a.payrollOk&&b.payrollOk);
 const t=advancePilot(before,10080),x=businessEconomyReview(t,'career-store'),y=businessEconomyReview(t,'recovery-store');
 assert.equal(x.payroll.paidWageOre,48000);assert.equal(y.payroll.paidWageOre,26000);assert.ok(x.payrollOk&&y.payrollOk);
 const hired=businessLaborReview(t,'recovery-store').jobs[0].employed;
 for(const id of Object.keys(t.profiles)){
  const l=t.economy.accounts[id],amount=hired.includes(id)?25000:12000;
  assert.equal(l.entries.filter(e=>e.kind==='payroll').length,1);
  assert.equal(l.paidWagesOre,amount);assert.ok(reconcileEconomy(t,id).ok);
 }
 const bad=structuredClone(t),id=hired[0];bad.economy.accounts[id].entries.find(e=>e.kind==='payroll').amountOre++;
 assert.equal(businessEconomyReview(bad,'career-store').payrollOk,false);
 assert.equal(businessEconomyReview(bad,'recovery-store').payrollOk,false);
});

import {establishEnterprise,enterpriseEstablishmentReview} from '../js/Civication/ai/autonomous-pilot.mjs';
function formationFixture(){
 const s=businessCareerFixture(4,(c,p)=>{
  c.places.office={opening:[[0,10080]],capacity:4};
  c.routes.push({id:'new-office-out',from:'home',to:'office',mode:'walk',minutes:10,costOre:500},{id:'new-office-back',from:'office',to:'home',mode:'walk',minutes:10,costOre:500});
  for(const slot of ['breakfast','lunch','dinner'])c.catalog['formation-'+slot]={id:'formation-'+slot,kind:'meal',placeId:'home',durationMinutes:30,priceOre:2000,relief:100,dailyMeal:{synthetic:true,slot,setting:'home',foodTags:['grain']}};
  c.catalog['formation-rest']={id:'formation-rest',kind:'rest',placeId:'home',durationMinutes:30,priceOre:0,relief:100};
  for(const id of Object.keys(p)){c.agents[id].balanceOre=200000;p[id].economyPolicy.foodReserveOre=10000;}
 });
 return beginBusinessWindDown(advanceTo(s,11520),windDownTerms());
}
function formationTerms(overrides={}){
 const id='new-store',placeId='office';
 return {synthetic:true,accepted:true,
  plan:{synthetic:true,businessId:id,placeId,founders:[{synthetic:true,actorId:'npc:0',contributionOre:50000,accepted:true},{synthetic:true,actorId:'npc:1',contributionOre:50000,accepted:true}],requiredCertificates:['retail-cert'],equipmentOre:10000,setupOre:5000,workingCapitalOre:85000,firstPayrollOre:26000,firstMaterialOre:0,firstFixedOre:1000,observedDemandUnits:2,minimumDemandUnits:2,outputCapacityUnits:2},
  listing:{id:'new-listing',kind:'outfit-purchase',placeId,durationMinutes:20,priceOre:12000,outfitPurchase:{synthetic:true,kind:'work',count:1,secondhand:{synthetic:true,stock:0,conditionPercent:60,referencePriceOre:24000,acceptsSales:true,business:{synthetic:true,id,openingCashOre:0,operations:{synthetic:true,cycleDays:1,rentOre:500,utilitiesOre:250,otherOre:250,cashReserveOre:0}}}}},
  workEvent:{id:'new-work',kind:'work',placeId,durationMinutes:60,priceOre:0,businessEmployment:{synthetic:true,businessId:id,wageOrePerHour:13000,production:{synthetic:true,eventId:'new-product',units:1}}},
  productEvent:{id:'new-product',kind:'business-purchase',placeId,durationMinutes:20,priceOre:18000,businessProduct:{synthetic:true,businessId:id,units:1}},
  job:{id:'new-job',eventId:'new-work',topicId:'retail',requires:['retail-cert'],positions:2,wageOrePerHour:13000,weekdays:[6],startMinute:360,endMinute:480,opensDay:9},
  customers:['npc:2','npc:3'].map(actorId=>({actorId,accepted:true,policy:{synthetic:true,eventIds:['new-product'],weeklyBudgetOre:19000,maxTripOre:19000,maxWeeklyPurchases:1}})),...overrides};
}
test('9D-50Z accepted formation creates new funded business without retroactive costs or fictitious opening cash',()=>{
 const s=formationFixture(),before=JSON.stringify(s),t=establishEnterprise(s,formationTerms()),r=enterpriseEstablishmentReview(t).enterprises[0],cash=businessEconomyReview(t,'new-store');
 assert.equal(r.capitalOre,100000);assert.equal(r.openingCostOre,15000);assert.equal(r.cashOre,85000);assert.equal(cash.operations.cycles,0);assert.equal(cash.receiptsOre,0);assert.equal(cash.openingCashOre,0);
 assert.equal(businessOwnershipReview(t,'new-store').totalUnits,100000);assert.equal(businessEconomyReview(t,'career-store').payroll.paidWageOre,48000);
 for(const id of ['npc:0','npc:1'])assert.equal(t.calendar.agents[id].balanceOre,s.calendar.agents[id].balanceOre-50000);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.equal(JSON.stringify(s),before);
});
test('9D-50Z new jobs, actual production and sales emerge through ordinary calendar',()=>{
 const s=establishEnterprise(formationFixture(),formationTerms()),t=advanceTo(s,20160),r=enterpriseEstablishmentReview(t).enterprises[0],cash=businessEconomyReview(t,'new-store');
 assert.equal(r.employed,2);assert.equal(cash.payroll.paidWageOre,26000);assert.equal(cash.production[0].produced,2);
 assert.equal(cash.production[0].sold,2);assert.equal(cash.receiptsOre,36000);assert.equal(cash.operations.cycles,6);
 assert.equal(cash.balanceOre,89000);assert.ok(cash.ok);
 assert.equal(businessRecoveryReview(t).reemployed,2);assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-50Z rejects insufficient demand, occupied venue, inadequate funding and missing founder consent atomically',()=>{
 const s=formationFixture(),before=JSON.stringify(s);
 for(const change of [p=>p.observedDemandUnits=0,p=>p.placeId='clothingshop',p=>p.founders[0].accepted=false,p=>p.founders[0].contributionOre=10000000,p=>p.requiredCertificates=['unknown'],p=>p.firstPayrollOre=1]){
  const terms=formationTerms();change(terms.plan);assert.throws(()=>establishEnterprise(s,terms));
 }
 assert.equal(JSON.stringify(s),before);
 const t=establishEnterprise(s,formationTerms());assert.throws(()=>establishEnterprise(t,formationTerms()));
});
test('9D-50Z formation reload preserves new venue, ownership, production and employment',()=>{
 const s=establishEnterprise(formationFixture(),formationTerms()),a=advanceTo(s,20160),b=advanceTo(JSON.parse(JSON.stringify(advanceTo(s,13000))),20160);
 assert.deepEqual(enterpriseEstablishmentReview(a),enterpriseEstablishmentReview(b));assert.deepEqual(businessEconomyReview(a,'new-store'),businessEconomyReview(b,'new-store'));
 const t=structuredClone(a);t.calendar.businessFormations[0].capitalOre++;assert.throws(()=>enterpriseEstablishmentReview(t));
});

import {societyMacroReview,societyMacroPeriods} from '../js/Civication/ai/society-metrics.mjs';
test('9D-51A macro sector accounts exclude intermediate wholesale from final retail turnover',()=>{
 const s=advancePilot(supplyChainFixture(108),10080),before=JSON.stringify(s),r=societyMacroReview(s);
 assert.equal(r.population,108);assert.equal(r.labor.observedEmployed,54);
 assert.equal(r.flows.grossBusinessSalesOre,621000);assert.equal(r.flows.intermediateWholesaleOre,135000);assert.equal(r.flows.householdRetailOre,486000);
 assert.equal(r.flows.businessWagesOre,405000);assert.equal(r.outputs.reduce((n,x)=>n+x.produced,0),54);
 assert.equal(r.outputs.reduce((n,x)=>n+x.wholesaleSold,0),27);
 assert.equal(r.outputs.reduce((n,x)=>n+x.retailSold,0),27);
 assert.ok(r.ok);assert.equal(JSON.stringify(s),before);
});
test('9D-51A capital and new production remain distinct from turnover and employment recovers',()=>{
 const s=formationFixture(),a=societyMacroReview(s),t=establishEnterprise(s,formationTerms()),b=societyMacroReview(t),c=societyMacroReview(advanceTo(t,20160));
 assert.equal(a.labor.careerUnemployed,4);assert.equal(a.labor.careerUnemploymentRate,1);
 assert.equal(b.flows.paidInCapitalOre-a.flows.paidInCapitalOre,100000);
 assert.equal(b.flows.formationExpenseOre-a.flows.formationExpenseOre,15000);
 assert.equal(b.stocks.observedCashOre,a.stocks.observedCashOre-15000);
 assert.equal(b.flows.householdRetailOre,0);
 assert.equal(c.labor.careerEmployed,2);assert.equal(c.labor.careerUnemploymentRate,.5);
 assert.equal(c.businesses.newlyEstablished,1);assert.equal(c.flows.householdRetailOre,36000);
});
test('9D-51A observed price comparison uses matched base-period quantities and excludes missing products',()=>{
 const sample=(minute,rows)=>({synthetic:true,authority:'read-only',ok:true,minute,flows:{householdRetailOre:rows.reduce((n,x)=>n+x.amountOre,0)},labor:{observedEmployed:2},sales:rows});
 const item=(ref,productId,units,amountOre,minute)=>({ref,businessId:'shop',productId,kind:'produced',units,amountOre,minute});
 const a=sample(0,[]),b=sample(10,[item('a','one',2,200,5),item('b','two',1,100,8)]),c=sample(20,[...b.sales,item('c','one',1,120,12),item('d','three',1,300,18)]);
 const r=societyMacroPeriods(a,b,c);
 assert.equal(r.first.flows.householdRetailOre,300);assert.equal(r.second.flows.householdRetailOre,420);
 assert.equal(r.matchedProducedPriceIndex,120);assert.equal(r.baseBasketCoverage,2/3);assert.equal(r.matchedProducts,1);
 const missing=sample(20,[...b.sales,item('d','three',1,300,18)]);
 assert.equal(societyMacroPeriods(a,b,missing).matchedPriceChange,null);
 const bad=structuredClone(c);bad.sales[0].amountOre++;assert.throws(()=>societyMacroPeriods(a,b,bad));
});
test('9D-51A macro periods from actual calendar snapshots handle absent price evidence and preserve replay',()=>{
 const s=supplyChainFixture(),a=societyMacroReview(advanceTo(s,9120)),b=societyMacroReview(advanceTo(s,9600)),c=societyMacroReview(advanceTo(s,10080)),r=societyMacroPeriods(a,b,c);
 assert.equal(r.first.flows.householdRetailOre+r.second.flows.householdRetailOre,c.flows.householdRetailOre-a.flows.householdRetailOre);
 assert.equal(r.matchedProducedPriceIndex,null);
 assert.deepEqual(societyMacroReview(JSON.parse(JSON.stringify(advanceTo(s,10080)))),c);
 const bad=advanceTo(s,10080);bad.calendar.agents['npc:0'].balanceOre++;assert.throws(()=>societyMacroReview(bad));
});

import {recordSocietyMacroCheckpoint,societyCycleReview} from '../js/Civication/ai/society-metrics.mjs';
test('9D-51B chronological observations are replayable, read-only and require exact intervals',()=>{
 const s=supplyChainFixture(),a=advanceTo(s,9120),b=advanceTo(a,9600),c=advanceTo(b,10080),before=JSON.stringify(c),options={intervalMinutes:480};
 const h1=recordSocietyMacroCheckpoint(a,[],options),h2=recordSocietyMacroCheckpoint(b,h1,options),h3=recordSocietyMacroCheckpoint(c,h2,options);
 assert.equal(h1.length,1);assert.equal(h2.length,2);assert.equal(h3.length,3);assert.equal(JSON.stringify(c),before);
 assert.deepEqual(recordSocietyMacroCheckpoint(c,h3,options),h3);
 assert.throws(()=>recordSocietyMacroCheckpoint(c,h1,options));
 assert.throws(()=>recordSocietyMacroCheckpoint(a,h3,options));
 const r=societyCycleReview(h3);assert.equal(r.intervalMinutes,480);assert.equal(r.observations,3);
 assert.equal(r.latest.phase,'insufficient-price-evidence');assert.equal(r.latest.realWageGrowth,null);
 assert.deepEqual(societyCycleReview(JSON.parse(JSON.stringify(h3))),r);
});
function cycleSample({minute,retail=0,wages=0,produced=0,sold=0,employed=2,result=0,sales=[],cash=100000,arrears=0}){
 return {synthetic:true,authority:'read-only',ok:true,minute,population:4,
  labor:{observedEmployed:employed,careerParticipants:4,careerUnemployed:4-employed,careerUnemploymentRate:(4-employed)/4},
  stocks:{householdCashOre:cash,bankDepositsOre:1000,householdArrearsOre:0,businessArrearsOre:arrears,bankLossAllowanceOre:0},
  flows:{householdRetailOre:retail,householdWagesOre:wages,secondhandRetailOre:0},
  outputs:[{businessId:'shop',productId:'goods',produced,retailSold:sold,wholesaleSold:0,estateSold:0,available:produced-sold,reserved:0}],
  enterpriseResults:[{businessId:'shop',operatingResultOre:result,arrearsOre:arrears,liquidated:false}],sales};
}
const cycleSale=(ref,minute,units,amountOre)=>({ref,minute,units,amountOre,kind:'produced',businessId:'shop',productId:'goods'});
test('9D-51B falling real turnover and employment reveal contraction with inventory accumulation',()=>{
 const a=cycleSample({minute:0}),sale=cycleSale('a',5,10,1000);
 const b=cycleSample({minute:10,retail:1000,wages:1000,produced:10,sold:10,result:200,sales:[sale]});
 const c=cycleSample({minute:20,retail:1600,wages:2100,produced:20,sold:15,employed:1,result:100,arrears:250,cash:95000,sales:[sale,cycleSale('b',15,5,600)]});
 const r=societyCycleReview([a,b,c]).latest;
 assert.equal(r.phase,'contraction');assert.equal(r.matchedProducedPriceIndex,120);
 assert.ok(Math.abs(r.realRetailGrowth+.5)<1e-9);assert.ok(Math.abs(r.realWageGrowth-(1.1/1.2-1))<1e-9);
 assert.equal(r.products[0].stockChange,5);assert.equal(r.products[0].inventoryPressure,'building');
 assert.equal(r.previousOperatingResultOre,200);assert.equal(r.operatingResultOre,-100);assert.equal(r.lossMakingBusinesses,1);
 assert.equal(r.businessArrearsChangeOre,250);assert.equal(r.householdLiquidFundsChangeOre,-5000);
});
test('9D-51B rising real turnover and employment classify expansion and stock drawdown',()=>{
 const a=cycleSample({minute:0}),sale=cycleSale('a',5,5,500);
 const b=cycleSample({minute:10,retail:500,wages:500,produced:10,sold:5,result:-100,sales:[sale]});
 const c=cycleSample({minute:20,retail:1500,wages:1100,produced:17,sold:15,employed:3,result:300,sales:[sale,cycleSale('b',15,10,1000)]});
 const r=societyCycleReview([a,b,c]).latest;
 assert.equal(r.phase,'expansion');assert.equal(r.realRetailGrowth,1);assert.equal(r.products[0].inventoryPressure,'drawing-down');assert.equal(r.products[0].stockChange,-3);
 assert.equal(r.operatingResultOre,400);assert.equal(r.careerUnemploymentRate,.25);
 const bad=structuredClone(c);bad.outputs[0].produced=16;assert.throws(()=>societyCycleReview([a,b,bad]));
 const missing=structuredClone(c);missing.outputs=[];assert.throws(()=>societyCycleReview([a,b,missing]));
});
test('9D-51B new business appears in real observations without backdated inventory or fictitious operating results',()=>{
 const s=formationFixture(),a=societyMacroReview(s),t=establishEnterprise(s,formationTerms()),b=societyMacroReview(advanceTo(t,20160)),c=societyMacroReview(advanceTo(t,28800));
 const r=societyCycleReview([a,b,c]).latest;
 assert.equal(r.products[0].businessId,'new-store');assert.equal(r.products[0].previousCommercialSales,2);
 assert.equal(r.firmResults.length,2);assert.equal(r.careerUnemploymentRate,.5);
 assert.equal(b.enterpriseResults.find(x=>x.businessId==='new-store').operatingResultOre,4000);
 assert.equal(b.enterpriseResults.find(x=>x.businessId==='new-store').formationExpenseOre,15000);
});

import {enableProductionResponse,productionResponseReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const responseTerms=(overrides={})=>({synthetic:true,accepted:true,businessId:'reuse-store',productId:'repaired-kit',periodDays:1,coverPeriods:1,bootstrapUnits:1,minimumStockUnits:0,maximumStockUnits:1,maximumProductionUnits:1,...overrides});
test('9D-51C production admission counts pending output and caps new funded work',()=>{
 const s=productionFixture(),before=JSON.stringify(s),t=enableProductionResponse(s,responseTerms()),a=advanceTo(t,9001),r=productionResponseReview(a,'reuse-store').products[0];
 assert.equal(r.pendingProductionUnits,1);assert.equal(r.committedProductionUnits,1);assert.equal(r.allowNextBlock,false);
 const u=advanceTo(a,10080),b=businessEconomyReview(u,'reuse-store'),p=productionResponseReview(u,'reuse-store').products[0];
 assert.equal(b.production[0].produced,1);assert.equal(b.production[0].sold,1);assert.equal(b.payroll.paidWageOre,12000);
 assert.equal(p.committedProductionUnits,1);assert.equal(p.reason,'period-capacity');assert.equal(JSON.stringify(s),before);
 assert.ok(Object.keys(u.profiles).every(id=>reconcileEconomy(u,id).ok));
 const next=advanceTo(u,10440),q=productionResponseReview(next,'reuse-store').products[0];
 assert.equal(q.observed,true);assert.equal(q.priorRetailUnits,1);assert.equal(q.targetStockUnits,1);assert.equal(q.committedProductionUnits,0);assert.equal(q.allowNextBlock,true);
});
test('9D-51C absent completed demand reduces target without cancelling existing work or employment',()=>{
 const s=productionFixture(4,(_c,p)=>{for(const q of Object.values(p))delete q.businessDemand;}),a=advanceTo(s,9001),before=JSON.stringify(a);
 const t=enableProductionResponse(a,responseTerms()),r=productionResponseReview(t,'reuse-store').products[0];
 assert.equal(r.pendingProductionUnits,2);assert.equal(r.allowNextBlock,false);assert.equal(r.committedProductionUnits,0);
 const u=advanceTo(t,10440),q=productionResponseReview(u,'reuse-store').products[0];
 assert.equal(q.priorSalesUnits,0);assert.equal(q.targetStockUnits,0);assert.equal(q.availableUnits,2);assert.equal(q.allowNextBlock,false);
 assert.equal(businessEconomyReview(u,'reuse-store').payroll.paidWageOre,24000);
 assert.equal(u.businessEmployees.length,2);assert.equal(JSON.stringify(a),before);
 assert.deepEqual(productionResponseReview(JSON.parse(JSON.stringify(u)),'reuse-store'),productionResponseReview(u,'reuse-store'));
});
test('9D-51C production response measures real wholesale demand separately from retail in 108-person chain',()=>{
 const s=supplyChainFixture(108),a=enableProductionResponse(s,responseTerms({businessId:'supplier',productId:'raw-material',bootstrapUnits:27,maximumStockUnits:27,maximumProductionUnits:27})),b=enableProductionResponse(a,responseTerms({bootstrapUnits:27,maximumStockUnits:27,maximumProductionUnits:27}));
 const t=advanceTo(b,10440),r=productionResponseReview(t,'supplier').products[0],q=productionResponseReview(t,'reuse-store').products[0];
 assert.equal(r.priorWholesaleUnits,27);assert.equal(r.priorRetailUnits,0);assert.equal(q.priorRetailUnits,27);assert.equal(q.priorWholesaleUnits,0);
 assert.equal(r.targetStockUnits,27);assert.equal(q.targetStockUnits,27);
 assert.equal(businessSupplyReview(t).paidOre,135000);assert.ok(businessSupplyReview(t).ok);
 assert.equal(societyMacroReview(t).flows.householdRetailOre,486000);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-51C production response requires explicit bounded policies and rejects duplicates',()=>{
 const s=productionFixture(),before=JSON.stringify(s);
 for(const p of [{accepted:false},{productId:'unknown'},{periodDays:0},{minimumStockUnits:2},{maximumProductionUnits:0},{bootstrapUnits:2}])assert.throws(()=>enableProductionResponse(s,responseTerms(p)));
 const t=enableProductionResponse(s,responseTerms());assert.throws(()=>enableProductionResponse(t,responseTerms()));
 assert.equal(JSON.stringify(s),before);const a=structuredClone(t);a.calendar.productionResponsePolicies[0].periodDays=0;assert.throws(()=>productionResponseReview(a,'reuse-store'));
});

import {publishRetailPrice} from '../js/Civication/ai/autonomous-pilot.mjs';
import {retailPriceAt,validateRetailPrices} from '../js/Civication/ai/calendar-engine.mjs';
const retailTerms={synthetic:true,accepted:true,businessId:'reuse-store',productId:'repaired-kit',minPriceOre:10000,maxPriceOre:25000,unitCostOre:12000,stepBps:500};
test('9D-51D2 observed excess stock publishes lower price without rewriting catalog or input',()=>{
 const s=productionFixture(4,(_c,p)=>{for(const q of Object.values(p))if(q.businessDemand){q.businessDemand.maxTripOre=18500;q.businessDemand.weeklyBudgetOre=18500;}});
 const a=enableProductionResponse(s,responseTerms({bootstrapUnits:2,maximumStockUnits:2,maximumProductionUnits:2})),b=advanceTo(a,10440);
 // Isolate the affordability response: the synthetic fixture has no meals over this day.
 for(const p of Object.values(b.profiles))if(p.businessDemand)p.needs.hunger=0;
 const before=JSON.stringify(b);
 const t=publishRetailPrice(b,retailTerms);
 assert.equal(t.calendar.catalog['repaired-kit'].priceOre,18000);
 assert.equal(retailPriceAt(t.calendar,'repaired-kit',t.calendar.minute),18000);
 assert.equal(t.calendar.retailPriceHistory[0].priceOre,17100);
 assert.equal(JSON.stringify(b),before);
 assert.throws(()=>publishRetailPrice(t,retailTerms));
 const u=advanceTo(JSON.parse(JSON.stringify(t)),10800);
 assert.equal(retailPriceAt(u.calendar,'repaired-kit',u.calendar.minute),17100);
 const sales=u.calendar.legs.filter(l=>l.type==='event'&&l.status==='completed'&&l.bookingId.startsWith('["9d48-product",'));
 assert.equal(sales.length,2);assert.ok(sales.every(l=>l.priceOre===17100));
 assert.equal(businessEconomyReview(u,'reuse-store').receiptsOre,34200);
 assert.ok(Object.keys(u.profiles).every(id=>reconcileEconomy(u,id).ok));
});
test('9D-51D2 historic prices survive subsequent publication and reload',()=>{
 const s=enableProductionResponse(productionFixture(),responseTerms()),a=advanceTo(s,10440),t=publishRetailPrice(a,retailTerms),u=advanceTo(t,10441);
 assert.equal(t.calendar.retailPriceHistory[0].priceOre,18900);
 assert.equal(retailPriceAt(u.calendar,'repaired-kit',9120),18000);
 assert.equal(retailPriceAt(u.calendar,'repaired-kit',10441),18900);
 assert.equal(businessEconomyReview(u,'reuse-store').production[0].receiptsOre,18000);
 const v=JSON.parse(JSON.stringify(u));validateRetailPrices(v.calendar);
 assert.equal(businessEconomyReview(v,'reuse-store').production[0].receiptsOre,18000);
 v.calendar.retailPriceHistory[0].previousPriceOre++;
 assert.throws(()=>validateRetailPrices(v.calendar));
});
test('9D-51D2 requires consent, observed production history and feasible costs',()=>{
 const s=enableProductionResponse(productionFixture(),responseTerms());
 assert.throws(()=>publishRetailPrice(s,retailTerms));
 const t=advanceTo(s,10440);
 assert.throws(()=>publishRetailPrice(t,{...retailTerms,accepted:false}));
 assert.throws(()=>publishRetailPrice(t,{...retailTerms,unitCostOre:25000}));
});

import {retailCompetitionReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const substituteIds=['repaired-kit','raw-material'];
function competitiveRetailFixture(count=108,mutate=()=>{}){
 return supplyChainFixture(count,(c,p)=>{
  delete c.catalog['store-work'].businessEmployment.production.input;
  c.catalog['raw-material'].priceOre=17000;
  for(const [id,q] of Object.entries(p)){
   const i=Number(id.split(':')[1]);
   if(i%2===0){q.economyPolicy.work.startMinute=360;q.economyPolicy.work.endMinute=480;}
   else q.businessDemand={synthetic:true,eventIds:substituteIds.slice(),weeklyBudgetOre:19000,maxTripOre:19000,maxWeeklyPurchases:1};
  }
  mutate(c,p);
 });
}
test('9D-51D3 actual competing firms divide finite stock and reconcile 108 accounts',()=>{
 const s=competitiveRetailFixture(),a=advanceTo(s,9070);
 const r=retailCompetitionReview(a,{synthetic:true,productIds:substituteIds,actorId:'npc:1'});
 assert.equal(r.lowestPriceProductId,'raw-material');assert.equal(r.totalUnits,0);
 assert.equal(r.products.find(x=>x.productId==='raw-material').deliveredPriceOre,18000);
 const t=advanceTo(a,10080),x=retailCompetitionReview(t,{synthetic:true,productIds:substituteIds});
 assert.equal(x.totalUnits,54);assert.equal(x.totalSalesOre,945000);
 assert.ok(x.products.every(p=>p.soldUnits===27&&p.unitShareBps===5000&&p.availableUnits===0));
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 assert.ok(businessSupplyReview(t).ok);
});
test('9D-51D3 no inferred substitutes, no fictional market share, no unavailable cheap recommendation',()=>{
 const s=competitiveRetailFixture(4),before=JSON.stringify(s);
 assert.throws(()=>retailCompetitionReview(s,{synthetic:true,productIds:['repaired-kit','missing']}));
 assert.throws(()=>retailCompetitionReview(s,{synthetic:true,productIds:['repaired-kit','repaired-kit']}));
 const r=retailCompetitionReview(s,{synthetic:true,productIds:substituteIds,actorId:'npc:1'});
 assert.equal(r.lowestPriceProductId,null);assert.ok(r.products.every(x=>x.unitShareBps===null));assert.equal(JSON.stringify(s),before);
});
test('9D-51D3 competitor pressure reduces proposed retail price only within cost and step limits',()=>{
 const s=competitiveRetailFixture(4,(_c,p)=>{for(const q of Object.values(p))delete q.businessDemand;});
 const a=enableProductionResponse(s,responseTerms()),b=advanceTo(a,10440);
 const t=publishRetailPrice(b,{...retailTerms,unitCostOre:17500,competitorProductIds:['raw-material']});
 assert.equal(t.calendar.retailPriceHistory[0].priceOre,17500);
 assert.throws(()=>publishRetailPrice(b,{...retailTerms,competitorProductIds:['missing']}));
});

const retailChoice=(patch={})=>({synthetic:true,priceSensitivityBps:10000,qualityPremiumOre:1500,loyaltyPremiumOre:2000,travelMinuteOre:0,products:[{productId:'repaired-kit',quality:100,willingnessOre:19000},{productId:'raw-material',quality:0,willingnessOre:19000}],...patch});
test('9D-51D4 quality-oriented customer chooses premium while price-sensitive customer chooses cheaper',()=>{
 const s=competitiveRetailFixture(8,(_c,p)=>{
  p['npc:1'].businessDemand.choicePolicy=retailChoice();
  p['npc:3'].businessDemand.choicePolicy=retailChoice({priceSensitivityBps:20000});
  delete p['npc:5'].businessDemand;delete p['npc:7'].businessDemand;
 });
 const a=advanceTo(s,9070),review=id=>retailCompetitionReview(a,{synthetic:true,productIds:substituteIds,actorId:id});
 assert.equal(review('npc:1').lowestPriceProductId,'raw-material');assert.equal(review('npc:1').preferredProductId,'repaired-kit');assert.equal(review('npc:3').preferredProductId,'raw-material');
 const t=advanceTo(a,10080),orders=productBookings(t);
 assert.equal(orders.length,2);assert.equal(orders.find(b=>b.members.includes('npc:1')).eventId,'repaired-kit');assert.equal(orders.find(b=>b.members.includes('npc:3')).eventId,'raw-material');
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 const r=retailCompetitionReview(t,{synthetic:true,productIds:substituteIds,actorId:'npc:1'});
 assert.equal(r.products.find(x=>x.productId==='repaired-kit').loyalty,true);
 assert.equal(r.products.find(x=>x.productId==='raw-material').loyalty,false);
 assert.deepEqual(retailCompetitionReview(JSON.parse(JSON.stringify(t)),{synthetic:true,productIds:substituteIds,actorId:'npc:1'}),r);
});
test('9D-51D4 willingness and protected budgets override preference',()=>{
 const s=competitiveRetailFixture(8,(_c,p)=>{
  p['npc:1'].businessDemand.choicePolicy=retailChoice({products:[{productId:'repaired-kit',quality:100,willingnessOre:18500},{productId:'raw-material',quality:0,willingnessOre:18000}]});
  p['npc:3'].businessDemand.choicePolicy=retailChoice();
  p['npc:3'].businessDemand.maxTripOre=17999;
  delete p['npc:5'].businessDemand;delete p['npc:7'].businessDemand;
 });
 const a=advanceTo(s,9070),r=retailCompetitionReview(a,{synthetic:true,productIds:substituteIds,actorId:'npc:1'});
 assert.equal(r.preferredProductId,'raw-material');assert.equal(r.products.find(x=>x.productId==='repaired-kit').withinWillingness,false);
 const t=advanceTo(a,10080),orders=productBookings(t);
 assert.equal(orders.length,1);assert.equal(orders[0].eventId,'raw-material');assert.deepEqual(orders[0].members,['npc:1']);
});
test('9D-51D4 invalid preference policy cannot enter pilot',()=>{
 assert.throws(()=>competitiveRetailFixture(4,(_c,p)=>{p['npc:1'].businessDemand.choicePolicy=retailChoice({priceSensitivityBps:0});}));
 assert.throws(()=>competitiveRetailFixture(4,(_c,p)=>{p['npc:1'].businessDemand.choicePolicy=retailChoice({products:[{productId:'raw-material',quality:100,willingnessOre:19000}]});}));
});
test('9D-51D4 pending reservation alone does not earn loyalty',()=>{
 const s=competitiveRetailFixture(4,(_c,p)=>{p['npc:1'].businessDemand.choicePolicy=retailChoice();});
 const t=advanceTo(s,9121),r=retailCompetitionReview(t,{synthetic:true,productIds:substituteIds,actorId:'npc:1'});
 assert.ok(productBookings(t).some(b=>b.members.includes('npc:1')));assert.ok(r.products.every(x=>!x.loyalty));
});

import {retailPurchasingPowerReview} from '../js/Civication/ai/society-metrics.mjs';
const purchasingBasket={synthetic:true,basket:[{productId:'repaired-kit',packs:2}]};
test('9D-51D5 fixed basket measures actual published price increase and individual wage purchasing power',()=>{
 const s=enableProductionResponse(productionFixture(),responseTerms()),a=advanceTo(s,9000),b=advanceTo(a,10440),t=publishRetailPrice(b,retailTerms),c=advanceTo(t,11880);
 const before=JSON.stringify(c),r=retailPurchasingPowerReview(a,b,c,purchasingBasket);
 assert.equal(r.baseBasketOre,36000);assert.equal(r.basketOre,37800);assert.equal(r.priceIndex,105);
 assert.ok(Math.abs(r.priceChange-.05)<1e-9);assert.equal(r.coverage,1);assert.equal(r.allItemsAvailable,false);
 assert.equal(r.households.length,4);assert.equal(r.previousEarnedOre,12000);assert.equal(r.earnedOre,0);
 assert.equal(r.realWageGrowth,-1);assert.ok(r.households.every(x=>x.cashBaskets===x.cashOre/37800));
 assert.equal(JSON.stringify(c),before);assert.deepEqual(retailPurchasingPowerReview(a,b,JSON.parse(JSON.stringify(c)),purchasingBasket),r);
});
test('9D-51D5 fixed basket deflation changes purchasing power without treating stock as a purchase',()=>{
 const s=productionFixture(4,(_c,p)=>{for(const q of Object.values(p))if(q.businessDemand){q.businessDemand.maxTripOre=18500;q.businessDemand.weeklyBudgetOre=18500;}});
 const a=enableProductionResponse(s,responseTerms({bootstrapUnits:2,maximumStockUnits:2,maximumProductionUnits:2})),b=advanceTo(a,10440),c=advanceTo(publishRetailPrice(b,retailTerms),11880);
 const r=retailPurchasingPowerReview(a,b,c,purchasingBasket);
 assert.equal(r.baseBasketOre,36000);assert.equal(r.basketOre,34200);assert.equal(r.priceIndex,95);assert.ok(Math.abs(r.priceChange+.05)<1e-9);
 assert.equal(r.allItemsAvailable,true);assert.equal(r.retailTurnoverGrowth,null);
 assert.ok(r.households.filter(x=>x.previousEarnedOre===0).every(x=>x.nominalWageGrowth===null&&x.realWageGrowth===null));
});
test('9D-51D5 rejects invalid basket, unequal periods, changed historical prices',()=>{
 const a=enableProductionResponse(productionFixture(),responseTerms()),b=advanceTo(a,10440),c=advanceTo(publishRetailPrice(b,retailTerms),11880);
 assert.throws(()=>retailPurchasingPowerReview(a,b,c,{...purchasingBasket,basket:[{productId:'missing',packs:1}]}));
 assert.throws(()=>retailPurchasingPowerReview(a,b,c,{...purchasingBasket,basket:[{productId:'repaired-kit',packs:0}]}));
 assert.throws(()=>retailPurchasingPowerReview(a,b,advanceTo(c,11881),purchasingBasket));
 const bad=structuredClone(c);bad.calendar.retailPriceHistory[0].publishedMinute=10439;bad.calendar.retailPriceHistory[0].effectiveMinute=10440;
 assert.throws(()=>retailPurchasingPowerReview(a,b,bad,purchasingBasket));
});

import {businessWageNegotiationReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const wageNegotiationTerms={synthetic:true,businessId:'career-store',jobId:'retail-job',minimumWageOrePerHour:10000,maximumWageOrePerHour:16000,stepBps:1000,priceIndexBps:10500,reservationWageOrePerHour:12000};
test('9D-51E1 certified applicants and price rise generate bounded funded wage proposal without changing contracts',()=>{
 const s=advanceTo(businessCareerFixture(4,c=>{c.catalog['used-stock'].outfitPurchase.secondhand.business.openingCashOre=100000;}),8640),before=JSON.stringify(s),r=businessWageNegotiationReview(s,wageNegotiationTerms);
 assert.equal(r.qualifiedApplicants.length,4);assert.equal(r.plannedPositions,4);assert.equal(r.currentWageOrePerHour,12000);
 assert.equal(r.purchasingPowerTargetOrePerHour,12600);assert.equal(r.proposedWageOrePerHour,12600);assert.equal(r.workerTargetMet,true);
 assert.equal(JSON.stringify(s),before);assert.deepEqual(businessWageNegotiationReview(JSON.parse(before),wageNegotiationTerms),r);
 const t=advanceTo(s,10080);assert.equal(businessEconomyReview(t,'career-store').payroll.paidWageOre,48000);
});
test('9D-51E1 one-block finance and reservation wage reject unaffordable agreement',()=>{
 const s=advanceTo(businessCareerFixture(4,c=>{c.catalog['used-stock'].outfitPurchase.secondhand.business.openingCashOre=27000;}),8640);
 const r=businessWageNegotiationReview(s,wageNegotiationTerms);assert.equal(r.plannedPositions,4);assert.equal(r.proposedWageOrePerHour,null);
 assert.equal(r.workerTargetMet,false);assert.equal(r.changesExistingContracts,false);
});
test('9D-51E1 wage adjustment cap and qualifications are independent of desired nominal wage',()=>{
 const s=advanceTo(businessCareerFixture(4,(c,p)=>{c.catalog['used-stock'].outfitPurchase.secondhand.business.openingCashOre=100000;p['npc:0'].interests=[];}),8640);
 const r=businessWageNegotiationReview(s,{...wageNegotiationTerms,priceIndexBps:12000});
 assert.equal(r.qualifiedApplicants.length,3);assert.equal(r.requestedWageOrePerHour,14400);assert.equal(r.proposedWageOrePerHour,13200);assert.equal(r.workerTargetMet,false);
 assert.throws(()=>businessWageNegotiationReview(s,{...wageNegotiationTerms,stepBps:2001}));
});
test('9D-51E1 108 certified participants retain unchanged contracts during wage review',()=>{
 const s=advanceTo(businessCareerFixture(108,(c,_p,k)=>{k.jobs[0].positions=54;c.catalog['used-stock'].outfitPurchase.secondhand.business.openingCashOre=2000000;}),8640);
 const r=businessWageNegotiationReview(s,wageNegotiationTerms);
 assert.equal(r.qualifiedApplicants.length,108);assert.equal(r.plannedPositions,54);assert.equal(r.proposedWageOrePerHour,12600);
 assert.equal(s.career.hires.length,0);assert.ok(Object.keys(s.profiles).every(id=>reconcileEconomy(s,id).ok));
});

import {settleBusinessWageAgreements} from '../js/Civication/ai/autonomous-pilot.mjs';
const acceptedWages=(ids,terms=wageNegotiationTerms)=>({synthetic:true,employerAccepted:true,acceptedActorIds:ids,terms});
const richCareer=()=>businessCareerFixture(4,c=>{c.catalog['used-stock'].outfitPurchase.secondhand.business.openingCashOre=200000;});
test('9D-51E2 individual agreements pay new wages to consenting incumbents and leave base role unchanged',()=>{
 const a=advanceTo(richCareer(),8641),before=JSON.stringify(a),b=settleBusinessWageAgreements(a,acceptedWages(['npc:0','npc:2']));
 assert.equal(b.calendar.businessWageAgreements.length,2);assert.equal(b.calendar.businessWageAgreements[0].effectiveMinute,8642);
 assert.equal(b.career.catalog.jobs[0].wageOrePerHour,12000);assert.equal(JSON.stringify(a),before);
 const t=advanceTo(JSON.parse(JSON.stringify(b)),10080),r=businessEconomyReview(t,'career-store');
 assert.equal(r.payroll.paidWageOre,49200);assert.ok(r.payrollOk&&r.ok);
 for(const id of Object.keys(t.profiles)){const q=reconcileEconomy(t,id);assert.ok(q.ok);assert.equal(q.paidWagesOre,['npc:0','npc:2'].includes(id)?12600:12000);}
});
test('9D-51E2 pending work retains original wage and subsequent work uses agreed rate',()=>{
 const a=advanceTo(richCareer(),9001),b=settleBusinessWageAgreements(a,acceptedWages(['npc:0'])),c=advanceTo(b,10080);
 assert.equal(reconcileEconomy(c,'npc:0').paidWagesOre,12000);assert.equal(businessEconomyReview(c,'career-store').payroll.paidWageOre,48000);
 const t=advanceTo(JSON.parse(JSON.stringify(c)),20160),r=businessEconomyReview(t,'career-store');
 assert.equal(reconcileEconomy(t,'npc:0').paidWagesOre,24600);assert.equal(r.payroll.paidWageOre,96600);assert.ok(r.payrollOk);
});
test('9D-51E2 rejects absent consent, duplicate agreements, nonincumbents and altered reservation amounts',()=>{
 const s=advanceTo(richCareer(),8641);
 assert.throws(()=>settleBusinessWageAgreements(s,{...acceptedWages(['npc:0']),employerAccepted:false}));
 assert.throws(()=>settleBusinessWageAgreements(s,acceptedWages(['missing'])));
 const b=settleBusinessWageAgreements(s,acceptedWages(['npc:0']));
 assert.throws(()=>settleBusinessWageAgreements(b,acceptedWages(['npc:0'])));
 const t=advanceTo(b,9001);t.economy.accounts['npc:0'].reservations[0].wageOre++;
 assert.throws(()=>advanceTo(t,9002));
});

import {publishBusinessWageOffer} from '../js/Civication/ai/autonomous-pilot.mjs';
const competitionOfferTerms={...wageNegotiationTerms,businessId:'recovery-store',jobId:'recovery-job',priceIndexBps:11000,maximumWageOrePerHour:18000};
const vacancyOffer=(terms=competitionOfferTerms)=>({synthetic:true,employerAccepted:true,offerId:'recovery-offer-1',terms});
test('9D-51E3 funded advertised wages attract qualified workers without overwriting existing payroll',()=>{
 const a=advanceTo(recoveryFixture(4,2,7,(c)=>{c.catalog['used-stock'].outfitPurchase.secondhand.business.openingCashOre=200000;}),10080);
 for(const p of Object.values(a.profiles))p.careerPolicy.reservationWageOrePerHour=14000;
 const b=publishBusinessWageOffer(a,vacancyOffer()),c=advanceTo(b,20160);
 assert.equal(b.calendar.businessWageOffers[0].wageOrePerHour,14300);
 assert.equal(c.career.hires.filter(h=>h.jobId==='recovery-job').length,2);
 assert.equal(c.calendar.businessWageAgreements.filter(x=>x.offerId==='recovery-offer-1').length,2);
 assert.equal(businessEconomyReview(c,'career-store').payroll.paidWageOre,72000);
 assert.equal(businessEconomyReview(c,'recovery-store').payroll.paidWageOre,28600);
 assert.ok(businessEconomyReview(c,'career-store').ok&&businessEconomyReview(c,'recovery-store').ok);
 assert.ok(Object.keys(c.profiles).every(id=>reconcileEconomy(c,id).ok));
});
test('9D-51E3 higher individual reservation wage prevents an otherwise eligible hire',()=>{
 const a=advanceTo(recoveryFixture(4,2,7),10080);
 for(const p of Object.values(a.profiles))p.careerPolicy.reservationWageOrePerHour=15000;
 const b=publishBusinessWageOffer(a,vacancyOffer()),c=advanceTo(b,20160);
 assert.equal(c.career.hires.filter(h=>h.jobId==='recovery-job').length,0);
 assert.equal(businessEconomyReview(c,'recovery-store').payroll.paidWageOre,0);
});
test('9D-51E3 existing individual wage is respected in job comparison and offers cannot overlap',()=>{
 const a=advanceTo(recoveryFixture(4,2,7,c=>{c.catalog['used-stock'].outfitPurchase.secondhand.business.openingCashOre=200000;}),8641),b=settleBusinessWageAgreements(a,acceptedWages(['npc:0','npc:1'],{...wageNegotiationTerms,stepBps:2000,priceIndexBps:12000}));
 const c=advanceTo(b,10080);
 for(const id of ['npc:2','npc:3'])c.profiles[id].careerPolicy.reservationWageOrePerHour=14000;
 const d=publishBusinessWageOffer(c,vacancyOffer());
 assert.throws(()=>publishBusinessWageOffer(d,{...vacancyOffer(),offerId:'overlap'}));
 const t=advanceTo(d,20160);
 assert.equal(t.career.actors['npc:0'].jobId,'retail-job');assert.equal(t.career.actors['npc:1'].jobId,'retail-job');
 assert.equal(t.career.actors['npc:2'].jobId,'recovery-job');assert.equal(t.career.actors['npc:3'].jobId,'recovery-job');
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});

import {enableBusinessProductivity,businessProductivityReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const productivityTerms={synthetic:true,accepted:true,businessId:'reuse-store',eventId:'store-work',blocksPerExtraUnit:1,maximumExtraUnits:1};
function learningProductionFixture(){return productionFixture(4,(c,p)=>{
 for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=300000;
 for(const q of Object.values(p))if(q.economyPolicy.work)q.economyPolicy.work.weekdays=[0,6];
});}
test('9D-51E4 completed work raises prospective output while historical wages and units remain unchanged',()=>{
 const a=advanceTo(learningProductionFixture(),9001),before=JSON.stringify(a),b=enableBusinessProductivity(a,productivityTerms),c=advanceTo(b,10080);
 assert.equal(JSON.stringify(a),before);assert.equal(businessEconomyReview(c,'reuse-store').production[0].produced,2);
 const t=advanceTo(JSON.parse(JSON.stringify(c)),10600),r=businessProductivityReview(t,'reuse-store');
 assert.equal(r.totalUnits,6);assert.equal(r.totalWorkMinutes,240);assert.equal(r.totalProductionWagesOre,48000);
 assert.ok(r.rows.every(x=>x.units===3&&x.completedBlocks===2&&x.nextBlockUnits===2&&x.wageCostPerUnitOre===8000));
 assert.equal(businessEconomyReview(t,'reuse-store').production[0].produced,6);assert.ok(businessEconomyReview(t,'reuse-store').ok);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.deepEqual(businessProductivityReview(JSON.parse(JSON.stringify(t)),'reuse-store'),r);
});
test('9D-51E4 experience output cannot bypass period production cap',()=>{
 const a=enableBusinessProductivity(learningProductionFixture(),productivityTerms),b=advanceTo(a,10080),c=enableProductionResponse(b,responseTerms({bootstrapUnits:4,maximumStockUnits:4,maximumProductionUnits:1})),t=advanceTo(c,10600);
 assert.equal(businessEconomyReview(t,'reuse-store').production[0].produced,2);
 assert.equal(productionResponseReview(t,'reuse-store').products[0].committedProductionUnits,0);
 assert.ok(businessProductivityReview(t,'reuse-store').rows.every(x=>x.nextBlockUnits===2));
});
test('9D-51E4 productivity rejects material recipes, duplicate consent and invalid caps',()=>{
 const a=learningProductionFixture(),b=enableBusinessProductivity(a,productivityTerms);
 assert.throws(()=>enableBusinessProductivity(b,productivityTerms));
 assert.throws(()=>enableBusinessProductivity(a,{...productivityTerms,maximumExtraUnits:2}));
 assert.throws(()=>enableBusinessProductivity(a,{...productivityTerms,accepted:false}));
 assert.throws(()=>enableBusinessProductivity(supplyChainFixture(),productivityTerms));
});

import {enableBusinessSpecialization} from '../js/Civication/ai/autonomous-pilot.mjs';
const specializationTerms={synthetic:true,accepted:true,businessId:'career-store',eventId:'retail-work',certificate:'advanced-retail-cert',extraUnits:1};
function specialistFixture(count=4,mutate=()=>{}){return businessCareerFixture(count,(c,p,k)=>{
 c.catalog['used-stock'].outfitPurchase.secondhand.business.openingCashOre=count*100000;
 c.catalog['retail-work'].businessEmployment.production={synthetic:true,eventId:'retail-product',units:1};
 c.catalog['retail-product']={id:'retail-product',kind:'business-purchase',placeId:'clothingshop',durationMinutes:20,priceOre:18000,businessProduct:{synthetic:true,businessId:'career-store',units:1}};
 c.catalog['advanced-retail-study']={...structuredClone(c.catalog['retail-study']),id:'advanced-retail-study'};
 k.courses.push({...structuredClone(k.courses[0]),id:'advanced-retail-course',eventId:'advanced-retail-study',certificate:'advanced-retail-cert',topicId:'advanced-retail',prerequisites:['retail-cert']});
 for(const [id,q] of Object.entries(p))if(Number(id.split(':')[1])%2===0)q.interests.push('advanced-retail');
 mutate(c,p,k);
 });}
test('9D-51E5 certified specialists produce more with identical paid work and reconciled stock',()=>{
 const a=specialistFixture(),b=enableBusinessSpecialization(a,specializationTerms),t=advanceTo(b,10080),r=businessProductivityReview(t,'career-store');
 assert.equal(r.totalUnits,6);assert.equal(r.totalWorkMinutes,240);assert.equal(r.totalProductionWagesOre,48000);
 assert.ok(r.rows.filter(x=>x.certificates.includes('advanced-retail-cert')).every(x=>x.units===2&&x.wageCostPerUnitOre===6000));
 assert.ok(r.rows.filter(x=>!x.certificates.includes('advanced-retail-cert')).every(x=>x.units===1&&x.wageCostPerUnitOre===12000));
 assert.equal(businessEconomyReview(t,'career-store').production[0].available,6);assert.ok(businessEconomyReview(t,'career-store').ok);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 assert.deepEqual(businessProductivityReview(JSON.parse(JSON.stringify(t)),'career-store'),r);
});
test('9D-51E5 prospective certificate policy cannot rewrite completed output',()=>{
 const a=advanceTo(specialistFixture(),10080),before=JSON.stringify(a),b=enableBusinessSpecialization(a,specializationTerms);
 assert.equal(businessProductivityReview(a,'career-store').totalUnits,4);
 const t=advanceTo(b,20160),r=businessProductivityReview(t,'career-store');
 assert.equal(r.totalUnits,10);assert.equal(r.totalProductionWagesOre,96000);
 assert.equal(JSON.stringify(a),before);
});
test('9D-51E5 forged exam and changed certificate memory fail closed; total bonuses bounded',()=>{
 const a=enableBusinessSpecialization(specialistFixture(),specializationTerms),t=advanceTo(a,10080);
 const bad=structuredClone(t);bad.career.actors['npc:0'].attempts.find(x=>x.courseId==='advanced-retail-course').answers=[1,1,1,1];
 assert.throws(()=>businessProductivityReview(bad,'career-store'));
 const missing=structuredClone(t);missing.calendar.agents['npc:0'].memory=missing.calendar.agents['npc:0'].memory.filter(x=>x.certificate!=='advanced-retail-cert');
 assert.throws(()=>businessProductivityReview(missing,'career-store'));
 assert.throws(()=>enableBusinessSpecialization(t,specializationTerms));
 assert.throws(()=>enableBusinessProductivity(t,{...productivityTerms,businessId:'career-store',eventId:'retail-work'}));
 assert.throws(()=>enableBusinessSpecialization(specialistFixture(),{...specializationTerms,certificate:'unknown'}));
});

import {sponsorBusinessTraining,businessTrainingReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const trainingTerms={synthetic:true,employerAccepted:true,workerAccepted:true,businessId:'career-store',actorId:'npc:1',courseId:'advanced-retail-course',ref:'training:npc1:advanced',tuitionOre:15000};
test('9D-51E6 employer tuition funds actual education and is counted in business and society accounts',()=>{
 const a=advanceTo(specialistFixture(),8641),cash=businessEconomyReview(a,'career-store'),before=JSON.stringify(a),b=sponsorBusinessTraining(a,trainingTerms),r=businessEconomyReview(b,'career-store');
 assert.equal(r.trainingExpenseOre,15000);assert.equal(r.balanceOre,cash.balanceOre-15000);assert.equal(r.operations.netTradingLessAssessedOre,cash.operations.netTradingLessAssessedOre-15000);
 assert.equal(societyMacroReview(b).flows.trainingExpenseOre,15000);assert.equal(JSON.stringify(a),before);
 const c=advanceTo(b,10080),q=businessTrainingReview(c,'career-store');
 assert.equal(q.tuitionOre,15000);assert.equal(q.certified,1);assert.equal(q.rows[0].status,'certified');
 assert.ok(Object.keys(c.profiles).every(id=>reconcileEconomy(c,id).ok));assert.ok(businessEconomyReview(c,'career-store').ok);
 assert.deepEqual(businessTrainingReview(JSON.parse(JSON.stringify(c)),'career-store'),q);
});
test('9D-51E6 sponsorship requires consent, prerequisites, employment and available payroll headroom',()=>{
 const a=advanceTo(specialistFixture(),8641);
 assert.throws(()=>sponsorBusinessTraining(a,{...trainingTerms,workerAccepted:false}));
 assert.throws(()=>sponsorBusinessTraining(a,{...trainingTerms,tuitionOre:100000000}));
 assert.throws(()=>sponsorBusinessTraining(a,{...trainingTerms,actorId:'missing'}));
 const b=sponsorBusinessTraining(a,trainingTerms);assert.throws(()=>sponsorBusinessTraining(b,{...trainingTerms,ref:'duplicate'}));
 const forged=structuredClone(b);forged.calendar.businessTrainingSponsorships[0].workerAccepted=false;assert.throws(()=>businessTrainingReview(forged,'career-store'));
});

import {businessTrainingReturnReview} from '../js/Civication/ai/autonomous-pilot.mjs';
test('9D-51E7 completed training produces documented extra units but unsold output is not revenue',()=>{
 const a=advanceTo(enableBusinessSpecialization(specialistFixture(),specializationTerms),8641),b=sponsorBusinessTraining(a,trainingTerms),c=advanceTo(b,10080),before=JSON.stringify(c),r=businessTrainingReturnReview(c,'career-store');
 assert.equal(r.tuitionOre,15000);assert.equal(r.certified,1);assert.equal(r.extraUnits,1);
 assert.equal(r.attributedSoldUnits,0);assert.equal(r.attributedGrossReceiptsOre,0);assert.equal(r.rows[0].attributedUnsoldUnits,1);assert.equal(r.rows[0].paybackMinute,null);assert.equal(r.netReturnOre,null);
 assert.equal(JSON.stringify(c),before);assert.deepEqual(businessTrainingReturnReview(JSON.parse(before),'career-store'),r);
});
test('9D-51E7 actual sales exhaust ordinary inventory before allocated training receipts cover tuition',()=>{
 const s=specialistFixture(4,(c,p,k)=>{
  for(const [id,q] of Object.entries(p)){c.agents[id].balanceOre=200000;q.businessDemand={synthetic:true,eventIds:['retail-product'],weeklyBudgetOre:40000,maxTripOre:19000,maxWeeklyPurchases:2};}
 });
 const a=advanceTo(enableBusinessSpecialization(s,specializationTerms),8641),b=sponsorBusinessTraining(a,trainingTerms),c=advanceTo(b,9070);
 for(const p of Object.values(c.profiles))p.needs.hunger=0;
 const t=advanceTo(c,10080),r=businessTrainingReturnReview(t,'career-store');
 assert.equal(r.extraUnits,1);assert.equal(r.products[0].produced,7);assert.equal(r.products[0].retailSold,7);
 assert.equal(r.attributedSoldUnits,1);assert.equal(r.attributedGrossReceiptsOre,18000);assert.equal(r.rows[0].grossTuitionCoverage,1.2);assert.ok(r.rows[0].paybackMinute!==null);assert.equal(r.netReturnOre,null);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-51E7 training expense remains visible when introduced between macro observations',()=>{
 const s=advanceTo(specialistFixture(),8641),a=societyMacroReview(s),t=sponsorBusinessTraining(s,trainingTerms),b=societyMacroReview(advanceTo(t,10081)),c=societyMacroReview(advanceTo(t,11521));
 const r=societyMacroPeriods(a,b,c);assert.equal(r.first.flows.trainingExpenseOre,15000);assert.equal(r.second.flows.trainingExpenseOre,0);
});

import {businessCompetencePlan} from '../js/Civication/ai/autonomous-pilot.mjs';
const competenceTerms={synthetic:true,businessId:'career-store',eventId:'retail-work',tuitionOre:8000,maxAdditionalSpendOre:50000};
function competenceFixture(demand=true){
 const a=specialistFixture(4,(c,p,k)=>{
  k.jobs[0].positions=3;k.marketChanges=[{jobId:'retail-job',day:8,positions:4}];
  if(demand)for(const [id,q] of Object.entries(p)){c.agents[id].balanceOre=200000;q.businessDemand={synthetic:true,eventIds:['retail-product'],weeklyBudgetOre:40000,maxTripOre:19000,maxWeeklyPurchases:2};}
 });
 return enableBusinessSpecialization(a,specializationTerms);
}
function competenceDemandPolicy(s){
 return enableProductionResponse(s,responseTerms({businessId:'career-store',productId:'retail-product',bootstrapUnits:10,maximumStockUnits:20,maximumProductionUnits:20,coverPeriods:2}));
}
test('9D-51E8 documented demand compares training against a funded qualified vacancy without changing state',()=>{
 const a=advanceTo(competenceFixture(),9070);for(const p of Object.values(a.profiles))p.needs.hunger=0;
 const t=competenceDemandPolicy(advanceTo(a,11520)),before=JSON.stringify(t),r=businessCompetencePlan(t,competenceTerms);
 assert.equal(r.observedPriorSalesUnits,5);assert.equal(r.targetStockUnits,10);assert.equal(r.existingBlockUnits,5);assert.equal(r.additionalUnitsNeeded,5);
 assert.equal(r.openPositions,1);assert.equal(r.recommended.kind,'training');assert.equal(r.recommended.actorId,'npc:1');
 assert.ok(r.choices.some(x=>x.kind==='hire'&&x.actorId==='npc:3'&&x.eligible));
 assert.equal(businessCompetencePlan(t,{...competenceTerms,tuitionOre:15000}).recommended.kind,'hire');
 assert.equal(JSON.stringify(t),before);assert.deepEqual(businessCompetencePlan(JSON.parse(before),competenceTerms),r);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-51E8 absent sales or inadequate additional funding cannot trigger expansion recommendation',()=>{
 const a=competenceDemandPolicy(advanceTo(competenceFixture(false),11520)),r=businessCompetencePlan(a,competenceTerms);
 assert.equal(r.observedDemand,false);assert.equal(r.recommended,null);
 const b=advanceTo(competenceFixture(),9070);for(const p of Object.values(b.profiles))p.needs.hunger=0;
 const t=competenceDemandPolicy(advanceTo(b,11520)),q=businessCompetencePlan(t,{...competenceTerms,maxAdditionalSpendOre:100});
 assert.equal(q.recommended,null);assert.ok(q.choices.every(x=>x.reasons.includes('budget')));
 assert.throws(()=>businessCompetencePlan(t,{...competenceTerms,tuitionOre:0}));
});

import {enableAutonomousBusinessTraining,autonomousBusinessTrainingReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const autoTrainingTerms={synthetic:true,employerAccepted:true,businessId:'career-store',eventId:'retail-work',approvedActorIds:['npc:1','npc:3'],tuitionOre:8000,lifetimeBudgetOre:16000,cooldownDays:1};
function autoTrainingFixture(demand=true){
 const a=advanceTo(competenceFixture(demand),9070);
 for(const p of Object.values(a.profiles))p.needs.hunger=0;
 return competenceDemandPolicy(advanceTo(a,11519));
}
test('9D-51E9 daily autonomous training uses consent and demand and preserves payroll on reload',()=>{
 const a=autoTrainingFixture(),before=JSON.stringify(a),b=enableAutonomousBusinessTraining(a,autoTrainingTerms),c=advanceTo(b,11521),r=businessTrainingReview(c,'career-store');
 assert.equal(JSON.stringify(a),before);assert.equal(r.rows.length,1);assert.equal(r.rows[0].actorId,'npc:1');assert.equal(r.tuitionOre,8000);
 assert.equal(autonomousBusinessTrainingReview(c,'career-store').reason,'cooldown');
 const t=advanceTo(c,14401),u=advanceTo(JSON.parse(JSON.stringify(c)),14401);
 assert.deepEqual(businessTrainingReview(t,'career-store'),businessTrainingReview(u,'career-store'));
 assert.equal(businessTrainingReview(t,'career-store').rows.length,1);assert.equal(autonomousBusinessTrainingReview(t,'career-store').reason,'previous-investment-uncovered');
 assert.ok(businessEconomyReview(t,'career-store').ok);assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-51E9 missing observed demand, limited consent and higher tuition do not spend automatically',()=>{
 const a=autoTrainingFixture(false),b=advanceTo(enableAutonomousBusinessTraining(a,autoTrainingTerms),11521);
 assert.equal(businessTrainingReview(b,'career-store').tuitionOre,0);
 const t=autoTrainingFixture();
 for(const terms of [{...autoTrainingTerms,approvedActorIds:['npc:0']},{...autoTrainingTerms,tuitionOre:15000,lifetimeBudgetOre:15000}]){
  const c=advanceTo(enableAutonomousBusinessTraining(t,terms),11521);assert.equal(businessTrainingReview(c,'career-store').tuitionOre,0);
 }
 assert.throws(()=>enableAutonomousBusinessTraining(t,{...autoTrainingTerms,employerAccepted:false}));
 assert.throws(()=>enableAutonomousBusinessTraining(t,{...autoTrainingTerms,lifetimeBudgetOre:7999}));
 assert.throws(()=>enableAutonomousBusinessTraining(t,{...autoTrainingTerms,approvedActorIds:['missing']}));
});
test('9D-51E9 lifetime cap and authorization evidence survive reload',()=>{
 const a=autoTrainingFixture(),b=enableAutonomousBusinessTraining(a,{...autoTrainingTerms,lifetimeBudgetOre:8000}),c=advanceTo(b,11521);
 assert.equal(businessTrainingReview(c,'career-store').tuitionOre,8000);assert.equal(autonomousBusinessTrainingReview(c,'career-store').reason,'lifetime-budget');
 assert.throws(()=>enableAutonomousBusinessTraining(c,autoTrainingTerms));
 const forged=structuredClone(c);forged.calendar.autonomousTrainingPolicies[0].approvedActorIds=['npc:0'];assert.throws(()=>autonomousBusinessTrainingReview(forged,'career-store'));
});

import {acquireBusinessEquipment,businessEquipmentReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const equipmentTerms={synthetic:true,accepted:true,businessId:'career-store',assetId:'tool-1',name:'Arbeidsverktøy',costOre:60001,usefulLifeDays:3};
test('9D-51F1 equipment cash purchase and exact depreciation reconcile with macro accounts',()=>{
 const a=advanceTo(specialistFixture(),8641),before=JSON.stringify(a),b=acquireBusinessEquipment(a,equipmentTerms),old=businessEconomyReview(a,'career-store'),cash=businessEconomyReview(b,'career-store');
 assert.equal(JSON.stringify(a),before);assert.equal(cash.balanceOre,old.balanceOre-60001);
 assert.equal(cash.operations.netTradingLessAssessedOre,old.operations.netTradingLessAssessedOre);
 assert.equal(cash.operations.netCashFlowOre,old.operations.netCashFlowOre-60001);
 const c=advanceTo(b,10081),r=businessEquipmentReview(c,'career-store');
 assert.equal(r.depreciationOre,20000);assert.equal(r.bookValueOre,40001);
 const d=advanceTo(c,12961),q=businessEquipmentReview(d,'career-store');
 assert.equal(q.depreciationOre,60001);assert.equal(q.bookValueOre,0);assert.equal(q.rows[0].status,'fully-depreciated');
 assert.equal(businessEconomyReview(d,'career-store').balanceOre,businessEconomyReview(advanceTo(a,12961),'career-store').balanceOre-60001);
 assert.equal(societyMacroReview(d).flows.equipmentInvestmentOre,60001);assert.equal(societyMacroReview(d).flows.depreciationOre,60001);
 assert.deepEqual(businessEquipmentReview(JSON.parse(JSON.stringify(d)),'career-store'),q);
 assert.ok(Object.keys(d.profiles).every(id=>reconcileEconomy(d,id).ok));
});
test('9D-51F1 equipment requires consent, unique identity and protected funding',()=>{
 const a=advanceTo(specialistFixture(),8641),b=acquireBusinessEquipment(a,equipmentTerms);
 assert.throws(()=>acquireBusinessEquipment(b,equipmentTerms));assert.throws(()=>acquireBusinessEquipment(a,{...equipmentTerms,accepted:false}));
 assert.throws(()=>acquireBusinessEquipment(a,{...equipmentTerms,costOre:1000000000}));
 assert.throws(()=>acquireBusinessEquipment(a,{...equipmentTerms,usefulLifeDays:0}));
 const bad=structuredClone(b);bad.calendar.businessEquipment[0].minute=bad.calendar.minute+1;assert.throws(()=>businessEquipmentReview(bad,'career-store'));
});
test('9D-51F1 macro periods retain new acquisition and depreciation flows',()=>{
 const a=advanceTo(specialistFixture(),8641),b=acquireBusinessEquipment(a,equipmentTerms),r=societyMacroPeriods(societyMacroReview(a),societyMacroReview(advanceTo(b,10081)),societyMacroReview(advanceTo(b,11521)));
 assert.equal(r.first.flows.equipmentInvestmentOre,60001);assert.equal(r.first.flows.depreciationOre,20000);assert.equal(r.second.flows.equipmentInvestmentOre,0);assert.equal(r.second.flows.depreciationOre,20000);
});

import {assignBusinessEquipment,businessTechnologyReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const technologyAsset={...equipmentTerms,businessId:'reuse-store',costOre:60000,usefulLifeDays:3};
const technologyAssignment={synthetic:true,accepted:true,businessId:'reuse-store',assetId:'tool-1',eventId:'store-work',actorId:'npc:0',extraUnits:1};
test('9D-51F2 dedicated funded equipment raises future output without rewriting pending work or wages',()=>{
 const a=advanceTo(learningProductionFixture(),9001),before=JSON.stringify(a),b=assignBusinessEquipment(acquireBusinessEquipment(a,technologyAsset),technologyAssignment),c=advanceTo(b,10080);
 assert.equal(businessEconomyReview(c,'reuse-store').production[0].produced,2);
 const t=advanceTo(JSON.parse(JSON.stringify(c)),10600),r=businessTechnologyReview(t,'reuse-store');
 assert.equal(r.extraProducedUnits,1);assert.equal(r.rows[0].completedAssistedBlocks,1);assert.equal(r.rows[0].nextBlockExtraUnits,1);
 assert.equal(businessEconomyReview(t,'reuse-store').production[0].produced,5);
 assert.equal(businessProductivityReview(t,'reuse-store').totalProductionWagesOre,48000);
 assert.equal(businessProductivityReview(t,'reuse-store').totalUnits,5);
 assert.equal(JSON.stringify(a),before);assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.deepEqual(businessTechnologyReview(JSON.parse(JSON.stringify(t)),'reuse-store'),r);
});
test('9D-51F2 expired equipment cannot add production and stock caps block oversized assisted batches',()=>{
 const a=advanceTo(learningProductionFixture(),9001),b=assignBusinessEquipment(acquireBusinessEquipment(a,{...technologyAsset,usefulLifeDays:1}),technologyAssignment),t=advanceTo(b,10600);
 assert.equal(businessTechnologyReview(t,'reuse-store').extraProducedUnits,0);assert.equal(businessTechnologyReview(t,'reuse-store').rows[0].nextBlockExtraUnits,0);
 assert.equal(businessEconomyReview(t,'reuse-store').production[0].produced,4);
 const c=advanceTo(assignBusinessEquipment(acquireBusinessEquipment(a,technologyAsset),technologyAssignment),10080),d=enableProductionResponse(c,responseTerms({bootstrapUnits:4,maximumStockUnits:4,maximumProductionUnits:1,minimumStockUnits:4})),u=advanceTo(d,10600);
 assert.equal(businessTechnologyReview(u,'reuse-store').extraProducedUnits,0);assert.equal(businessEconomyReview(u,'reuse-store').production[0].produced,3);
});
test('9D-51F2 same asset cannot be double assigned, and combined bonuses or material inputs fail closed',()=>{
 const a=advanceTo(learningProductionFixture(),9001),b=acquireBusinessEquipment(a,technologyAsset),c=assignBusinessEquipment(b,technologyAssignment);
 assert.throws(()=>assignBusinessEquipment(c,{...technologyAssignment,actorId:'npc:2'}));
 assert.throws(()=>assignBusinessEquipment(b,{...technologyAssignment,actorId:'npc:1'}));
 assert.throws(()=>assignBusinessEquipment(b,{...technologyAssignment,extraUnits:2}));
 assert.throws(()=>enableBusinessProductivity(c,productivityTerms));
 const s=advanceTo(supplyChainFixture(),9001),t=acquireBusinessEquipment(s,{...technologyAsset,costOre:1});assert.throws(()=>assignBusinessEquipment(t,technologyAssignment));
});

import {enableEquipmentWear,serviceBusinessEquipment,businessMaintenanceReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const wearTerms={synthetic:true,accepted:true,businessId:'reuse-store',assetId:'tool-1',blocksBetweenServices:1,serviceCostOre:5000,serviceMinutes:120};
const serviceTerms={synthetic:true,accepted:true,businessId:'reuse-store',assetId:'tool-1',ref:'service-1'};
function wearFixture(mutate=()=>{}){
 const a=productionFixture(4,(c,p)=>{
  for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=500000;
  for(const q of Object.values(p))if(q.economyPolicy.work)q.economyPolicy.work.weekdays=[0,1,2,3,4,5,6];
  mutate(c,p);
 });
 return enableEquipmentWear(assignBusinessEquipment(acquireBusinessEquipment(a,{...technologyAsset,usefulLifeDays:20}),technologyAssignment),wearTerms);
}
test('9D-51F3 use-based wear suspends bonus until funded service restores capacity without rewriting output',()=>{
 const a=advanceTo(wearFixture(),10600),r=businessMaintenanceReview(a,'reuse-store');
 assert.equal(r.rows[0].condition.status,'maintenance-due');assert.equal(businessTechnologyReview(a,'reuse-store').extraProducedUnits,1);
 const before=JSON.stringify(a),cash=businessEconomyReview(a,'reuse-store'),b=serviceBusinessEquipment(a,serviceTerms),q=businessMaintenanceReview(b,'reuse-store');
 assert.equal(JSON.stringify(a),before);assert.equal(q.expenseOre,5000);assert.equal(q.rows[0].condition.status,'in-service-maintenance');
 assert.equal(businessEconomyReview(b,'reuse-store').balanceOre,cash.balanceOre-5000);assert.equal(businessEconomyReview(b,'reuse-store').equipmentBookValueOre,cash.equipmentBookValueOre);
 const c=advanceTo(b,10720);assert.equal(businessMaintenanceReview(c,'reuse-store').rows[0].condition.status,'ready');
 const t=advanceTo(c,12040),u=advanceTo(a,12040),tech=businessTechnologyReview(t,'reuse-store');
 assert.equal(tech.extraProducedUnits,2);assert.equal(businessTechnologyReview(u,'reuse-store').extraProducedUnits,1);
 assert.equal(businessMaintenanceReview(t,'reuse-store').rows[0].condition.status,'maintenance-due');
 assert.equal(societyMacroReview(t).flows.maintenanceExpenseOre,5000);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.deepEqual(businessMaintenanceReview(JSON.parse(JSON.stringify(t)),'reuse-store'),businessMaintenanceReview(t,'reuse-store'));
});
test('9D-51F3 premature duplicate unfunded or forged maintenance fails closed',()=>{
 const s=wearFixture();assert.throws(()=>serviceBusinessEquipment(s,serviceTerms));
 const a=advanceTo(s,10600),b=serviceBusinessEquipment(a,serviceTerms);
 assert.throws(()=>serviceBusinessEquipment(a,{...serviceTerms,accepted:false}));assert.throws(()=>serviceBusinessEquipment(b,{...serviceTerms,ref:'other'}));
 assert.throws(()=>enableEquipmentWear(a,wearTerms));
 const bad=structuredClone(b);bad.calendar.equipmentMaintenance[0].costOre=1;assert.throws(()=>businessMaintenanceReview(bad,'reuse-store'));
 const t=advanceTo(b,12040);assert.throws(()=>serviceBusinessEquipment(t,serviceTerms));
});
test('9D-51F3 new maintenance flow is retained in macro periods and service cannot extend asset life',()=>{
 const a=advanceTo(wearFixture(),10600),b=serviceBusinessEquipment(a,serviceTerms),c=advanceTo(b,12040),d=advanceTo(c,13480),r=societyMacroPeriods(societyMacroReview(a),societyMacroReview(c),societyMacroReview(d));
 assert.equal(r.first.flows.maintenanceExpenseOre,5000);assert.equal(r.second.flows.maintenanceExpenseOre,0);
 assert.equal(businessEquipmentReview(b,'reuse-store').rows[0].usefulLifeDays,businessEquipmentReview(a,'reuse-store').rows[0].usefulLifeDays);
});

import {businessEquipmentDecisionReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const equipmentDecisionTerms={synthetic:true,businessId:'reuse-store',assetId:'tool-1',horizonDays:1,replacementCostOre:60000,replacementLifeDays:20,installationMinutes:120,maxSpendOre:100000};
test('9D-51F4 equipment choices do not spend when inventory and demand do not support expansion',()=>{
 const a=advanceTo(wearFixture(),10600),before=JSON.stringify(a),r=businessEquipmentDecisionReview(a,equipmentDecisionTerms);
 assert.equal(r.condition,'maintenance-due');assert.equal(r.recommended.kind,'ordinary-work');
 assert.ok(r.options.filter(x=>x.kind!=='ordinary-work').every(x=>!x.eligible));
 assert.equal(JSON.stringify(a),before);assert.deepEqual(businessEquipmentDecisionReview(JSON.parse(before),equipmentDecisionTerms),r);
 assert.throws(()=>businessEquipmentDecisionReview(a,{...equipmentDecisionTerms,horizonDays:0}));
});
test('9D-51F4 observed bonus sales support affordable maintenance rather than expensive replacement',()=>{
 const s=specialistFixture(4,(c,p,k)=>{
  k.jobs[0].weekdays=[0,1,2,3,4,5,6];
  for(const [id,q] of Object.entries(p)){c.agents[id].balanceOre=200000;q.businessDemand={synthetic:true,eventIds:['retail-product'],weeklyBudgetOre:40000,maxTripOre:19000,maxWeeklyPurchases:2};}
 });
 const a=advanceTo(s,8641),b=enableEquipmentWear(assignBusinessEquipment(acquireBusinessEquipment(a,{...technologyAsset,businessId:'career-store',usefulLifeDays:20}),{...technologyAssignment,businessId:'career-store',eventId:'retail-work',actorId:'npc:1'}),{...wearTerms,businessId:'career-store'});
 const c=advanceTo(b,9070);for(const p of Object.values(c.profiles))p.needs.hunger=0;
 const t=advanceTo(c,10080),terms={...equipmentDecisionTerms,businessId:'career-store'},r=businessEquipmentDecisionReview(t,terms);
 assert.equal(r.condition,'maintenance-due');assert.equal(r.observedWindowComplete,true);
 assert.equal(r.uncoveredDemandUnits,1);assert.equal(r.recommended.kind,'maintenance');
 assert.equal(r.recommended.grossValueCeilingOre,18000);assert.equal(r.recommended.costOre,5000);
 assert.equal(businessEquipmentDecisionReview(t,{...terms,maxSpendOre:100}).recommended.kind,'ordinary-work');
 assert.equal(businessEquipmentDecisionReview(t,{...terms,replacementCostOre:1000}).recommended.kind,'replacement');
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});

import {enableAutonomousMaintenance,autonomousMaintenanceReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const automaticServiceTerms={...equipmentDecisionTerms,accepted:true,businessId:'career-store',lifetimeBudgetOre:5000,cooldownDays:1};
function automaticServiceFixture(demand=true){
 const s=specialistFixture(4,(c,p,k)=>{
  k.jobs[0].weekdays=[0,1,2,3,4,5,6];
  if(demand)for(const [id,q] of Object.entries(p)){c.agents[id].balanceOre=200000;q.businessDemand={synthetic:true,eventIds:['retail-product'],weeklyBudgetOre:40000,maxTripOre:19000,maxWeeklyPurchases:2};}
 });
 const a=advanceTo(s,8641),b=enableEquipmentWear(assignBusinessEquipment(acquireBusinessEquipment(a,{...technologyAsset,businessId:'career-store',usefulLifeDays:20}),{...technologyAssignment,businessId:'career-store',eventId:'retail-work',actorId:'npc:1'}),{...wearTerms,businessId:'career-store'});
 const c=advanceTo(b,9070);for(const p of Object.values(c.profiles))p.needs.hunger=0;
 return advanceTo(c,10079);
}
test('9D-51F5a autonomous daily maintenance honors demand, budget and existing asset accounting',()=>{
 const a=automaticServiceFixture(),before=JSON.stringify(a),b=enableAutonomousMaintenance(a,automaticServiceTerms);
 assert.equal(autonomousMaintenanceReview(b,'tool-1').reason,'not-effective');
 const c=advanceTo(b,10081),r=businessMaintenanceReview(c,'career-store');
 assert.equal(r.expenseOre,5000);assert.equal(r.services.length,1);assert.equal(r.services[0].minute,10080);
 assert.equal(r.rows[0].condition.status,'in-service-maintenance');
 const t=advanceTo(c,11521),u=advanceTo(JSON.parse(JSON.stringify(c)),11521);
 assert.equal(businessMaintenanceReview(t,'career-store').expenseOre,5000);
 assert.equal(autonomousMaintenanceReview(t,'tool-1').remainingBudgetOre,0);
 assert.deepEqual(businessMaintenanceReview(t,'career-store'),businessMaintenanceReview(u,'career-store'));
 assert.equal(JSON.stringify(a),before);assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.ok(businessEconomyReview(t,'career-store').ok);
});
test('9D-51F5a no demand or preferred replacement prevents automatic spending',()=>{
 const a=automaticServiceFixture(false),b=advanceTo(enableAutonomousMaintenance(a,automaticServiceTerms),10081);
 assert.equal(businessMaintenanceReview(b,'career-store').expenseOre,0);
 const c=automaticServiceFixture(),d=advanceTo(enableAutonomousMaintenance(c,{...automaticServiceTerms,replacementCostOre:1000}),10081);
 assert.equal(businessMaintenanceReview(d,'career-store').expenseOre,0);
 assert.equal(autonomousMaintenanceReview(d,'tool-1').reason,'replacement-preferred');
 assert.throws(()=>enableAutonomousMaintenance(c,{...automaticServiceTerms,accepted:false}));
 assert.throws(()=>enableAutonomousMaintenance(c,{...automaticServiceTerms,lifetimeBudgetOre:4999}));
});
test('9D-51F5a unauthorized service records and reduced authorization caps are rejected',()=>{
 const a=automaticServiceFixture(),b=advanceTo(enableAutonomousMaintenance(a,automaticServiceTerms),10081);
 const forged=structuredClone(b);forged.calendar.autonomousMaintenancePolicies=[];
 assert.throws(()=>autonomousMaintenanceReview(forged,'tool-1'));
 const bad=structuredClone(b);bad.calendar.autonomousMaintenancePolicies[0].lifetimeBudgetOre=4999;
 assert.throws(()=>businessMaintenanceReview(bad,'career-store'));
 assert.throws(()=>enableAutonomousMaintenance(b,automaticServiceTerms));
});

import {replaceFullyDepreciatedEquipment,businessEquipmentReplacementReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const replacementTerms={synthetic:true,accepted:true,businessId:'reuse-store',assetId:'tool-1',newAssetId:'tool-2',name:'Nytt arbeidsverktøy',costOre:1000,usefulLifeDays:3,installationMinutes:120};
function expiredReplacementFixture(){
 const a=advanceTo(learningProductionFixture(),9001);
 return advanceTo(assignBusinessEquipment(acquireBusinessEquipment(a,{...technologyAsset,usefulLifeDays:1}),technologyAssignment),10600);
}
test('9D-51F5b fully depreciated replacement preserves capital history and delays productive assignment',()=>{
 const a=expiredReplacementFixture(),before=JSON.stringify(a),old=businessEquipmentReview(a,'reuse-store'),cash=businessEconomyReview(a,'reuse-store'),historical=businessTechnologyReview(a,'reuse-store').extraProducedUnits;
 assert.equal(old.bookValueOre,0);
 const b=replaceFullyDepreciatedEquipment(a,replacementTerms),q=businessEquipmentReview(b,'reuse-store'),r=businessEquipmentReplacementReview(b,'reuse-store');
 assert.equal(JSON.stringify(a),before);assert.equal(q.rows.length,2);assert.equal(q.rows[0].status,'retired');
 assert.equal(q.investmentOre,old.investmentOre+1000);assert.equal(q.bookValueOre,1000);assert.equal(q.depreciationOre,old.depreciationOre);
 assert.equal(businessEconomyReview(b,'reuse-store').balanceOre,cash.balanceOre-1000);
 assert.equal(r.rows[0].status,'installing');assert.equal(r.rows[0].retiredBookValueOre,0);
 const tech=businessTechnologyReview(b,'reuse-store');assert.equal(tech.extraProducedUnits,historical);assert.ok(tech.rows.every(x=>x.nextBlockExtraUnits===0));
 const t=advanceTo(b,10720),u=advanceTo(JSON.parse(JSON.stringify(b)),10720);
 assert.equal(businessEquipmentReplacementReview(t,'reuse-store').rows[0].status,'installed');
 assert.deepEqual(businessEquipmentReplacementReview(t,'reuse-store'),businessEquipmentReplacementReview(u,'reuse-store'));
 assert.equal(businessTechnologyReview(t,'reuse-store').rows.find(x=>x.assetId==='tool-2').nextBlockExtraUnits,1);
 assert.equal(businessTechnologyReview(t,'reuse-store').rows.find(x=>x.assetId==='tool-1').nextBlockExtraUnits,0);
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
});
test('9D-51F5b replacement rejects duplicate, premature, unfunded and forged records',()=>{
 const a=expiredReplacementFixture(),b=replaceFullyDepreciatedEquipment(a,replacementTerms);
 assert.throws(()=>replaceFullyDepreciatedEquipment(b,replacementTerms));
 assert.throws(()=>replaceFullyDepreciatedEquipment(a,{...replacementTerms,accepted:false}));
 assert.throws(()=>replaceFullyDepreciatedEquipment(a,{...replacementTerms,costOre:1000000000}));
 assert.throws(()=>replaceFullyDepreciatedEquipment(a,{...replacementTerms,installationMinutes:10}));
 const initial=advanceTo(learningProductionFixture(),9001),premature=assignBusinessEquipment(acquireBusinessEquipment(initial,technologyAsset),technologyAssignment);
 assert.throws(()=>replaceFullyDepreciatedEquipment(premature,replacementTerms));
 const forged=structuredClone(b);forged.calendar.equipmentReplacements[0].retiredBookValueOre=1;
 assert.throws(()=>businessEquipmentReplacementReview(forged,'reuse-store'));
 const missing=structuredClone(b);missing.calendar.equipmentReplacements=[];
 assert.throws(()=>businessEquipmentReplacementReview(missing,'reuse-store'));
});


import {enableAutonomousReinvestment,autonomousReinvestmentReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const reinvestmentTerms={...equipmentDecisionTerms,accepted:true,newAssetId:'tool-2',name:'Nytt produksjonsutstyr',investmentBudgetOre:60000,newServiceCostOre:5000};
test('9D-51F5c explicit one-shot capital authorization is immutable and bounded',()=>{
 const a=advanceTo(wearFixture(),10600),before=JSON.stringify(a),b=enableAutonomousReinvestment(a,reinvestmentTerms);
 assert.equal(JSON.stringify(a),before);
 assert.equal(autonomousReinvestmentReview(b,'tool-1').reason,'not-effective');
 assert.equal(autonomousReinvestmentReview(b,'tool-1').remainingBudgetOre,60000);
 assert.throws(()=>enableAutonomousReinvestment(b,reinvestmentTerms));
 for(const terms of [{accepted:false},{investmentBudgetOre:59999},{newAssetId:'tool-1'},{newServiceCostOre:60001},{installationMinutes:10}])assert.throws(()=>enableAutonomousReinvestment(a,{...reinvestmentTerms,...terms}));
 const t=advanceTo(b,11521);
 assert.equal(autonomousReinvestmentReview(t,'tool-1').reason,'not-fully-depreciated');
 assert.equal(businessEquipmentReplacementReview(t,'reuse-store').rows.length,0);
 assert.deepEqual(autonomousReinvestmentReview(t,'tool-1'),autonomousReinvestmentReview(JSON.parse(JSON.stringify(t)),'tool-1'));
});
test('9D-51F5c expired equipment without documented demand does not trigger automatic spending',()=>{
 const a=advanceTo(learningProductionFixture(),9001),b=enableEquipmentWear(assignBusinessEquipment(acquireBusinessEquipment(a,{...technologyAsset,usefulLifeDays:1}),technologyAssignment),{...wearTerms,serviceCostOre:1});
 const c=enableAutonomousReinvestment(b,reinvestmentTerms),t=advanceTo(c,11521);
 assert.equal(businessEquipmentReview(t,'reuse-store').rows.length,1);
 assert.equal(autonomousReinvestmentReview(t,'tool-1').spentOre,0);
 assert.equal(autonomousReinvestmentReview(t,'tool-1').reason,'no-economic-replacement');
 assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));
 assert.ok(businessEconomyReview(t,'reuse-store').ok);
});
test('9D-51F5c existing explicit replacement consumes the one-shot opportunity without an extra automatic purchase',()=>{
 const a=advanceTo(learningProductionFixture(),9001),b=enableEquipmentWear(assignBusinessEquipment(acquireBusinessEquipment(a,{...technologyAsset,usefulLifeDays:1}),technologyAssignment),{...wearTerms,serviceCostOre:1});
 const c=advanceTo(enableAutonomousReinvestment(b,reinvestmentTerms),10600),d=replaceFullyDepreciatedEquipment(c,replacementTerms),t=advanceTo(d,11521);
 assert.equal(businessEquipmentReplacementReview(t,'reuse-store').rows.length,1);
 assert.equal(autonomousReinvestmentReview(t,'tool-1').reason,'already-replaced');
 assert.equal(autonomousReinvestmentReview(t,'tool-1').spentOre,0);
});


import {enableBusinessReinvestmentBudget,businessReinvestmentBudgetReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const sharedCapitalTerms={synthetic:true,accepted:true,businessId:'reuse-store',periodDays:2,limitOre:1000};
const fundedReplacementTerms={...reinvestmentTerms,replacementCostOre:1000,investmentBudgetOre:1000,newServiceCostOre:100};
function reinvestmentMarketFixture(count=4){
 const a=productionFixture(count,(c,p)=>{
  c.minute=8640;
  for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=500000;
  for(const [id,q] of Object.entries(p)){
   c.agents[id].balanceOre=200000;
   if(q.economyPolicy.work)q.economyPolicy.work.weekdays=[0,1,2,3,4,5,6];
   q.businessDemand={synthetic:true,eventIds:['repaired-kit'],weeklyBudgetOre:80000,maxTripOre:19000,maxWeeklyPurchases:4};
  }
 });
 const b=enableEquipmentWear(assignBusinessEquipment(acquireBusinessEquipment(a,{...technologyAsset,usefulLifeDays:1}),technologyAssignment),wearTerms);
 const c=advanceTo(b,9070);for(const p of Object.values(c.profiles))p.needs.hunger=0;
 return advanceTo(c,10079);
}
test('9D-51F5d actual market demand triggers one autonomous renewal under shared period budget',()=>{
 for(const count of [4,6]){
  const a=reinvestmentMarketFixture(count),before=JSON.stringify(a),b=enableBusinessReinvestmentBudget(enableAutonomousReinvestment(a,fundedReplacementTerms),sharedCapitalTerms);
  const boundary=advanceTo(b,10080),proposal=businessEquipmentDecisionReview(boundary,fundedReplacementTerms);
  assert.equal(proposal.recommended.kind,'replacement');assert.equal(proposal.uncoveredDemandUnits,1);
  const cash=businessEconomyReview(boundary,'reuse-store'),t=advanceTo(boundary,10081),u=advanceTo(JSON.parse(JSON.stringify(boundary)),10081);
  const row=businessEquipmentReplacementReview(t,'reuse-store').rows[0];
  assert.equal(row.autonomousReinvestment,true);assert.equal(row.status,'installing');assert.equal(row.readyMinute,10200);
  assert.equal(businessEquipmentReview(t,'reuse-store').investmentOre,businessEquipmentReview(boundary,'reuse-store').investmentOre+1000);
  assert.equal(businessEconomyReview(t,'reuse-store').balanceOre,cash.balanceOre-1000);
  assert.equal(businessReinvestmentBudgetReview(t,'reuse-store').period.remainingOre,0);
  assert.equal(autonomousReinvestmentReview(t,'tool-1').reason,'already-replaced');
  assert.deepEqual(businessEquipmentReplacementReview(t,'reuse-store'),businessEquipmentReplacementReview(u,'reuse-store'));
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.equal(JSON.stringify(a),before);
  const v=advanceTo(t,10200);
  assert.equal(businessEquipmentReplacementReview(v,'reuse-store').rows[0].status,'installed');
  assert.equal(businessTechnologyReview(v,'reuse-store').rows.find(x=>x.assetId==='tool-2').nextBlockExtraUnits,1);
  const z=advanceTo(v,12961);
  assert.equal(businessReinvestmentBudgetReview(z,'reuse-store').period.index,1);
  assert.equal(businessReinvestmentBudgetReview(z,'reuse-store').period.spentOre,0);
  assert.equal(businessReinvestmentBudgetReview(z,'reuse-store').period.remainingOre,1000);
  assert.equal(businessEquipmentReplacementReview(z,'reuse-store').rows.length,1);
  assert.ok(businessEconomyReview(z,'reuse-store').ok);
  const forged=structuredClone(t);forged.calendar.reinvestmentBudgets[0].limitOre=999;
  assert.throws(()=>businessReinvestmentBudgetReview(forged,'reuse-store'));
 }
});
test('9D-51F5d a binding shared capital ceiling blocks an otherwise supported renewal',()=>{
 const a=reinvestmentMarketFixture(),b=enableAutonomousReinvestment(a,fundedReplacementTerms);
 const c=enableBusinessReinvestmentBudget(b,{...sharedCapitalTerms,limitOre:999});
 assert.throws(()=>enableBusinessReinvestmentBudget(c,sharedCapitalTerms));
 for(const terms of [{accepted:false},{periodDays:0},{limitOre:-1}])assert.throws(()=>enableBusinessReinvestmentBudget(b,{...sharedCapitalTerms,...terms}));
 const t=advanceTo(c,10081);
 assert.equal(businessEquipmentReplacementReview(t,'reuse-store').rows.length,0);
 assert.equal(autonomousReinvestmentReview(t,'tool-1').reason,'business-investment-budget');
 assert.equal(businessReinvestmentBudgetReview(t,'reuse-store').period.spentOre,0);
 assert.ok(businessEconomyReview(t,'reuse-store').ok);
});


import {businessCapitalAllocationReview} from '../js/Civication/ai/autonomous-pilot.mjs';
function competingCapitalFixture({reverse=false,firstCostOre=1000,secondCostOre=800,limitOre=2000,originalCostOre=60000,strategy=null,calibration=null,risk=null,emergency=null}={}){
 const a=productionFixture(4,(c,p)=>{
  c.minute=8640;
  for(const id of ['used-work','used-work-b'])c.catalog[id].outfitPurchase.secondhand.business.openingCashOre=500000;
  for(const [id,q] of Object.entries(p)){
   c.agents[id].balanceOre=200000;
   if(q.economyPolicy.work)q.economyPolicy.work.weekdays=[0,1,2,3,4,5,6];
   q.businessDemand={synthetic:true,eventIds:['repaired-kit'],weeklyBudgetOre:80000,maxTripOre:19000,maxWeeklyPurchases:4};
  }
 });
 let b=a;
 for(const [assetId,actorId] of [['tool-1','npc:0'],['tool-b','npc:2']]){
  b=enableEquipmentWear(assignBusinessEquipment(acquireBusinessEquipment(b,{...technologyAsset,assetId,costOre:originalCostOre,usefulLifeDays:1}),{...technologyAssignment,assetId,actorId}),{...wearTerms,assetId});
 }
 const c=advanceTo(b,9070);for(const p of Object.values(c.profiles))p.needs.hunger=0;
 let u=advanceTo(c,10079);
 const terms=[{...fundedReplacementTerms,replacementCostOre:firstCostOre,investmentBudgetOre:Math.max(1000,firstCostOre)},{...fundedReplacementTerms,assetId:'tool-b',newAssetId:'tool-c',replacementCostOre:secondCostOre,investmentBudgetOre:Math.max(1000,secondCostOre)}];
 for(const p of reverse?terms.reverse():terms)u=enableAutonomousReinvestment(u,p);
 if(strategy)u=enableBusinessCapitalStrategy(u,{synthetic:true,accepted:true,businessId:'reuse-store',...strategy});
 if(calibration)u=enableBusinessCapitalCalibration(u,{synthetic:true,accepted:true,businessId:'reuse-store',...calibration});
 if(risk)u=enableBusinessCapitalRisk(u,{synthetic:true,accepted:true,businessId:'reuse-store',...risk});
 if(emergency)u=enableBusinessEmergency(u,{synthetic:true,accepted:true,businessId:'reuse-store',...emergency});
 return advanceTo(enableBusinessReinvestmentBudget(u,{...sharedCapitalTerms,limitOre}),10080);
}
test('9D-51F6 competing eligible assets prioritize greater gross value less cost regardless of authorization order',()=>{
 for(const reverse of [false,true]){
  const a=competingCapitalFixture({reverse}),before=JSON.stringify(a),r=businessCapitalAllocationReview(a,'reuse-store');
  assert.equal(r.rows.filter(x=>x.ready).length,2);assert.equal(r.preferredAssetId,'tool-b');
  assert.deepEqual(r.rows.map(x=>x.grossLessUpfrontOre),[17200,17000]);
  assert.equal(JSON.stringify(a),before);
  assert.deepEqual(businessCapitalAllocationReview(JSON.parse(before),'reuse-store'),r);
  const b=advanceTo(a,10081),t=businessEquipmentReplacementReview(b,'reuse-store');
  assert.equal(t.rows.length,1);assert.equal(t.rows[0].oldAssetId,'tool-b');assert.equal(t.rows[0].costOre,800);
  const q=businessCapitalAllocationReview(b,'reuse-store');
  assert.equal(q.budget.remainingOre,1200);assert.equal(q.preferredAssetId,null);
  assert.equal(q.rows.find(x=>x.assetId==='tool-1').reason,'product-demand-already-allocated');
  assert.ok(Object.keys(b.profiles).every(id=>reconcileEconomy(b,id).ok));assert.ok(businessEconomyReview(b,'reuse-store').ok);
 }
});
test('9D-51F6 shared capital ceilings constrain ranked candidates and ties use stable asset identity',()=>{
 const a=competingCapitalFixture({limitOre:800}),r=businessCapitalAllocationReview(a,'reuse-store');
 assert.equal(r.preferredAssetId,'tool-b');assert.equal(r.rows.find(x=>x.assetId==='tool-1').reason,'business-investment-budget');
 const b=advanceTo(a,10081);assert.equal(businessCapitalAllocationReview(b,'reuse-store').budget.remainingOre,0);
 for(const reverse of [false,true]){
  const c=competingCapitalFixture({reverse,secondCostOre:1000}),q=businessCapitalAllocationReview(c,'reuse-store');
  assert.equal(q.preferredAssetId,'tool-1');
  assert.equal(businessEquipmentReplacementReview(advanceTo(c,10081),'reuse-store').rows[0].oldAssetId,'tool-1');
 }
 const d=competingCapitalFixture({limitOre:0});assert.equal(businessCapitalAllocationReview(d,'reuse-store').preferredAssetId,null);
 assert.equal(businessEquipmentReplacementReview(advanceTo(d,10081),'reuse-store').rows.length,0);
});


import {businessEquipmentReturnReview} from '../js/Civication/ai/autonomous-pilot.mjs';
test('9D-51F7 realized retail receipts allocate to equipment only after ordinary units, with historical payback',()=>{
 const a=competingCapitalFixture({originalCostOre:10000}),before=JSON.stringify(a),r=businessEquipmentReturnReview(a,'reuse-store');
 assert.equal(r.allocationComplete,true);assert.equal(r.investmentOre,20000);assert.equal(r.depreciationOre,20000);assert.equal(r.bookValueOre,0);
 assert.equal(r.products[0].retailReceiptsOre,72000);assert.equal(r.attributedGrossReceiptsOre,36000);assert.equal(r.capitalCashSurplusOre,16000);assert.equal(r.netProfitOre,null);
 for(const row of r.rows){
  assert.equal(row.extraProducedUnits,1);assert.equal(row.attributedSoldUnits,1);assert.equal(row.attributedGrossReceiptsOre,18000);
  assert.equal(row.capitalCashSurplusOre,8000);assert.equal(row.capitalAccountingContributionOre,8000);assert.equal(row.cashReturnRatio,0.8);
  assert.equal(row.paybackMinute,9150);assert.equal(row.paybackDays,510/1440);assert.equal(row.currentlyCovered,true);assert.equal(row.netProfitOre,null);
 }
 assert.deepEqual(businessEquipmentReturnReview(JSON.parse(before),'reuse-store'),r);assert.equal(JSON.stringify(a),before);
 assert.ok(businessEconomyReview(a,'reuse-store').ok);
});
test('9D-51F7 renewal and later depreciation preserve retired returns and do not recognize unsold output as revenue',()=>{
 const a=competingCapitalFixture(),b=advanceTo(a,10081),c=advanceTo(b,12961),d=advanceTo(c,15841);
 const [r,q,t,u]=[a,b,c,d].map(x=>businessEquipmentReturnReview(x,'reuse-store'));
 assert.equal(r.attributedGrossReceiptsOre,36000);assert.equal(q.attributedGrossReceiptsOre,36000);assert.equal(q.investmentOre,120800);
 assert.equal(q.rows.find(x=>x.assetId==='tool-b').status,'retired');
 assert.equal(q.rows.find(x=>x.assetId==='tool-b').attributedGrossReceiptsOre,18000);
 const n=q.rows.find(x=>x.assetId==='tool-c'),m=t.rows.find(x=>x.assetId==='tool-c'),z=u.rows.find(x=>x.assetId==='tool-c');
 assert.equal(n.extraProducedUnits,0);assert.equal(n.capitalCashSurplusOre,-800);assert.equal(n.capitalAccountingContributionOre,0);
 assert.equal(m.extraProducedUnits,1);assert.equal(m.attributedUnsoldUnits,1);assert.equal(m.attributedGrossReceiptsOre,0);
 assert.equal(m.bookValueOre,720);assert.equal(m.capitalAccountingContributionOre,-80);assert.equal(m.capitalCashSurplusOre,-800);
 assert.equal(z.bookValueOre,640);assert.equal(z.capitalAccountingContributionOre,-160);assert.equal(z.capitalCashSurplusOre,-800);
 assert.equal(u.investmentOre,u.bookValueOre+u.depreciationOre);
 assert.ok(Object.keys(d.profiles).every(id=>reconcileEconomy(d,id).ok));assert.ok(businessEconomyReview(d,'reuse-store').ok);
});
test('9D-51F7 actual service costs enter capital cash coverage exactly once',()=>{
 const a=advanceTo(wearFixture(),10600),before=businessEquipmentReturnReview(a,'reuse-store'),b=serviceBusinessEquipment(a,serviceTerms),after=businessEquipmentReturnReview(b,'reuse-store');
 const p=before.rows[0],q=after.rows[0];
 assert.equal(after.maintenanceExpenseOre,5000);assert.equal(q.capitalAndServiceCashOre,p.capitalAndServiceCashOre+5000);
 assert.equal(q.attributedGrossReceiptsOre,p.attributedGrossReceiptsOre);
 assert.equal(q.capitalCashSurplusOre,p.capitalCashSurplusOre-5000);assert.equal(q.capitalAccountingContributionOre,p.capitalAccountingContributionOre-5000);
 assert.equal(q.bookValueOre,p.bookValueOre);assert.equal(q.depreciationOre,p.depreciationOre);assert.equal(q.netProfitOre,null);
 assert.deepEqual(businessEquipmentReturnReview(JSON.parse(JSON.stringify(b)),'reuse-store'),after);
});


import {enableBusinessCapitalStrategy,businessCapitalStrategyReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const historicalStrategy={minimumSamples:2,minimumCoverageBps:20000};
test('9D-51F8 mature historical receipts and one-service reserve prevent low-coverage repeat investment',()=>{
 const a=competingCapitalFixture({firstCostOre:10000,secondCostOre:10000,limitOre:20000,strategy:historicalStrategy}),before=JSON.stringify(a),r=businessCapitalStrategyReview(a,'reuse-store');
 assert.equal(r.active,true);assert.equal(r.rows.length,2);
 for(const row of r.rows){
  assert.equal(row.ready,false);assert.equal(row.reason,'historical-coverage-below-policy');
  assert.equal(row.learning.sampleCount,2);assert.equal(row.learning.historicalUnitReceiptsOre,18000);
  assert.equal(row.learning.historicalCashCoverageRatio,0.3);assert.equal(row.learning.totalCostOre,10100);
  assert.equal(row.learning.cappedGrossOre,18000);assert.equal(row.learning.adjustedSurplusOre,7900);
 }
 assert.equal(businessCapitalAllocationReview(a,'reuse-store').preferredAssetId,null);
 const t=advanceTo(a,10081);assert.equal(businessEquipmentReplacementReview(t,'reuse-store').rows.length,0);
 assert.equal(businessReinvestmentBudgetReview(t,'reuse-store').budget?.spentOre??businessReinvestmentBudgetReview(t,'reuse-store').period.spentOre,0);
 assert.deepEqual(businessCapitalStrategyReview(JSON.parse(before),'reuse-store'),r);assert.equal(JSON.stringify(a),before);
});
test('9D-51F8 cheaper successor can pass despite historical losses and ranking is deterministic',()=>{
 for(const reverse of [false,true]){
  const a=competingCapitalFixture({reverse,firstCostOre:10000,secondCostOre:800,limitOre:20000,strategy:historicalStrategy}),r=businessCapitalStrategyReview(a,'reuse-store');
  assert.equal(r.rows[0].assetId,'tool-b');assert.equal(r.rows[0].learning.approved,true);
  assert.equal(r.rows[0].learning.adjustedSurplusOre,17100);assert.equal(r.rows[1].ready,false);
  const t=advanceTo(a,10081),q=businessEquipmentReplacementReview(t,'reuse-store');
  assert.equal(q.rows.length,1);assert.equal(q.rows[0].costOre,800);
  assert.ok(Object.keys(t.profiles).every(id=>reconcileEconomy(t,id).ok));assert.ok(businessEconomyReview(t,'reuse-store').ok);
 }
});
test('9D-51F8 insufficient history is not treated as a failed investment and strategy requires consent',()=>{
 const a=competingCapitalFixture({firstCostOre:10000,secondCostOre:10000,limitOre:20000,strategy:{...historicalStrategy,minimumSamples:3}}),r=businessCapitalStrategyReview(a,'reuse-store');
 assert.equal(r.rows[0].learning.sampleCount,2);assert.equal(r.rows[0].learning.evidenceStatus,'insufficient-mature-sales');
 assert.equal(r.rows[0].learning.approved,true);assert.equal(businessCapitalAllocationReview(a,'reuse-store').preferredAssetId,'tool-1');
 assert.equal(businessEquipmentReplacementReview(advanceTo(a,10081),'reuse-store').rows.length,1);
 const b=competingCapitalFixture();
 for(const terms of [{accepted:false},{minimumSamples:0},{minimumCoverageBps:9999}]){
  assert.throws(()=>enableBusinessCapitalStrategy(b,{synthetic:true,accepted:true,businessId:'reuse-store',...historicalStrategy,...terms}));
 }
 const c=enableBusinessCapitalStrategy(b,{synthetic:true,accepted:true,businessId:'reuse-store',...historicalStrategy});
 assert.equal(businessCapitalStrategyReview(c,'reuse-store').active,false);
 assert.throws(()=>enableBusinessCapitalStrategy(c,{synthetic:true,accepted:true,businessId:'reuse-store',...historicalStrategy}));
});


import {businessCapitalForecastReview} from '../js/Civication/ai/autonomous-pilot.mjs';
test('9D-51F9 settlement freezes strategy-adjusted forecast without recognizing predicted receipts',()=>{
 const a=competingCapitalFixture({strategy:historicalStrategy}),before=JSON.stringify(a),b=advanceTo(a,10081),r=businessCapitalForecastReview(b,'reuse-store'),q=r.rows[0];
 assert.equal(r.inProgressCount,1);assert.equal(r.evaluatedCount,0);
 assert.equal(q.assetId,'tool-c');assert.equal(q.status,'in-progress');assert.equal(q.comparison,null);
 assert.deepEqual(q.forecast,{version:1,minute:10080,horizonDays:1,endMinute:11520,productId:'repaired-kit',scenarioExtraUnits:1,scenarioSaleUnits:1,scenarioGrossCeilingOre:18000,forecastGrossOre:18000,purchaseOre:800,serviceReserveOre:100,forecastCapitalSurplusOre:17100,evidenceStatus:'comparable-mature-sales',sampleCount:2});
 assert.equal(q.actual.grossOre,0);assert.equal(q.actual.capitalSurplusOre,-800);
 assert.deepEqual(businessCapitalForecastReview(JSON.parse(JSON.stringify(b)),'reuse-store'),r);
 assert.equal(JSON.stringify(a),before);assert.ok(businessEconomyReview(b,'reuse-store').ok);
});
test('9D-51F9 horizon evaluation is stable across subsequent accounting periods and later maintenance',()=>{
 const a=advanceTo(competingCapitalFixture(),10081),b=advanceTo(a,11520),c=advanceTo(b,12961);
 const q=businessCapitalForecastReview(b,'reuse-store'),r=businessCapitalForecastReview(c,'reuse-store');
 assert.equal(q.evaluatedCount,1);assert.equal(q.grossTargetMetCount,0);assert.equal(q.rows[0].status,'evaluated');
 assert.deepEqual(q.rows[0].comparison,{grossVarianceOre:-18000,soldUnitVariance:-1,capitalSurplusVarianceOre:-17900,serviceVarianceOre:-100,grossTargetMet:false});
 assert.deepEqual(q.rows,r.rows);
 const d=serviceBusinessEquipment(c,{...serviceTerms,assetId:'tool-c',ref:'after-forecast-service'});
 assert.equal(businessEquipmentReturnReview(d,'reuse-store').rows.find(x=>x.assetId==='tool-c').maintenanceExpenseOre,100);
 assert.deepEqual(businessCapitalForecastReview(d,'reuse-store').rows,q.rows);
 assert.ok(businessEconomyReview(d,'reuse-store').ok);assert.ok(Object.keys(d.profiles).every(id=>reconcileEconomy(d,id).ok));
});
test('9D-51F9 legacy forecast gaps remain unscored and inconsistent snapshots fail validation',()=>{
 const a=advanceTo(competingCapitalFixture(),10081),legacy=structuredClone(a);
 delete legacy.calendar.equipmentReplacements[0].capitalForecast;
 const q=businessCapitalForecastReview(legacy,'reuse-store');
 assert.equal(q.rows[0].status,'legacy-no-forecast');assert.equal(q.evaluatedCount,0);
 for(const patch of [{endMinute:11521},{purchaseOre:801},{scenarioSaleUnits:2},{forecastGrossOre:18001},{forecastCapitalSurplusOre:0},{evidenceStatus:'comparable-mature-sales'}]){
  const bad=structuredClone(a);Object.assign(bad.calendar.equipmentReplacements[0].capitalForecast,patch);
  assert.throws(()=>businessCapitalForecastReview(bad,'reuse-store'));
 }
});

test('9D-51F9 completed sales meet a recorded forecast without inventing expenses or revenue',()=>{
 const a=advanceTo(competingCapitalFixture(),10510);
 for(const p of Object.values(a.profiles))p.needs.hunger=0;
 const b=advanceTo(a,11520),r=businessCapitalForecastReview(b,'reuse-store'),q=r.rows[0];
 assert.equal(r.evaluatedCount,1);assert.equal(r.grossTargetMetCount,1);assert.equal(q.status,'evaluated');
 assert.deepEqual(q.actual,{cutoffMinute:11520,soldUnits:1,grossOre:18000,serviceOre:0,capitalSurplusOre:17200});
 assert.deepEqual(q.comparison,{grossVarianceOre:0,soldUnitVariance:0,capitalSurplusVarianceOre:100,serviceVarianceOre:-100,grossTargetMet:true});
 assert.equal(businessEconomyReview(b,'reuse-store').production[0].sold,7);
 assert.ok(businessEconomyReview(b,'reuse-store').ok);assert.ok(Object.keys(b.profiles).every(id=>reconcileEconomy(b,id).ok));
 const c=advanceTo(b,12961);
 assert.deepEqual(businessCapitalForecastReview(c,'reuse-store').rows,r.rows);
});


import {enableBusinessCapitalCalibration,businessCapitalCalibrationReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const calibrationTerms={minimumSamples:1,maximumSamples:5};
const calibrationScenario={productId:'repaired-kit',horizonDays:1,baselineGrossOre:18000,purchaseOre:800,serviceReserveOre:100};
test('9D-51F10 insufficient or unfinished history leaves baseline unchanged and records calibration snapshot',()=>{
 const a=competingCapitalFixture({calibration:calibrationTerms}),before=JSON.stringify(a),r=businessCapitalCalibrationReview(a,'reuse-store',calibrationScenario);
 assert.equal(r.active,true);assert.equal(r.assessment.evidenceStatus,'insufficient-evaluated-history');assert.equal(r.assessment.factorBps,10000);
 const b=advanceTo(a,10081),f=businessCapitalForecastReview(b,'reuse-store').rows[0].forecast;
 assert.equal(f.version,2);assert.equal(f.calibration.baselineGrossOre,18000);assert.equal(f.calibration.samples.length,0);
 assert.equal(f.forecastGrossOre,18000);
 const q=businessCapitalCalibrationReview(b,'reuse-store',calibrationScenario);assert.equal(q.assessment.samples.length,0);
 assert.deepEqual(businessCapitalCalibrationReview(JSON.parse(JSON.stringify(b)),'reuse-store',calibrationScenario),q);
 assert.equal(JSON.stringify(a),before);
});
test('9D-51F10 failed mature forecast lowers future gross expectations and prevents uncovered investment',()=>{
 const a=advanceTo(competingCapitalFixture({calibration:calibrationTerms}),11520),r=businessCapitalCalibrationReview(a,'reuse-store',calibrationScenario).assessment;
 assert.equal(r.evidenceStatus,'calibrated');assert.equal(r.samples.length,1);assert.equal(r.samples[0].actualGrossOre,0);
 assert.equal(r.factorBps,0);assert.equal(r.adjustedGrossOre,0);assert.equal(r.adjustedSurplusOre,-900);assert.equal(r.approved,false);
 assert.equal(r.reason,'calibrated-coverage-below-policy');
 const b=advanceTo(a,12961);
 assert.deepEqual(businessCapitalCalibrationReview(b,'reuse-store',calibrationScenario).assessment,r);
 assert.equal(businessCapitalCalibrationReview(a,'reuse-store',{...calibrationScenario,horizonDays:2}).assessment.factorBps,10000);
 assert.ok(businessEconomyReview(b,'reuse-store').ok);
});
test('9D-51F10 successful mature forecast retains baseline and policy rejects invalid consent or sample bounds',()=>{
 const a=advanceTo(competingCapitalFixture({calibration:calibrationTerms}),10510);
 for(const p of Object.values(a.profiles))p.needs.hunger=0;
 const b=advanceTo(a,11520),r=businessCapitalCalibrationReview(b,'reuse-store',calibrationScenario).assessment;
 assert.equal(r.samples.length,1);assert.equal(r.samples[0].actualGrossOre,18000);assert.equal(r.factorBps,10000);assert.equal(r.approved,true);
 assert.equal(r.adjustedSurplusOre,17100);assert.equal(businessCapitalForecastReview(b,'reuse-store').grossTargetMetCount,1);
 const c=competingCapitalFixture();
 for(const terms of [{accepted:false},{minimumSamples:0},{maximumSamples:0},{maximumSamples:101}]){
  assert.throws(()=>enableBusinessCapitalCalibration(c,{synthetic:true,accepted:true,businessId:'reuse-store',...calibrationTerms,...terms}));
 }
 const d=enableBusinessCapitalCalibration(c,{synthetic:true,accepted:true,businessId:'reuse-store',...calibrationTerms});
 assert.equal(businessCapitalCalibrationReview(d,'reuse-store',calibrationScenario).active,false);
 assert.throws(()=>enableBusinessCapitalCalibration(d,{synthetic:true,accepted:true,businessId:'reuse-store',...calibrationTerms}));
 const bad=structuredClone(b);bad.calendar.equipmentReplacements[0].capitalForecast.calibration.factorBps=9999;
 assert.throws(()=>businessCapitalForecastReview(bad,'reuse-store'));
});


import {enableBusinessCapitalRisk,businessCapitalRiskReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const capitalRiskTerms={downsideBps:0,minimumCashAfterOre:1000,maximumDownsideLossOre:900};
test('9D-51F11 stress loss limit selects affordable exposure despite equally strong gross ceilings',()=>{
 for(const reverse of [false,true]){
  const a=competingCapitalFixture({reverse,risk:capitalRiskTerms}),before=JSON.stringify(a),r=businessCapitalRiskReview(a,'reuse-store');
  assert.equal(r.active,true);assert.equal(r.rows[0].assetId,'tool-b');
  const q=r.rows[0].risk,t=r.rows[1].risk;
  assert.deepEqual(q.downside,{grossOre:0,capitalSurplusOre:-900});
  assert.deepEqual(q.base,{grossOre:18000,capitalSurplusOre:17100});
  assert.equal(q.upside.grossOre,18000);assert.equal(q.approved,true);assert.equal(t.approved,false);
  assert.equal(r.rows[1].reason,'risk-downside-limit');assert.equal(t.downsideLossOre,1100);
  const b=advanceTo(a,10081),z=businessCapitalRiskReview(b,'reuse-store');
  assert.equal(z.settled.length,1);assert.equal(z.settled[0].assetId,'tool-c');assert.deepEqual(z.settled[0].risk,q);
  assert.deepEqual(businessCapitalRiskReview(JSON.parse(JSON.stringify(b)),'reuse-store'),z);
  assert.ok(businessEconomyReview(b,'reuse-store').ok);assert.ok(Object.keys(b.profiles).every(id=>reconcileEconomy(b,id).ok));
  assert.equal(JSON.stringify(a),before);
 }
});
test('9D-51F11 liquidity floor blocks renewal without creating cash or reserving fictitious service expense',()=>{
 const a=competingCapitalFixture({risk:{...capitalRiskTerms,downsideBps:5000,minimumCashAfterOre:1000000000,maximumDownsideLossOre:10000}}),r=businessCapitalRiskReview(a,'reuse-store');
 for(const q of r.rows){
  assert.equal(q.ready,false);assert.equal(q.reason,'risk-cash-buffer');assert.equal(q.risk.downside.grossOre,9000);
  assert.equal(q.risk.cashAfterReserveOre,q.risk.freeCashOre-q.risk.purchaseOre-q.risk.serviceReserveOre);
 }
 const b=advanceTo(a,10081);
 assert.equal(businessEquipmentReplacementReview(b,'reuse-store').rows.length,0);
 assert.equal(businessEquipmentReturnReview(b,'reuse-store').maintenanceExpenseOre,0);
 assert.equal(businessReinvestmentBudgetReview(b,'reuse-store').period.spentOre,0);
 assert.ok(businessEconomyReview(b,'reuse-store').ok);
});
test('9D-51F11 risk consent, prospective timing and settlement consistency are enforced',()=>{
 const a=competingCapitalFixture();
 for(const terms of [{accepted:false},{downsideBps:10001},{minimumCashAfterOre:-1},{maximumDownsideLossOre:-1}])assert.throws(()=>enableBusinessCapitalRisk(a,{synthetic:true,accepted:true,businessId:'reuse-store',...capitalRiskTerms,...terms}));
 const b=enableBusinessCapitalRisk(a,{synthetic:true,accepted:true,businessId:'reuse-store',...capitalRiskTerms});
 assert.equal(businessCapitalRiskReview(b,'reuse-store').active,false);
 assert.throws(()=>enableBusinessCapitalRisk(b,{synthetic:true,accepted:true,businessId:'reuse-store',...capitalRiskTerms}));
 const c=advanceTo(competingCapitalFixture({risk:capitalRiskTerms}),10081),bad=structuredClone(c),missing=structuredClone(c);
 bad.calendar.equipmentReplacements[0].capitalRisk.downsideLossOre=0;
 delete missing.calendar.equipmentReplacements[0].capitalRisk;
 assert.throws(()=>businessCapitalRiskReview(bad,'reuse-store'));assert.throws(()=>businessCapitalRiskReview(missing,'reuse-store'));
 const d=advanceTo(c,12961);
 assert.deepEqual(businessCapitalRiskReview(d,'reuse-store').settled,businessCapitalRiskReview(c,'reuse-store').settled);
});


import {enableBusinessEmergency,businessEmergencyReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const emergencyTerms={synthetic:true,accepted:true,businessId:'reuse-store',crisisCashOre:500000,recoveryCashOre:510000,recoveryDays:2};
test('9D-51F12 liquidity crisis pauses eligible automatic renewal without stopping funded ordinary work',()=>{
 const a=competingCapitalFixture({emergency:emergencyTerms}),before=JSON.stringify(a),r=businessEmergencyReview(a,'reuse-store');
 assert.equal(r.status,'crisis');assert.equal(r.investmentPaused,true);
 assert.equal(r.observations.length,0);
 assert.ok(businessCapitalAllocationReview(a,'reuse-store').rows.every(x=>!x.ready&&x.reason==='emergency-investment-pause'));
 const b=advanceTo(a,10081),q=businessEmergencyReview(b,'reuse-store');
 assert.equal(q.observations.length,1);assert.equal(q.observations[0].minute,10080);
 assert.equal(businessEquipmentReplacementReview(b,'reuse-store').rows.length,0);
 assert.equal(businessReinvestmentBudgetReview(b,'reuse-store').period.spentOre,0);
 const c=advanceTo(b,11521);
 assert.ok(businessEconomyReview(c,'reuse-store').production[0].produced>businessEconomyReview(b,'reuse-store').production[0].produced);
 assert.ok(businessEconomyReview(c,'reuse-store').ok);assert.ok(Object.keys(c.profiles).every(id=>reconcileEconomy(c,id).ok));
 assert.equal(JSON.stringify(a),before);
});
test('9D-51F12 accepted capital recovery requires two healthy daily observations before normality',()=>{
 const a=enableBusinessEmergency(competingCapitalFixture(),emergencyTerms),b=advanceTo(a,11521);
 assert.equal(businessEmergencyReview(b,'reuse-store').status,'crisis');
 const c=settleBusinessCapital(b,{synthetic:true,businessId:'reuse-store',roundId:'emergency',contributions:Object.keys(b.profiles).map(actorId=>({synthetic:true,accepted:true,actorId,amountOre:100000}))});
 assert.equal(businessEconomyReview(c,'reuse-store').contributedCapitalOre,400000);
 assert.equal(businessEmergencyReview(c,'reuse-store').investmentPaused,true);
 const d=advanceTo(c,12961),r=businessEmergencyReview(d,'reuse-store');
 assert.equal(r.status,'recovering');assert.equal(r.investmentPaused,true);assert.equal(r.observations.at(-1).healthyDays,1);
 const e=advanceTo(d,14401),q=businessEmergencyReview(e,'reuse-store');
 assert.equal(q.status,'normal');assert.equal(q.investmentPaused,false);
 assert.deepEqual(q.observations.map(x=>x.status),['crisis','recovering','normal']);
 assert.deepEqual(businessEmergencyReview(advanceTo(JSON.parse(JSON.stringify(d)),14401),'reuse-store'),q);
 assert.ok(Object.keys(e.profiles).every(id=>reconcileEconomy(e,id).ok));assert.ok(businessEconomyReview(e,'reuse-store').ok);
});
test('9D-51F12 normal businesses retain a prospective cash target and reject altered or missing daily history',()=>{
 const a=competingCapitalFixture({emergency:{crisisCashOre:400000,recoveryCashOre:401000,recoveryDays:2}}),r=businessEmergencyReview(a,'reuse-store');
 assert.equal(r.status,'normal');assert.equal(r.liveCash.freeCashOre,401000);
 assert.ok(businessCapitalAllocationReview(a,'reuse-store').rows.every(x=>!x.ready&&x.reason==='emergency-cash-target'));
 const b=advanceTo(a,10081);assert.equal(businessEquipmentReplacementReview(b,'reuse-store').rows.length,0);
 const missing=structuredClone(b),bad=structuredClone(b);missing.calendar.businessEmergencyObservations=[];bad.calendar.businessEmergencyObservations[0].status='crisis';
 assert.throws(()=>businessEmergencyReview(missing,'reuse-store'));assert.throws(()=>businessEmergencyReview(bad,'reuse-store'));
 const c=competingCapitalFixture();
 for(const terms of [{accepted:false},{recoveryDays:0},{recoveryCashOre:500000}])assert.throws(()=>enableBusinessEmergency(c,{...emergencyTerms,...terms}));
 assert.equal(businessEmergencyReview(enableBusinessEmergency(c,emergencyTerms),'reuse-store').active,false);
});


import {enableBusinessRecovery,businessFinancialRecoveryReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const recoveryTerms={synthetic:true,accepted:true,businessId:'reuse-store'};
function financialRecoveryFixture(crisisCashOre=200000,recoveryCashOre=210000){
 return enableBusinessRecovery(enableBusinessEmergency(dividendFixture(),{...emergencyTerms,crisisCashOre,recoveryCashOre}),recoveryTerms);
}
test('9D-51F13 automatic daily crisis plan proposes only funded owner capacity and retains distributions',()=>{
 const a=advanceTo(financialRecoveryFixture(),10080),before=JSON.stringify(a),r=businessFinancialRecoveryReview(a,'reuse-store'),p=r.plan;
 assert.equal(p.status,'crisis');assert.equal(p.freeCashOre,110000);assert.equal(p.neededOre,100000);
 assert.deepEqual(p.owners,[{actorId:'npc:0',capacityOre:41000,proposedOre:41000},{actorId:'npc:1',capacityOre:26000,proposedOre:26000}]);
 assert.equal(p.proposedOwnerCapitalOre,67000);assert.equal(p.unfundedOre,33000);
 assert.equal(p.loanReviewEligible,true);assert.equal(p.action,'request-owner-and-bank-review');
 assert.equal(p.retainDistributions,true);assert.ok(businessDividendReview(a,'reuse-store').distributableOre>=1);
 assert.throws(()=>settleBusinessDividend(a,dividend(1)),/Business recovery protects liquidity/);
 assert.equal(JSON.stringify(a),before);
 const b=advanceTo(a,10081),q=businessFinancialRecoveryReview(b,'reuse-store');
 assert.deepEqual(q.history,[p]);assert.equal(businessCapitalReview(b,'reuse-store').totalOre,45000);
 assert.equal(businessDividendReview(b,'reuse-store').paidOre,0);
 assert.deepEqual(businessFinancialRecoveryReview(JSON.parse(JSON.stringify(b)),'reuse-store'),q);
 assert.ok(Object.keys(b.profiles).every(id=>reconcileEconomy(b,id).ok));assert.ok(businessEconomyReview(b,'reuse-store').ok);
});
test('9D-51F13 accepted recovery contributions reduce the funding gap without automatic debits',()=>{
 const a=advanceTo(financialRecoveryFixture(130000,140000),10081),p=businessFinancialRecoveryReview(a,'reuse-store').plan;
 assert.equal(p.neededOre,30000);assert.equal(p.proposedOwnerCapitalOre,30000);assert.equal(p.unfundedOre,0);
 assert.equal(p.action,'request-owner-consent');assert.equal(p.loanReviewEligible,false);
 const b=settleBusinessCapital(a,{synthetic:true,businessId:'reuse-store',roundId:'recovery-consent',contributions:p.owners.filter(x=>x.proposedOre>0).map(x=>({synthetic:true,accepted:true,actorId:x.actorId,amountOre:x.proposedOre}))});
 const r=businessFinancialRecoveryReview(b,'reuse-store');
 assert.equal(r.plan.neededOre,0);assert.equal(r.plan.action,'observe-recovery');assert.equal(r.plan.retainDistributions,true);
 assert.equal(businessCapitalReview(b,'reuse-store').totalOre,75000);
 assert.equal(a.calendar.agents['npc:0'].balanceOre-b.calendar.agents['npc:0'].balanceOre,30000);
 assert.deepEqual(r.history,businessFinancialRecoveryReview(a,'reuse-store').history);
 assert.ok(businessEconomyReview(b,'reuse-store').ok);assert.ok(Object.keys(b.profiles).every(id=>reconcileEconomy(b,id).ok));
});
test('9D-51F13 normal cash surplus remains distributable and recovery plan history is validated',()=>{
 const a=advanceTo(financialRecoveryFixture(10000,20000),10081),r=businessFinancialRecoveryReview(a,'reuse-store');
 assert.equal(r.plan.active,false);assert.equal(r.plan.action,'monitor');
 const b=settleBusinessDividend(a,dividend(1));assert.equal(businessDividendReview(b,'reuse-store').paidOre,1);
 const bad=structuredClone(a),missing=structuredClone(a);
 bad.calendar.businessRecoveryPlans[0].unfundedOre++;
 missing.calendar.businessRecoveryPlans=[];
 assert.throws(()=>businessFinancialRecoveryReview(bad,'reuse-store'));assert.throws(()=>businessFinancialRecoveryReview(missing,'reuse-store'));
 assert.throws(()=>enableBusinessRecovery(dividendFixture(),recoveryTerms));
 assert.throws(()=>enableBusinessRecovery(a,recoveryTerms));
});


import {businessRestructuringReview} from '../js/Civication/ai/autonomous-pilot.mjs';
test('9D-51F14 fixed cost stress uses exact daily cycles and hypothetical owner funding without changing accounts',()=>{
 const a=advanceTo(financialRecoveryFixture(),10081),before=JSON.stringify(a);
 const r=businessRestructuringReview(a,'reuse-store',{horizonDays:60,otherCostReductionBps:5000});
 assert.equal(r.freeCashOre,110000);assert.equal(r.obligations.length,60);assert.equal(r.totalDueOre,180000);
 assert.equal(r.obligations[1].minute-r.obligations[0].minute,1440);
 assert.equal(r.potentialSavingsOre,15000);assert.equal(r.base.endFreeCashOre,-70000);
 assert.equal(r.negotiated.endFreeCashOre,-55000);assert.equal(r.ownerSupported.assumedOwnerCapitalOre,67000);
 assert.equal(r.ownerSupported.endFreeCashOre,12000);assert.equal(r.ownerSupported.firstShortfallMinute,null);
 assert.equal(r.recommendation,'seek-owner-consent-and-cost-agreement');
 assert.equal(JSON.stringify(a),before);assert.deepEqual(businessRestructuringReview(JSON.parse(before),'reuse-store',{horizonDays:60,otherCostReductionBps:5000}),r);
});
test('9D-51F14 scheduled business debt is counted once and excludes repayments beyond the horizon',()=>{
 const a=settleBusinessBankLoan(businessCreditFixture(),businessLoanTerms()),before=JSON.stringify(a);
 const r=businessRestructuringReview(a,'reuse-store',{horizonDays:7}),q=businessRestructuringReview(a,'reuse-store',{horizonDays:14});
 assert.equal(r.debt.outstandingPrincipalOre,2000);assert.equal(r.debt.dueWithinHorizonOre,1005);
 assert.equal(q.debt.dueWithinHorizonOre,2007);
 assert.equal(q.obligations.filter(x=>x.kind==='debt-service').length,2);
 assert.equal(q.totalDueOre,14*3000+2007);assert.equal(JSON.stringify(a),before);
 assert.ok(businessEconomyReview(a,'reuse-store').ok);
});
test('9D-51F14 persistent distress recommends only consented closure and preserves employment recovery API',()=>{
 const a=advanceTo(recoveryFixture(),11520),before=JSON.stringify(a),r=businessRestructuringReview(a,'career-store',{horizonDays:14,otherCostReductionBps:5000});
 assert.equal(r.windDown.eligibleForConsentedDecision,true);assert.equal(r.recommendation,'review-controlled-wind-down');
 assert.equal(businessWindDownReview(a,'career-store').status,'operating');assert.equal(JSON.stringify(a),before);
 const b=beginBusinessWindDown(a,windDownTerms()),q=businessRestructuringReview(b,'career-store');
 assert.equal(q.recommendation,'continue-existing-closure');assert.equal(q.windDown.eligibleForConsentedDecision,false);
 assert.equal(businessRecoveryReview(b).affected,4);assert.equal(businessRecoveryReview(b).seekingWork,4);
 for(const terms of [{horizonDays:0},{horizonDays:91},{otherCostReductionBps:10001}])assert.throws(()=>businessRestructuringReview(a,'career-store',terms));
});


import {enableRecoveryNegotiations,respondRecoveryNegotiation,businessRecoveryNegotiationReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const recoveryNegotiationTerms={synthetic:true,accepted:true,businessId:'reuse-store',maximumOfferOre:20000,validDays:2};
function recoveryNegotiationFixture(){
 return advanceTo(enableRecoveryNegotiations(financialRecoveryFixture(),recoveryNegotiationTerms),10081);
}
test('9D-51F15 daily recovery offer is bounded and explicitly accepted into the existing equity journal',()=>{
 const a=recoveryNegotiationFixture(),before=JSON.stringify(a),r=businessRecoveryNegotiationReview(a,'reuse-store'),o=r.offers[0];
 assert.equal(r.active,true);assert.equal(r.offers.length,1);assert.equal(o.actorId,'npc:0');assert.equal(o.amountOre,20000);assert.equal(o.status,'offered');
 assert.equal(businessCapitalReview(a,'reuse-store').totalOre,45000);
 const b=respondRecoveryNegotiation(a,{synthetic:true,offerId:o.id,actorId:o.actorId,response:'accept'}),q=businessRecoveryNegotiationReview(b,'reuse-store');
 assert.equal(q.offers[0].status,'settled');assert.equal(q.offers[0].settlement.amountOre,20000);
 assert.equal(businessCapitalReview(b,'reuse-store').totalOre,65000);
 assert.equal(a.calendar.agents[o.actorId].balanceOre-b.calendar.agents[o.actorId].balanceOre,20000);
 assert.equal(businessFinancialRecoveryReview(b,'reuse-store').plan.neededOre,80000);
 assert.throws(()=>respondRecoveryNegotiation(b,{synthetic:true,offerId:o.id,actorId:o.actorId,response:'accept'}));
 assert.deepEqual(businessRecoveryNegotiationReview(JSON.parse(JSON.stringify(b)),'reuse-store'),q);
 assert.equal(JSON.stringify(a),before);assert.ok(businessEconomyReview(b,'reuse-store').ok);assert.ok(Object.keys(b.profiles).every(id=>reconcileEconomy(b,id).ok));
});
test('9D-51F15 lower owner counteroffer is settled autonomously only at the next eligible decision',()=>{
 const a=recoveryNegotiationFixture(),o=businessRecoveryNegotiationReview(a,'reuse-store').offers[0];
 const b=respondRecoveryNegotiation(a,{synthetic:true,offerId:o.id,actorId:o.actorId,response:'counter',amountOre:10000});
 assert.equal(businessRecoveryNegotiationReview(b,'reuse-store').offers[0].status,'countered');
 assert.equal(businessCapitalReview(b,'reuse-store').totalOre,45000);
 const c=advanceTo(b,11520);
 assert.equal(businessRecoveryNegotiationReview(c,'reuse-store').offers[0].status,'countered');
 const d=advanceTo(c,11521),q=businessRecoveryNegotiationReview(d,'reuse-store').offers[0];
 assert.equal(q.status,'settled');assert.equal(q.settlement.amountOre,10000);assert.equal(q.settlement.minute,11520);
 assert.equal(businessCapitalReview(d,'reuse-store').totalOre,55000);
 assert.ok(businessEconomyReview(d,'reuse-store').ok);assert.ok(Object.keys(d.profiles).every(id=>reconcileEconomy(d,id).ok));
});
test('9D-51F15 rejection and expiry never debit owners; conflicting or unauthorised responses fail',()=>{
 const a=recoveryNegotiationFixture(),o=businessRecoveryNegotiationReview(a,'reuse-store').offers[0],terms={synthetic:true,offerId:o.id,actorId:o.actorId};
 for(const patch of [{actorId:'npc:1',response:'accept'},{response:'counter',amountOre:20000},{response:'counter',amountOre:0},{synthetic:false,response:'accept'}])assert.throws(()=>respondRecoveryNegotiation(a,{...terms,...patch}));
 const b=respondRecoveryNegotiation(a,{...terms,response:'decline'});
 assert.equal(businessRecoveryNegotiationReview(b,'reuse-store').offers[0].status,'rejected');assert.equal(businessCapitalReview(b,'reuse-store').totalOre,45000);
 const c=advanceTo(a,12960);
 assert.equal(businessRecoveryNegotiationReview(c,'reuse-store').offers[0].status,'expired');
 assert.throws(()=>respondRecoveryNegotiation(c,{...terms,response:'accept'}));
 const d=advanceTo(c,12961),q=businessRecoveryNegotiationReview(d,'reuse-store');
 assert.equal(q.offers.length,2);assert.equal(q.offers[1].status,'offered');assert.equal(businessCapitalReview(d,'reuse-store').totalOre,45000);
 const e=respondRecoveryNegotiation(a,{...terms,response:'accept'}),bad=structuredClone(e);bad.calendar.recoveryNegotiations[0].settlement.amountOre++;
 assert.throws(()=>businessRecoveryNegotiationReview(bad,'reuse-store'));
});

test('9D-51F15 changed funding need triggers autonomous business rejection rather than an unnecessary owner debit',()=>{
 const a=advanceTo(enableRecoveryNegotiations(financialRecoveryFixture(130000,140000),recoveryNegotiationTerms),10081),o=businessRecoveryNegotiationReview(a,'reuse-store').offers[0];
 const b=respondRecoveryNegotiation(a,{synthetic:true,offerId:o.id,actorId:o.actorId,response:'counter',amountOre:10000});
 const c=settleBusinessCapital(b,{synthetic:true,businessId:'reuse-store',roundId:'separate-recovery-round',contributions:[{synthetic:true,accepted:true,actorId:o.actorId,amountOre:30000}]});
 const d=advanceTo(c,11521),r=businessRecoveryNegotiationReview(d,'reuse-store').offers[0];
 assert.equal(r.status,'rejected');assert.equal(r.rejection.reason,'business-declined');assert.equal(r.rejection.minute,11520);
 assert.equal(businessCapitalReview(d,'reuse-store').totalOre,75000);
 assert.ok(businessEconomyReview(d,'reuse-store').ok);assert.ok(Object.keys(d.profiles).every(id=>reconcileEconomy(d,id).ok));
});


import {enableSupplierNegotiations,respondSupplierNegotiation,businessSupplierNegotiationReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const supplierNegotiationTerms={synthetic:true,accepted:true,buyerId:'reuse-store',productId:'raw-material',offerPriceOre:3500,maximumPriceOre:4500,validDays:2,termDays:1};
function supplierNegotiationFixture(){
 const a=supplyChainFixture(4,(c,p)=>{
  for(const q of Object.values(p))if(q.economyPolicy.work)q.economyPolicy.work.weekdays=[0,1,2,3,4,5,6];
 });
 return advanceTo(enableSupplierNegotiations(a,supplierNegotiationTerms),10081);
}
test('9D-51F16 accepted wholesale price applies prospectively and preserves settled historical cost',()=>{
 const a=supplierNegotiationFixture(),o=businessSupplierNegotiationReview(a,'reuse-store').offers[0],before=JSON.stringify(a);
 assert.equal(o.status,'offered');assert.equal(o.priceOre,3500);assert.equal(businessSupplyReview(a).paidOre,5000);
 const b=respondSupplierNegotiation(a,{synthetic:true,offerId:o.id,supplierId:'supplier',response:'accept'});
 assert.equal(businessSupplyReview(b).paidOre,5000);
 const c=advanceTo(b,11520),r=businessSupplyReview(c);
 assert.equal(r.completed.length,2);assert.deepEqual(r.completed.map(x=>x.costOre),[5000,3500]);
 assert.equal(r.paidOre,8500);assert.equal(r.receivedOre,8500);assert.ok(r.ok);
 const d=advanceTo(c,12960),t=businessSupplyReview(d);
 assert.deepEqual(t.completed.map(x=>x.costOre),[5000,3500,5000]);assert.ok(t.ok);
 assert.deepEqual(businessSupplyReview(JSON.parse(JSON.stringify(d))),t);
 assert.equal(JSON.stringify(a),before);assert.ok(Object.keys(d.profiles).every(id=>reconcileEconomy(d,id).ok));
});
test('9D-51F16 supplier counteroffers require consent and respect buyer ceiling at next decision',()=>{
 const a=supplierNegotiationFixture(),o=businessSupplierNegotiationReview(a,'reuse-store').offers[0],terms={synthetic:true,offerId:o.id,supplierId:'supplier',response:'counter'};
 const b=respondSupplierNegotiation(a,{...terms,priceOre:4000});
 assert.equal(businessSupplierNegotiationReview(b,'reuse-store').offers[0].status,'countered');
 const c=advanceTo(b,11521),q=businessSupplierNegotiationReview(c,'reuse-store').offers[0];
 assert.equal(q.status,'agreed');assert.equal(q.agreement.priceOre,4000);
 const d=advanceTo(c,12960);assert.deepEqual(businessSupplyReview(d).completed.map(x=>x.costOre),[5000,5000,4000]);
 const e=advanceTo(respondSupplierNegotiation(a,{...terms,priceOre:4800}),11521),r=businessSupplierNegotiationReview(e,'reuse-store').offers[0];
 assert.equal(r.status,'rejected');assert.equal(r.rejection.reason,'buyer-declined');assert.ok(businessSupplyReview(e).ok);
});
test('9D-51F16 rejected or expired offers never change wholesale rates and agreement evidence is validated',()=>{
 const a=supplierNegotiationFixture(),o=businessSupplierNegotiationReview(a,'reuse-store').offers[0],terms={synthetic:true,offerId:o.id,supplierId:'supplier'};
 assert.throws(()=>respondSupplierNegotiation(a,{...terms,supplierId:'reuse-store',response:'accept'}));
 assert.throws(()=>respondSupplierNegotiation(a,{...terms,response:'counter',priceOre:3500}));
 const b=respondSupplierNegotiation(a,{...terms,response:'decline'});assert.equal(businessSupplierNegotiationReview(b,'reuse-store').offers[0].status,'rejected');
 const c=advanceTo(a,12960);assert.equal(businessSupplierNegotiationReview(c,'reuse-store').offers[0].status,'expired');
 assert.throws(()=>respondSupplierNegotiation(c,{...terms,response:'accept'}));
 assert.ok(businessSupplyReview(c).completed.every(x=>x.costOre===5000));
 const d=respondSupplierNegotiation(a,{...terms,response:'accept'}),bad=structuredClone(d);bad.calendar.supplierNegotiations[0].agreement.priceOre++;
 assert.throws(()=>businessSupplyReview(bad));
});

test('9D-51F16 active reservation retains original price across agreement activation',()=>{
 const a=advanceTo(supplierNegotiationFixture(),10561),o=businessSupplierNegotiationReview(a,'reuse-store').offers[0],before=businessSupplyReview(a);
 assert.equal(before.pending.length,1);assert.equal(before.reservedOre,5000);assert.equal(before.paidOre,5000);
 const b=respondSupplierNegotiation(a,{synthetic:true,offerId:o.id,supplierId:'supplier',response:'accept'});
 const c=advanceTo(b,10562),q=businessSupplyReview(c);
 assert.equal(q.reservedOre,5000);assert.equal(q.paidOre,5000);
 const d=advanceTo(c,11520),r=businessSupplyReview(d);
 assert.deepEqual(r.completed.map(x=>x.costOre),[5000,5000]);assert.equal(r.paidOre,10000);assert.equal(r.receivedOre,10000);assert.ok(r.ok);
 const e=advanceTo(d,12960),t=businessSupplyReview(e);
 assert.deepEqual(t.completed.map(x=>x.costOre),[5000,5000,3500]);assert.ok(t.ok);
 assert.ok(businessEconomyReview(e,'supplier').ok&&businessEconomyReview(e,'reuse-store').ok);
});


import {enableStrategicSourcing,businessStrategicSourcingReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const strategicSourceTerms={synthetic:true,accepted:true,buyerId:'reuse-store',workEventId:'store-work',productIds:['raw-material','alternative-material'],maximumPackPriceOre:5000};
function strategicSourceFixture({twoBuyers=false,alternativeFunded=true,alternativePriceOre=3500,reverse=false,maximumPackPriceOre=5000,daily=false,alternativeWeekdays=null}={}){
 const a=supplyChainFixture(4,(c,p)=>{
  c.catalog['alternative-stock']={...structuredClone(c.catalog['raw-stock']),id:'alternative-stock'};
  c.catalog['alternative-stock'].outfitPurchase.secondhand.business.id='alternative-supplier';
  if(!alternativeFunded)c.catalog['alternative-stock'].outfitPurchase.secondhand.business.openingCashOre=0;
  c.catalog['alternative-material']={...structuredClone(c.catalog['raw-material']),id:'alternative-material',priceOre:alternativePriceOre};
  c.catalog['alternative-material'].businessProduct.businessId='alternative-supplier';
  c.catalog['alternative-work']={...structuredClone(c.catalog['supplier-work']),id:'alternative-work'};
  c.catalog['alternative-work'].businessEmployment.businessId='alternative-supplier';
  c.catalog['alternative-work'].businessEmployment.production.eventId='alternative-material';
  p['npc:1'].economyPolicy.work={...structuredClone(p['npc:0'].economyPolicy.work),eventId:'alternative-work'};
  if(twoBuyers){p['npc:3'].economyPolicy.work=structuredClone(p['npc:2'].economyPolicy.work);delete p['npc:3'].businessDemand;}
  if(daily)for(const q of Object.values(p))if(q.economyPolicy.work)q.economyPolicy.work.weekdays=[0,1,2,3,4,5,6];
  if(alternativeWeekdays)p['npc:1'].economyPolicy.work.weekdays=alternativeWeekdays;
 });
 return enableStrategicSourcing(a,{...strategicSourceTerms,maximumPackPriceOre,productIds:reverse?[...strategicSourceTerms.productIds].reverse():strategicSourceTerms.productIds});
}
test('9D-51F17 chooses cheaper eligible supplier and settles existing stock and cash journals',()=>{
 for(const reverse of [false,true]){
  const a=strategicSourceFixture({reverse}),b=advanceTo(a,9120),before=JSON.stringify(b),r=businessStrategicSourcingReview(b,'reuse-store');
  assert.equal(r.policies[0].candidates[0].productId,'alternative-material');assert.equal(r.policies[0].candidates[0].eligible,true);
  assert.equal(JSON.stringify(b),before);
  const c=advanceTo(b,9121),q=businessSupplyReview(c);
  assert.equal(q.pending.length,1);assert.equal(q.reservedOre,3500);assert.equal(q.pending[0].supplierId,'alternative-supplier');
  const d=advanceTo(c,10080),t=businessSupplyReview(d);
  assert.equal(t.paidOre,3500);assert.equal(t.receivedOre,3500);assert.equal(t.consumedUnits,1);assert.ok(t.ok);
  assert.equal(businessEconomyReview(d,'alternative-supplier').production[0].wholesaleSold,1);
  assert.equal(businessEconomyReview(d,'supplier').production[0].available,1);
  assert.deepEqual(businessSupplyReview(JSON.parse(JSON.stringify(d))),t);
  assert.ok(Object.keys(d.profiles).every(id=>reconcileEconomy(d,id).ok));
 }
});
test('9D-51F17 concurrent buyers fall back to second source without double reservation',()=>{
 const a=advanceTo(strategicSourceFixture({twoBuyers:true}),9121),r=businessSupplyReview(a);
 assert.equal(r.pending.length,2);assert.equal(r.reservedOre,8500);
 assert.deepEqual(r.pending.map(x=>x.supplierId).sort(),['alternative-supplier','supplier']);
 const b=advanceTo(a,10080),q=businessSupplyReview(b);
 assert.equal(q.paidOre,8500);assert.equal(q.receivedOre,8500);assert.equal(q.consumedUnits,2);assert.ok(q.ok);
 assert.equal(businessStrategicSourcingReview(b,'reuse-store').selections.length,2);
 const bad=structuredClone(b);bad.calendar.strategicSourceSelections.pop();assert.throws(()=>businessSupplyReview(bad));
});
test('9D-51F17 unavailable cheap supplier falls back only within approved ceiling',()=>{
 const a=advanceTo(strategicSourceFixture({alternativeFunded:false}),10080),r=businessSupplyReview(a);
 assert.equal(r.paidOre,5000);assert.equal(r.completed[0].supplierId,'supplier');assert.ok(r.ok);
 const b=advanceTo(strategicSourceFixture({alternativeFunded:false,maximumPackPriceOre:4500}),10080);
 assert.equal(businessSupplyReview(b).completed.length,0);
 assert.equal(businessStrategicSourcingReview(b,'reuse-store').selections.length,0);
 assert.throws(()=>enableStrategicSourcing(supplyChainFixture(),strategicSourceTerms));
});

test('9D-51F17 alternative wholesale agreement changes future supplier preference without repricing history',()=>{
 const a=enableSupplierNegotiations(strategicSourceFixture({alternativePriceOre:6000,daily:true,maximumPackPriceOre:6000}),{...supplierNegotiationTerms,productId:'alternative-material'}),b=advanceTo(a,10081);
 assert.equal(businessSupplyReview(b).paidOre,5000);
 const o=businessSupplierNegotiationReview(b,'reuse-store').offers[0];
 assert.equal(o.supplierId,'alternative-supplier');
 const c=respondSupplierNegotiation(b,{synthetic:true,offerId:o.id,supplierId:o.supplierId,response:'accept'}),d=advanceTo(c,11520),r=businessSupplyReview(d);
 assert.deepEqual(r.completed.map(x=>x.costOre),[5000,3500]);assert.equal(r.completed[1].supplierId,'alternative-supplier');assert.ok(r.ok);
 assert.deepEqual(businessStrategicSourcingReview(d,'reuse-store').selections.map(x=>x.productId),['raw-material','alternative-material']);
});


import {enableSupplierTrust,businessSupplierTrustReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const supplierTrustTerms={synthetic:true,accepted:true,buyerId:'reuse-store',workEventId:'store-work',minimumSamples:2,lookbackDays:30,maximumPremiumOre:1500};
function supplierTrustFixture({maximumPremiumOre=1500,minimumSamples=2,lookbackDays=30,twoBuyers=false,reverse=false}={}){
 return enableSupplierTrust(strategicSourceFixture({daily:true,alternativeWeekdays:[6,2],twoBuyers,reverse}),{...supplierTrustTerms,maximumPremiumOre,minimumSamples,lookbackDays});
}
test('9D-51F18 mature observed availability prioritizes dependable supplier within authorized premium',()=>{
 const a=advanceTo(supplierTrustFixture(),13440),r=businessSupplierTrustReview(a,'reuse-store');
 const base=r.rows.find(x=>x.productId==='raw-material'),alt=r.rows.find(x=>x.productId==='alternative-material');
 assert.ok(base.sampleCount>=2);assert.equal(base.sampleCount,alt.sampleCount);assert.ok(base.availabilityBps>alt.availabilityBps);
 const b=advanceTo(a,13600),q=businessSupplyReview(b);
 assert.equal(q.completed.length,4);assert.equal(q.completed.at(-1).supplierId,'supplier');assert.ok(q.ok);
 const candidates=businessStrategicSourcingReview(a,'reuse-store').policies[0].candidates;
 assert.equal(candidates[0].productId,'raw-material');assert.equal(candidates[1].eligible,true);
 assert.ok(Object.keys(b.profiles).every(id=>reconcileEconomy(b,id).ok));
});
test('9D-51F18 price ceiling on reliability premium and insufficient evidence preserve cheapest eligible choice',()=>{
 for(const terms of [{maximumPremiumOre:1499},{minimumSamples:100}]){
  const a=advanceTo(supplierTrustFixture(terms),13440),r=businessStrategicSourcingReview(a,'reuse-store');
  assert.equal(r.policies[0].candidates[0].productId,'alternative-material');
  const b=advanceTo(a,13600),q=businessSupplyReview(b);assert.equal(q.completed.length,4);assert.equal(q.completed.at(-1).supplierId,'alternative-supplier');assert.ok(q.ok);
 }
});
test('9D-51F18 observations are shared across simultaneous work requests and are read-only in review',()=>{
 const a=advanceTo(supplierTrustFixture({twoBuyers:true,reverse:true}),9121),r=businessSupplierTrustReview(a,'reuse-store'),before=JSON.stringify(a);
 assert.equal(r.observations.length,1);assert.equal(r.observations[0].samples.length,2);assert.equal(businessSupplyReview(a).pending.length,2);
 const b=advanceTo(a,10080),q=businessSupplierTrustReview(b,'reuse-store');
 assert.ok(q.rows.every(x=>x.sampleCount===1&&x.availabilityBps===10000&&x.completedDeliveries===1));
 assert.equal(q.rows.reduce((n,x)=>n+x.paidOre,0),8500);
 assert.deepEqual(businessSupplierTrustReview(JSON.parse(JSON.stringify(b)),'reuse-store'),q);
 assert.equal(JSON.stringify(a),before);
 const bad=structuredClone(b);bad.calendar.supplierAvailabilityObservations[0].samples[0].stockReady=false;
 assert.throws(()=>businessSupplierTrustReview(bad,'reuse-store'));
 assert.throws(()=>enableSupplierTrust(strategicSourceFixture(),{...supplierTrustTerms,minimumSamples:1}));
});


import {enableSupplierDiversification,businessSupplierNetworkReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const diversificationTerms={synthetic:true,accepted:true,buyerId:'reuse-store',workEventId:'store-work',lookbackDays:30,minimumSelections:1,maximumShareBps:6000,maximumPremiumOre:1500};
function diversifiedFixture({source={},policy={}}={}){
 return enableSupplierDiversification(strategicSourceFixture({daily:true,...source}),{...diversificationTerms,...policy});
}
test('9D-51F19 diversifies repeated purchases within authorized premium and preserves historic cost',()=>{
 const a=advanceTo(diversifiedFixture(),10560),before=JSON.stringify(a),r=businessSupplierNetworkReview(a,'reuse-store').networks[0];
 assert.equal(r.exposure.totalSelections,1);assert.equal(r.exposure.maximumShareBps,10000);assert.equal(r.targetExceeded,true);
 assert.equal(r.eligibleSupplierCount,2);assert.equal(r.candidates[0].supplierId,'supplier');
 assert.equal(r.candidates[0].diversification.projectedMaximumShareBps,5000);
 const b=advanceTo(a,11520),q=businessSupplyReview(b),n=businessSupplierNetworkReview(b,'reuse-store').networks[0];
 assert.deepEqual(q.completed.map(x=>x.costOre),[3500,5000]);assert.equal(q.paidOre,8500);assert.equal(q.receivedOre,8500);assert.ok(q.ok);
 assert.equal(n.exposure.distinctSuppliers,2);assert.equal(n.exposure.maximumShareBps,5000);assert.equal(n.targetExceeded,false);
 assert.equal(n.exposure.suppliers.reduce((sum,x)=>sum+x.committedOre,0),8500);
 assert.equal(JSON.stringify(a),before);assert.deepEqual(businessSupplierNetworkReview(JSON.parse(JSON.stringify(b)),'reuse-store'),businessSupplierNetworkReview(b,'reuse-store'));
 assert.ok(Object.keys(b.profiles).every(id=>reconcileEconomy(b,id).ok));
});
test('9D-51F19 concentration target never forces unavailable or unauthorized purchases',()=>{
 for(const [source,policy,expected] of [[{}, {maximumPremiumOre:1499},'alternative-supplier'],[{alternativeFunded:false},{},'supplier']]){
  const a=advanceTo(diversifiedFixture({source,policy}),11520),q=businessSupplyReview(a),r=businessSupplierNetworkReview(a,'reuse-store').networks[0];
  assert.equal(q.completed.length,2);assert.ok(q.completed.every(x=>x.supplierId===expected));assert.equal(r.exposure.maximumShareBps,10000);assert.equal(r.targetExceeded,true);assert.ok(q.ok);
 }
 const a=advanceTo(diversifiedFixture({policy:{minimumSelections:100}}),11520);
 assert.ok(businessSupplyReview(a).completed.every(x=>x.supplierId==='alternative-supplier'));
});
test('9D-51F19 rolling exposure expires and concurrent reservations are counted without double counting',()=>{
 const a=advanceTo(diversifiedFixture({source:{twoBuyers:true},policy:{lookbackDays:1}}),9121),r=businessSupplierNetworkReview(a,'reuse-store').networks[0];
 assert.equal(r.exposure.totalSelections,2);assert.equal(r.exposure.distinctSuppliers,2);assert.equal(r.exposure.maximumShareBps,5000);
 assert.ok(r.exposure.suppliers.every(x=>x.pending===1&&x.completed===0));
 const b=advanceTo(a,10080),q=businessSupplierNetworkReview(b,'reuse-store').networks[0];
 assert.ok(q.exposure.suppliers.every(x=>x.pending===0&&x.completed===1));
 const c=advanceTo(b,10561),t=businessSupplierNetworkReview(c,'reuse-store').networks[0];
 assert.ok(t.exposure.suppliers.every(x=>x.completed===0));
 assert.throws(()=>enableSupplierDiversification(strategicSourceFixture(),{...diversificationTerms,maximumShareBps:10000}));
 assert.throws(()=>enableSupplierDiversification(strategicSourceFixture(),{...diversificationTerms,accepted:false}));
 assert.throws(()=>enableSupplierDiversification(a,diversificationTerms));
});


import {businessSupplyCrisisReview} from '../js/Civication/ai/autonomous-pilot.mjs';
function supplyCrisisFixture({alternateRecipe=false}={}){
 return supplyChainFixture(4,(c,p)=>{
  c.catalog['assembly-stock']={...structuredClone(c.catalog['raw-stock']),id:'assembly-stock'};
  c.catalog['assembly-stock'].outfitPurchase.secondhand.business.id='assembly';
  c.catalog['finished-kit']={...structuredClone(c.catalog['raw-material']),id:'finished-kit',priceOre:24000};
  c.catalog['finished-kit'].businessProduct.businessId='assembly';
  c.catalog['assembly-work']={...structuredClone(c.catalog['supplier-work']),id:'assembly-work'};
  c.catalog['assembly-work'].businessEmployment.businessId='assembly';
  c.catalog['assembly-work'].businessEmployment.production.eventId='finished-kit';
  c.catalog['assembly-work'].businessEmployment.production.input={synthetic:true,eventId:'repaired-kit',packs:1};
  if(alternateRecipe){
   c.catalog['alternate-repair-work']={...structuredClone(c.catalog['store-work']),id:'alternate-repair-work'};
   delete c.catalog['alternate-repair-work'].businessEmployment.production.input;
  }
 });
}
test('9D-51F20 traces upstream outage through two dependent production tiers without mutating journals',()=>{
 const a=advanceTo(supplyCrisisFixture(),9120),before=JSON.stringify(a),r=businessSupplyCrisisReview(a,{unavailableBusinessIds:['supplier']});
 assert.deepEqual(r.newlyBlockedProducts,['finished-kit','raw-material','repaired-kit']);
 assert.deepEqual(r.downstreamAffectedBusinessIds,['assembly','reuse-store']);
 assert.deepEqual(r.products.find(x=>x.productId==='finished-kit').rootBusinessIds,['supplier']);
 const direct=r.products.find(x=>x.productId==='raw-material');
 assert.equal(direct.baselineStockUnits,1);assert.equal(direct.scenarioStockUnits,0);assert.equal(direct.directOutage,true);
 assert.equal(r.products.find(x=>x.productId==='repaired-kit').recipes[0].immediateStockBlocks,0);
 assert.equal(JSON.stringify(a),before);
 assert.deepEqual(businessSupplyCrisisReview(JSON.parse(before),{unavailableBusinessIds:['supplier']}),r);
 assert.ok(businessSupplyReview(a).ok);
});
test('9D-51F20 compatible alternate source prevents propagation unless all permitted paths are lost',()=>{
 const a=advanceTo(strategicSourceFixture(),9120);
 const r=businessSupplyCrisisReview(a,{unavailableBusinessIds:['alternative-supplier']});
 assert.deepEqual(r.downstreamAffectedBusinessIds,[]);
 const q=r.products.find(x=>x.productId==='repaired-kit');
 assert.equal(q.scenarioStatus,'possible');assert.equal(q.recipes[0].immediateStockBlocks,1);
 const b=businessSupplyCrisisReview(a,{unavailableBusinessIds:['supplier','alternative-supplier']});
 assert.deepEqual(b.downstreamAffectedBusinessIds,['reuse-store']);assert.deepEqual(b.products.find(x=>x.productId==='repaired-kit').rootBusinessIds,['alternative-supplier','supplier']);
 const c=advanceTo(strategicSourceFixture({alternativePriceOre:6000}),9120),d=businessSupplyCrisisReview(c,{unavailableBusinessIds:['supplier']});
 assert.deepEqual(d.downstreamAffectedBusinessIds,['reuse-store']);
 assert.equal(d.products.find(x=>x.productId==='repaired-kit').recipes[0].sources.find(x=>x.productId==='alternative-material').allowed,false);
});
test('9D-51F20 distinguishes existing downstream stock buffers from disrupted replenishment',()=>{
 const a=advanceTo(supplyCrisisFixture(),9190),r=businessSupplyCrisisReview(a,{unavailableBusinessIds:['supplier']});
 const q=r.products.find(x=>x.productId==='repaired-kit'),t=r.products.find(x=>x.productId==='finished-kit');
 assert.equal(q.scenarioStatus,'blocked');assert.equal(q.scenarioStockUnits,1);assert.equal(q.stockBuffered,true);
 assert.equal(t.scenarioStatus,'blocked');assert.equal(t.recipes[0].immediateStockBlocks,1);assert.equal(t.stockBuffered,true);
 assert.deepEqual(r.stockBufferedProducts,['finished-kit','repaired-kit']);
 const b=businessSupplyCrisisReview(a);assert.equal(b.newlyBlockedProducts.length,0);assert.equal(b.actualBlockedProducts.length,0);
 for(const ids of [['unknown'],['supplier','supplier']])assert.throws(()=>businessSupplyCrisisReview(a,{unavailableBusinessIds:ids}));
});

test('9D-51F20 a separate authored production recipe prevents a false business-wide cascade',()=>{
 const a=advanceTo(supplyCrisisFixture({alternateRecipe:true}),9120),r=businessSupplyCrisisReview(a,{unavailableBusinessIds:['supplier']});
 assert.deepEqual(r.newlyBlockedProducts,['raw-material']);assert.deepEqual(r.downstreamAffectedBusinessIds,[]);
 const q=r.products.find(x=>x.productId==='repaired-kit');
 assert.equal(q.scenarioStatus,'possible');assert.equal(q.recipes.length,2);
 assert.equal(q.recipes.find(x=>x.workEventId==='store-work').status,'blocked');
 assert.equal(q.recipes.find(x=>x.workEventId==='alternate-repair-work').status,'possible');
 assert.equal(r.products.find(x=>x.productId==='finished-kit').scenarioStatus,'possible');
});


import {scheduleSupplyDisruption,businessSupplyDisruptionReview} from '../js/Civication/ai/autonomous-pilot.mjs';
const supplyDisruptionTerms={synthetic:true,accepted:true,id:'supplier-interruption',businessId:'supplier',startMinute:9001,endMinute:10080};
test('9D-51F21 timed supply interruption blocks new production and resumes automatically after expiry',()=>{
 const a=scheduleSupplyDisruption(supplierNegotiationFixture(),{...supplyDisruptionTerms,startMinute:10100,endMinute:11520}),before=JSON.stringify(a);
 const b=advanceTo(a,11519),r=businessSupplyDisruptionReview(b);
 assert.deepEqual(r.activeBusinessIds,['supplier']);assert.equal(r.disruptions[0].status,'active');
 assert.equal(businessSupplyReview(b).completed.length,1);assert.equal(r.disruptions[0].newCommitmentsCompleted,0);
 assert.ok(r.dependencyReview.actualBlockedProducts.includes('repaired-kit'));
 const c=advanceTo(b,12960),q=businessSupplyDisruptionReview(c),supply=businessSupplyReview(c);
 assert.equal(q.disruptions[0].status,'ended');assert.deepEqual(q.activeBusinessIds,[]);
 assert.equal(supply.completed.length,2);assert.equal(supply.paidOre,10000);assert.ok(supply.ok);
 assert.equal(JSON.stringify(a),before);assert.ok(Object.keys(c.profiles).every(id=>reconcileEconomy(c,id).ok));
 assert.deepEqual(businessSupplyDisruptionReview(JSON.parse(JSON.stringify(c))),q);
});
test('9D-51F21 existing material reservations settle during disruption without new supplier commitments',()=>{
 const a=advanceTo(supplyChainFixture(),9121),before=businessSupplyReview(a);
 assert.equal(before.reservedOre,5000);assert.equal(before.pending.length,1);
 const b=scheduleSupplyDisruption(a,{...supplyDisruptionTerms,startMinute:9122,endMinute:10080}),c=advanceTo(b,9190),r=businessSupplyDisruptionReview(c);
 assert.equal(r.disruptions[0].completedWholesaleTransfers,1);assert.equal(r.disruptions[0].completedWholesaleOre,5000);
 assert.equal(businessSupplyReview(c).paidOre,5000);assert.equal(businessSupplyReview(c).receivedOre,5000);assert.ok(businessSupplyReview(c).ok);
 assert.equal(r.disruptions[0].newCommitmentsCompleted,0);
});
test('9D-51F21 strategic alternative prevents actual downstream supply interruption and records availability',()=>{
 const a=enableSupplierTrust(strategicSourceFixture({daily:true}),supplierTrustTerms),b=scheduleSupplyDisruption(a,{...supplyDisruptionTerms,businessId:'alternative-supplier'}),c=advanceTo(b,10079),r=businessSupplyReview(c);
 assert.equal(r.completed.length,1);assert.equal(r.completed[0].supplierId,'supplier');assert.ok(r.ok);
 const q=businessSupplierTrustReview(c,'reuse-store');
 assert.ok(q.observations.every(o=>o.samples.find(x=>x.supplierId==='alternative-supplier').operating===false));
 const d=advanceTo(c,11520);assert.ok(businessSupplyReview(d).ok);
 assert.equal(businessSupplyDisruptionReview(d).disruptions[0].status,'ended');
 assert.throws(()=>scheduleSupplyDisruption(b,{...supplyDisruptionTerms,id:'overlap',businessId:'alternative-supplier'}));
 assert.throws(()=>scheduleSupplyDisruption(a,{...supplyDisruptionTerms,accepted:false}));
});

import {societySupplyDisruptionScenario} from '../js/Civication/ai/autonomous-pilot.mjs';
const crisisBasket=[{productId:'repaired-kit',packs:1}];
test('9D-51F22 paired replay measures lost production, retail, wholesale and earned income without changing caller',()=>{
 const a=supplyChainFixture(4,c=>{c.minute=8880;}),before=JSON.stringify(a);
 const r=societySupplyDisruptionScenario(a,{disruption:{...supplyDisruptionTerms,startMinute:9000},toMinute:10080,basket:crisisBasket});
 assert.equal(r.population,4);assert.equal(r.disruption.status,'ended');assert.equal(r.ok,true);
 assert.equal(r.control.flows.producedRetailReceiptsOre,18000);assert.equal(r.disrupted.flows.producedRetailReceiptsOre,0);
 assert.equal(r.difference.flows.producedRetailReceiptsOre,-18000);
 assert.equal(r.difference.flows.intermediateWholesaleOre,-5000);
 assert.equal(r.difference.flows.earnedWagesOre,-15000);assert.equal(r.difference.flows.paidWagesOre,-15000);
 assert.equal(r.difference.flows.recordedDisposableIncomeOre,-15000);
 assert.equal(r.difference.flows.priceAdjustedRecordedIncomeOre,-15000);assert.equal(r.difference.basketCostOre,0);
 assert.equal(r.difference.flows.wageTaxOre,null);assert.equal(r.difference.flows.netPublicBudgetOre,null);
 assert.equal(r.difference.endStocks.governmentCashOre,null);
 assert.deepEqual(r.products.map(p=>[p.productId,p.difference.produced]),[['repaired-kit',-1],['raw-material',-1]]);
 assert.equal(JSON.stringify(a),before);
 assert.deepEqual(societySupplyDisruptionScenario(JSON.parse(before),{disruption:{...supplyDisruptionTerms,startMinute:9000},toMinute:10080,basket:crisisBasket}),r);
});
test('9D-51F22 public treasury and recorded disposable income reconcile with actual payroll tax',()=>{
 const original=supplyChainFixture(4,c=>{c.minute=8880;}),policy={synthetic:true,accepted:true,openingCashOre:100000,wageTaxBps:2000};
 const a=startPilot(original.calendar,original.profiles,{synthetic:true,publicFinance:policy});
 const r=societySupplyDisruptionScenario(a,{disruption:{...supplyDisruptionTerms,startMinute:9000},toMinute:10080,basket:crisisBasket});
 assert.equal(r.control.flows.wageTaxOre,3000);assert.equal(r.disrupted.flows.wageTaxOre,0);
 assert.equal(r.difference.flows.wageTaxOre,-3000);assert.equal(r.difference.flows.recordedDisposableIncomeOre,-12000);
 assert.equal(r.difference.flows.netPublicBudgetOre,r.difference.endStocks.governmentCashOre);
 assert.equal(r.control.flows.netPublicBudgetOre,r.control.endStocks.governmentCashOre-policy.openingCashOre);
 assert.equal(r.disrupted.flows.netPublicBudgetOre,r.disrupted.endStocks.governmentCashOre-policy.openingCashOre);
});
test('9D-51F22 an eligible alternate supplier preserves buyer output while upstream effects differ',()=>{
 const a=strategicSourceFixture(),r=societySupplyDisruptionScenario(a,{disruption:{...supplyDisruptionTerms,businessId:'alternative-supplier'},toMinute:10080});
 assert.equal(r.difference.flows.producedRetailReceiptsOre,0);
 assert.equal(r.difference.flows.intermediateWholesaleOre,1500);
 assert.equal(r.products.find(x=>x.productId==='repaired-kit').difference.produced,0);
 assert.equal(r.products.find(x=>x.productId==='alternative-material').difference.produced,0);
 assert.equal(r.products.find(x=>x.productId==='alternative-material').difference.wholesaleSold,-1);
 assert.equal(r.products.find(x=>x.productId==='alternative-material').difference.endAvailable,1);
 assert.equal(r.control.basketCostOre,null);assert.equal(r.control.flows.priceAdjustedRecordedIncomeOre,null);
});
test('9D-51F22 existing commitments remain paid and no prior period flows are counted again',()=>{
 const a=advanceTo(supplyChainFixture(),9121),r=societySupplyDisruptionScenario(a,{disruption:{...supplyDisruptionTerms,startMinute:9122},toMinute:10080});
 assert.equal(r.control.flows.intermediateWholesaleOre,5000);assert.equal(r.disrupted.flows.intermediateWholesaleOre,5000);
 assert.equal(r.difference.flows.earnedWagesOre,0);assert.equal(r.difference.flows.producedRetailReceiptsOre,0);
 assert.equal(r.control.flows.earnedWagesOre,12000);assert.equal(r.control.flows.paidWagesOre,15000);
 assert.equal(r.disruption.completedWholesaleTransfers,1);
 for(const q of [{toMinute:9000},{toMinute:9001},{toMinute:30000},{basket:[{productId:'unknown',packs:1}]},{basket:[...crisisBasket,...crisisBasket]},{disruption:{...supplyDisruptionTerms,accepted:false}}]){
  assert.throws(()=>societySupplyDisruptionScenario(a,{disruption:{...supplyDisruptionTerms,startMinute:9122},toMinute:10080,...q}));
 }
});
test('9D-51F22 quoted basket can remain priced while outage prevents purchasing stocked goods',()=>{
 const a=strategicSourceFixture(),q={disruption:{...supplyDisruptionTerms,businessId:'alternative-supplier'},toMinute:10079,basket:[{productId:'alternative-material',packs:1}]};
 const r=societySupplyDisruptionScenario(a,q);
 assert.equal(r.disruption.status,'active');
 assert.equal(r.disrupted.basketCostOre,3500);
 assert.deepEqual(r.disrupted.basketAvailability,[{productId:'alternative-material',requiredUnits:1,availableUnits:1,available:false}]);
 assert.equal(r.difference.basketCostOre,0);
});
test('9D-51F22 108-person paired scenario scales actual production and payroll effects without counting wholesale as retail',()=>{
 const a=supplyChainFixture(108,c=>{c.minute=8880;});
 const r=societySupplyDisruptionScenario(a,{disruption:{...supplyDisruptionTerms,startMinute:9000},toMinute:10080,basket:crisisBasket});
 assert.equal(r.population,108);assert.equal(r.control.flows.intermediateWholesaleOre,135000);
 assert.equal(r.control.flows.producedRetailReceiptsOre,486000);assert.equal(r.disrupted.flows.producedRetailReceiptsOre,0);
 assert.equal(r.difference.flows.earnedWagesOre,-405000);assert.equal(r.difference.flows.paidWagesOre,-405000);
 assert.equal(r.products.find(p=>p.productId==='raw-material').difference.produced,-27);
 assert.equal(r.products.find(p=>p.productId==='repaired-kit').difference.produced,-27);
 assert.equal(r.difference.endStocks.employmentContracts,0);
 assert.ok(r.ok);
});
